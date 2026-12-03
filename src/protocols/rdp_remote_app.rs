//! Single apps (#11): the client side of the RemoteApp channel ("rail", MS-RDPERP).
//!
//! In a RemoteApp session Windows shows no desktop; it starts the program the client asks
//! for and sends only its windows. The session itself is asked for with INFO_RAIL and two
//! capability sets (see `rdp_client::audio_capture`); this channel does the rest:
//!
//! 1. the server sends Handshake (or HandshakeEx);
//! 2. the client answers with Handshake, Client Information and the System Parameters
//!    Windows waits for (work area, taskbar, mouse and keyboard preferences);
//! 3. the client sends Client Execute with the program, its folder and arguments;
//! 4. the server answers with Execute Result; a failure is passed on to the browser.
//!
//! Window information (MS-RDPERP window orders) arrives in the normal update stream and is
//! not used yet: the windows' pixels arrive as ordinary screen updates.
//!
//! Every message: orderType (u16), orderLength (u16, including this header), body. Little-endian.

use ironrdp_core::impl_as_any;
use ironrdp_pdu::gcc::ChannelName;
use ironrdp_pdu::PduResult;
use ironrdp_svc::{ChannelFlags, SvcClientProcessor, SvcMessage, SvcProcessor};
use std::sync::Arc;
use tracing::{debug, info, warn};

const ORDER_EXEC: u16 = 0x0001;
const ORDER_SYSPARAM: u16 = 0x0003;
const ORDER_HANDSHAKE: u16 = 0x0005;
const ORDER_CLIENTSTATUS: u16 = 0x000B;
const ORDER_HANDSHAKE_EX: u16 = 0x0013;
const ORDER_LANGBARINFO: u16 = 0x000D;
/// Language bar status: hidden (TF_SFT_HIDDEN).
const LANGBAR_HIDDEN: u32 = 0x0000_0008;
const ORDER_EXEC_RESULT: u16 = 0x0080;

/// Build number sent in the client Handshake (what other clients send).
const CLIENT_BUILD: u32 = 0x1DB0;

const SPI_SETDRAGFULLWINDOWS: u32 = 0x0025;
const SPI_SETKEYBOARDCUES: u32 = 0x100B;
const SPI_SETKEYBOARDPREF: u32 = 0x0045;
const SPI_SETMOUSEBUTTONSWAP: u32 = 0x0021;
const SPI_SETWORKAREA: u32 = 0x002F;
const SPI_SETHIGHCONTRAST: u32 = 0x0043;
const SPI_TASKBARPOS: u32 = 0xF000;

/// Expand environment variables such as %USERPROFILE% in the folder and the arguments.
const EXEC_FLAG_EXPAND_WORKINGDIRECTORY: u16 = 0x0001;
const EXEC_FLAG_EXPAND_ARGUMENTS: u16 = 0x0008;

/// Longest program and folder (260 characters, in UTF-16 bytes), and arguments.
const MAX_PATH_BYTES: usize = 520;
const MAX_ARGS_BYTES: usize = 16_000;

/// Height of the app bar the browser shows at the bottom of an app session (#50). Windows is
/// told the work area ends above it, so maximised windows are not covered by it.
pub const APP_BAR_HEIGHT: u16 = 32;

/// What happened on the channel, for the browser.
#[derive(Debug, Clone)]
pub enum AppEvent {
    /// Windows started the program.
    Started,
    /// Windows could not start the program: a sentence for the user.
    Failed(String),
    /// Another program started in the running session (#50).
    Launched,
    /// Windows could not start another program in the running session (#50).
    LaunchFailed(String),
}

pub type AppEvents = Arc<dyn Fn(AppEvent) + Send + Sync>;

/// The program to start, as typed in the connection editor.
#[derive(Debug, Clone)]
pub struct AppSpec {
    pub program: String,
    pub args: String,
    pub folder: String,
}

impl AppSpec {
    /// Splits "C:\Tools\app.exe --flag" or "\"C:\Program Files\x\app.exe\" file.txt" into the
    /// program and its arguments. Without quotes the program ends after the first ".exe";
    /// anything else is taken as the program as a whole.
    pub fn parse(program: &str, folder: &str) -> Self {
        let text = program.trim();
        let (program, args) = if let Some(rest) = text.strip_prefix('"') {
            match rest.find('"') {
                Some(end) => (rest[..end].to_string(), rest[end + 1..].trim().to_string()),
                None => (rest.to_string(), String::new()),
            }
        } else {
            let lower = text.to_ascii_lowercase();
            match lower.find(".exe ") {
                Some(at) => (text[..at + 4].to_string(), text[at + 5..].trim().to_string()),
                None => (text.to_string(), String::new()),
            }
        };
        Self { program, args, folder: folder.trim().to_string() }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum Stage {
    WaitingForHandshake,
    Started,
}

pub struct RemoteAppChannel {
    app: AppSpec,
    width: u16,
    height: u16,
    stage: Stage,
    events: AppEvents,
    /// Asked once to hide the language bar (Windows answers with its status every time).
    langbar_asked: bool,
    /// The first program's result has come; later results belong to programs started in the
    /// running session (#50).
    first_result_seen: bool,
}

impl core::fmt::Debug for RemoteAppChannel {
    fn fmt(&self, f: &mut core::fmt::Formatter<'_>) -> core::fmt::Result {
        f.debug_struct("RemoteAppChannel").field("stage", &self.stage).finish()
    }
}

impl_as_any!(RemoteAppChannel);

impl RemoteAppChannel {
    pub fn new(app: AppSpec, width: u16, height: u16, events: AppEvents) -> Self {
        Self { app, width, height, stage: Stage::WaitingForHandshake, events, langbar_asked: false, first_result_seen: false }
    }
}

fn order(kind: u16, body: &[u8]) -> Vec<u8> {
    let mut v = Vec::with_capacity(4 + body.len());
    v.extend_from_slice(&kind.to_le_bytes());
    v.extend_from_slice(&((4 + body.len()) as u16).to_le_bytes());
    v.extend_from_slice(body);
    v
}

fn utf16(s: &str, max: usize) -> Vec<u8> {
    let mut out: Vec<u8> = s.encode_utf16().flat_map(|u| u.to_le_bytes()).collect();
    out.truncate(max & !1);
    out
}

fn sysparam_u8(param: u32, value: u8) -> Vec<u8> {
    let mut body = param.to_le_bytes().to_vec();
    body.push(value);
    order(ORDER_SYSPARAM, &body)
}

fn sysparam_rect(param: u32, left: u16, top: u16, right: u16, bottom: u16) -> Vec<u8> {
    let mut body = param.to_le_bytes().to_vec();
    for v in [left, top, right, bottom] {
        body.extend_from_slice(&v.to_le_bytes());
    }
    order(ORDER_SYSPARAM, &body)
}

/// The messages that follow the server's Handshake, ending with Client Execute.
fn start_messages(app: &AppSpec, width: u16, height: u16) -> Vec<Vec<u8>> {
    let mut out = vec![
        order(ORDER_HANDSHAKE, &CLIENT_BUILD.to_le_bytes()),
        // No local move/size: windows are moved and sized on the server.
        order(ORDER_CLIENTSTATUS, &0u32.to_le_bytes()),
        order(ORDER_LANGBARINFO, &LANGBAR_HIDDEN.to_le_bytes()),
    ];
    // High contrast off: flags (HCF_AVAILABLE and the hotkey defaults), empty colour scheme.
    let mut hc = SPI_SETHIGHCONTRAST.to_le_bytes().to_vec();
    hc.extend_from_slice(&0x0000_007Eu32.to_le_bytes());
    hc.extend_from_slice(&2u32.to_le_bytes());
    hc.extend_from_slice(&[0, 0]);
    out.push(order(ORDER_SYSPARAM, &hc));
    out.push(sysparam_u8(SPI_SETMOUSEBUTTONSWAP, 0));
    out.push(sysparam_u8(SPI_SETKEYBOARDPREF, 0));
    out.push(sysparam_u8(SPI_SETDRAGFULLWINDOWS, 1));
    out.push(sysparam_u8(SPI_SETKEYBOARDCUES, 0));
    out.extend(work_area_messages(width, height));
    out.push(exec_message(app));
    out
}

/// Where the "taskbar" (the browser's app bar) is and the work area above it, for a session of
/// this size. Sent at the start and after every resize.
pub fn work_area_messages(width: u16, height: u16) -> Vec<Vec<u8>> {
    let top = height.saturating_sub(APP_BAR_HEIGHT);
    vec![sysparam_rect(SPI_TASKBARPOS, 0, top, width, height), sysparam_rect(SPI_SETWORKAREA, 0, 0, width, top)]
}

/// Client Execute (MS-RDPERP 2.2.2.3.1): start a program, also in a running session (#50).
pub fn exec_message(app: &AppSpec) -> Vec<u8> {
    let exe = utf16(&app.program, MAX_PATH_BYTES);
    let dir = utf16(&app.folder, MAX_PATH_BYTES);
    let args = utf16(&app.args, MAX_ARGS_BYTES);
    let mut body = Vec::new();
    body.extend_from_slice(&(EXEC_FLAG_EXPAND_WORKINGDIRECTORY | EXEC_FLAG_EXPAND_ARGUMENTS).to_le_bytes());
    body.extend_from_slice(&(exe.len() as u16).to_le_bytes());
    body.extend_from_slice(&(dir.len() as u16).to_le_bytes());
    body.extend_from_slice(&(args.len() as u16).to_le_bytes());
    body.extend_from_slice(&exe);
    body.extend_from_slice(&dir);
    body.extend_from_slice(&args);
    order(ORDER_EXEC, &body)
}

/// A sentence for an Execute Result code (MS-RDPERP 2.2.2.8.1).
fn exec_failure(code: u16, program: &str) -> String {
    match code {
        3 => format!("Windows does not allow \"{program}\" to be started remotely: it only starts programs from its allow list. Allow other programs on that machine as described in Help > Single apps."),
        5 => format!("Windows could not find \"{program}\". Check the program name or its full path."),
        7 => "The Windows session is locked; sign out there and try again.".to_string(),
        8 => "Windows could not start the program: its folder is not valid.".to_string(),
        _ => format!("Windows could not start \"{program}\" (error {code})."),
    }
}

impl SvcProcessor for RemoteAppChannel {
    fn channel_name(&self) -> ChannelName {
        ChannelName::from_static(b"rail\0\0\0\0")
    }

    fn process(&mut self, payload: &[u8]) -> PduResult<Vec<SvcMessage>> {
        let mut out = Vec::new();
        let mut rest = payload;
        while rest.len() >= 4 {
            let kind = u16::from_le_bytes([rest[0], rest[1]]);
            let len = (u16::from_le_bytes([rest[2], rest[3]]) as usize).clamp(4, rest.len());
            let body = &rest[4..len];
            rest = &rest[len..];
            match kind {
                ORDER_HANDSHAKE | ORDER_HANDSHAKE_EX if self.stage == Stage::WaitingForHandshake => {
                    info!("RemoteApp: Windows is ready, starting the program");
                    self.stage = Stage::Started;
                    // Like the clipboard, this channel's messages carry CHANNEL_FLAG_SHOW_PROTOCOL.
                    out.extend(
                        start_messages(&self.app, self.width, self.height)
                            .into_iter()
                            .map(|m| SvcMessage::from(m).with_flags(ChannelFlags::SHOW_PROTOCOL)),
                    );
                }
                ORDER_EXEC_RESULT if body.len() >= 4 => {
                    let code = u16::from_le_bytes([body[2], body[3]]);
                    let first = !self.first_result_seen;
                    self.first_result_seen = true;
                    // The result names the program it is about (ExeOrFile, after 8 bytes).
                    let program = body
                        .get(10..12)
                        .map(|l| u16::from_le_bytes([l[0], l[1]]) as usize)
                        .and_then(|n| body.get(12..12 + n))
                        .map(|raw| {
                            let units: Vec<u16> = raw.chunks_exact(2).map(|c| u16::from_le_bytes([c[0], c[1]])).collect();
                            String::from_utf16_lossy(&units)
                        })
                        .filter(|p| !p.trim().is_empty())
                        .unwrap_or_else(|| self.app.program.clone());
                    match (code, first) {
                        (0, true) => {
                            info!("RemoteApp: the program started");
                            (self.events)(AppEvent::Started);
                        }
                        (0, false) => {
                            info!(%program, "RemoteApp: another program started");
                            (self.events)(AppEvent::Launched);
                        }
                        (_, true) => {
                            warn!("RemoteApp: Windows could not start the program (code {code})");
                            (self.events)(AppEvent::Failed(exec_failure(code, &program)));
                        }
                        (_, false) => {
                            warn!(%program, "RemoteApp: Windows could not start another program (code {code})");
                            (self.events)(AppEvent::LaunchFailed(exec_failure(code, &program)));
                        }
                    }
                }
                ORDER_LANGBARINFO => {
                    // Windows tells where its language bar is; ask for it hidden, as the
                    // browser has its own keyboard layout handling.
                    let status = body.get(..4).map(|b| u32::from_le_bytes([b[0], b[1], b[2], b[3]]));
                    debug!(?status, "RemoteApp: language bar");
                    if status != Some(LANGBAR_HIDDEN) && !self.langbar_asked {
                        self.langbar_asked = true;
                        out.push(SvcMessage::from(order(ORDER_LANGBARINFO, &LANGBAR_HIDDEN.to_le_bytes())).with_flags(ChannelFlags::SHOW_PROTOCOL));
                    }
                }
                other => debug!("RemoteApp: message {other:#06x} ({} bytes) not used", body.len()),
            }
        }
        Ok(out)
    }
}

impl SvcClientProcessor for RemoteAppChannel {}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn program_and_arguments_are_split() {
        let a = AppSpec::parse("notepad.exe", "");
        assert_eq!((a.program.as_str(), a.args.as_str()), ("notepad.exe", ""));
        let a = AppSpec::parse("C:\\Tools\\App.EXE  --flag x", " C:\\Data ");
        assert_eq!((a.program.as_str(), a.args.as_str(), a.folder.as_str()), ("C:\\Tools\\App.EXE", "--flag x", "C:\\Data"));
        let a = AppSpec::parse("\"C:\\Program Files\\X\\x.exe\" \"a b.txt\"", "");
        assert_eq!((a.program.as_str(), a.args.as_str()), ("C:\\Program Files\\X\\x.exe", "\"a b.txt\""));
        let a = AppSpec::parse("C:\\Program Files\\X\\x.exe", "");
        assert_eq!(a.program, "C:\\Program Files\\X\\x.exe");
        let a = AppSpec::parse("calc", "");
        assert_eq!((a.program.as_str(), a.args.as_str()), ("calc", ""));
    }

    #[test]
    fn handshake_starts_the_program_once() {
        let seen = Arc::new(parking_lot::Mutex::new(Vec::new()));
        let s2 = seen.clone();
        let s3 = seen.clone();
        let mut ch = RemoteAppChannel::new(
            AppSpec::parse("notepad.exe", ""),
            1280,
            720,
            Arc::new(move |e| s2.lock().push(format!("{e:?}"))),
        );
        let hs = order(ORDER_HANDSHAKE, &0x2580u32.to_le_bytes());
        let out = ch.process(&hs).unwrap();
        assert_eq!(out.len(), 11, "handshake, status, language bar, 7 system parameters, execute");
        let msgs = start_messages(&ch.app, 1280, 720);
        let exec = msgs.last().unwrap();
        assert_eq!(u16::from_le_bytes([exec[0], exec[1]]), ORDER_EXEC);
        assert_eq!(u16::from_le_bytes([exec[2], exec[3]]) as usize, exec.len());
        let exe_len = u16::from_le_bytes([exec[6], exec[7]]) as usize;
        assert_eq!(exe_len, "notepad.exe".len() * 2);
        assert_eq!(&exec[12..12 + exe_len], &utf16("notepad.exe", 520)[..]);
        // A second handshake does not start it again.
        assert!(ch.process(&hs).unwrap().is_empty());

        let mut result = vec![0u8; 12];
        result[2..4].copy_from_slice(&5u16.to_le_bytes());
        ch.process(&order(ORDER_EXEC_RESULT, &result)).unwrap();
        ch.process(&order(ORDER_EXEC_RESULT, &[0u8; 12])).unwrap();
        let seen = seen.lock();
        assert!(seen[0].contains("could not find"), "{seen:?}");
        assert!(seen[1].contains("Launched"), "later results are programs started in the session: {seen:?}");
        drop(seen);
        // A failure names the program from the result itself.
        let name = utf16("calc.exe", 520);
        let mut result = vec![0u8; 12];
        result[2..4].copy_from_slice(&3u16.to_le_bytes());
        result[10..12].copy_from_slice(&(name.len() as u16).to_le_bytes());
        result.extend_from_slice(&name);
        ch.process(&order(ORDER_EXEC_RESULT, &result)).unwrap();
        let seen = s3.lock();
        assert!(seen[2].starts_with("LaunchFailed") && seen[2].contains("calc.exe"), "{seen:?}");
        assert!(seen[2].contains("Help > Single apps"), "{seen:?}");
    }
}
