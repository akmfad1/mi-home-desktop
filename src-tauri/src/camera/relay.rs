//! CS2 rendezvous + direct UDP punch. Wire sequence (0x20 with the client's sockaddr to every
//! init_string server, 0x21 result, 0x40 candidates, 0x41/0x42 punch) follows
//! https://github.com/tikhonex/go2rtc/blob/cloud-relay/pkg/xiaomi/miss/cs2/conn.go (MIT).
//! Servers come from the signed cloud init_string; the fixed pool is only a fallback.
use super::{
    err,
    relay_list::{address, global, pack, receive},
    AppError, Result,
};
use std::{
    collections::HashMap,
    net::{Ipv4Addr, SocketAddr, UdpSocket},
    sync::atomic::{AtomicBool, Ordering},
    time::{Duration, Instant},
};
pub(super) const SERVERS: [Ipv4Addr; 3] = [
    Ipv4Addr::new(47, 236, 156, 107),
    Ipv4Addr::new(47, 88, 30, 183),
    Ipv4Addr::new(47, 88, 30, 225),
];
pub(super) fn uid(id: &str) -> Result<[u8; 20]> {
    let parts: Vec<_> = id.split('-').collect();
    if parts.len() != 3
        || parts[0].is_empty()
        || parts[0].len() > 8
        || parts[2].is_empty()
        || parts[2].len() > 8
        || !id.is_ascii()
    {
        return Err(AppError::protocol());
    }
    let num = parts[1].parse::<u32>().map_err(|_| AppError::protocol())?;
    let mut out = [0u8; 20];
    out[..parts[0].len()].copy_from_slice(parts[0].as_bytes());
    out[8..12].copy_from_slice(&num.to_be_bytes());
    out[12..12 + parts[2].len()].copy_from_slice(parts[2].as_bytes());
    Ok(out)
}
pub(super) fn connect(
    id: &str,
    provisioned: &[Ipv4Addr],
    stop: &AtomicBool,
) -> Result<(UdpSocket, SocketAddr)> {
    if stop.load(Ordering::Acquire) {
        return Err(AppError::stale());
    }
    let uid = uid(id)?;
    let servers = if provisioned.is_empty() {
        &SERVERS[..]
    } else {
        provisioned
    };
    let route = UdpSocket::bind((Ipv4Addr::UNSPECIFIED, 0)).map_err(|_| AppError::protocol())?;
    route
        .connect((servers[0], 32100))
        .map_err(|_| AppError::protocol())?;
    let local = route.local_addr().map_err(|_| AppError::protocol())?.ip();
    let socket =
        UdpSocket::bind((local, 0)).map_err(|_| err("videoNetwork", "Cannot establish a remote video connection."))?;
    let servers: Vec<_> = servers
        .iter()
        .map(|ip| SocketAddr::new((*ip).into(), 32100))
        .collect();
    let timeout = Duration::from_secs(20);
    let peer = handshake(&socket, &servers, &uid, global, timeout, stop)?;
    Ok((socket, peer))
}
/// Accepts 0x21/0x40 only from the servers asked, and camera frames only from the IPs those
/// servers returned (the camera's NAT may change the port, never the address).
fn handshake(
    socket: &UdpSocket,
    servers: &[SocketAddr],
    uid: &[u8; 20],
    allow: fn(Ipv4Addr) -> bool,
    timeout: Duration,
    stop: &AtomicBool,
) -> Result<SocketAddr> {
    socket
        .set_read_timeout(Some(Duration::from_millis(150)))
        .map_err(|_| AppError::protocol())?;
    let SocketAddr::V4(local) = socket.local_addr().map_err(|_| AppError::protocol())? else {
        return Err(AppError::protocol());
    };
    let mut body = uid.to_vec();
    body.extend_from_slice(&address(*local.ip(), local.port()));
    let request = pack(0x20, &body);
    let punch = pack(0x41, uid);
    let ready = pack(0x42, uid);
    let mut candidates: Vec<SocketAddr> = Vec::new();
    let mut rejected: HashMap<SocketAddr, u8> = HashMap::new();
    let deadline = Instant::now() + timeout;
    let mut next_request = Instant::now();
    let mut next_punch = Instant::now();
    while Instant::now() < deadline && !stop.load(Ordering::Acquire) {
        if Instant::now() >= next_request {
            for server in servers {
                let _ = socket.send_to(&request, server);
            }
            next_request = Instant::now() + Duration::from_secs(2);
        }
        if !candidates.is_empty() && Instant::now() >= next_punch {
            for candidate in &candidates {
                let _ = socket.send_to(&punch, candidate);
            }
            next_punch = Instant::now() + Duration::from_millis(250);
        }
        let wake = if candidates.is_empty() {
            next_request
        } else {
            next_request.min(next_punch)
        };
        let Some((kind, body, from)) = receive(socket, wake.min(deadline), stop) else {
            continue;
        };
        let from_server = servers.contains(&from);
        let from_candidate = candidates.iter().any(|c| c.ip() == from.ip());
        match kind {
            0x21 if from_server && !body.is_empty() => {
                if body[0] == 0 {
                    rejected.remove(&from);
                } else {
                    rejected.insert(from, body[0]);
                    if rejected.len() == servers.len() {
                        return Err(rejection());
                    }
                }
            }
            0x40 if from_server && body.len() >= 16 => {
                let ip = Ipv4Addr::new(body[7], body[6], body[5], body[4]);
                // Servers encode this port in either byte order; punch both readings.
                for port in [
                    u16::from_le_bytes([body[2], body[3]]),
                    u16::from_be_bytes([body[2], body[3]]),
                ] {
                    let candidate = SocketAddr::new(ip.into(), port);
                    if allow(ip)
                        && port > 0
                        && candidates.len() < 16
                        && !candidates.contains(&candidate)
                    {
                        candidates.push(candidate);
                        let _ = socket.send_to(&punch, candidate);
                    }
                }
            }
            0x41 if from_candidate => {
                let _ = socket.send_to(&ready, from);
                let _ = socket.send_to(&punch, from);
            }
            0x42 | 0xd0 | 0xd1 if from_candidate => {
                for _ in 0..4 {
                    let _ = socket.send_to(&ready, from);
                }
                return Ok(from);
            }
            _ => {}
        }
    }
    if stop.load(Ordering::Acquire) {
        return Err(AppError::stale());
    }
    if !rejected.is_empty() && candidates.is_empty() {
        return Err(rejection());
    }
    if candidates.is_empty() {
        return Err(err(
            "videoRelayTimeout",
            "The remote video server returned no camera connection details.",
        ));
    }
    Err(err("videoPunchTimeout", "The camera did not complete the remote video handshake."))
}
pub(super) fn rejection() -> AppError {
    err("videoRelayRejected", "The remote video server rejected the connection to this camera.")
}
#[cfg(test)]
mod tests {
    use super::*;
    fn any(_: Ipv4Addr) -> bool {
        true
    }
    fn mock() -> UdpSocket {
        let s = UdpSocket::bind("127.0.0.1:0").unwrap();
        s.set_read_timeout(Some(Duration::from_secs(3))).unwrap();
        s
    }
    fn candidate(addr: SocketAddr) -> Vec<u8> {
        let SocketAddr::V4(v4) = addr else { panic!() };
        pack(0x40, &address(*v4.ip(), v4.port()))
    }
    #[test]
    fn identifiers_are_canonical_and_bounded() {
        assert_eq!(
            &uid("ABCDEF-123456-GHIJK").unwrap()[8..12],
            &123456u32.to_be_bytes()
        );
        assert!(uid("XMSYGHA-123456-ABCDE").is_ok());
        assert!(uid("TOOLONGID-1-ABC").is_err());
        assert!(uid("A-4294967296-B").is_err());
    }
    #[test]
    fn punches_only_server_provided_candidates() {
        let id = uid("ABCDEF-123456-GHIJK").unwrap();
        let (server, camera, spoof) = (mock(), mock(), mock());
        let client = UdpSocket::bind("127.0.0.1:0").unwrap();
        let client_port = client.local_addr().unwrap().port();
        let servers = [server.local_addr().unwrap()];
        let camera_addr = camera.local_addr().unwrap();
        let spoof_addr = spoof.local_addr().unwrap();
        let rendezvous = std::thread::spawn(move || {
            let mut b = [0u8; 2048];
            let (len, from) = server.recv_from(&mut b).unwrap();
            assert_eq!(&b[..4], &[0xf1, 0x20, 0, 36]);
            assert_eq!(&b[4..24], &id);
            assert_eq!(&b[24..len], &address(Ipv4Addr::LOCALHOST, client_port));
            // A foreign host can neither inject a candidate nor complete the punch.
            spoof.send_to(&candidate(spoof_addr), from).unwrap();
            spoof.send_to(&pack(0x42, &id), from).unwrap();
            server.send_to(&pack(0x21, &[0, 0, 0, 0]), from).unwrap();
            server.send_to(&candidate(camera_addr), from).unwrap();
            spoof.set_read_timeout(Some(Duration::from_millis(500))).unwrap();
            assert!(spoof.recv_from(&mut b).map(|(_, f)| f != from).unwrap_or(true));
        });
        let peer = std::thread::spawn(move || {
            let mut b = [0u8; 2048];
            let (len, from) = camera.recv_from(&mut b).unwrap();
            assert_eq!(&b[..len], &pack(0x41, &id)[..]);
            camera.send_to(&pack(0x41, &id), from).unwrap();
            loop {
                let (len, from) = camera.recv_from(&mut b).unwrap();
                if b[1] == 0x42 {
                    assert_eq!(&b[..len], &pack(0x42, &id)[..]);
                    camera.send_to(&pack(0x42, &id), from).unwrap();
                    return;
                }
            }
        });
        let stop = AtomicBool::new(false);
        let timeout = Duration::from_secs(5);
        let found = handshake(&client, &servers, &id, any, timeout, &stop).unwrap();
        assert_eq!(found, camera_addr);
        rendezvous.join().unwrap();
        peer.join().unwrap();
    }
    #[test]
    fn refusal_from_every_server_is_reported_without_waiting() {
        let id = uid("ABCDEF-123456-GHIJK").unwrap();
        let server = mock();
        let servers = [server.local_addr().unwrap()];
        let refuse = std::thread::spawn(move || {
            let mut b = [0u8; 2048];
            let (_, from) = server.recv_from(&mut b).unwrap();
            server.send_to(&pack(0x21, &[0xfd, 0, 0, 0]), from).unwrap();
        });
        let client = UdpSocket::bind("127.0.0.1:0").unwrap();
        let started = Instant::now();
        let stop = AtomicBool::new(false);
        let timeout = Duration::from_secs(10);
        let error = handshake(&client, &servers, &id, any, timeout, &stop).unwrap_err();
        assert_eq!(error.kind, "videoRelayRejected");
        assert!(started.elapsed() < Duration::from_secs(3));
        refuse.join().unwrap();
    }
    #[test]
    fn private_candidates_are_never_punched() {
        let id = uid("ABCDEF-123456-GHIJK").unwrap();
        let server = mock();
        let servers = [server.local_addr().unwrap()];
        let offer = std::thread::spawn(move || {
            let mut b = [0u8; 2048];
            let (_, from) = server.recv_from(&mut b).unwrap();
            let private = candidate("192.168.1.5:4000".parse().unwrap());
            server.send_to(&private, from).unwrap();
        });
        let client = UdpSocket::bind("127.0.0.1:0").unwrap();
        let stop = AtomicBool::new(false);
        let timeout = Duration::from_millis(800);
        let error = handshake(&client, &servers, &id, global, timeout, &stop).unwrap_err();
        assert_eq!(error.kind, "videoRelayTimeout");
        offer.join().unwrap();
    }
}
