<h1 align="center">Mi Home Desktop · Xiaomi Home desktop client for Windows</h1>

<p align="center">Control smart home devices by room, pin desktop widgets and watch multiple Xiaomi cameras on one screen.</p>

<p align="center"><a href="README.md" lang="fa">فارسی</a> · <strong>English</strong></p>

<p align="center">
  <a href="https://github.com/akmfad1/mi-home-desktop/releases/latest"><img alt="Latest release" src="https://img.shields.io/github/v/release/akmfad1/mi-home-desktop?style=for-the-badge&amp;label=release&amp;color=2563eb"></a>
  <a href="https://github.com/akmfad1/mi-home-desktop/releases"><img alt="Total downloads" src="https://img.shields.io/github/downloads/akmfad1/mi-home-desktop/total?style=for-the-badge&amp;label=downloads&amp;color=0e7490"></a>
</p>

<p align="center">
  <a href="https://github.com/akmfad1/mi-home-desktop/releases/latest"><strong>Download for Windows</strong></a> ·
  <a href="https://mijia.panda626.site/">Website</a> ·
  <a href="https://mijia.panda626.site/demo/">Live demo</a> ·
  <a href="docs/MCP.md">MCP guide</a> ·
  <a href="https://github.com/akmfad1/mi-home-desktop/issues">Issues</a>
</p>

Mi Home Desktop (米家桌面版) is an independent, open-source client for Xiaomi Home, also known as Mi Home. Scan the sign-in QR code with the mobile app to access the homes and devices on your Xiaomi account. The built-in Model Context Protocol (MCP) server also connects compatible AI assistants to your smart home.

![Mi Home Desktop home screen with a room selector and device control cards](docs/screenshots/home.webp)

## About this branch

This repository ([akmfad1/mi-home-desktop](https://github.com/akmfad1/mi-home-desktop)) is a personal fork of [mijia-desktop](https://github.com/ALittlePandaMan/mijia-desktop). The `cloud-punch-route` branch adds the following to the upstream code:

- **TCP 443 camera route.** When a camera is not reachable on the local network and the rendezvous servers do not answer on UDP 32100, the app falls back to TCP 443, as the Mi Home app does, and streams live video through a TCP relay. On the live-view path this route is tried after the UDP relay and before UDP hole punching. The implementation is in [`src-tauri/src/camera/relay_tcp.rs`](src-tauri/src/camera/relay_tcp.rs) and has been tested with a real camera.
- **Reworked UDP punch route** that handshakes with every rendezvous server the Xiaomi cloud provides for the camera.
- **English interface.** The UI, tray menu, settings, camera section and general error messages are translated to English, and the app and installer are named "Mi Home Desktop". Device-specific pages are still in Chinese.

The download on this repository is built from this branch and includes all of these changes. [Upstream releases](https://github.com/ALittlePandaMan/mijia-desktop/releases) do not.

## Download and get started

Mi Home Desktop supports **Windows 10 and 11 (x64)** and requires Microsoft Edge WebView2 Runtime. Get the portable ZIP from [this repository's releases](https://github.com/akmfad1/mi-home-desktop/releases/latest).

- **Portable (`mi-home-desktop-v…-windows-x64-portable.zip`).** Extract the entire archive into one folder and run `mijia-desktop.exe`. No installation is needed. For hardware telemetry the app uses an installed telemetry service, or falls back to Windows user-mode APIs and AIDA64 shared memory when enabled.
- **Installer.** This repository does not publish an installer yet, because building its telemetry service needs .NET SDK 10.0.404. You can [build it from source](#run-from-source).
- **In-app updates** point to signed releases on this repository (`akmfad1/mi-home-desktop`) and work from **Settings → About** for both the portable archive and the installer. If you are running an earlier build of this branch, download a new release manually once from [this repository's releases](https://github.com/akmfad1/mi-home-desktop/releases/latest) so future updates apply in-app.

After launching the app, scan the QR code with the Xiaomi Home mobile app, confirm sign-in, and choose a home. Available controls depend on the device model, firmware, and account permissions. [Platform support and data](docs/PLATFORMS.md) · [In-app updates](docs/APP_UPDATES.md) · [Device coverage](docs/DEVICE_COVERAGE.md)

On restricted networks, open **Settings → Network** to configure Xiaomi Home sign-in and cloud requests. **System** and **Direct** take effect immediately. For **Custom proxy**, enter an HTTP or HTTPS proxy address with a port, add a username and password if needed, and select **Save** next to the address. The app stores proxy credentials in the system credential manager. Switching away from the custom proxy clears its settings, so you’ll need to re-enter them to use it again. Local devices still connect directly. You can open Settings from the system tray before signing in.

## Features

- **Device control.** Browse homes and rooms, check readings and control supported devices from their cards. Drag cards to reorder them. Models with extra shortcuts or readings can use a larger card.
- **Desktop widgets.** Pin device cards to the Windows desktop and configure the grid, spacing and layout separately for each monitor. [Desktop widgets guide](docs/DESKTOP_WIDGETS.md)
- **Multi-camera monitoring.** View cameras from one or more homes together in full screen. Supported models also offer playback, two-way audio, snapshots and recording. If playback fails, open **Diagnostics** and select **Copy JSON**. [Video playback and compatibility](docs/VIDEO_PLAYBACK.md)
- **MCP integration.** Ask a compatible AI assistant to control devices, read sensors or run scenes. Xiaomi Home's cloud service matches devices and processes commands. [MCP setup](docs/MCP.md)
- **Plugin store.** Find, install and manage independent plugins.

### Multi-camera view

![Mi Home Desktop monitor mode displaying four cameras in a two-by-two grid](docs/screenshots/monitor.webp)

The screenshots use simulated devices and synthetic camera footage.

## Plugins

1. Open **Settings → Plugins → Store**, then search for a plugin and install it. To install from a GitHub repository or release link, paste it into the search box and click **View plugin**. To install a release ZIP, click **Upload local file** and select `mijia-plugin.zip`.
2. For a version outside the store catalog, review the requested permissions and enter the repository name or plugin ID shown. Enable the plugin under **Installed**. Click the gear button to configure it or manage versions.

Starting with v0.1.5, the client uses API v2 plugins. If an installed plugin reports that it uses the older API, uninstall it and install its API v2 version from the store or a local ZIP.

For example, search for **MCHOSE HUB** to manage compatible MCHOSE mice and keyboards over wired USB or a 2.4 GHz receiver. MCHOSE HUB v0.1.1 uses API v2. The store offers v0.1.0 to older clients. [MCHOSE HUB v0.1.1](https://github.com/ALittlePandaMan/mijia-desktop-plugin-MCHOSE-HUB/releases/tag/v0.1.1) · [Plugin registry](https://github.com/ALittlePandaMan/mijia-desktop-plugin-registry)

Use the SDK and examples to build, package, and publish a plugin independently. Once the registry lists it, users can find it by name in the store. [Plugin development (Chinese)](docs/PLUGIN_DEVELOPMENT.md) · [Publishing and store listings (Chinese)](docs/PLUGIN_PUBLISHING.md)

## Run from source

[![Build status](https://github.com/ALittlePandaMan/mijia-desktop/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/ALittlePandaMan/mijia-desktop/actions/workflows/ci.yml)

The client is built with Tauri 2, Rust and TypeScript. Install Git, Node.js, Rust and the [Tauri system prerequisites](https://v2.tauri.app/start/prerequisites/), then run the following commands. The default branch of this repository is `cloud-punch-route`.

```bash
git clone https://github.com/akmfad1/mi-home-desktop.git
cd mi-home-desktop
npm ci
npm run tauri -- dev
```

To build the Windows installer, use .NET SDK 10.0.404 and run `pwsh -File scripts/stage-windows-telemetry.ps1` to stage the telemetry service before running the Tauri bundler.

## Feedback and license

Read the [changelog](CHANGELOG.md) or report an issue with the app version, Windows version and steps to reproduce. Remove personal information before posting. [GitHub Issues](https://github.com/akmfad1/mi-home-desktop/issues) App issues unrelated to this branch's changes can also go to the [upstream tracker](https://github.com/ALittlePandaMan/mijia-desktop/issues).

Mi Home Desktop is a third-party project unaffiliated with Xiaomi. The original code is distributed under the [MIT license](LICENSE). Assets, fonts and dependencies retain their respective licenses. [Third-party notices](docs/THIRD_PARTY_NOTICES.md)
