//! CS2 rendezvous + relay over TCP 443, the fallback Mi Home uses when UDP 32100 gets no reply.
//! Frame: `len(2) 0x68 0 nonce(4)` + one CS2 message. Remote frames are encrypted with the
//! CS2-Network cipher (table and key schedule as in
//! https://github.com/tikhonex/go2rtc/blob/cloud-relay/pkg/xiaomi/miss/cs2/conn.go, MIT),
//! keyed by the upper-case hex of nonce[0..2]. Sequence observed from Mi Home: 0x53 to every
//! server, 0x55 result, 0x53 (flag 1) to the first acceptor, 0x52 token + relay endpoint, then
//! raw `uid token 0000` to the relay, a 48-byte pairing reply, then ordinary DRW frames.
use super::{
    err,
    relay::{rejection, uid, SERVERS},
    relay_list::{address, global, pack},
    transport::retryable,
    AppError, Result,
};
use rand::RngCore;
use std::{
    io::{Read, Write},
    net::{Ipv4Addr, SocketAddr, TcpStream},
    sync::{
        atomic::{AtomicBool, Ordering},
        mpsc, Arc,
    },
    time::{Duration, Instant},
};
const TABLE: [u8; 256] = [
    0x7c, 0x9c, 0xe8, 0x4a, 0x13, 0xde, 0xdc, 0xb2, 0x2f, 0x21, 0x23, 0xe4, 0x30, 0x7b, 0x3d,
    0x8c, 0xbc, 0x0b, 0x27, 0x0c, 0x3c, 0xf7, 0x9a, 0xe7, 0x08, 0x71, 0x96, 0x00, 0x97, 0x85,
    0xef, 0xc1, 0x1f, 0xc4, 0xdb, 0xa1, 0xc2, 0xeb, 0xd9, 0x01, 0xfa, 0xba, 0x3b, 0x05, 0xb8,
    0x15, 0x87, 0x83, 0x28, 0x72, 0xd1, 0x8b, 0x5a, 0xd6, 0xda, 0x93, 0x58, 0xfe, 0xaa, 0xcc,
    0x6e, 0x1b, 0xf0, 0xa3, 0x88, 0xab, 0x43, 0xc0, 0x0d, 0xb5, 0x45, 0x38, 0x4f, 0x50, 0x22,
    0x66, 0x20, 0x7f, 0x07, 0x5b, 0x14, 0x98, 0x1d, 0x9b, 0xa7, 0x2a, 0xb9, 0xa8, 0xcb, 0xf1,
    0xfc, 0x49, 0x47, 0x06, 0x3e, 0xb1, 0x0e, 0x04, 0x3a, 0x94, 0x5e, 0xee, 0x54, 0x11, 0x34,
    0xdd, 0x4d, 0xf9, 0xec, 0xc7, 0xc9, 0xe3, 0x78, 0x1a, 0x6f, 0x70, 0x6b, 0xa4, 0xbd, 0xa9,
    0x5d, 0xd5, 0xf8, 0xe5, 0xbb, 0x26, 0xaf, 0x42, 0x37, 0xd8, 0xe1, 0x02, 0x0a, 0xae, 0x5f,
    0x1c, 0xc5, 0x73, 0x09, 0x4e, 0x69, 0x24, 0x90, 0x6d, 0x12, 0xb3, 0x19, 0xad, 0x74, 0x8a,
    0x29, 0x40, 0xf5, 0x2d, 0xbe, 0xa5, 0x59, 0xe0, 0xf4, 0x79, 0xd2, 0x4b, 0xce, 0x89, 0x82,
    0x48, 0x84, 0x25, 0xc6, 0x91, 0x2b, 0xa2, 0xfb, 0x8f, 0xe9, 0xa6, 0xb0, 0x9e, 0x3f, 0x65,
    0xf6, 0x03, 0x31, 0x2e, 0xac, 0x0f, 0x95, 0x2c, 0x5c, 0xed, 0x39, 0xb7, 0x33, 0x6c, 0x56,
    0x7e, 0xb4, 0xa0, 0xfd, 0x7a, 0x81, 0x53, 0x51, 0x86, 0x8d, 0x9f, 0x77, 0xff, 0x6a, 0x80,
    0xdf, 0xe2, 0xbf, 0x10, 0xd7, 0x75, 0x64, 0x57, 0x76, 0xf3, 0x55, 0xcd, 0xd0, 0xc8, 0x18,
    0xe6, 0x36, 0x41, 0x62, 0xcf, 0x99, 0xf2, 0x32, 0x4c, 0x67, 0x60, 0x61, 0x92, 0xca, 0xd3,
    0xea, 0x63, 0x7d, 0x16, 0xb6, 0x8e, 0xd4, 0x68, 0x35, 0xc3, 0x52, 0x9d, 0x46, 0x44, 0x1e,
    0x17,
];
fn cipher(data: &mut [u8], nonce: [u8; 2], decrypt: bool) {
    let mut key = [0u8; 4];
    for b in format!("{:02X}{:02X}", nonce[0], nonce[1]).bytes() {
        key[0] = key[0].wrapping_add(b);
        key[1] = key[1].wrapping_sub(b);
        key[2] = key[2].wrapping_add(b / 3);
        key[3] ^= b;
    }
    let mut prev = 0u8;
    for byte in data {
        let input = *byte;
        *byte ^= TABLE[prev.wrapping_add(key[(prev & 3) as usize]) as usize];
        prev = if decrypt { input } else { *byte };
    }
}
/// `TCPRelay_CheckCRC_Calculate` over the ciphertext (nonce[2..4]); servers drop frames without it.
fn checksum(data: &[u8]) -> [u8; 2] {
    let (mut a, mut b) = (0x43u8, 0x53u8);
    for (i, &x) in data.iter().enumerate() {
        let next = a ^ b ^ x;
        if i % 2 == 0 {
            b = x ^ a ^ data[data.len() - 1 - i];
        }
        a = next;
    }
    [a, b]
}
/// Outgoing frames carry a zero key nonce, as Mi Home's own pings do.
pub(super) fn frame(message: &[u8], secure: bool) -> Result<Vec<u8>> {
    let len = u16::try_from(message.len()).map_err(|_| AppError::protocol())?;
    let mut out = len.to_be_bytes().to_vec();
    out.extend_from_slice(&[0x68, 0, 0, 0, 0, 0]);
    out.extend_from_slice(message);
    if secure {
        cipher(&mut out[8..], [0, 0], false);
        let check = checksum(&out[8..]);
        out[6..8].copy_from_slice(&check);
    }
    Ok(out)
}
pub(super) fn unframe(buffer: &mut Vec<u8>, secure: bool) -> Result<Option<Vec<u8>>> {
    if buffer.len() < 8 {
        return Ok(None);
    }
    let len = u16::from_be_bytes([buffer[0], buffer[1]]) as usize;
    if len < 4 {
        return Err(AppError::protocol());
    }
    if buffer.len() < 8 + len {
        return Ok(None);
    }
    let mut message = buffer[8..8 + len].to_vec();
    if secure {
        cipher(&mut message, [buffer[4], buffer[5]], true);
    }
    buffer.drain(..8 + len);
    Ok(Some(message))
}
fn receive(
    stream: &mut TcpStream,
    buffer: &mut Vec<u8>,
    deadline: Instant,
    stop: &AtomicBool,
) -> Option<(u8, Vec<u8>)> {
    let mut chunk = [0u8; 2048];
    while Instant::now() < deadline && !stop.load(Ordering::Acquire) {
        match unframe(buffer, true) {
            Ok(Some(m)) if m[0] == 0xf1 && u16::from_be_bytes([m[2], m[3]]) as usize == m.len() - 4 => {
                return Some((m[1], m[4..].to_vec()));
            }
            Ok(Some(_)) => continue,
            Ok(None) => {}
            Err(_) => return None,
        }
        match stream.read(&mut chunk) {
            Ok(0) => return None,
            Ok(n) => buffer.extend_from_slice(&chunk[..n]),
            Err(e) if retryable(&e) => {}
            Err(_) => return None,
        }
    }
    None
}
fn request(stream: &TcpStream, uid: &[u8; 20], nonce: [u8; 8], flag: u8) -> Option<Vec<u8>> {
    let SocketAddr::V4(local) = stream.local_addr().ok()? else {
        return None;
    };
    let mut body = uid.to_vec();
    body.extend_from_slice(&address(*local.ip(), local.port()));
    body.extend_from_slice(&nonce);
    body.extend_from_slice(&[0, 5, 6, 4, flag, 0, 0, 0]);
    frame(&pack(0x53, &body), true).ok()
}
fn open(server: SocketAddr, timeout: Duration) -> Option<TcpStream> {
    let stream = TcpStream::connect_timeout(&server, Duration::from_secs(5)).ok()?;
    let _ = stream.set_nodelay(true);
    stream.set_read_timeout(Some(timeout)).ok()?;
    stream.set_write_timeout(Some(Duration::from_secs(5))).ok()?;
    Some(stream)
}
/// One rendezvous server: returns the stream and its 0x55 result byte.
fn ask(
    server: SocketAddr,
    uid: [u8; 20],
    deadline: Instant,
    cancel: Arc<AtomicBool>,
) -> Option<(TcpStream, Vec<u8>, u8)> {
    if cancel.load(Ordering::Acquire) {
        return None;
    }
    let mut stream = open(server, Duration::from_millis(200))?;
    if cancel.load(Ordering::Acquire) {
        return None;
    }
    stream.write_all(&request(&stream, &uid, [0; 8], 0)?).ok()?;
    let mut buffer = Vec::new();
    loop {
        let (kind, body) = receive(&mut stream, &mut buffer, deadline, &cancel)?;
        if kind == 0x55 && !body.is_empty() {
            return Some((stream, buffer, body[0]));
        }
    }
}
fn complete_relay(
    mut stream: TcpStream,
    mut buffer: Vec<u8>,
    uid: &[u8; 20],
    allow: fn(Ipv4Addr) -> bool,
    stop: &AtomicBool,
) -> Result<TcpStream> {
    let mut nonce = [0u8; 8];
    rand::rngs::OsRng.fill_bytes(&mut nonce);
    let ask_relay = request(&stream, uid, nonce, 1).ok_or_else(AppError::protocol)?;
    stream
        .write_all(&ask_relay)
        .map_err(|_| err("videoNetwork", "Cannot establish a remote video connection."))?;
    let deadline = Instant::now() + Duration::from_secs(8);
    let (token, relay) = loop {
        let Some((kind, body)) = receive(&mut stream, &mut buffer, deadline, stop) else {
            if stop.load(Ordering::Acquire) {
                return Err(AppError::stale());
            }
            return Err(err("videoRelayTimeout", "The remote video server did not assign a relay."));
        };
        if kind == 0x52 && body.len() >= 40 && body[..20] == uid[..] {
            let ip = Ipv4Addr::new(body[31], body[30], body[29], body[28]);
            let port = u16::from_le_bytes([body[26], body[27]]);
            if allow(ip) && port > 0 {
                break (body[20..24].to_vec(), SocketAddr::new(ip.into(), port));
            }
        }
    };
    let mut relay = open(relay, Duration::from_millis(200))
        .ok_or_else(|| err("videoNetwork", "Cannot connect to the remote video relay."))?;
    let mut join = uid.to_vec();
    join.extend_from_slice(&token);
    join.extend_from_slice(&[0; 4]);
    relay
        .write_all(&join)
        .map_err(|_| err("videoNetwork", "Cannot connect to the remote video relay."))?;
    // The relay answers with both public endpoints (48 raw bytes) once the camera has joined.
    let (mut paired, mut got) = ([0u8; 48], 0);
    let deadline = Instant::now() + Duration::from_secs(10);
    while got < paired.len() {
        if stop.load(Ordering::Acquire) {
            return Err(AppError::stale());
        }
        let joined = Instant::now() < deadline
            && match relay.read(&mut paired[got..]) {
                Ok(n) => {
                    got += n;
                    n > 0
                }
                Err(e) => retryable(&e),
            };
        if !joined {
            return Err(err("videoPunchTimeout", "The camera did not join the remote video session."));
        }
    }
    Ok(relay)
}
pub(super) fn connect(id: &str, provisioned: &[Ipv4Addr], stop: &AtomicBool) -> Result<TcpStream> {
    if stop.load(Ordering::Acquire) {
        return Err(AppError::stale());
    }
    let uid = uid(id)?;
    let servers = if provisioned.is_empty() {
        &SERVERS[..]
    } else {
        provisioned
    };
    let servers: Vec<_> = servers.iter().map(|ip| SocketAddr::new((*ip).into(), 443)).collect();
    handshake(&servers, &uid, global, stop)
}
fn handshake(
    servers: &[SocketAddr],
    uid: &[u8; 20],
    allow: fn(Ipv4Addr) -> bool,
    stop: &AtomicBool,
) -> Result<TcpStream> {
    let deadline = Instant::now() + Duration::from_secs(8);
    let cancel = Arc::new(AtomicBool::new(false));
    let (tx, rx) = mpsc::channel();
    for server in servers {
        let (tx, server, uid, cancel) = (tx.clone(), *server, *uid, cancel.clone());
        std::thread::spawn(move || {
            let _ = tx.send(ask(server, uid, deadline, cancel));
        });
    }
    drop(tx);
    let mut refused = false;
    let mut last_error = None;
    loop {
        if stop.load(Ordering::Acquire) {
            cancel.store(true, Ordering::Release);
            return Err(AppError::stale());
        }
        match rx.recv_timeout(Duration::from_millis(100)) {
            Ok(Some((stream, buffer, 0))) => {
                match complete_relay(stream, buffer, uid, allow, stop) {
                    Ok(relay) => {
                        cancel.store(true, Ordering::Release);
                        return Ok(relay);
                    }
                    Err(error) => {
                        if stop.load(Ordering::Acquire) {
                            cancel.store(true, Ordering::Release);
                            return Err(AppError::stale());
                        }
                        last_error = Some(error);
                    }
                }
            }
            Ok(Some(_)) => refused = true,
            Ok(None) | Err(mpsc::RecvTimeoutError::Timeout) => {
                if Instant::now() >= deadline {
                    break;
                }
            }
            Err(mpsc::RecvTimeoutError::Disconnected) => break,
        }
    }
    cancel.store(true, Ordering::Release);
    if let Some(error) = last_error {
        return Err(error);
    }
    Err(if refused {
        rejection()
    } else {
        err("videoRelayDiscovery", "The Xiaomi remote video server returned no camera connection details.")
    })
}
#[cfg(test)]
mod tests {
    use super::*;
    use std::net::TcpListener;
    fn hex(s: &str) -> Vec<u8> {
        (0..s.len()).step_by(2).map(|i| u8::from_str_radix(&s[i..i + 2], 16).unwrap()).collect()
    }
    fn read_message(stream: &mut TcpStream, buffer: &mut Vec<u8>) -> Vec<u8> {
        loop {
            if let Some(m) = unframe(buffer, true).unwrap() {
                return m;
            }
            let mut chunk = [0u8; 512];
            let n = stream.read(&mut chunk).unwrap();
            assert!(n > 0);
            buffer.extend_from_slice(&chunk[..n]);
        }
    }
    #[test]
    fn frames_match_mi_home_capture() {
        let mut reply = hex("000868009de8330ca3dcd771a9a635cc");
        assert_eq!(unframe(&mut reply, true).unwrap().unwrap(), hex("f155000400000000"));
        assert!(reply.is_empty());
        // Byte-identical to Mi Home's ping, checksum included.
        let ping = hex("00046800000089bec208816c");
        // A 0x53 hello in Mi Home's layout with a made-up UID and address.
        let hello = hex("0038680004fd15163bf8999623f8dabe755ac63c3baad78d3e21c2f646743ac5751e6c6fa6b6137bd8fd8cf899a2ea5845a829cc9525932da394e79662b0f436");
        assert_eq!(checksum(&hello[8..]), [0x15, 0x16]);
        assert_eq!(frame(&[0xf1, 0xe0, 0, 0], true).unwrap(), ping);
        assert_eq!(frame(&[0xf1, 0xe0, 0, 0], false).unwrap()[8..], [0xf1, 0xe0, 0, 0]);
        let mut short = hex("0002680000000000aaaa");
        assert!(unframe(&mut short, true).is_err());
    }
    #[test]
    fn rendezvous_assigns_relay_and_camera_joins() {
        let id = uid("ABCDEF-123456-GHIJK").unwrap();
        let (server, relay) = (TcpListener::bind("127.0.0.1:0").unwrap(), TcpListener::bind("127.0.0.1:0").unwrap());
        let servers = [server.local_addr().unwrap()];
        let relay_addr = relay.local_addr().unwrap();
        let rendezvous = std::thread::spawn(move || {
            let (mut s, _) = server.accept().unwrap();
            let mut buffer = Vec::new();
            let first = read_message(&mut s, &mut buffer);
            assert_eq!(&first[..4], &[0xf1, 0x53, 0, 0x34]);
            assert_eq!(&first[4..24], &id);
            assert_eq!(&first[48..56], &[0, 5, 6, 4, 0, 0, 0, 0]);
            s.write_all(&frame(&pack(0x55, &[0; 4]), true).unwrap()).unwrap();
            let second = read_message(&mut s, &mut buffer);
            assert_eq!(&second[52..56], &[1, 0, 0, 0]);
            let SocketAddr::V4(v4) = relay_addr else { panic!() };
            let mut body = id.to_vec();
            body.extend_from_slice(&[9, 8, 7, 6]);
            body.extend_from_slice(&address(*v4.ip(), v4.port()));
            body.extend_from_slice(&[0; 8]);
            s.write_all(&frame(&pack(0x52, &body), true).unwrap()).unwrap();
        });
        let joined = std::thread::spawn(move || {
            let (mut s, _) = relay.accept().unwrap();
            let mut join = [0u8; 28];
            s.read_exact(&mut join).unwrap();
            assert_eq!(&join[..20], &id);
            assert_eq!(&join[20..], &[9, 8, 7, 6, 0, 0, 0, 0]);
            s.write_all(&[0; 48]).unwrap();
        });
        let any: fn(Ipv4Addr) -> bool = |_| true;
        let stream = handshake(&servers, &id, any, &AtomicBool::new(false)).unwrap();
        assert_eq!(stream.peer_addr().unwrap(), relay_addr);
        rendezvous.join().unwrap();
        joined.join().unwrap();
    }
    #[test]
    fn refusal_is_reported_and_private_relays_are_never_dialed() {
        let id = uid("ABCDEF-123456-GHIJK").unwrap();
        let server = TcpListener::bind("127.0.0.1:0").unwrap();
        let servers = [server.local_addr().unwrap()];
        let refuse = std::thread::spawn(move || {
            let (mut s, _) = server.accept().unwrap();
            read_message(&mut s, &mut Vec::new());
            s.write_all(&frame(&pack(0x55, &[0xfd, 0, 0, 0]), true).unwrap()).unwrap();
            let (mut s, _) = server.accept().unwrap();
            let mut buffer = Vec::new();
            read_message(&mut s, &mut buffer);
            s.write_all(&frame(&pack(0x55, &[0; 4]), true).unwrap()).unwrap();
            read_message(&mut s, &mut buffer);
            let mut body = id.to_vec();
            body.extend_from_slice(&[1, 2, 3, 4]);
            body.extend_from_slice(&address(Ipv4Addr::new(192, 168, 1, 5), 443));
            body.extend_from_slice(&[0; 8]);
            s.write_all(&frame(&pack(0x52, &body), true).unwrap()).unwrap();
        });
        let stop = AtomicBool::new(false);
        let error = handshake(&servers, &id, global, &stop).unwrap_err();
        assert_eq!(error.kind, "videoRelayRejected");
        // The private relay endpoint is ignored; the server then closes without another offer.
        let error = handshake(&servers, &id, global, &stop).unwrap_err();
        assert_eq!(error.kind, "videoRelayTimeout");
        refuse.join().unwrap();
    }
}
