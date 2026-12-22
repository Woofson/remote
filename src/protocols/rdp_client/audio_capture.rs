//! Remote additions to two PDUs the connector builds internally and has no options for.
//!
//! - #37: Windows only opens the microphone channel (AUDIO_INPUT) for clients that set the
//!   INFO_AUDIOCAPTURE flag in the Client Info PDU (MS-RDPBCGR 2.2.1.11.1.1).
//! - #11: a RemoteApp session needs INFO_RAIL in the Client Info PDU, and the Remote Programs
//!   and Window List capability sets in every Confirm Active PDU (MS-RDPERP 1.3.2.1).
//!
//! This wrapper around the encrypted connection sets the flag bits on the one outgoing Client
//! Info PDU (only those bits change, no length change, at most once per connection) and, for
//! RemoteApp, re-encodes each Confirm Active PDU with the two capability sets added.

use core::pin::Pin;
use core::task::{Context, Poll};
use tokio::io::{AsyncRead, AsyncWrite, ReadBuf};

/// INFO_AUDIOCAPTURE in the Client Info flags.
pub const INFO_AUDIOCAPTURE: u32 = 0x0020_0000;
/// SEC_INFO_PKT in the basic security header: marks the Client Info PDU.
const SEC_INFO_PKT: u16 = 0x0040;
/// SEC_ENCRYPT: standard RDP encryption (never used with TLS); then the flags are not readable.
const SEC_ENCRYPT: u16 = 0x0008;

/// INFO_RAIL in the Client Info flags: the session hosts remote applications only.
pub const INFO_RAIL: u32 = 0x0000_8000;

pub struct AudioCaptureFlag<S> {
    inner: S,
    /// Flags to add to the Client Info PDU; 0 once it was patched (or nothing to add).
    add_flags: u32,
    /// Add the RemoteApp capability sets to Confirm Active PDUs.
    rail_caps: bool,
    /// The patched frame, while it is being written: (bytes, written so far, length the caller offered).
    patched: Option<(Vec<u8>, usize, usize)>,
}

impl<S> AudioCaptureFlag<S> {
    pub fn new(inner: S, audio_capture: bool) -> Self {
        Self::with_options(inner, if audio_capture { INFO_AUDIOCAPTURE } else { 0 }, false)
    }

    pub fn with_options(inner: S, add_flags: u32, rail_caps: bool) -> Self {
        Self { inner, add_flags, rail_caps, patched: None }
    }
}

/// Start of the MCS user data when `frame` is one whole TPKT + X.224 data + MCS Send Data
/// Request frame.
fn mcs_user_data_at(frame: &[u8]) -> Option<usize> {
    if frame.len() < 18 || frame[0] != 3 {
        return None;
    }
    let tpkt_len = u16::from_be_bytes([frame[2], frame[3]]) as usize;
    if tpkt_len != frame.len() || frame[4] != 2 || frame[5] != 0xF0 || frame[6] != 0x80 || frame[7] >> 2 != 25 {
        return None;
    }
    let (len, data) = if frame[13] & 0x80 != 0 {
        ((((frame[13] & 0x7F) as usize) << 8) | frame[14] as usize, 15)
    } else {
        (frame[13] as usize, 14)
    };
    (data + len == frame.len()).then_some(data)
}

/// Capability sets for RemoteApp (MS-RDPERP 2.2.1.1).
fn rail_capability_sets() -> [ironrdp_pdu::rdp::capability_sets::CapabilitySet; 2] {
    use ironrdp_pdu::rdp::capability_sets::{CapabilitySet, Rail, RailSupportLevel, WindowList, WindowSupportLevel};
    // TS_RAIL_LEVEL_SUPPORTED, and DOCKED_LANGBAR_SUPPORTED so Windows does not show its
    // floating language bar (the client asks for it hidden).
    let rail = Rail {
        support_level: RailSupportLevel::SUPPORTED | RailSupportLevel::DOCKED_LANGBAR_SUPPORTED,
    };
    let window = WindowList {
        support_level: WindowSupportLevel::Supported,
        num_icon_caches: 3,
        num_icon_cache_entries: 12,
    };
    [CapabilitySet::Rail(rail), CapabilitySet::WindowList(window)]
}

/// If `frame` is a Confirm Active PDU, the same PDU re-encoded with the RemoteApp capability sets.
fn with_rail_capabilities(frame: &[u8]) -> Option<Vec<u8>> {
    use ironrdp_pdu::mcs::SendDataRequest;
    use ironrdp_pdu::rdp::capability_sets::CapabilitySet;
    use ironrdp_pdu::rdp::headers::{ShareControlHeader, ShareControlPdu};
    use ironrdp_pdu::x224::X224;

    let data = mcs_user_data_at(frame)?;
    // Share Control Header: totalLength, then pduType (low 4 bits 3 = Confirm Active).
    if frame.len() < data + 4 || u16::from_le_bytes([frame[data + 2], frame[data + 3]]) & 0x000F != 0x3 {
        return None;
    }
    let request: X224<SendDataRequest<'_>> = ironrdp_core::decode(frame).ok()?;
    let mut header: ShareControlHeader = ironrdp_core::decode(&request.0.user_data).ok()?;
    let ShareControlPdu::ClientConfirmActive(confirm) = &mut header.share_control_pdu else {
        return None;
    };
    let sets = &mut confirm.pdu.capability_sets;
    sets.retain(|c| !matches!(c, CapabilitySet::Rail(_) | CapabilitySet::WindowList(_)));
    sets.extend(rail_capability_sets());
    let mut buf = ironrdp_core::WriteBuf::new();
    ironrdp_connector::encode_send_data_request(request.0.initiator_id, request.0.channel_id, &header, &mut buf).ok()?;
    Some(buf.into_inner())
}

/// If `frame` is one whole Client Info PDU (TPKT + X.224 data + MCS Send Data Request +
/// basic security header with SEC_INFO_PKT), the position of its flags field.
fn client_info_flags_at(frame: &[u8]) -> Option<usize> {
    if frame.len() < 30 || frame[0] != 3 {
        return None;
    }
    let tpkt_len = u16::from_be_bytes([frame[2], frame[3]]) as usize;
    // X.224 data TPDU: length indicator 2, code 0xF0, end of transmission.
    if tpkt_len != frame.len() || frame[4] != 2 || frame[5] != 0xF0 || frame[6] != 0x80 {
        return None;
    }
    // MCS Send Data Request (choice 25), then initiator, channel, priority/segmentation.
    if frame[7] >> 2 != 25 {
        return None;
    }
    let (len, data) = if frame[13] & 0x80 != 0 {
        ((((frame[13] & 0x7F) as usize) << 8) | frame[14] as usize, 15)
    } else {
        (frame[13] as usize, 14)
    };
    if data + len != frame.len() || len < 12 {
        return None;
    }
    let sec_flags = u16::from_le_bytes([frame[data], frame[data + 1]]);
    if sec_flags & SEC_INFO_PKT == 0 || sec_flags & SEC_ENCRYPT != 0 {
        return None;
    }
    // Security header (4 bytes), then CodePage (4 bytes), then the flags.
    Some(data + 8)
}

impl<S: AsyncWrite + Unpin> AsyncWrite for AudioCaptureFlag<S> {
    fn poll_write(mut self: Pin<&mut Self>, cx: &mut Context<'_>, buf: &[u8]) -> Poll<std::io::Result<usize>> {
        let this = &mut *self;
        if this.patched.is_none() && this.add_flags != 0 {
            if let Some(at) = client_info_flags_at(buf) {
                let mut copy = buf.to_vec();
                let flags = u32::from_le_bytes([copy[at], copy[at + 1], copy[at + 2], copy[at + 3]]) | this.add_flags;
                copy[at..at + 4].copy_from_slice(&flags.to_le_bytes());
                this.add_flags = 0;
                this.patched = Some((copy, 0, buf.len()));
            }
        }
        if this.patched.is_none() && this.rail_caps {
            if let Some(copy) = with_rail_capabilities(buf) {
                this.patched = Some((copy, 0, buf.len()));
            }
        }
        if let Some((copy, done, offered)) = this.patched.as_mut() {
            // The caller re-offers the rest of its bytes until all are written. The patched
            // frame may be longer, so report progress in the caller's bytes: nothing until the
            // last piece of the patched frame is out, then all of them.
            let n = match Pin::new(&mut this.inner).poll_write(cx, &copy[*done..]) {
                Poll::Ready(Ok(0)) => return Poll::Ready(Ok(0)),
                Poll::Ready(Ok(n)) => n,
                other => return other,
            };
            *done += n;
            if *done >= copy.len() {
                let offered = *offered;
                this.patched = None;
                return Poll::Ready(Ok(offered));
            }
            cx.waker().wake_by_ref();
            return Poll::Pending;
        }
        Pin::new(&mut this.inner).poll_write(cx, buf)
    }

    fn poll_flush(mut self: Pin<&mut Self>, cx: &mut Context<'_>) -> Poll<std::io::Result<()>> {
        Pin::new(&mut self.inner).poll_flush(cx)
    }

    fn poll_shutdown(mut self: Pin<&mut Self>, cx: &mut Context<'_>) -> Poll<std::io::Result<()>> {
        Pin::new(&mut self.inner).poll_shutdown(cx)
    }
}

impl<S: AsyncRead + Unpin> AsyncRead for AudioCaptureFlag<S> {
    fn poll_read(mut self: Pin<&mut Self>, cx: &mut Context<'_>, buf: &mut ReadBuf<'_>) -> Poll<std::io::Result<()>> {
        Pin::new(&mut self.inner).poll_read(cx, buf)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use ironrdp_core::{ReadCursor, WriteBuf};
    use ironrdp_pdu::rdp::client_info::{
        AddressFamily, ClientInfo, ClientInfoFlags, CompressionType, Credentials, ExtendedClientInfo, ExtendedClientOptionalInfo,
    };
    use ironrdp_pdu::rdp::headers::{BasicSecurityHeader, BasicSecurityHeaderFlags};
    use ironrdp_pdu::rdp::ClientInfoPdu;
    use tokio::io::AsyncWriteExt;

    /// A real Client Info PDU frame, encoded by the RDP library the way the connector sends it.
    fn client_info_frame(username: &str) -> Vec<u8> {
        let pdu = ClientInfoPdu {
            security_header: BasicSecurityHeader { flags: BasicSecurityHeaderFlags::INFO_PKT },
            client_info: ClientInfo {
                credentials: Credentials { username: username.into(), password: "secret".into(), domain: Some("TEST".into()) },
                password_cookie: None,
                code_page: 0,
                flags: ClientInfoFlags::MOUSE | ClientInfoFlags::UNICODE | ClientInfoFlags::LOGON_NOTIFY,
                compression_type: CompressionType::K8,
                alternate_shell: String::new(),
                work_dir: String::new(),
                extra_info: ExtendedClientInfo {
                    address_family: AddressFamily::INET,
                    address: "192.0.2.1".into(),
                    dir: "C:\\".into(),
                    optional_data: ExtendedClientOptionalInfo::default(),
                },
            },
        };
        let mut buf = WriteBuf::new();
        ironrdp_connector::encode_send_data_request(1007, 1003, &pdu, &mut buf).unwrap();
        buf.into_inner()
    }

    fn decode_flags(frame: &[u8]) -> ClientInfoFlags {
        let at = client_info_flags_at(frame).expect("a Client Info frame");
        let mut cur = ReadCursor::new(&frame[at - 8..]);
        let pdu: ClientInfoPdu = ironrdp_core::decode_cursor(&mut cur).unwrap();
        pdu.client_info.flags
    }

    async fn send_through(enabled: bool, frames: &[Vec<u8>]) -> Vec<u8> {
        let mut w = AudioCaptureFlag::new(Vec::new(), enabled);
        for f in frames {
            w.write_all(f).await.unwrap();
        }
        w.inner
    }

    #[tokio::test]
    async fn the_flag_is_set_on_the_client_info_pdu_only() {
        let info = client_info_frame("alice");
        // A long user name makes the MCS length take two bytes.
        let long = client_info_frame(&"x".repeat(200));
        let other = vec![3, 0, 0, 12, 2, 0xF0, 0x80, 0x64, 0, 1, 3, 0xEB];
        assert!(!decode_flags(&info).contains(ClientInfoFlags::AUDIO_CAPTURE));

        let out = send_through(true, &[other.clone(), info.clone()]).await;
        assert_eq!(&out[..other.len()], &other[..], "other frames pass unchanged");
        let sent = &out[other.len()..];
        assert_eq!(sent.len(), info.len(), "no length change");
        let flags = decode_flags(sent);
        assert!(flags.contains(ClientInfoFlags::AUDIO_CAPTURE));
        assert!(flags.contains(ClientInfoFlags::MOUSE | ClientInfoFlags::UNICODE | ClientInfoFlags::LOGON_NOTIFY), "other flags kept");
        let changed: Vec<usize> = (0..info.len()).filter(|&i| info[i] != sent[i]).collect();
        assert_eq!(changed.len(), 1, "exactly one byte differs");

        let out = send_through(true, std::slice::from_ref(&long)).await;
        assert!(decode_flags(&out).contains(ClientInfoFlags::AUDIO_CAPTURE));

        // Only once per connection, and never when switched off.
        let out = send_through(true, &[info.clone(), info.clone()]).await;
        assert!(!decode_flags(&out[info.len()..]).contains(ClientInfoFlags::AUDIO_CAPTURE));
        let out = send_through(false, std::slice::from_ref(&info)).await;
        assert_eq!(out, info);
    }

    fn confirm_active_frame() -> Vec<u8> {
        use ironrdp_pdu::rdp::capability_sets::{CapabilitySet, ClientConfirmActive, DemandActive};
        use ironrdp_pdu::rdp::headers::{encode_share_control, ShareControlPdu};
        let pdu = ShareControlPdu::ClientConfirmActive(ClientConfirmActive {
            originator_id: 1002,
            pdu: DemandActive {
                source_descriptor: "MSTSC".into(),
                capability_sets: vec![CapabilitySet::ColorCache(vec![6, 0, 0, 0])],
            },
        });
        let mut buf = WriteBuf::new();
        encode_share_control(1007, 1003, 0x1_03EA, pdu, &mut buf).unwrap();
        buf.into_inner()
    }

    fn capability_sets(frame: &[u8]) -> Vec<ironrdp_pdu::rdp::capability_sets::CapabilitySet> {
        use ironrdp_pdu::mcs::SendDataRequest;
        use ironrdp_pdu::rdp::headers::{ShareControlHeader, ShareControlPdu};
        use ironrdp_pdu::x224::X224;
        let request: X224<SendDataRequest<'_>> = ironrdp_core::decode(frame).unwrap();
        assert_eq!((request.0.initiator_id, request.0.channel_id), (1007, 1003));
        let header: ShareControlHeader = ironrdp_core::decode(&request.0.user_data).unwrap();
        assert_eq!(header.share_id, 0x1_03EA);
        match header.share_control_pdu {
            ShareControlPdu::ClientConfirmActive(c) => c.pdu.capability_sets,
            other => panic!("not a Confirm Active: {other:?}"),
        }
    }

    #[tokio::test]
    async fn remote_app_flag_and_capabilities_are_added() {
        use ironrdp_pdu::rdp::capability_sets::CapabilitySet;
        let info = client_info_frame("alice");
        let confirm = confirm_active_frame();
        let mut w = AudioCaptureFlag::with_options(Vec::new(), INFO_RAIL, true);
        w.write_all(&info).await.unwrap();
        w.write_all(&confirm).await.unwrap();
        // A second Confirm Active (after a resize) is patched as well.
        w.write_all(&confirm).await.unwrap();
        let out = w.inner;

        assert_eq!(decode_flags(&out[..info.len()]).bits() & INFO_RAIL, INFO_RAIL);
        let rest = &out[info.len()..];
        let first_len = u16::from_be_bytes([rest[2], rest[3]]) as usize;
        for frame in [&rest[..first_len], &rest[first_len..]] {
            let sets = capability_sets(frame);
            assert!(sets.iter().any(|c| matches!(c, CapabilitySet::ColorCache(_))), "existing sets kept");
            assert!(sets.iter().any(|c| matches!(c, CapabilitySet::Rail(v) if v.support_level.bits() == 3)));
            assert!(sets.iter().any(|c| matches!(c, CapabilitySet::WindowList(v) if v.num_icon_caches == 3 && v.num_icon_cache_entries == 12)));
        }

        // Without RemoteApp nothing changes.
        let mut w = AudioCaptureFlag::new(Vec::new(), false);
        w.write_all(&confirm).await.unwrap();
        assert_eq!(w.inner, confirm);
    }
}
