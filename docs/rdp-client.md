# RDP client engine

Remote's RDP connections run on an RDP client engine adapted from the
[`ironrdp-client`](https://crates.io/crates/ironrdp-client) crate (version 0.1.0,
part of [IronRDP](https://github.com/Devolutions/IronRDP) by Devolutions and
contributors, MIT OR Apache-2.0). The code lives in `src/protocols/rdp_client/`,
with the original licence notice in `LICENSE-MIT` next to it. Since December 2026
the engine runs on the IronRDP 0.14 library series (connector 0.14, session 0.15,
pdu 0.12), which the graphics pipeline work (#52) needs; see "Library update" below.

## Why it is part of Remote

The published crate has two limits that Remote cannot work around from outside:

1. **Performance flags are hard-coded.** The crate always sends its default flags
   (wallpaper shown, outline-only window dragging, no menu animations, font
   smoothing on). Remote's per-connection settings for wallpaper, window contents
   while dragging, menu animations, themes and font smoothing were ignored (#28).
2. **Audio is never advertised** unless the crate's own `sound` feature is built in.
   That feature plays sound on the machine running Remote (through the system
   sound stack), not in the user's browser, and pulls in native audio libraries.
   Remote needs to receive the audio itself and forward it to the browser (#25).

Patching the crate only for local builds would break `cargo install remoted`, so
the engine is carried inside the `remoted` crate instead.

## What differs from upstream

- **Feature flags resolved at copy time.** Upstream `#[cfg(feature = "...")]`
  markers were replaced mechanically: `clipboard`, `rdpdr` and `rustls` became
  `all()` (always on); `sound`, `gateway`, `dvc-pipe-proxy`, `dvc-com-plugin`,
  `smartcard`, `qoi`, `qoiz` and `native-tls` became `any()` (always off). The
  code is otherwise unchanged, which keeps upstream diffs small.
- **Module paths**: `crate::config`, `crate::rdp`, `crate::ws` and
  `crate::clipboard` became `super::...`; `lib.rs` became `mod.rs`.
- **Two additions** (the functional change, identical to the upstream patch):
  - `ConfigBuilder::with_performance_flags(flags)` sets the Client Info PDU
    performance flags; the default stays upstream's default.
  - `ConfigBuilder::with_external_audio(true)` advertises audio playback while the
    caller supplies its own RDPSND channel through `with_static_channel`. Remote
    uses this to forward PCM audio to the browser (`WebAudioBackend` in
    `src/protocols/rdp.rs`).
- **Later Remote-only additions** (not in the upstream patch; re-apply after a sync):
  - `ConfigBuilder::with_keyboard_layout(id)` sends the Windows keyboard layout
    at connect instead of `0` (#6).
  - `RdpInputEvent::SuppressOutput(bool)` pauses and resumes screen updates with
    the Suppress Output PDU while a session's tab or pane is hidden (#7).
  - `ConfigBuilder::with_audio_capture(true)` sets INFO_AUDIOCAPTURE in the Client
    Info PDU, which Windows needs before it opens the microphone channel (#37). The
    connector has no option for this flag, so `audio_capture.rs` wraps the TLS
    stream and sets that one bit on the outgoing Client Info PDU (once, no length
    change; covered by a test that decodes the PDU). The microphone channel itself
    (AUDIO_INPUT, MS-RDPEAI) is Remote code in `src/protocols/rdp_mic.rs`, attached
    with `with_dvc`.
  - `ConfigBuilder::with_remote_app(true)` asks for a RemoteApp session (#11). The
    same wrapper in `audio_capture.rs` adds INFO_RAIL to the Client Info PDU and
    re-encodes every Confirm Active PDU with the Remote Programs and Window List
    capability sets (tested by decoding both). `rail_windows.rs` reads the window
    orders from the Fast-Path updates (read only; the session still ignores them)
    and `active_session` blanks the picture outside the visible windows, so moved
    and closed windows leave no trails; the floating language bar is left out. The
    RemoteApp channel itself ("rail", MS-RDPERP: handshake, system parameters,
    Client Execute, Execute Result) is Remote code in `src/protocols/rdp_remote_app.rs`,
    attached with `with_static_channel`. Windows moves and sizes windows itself
    (the client status does not allow local move/size).
  - `ConfigBuilder::with_legacy_security(true)` connects with the old Standard RDP
    Security of Windows XP and Server 2003 (#42), which the connector refuses on
    purpose. `legacy_security.rs` wraps the TCP stream instead of TLS and translates
    without touching the library: it asks for the old security in the Connection
    Request and shows the library "TLS selected" in the Confirm (the caller skips
    the TLS step); it re-encodes the Connect Initial with the RC4 key sizes, no
    message channel and no newer core fields (XP drops the connection on them), and
    reads the server random and certificate from the Connect Response before showing
    the library "no encryption"; it sends the Security Exchange PDU in front of the
    Client Info PDU, derives the session keys (MS-RDPBCGR 5.3.5), then signs and
    RC4-encrypts every slow-path and fast-path PDU (and decrypts and strips them on
    the way in), renewing the keys every 4096 packets. It also expands XP's bare
    4-byte Deactivate All into the full PDU the library reads, and fixes drive
    redirection for servers before RDPDR 1.12: the Client Announce Reply gets the
    server's version and a client-chosen ID (the library echoes the server's
    placeholder, which XP ignores), and drives get their real DOS name instead of
    "ignored". NLA is off and automatic sign-in on for these connections. Tests play
    the server side.
  - Sound from these servers: `ironrdp-rdpsnd` only handles the Wave2 PDU of RDPSND
    8, so legacy connections use Remote's own channel in `src/protocols/rdp_legacy_sound.rs`
    (PCM 16-bit stereo 22.05 kHz, Wave Info + Wave PDU, doubled to 44.1 kHz for the
    browser).
  - `bitmap_stride.rs` crops bitmap tiles whose stored width (rounded up to four
    pixels by XP and Server 2003) is wider than their rectangle before the frame
    reaches `ironrdp-session`, which decodes at the stored width but draws at the
    rectangle's (diagonal stripes). Worth reporting upstream.

Compression after a resize: up to `ironrdp-session` 0.11, the engine rebuilt the
fast-path processor with `bulk_decompressor: None` during the Deactivation-Reactivation
Sequence (Windows runs one after every resize), while Windows continued its compression
history, so the first update after a resize failed ("NCRUSH: history offset too small").
Remote therefore connects with `with_compression(false)` (see `src/protocols/rdp.rs`).
Since `ironrdp-session` 0.15, `ActiveStage::reactivate` keeps the history, so
compression can be turned back on once tested across resizes.

## Library update (December 2026)

The engine moved from the IronRDP 0.10 series (connector 0.10, session 0.11, pdu 0.9) to
the 0.14 series (connector 0.14, session 0.15, pdu 0.12, rdpdr 0.10, dvc 0.11). The
upstream `ironrdp-client` was not copied again: version 0.3.0 grew from about 1,400 to
over 10,000 lines in `rdp.rs` alone (cloud, Teams, USB, camera and many other features
Remote does not use). Remote's copy was ported to the new library interfaces instead:

- `ironrdp_connector::Config`: the fields added since 0.10 are set to what 0.10 sent
  (LAN connection type, RDP 5 version, no graphics pipeline yet, RemoteApp and the
  microphone flag still set by Remote's own wrapper in `audio_capture.rs`). Sound uses
  `audio_playback_mode` instead of the deprecated `enable_audio_playback`.
- `connect_finalize` returns a `ConnectionOutcome`; the engine does not follow server
  redirections (`into_connected`). `step` and `ActiveStage::process` take the time a
  frame was read (`last_read_at`), which the library uses for bandwidth measurement.
- Deactivation-Reactivation uses `ActiveStage::reactivate`, which keeps the compression
  history and the negotiated static channel chunk size.
- New `ActiveStageOutput` kinds (monitor layout, windowing orders, logon notices,
  reconnect cookies, keyboard indicators and others) are logged at debug level and
  otherwise ignored, as before.
- `ironrdp-cliprdr-native` is no longer a dependency. Remote always selects
  `ClipboardType::Disable` and attaches its browser clipboard itself; since 0.10 the
  native crate brings X11 and Wayland support, which a server does not need.
- `network.rs` is a copy of `ironrdp-tokio`'s `ReqwestNetworkClient` (Kerberos KDC over
  TCP, UDP or a KDC proxy over HTTPS) on Remote's own `reqwest` 0.12. The library's
  `reqwest` feature needs `reqwest` 0.13 as a second HTTP client and, without further
  features, cannot reach a KDC proxy over HTTPS.
- Drives (`src/protocols/rdp_drive.rs`): the new request kinds (flush, query and set
  security) are routed to the right drive; a read-only drive also refuses permission
  changes. `reset` closes open files and print jobs when Windows restarts the channel,
  and an oversized print write stops its job (`reject_printer_write`).
- The library now only passes print jobs for a printer that Windows asked for and
  accepted; the print test plays the full device channel setup.
- Legacy RDP: `ironrdp-rdpdr` 0.10 picks its own client ID for servers before RDPDR
  1.12 and refuses a Client ID Confirm that does not repeat it, so `fix_rdpdr_reply`
  now only sets XP's version in the reply. XP and Server 2003 leave the IME file name
  of their Input capability set filled with leftover memory, which the library refuses
  when it is not valid UTF-16 (the connection then failed now and then, also before the
  update); `blank_server_ime_name` blanks it.

## Graphics pipeline (#52)

`graphics.rs` registers the graphics pipeline channel (MS-RDPEGFX) and
`with_graphics_pipeline` sets the matching connect flag. Windows then sends the screen
in its newer formats (RemoteFX Progressive, ClearCodec, Planar, solid fills, surface
caches); `ironrdp-session` decodes them into the same session image, so the picture
path, recording and session sharing are unchanged. A resize completes through the
pipeline's graphics reset instead of a reactivation.

- Without video (the browser cannot play it, or the session is recorded) every capability
  set carries `AVC_DISABLED`. The small cache (16 MB) is asked for, to keep each session
  light. Video is described below.
- Used for desktops only. Legacy RDP (XP, Server 2003) has no pipeline; single apps stay
  on the classic updates for now, as Windows sends each app window as its own surface
  there (`WindowSurfaceUpdates`).
- Measured against 0.35.1 on Windows 11, 1600x900, LAN mode, release builds:

  | Test (20 s)            | Server CPU    | From Windows    | Memory         |
  |------------------------|---------------|-----------------|----------------|
  | Dragging a window      | 14.2% → 11.0% | 6.5 MB → 0.4 MB | 90 MB → 123 MB |
  | Text scrolling quickly | 51.3% → 38.9% | 63 MB → 5 MB    | 87 MB → 115 MB |
  | Start menu, idle       | about equal   | 0.7 MB → 0.06 MB| +30 MB         |

  The browser got slightly more pictures in the same time (smoother movement).

### Video to the browser

When the browser can play H.264 (`VideoDecoder`, which browsers offer on HTTPS pages and on
`localhost` only), it opens the session with `video=1`, and Remote offers Windows the same
channel versions with video allowed (`offered_video_capabilities`). Windows decides on its own when to use video: for moving content
(a playing video, an animation) it switches the screen to H.264, and for text and windows
it goes back to its picture formats.

Since Windows also copies and caches parts of the screen that video painted, the browser
builds the screen itself while video is on (`createGraphicsScreen` in `frontend/app.js`):

- `BrowserGraphics` records every graphics command in order (surfaces, fills, copies,
  cache, bitmaps already decoded by the library, end of frame), and the session loop sends
  them as one packet `[0x07, command*]` per round. The command layout is in `graphics.rs`.
- `BrowserDecoder` hands the library's H.264 data to the browser untouched and answers
  "pending". The browser decodes it and answers `[0x13, seq, width, height]`; only then
  does the library paint the picture and acknowledge the frame to Windows, so Windows never
  runs ahead of the browser. The picture the library paints is a placeholder whose pixels
  name their picture and position, so the parts it cuts out tell the browser what to draw.
- A browser that loses the video (decode error, no key frame) asks for `video_restart`;
  Remote then restarts the graphics channel (versions 10.3 to 10.7), which clears both
  sides and starts the video from a key frame. A viewer joining a shared session gets the
  same fresh start.
- In internet mode, larger bitmaps go as PNG; the video itself is not repacked.

Measured on Windows 11 without a graphics card (release builds, 1600x900 window, an
animation playing for 20 s, LAN mode):

| | Server CPU | From Windows | To the browser |
|---|---|---|---|
| Pictures (graphics channel, no video) | 77% | 18.8 MB | 2,704 MB |
| Video to the browser | 13% | 5.7 MB | 5.6 MB |

### Viewers, recordings and graphics cards

- **Viewers who cannot play video.** A share link viewer's browser says whether it plays
  video (`video=1` on the share socket). While anyone watching cannot, the hub sends
  `video_allowed: false` and the engine reconnects to Windows with video switched off
  (`ReconnectForVideo`), and on again once they leave. A restart of the graphics channel
  with `AVC_DISABLED` is not enough: Windows 11 confirms it and keeps sending H.264.
- **Recordings** keep the graphics commands (packet 0x07) as sent, video included. The
  recording cannot make a whole picture without decoding the video, so a place to jump to
  is each fresh start of the channel: every start begins a packet of its own, and the hub
  asks for one about once a minute, in a quiet moment (no video for 3 s, at most 3 minutes
  apart), since Windows sends moving parts as bitmaps for a few seconds after a start.
  Plain bitmaps are stored as PNG from 256 pixels (`with_png_bitmaps`); live, on the local
  network, they stay plain, which the browser draws fastest. The player draws in order and
  unpacks the pictures of the next 40 events ahead; its clock waits while drawing is behind.
- **Graphics cards.** Windows uses the card's video encoder only with the group policies
  "Use hardware graphics adapters for all Remote Desktop Services sessions", "Configure
  H.264/AVC hardware encoding" and "Prioritize H.264/AVC 444 graphics mode". It then sends
  the whole screen as two-stream video (AVC444v2); the browser shows the main stream.
  Measured on Windows 11 with an entry-level workstation graphics card, the same animation:

| | Server CPU | Pictures per second | 97 s recorded |
|---|---|---|---|
| No card (test VM) | 15% | mixed with bitmaps | 500-700 MB |
| Card draws, software encoding | 12% | 32 | 86 MB |
| Card draws and encodes | 15% | 36 | 22 MB |

Turning a model in a 3D CAD program for 20 s on the same host (all three policies):

| | Server CPU | Pictures per second | To the browser |
|---|---|---|---|
| Video | 13% | about 30 | 5-7 MB |
| No video, internet mode (pictures compressed) | 170% | 35 | 337 MB |
| No video, LAN mode | 82% | 35 | 2,353 MB |

## Syncing with a new upstream release

Since `ironrdp-client` 0.3.0 the upstream engine is far larger than Remote needs (see
"Library update"). Prefer porting Remote's copy to new library versions, following the
compiler, over copying upstream again. A full re-copy, if ever wanted:

1. Copy `config.rs`, `rdp.rs`, `ws.rs` and `clipboard.rs` from the new
   `ironrdp-client` source into `src/protocols/rdp_client/`.
2. Repeat the feature-flag and module-path replacements listed above.
3. Re-apply `docs/upstream/ironrdp-client-performance-flags-external-audio.patch`
   (`patch -p1` from a directory where `src/` is the crate source), unless
   upstream has merged an equivalent change, and the later Remote-only additions.
4. Check the crate's dependency list against the "RDP client engine" block in
   `Cargo.toml`, then build and test an RDP session with sound and drive
   redirection.

## Going back to the published crate

The patch in `docs/upstream/` applies to a clean `ironrdp-client` 0.1.0 checkout
and has been compile-checked there. If IronRDP accepts it (or adds equivalent
options), Remote can switch back to the published crate: remove
`src/protocols/rdp_client/`, restore the `ironrdp-client` dependency, and point
the two `use` lines at the top of `src/protocols/rdp.rs` back to it.
