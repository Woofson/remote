use super::hub::HubSocket as WebSocket;
use axum::extract::ws::Message;
use futures_util::{SinkExt, StreamExt};
use super::rdp_client::config::{ClipboardType, ConfigBuilder, Destination};
use super::rdp_client::rdp::{RdpClient, RdpInputEvent, RdpOutputEvent};
use ironrdp_cliprdr::backend::{ClipboardMessage, CliprdrBackend};
use ironrdp_cliprdr::pdu::{
    ClipboardFormat, ClipboardFormatId, ClipboardGeneralCapabilityFlags, FileContentsRequest,
    FileContentsResponse, FormatDataRequest, FormatDataResponse, LockDataId,
    OwnedFormatDataResponse,
};
use ironrdp_connector::ConnectorErrorKind;
use ironrdp_pdu::input::fast_path::{FastPathInputEvent, KeyboardFlags};
use ironrdp_pdu::input::mouse::{MousePdu, PointerFlags};
use ironrdp_pdu::rdp::capability_sets::MajorPlatformType;
use ironrdp_pdu::rdp::client_info::PerformanceFlags;
use ironrdp_rdpsnd::pdu::{AudioFormat, PitchPdu, VolumePdu, WaveFormat};
use serde_json::json;
use smallvec::smallvec;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use tokio::sync::mpsc;
use tracing::{error, info, warn};

pub struct RdpConnectionParams {
    pub host: String,
    pub port: u16,
    pub username: Option<String>,
    pub password: Option<String>,
    pub domain: Option<String>,
    pub ignore_cert: bool,
    pub width: u16,
    pub height: u16,
    pub color_depth: u32,
    pub enable_audio: bool,
    pub disable_wallpaper: bool,
    pub disable_full_window_drag: bool,
    pub disable_menu_animations: bool,
    pub disable_themes: bool,
    pub font_smoothing: bool,
    /// Drives offered as `\\tsclient\<name>`; empty disables drive redirection.
    pub drives: Vec<super::rdp_drive::DriveSpec>,
    /// Virtual printer (#36): print jobs saved as PDF in the user's Files.
    pub printer: Option<super::rdp_print::PrinterSpec>,
    /// Microphone from the browser (#37).
    pub enable_microphone: bool,
    pub keyboard_layout: Option<String>,
    /// Single app (#11): program started instead of the desktop, and its starting folder.
    pub app_program: Option<String>,
    pub app_folder: Option<String>,
    /// Several apps in one session (#50): checks that the user may open another app connection
    /// in this session (same machine and Windows account) and returns what to start.
    pub app_launcher: Option<AppLauncher>,
    /// Legacy RDP (#42): the old RC4 security of Windows XP and Server 2003 (no TLS, no NLA).
    pub legacy_security: bool,
    /// Video (#52): the browser can play H.264 and the session is not recorded, so Windows may
    /// send video, which goes to the browser as it is.
    pub video: bool,
    /// The connection's network setting is "internet": larger pictures go compressed.
    pub internet: bool,
}

/// Checks an app connection the browser wants started in the running session (#50): its
/// program, or a sentence saying why not.
pub type AppLauncher = Arc<dyn Fn(&str) -> Result<super::rdp_remote_app::AppSpec, String> + Send + Sync>;

/// Binary packet type for audio sent to the browser: `[0x10, PCM s16le stereo 44.1 kHz ...]`.
const AUDIO_PACKET: u8 = 0x10;

/// The one audio format offered to the server. Windows always offers it; offering a single
/// format keeps the server's format numbers unambiguous. (Windows XP and Server 2003 use
/// their own channel, `rdp_legacy_sound`.)
const WEB_AUDIO_FORMATS: [AudioFormat; 1] = [AudioFormat {
    format: WaveFormat::PCM,
    n_channels: 2,
    n_samples_per_sec: 44_100,
    n_avg_bytes_per_sec: 44_100 * 4,
    n_block_align: 4,
    bits_per_sample: 16,
    data: None,
}];

/// RDPSND backend that forwards the remote machine's sound to the browser as raw PCM.
#[derive(Debug)]
struct WebAudioBackend {
    ws_tx: mpsc::Sender<Message>,
}

impl ironrdp_rdpsnd::client::RdpsndClientHandler for WebAudioBackend {
    fn get_formats(&self) -> &[AudioFormat] {
        &WEB_AUDIO_FORMATS
    }

    fn wave(&mut self, _format: &AudioFormat, _ts: u32, data: std::borrow::Cow<'_, [u8]>) {
        let mut pkt = Vec::with_capacity(1 + data.len());
        pkt.push(AUDIO_PACKET);
        pkt.extend_from_slice(&data);
        // Never block the RDP session for sound: drop a chunk if the browser falls behind.
        let _ = self.ws_tx.try_send(Message::Binary(pkt));
    }

    fn set_volume(&mut self, _volume: VolumePdu) {}

    fn set_pitch(&mut self, _pitch: PitchPdu) {}

    fn close(&mut self) {}
}

/// Performance flags from the connection settings (wallpaper, window drag, animations, ...).
fn performance_flags(params: &RdpConnectionParams) -> PerformanceFlags {
    let mut f = PerformanceFlags::empty();
    f.set(PerformanceFlags::DISABLE_WALLPAPER, params.disable_wallpaper);
    f.set(PerformanceFlags::DISABLE_FULLWINDOWDRAG, params.disable_full_window_drag);
    f.set(PerformanceFlags::DISABLE_MENUANIMATIONS, params.disable_menu_animations);
    f.set(PerformanceFlags::DISABLE_THEMING, params.disable_themes);
    f.set(PerformanceFlags::ENABLE_FONT_SMOOTHING, params.font_smoothing);
    f
}

#[derive(Debug, Clone)]
struct WebCliprdrBackend {
    ws_tx: mpsc::Sender<Message>,
    input_tx: Arc<parking_lot::Mutex<Option<mpsc::UnboundedSender<RdpInputEvent>>>>,
    local_clipboard: Arc<parking_lot::Mutex<Option<String>>>,
    last_remote_clipboard: Arc<parking_lot::Mutex<Option<String>>>,
}

ironrdp_core::impl_as_any!(WebCliprdrBackend);

impl CliprdrBackend for WebCliprdrBackend {
    fn temporary_directory(&self) -> &str {
        "/tmp"
    }

    fn client_capabilities(&self) -> ClipboardGeneralCapabilityFlags {
        ClipboardGeneralCapabilityFlags::USE_LONG_FORMAT_NAMES
    }

    fn on_ready(&mut self) {
        info!("RDP Gateway: CLIPRDR virtual channel is active and ready");
        let has_local = self.local_clipboard.lock().is_some();
        if has_local {
            if let Some(tx) = self.input_tx.lock().as_ref() {
                let _ = tx.send(RdpInputEvent::Clipboard(
                    ClipboardMessage::SendInitiateCopy(vec![ClipboardFormat::new(ClipboardFormatId::CF_UNICODETEXT)])
                ));
            }
        }
    }

    fn on_request_format_list(&mut self) {
        let has_local = self.local_clipboard.lock().is_some();
        if has_local {
            if let Some(tx) = self.input_tx.lock().as_ref() {
                let _ = tx.send(RdpInputEvent::Clipboard(
                    ClipboardMessage::SendInitiateCopy(vec![ClipboardFormat::new(ClipboardFormatId::CF_UNICODETEXT)])
                ));
            }
        }
    }

    fn on_process_negotiated_capabilities(&mut self, _capabilities: ClipboardGeneralCapabilityFlags) {}

    fn on_remote_copy(&mut self, available_formats: &[ClipboardFormat]) {
        let mut target_format = None;
        for f in available_formats {
            if f.id() == ClipboardFormatId::CF_UNICODETEXT {
                target_format = Some(ClipboardFormatId::CF_UNICODETEXT);
                break;
            } else if f.id() == ClipboardFormatId::CF_TEXT && target_format.is_none() {
                target_format = Some(ClipboardFormatId::CF_TEXT);
            }
        }
        if let Some(fmt_id) = target_format {
            info!("RDP Gateway: Remote clipboard copy event detected ({:?}), requesting text data...", fmt_id);
            if let Some(tx) = self.input_tx.lock().as_ref() {
                let _ = tx.send(RdpInputEvent::Clipboard(
                    ClipboardMessage::SendInitiatePaste(fmt_id)
                ));
            }
        }
    }

    fn on_format_data_request(&mut self, request: FormatDataRequest) {
        let text_opt = self.local_clipboard.lock().clone();
        if let Some(text) = text_opt {
            if request.format == ClipboardFormatId::CF_UNICODETEXT {
                let mut utf16_bytes = Vec::with_capacity((text.len() + 1) * 2);
                for u in text.encode_utf16() {
                    utf16_bytes.extend_from_slice(&u.to_le_bytes());
                }
                utf16_bytes.extend_from_slice(&[0, 0]); // null terminator
                let response = OwnedFormatDataResponse::new_data(utf16_bytes);
                if let Some(tx) = self.input_tx.lock().as_ref() {
                    let _ = tx.send(RdpInputEvent::Clipboard(
                        ClipboardMessage::SendFormatData(response)
                    ));
                }
                return;
            } else if request.format == ClipboardFormatId::CF_TEXT {
                let mut ascii_bytes = text.into_bytes();
                ascii_bytes.push(0);
                let response = OwnedFormatDataResponse::new_data(ascii_bytes);
                if let Some(tx) = self.input_tx.lock().as_ref() {
                    let _ = tx.send(RdpInputEvent::Clipboard(
                        ClipboardMessage::SendFormatData(response)
                    ));
                }
                return;
            }
        }
        if let Some(tx) = self.input_tx.lock().as_ref() {
            let _ = tx.send(RdpInputEvent::Clipboard(
                ClipboardMessage::SendFormatData(OwnedFormatDataResponse::new_error())
            ));
        }
    }

    fn on_format_data_response(&mut self, response: FormatDataResponse<'_>) {
        if response.is_error() {
            warn!("RDP Gateway: Remote host responded with clipboard format error");
            return;
        }
        let data = response.data();
        if data.is_empty() {
            return;
        }
        let u16_slice: Vec<u16> = data
            .chunks_exact(2)
            .map(|c| u16::from_le_bytes([c[0], c[1]]))
            .take_while(|&c| c != 0)
            .collect();
        let text = if !u16_slice.is_empty() {
            String::from_utf16_lossy(&u16_slice)
        } else {
            String::from_utf8_lossy(data).trim_end_matches('\0').to_string()
        };

        if !text.is_empty() {
            let is_dup = self.last_remote_clipboard.lock().as_ref() == Some(&text);
            if !is_dup {
                *self.last_remote_clipboard.lock() = Some(text.clone());
                info!("RDP Gateway: Synchronizing remote clipboard to browser client ({} chars)", text.chars().count());
                let ws_tx = self.ws_tx.clone();
                tokio::spawn(async move {
                    let msg = serde_json::json!({
                        "type": "clipboard_sync",
                        "text": text
                    });
                    let _ = ws_tx.send(Message::Text(msg.to_string())).await;
                });
            }
        }
    }

    fn on_file_contents_request(&mut self, _request: FileContentsRequest) {}
    fn on_file_contents_response(&mut self, _response: FileContentsResponse<'_>) {}
    fn on_lock(&mut self, _data_id: LockDataId) {}
    fn on_unlock(&mut self, _data_id: LockDataId) {}
}

/// Format IronRDP ConnectorError with detailed inner SSPI / CredSSP / Negotiation causes
fn format_connector_error(err: &ironrdp_connector::ConnectorError, username: &str) -> String {
    let mut details = Vec::new();

    match err.kind() {
        ConnectorErrorKind::Credssp(sspi_err) => {
            let mut sspi_msg = format!("CredSSP Authentication Failed ({:?}): {}", sspi_err.error_type, sspi_err.description);
            if let Some(status) = sspi_err.nstatus {
                sspi_msg.push_str(&format!(" [NTSTATUS: {:?}]", status));
            }
            if username.contains('@') {
                sspi_msg.push_str(" — Tip for Windows 11: If this is a Microsoft Account, Windows RDP requires using your local account name (e.g. 'terje' or '.\\terje') instead of the email address, or disabling 'Only allow Windows Hello sign-in' in Windows Settings > Accounts > Sign-in options.");
            }
            details.push(sspi_msg);
        }
        ConnectorErrorKind::Negotiation(neg_err) => {
            details.push(format!("Protocol Negotiation Failure: {:?}", neg_err));
        }
        ConnectorErrorKind::AccessDenied => {
            details.push("Access Denied: Remote host rejected connection. Ensure account is in 'Remote Desktop Users' or 'Administrators' group".to_string());
        }
        ConnectorErrorKind::Reason(r) => {
            details.push(format!("Server Reason: {}", r));
        }
        ConnectorErrorKind::Encode(e) => {
            details.push(format!("PDU Encode Error: {}", e));
        }
        ConnectorErrorKind::Decode(e) => {
            details.push(format!("PDU Decode Error: {}", e));
        }
        _ => {}
    }

    let mut curr: Option<&dyn std::error::Error> = std::error::Error::source(err);
    while let Some(src) = curr {
        details.push(format!("Caused by: {}", src));
        curr = src.source();
    }

    // Legacy RDP (#42): say plainly what an old Windows machine needs.
    let all = details.join("; ");
    if all.contains("server selected STANDARD_RDP_SECURITY") || all.contains("standard RDP security") {
        return "This machine only offers the old Remote Desktop security of Windows XP or Server 2003. \
                Edit the connection and set Security to Legacy (only on a trusted network)."
            .to_string();
    }
    if let Some(at) = all.find("Legacy RDP: ") {
        let msg = &all[at + "Legacy RDP: ".len()..];
        return format!("Legacy RDP: {}", msg.split(';').next().unwrap_or(msg).trim());
    }

    if details.is_empty() {
        format!("{}", err)
    } else {
        details.join("; ")
    }
}

/// Map incoming browser mouse events (bitmask + coordinates) to IronRDP FastPath mouse events
fn map_mouse_events(
    mask: u8,
    prev_mask: u8,
    x: u16,
    y: u16,
    prev_x: u16,
    prev_y: u16,
) -> smallvec::SmallVec<[FastPathInputEvent; 2]> {
    let mut events = smallvec::SmallVec::new();

    let pos_changed = x != prev_x || y != prev_y;
    let button_changed = mask != prev_mask;

    // 1. If position moved, send MOVE event first
    if pos_changed {
        events.push(FastPathInputEvent::MouseEvent(MousePdu {
            flags: PointerFlags::MOVE,
            number_of_wheel_rotation_units: 0,
            x_position: x,
            y_position: y,
        }));
    }

    // 2. Left Button transition (PTRFLAGS_BUTTON1 | PTRFLAGS_DOWN on press, PTRFLAGS_BUTTON1 on release)
    if (mask & 1) != (prev_mask & 1) {
        let mut flags = PointerFlags::LEFT_BUTTON;
        if (mask & 1) != 0 {
            flags |= PointerFlags::DOWN;
        }
        events.push(FastPathInputEvent::MouseEvent(MousePdu {
            flags,
            number_of_wheel_rotation_units: 0,
            x_position: x,
            y_position: y,
        }));
    }

    // 3. Right Button transition (PTRFLAGS_BUTTON2)
    if (mask & 4) != (prev_mask & 4) {
        let mut flags = PointerFlags::RIGHT_BUTTON;
        if (mask & 4) != 0 {
            flags |= PointerFlags::DOWN;
        }
        events.push(FastPathInputEvent::MouseEvent(MousePdu {
            flags,
            number_of_wheel_rotation_units: 0,
            x_position: x,
            y_position: y,
        }));
    }

    // 4. Middle Button transition (PTRFLAGS_BUTTON3)
    if (mask & 2) != (prev_mask & 2) {
        let mut flags = PointerFlags::MIDDLE_BUTTON_OR_WHEEL;
        if (mask & 2) != 0 {
            flags |= PointerFlags::DOWN;
        }
        events.push(FastPathInputEvent::MouseEvent(MousePdu {
            flags,
            number_of_wheel_rotation_units: 0,
            x_position: x,
            y_position: y,
        }));
    }

    // 5. Vertical Wheel (PTRFLAGS_WHEEL)
    if (mask & 8) != 0 {
        events.push(FastPathInputEvent::MouseEvent(MousePdu {
            flags: PointerFlags::VERTICAL_WHEEL,
            number_of_wheel_rotation_units: 120,
            x_position: x,
            y_position: y,
        }));
    } else if (mask & 16) != 0 {
        events.push(FastPathInputEvent::MouseEvent(MousePdu {
            flags: PointerFlags::VERTICAL_WHEEL | PointerFlags::WHEEL_NEGATIVE,
            number_of_wheel_rotation_units: -120,
            x_position: x,
            y_position: y,
        }));
    }

    // Fallback: if nothing was emitted, emit a pointer move
    if events.is_empty() && !pos_changed && !button_changed {
        events.push(FastPathInputEvent::MouseEvent(MousePdu {
            flags: PointerFlags::MOVE,
            number_of_wheel_rotation_units: 0,
            x_position: x,
            y_position: y,
        }));
    }

    events
}

/// Windows keyboard layout id for a Remote layout name (#6). Windows starts the session
/// with this layout when it is installed there; `None` (also for "auto") keeps the server's default.
pub fn windows_keyboard_layout(id: &str) -> Option<u32> {
    Some(match id {
        "no" => 0x0414,
        "en_us" => 0x0409,
        "en_gb" => 0x0809,
        "sv" => 0x041D,
        "da" => 0x0406,
        "fi" => 0x040B,
        "de" => 0x0407,
        "fr" => 0x040C,
        "es" => 0x040A,
        "it" => 0x0410,
        _ => return None,
    })
}

/// Convert standard keysyms to PS/2 Set 1 scancodes (and extended flag)
fn keysym_to_scancode(keysym: u32) -> Option<(u8, bool)> {
    match keysym {
        // Special & Navigation keys
        0xff08 => Some((0x0e, false)), // Backspace
        0xff09 => Some((0x0f, false)), // Tab
        0xff0d => Some((0x1c, false)), // Enter / Return
        0xff1b => Some((0x01, false)), // Escape
        0xffff => Some((0x53, true)),  // Delete
        0xff50 => Some((0x47, true)),  // Home
        0xff51 => Some((0x4b, true)),  // Arrow Left
        0xff52 => Some((0x48, true)),  // Arrow Up
        0xff53 => Some((0x4d, true)),  // Arrow Right
        0xff54 => Some((0x50, true)),  // Arrow Down
        0xff55 => Some((0x49, true)),  // Page Up
        0xff56 => Some((0x51, true)),  // Page Down
        0xff57 => Some((0x4f, true)),  // End
        0xff63 => Some((0x52, true)),  // Insert

        // Modifiers
        0xffe1 => Some((0x2a, false)), // Shift_L
        0xffe2 => Some((0x36, false)), // Shift_R
        0xffe3 => Some((0x1d, false)), // Control_L
        0xffe4 => Some((0x1d, true)),  // Control_R
        0xffe9 => Some((0x38, false)), // Alt_L
        0xffea => Some((0x38, true)),  // Alt_R
        0xffeb => Some((0x5b, true)),  // Super_L / Windows key
        0xffec => Some((0x5c, true)),  // Super_R
        0xffe5 => Some((0x3a, false)), // Caps_Lock
        0xff7f => Some((0x45, false)), // Num_Lock
        0xff14 => Some((0x46, false)), // Scroll_Lock

        // Function Keys F1 - F12
        0xffbe => Some((0x3b, false)), // F1
        0xffbf => Some((0x3c, false)), // F2
        0xffc0 => Some((0x3d, false)), // F3
        0xffc1 => Some((0x3e, false)), // F4
        0xffc2 => Some((0x3f, false)), // F5
        0xffc3 => Some((0x40, false)), // F6
        0xffc4 => Some((0x41, false)), // F7
        0xffc5 => Some((0x42, false)), // F8
        0xffc6 => Some((0x43, false)), // F9
        0xffc7 => Some((0x44, false)), // F10
        0xffc8 => Some((0x57, false)), // F11
        0xffc9 => Some((0x58, false)), // F12

        // Space and Numbers
        0x20 => Some((0x39, false)), // Space
        0x30 | 0x29 => Some((0x0b, false)), // '0' / ')'
        0x31 | 0x21 => Some((0x02, false)), // '1' / '!'
        0x32 | 0x40 => Some((0x03, false)), // '2' / '@'
        0x33 | 0x23 => Some((0x04, false)), // '3' / '#'
        0x34 | 0x24 => Some((0x05, false)), // '4' / '$'
        0x35 | 0x25 => Some((0x06, false)), // '5' / '%'
        0x36 | 0x5e => Some((0x07, false)), // '6' / '^'
        0x37 | 0x26 => Some((0x08, false)), // '7' / '&'
        0x38 | 0x2a => Some((0x09, false)), // '8' / '*'
        0x39 | 0x28 => Some((0x0a, false)), // '9' / '('

        // Letters (both lower and upper case map to the same hardware scancode)
        0x61 | 0x41 => Some((0x1e, false)), // A
        0x62 | 0x42 => Some((0x30, false)), // B
        0x63 | 0x43 => Some((0x2e, false)), // C
        0x64 | 0x44 => Some((0x20, false)), // D
        0x65 | 0x45 => Some((0x12, false)), // E
        0x66 | 0x46 => Some((0x21, false)), // F
        0x67 | 0x47 => Some((0x22, false)), // G
        0x68 | 0x48 => Some((0x23, false)), // H
        0x69 | 0x49 => Some((0x17, false)), // I
        0x6a | 0x4a => Some((0x24, false)), // J
        0x6b | 0x4b => Some((0x25, false)), // K
        0x6c | 0x4c => Some((0x26, false)), // L
        0x6d | 0x4d => Some((0x32, false)), // M
        0x6e | 0x4e => Some((0x31, false)), // N
        0x6f | 0x4f => Some((0x18, false)), // O
        0x70 | 0x50 => Some((0x19, false)), // P
        0x71 | 0x51 => Some((0x10, false)), // Q
        0x72 | 0x52 => Some((0x13, false)), // R
        0x73 | 0x53 => Some((0x1f, false)), // S
        0x74 | 0x54 => Some((0x14, false)), // T
        0x75 | 0x55 => Some((0x16, false)), // U
        0x76 | 0x56 => Some((0x2f, false)), // V
        0x77 | 0x57 => Some((0x11, false)), // W
        0x78 | 0x58 => Some((0x2d, false)), // X
        0x79 | 0x59 => Some((0x15, false)), // Y
        0x7a | 0x5a => Some((0x2c, false)), // Z

        // Symbols / Punctuation
        0x2d | 0x5f => Some((0x0c, false)), // '-' / '_'
        0x3d | 0x2b => Some((0x0d, false)), // '=' / '+'
        0x5b | 0x7b => Some((0x1a, false)), // '[' / '{'
        0x5d | 0x7d => Some((0x1b, false)), // ']' / '}'
        0x3b | 0x3a => Some((0x27, false)), // ';' / ':'
        0x27 | 0x22 => Some((0x28, false)), // '\'' / '"'
        0x60 | 0x7e => Some((0x29, false)), // '`' / '~'
        0x5c | 0x7c => Some((0x2b, false)), // '\\' / '|'
        0x2c | 0x3c => Some((0x33, false)), // ',' / '<'
        0x2e | 0x3e => Some((0x34, false)), // '.' / '>'
        0x2f | 0x3f => Some((0x35, false)), // '/' / '?'

        _ => None,
    }
}

/// Map incoming RFB/X11 keysyms to IronRDP FastPath keyboard events
fn map_key_event(
    down: bool,
    keysym: u32,
) -> smallvec::SmallVec<[FastPathInputEvent; 2]> {
    let mut kbd_flags = if down {
        KeyboardFlags::empty()
    } else {
        KeyboardFlags::RELEASE
    };

    if let Some((code, extended)) = keysym_to_scancode(keysym) {
        if extended {
            kbd_flags |= KeyboardFlags::EXTENDED;
        }
        smallvec![FastPathInputEvent::KeyboardEvent(kbd_flags, code)]
    } else if down && keysym <= 0xffff && keysym >= 0x20 {
        // Fallback for non-ASCII Unicode characters: ONLY send on KEY DOWN!
        // Sending UnicodeKeyboardEvent on key release causes Windows to type the character twice.
        smallvec![FastPathInputEvent::UnicodeKeyboardEvent(kbd_flags, keysym as u16)]
    } else {
        smallvec![]
    }
}

/// Handle a full RDP session using IronRDP with NLA (CredSSP), TLS, and RDPGFX decoding
pub async fn handle_rdp_session(socket: WebSocket, params: RdpConnectionParams) {
    let target_display = format!("{}:{}", params.host, params.port);
    info!(
        "RDP Gateway: Initializing connection to {} (user: {:?}, domain: {:?}, size: {}x{})",
        target_display, params.username, params.domain, params.width, params.height
    );

    let (mut ws_tx, mut ws_rx) = socket.split();
    let (ws_out_tx, mut ws_out_rx) = mpsc::channel::<Message>(512);
    super::spawn_keepalive(&ws_out_tx);

    let shared_input_tx = Arc::new(parking_lot::Mutex::new(None::<mpsc::UnboundedSender<RdpInputEvent>>));
    let shared_local_clipboard = Arc::new(parking_lot::Mutex::new(None::<String>));
    let shared_remote_clipboard = Arc::new(parking_lot::Mutex::new(None::<String>));

    let backend = WebCliprdrBackend {
        ws_tx: ws_out_tx.clone(),
        input_tx: Arc::clone(&shared_input_tx),
        local_clipboard: Arc::clone(&shared_local_clipboard),
        last_remote_clipboard: Arc::clone(&shared_remote_clipboard),
    };

    let destination = Destination::from_parts(params.host.clone(), params.port);
    let raw_username = params.username.as_deref().unwrap_or("").trim();
    let (parsed_domain, parsed_user) = if let Some((dom, user)) = raw_username.split_once('\\') {
        (Some(dom.to_string()), user)
    } else {
        (params.domain.clone(), raw_username)
    };
    let password = params.password.as_deref().unwrap_or("");

    let backend_for_factory = backend.clone();
    let mut config_builder = ConfigBuilder::new()
        .with_destination(destination)
        .with_desktop_width(params.width.max(640))
        .with_desktop_height(params.height.max(480))
        .with_color_depth(if params.color_depth == 16 { 16 } else { 32 })
        .with_credssp(!params.legacy_security)
        .with_tls(true)
        .with_legacy_security(params.legacy_security)
        // Graphics pipeline (#52) for desktops. Not for Windows XP and Server 2003 (they have
        // none) and not yet for single apps: there Windows sends each window as its own surface.
        .with_graphics_pipeline(!params.legacy_security && params.app_program.is_none())
        // Without NLA the password only signs in when the client asks for automatic sign-in.
        .with_autologon(params.legacy_security && !password.is_empty())
        .with_pointer_software_rendering(true)
        // No bulk compression: Windows keeps its compression history across the
        // Deactivation-Reactivation that follows every resize, but the RDP library rebuilds
        // its decompressor empty, so the first update after F10/F11/a pane resize failed and
        // the session dropped. Remote decodes everything and sends the browser its own
        // tiles anyway, so this only adds traffic between Remote and the Windows machine.
        .with_compression(false)
        .with_client_build(2600)
        .with_client_dir("C:\\Windows\\System32")
        .with_client_name("Remote")
        .with_platform(MajorPlatformType::WINDOWS)
        .with_username(parsed_user)
        .with_password(password)
        .with_clipboard(ClipboardType::Disable)
        .with_performance_flags(performance_flags(&params))
        .with_keyboard_layout(params.keyboard_layout.as_deref().and_then(windows_keyboard_layout).unwrap_or(0))
        .with_static_channel(move |_props| {
            Some(ironrdp_cliprdr::Cliprdr::new(Box::new(backend_for_factory.clone())))
        });
    // Video (#52): Windows may send H.264, which goes to the browser as it is (desktops only).
    let video = params.video && !params.legacy_security && params.app_program.is_none();
    // For the session's status: whether video was offered, or why not.
    let offer = if params.legacy_security {
        "legacy"
    } else if params.app_program.is_some() {
        "app"
    } else if !params.video {
        "browser"
    } else {
        "on"
    };
    let _ = ws_out_tx.try_send(Message::Text(json!({ "type": "video", "offer": offer }).to_string()));
    if video {
        info!("RDP Gateway: the browser plays video; offering it to Windows");
        config_builder = config_builder.with_graphics_video(super::rdp_client::graphics::VideoLink::new(params.internet));
    }

    // Single app (#11): a RemoteApp session that starts one program instead of the desktop.
    if let Some(program) = params.app_program.as_deref() {
        info!("RDP Gateway: single app session (RemoteApp)");
        let app = super::rdp_remote_app::AppSpec::parse(program, params.app_folder.as_deref().unwrap_or(""));
        let notify_tx = ws_out_tx.clone();
        let events: super::rdp_remote_app::AppEvents = Arc::new(move |ev| {
            use super::rdp_remote_app::AppEvent;
            let msg = match ev {
                AppEvent::Started => json!({ "type": "app", "started": true }),
                AppEvent::Failed(message) => json!({ "type": "app", "started": false, "message": message }),
                AppEvent::Launched => json!({ "type": "app", "launched": true }),
                AppEvent::LaunchFailed(message) => json!({ "type": "app", "launched": false, "message": message }),
            };
            let _ = notify_tx.try_send(Message::Text(msg.to_string()));
        });
        let (w, h) = (params.width.max(640), params.height.max(480));
        // No taskbar in an app session: the browser shows an app bar with the windows (#50).
        let windows_tx = ws_out_tx.clone();
        config_builder = config_builder.with_remote_app_windows(move |ev| {
            use super::rdp_client::config::AppWindowsEvent;
            let msg = match ev {
                AppWindowsEvent::List { windows, active } => json!({
                    "type": "app_windows",
                    "windows": windows.iter().map(|w| json!({ "id": w.id, "title": w.title, "minimized": w.minimized })).collect::<Vec<_>>(),
                    "active": active,
                }),
                AppWindowsEvent::Icon { id, icon } => {
                    use base64::Engine as _;
                    json!({
                        "type": "app_icon",
                        "id": id,
                        "width": icon.width,
                        "height": icon.height,
                        "rgba": base64::engine::general_purpose::STANDARD.encode(&icon.rgba),
                    })
                }
            };
            let _ = windows_tx.try_send(Message::Text(msg.to_string()));
        });
        config_builder = config_builder.with_remote_app(true).with_static_channel(move |_ps| {
            Some(super::rdp_remote_app::RemoteAppChannel::new(app.clone(), w, h, events.clone()))
        });
    }

    if let Some(dom) = &parsed_domain {
        if !dom.trim().is_empty() {
            config_builder = config_builder.with_domain(dom.trim());
        }
    }

    if params.enable_audio {
        info!("RDP Gateway: audio playback enabled, forwarding sound to the browser");
        let audio_tx = ws_out_tx.clone();
        config_builder = config_builder.with_external_audio(true);
        if params.legacy_security {
            // Windows XP / Server 2003 send sound in the older form the library cannot read.
            let out: super::rdp_legacy_sound::SoundOut = Arc::new(move |pcm: Vec<u8>| {
                let mut pkt = Vec::with_capacity(1 + pcm.len());
                pkt.push(AUDIO_PACKET);
                pkt.extend_from_slice(&pcm);
                let _ = audio_tx.try_send(Message::Binary(pkt));
            });
            config_builder = config_builder.with_static_channel(move |_ps| Some(super::rdp_legacy_sound::LegacySound::new(out.clone())));
        } else {
            config_builder = config_builder.with_static_channel(move |_ps| {
                Some(ironrdp_rdpsnd::client::Rdpsnd::new(Box::new(WebAudioBackend {
                    ws_tx: audio_tx.clone(),
                })))
            });
        }
    } else if !params.drives.is_empty() || params.printer.is_some() {
        // Windows only starts the RDPDR channel when the client also advertises RDPSND
        // (MS-RDPEFS, Appendix A). Register a silent RDPSND channel that offers no audio
        // formats, so no audio is streamed.
        config_builder = config_builder.with_static_channel(|_ps| {
            Some(ironrdp_rdpsnd::client::Rdpsnd::new(Box::new(
                ironrdp_rdpsnd::client::NoopRdpsndBackend,
            )))
        });
    }

    // Microphone (#37): Windows opens the AUDIO_INPUT channel when a program records; the
    // browser is told (owner only) and sends 16-bit PCM in the format Windows chose.
    let mic_handle = if params.enable_microphone {
        info!("RDP Gateway: microphone redirection enabled");
        let notify_tx = ws_out_tx.clone();
        let (mic_client, handle) = super::rdp_mic::new(Arc::new(move |ev| {
            let msg = match ev {
                super::rdp_mic::MicEvent::Opened(f) => json!({ "type": "mic", "open": true, "rate": f.rate, "channels": f.channels }),
                super::rdp_mic::MicEvent::Closed => json!({ "type": "mic", "open": false }),
            };
            let _ = notify_tx.try_send(Message::Text(msg.to_string()));
        }));
        config_builder = config_builder.with_audio_capture(true).with_dvc(move |_ps| Some(mic_client.again()));
        Some(handle)
    } else {
        None
    };

    if !params.drives.is_empty() || params.printer.is_some() {
        config_builder = config_builder.with_rdpdr(true);
        for d in &params.drives {
            info!(
                "RDP Gateway: offering drive \\\\tsclient\\{} ({}{})",
                d.name,
                d.path.display(),
                if d.read_only { ", read-only" } else { "" }
            );
        }
        let drives = params.drives.clone();
        // Print jobs: the browser is told (owner only), then the caller (activity log).
        let printer = params.printer.clone().map(|spec| {
            info!("RDP Gateway: offering the printer \"{}\" (Microsoft Print to PDF)", super::rdp_print::PRINTER_NAME);
            let notify_tx = ws_out_tx.clone();
            let caller = spec.on_job.clone();
            super::rdp_print::PrinterSpec {
                files_root: spec.files_root,
                on_job: Arc::new(move |job: super::rdp_print::PrintedJob| {
                    let _ = notify_tx.try_send(Message::Text(
                        json!({
                            "type": "print_job",
                            "name": job.file_name,
                            "path": job.rel_path,
                            "size": job.size,
                            "error": job.error,
                        })
                        .to_string(),
                    ));
                    caller(job);
                }),
            }
        });
        config_builder = config_builder.with_static_channel(move |_ps| {
            let mut backend = super::rdp_drive::GuardedDriveBackend::new(&drives);
            if let Some(spec) = printer.clone() {
                backend = backend.with_printer(spec);
            }
            let names: Vec<(u32, String)> = drives.iter().map(|d| (d.device_id, d.name.clone())).collect();
            let mut rdpdr = ironrdp_rdpdr::Rdpdr::new(Box::new(backend), "Remote".to_owned());
            if !names.is_empty() {
                rdpdr = rdpdr.with_drives(Some(names));
            }
            if printer.is_some() {
                rdpdr = rdpdr.with_printer_driver(
                    super::rdp_print::PRINTER_DEVICE_ID,
                    super::rdp_print::PRINTER_NAME.to_owned(),
                    ironrdp_rdpdr::pdu::efs::MICROSOFT_PRINT_TO_PDF_DRIVER_NAME.to_owned(),
                );
            }
            Some(rdpdr)
        });
    }

    let config = match config_builder.build() {
        Ok(c) => c,
        Err(e) => {
            error!("RDP Gateway: Invalid configuration: {:#}", e);
            let _ = ws_tx
                .send(Message::Text(
                    json!({
                        "type": "error",
                        "message": format!("Invalid RDP configuration: {}", e)
                    })
                    .to_string(),
                ))
                .await;
            return;
        }
    };

    let (output_tx, mut output_rx) = mpsc::channel::<RdpOutputEvent>(64);
    let client = RdpClient::new(config, output_tx);
    let input_sender = client.input_sender();
    *shared_input_tx.lock() = Some(input_sender.clone());

    // Spawn IronRDP client on a dedicated thread with a current_thread tokio runtime
    let thread_target = target_display.clone();
    let _rdp_thread = std::thread::Builder::new()
        .name(format!("rdp-{}", thread_target))
        .spawn(move || {
            let _ = rustls::crypto::aws_lc_rs::default_provider().install_default();
            let rt = match tokio::runtime::Builder::new_current_thread()
                .enable_all()
                .build()
            {
                Ok(r) => r,
                Err(e) => {
                    error!("RDP Gateway: Failed to create thread runtime: {}", e);
                    return;
                }
            };
            rt.block_on(async move {
                client.run().await;
            });
        });

    let is_running = Arc::new(AtomicBool::new(true));
    let is_running_ws_writer = Arc::clone(&is_running);
    // Set once Windows ends the session: pictures still queued are skipped, so the "ended"
    // notice and the close reach the browser at once instead of waiting behind them.
    let skip_pictures = Arc::new(AtomicBool::new(false));
    let skip_pictures_writer = Arc::clone(&skip_pictures);

    // WebSocket Outbound Writer Task
    let mut ws_writer_task = tokio::spawn(async move {
        while let Some(msg) = ws_out_rx.recv().await {
            if !is_running_ws_writer.load(Ordering::Relaxed) {
                break;
            }
            if skip_pictures_writer.load(Ordering::Relaxed) && matches!(msg, Message::Binary(_)) {
                continue;
            }
            let closing = matches!(msg, Message::Close(_));
            if ws_tx.send(msg).await.is_err() || closing {
                break;
            }
        }
    });

    // Send initial "init" message to prepare client canvas
    let _ = ws_out_tx
        .send(Message::Text(
            json!({
                "type": "init",
                "protocol": "rdp",
                "width": params.width,
                "height": params.height,
                "name": format!("RDP ({})", target_display)
            })
            .to_string(),
        ))
        .await;

    let input_sender_rx = input_sender.clone();
    let is_running_reader = Arc::clone(&is_running);
    let ws_out_tx_reader = ws_out_tx.clone();
    let launch_reply_tx = ws_out_tx.clone();
    let app_launcher = params.app_launcher.clone();
    let shared_local_clipboard_reader = Arc::clone(&shared_local_clipboard);

    // Browser Inbound Input Task
    let ws_reader_task = tokio::spawn(async move {
        let mut prev_mouse_mask = 0u8;
        let mut prev_x = 0u16;
        let mut prev_y = 0u16;
        let mut last_clipboard_push_time = std::time::Instant::now() - std::time::Duration::from_secs(10);
        let mut last_clipboard_push_text = String::new();

        while let Some(Ok(msg)) = ws_rx.next().await {
            if !is_running_reader.load(Ordering::Relaxed) {
                break;
            }
            match msg {
                Message::Binary(data) => {
                    if data.is_empty() {
                        continue;
                    }
                    let packet_type = data[0];
                    if packet_type == 0x11 {
                        // Microphone (#37): [0x11, 16-bit PCM in the format Windows chose ...]
                        if let Some((channel_id, msgs)) = mic_handle.as_ref().and_then(|h| h.packets(&data[1..])) {
                            match ironrdp_dvc::encode_dvc_messages(channel_id, msgs, ironrdp_svc::ChannelFlags::empty()) {
                                Ok(messages) => {
                                    let _ = input_sender_rx.send(RdpInputEvent::SendDvcMessages { channel_id, messages });
                                }
                                Err(e) => warn!("Microphone: could not pack sound: {}", e),
                            }
                        }
                    } else if packet_type == super::rdp_client::graphics::PACKET_VIDEO_DECODED && data.len() >= 9 {
                        // Video (#52): [0x13, seq: u32, width: u16, height: u16], 0 x 0 when not decoded.
                        let seq = u32::from_be_bytes([data[1], data[2], data[3], data[4]]);
                        let (w, h) = (u16::from_be_bytes([data[5], data[6]]), u16::from_be_bytes([data[7], data[8]]));
                        let size = (w > 0 && h > 0).then_some((w, h));
                        let _ = input_sender_rx.send(RdpInputEvent::VideoDecoded { seq, size });
                    } else if packet_type == 0x02 && data.len() >= 6 {
                        // Pointer event: [0x02, mask: u8, x: u16 (be), y: u16 (be)]
                        let mask = data[1];
                        let x = u16::from_be_bytes([data[2], data[3]]);
                        let y = u16::from_be_bytes([data[4], data[5]]);

                        let events = map_mouse_events(mask, prev_mouse_mask, x, y, prev_x, prev_y);
                        prev_mouse_mask = mask;
                        prev_x = x;
                        prev_y = y;

                        if !events.is_empty() {
                            let _ = input_sender_rx.send(RdpInputEvent::FastPath(events));
                        }
                    } else if packet_type == 0x04 && data.len() >= 6 {
                        // Key event: [0x04, down: u8, scancode: u8, extended: u8, unicode: u16 (be)]
                        let down = data[1] != 0;
                        let scancode = data[2];
                        let extended = data[3] != 0;
                        let unicode = u16::from_be_bytes([data[4], data[5]]);

                        if scancode != 0 {
                            let mut flags = if down {
                                KeyboardFlags::empty()
                            } else {
                                KeyboardFlags::RELEASE
                            };
                            if extended {
                                flags |= KeyboardFlags::EXTENDED;
                            }
                            let _ = input_sender_rx.send(RdpInputEvent::FastPath(smallvec![
                                FastPathInputEvent::KeyboardEvent(flags, scancode)
                            ]));
                        } else if unicode != 0 {
                            let flags = if down {
                                KeyboardFlags::empty()
                            } else {
                                KeyboardFlags::RELEASE
                            };
                            let _ = input_sender_rx.send(RdpInputEvent::FastPath(smallvec![
                                FastPathInputEvent::UnicodeKeyboardEvent(flags, unicode)
                            ]));
                        } else {
                            let keysym = u32::from_be_bytes([data[2], data[3], data[4], data[5]]);
                            let events = map_key_event(down, keysym);
                            if !events.is_empty() {
                                let _ = input_sender_rx.send(RdpInputEvent::FastPath(events));
                            }
                        }
                    }
                }
                Message::Text(txt) => {
                    if let Ok(val) = serde_json::from_str::<serde_json::Value>(&txt) {
                        let msg_type = val.get("type").and_then(|v| v.as_str());
                        if msg_type == Some("ping") {
                            let _ = ws_out_tx_reader
                                .send(Message::Text(json!({"type": "pong"}).to_string()))
                                .await;
                        } else if msg_type == Some("clipboard_push") {
                            if let Some(content) = val.get("text").and_then(|v| v.as_str()) {
                                let now = std::time::Instant::now();
                                if now.duration_since(last_clipboard_push_time) < std::time::Duration::from_millis(300)
                                    && last_clipboard_push_text == content
                                {
                                    continue;
                                }
                                last_clipboard_push_time = now;
                                last_clipboard_push_text = content.to_string();

                                info!("RDP Gateway: Synchronizing local clipboard to remote host ({} chars)", content.chars().count());
                                *shared_local_clipboard_reader.lock() = Some(content.to_string());
                                // 1. Notify Windows via CLIPRDR virtual channel that new clipboard format is available
                                let _ = input_sender_rx.send(RdpInputEvent::Clipboard(
                                    ClipboardMessage::SendInitiateCopy(vec![ClipboardFormat::new(ClipboardFormatId::CF_UNICODETEXT)])
                                ));
                                // 2. Also inject FastPath Unicode events (in batches <= 64) for instant text insertion in active controls
                                let mut events = Vec::new();
                                for ch in content.chars() {
                                    if ch == '\n' {
                                        // Send Enter key: scancode 0x1c
                                        events.push(FastPathInputEvent::KeyboardEvent(KeyboardFlags::empty(), 0x1c));
                                        events.push(FastPathInputEvent::KeyboardEvent(KeyboardFlags::RELEASE, 0x1c));
                                    } else if ch == '\r' {
                                        continue;
                                    } else {
                                        let unicode = ch as u16;
                                        events.push(FastPathInputEvent::UnicodeKeyboardEvent(KeyboardFlags::empty(), unicode));
                                        events.push(FastPathInputEvent::UnicodeKeyboardEvent(KeyboardFlags::RELEASE, unicode));
                                    }
                                }
                                for chunk in events.chunks(64) {
                                    let _ = input_sender_rx.send(RdpInputEvent::FastPath(smallvec::SmallVec::from_slice(chunk)));
                                }
                            }
                        } else if msg_type == Some("resize") {
                            if let (Some(w), Some(h)) = (
                                val.get("width").and_then(|v| v.as_u64()),
                                val.get("height").and_then(|v| v.as_u64()),
                            ) {
                                let w = (w as u16).clamp(640, 3840);
                                let h = (h as u16).clamp(480, 2160);
                                info!("RDP Gateway: Dynamic resolution resize requested: {}x{}", w, h);
                                let _ = input_sender_rx.send(RdpInputEvent::Resize {
                                    width: w,
                                    height: h,
                                    scale_factor: 100,
                                    physical_size: None,
                                });
                            }
                        } else if msg_type == Some("video_allowed") {
                            // Video (#52): off while someone watching cannot play it.
                            let on = val.get("on").and_then(|v| v.as_bool()).unwrap_or(true);
                            let _ = input_sender_rx.send(RdpInputEvent::VideoAllowed(on));
                        } else if msg_type == Some("video_restart") {
                            // Video (#52): the browser lost the video and needs a fresh start.
                            let _ = input_sender_rx.send(RdpInputEvent::VideoRestart);
                        } else if msg_type == Some("refresh") {
                            // A viewer joined a shared session (#32): redraw everything once.
                            let _ = input_sender_rx.send(RdpInputEvent::RefreshScreen);
                        } else if msg_type == Some("app_restore") {
                            // Single app (#11): bring back minimised windows (no taskbar there).
                            let _ = input_sender_rx.send(RdpInputEvent::RestoreAppWindows);
                        } else if msg_type == Some("app_window") {
                            // The app bar (#50): bring a window forward, restore or minimise it.
                            use super::rdp_client::rdp::AppWindowAction;
                            let id = val.get("id").and_then(|v| v.as_u64()).and_then(|v| u32::try_from(v).ok());
                            let action = match val.get("action").and_then(|v| v.as_str()) {
                                Some("activate") => Some(AppWindowAction::Activate),
                                Some("restore") => Some(AppWindowAction::Restore),
                                Some("minimize") => Some(AppWindowAction::Minimize),
                                _ => None,
                            };
                            if let (Some(id), Some(action)) = (id, action) {
                                let _ = input_sender_rx.send(RdpInputEvent::AppWindow { id, action });
                            }
                        } else if msg_type == Some("app_launch") {
                            // Another app connection in this session (#50), if it may be.
                            let id = val.get("connection_id").and_then(|v| v.as_str()).unwrap_or("");
                            let answer = match app_launcher.as_ref() {
                                Some(check) => check(id),
                                None => Err("This session cannot start other apps.".to_string()),
                            };
                            match answer {
                                Ok(app) => {
                                    let _ = input_sender_rx.send(RdpInputEvent::AppLaunch(app));
                                }
                                Err(message) => {
                                    let _ = launch_reply_tx
                                        .try_send(Message::Text(json!({ "type": "app", "launched": false, "message": message }).to_string()));
                                }
                            }
                        } else if msg_type == Some("visibility") {
                            // Hidden tab or pane (#7): Windows stops sending screen updates until shown.
                            if let Some(visible) = val.get("visible").and_then(|v| v.as_bool()) {
                                let _ = input_sender_rx.send(RdpInputEvent::SuppressOutput(!visible));
                            }
                        }
                    }
                }
                Message::Close(_) => {
                    let _ = input_sender_rx.send(RdpInputEvent::Close);
                    break;
                }
                _ => {}
            }
        }
        is_running_reader.store(false, Ordering::Relaxed);
    });

const TILE_SIZE: usize = 64;

/// Efficiently diff the current frame against the previous frame and send only dirty 64x64 tiles.
/// Remote change: only the tiles touching `area` (left, top, right, bottom; exclusive) are
/// compared, as nothing outside it changed.
async fn process_and_send_frame(
    ws_tx: &mpsc::Sender<Message>,
    prev_frame: &mut Vec<u32>,
    curr_frame: &[u32],
    w: usize,
    h: usize,
    area: (usize, usize, usize, usize),
) -> Result<(), ()> {
    let total_pixels = w * h;
    if curr_frame.len() < total_pixels {
        return Ok(());
    }

    if prev_frame.len() != total_pixels {
        // First frame or size changed: send full frame and cache
        *prev_frame = curr_frame[..total_pixels].to_vec();

        let mut payload = Vec::with_capacity(9 + total_pixels * 4);
        payload.push(0x01); // Frame tile type
        payload.extend_from_slice(&0u16.to_be_bytes()); // x = 0
        payload.extend_from_slice(&0u16.to_be_bytes()); // y = 0
        payload.extend_from_slice(&(w as u16).to_be_bytes()); // width
        payload.extend_from_slice(&(h as u16).to_be_bytes()); // height

        for &pixel in &curr_frame[..total_pixels] {
            let bytes = pixel.to_be_bytes();
            payload.push(bytes[1]);
            payload.push(bytes[2]);
            payload.push(bytes[3]);
            payload.push(255);
        }

        if ws_tx.send(Message::Binary(payload)).await.is_err() {
            return Err(());
        }
        return Ok(());
    }

    let tiles_x = (w + TILE_SIZE - 1) / TILE_SIZE;
    let tiles_y = (h + TILE_SIZE - 1) / TILE_SIZE;

    let mut dirty_tiles: Vec<(usize, usize, usize, usize)> = Vec::new();
    let (left, top, right, bottom) = (area.0.min(w), area.1.min(h), area.2.min(w), area.3.min(h));
    if left >= right || top >= bottom {
        return Ok(());
    }

    for ty in top / TILE_SIZE..bottom.div_ceil(TILE_SIZE) {
        let tile_y = ty * TILE_SIZE;
        let tile_h = (h - tile_y).min(TILE_SIZE);

        for tx in left / TILE_SIZE..right.div_ceil(TILE_SIZE) {
            let tile_x = tx * TILE_SIZE;
            let tile_w = (w - tile_x).min(TILE_SIZE);

            let mut tile_changed = false;
            for row in 0..tile_h {
                let offset = (tile_y + row) * w + tile_x;
                if curr_frame[offset..offset + tile_w] != prev_frame[offset..offset + tile_w] {
                    tile_changed = true;
                    break;
                }
            }

            if tile_changed {
                dirty_tiles.push((tile_x, tile_y, tile_w, tile_h));
            }
        }
    }

    if dirty_tiles.is_empty() {
        return Ok(());
    }

    let total_tiles = tiles_x * tiles_y;

    // If more than 40% of the screen changed at once, send a single full frame
    if dirty_tiles.len() > (total_tiles * 2 / 5) {
        prev_frame[..total_pixels].copy_from_slice(&curr_frame[..total_pixels]);

        let mut payload = Vec::with_capacity(9 + total_pixels * 4);
        payload.push(0x01);
        payload.extend_from_slice(&0u16.to_be_bytes());
        payload.extend_from_slice(&0u16.to_be_bytes());
        payload.extend_from_slice(&(w as u16).to_be_bytes());
        payload.extend_from_slice(&(h as u16).to_be_bytes());

        for &pixel in &curr_frame[..total_pixels] {
            let bytes = pixel.to_be_bytes();
            payload.push(bytes[1]);
            payload.push(bytes[2]);
            payload.push(bytes[3]);
            payload.push(255);
        }

        if ws_tx.send(Message::Binary(payload)).await.is_err() {
            return Err(());
        }
        return Ok(());
    }

    // Otherwise, stream all dirty tiles packed into ONE single atomic batch packet (type 0x03)
    let mut total_tile_bytes = 3;
    for &(_, _, tw, th) in &dirty_tiles {
        total_tile_bytes += 8 + tw * th * 4;
    }

    let mut batch_pkt = Vec::with_capacity(total_tile_bytes);
    batch_pkt.push(0x03); // Batch Tiles Packet Type
    batch_pkt.extend_from_slice(&(dirty_tiles.len() as u16).to_be_bytes());

    for (tile_x, tile_y, tile_w, tile_h) in dirty_tiles {
        batch_pkt.extend_from_slice(&(tile_x as u16).to_be_bytes());
        batch_pkt.extend_from_slice(&(tile_y as u16).to_be_bytes());
        batch_pkt.extend_from_slice(&(tile_w as u16).to_be_bytes());
        batch_pkt.extend_from_slice(&(tile_h as u16).to_be_bytes());

        for row in 0..tile_h {
            let offset = (tile_y + row) * w + tile_x;
            for &pixel in &curr_frame[offset..offset + tile_w] {
                let bytes = pixel.to_be_bytes();
                batch_pkt.push(bytes[1]);
                batch_pkt.push(bytes[2]);
                batch_pkt.push(bytes[3]);
                batch_pkt.push(255);
            }
            prev_frame[offset..offset + tile_w].copy_from_slice(&curr_frame[offset..offset + tile_w]);
        }
    }

    if ws_tx.send(Message::Binary(batch_pkt)).await.is_err() {
        return Err(());
    }

    Ok(())
}

    let ws_out_tx_events = ws_out_tx.clone();
    let is_running_events = Arc::clone(&is_running);

    let target_display_clone = target_display.clone();

    // Process output events from the IronRDP client
    let output_loop = async move {
        let mut ended_normally = false;
        let mut deliver_before_close = false;
        let mut initial_size_sent = false;
        let mut current_w = 0u16;
        let mut current_h = 0u16;
        let mut prev_frame: Vec<u32> = Vec::new();

        let mut curr_frame: Vec<u32> = Vec::new();

        'events: while let Some(event) = output_rx.recv().await {
            if !is_running_events.load(Ordering::Relaxed) {
                break;
            }

            // Remote change: each picture update holds only its own changed area, so every
            // queued one is put into the screen copy, and the result is compared and sent once.
            let mut queued = vec![event];
            while let Ok(newer) = output_rx.try_recv() {
                queued.push(newer);
            }
            let mut pending: Option<(usize, usize, usize, usize)> = None;
            for latest_event in queued {
                if !matches!(latest_event, RdpOutputEvent::Image { .. }) {
                    if let Some(area) = pending.take() {
                        let (w, h) = (current_w as usize, current_h as usize);
                        if process_and_send_frame(&ws_out_tx_events, &mut prev_frame, &curr_frame, w, h, area).await.is_err() {
                            break 'events;
                        }
                    }
                }
                match latest_event {
                    RdpOutputEvent::Image { buffer, width, height, area } => {
                        let w = width.get() as usize;
                        let h = height.get() as usize;

                        if !initial_size_sent || (w as u16) != current_w || (h as u16) != current_h {
                            current_w = w as u16;
                            current_h = h as u16;
                            let _ = ws_out_tx_events
                                .send(Message::Text(
                                    json!({
                                        "type": "init",
                                        "protocol": "rdp",
                                        "width": w,
                                        "height": h,
                                        "name": format!("RDP ({})", target_display_clone)
                                    })
                                    .to_string(),
                                ))
                                .await;
                            initial_size_sent = true;
                        }

                        if curr_frame.len() != w * h {
                            curr_frame = vec![0; w * h];
                            prev_frame.clear();
                        }
                        let (ax, ay, aw, ah) = (area.0 as usize, area.1 as usize, area.2 as usize, area.3 as usize);
                        if aw > 0 && ax + aw <= w && ay + ah <= h && buffer.len() >= aw * ah {
                            for row in 0..ah {
                                let at = (ay + row) * w + ax;
                                curr_frame[at..at + aw].copy_from_slice(&buffer[row * aw..(row + 1) * aw]);
                            }
                            pending = Some(match pending {
                                None => (ax, ay, ax + aw, ay + ah),
                                Some(p) => (p.0.min(ax), p.1.min(ay), p.2.max(ax + aw), p.3.max(ay + ah)),
                            });
                        }
                    }
                    RdpOutputEvent::ConnectionFailure(err) => {
                        let detailed_err = format_connector_error(&err, raw_username);
                        error!("RDP Gateway: Connection failure: {}", detailed_err);
                        let _ = ws_out_tx_events
                            .send(Message::Text(
                                json!({
                                    "type": "error",
                                    "message": format!("RDP Connection Failed: {}", detailed_err)
                                })
                                .to_string(),
                            ))
                            .await;
                        // Let the explanation reach the browser before the connection is torn down.
                        deliver_before_close = true;
                        break 'events;
                    }
                    RdpOutputEvent::Terminated(reason) => {
                        match reason {
                            Ok(graceful) => {
                                info!("RDP Gateway: Session disconnected gracefully: {:?}", graceful);
                                skip_pictures.store(true, Ordering::Relaxed);
                                // Ended on purpose (Start menu > Disconnect, sign-out, admin): tell the
                                // browser and close properly, so it does not reconnect as after a drop.
                                let _ = ws_out_tx_events
                                    .send(Message::Text(json!({ "type": "ended", "reason": graceful.description() }).to_string()))
                                    .await;
                                let _ = ws_out_tx_events
                                    .send(Message::Close(Some(axum::extract::ws::CloseFrame {
                                        code: 1000,
                                        reason: "Session ended".into(),
                                    })))
                                    .await;
                                ended_normally = true;
                            }
                            Err(err) => {
                                let mut session_details = vec![format!("{}", err)];
                                let mut curr: Option<&dyn std::error::Error> = std::error::Error::source(&err);
                                while let Some(src) = curr {
                                    session_details.push(format!("Caused by: {}", src));
                                    curr = src.source();
                                }
                                let detailed_term_err = session_details.join("; ");
                                warn!("RDP Gateway: Session terminated with error: {}", detailed_term_err);
                                let _ = ws_out_tx_events
                                    .send(Message::Text(
                                        json!({
                                            "type": "error",
                                            "message": format!("RDP Session Terminated: {}", detailed_term_err)
                                        })
                                        .to_string(),
                                    ))
                                    .await;
                            }
                        }
                        break 'events;
                    }
                    // Video (#52): graphics commands for the browser, as they are.
                    RdpOutputEvent::Graphics(pkt) => {
                        if ws_out_tx_events.send(Message::Binary(pkt)).await.is_err() {
                            break 'events;
                        }
                    }
                    _ => {}
                }
            }
            if let Some(area) = pending {
                let (w, h) = (current_w as usize, current_h as usize);
                if process_and_send_frame(&ws_out_tx_events, &mut prev_frame, &curr_frame, w, h, area).await.is_err() {
                    break;
                }
            }
        }
        (ended_normally, deliver_before_close)
    };

    let (ended_normally, deliver_before_close) = output_loop.await;

    // Let the "ended" notice and the close reach the browser before tearing down.
    if ended_normally {
        let _ = tokio::time::timeout(std::time::Duration::from_secs(2), &mut ws_writer_task).await;
    } else if deliver_before_close {
        // The writer only stops at a close: wait briefly for the queued error to go out.
        tokio::time::sleep(std::time::Duration::from_millis(300)).await;
    }

    is_running.store(false, Ordering::Relaxed);
    let _ = input_sender.send(RdpInputEvent::Close);

    ws_reader_task.abort();
    ws_writer_task.abort();

    info!("RDP Gateway: Session ended for {}", target_display);
}
