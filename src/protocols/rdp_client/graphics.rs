//! Remote addition (#52): the graphics pipeline (MS-RDPEGFX, "Microsoft::Windows::RDS::Graphics").
//!
//! With this channel Windows sends the screen in its newer formats (RemoteFX Progressive,
//! ClearCodec, Planar, solid fills, surface caches) instead of the classic bitmap updates.
//! `ironrdp-session` decodes them and paints them into the same session picture as before, so
//! Remote's picture path, recording and session sharing stay unchanged.
//!
//! Without video ([`client`]) every capability set says "AVC disabled", so Windows paints with
//! its picture formats only. The small cache (16 MB instead of 100 MB) keeps each session light.
//!
//! With video ([`video_client`], when the browser can play H.264) the browser builds the screen
//! itself: Remote sends it every graphics command in order (see [`VideoLink`]), with the
//! picture formats already decoded and the video passed through untouched, since some
//! commands copy pixels that earlier video painted.

use std::collections::{HashMap, VecDeque};
use std::sync::Arc;
use std::time::Duration;

use ironrdp_egfx::client::{BitmapUpdate, DecodeTimeouts, GraphicsPipelineClient, GraphicsPipelineHandler, Surface};
use ironrdp_egfx::decode::{DecodeStatus, DecodedFrame, DecodedPicture, DecoderError, DecoderResult, H264Decoder};
use ironrdp_egfx::pdu::{
    CacheToSurfacePdu, CapabilitiesV103Flags, CapabilitiesV104Flags, CapabilitiesV107Flags, CapabilitiesV10Flags,
    CapabilitiesV81Flags, CapabilitiesV8Flags, CapabilitySet, Codec1Type, EvictCacheEntryPdu,
    SolidFillPdu, SurfaceToCachePdu, SurfaceToSurfacePdu,
};
use parking_lot::Mutex;
use ironrdp_pdu::geometry::ExclusiveRectangle;
use tracing::{debug, info};

/// What Remote offers Windows, most capable first; Windows picks the best one it knows.
pub(crate) fn offered_capabilities() -> Vec<CapabilitySet> {
    vec![
        CapabilitySet::V10_7 {
            flags: CapabilitiesV107Flags::SMALL_CACHE | CapabilitiesV107Flags::AVC_DISABLED,
        },
        CapabilitySet::V10_6 {
            flags: CapabilitiesV104Flags::SMALL_CACHE | CapabilitiesV104Flags::AVC_DISABLED,
        },
        CapabilitySet::V10_5 {
            flags: CapabilitiesV104Flags::SMALL_CACHE | CapabilitiesV104Flags::AVC_DISABLED,
        },
        CapabilitySet::V10_4 {
            flags: CapabilitiesV104Flags::SMALL_CACHE | CapabilitiesV104Flags::AVC_DISABLED,
        },
        // Version 10.3 always uses the small cache.
        CapabilitySet::V10_3 {
            flags: CapabilitiesV103Flags::AVC_DISABLED,
        },
        CapabilitySet::V10_2 {
            flags: CapabilitiesV10Flags::SMALL_CACHE | CapabilitiesV10Flags::AVC_DISABLED,
        },
        CapabilitySet::V10 {
            flags: CapabilitiesV10Flags::SMALL_CACHE | CapabilitiesV10Flags::AVC_DISABLED,
        },
        CapabilitySet::V8 {
            flags: CapabilitiesV8Flags::SMALL_CACHE,
        },
    ]
}

/// Tells the library what to offer and logs what Windows chose.
struct RemoteGraphics;

impl GraphicsPipelineHandler for RemoteGraphics {
    fn capabilities(&self) -> Vec<CapabilitySet> {
        offered_capabilities()
    }

    fn on_capabilities_confirmed(&mut self, caps: &CapabilitySet) {
        info!(?caps, "Graphics pipeline: Windows confirmed the graphics channel");
    }

    fn on_reset_graphics(&mut self, width: u32, height: u32) {
        debug!(width, height, "Graphics pipeline: graphics output reset");
    }

    fn on_close(&mut self) {
        debug!("Graphics pipeline: channel closed");
    }
}

/// The channel, ready to register on the dynamic channel client.
pub(crate) fn client() -> GraphicsPipelineClient {
    GraphicsPipelineClient::new(Box::new(RemoteGraphics), None)
}

// ---------------------------------------------------------------------------------------------
// Video to the browser (#52)
// ---------------------------------------------------------------------------------------------

/// Packet to the browser carrying graphics commands, in the order they apply: `[0x07, command*]`.
///
/// Numbers are big-endian; rectangles are `left, top, right, bottom` (u16, right and bottom
/// exclusive); `id` is a surface (u16), `slot` a cache slot (u16).
pub(crate) const PACKET_GRAPHICS: u8 = 0x07;

/// The browser's answer for each video picture: `[0x13, seq: u32, width: u16, height: u16]`,
/// width and height 0 when it could not decode it.
pub(crate) const PACKET_VIDEO_DECODED: u8 = 0x13;

mod op {
    /// `[op]`: the channel (re)started; forget all surfaces, the cache and the video.
    pub const START: u8 = 0x01;
    /// `[op, width, height]`: the screen has this size now (surfaces and cache stay).
    pub const RESET: u8 = 0x02;
    /// `[op, id, width, height]`
    pub const CREATE: u8 = 0x03;
    /// `[op, id]`
    pub const DELETE: u8 = 0x04;
    /// `[op, id, x, y]`: the surface shows at this place on the screen.
    pub const MAP: u8 = 0x05;
    /// `[op, id, r, g, b, count: u16, rect*count]`
    pub const FILL: u8 = 0x06;
    /// `[op, source id, destination id, rect, count: u16, (x, y)*count]`
    pub const COPY: u8 = 0x07;
    /// `[op, id, slot, rect]`
    pub const TO_CACHE: u8 = 0x08;
    /// `[op, slot, id, count: u16, (x, y)*count]`
    pub const FROM_CACHE: u8 = 0x09;
    /// `[op, slot]`
    pub const EVICT: u8 = 0x0A;
    /// `[op, id, x, y, width, height, kind: u8, length: u32, data]`; kind 0 is RGBA, 1 PNG.
    pub const BITMAP: u8 = 0x0B;
    /// `[op, seq: u32, length: u32, H.264 data]`: decode, then answer with
    /// [`super::PACKET_VIDEO_DECODED`].
    pub const VIDEO_DATA: u8 = 0x0C;
    /// `[op, id, seq: u8, source x, source y, x, y, width, height]`: draw part of the picture
    /// `seq` (lowest 8 bits) decoded.
    pub const VIDEO_PAINT: u8 = 0x0D;
    /// `[op]`: the video stream starts over with its next key frame.
    pub const VIDEO_RESET: u8 = 0x0E;
    /// `[op]`: one frame from Windows is complete; show it.
    pub const END_FRAME: u8 = 0x0F;
    /// `[op, state]`: what Windows agreed to at this start, for the session's status:
    /// 0 no video, 1 video for moving content, 2 video off while someone watching cannot play it.
    pub const VIDEO_STATUS: u8 = 0x10;
}

/// Bitmaps up to this many pixels go as they are even in internet mode (packing costs more).
const PNG_FROM_PIXELS: usize = 2048;

/// What the video engine shares between the graphics channel and Remote's session loop.
#[derive(Default)]
struct LinkState {
    /// Commands not yet sent to the browser.
    out: Vec<u8>,
    next_seq: u32,
    /// Pictures handed to the browser and not yet returned to the library, oldest first.
    pending: VecDeque<u32>,
    /// The browser's answers: picture size, or `None` when it could not decode the picture.
    decoded: HashMap<u32, Option<(u16, u16)>>,
    /// Where in `out` the channel started over: each start begins a packet of its own, so a
    /// recording can be played from there.
    starts: Vec<usize>,
}

/// Where the command at `at` in a packet ends, or `None` when it cannot be read.
fn command_end(packet: &[u8], at: usize) -> Option<usize> {
    let be16 = |at: usize| packet.get(at..at + 2).map(|b| usize::from(u16::from_be_bytes([b[0], b[1]])));
    let be32 = |at: usize| packet.get(at..at + 4).map(|b| u32::from_be_bytes([b[0], b[1], b[2], b[3]]) as usize);
    let body = at + 1;
    let end = match *packet.get(at)? {
        op::START | op::VIDEO_RESET | op::END_FRAME => body,
        op::RESET => body + 4,
        op::CREATE | op::MAP => body + 6,
        op::DELETE | op::EVICT => body + 2,
        op::FILL => body + 7 + be16(body + 5)? * 8,
        op::COPY => body + 14 + be16(body + 12)? * 4,
        op::TO_CACHE => body + 12,
        op::FROM_CACHE => body + 6 + be16(body + 4)? * 4,
        op::BITMAP => body + 15 + be32(body + 11)?,
        op::VIDEO_DATA => body + 8 + be32(body + 4)?,
        op::VIDEO_PAINT => body + 15,
        op::VIDEO_STATUS => body + 1,
        _ => return None,
    };
    (end <= packet.len()).then_some(end)
}

/// The commands of a packet as (start, end) places, while they can be read.
fn commands(packet: &[u8]) -> impl Iterator<Item = (usize, usize)> + '_ {
    let mut at = usize::from(packet.first() == Some(&PACKET_GRAPHICS));
    std::iter::from_fn(move || {
        if at == 0 || at >= packet.len() {
            return None;
        }
        let Some(end) = command_end(packet, at) else {
            at = packet.len();
            return None;
        };
        let cmd = (at, end);
        at = end;
        Some(cmd)
    })
}

/// A packet of graphics commands carries video (recordings wait for a quiet moment before
/// starting the channel over, as Windows sends moving parts as bitmaps for a while after).
pub(crate) fn carries_video(packet: &[u8]) -> bool {
    commands(packet).any(|(at, _)| packet[at] == op::VIDEO_DATA)
}

/// A packet of graphics commands with its larger plain bitmaps made PNG (the browser reads
/// both), or `None` when there is nothing to make smaller or the packet cannot be read.
/// Recordings use it (#52): live, on the local network, plain bitmaps cost the browser least,
/// but on disk they are several times the size. Bitmaps from `min_pixels` are made PNG.
pub(crate) fn with_png_bitmaps(packet: &[u8], min_pixels: usize) -> Option<Vec<u8>> {
    let be16 = |at: usize| usize::from(u16::from_be_bytes([packet[at], packet[at + 1]]));
    let mut out = Vec::with_capacity(packet.len() / 2);
    let mut copied = 0; // packet[..copied] is in `out` already
    let mut read = 1;
    for (at, end) in commands(packet) {
        read = end;
        if packet[at] != op::BITMAP {
            continue;
        }
        let body = at + 1;
        let (w, h, kind) = (be16(body + 6), be16(body + 8), packet[body + 10]);
        let data = &packet[body + 15..end];
        let pixels = w * h;
        if kind == 0 && pixels >= min_pixels && data.len() == pixels * 4 && data.chunks_exact(4).all(|p| p[3] == 0xFF) {
            let rgb: Vec<u8> = data.chunks_exact(4).flat_map(|p| [p[0], p[1], p[2]]).collect();
            let png = crate::protocols::picture::encode_png(w, h, &rgb);
            out.extend_from_slice(&packet[copied..body + 10]);
            out.push(1);
            out.extend_from_slice(&u32::try_from(png.len()).ok()?.to_be_bytes());
            out.extend_from_slice(&png);
            copied = end;
        }
    }
    if read != packet.len() || copied == 0 {
        return None; // unreadable, or nothing changed
    }
    out.extend_from_slice(&packet[copied..]);
    Some(out)
}

/// The link between the graphics channel (which runs inside the RDP library) and Remote's
/// session loop, which sends the commands on and passes the browser's answers back.
pub struct VideoLink {
    state: Mutex<LinkState>,
    /// Internet mode: larger bitmaps go as PNG.
    png: bool,
    /// Video is offered to Windows (off while someone watching cannot play it). Windows keeps
    /// to what was agreed when it connected, so a change takes a new connection.
    allowed: std::sync::atomic::AtomicBool,
}

impl VideoLink {
    pub fn new(png: bool) -> Arc<Self> {
        Arc::new(Self {
            state: Mutex::new(LinkState::default()),
            png,
            allowed: std::sync::atomic::AtomicBool::new(true),
        })
    }

    /// Whether video is offered to Windows on the next connection.
    pub(crate) fn allowed(&self) -> bool {
        self.allowed.load(std::sync::atomic::Ordering::Relaxed)
    }

    /// Allow video or not; true when that is a change (then the next connection starts with
    /// nothing left over from this one).
    pub(crate) fn set_allowed(&self, allow: bool) -> bool {
        if self.allowed.swap(allow, std::sync::atomic::Ordering::Relaxed) == allow {
            return false;
        }
        *self.state.lock() = LinkState::default();
        true
    }

    /// The commands gathered since the last call, as packets for the browser: one, or more
    /// when the channel started over in between (a start always begins a packet).
    pub(crate) fn take_packets(&self) -> Vec<Vec<u8>> {
        let mut st = self.state.lock();
        let out = std::mem::take(&mut st.out);
        let mut cuts: Vec<usize> = std::mem::take(&mut st.starts).into_iter().filter(|&at| at > 0 && at < out.len()).collect();
        cuts.push(out.len());
        let mut packets = Vec::new();
        let mut from = 0;
        for to in cuts {
            if to > from {
                let mut pkt = Vec::with_capacity(to - from + 1);
                pkt.push(PACKET_GRAPHICS);
                pkt.extend_from_slice(&out[from..to]);
                packets.push(pkt);
                from = to;
            }
        }
        packets
    }

    /// The browser's answer for picture `seq`.
    pub(crate) fn decoded(&self, seq: u32, size: Option<(u16, u16)>) {
        let mut st = self.state.lock();
        if st.pending.contains(&seq) {
            st.decoded.insert(seq, size);
        }
    }

    /// Whether the library still waits for pictures from the browser.
    pub(crate) fn waiting(&self) -> bool {
        !self.state.lock().pending.is_empty()
    }

    fn push(&self, cmd: &[u8]) {
        self.state.lock().out.extend_from_slice(cmd);
    }
}

impl std::fmt::Debug for VideoLink {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.debug_struct("VideoLink").field("png", &self.png).finish_non_exhaustive()
    }
}

/// Command bytes, built big-endian.
struct Cmd(Vec<u8>);

impl Cmd {
    fn new(op: u8) -> Self {
        Self(vec![op])
    }
    fn u8(mut self, v: u8) -> Self {
        self.0.push(v);
        self
    }
    fn u16(mut self, v: u16) -> Self {
        self.0.extend_from_slice(&v.to_be_bytes());
        self
    }
    fn u32(mut self, v: u32) -> Self {
        self.0.extend_from_slice(&v.to_be_bytes());
        self
    }
    fn rect(self, r: &ExclusiveRectangle) -> Self {
        self.u16(r.left).u16(r.top).u16(r.right).u16(r.bottom)
    }
    fn count(self, n: usize) -> Self {
        self.u16(u16::try_from(n).unwrap_or(u16::MAX))
    }
    fn bytes(mut self, b: &[u8]) -> Self {
        self.0.extend_from_slice(&u32::try_from(b.len()).unwrap_or(u32::MAX).to_be_bytes());
        self.0.extend_from_slice(b);
        self
    }
}

/// A picture "decoded" for the library while the browser holds the real one. Each pixel tells
/// which picture it stands for and where it is (`seq` low 8 bits, x and y 12 bits each), so
/// the parts the library cuts from it tell the browser what to draw.
fn placeholder(seq: u32, width: u16, height: u16) -> DecodedFrame {
    let (w, h) = (u32::from(width), u32::from(height));
    let tag = (seq & 0xFF) << 24;
    let row: Vec<u32> = (0..w).map(|x| tag | (x & 0xFFF) << 12).collect();
    let mut data = Vec::with_capacity(w as usize * h as usize * 4);
    for y in 0..h {
        for &px in &row {
            data.extend_from_slice(&(px | (y & 0xFFF)).to_be_bytes());
        }
    }
    DecodedFrame::new(data, w, h)
}

/// What a part cut from [`placeholder`] stands for: picture (low 8 bits), x and y.
fn placeholder_origin(data: &[u8]) -> Option<(u8, u16, u16)> {
    let v = u32::from_be_bytes(data.get(..4)?.try_into().ok()?);
    Some(((v >> 24) as u8, ((v >> 12) & 0xFFF) as u16, (v & 0xFFF) as u16))
}

/// Records every graphics command for the browser.
struct BrowserGraphics {
    link: Arc<VideoLink>,
}

impl BrowserGraphics {
    fn push(&self, cmd: Cmd) {
        self.link.push(&cmd.0);
    }
}

impl GraphicsPipelineHandler for BrowserGraphics {
    fn capabilities(&self) -> Vec<CapabilitySet> {
        // Without video the commands still come to the browser, just never as video.
        if self.link.allowed() { offered_video_capabilities() } else { offered_capabilities() }
    }

    fn on_capabilities_confirmed(&mut self, caps: &CapabilitySet) {
        info!(?caps, "Graphics pipeline: Windows confirmed the graphics channel, video to the browser");
        let mut st = self.link.state.lock();
        let at = st.out.len();
        st.starts.push(at);
        st.out.push(op::START);
        let status = if !self.link.allowed() {
            2
        } else {
            u8::from(windows_sends_video(caps))
        };
        st.out.extend_from_slice(&[op::VIDEO_STATUS, status]);
    }

    fn on_reset_graphics(&mut self, width: u32, height: u32) {
        let (w, h) = (u16::try_from(width).unwrap_or(u16::MAX), u16::try_from(height).unwrap_or(u16::MAX));
        self.push(Cmd::new(op::RESET).u16(w).u16(h));
    }

    fn on_surface_created(&mut self, surface: &Surface) {
        self.push(Cmd::new(op::CREATE).u16(surface.id).u16(surface.width).u16(surface.height));
    }

    fn on_surface_deleted(&mut self, surface_id: u16) {
        self.push(Cmd::new(op::DELETE).u16(surface_id));
    }

    fn on_surface_mapped(&mut self, surface_id: u16, origin_x: u32, origin_y: u32) {
        let (x, y) = (u16::try_from(origin_x).unwrap_or(u16::MAX), u16::try_from(origin_y).unwrap_or(u16::MAX));
        self.push(Cmd::new(op::MAP).u16(surface_id).u16(x).u16(y));
    }

    fn on_bitmap_updated(&mut self, update: &BitmapUpdate) {
        let r = &update.destination_rectangle;
        let (w, h) = (r.right.saturating_sub(r.left), r.bottom.saturating_sub(r.top));
        if w == 0 || h == 0 {
            return;
        }
        if matches!(update.codec_id, Codec1Type::Avc420 | Codec1Type::Avc444 | Codec1Type::Avc444v2) {
            let Some((seq, sx, sy)) = placeholder_origin(&update.data) else { return };
            self.push(
                Cmd::new(op::VIDEO_PAINT).u16(update.surface_id).u8(seq).u16(sx).u16(sy).u16(r.left).u16(r.top).u16(w).u16(h),
            );
            return;
        }
        let pixels = usize::from(w) * usize::from(h);
        if update.data.len() < pixels * 4 {
            return;
        }
        // The desktop is opaque; only the Alpha codec sets transparency on purpose.
        let keep_alpha = update.codec_id == Codec1Type::Alpha;
        let cmd = Cmd::new(op::BITMAP).u16(update.surface_id).u16(r.left).u16(r.top).u16(w).u16(h);
        if self.link.png && pixels >= PNG_FROM_PIXELS && !keep_alpha {
            let rgb: Vec<u8> = update.data[..pixels * 4].chunks_exact(4).flat_map(|p| [p[0], p[1], p[2]]).collect();
            let png = crate::protocols::picture::encode_png(usize::from(w), usize::from(h), &rgb);
            self.push(cmd.u8(1).bytes(&png));
        } else if keep_alpha {
            self.push(cmd.u8(0).bytes(&update.data[..pixels * 4]));
        } else {
            let mut rgba = update.data[..pixels * 4].to_vec();
            rgba.chunks_exact_mut(4).for_each(|p| p[3] = 0xFF);
            self.push(cmd.u8(0).bytes(&rgba));
        }
    }

    fn on_frame_complete(&mut self, _frame_id: u32) {
        self.push(Cmd::new(op::END_FRAME));
    }

    fn on_solid_fill(&mut self, pdu: &SolidFillPdu) {
        let c = &pdu.fill_pixel;
        let mut cmd = Cmd::new(op::FILL).u16(pdu.surface_id).u8(c.r).u8(c.g).u8(c.b).count(pdu.rectangles.len());
        for r in &pdu.rectangles {
            cmd = cmd.rect(r);
        }
        self.push(cmd);
    }

    fn on_surface_to_surface(&mut self, pdu: &SurfaceToSurfacePdu) {
        let mut cmd = Cmd::new(op::COPY)
            .u16(pdu.source_surface_id)
            .u16(pdu.destination_surface_id)
            .rect(&pdu.source_rectangle)
            .count(pdu.destination_points.len());
        for p in &pdu.destination_points {
            cmd = cmd.u16(p.x).u16(p.y);
        }
        self.push(cmd);
    }

    fn on_surface_to_cache(&mut self, pdu: &SurfaceToCachePdu) {
        self.push(Cmd::new(op::TO_CACHE).u16(pdu.surface_id).u16(pdu.cache_slot).rect(&pdu.source_rectangle));
    }

    fn on_cache_to_surface(&mut self, pdu: &CacheToSurfacePdu) {
        let mut cmd = Cmd::new(op::FROM_CACHE).u16(pdu.cache_slot).u16(pdu.surface_id).count(pdu.destination_points.len());
        for p in &pdu.destination_points {
            cmd = cmd.u16(p.x).u16(p.y);
        }
        self.push(cmd);
    }

    fn on_evict_cache_entry(&mut self, pdu: &EvictCacheEntryPdu) {
        self.push(Cmd::new(op::EVICT).u16(pdu.cache_slot));
    }

    fn on_close(&mut self) {
        debug!("Graphics pipeline: channel closed");
    }
}

/// Passes the video to the browser instead of decoding it: the library waits for the browser's
/// answer, so a slow browser slows Windows down instead of falling behind.
struct BrowserDecoder {
    link: Arc<VideoLink>,
}

impl H264Decoder for BrowserDecoder {
    fn decode(&mut self, _data: &[u8]) -> DecoderResult<DecodedFrame> {
        Err(DecoderError::msg("the browser decodes the video"))
    }

    fn submit(&mut self, data: &[u8]) -> DecoderResult<DecodeStatus> {
        let mut st = self.link.state.lock();
        let seq = st.next_seq;
        st.next_seq = st.next_seq.wrapping_add(1);
        st.pending.push_back(seq);
        let cmd = Cmd::new(op::VIDEO_DATA).u32(seq).bytes(data);
        st.out.extend_from_slice(&cmd.0);
        Ok(DecodeStatus::Pending)
    }

    fn poll_decoded(&mut self) -> Option<DecoderResult<DecodedPicture>> {
        let mut st = self.link.state.lock();
        let seq = *st.pending.front()?;
        let answer = st.decoded.remove(&seq)?;
        st.pending.pop_front();
        drop(st);
        Some(match answer {
            Some((w, h)) if w > 0 && h > 0 => Ok(DecodedPicture::Rgba(placeholder(seq, w, h))),
            _ => Err(DecoderError::msg("the browser could not decode the picture")),
        })
    }

    // Claimed so the library keeps the newer channel versions, which Windows needs before it
    // sends video. With AVC444 the browser shows the main picture (4:2:0); the library paints it
    // "as returned" and leaves the extra colour detail out.
    fn submit_returns_yuv420(&self) -> bool {
        true
    }

    fn reset(&mut self) {
        let mut st = self.link.state.lock();
        st.pending.clear();
        st.decoded.clear();
        st.out.push(op::VIDEO_RESET);
    }
}

/// Whether the version Windows confirmed lets it send video (AVC420).
fn windows_sends_video(caps: &CapabilitySet) -> bool {
    match caps {
        CapabilitySet::V8_1 { flags } => flags.contains(CapabilitiesV81Flags::AVC420_ENABLED),
        CapabilitySet::V10 { flags } | CapabilitySet::V10_2 { flags } => !flags.contains(CapabilitiesV10Flags::AVC_DISABLED),
        CapabilitySet::V10_1 => true,
        CapabilitySet::V10_3 { flags } => !flags.contains(CapabilitiesV103Flags::AVC_DISABLED),
        CapabilitySet::V10_4 { flags }
        | CapabilitySet::V10_5 { flags }
        | CapabilitySet::V10_6 { flags }
        | CapabilitySet::V10_6Err { flags } => !flags.contains(CapabilitiesV104Flags::AVC_DISABLED),
        CapabilitySet::V10_7 { flags } => !flags.contains(CapabilitiesV107Flags::AVC_DISABLED),
        _ => false,
    }
}

/// What Remote offers Windows when the browser plays the video: the same versions as without
/// video, now with video allowed, and the older 8.1 with AVC420.
pub(crate) fn offered_video_capabilities() -> Vec<CapabilitySet> {
    vec![
        CapabilitySet::V10_7 {
            flags: CapabilitiesV107Flags::SMALL_CACHE,
        },
        CapabilitySet::V10_6 {
            flags: CapabilitiesV104Flags::SMALL_CACHE,
        },
        CapabilitySet::V10_5 {
            flags: CapabilitiesV104Flags::SMALL_CACHE,
        },
        CapabilitySet::V10_4 {
            flags: CapabilitiesV104Flags::SMALL_CACHE,
        },
        CapabilitySet::V10_3 {
            flags: CapabilitiesV103Flags::empty(),
        },
        CapabilitySet::V10_2 {
            flags: CapabilitiesV10Flags::SMALL_CACHE,
        },
        CapabilitySet::V10 {
            flags: CapabilitiesV10Flags::SMALL_CACHE,
        },
        CapabilitySet::V8_1 {
            flags: CapabilitiesV81Flags::AVC420_ENABLED | CapabilitiesV81Flags::SMALL_CACHE,
        },
        CapabilitySet::V8 {
            flags: CapabilitiesV8Flags::SMALL_CACHE,
        },
    ]
}

/// The channel with video passed to the browser.
pub(crate) fn video_client(link: Arc<VideoLink>) -> GraphicsPipelineClient {
    GraphicsPipelineClient::new(
        Box::new(BrowserGraphics { link: link.clone() }),
        Some(Box::new(BrowserDecoder { link })),
    )
    // A browser on a slow connection answers later than a local decoder.
    .with_decode_timeouts(DecodeTimeouts::new(Duration::from_secs(1), Duration::from_secs(5)))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn video_is_never_offered() {
        for caps in offered_capabilities() {
            let avc_off = match &caps {
                CapabilitySet::V10_7 { flags } => flags.contains(CapabilitiesV107Flags::AVC_DISABLED),
                CapabilitySet::V10_6 { flags } | CapabilitySet::V10_5 { flags } | CapabilitySet::V10_4 { flags } => {
                    flags.contains(CapabilitiesV104Flags::AVC_DISABLED)
                }
                CapabilitySet::V10_3 { flags } => flags.contains(CapabilitiesV103Flags::AVC_DISABLED),
                CapabilitySet::V10_2 { flags } | CapabilitySet::V10 { flags } => {
                    flags.contains(CapabilitiesV10Flags::AVC_DISABLED)
                }
                CapabilitySet::V8 { .. } => true,
                other => panic!("unexpected capability set {other:?}"),
            };
            assert!(avc_off, "{caps:?} would let Windows send video");
        }
    }

    #[test]
    fn a_cut_from_the_placeholder_tells_picture_and_place() {
        let frame = placeholder(0x1_23, 1600, 912);
        let at = |x: usize, y: usize| &frame.data()[(y * 1600 + x) * 4..];
        assert_eq!(placeholder_origin(at(0, 0)), Some((0x23, 0, 0)));
        assert_eq!(placeholder_origin(at(1599, 911)), Some((0x23, 1599, 911)));
        assert_eq!(placeholder_origin(at(120, 37)), Some((0x23, 120, 37)));
    }

    #[test]
    fn video_pictures_go_to_the_browser_and_return_in_order() {
        let link = VideoLink::new(false);
        let mut dec = BrowserDecoder { link: link.clone() };
        assert!(matches!(dec.submit(&[0, 0, 1, 0x65]), Ok(DecodeStatus::Pending)));
        assert!(matches!(dec.submit(&[0, 0, 1, 0x41]), Ok(DecodeStatus::Pending)));
        let pkt = link.take_packets().pop().expect("commands for the browser");
        assert_eq!(pkt[0], PACKET_GRAPHICS);
        assert_eq!(&pkt[1..14], &[op::VIDEO_DATA, 0, 0, 0, 0, 0, 0, 0, 4, 0, 0, 1, 0x65]);
        assert!(link.take_packets().is_empty());
        // The second answer arrives first: nothing until the first is in.
        link.decoded(1, Some((16, 16)));
        assert!(dec.poll_decoded().is_none());
        link.decoded(0, None);
        assert!(matches!(dec.poll_decoded(), Some(Err(_))));
        match dec.poll_decoded() {
            Some(Ok(DecodedPicture::Rgba(f))) => assert_eq!((f.width(), f.height()), (16, 16)),
            _ => panic!("second picture expected"),
        }
        assert!(!link.waiting());
    }

    #[test]
    fn recordings_get_larger_bitmaps_as_png() {
        let mut pkt = vec![PACKET_GRAPHICS];
        pkt.extend(Cmd::new(op::FILL).u16(0).u8(1).u8(2).u8(3).count(1).u16(0).u16(0).u16(4).u16(4).0);
        let big: Vec<u8> = (0..64 * 64).flat_map(|i| [(i % 251) as u8, 7, 9, 0xFF]).collect();
        pkt.extend(Cmd::new(op::BITMAP).u16(0).u16(5).u16(6).u16(64).u16(64).u8(0).bytes(&big).0);
        let small: Vec<u8> = [0x10, 0x10, 0x10, 0xFF].repeat(8 * 8);
        pkt.extend(Cmd::new(op::BITMAP).u16(0).u16(1).u16(1).u16(8).u16(8).u8(0).bytes(&small).0);
        pkt.extend(Cmd::new(op::VIDEO_DATA).u32(3).bytes(&[1, 2, 3]).0);
        pkt.push(op::END_FRAME);
        let out = with_png_bitmaps(&pkt, PNG_FROM_PIXELS).expect("the large bitmap becomes PNG");
        assert!(out.len() < pkt.len() / 2);
        // The commands before and after stay as they were.
        assert_eq!(out[..20], pkt[..20]);
        assert!(out.ends_with(&pkt[pkt.len() - (16 + 8 * 8 * 4 + 12 + 1)..]));
        let png_at = 1 + 16 + 1 + 10; // packet type, the fill, the bitmap command up to its kind
        assert_eq!(out[png_at], 1);
        assert_eq!(&out[png_at + 5..png_at + 9], b"\x89PNG");
        // Nothing to change, or a packet that cannot be read: left alone.
        assert!(with_png_bitmaps(&[PACKET_GRAPHICS, op::END_FRAME], PNG_FROM_PIXELS).is_none());
        assert!(with_png_bitmaps(&pkt[..pkt.len() - 20], PNG_FROM_PIXELS).is_none());
        // A lower limit takes the small one too.
        assert!(with_png_bitmaps(&pkt, 64).unwrap().len() < out.len());
        assert!(carries_video(&pkt));
        assert!(!carries_video(&out[..out.len() - 13]));
    }

    #[test]
    fn a_fresh_start_begins_its_own_packet() {
        let link = VideoLink::new(false);
        let mut gfx = BrowserGraphics { link: link.clone() };
        gfx.on_frame_complete(1);
        gfx.on_capabilities_confirmed(&CapabilitySet::V10_7 { flags: CapabilitiesV107Flags::SMALL_CACHE });
        gfx.on_frame_complete(2);
        let packets = link.take_packets();
        assert_eq!(
            packets,
            vec![
                vec![PACKET_GRAPHICS, op::END_FRAME],
                vec![PACKET_GRAPHICS, op::START, op::VIDEO_STATUS, 1, op::END_FRAME]
            ]
        );
        assert!(link.take_packets().is_empty());
    }

    #[test]
    fn a_start_says_whether_windows_sends_video() {
        let link = VideoLink::new(false);
        let mut gfx = BrowserGraphics { link: link.clone() };
        let status = |gfx: &mut BrowserGraphics, caps: CapabilitySet| {
            gfx.on_capabilities_confirmed(&caps);
            let packet = gfx.link.take_packets().pop().unwrap();
            assert_eq!(packet[..3], [PACKET_GRAPHICS, op::START, op::VIDEO_STATUS]);
            packet[3]
        };
        let no_video = CapabilitySet::V10_7 { flags: CapabilitiesV107Flags::AVC_DISABLED };
        assert_eq!(status(&mut gfx, no_video.clone()), 0);
        assert_eq!(status(&mut gfx, CapabilitySet::V8 { flags: CapabilitiesV8Flags::empty() }), 0);
        assert_eq!(status(&mut gfx, CapabilitySet::V8_1 { flags: CapabilitiesV81Flags::AVC420_ENABLED }), 1);
        link.set_allowed(false);
        assert_eq!(status(&mut gfx, no_video), 2);
    }
}
