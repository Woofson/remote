//! Sound from Windows XP and Server 2003 (Legacy RDP, #42).
//!
//! The RDP library's sound channel only handles the Wave2 PDU of RDPSND version 8 (Windows 8
//! and newer). Older servers send each block as a Wave Info PDU (with the first four bytes of
//! sound) followed by a separate Wave PDU (four padding bytes, then the rest), and offer at
//! most 22.05 kHz. This channel speaks that older form: it picks PCM 16-bit stereo 22.05 kHz,
//! answers the training, puts each block back together, confirms it, and hands the browser
//! the sound doubled to 44.1 kHz (MS-RDPEA 2.2.2, 2.2.3).

use ironrdp_core::impl_as_any;
use ironrdp_pdu::gcc::ChannelName;
use ironrdp_pdu::PduResult;
use ironrdp_svc::{SvcClientProcessor, SvcMessage, SvcProcessor};
use std::sync::Arc;
use tracing::{debug, info};

const SNDC_CLOSE: u8 = 0x01;
const SNDC_WAVE: u8 = 0x02;
const SNDC_WAVECONFIRM: u8 = 0x05;
const SNDC_TRAINING: u8 = 0x06;
const SNDC_FORMATS: u8 = 0x07;

const RATE: u32 = 22_050;

/// Called with PCM 16-bit stereo at 44.1 kHz.
pub type SoundOut = Arc<dyn Fn(Vec<u8>) + Send + Sync>;

/// A Wave Info PDU waiting for its Wave PDU.
struct Pending {
    timestamp: u16,
    block: u8,
    first: [u8; 4],
    total: usize,
}

pub struct LegacySound {
    out: SoundOut,
    /// Our format was among the server's (otherwise no sound is asked for).
    usable: bool,
    pending: Option<Pending>,
}

impl core::fmt::Debug for LegacySound {
    fn fmt(&self, f: &mut core::fmt::Formatter<'_>) -> core::fmt::Result {
        f.debug_struct("LegacySound").field("usable", &self.usable).finish()
    }
}

impl_as_any!(LegacySound);

impl LegacySound {
    pub fn new(out: SoundOut) -> Self {
        Self { out, usable: false, pending: None }
    }
}

fn pdu(kind: u8, body: &[u8]) -> Vec<u8> {
    let mut out = vec![kind, 0];
    out.extend_from_slice(&(body.len() as u16).to_le_bytes());
    out.extend_from_slice(body);
    out
}

/// PCM 16-bit stereo at `RATE`, as an AUDIO_FORMAT.
fn our_format() -> Vec<u8> {
    let mut f = Vec::with_capacity(18);
    f.extend_from_slice(&1u16.to_le_bytes()); // WAVE_FORMAT_PCM
    f.extend_from_slice(&2u16.to_le_bytes());
    f.extend_from_slice(&RATE.to_le_bytes());
    f.extend_from_slice(&(RATE * 4).to_le_bytes());
    f.extend_from_slice(&4u16.to_le_bytes());
    f.extend_from_slice(&16u16.to_le_bytes());
    f.extend_from_slice(&0u16.to_le_bytes());
    f
}

/// Whether the server's format list (after the fixed part) contains ours.
fn offers_our_format(mut formats: &[u8], count: usize) -> bool {
    let ours = our_format();
    for _ in 0..count {
        if formats.len() < 18 {
            return false;
        }
        let extra = u16::from_le_bytes([formats[16], formats[17]]) as usize;
        if formats[..18] == ours[..] {
            return true;
        }
        formats = formats.get(18 + extra..).unwrap_or(&[]);
    }
    false
}

/// 16-bit stereo PCM at 22.05 kHz to 44.1 kHz: each frame, then the midpoint to the next.
pub fn double_rate(data: &[u8]) -> Vec<u8> {
    let frames: Vec<[i16; 2]> = data
        .chunks_exact(4)
        .map(|f| [i16::from_le_bytes([f[0], f[1]]), i16::from_le_bytes([f[2], f[3]])])
        .collect();
    let mut out = Vec::with_capacity(frames.len() * 8);
    for (i, f) in frames.iter().enumerate() {
        let next = frames.get(i + 1).copied().unwrap_or(*f);
        for ch in f {
            out.extend_from_slice(&ch.to_le_bytes());
        }
        for ch in 0..2 {
            let mid = ((i32::from(f[ch]) + i32::from(next[ch])) / 2) as i16;
            out.extend_from_slice(&mid.to_le_bytes());
        }
    }
    out
}

impl SvcProcessor for LegacySound {
    fn channel_name(&self) -> ChannelName {
        ChannelName::from_static(b"rdpsnd\0\0")
    }

    fn process(&mut self, payload: &[u8]) -> PduResult<Vec<SvcMessage>> {
        // The Wave PDU that follows a Wave Info PDU has no header of its own.
        if let Some(p) = self.pending.take() {
            let mut sound = p.first.to_vec();
            sound.extend_from_slice(payload.get(4..).unwrap_or(&[]));
            sound.truncate(p.total);
            (self.out)(double_rate(&sound));
            let mut body = p.timestamp.to_le_bytes().to_vec();
            body.extend_from_slice(&[p.block, 0]);
            return Ok(vec![SvcMessage::from(pdu(SNDC_WAVECONFIRM, &body))]);
        }
        if payload.len() < 4 {
            return Ok(vec![]);
        }
        let body_size = u16::from_le_bytes([payload[2], payload[3]]) as usize;
        let body = &payload[4..];
        match payload[0] {
            SNDC_FORMATS if body.len() >= 20 => {
                let count = u16::from_le_bytes([body[14], body[15]]) as usize;
                let version = u16::from_le_bytes([body[17], body[18]]);
                self.usable = offers_our_format(&body[20..], count);
                info!(version, usable = self.usable, "Legacy RDP sound: server formats");
                let mut reply = Vec::new();
                reply.extend_from_slice(&1u32.to_le_bytes()); // TSSNDCAPS_ALIVE
                reply.extend_from_slice(&0xFFFF_FFFFu32.to_le_bytes()); // volume
                reply.extend_from_slice(&0x0001_0000u32.to_le_bytes()); // pitch
                reply.extend_from_slice(&0u16.to_le_bytes()); // no UDP
                reply.extend_from_slice(&(u16::from(self.usable)).to_le_bytes());
                reply.push(0); // last block confirmed
                reply.extend_from_slice(&version.min(6).to_le_bytes());
                reply.push(0);
                if self.usable {
                    reply.extend_from_slice(&our_format());
                }
                Ok(vec![SvcMessage::from(pdu(SNDC_FORMATS, &reply))])
            }
            SNDC_TRAINING if body.len() >= 4 => Ok(vec![SvcMessage::from(pdu(SNDC_TRAINING, &body[..4]))]),
            SNDC_WAVE if body.len() >= 12 => {
                self.pending = Some(Pending {
                    timestamp: u16::from_le_bytes([body[0], body[1]]),
                    block: body[4],
                    first: [body[8], body[9], body[10], body[11]],
                    total: body_size.saturating_sub(8),
                });
                Ok(vec![])
            }
            SNDC_CLOSE => Ok(vec![]),
            other => {
                debug!("Legacy RDP sound: message {other:#04x} not used");
                Ok(vec![])
            }
        }
    }
}

impl SvcClientProcessor for LegacySound {}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::Mutex;

    #[test]
    fn a_wave_info_and_its_wave_become_one_block_and_a_confirm() {
        let got = Arc::new(Mutex::new(Vec::new()));
        let sink = Arc::clone(&got);
        let mut snd = LegacySound::new(Arc::new(move |pcm| sink.lock().unwrap().extend(pcm)));

        // Server formats: one unusable, then ours.
        let mut formats = vec![0u8; 20];
        formats[14..16].copy_from_slice(&2u16.to_le_bytes());
        formats[17..19].copy_from_slice(&5u16.to_le_bytes());
        let mut other = our_format();
        other[4..8].copy_from_slice(&11_025u32.to_le_bytes());
        formats.extend_from_slice(&other);
        formats.extend_from_slice(&our_format());
        let reply = snd.process(&pdu(SNDC_FORMATS, &formats)).unwrap();
        assert_eq!(reply.len(), 1);
        assert!(snd.usable);

        // 8 bytes of sound = 2 frames: first 4 in the Wave Info, rest in the Wave PDU.
        let sound: Vec<u8> = vec![1, 0, 2, 0, 3, 0, 4, 0];
        let mut info = vec![0x34, 0x12, 0, 0, 7, 0, 0, 0];
        info.extend_from_slice(&sound[..4]);
        let mut wave_info = vec![SNDC_WAVE, 0];
        wave_info.extend_from_slice(&((8 + sound.len()) as u16).to_le_bytes());
        wave_info.extend_from_slice(&info);
        assert!(snd.process(&wave_info).unwrap().is_empty());
        let mut wave = vec![0, 0, 0, 0];
        wave.extend_from_slice(&sound[4..]);
        let confirm = snd.process(&wave).unwrap();
        assert_eq!(confirm.len(), 1);
        // Two frames doubled to four.
        assert_eq!(got.lock().unwrap().len(), 16);
    }
}
