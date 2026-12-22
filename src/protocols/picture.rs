//! Remote desktop pictures over slow links (#40).
//!
//! RDP and VNC hand the hub their screen updates as plain pixels (packets 0x01 tile, 0x02
//! copied area, 0x03 batch of tiles). On a local network those go to the browser as they
//! are. In "internet" mode the hub instead keeps its own copy of the screen ([`Screen`]),
//! notes which parts changed, and sends only the newest state of those parts, compressed
//! as PNG, once the browser has drawn the previous update. Updates that come in while the
//! browser is still busy are merged instead of queued, so the picture never falls behind.
//!
//! Packet to the browser: `[0x05, count: u16, (x: u16, y: u16, w: u16, h: u16, len: u32, png)*count]`.
//! The browser answers each one with `[0x12]` once it is drawn.

use flate2::write::ZlibEncoder;
use flate2::{Compression, Crc};
use std::io::Write;

/// Packet type of a compressed update.
pub const PACKET_PNG: u8 = 0x05;
/// The browser's "drawn" answer.
pub const PACKET_ACK: u8 = 0x12;

/// Side of the squares changes are tracked in.
const TILE: usize = 64;
/// Changed areas are cut into pieces at most this many rows high, so they are packed and
/// unpacked in parallel.
const MAX_PIECE_ROWS: usize = 4 * TILE;
/// Parallel packing threads for one update.
const MAX_THREADS: usize = 4;

/// Packets carrying plain pixels (tile, copied area, batch of tiles).
pub fn is_plain_picture(b: &[u8]) -> bool {
    matches!(b.first(), Some(0x01..=0x03))
}

fn be16(b: &[u8], at: usize) -> usize {
    u16::from_be_bytes([b[at], b[at + 1]]) as usize
}

/// The hub's copy of the screen (RGBA) and which squares changed since the last update.
#[derive(Default)]
pub struct Screen {
    w: usize,
    h: usize,
    px: Vec<u8>,
    tiles_x: usize,
    tiles_y: usize,
    dirty: Vec<bool>,
    any_dirty: bool,
}

/// One changed area, ready to pack: position, size and its pixels as RGB.
pub struct Piece {
    x: u16,
    y: u16,
    w: u16,
    h: u16,
    rgb: Vec<u8>,
}

impl Screen {
    /// New screen size: everything counts as unknown until the session draws it.
    pub fn resize(&mut self, w: u16, h: u16) {
        self.w = w as usize;
        self.h = h as usize;
        // Alpha 0 never matches a real (opaque) pixel, so the first picture marks everything.
        self.px = vec![0; self.w * self.h * 4];
        self.tiles_x = self.w.div_ceil(TILE);
        self.tiles_y = self.h.div_ceil(TILE);
        self.dirty = vec![false; self.tiles_x * self.tiles_y];
        self.any_dirty = false;
    }

    pub fn has_changes(&self) -> bool {
        self.any_dirty
    }

    /// Take in one plain picture packet.
    pub fn apply(&mut self, p: &[u8]) {
        match p.first() {
            Some(0x01) if p.len() >= 9 => {
                let (x, y, w, h) = (be16(p, 1), be16(p, 3), be16(p, 5), be16(p, 7));
                if p.len() >= 9 + w * h * 4 {
                    self.put(x, y, w, h, &p[9..9 + w * h * 4]);
                }
            }
            Some(0x03) if p.len() >= 3 => {
                let count = be16(p, 1);
                let mut at = 3;
                for _ in 0..count {
                    if at + 8 > p.len() {
                        break;
                    }
                    let (x, y, w, h) = (be16(p, at), be16(p, at + 2), be16(p, at + 4), be16(p, at + 6));
                    at += 8;
                    let n = w * h * 4;
                    if at + n > p.len() {
                        break;
                    }
                    self.put(x, y, w, h, &p[at..at + n]);
                    at += n;
                }
            }
            Some(0x02) if p.len() >= 13 => {
                let (x, y, w, h) = (be16(p, 1), be16(p, 3), be16(p, 5), be16(p, 7));
                let (sx, sy) = (be16(p, 9), be16(p, 11));
                self.copy(sx, sy, x, y, w, h);
            }
            _ => {}
        }
    }

    /// Write pixels, marking only the squares whose pixels really changed.
    fn put(&mut self, x: usize, y: usize, w: usize, h: usize, data: &[u8]) {
        if x >= self.w || y >= self.h {
            return;
        }
        let cw = w.min(self.w - x);
        let ch = h.min(self.h - y);
        for row in 0..ch {
            let src = &data[row * w * 4..row * w * 4 + cw * 4];
            let start = ((y + row) * self.w + x) * 4;
            let dst = &mut self.px[start..start + cw * 4];
            if dst == src {
                continue;
            }
            let ty = (y + row) / TILE;
            // Compare square by square along the row, so unchanged squares stay unmarked.
            let mut col = 0;
            while col < cw {
                let tx = (x + col) / TILE;
                let seg_end = ((tx + 1) * TILE - x).min(cw);
                let (a, b) = (col * 4, seg_end * 4);
                if dst[a..b] != src[a..b] {
                    dst[a..b].copy_from_slice(&src[a..b]);
                    self.dirty[ty * self.tiles_x + tx] = true;
                    self.any_dirty = true;
                }
                col = seg_end;
            }
        }
    }

    /// Copy an area of the screen to another place (VNC "copy rectangle").
    fn copy(&mut self, sx: usize, sy: usize, x: usize, y: usize, w: usize, h: usize) {
        if sx >= self.w || sy >= self.h || x >= self.w || y >= self.h {
            return;
        }
        let cw = w.min(self.w - sx).min(self.w - x);
        let ch = h.min(self.h - sy).min(self.h - y);
        let mut area = Vec::with_capacity(cw * ch * 4);
        for row in 0..ch {
            let start = ((sy + row) * self.w + sx) * 4;
            area.extend_from_slice(&self.px[start..start + cw * 4]);
        }
        self.put(x, y, cw, ch, &area);
    }

    /// The changed areas since the last call, as rectangles of whole squares.
    pub fn take_changes(&mut self) -> Vec<Piece> {
        let mut pieces = Vec::new();
        if !self.any_dirty {
            return pieces;
        }
        // Runs of changed squares per row of squares; a run with the same start and end as
        // one in the row above grows that one downwards (up to MAX_PIECE_ROWS).
        let mut open: Vec<(usize, usize, usize, usize)> = Vec::new(); // (tx0, tx1, ty0, rows)
        let mut rects: Vec<(usize, usize, usize, usize)> = Vec::new();
        for ty in 0..self.tiles_y {
            let mut runs = Vec::new();
            let mut tx = 0;
            while tx < self.tiles_x {
                if self.dirty[ty * self.tiles_x + tx] {
                    let start = tx;
                    while tx < self.tiles_x && self.dirty[ty * self.tiles_x + tx] {
                        tx += 1;
                    }
                    runs.push((start, tx));
                } else {
                    tx += 1;
                }
            }
            let mut next_open = Vec::new();
            for (a, b) in runs {
                if let Some(i) = open.iter().position(|o| o.0 == a && o.1 == b && o.3 * TILE < MAX_PIECE_ROWS) {
                    let mut o = open.swap_remove(i);
                    o.3 += 1;
                    next_open.push(o);
                } else {
                    next_open.push((a, b, ty, 1));
                }
            }
            rects.append(&mut open);
            open = next_open;
        }
        rects.append(&mut open);

        for (tx0, tx1, ty0, rows) in rects {
            let x = tx0 * TILE;
            let y = ty0 * TILE;
            let w = (tx1 * TILE).min(self.w) - x;
            let h = ((ty0 + rows) * TILE).min(self.h) - y;
            let mut rgb = Vec::with_capacity(w * h * 3);
            for row in 0..h {
                let start = ((y + row) * self.w + x) * 4;
                for px in self.px[start..start + w * 4].chunks_exact(4) {
                    rgb.extend_from_slice(&px[..3]);
                }
            }
            pieces.push(Piece { x: x as u16, y: y as u16, w: w as u16, h: h as u16, rgb });
        }
        self.dirty.iter_mut().for_each(|d| *d = false);
        self.any_dirty = false;
        pieces
    }
}

/// Pack changed areas into one update packet (PNG per area, several areas in parallel).
pub fn encode_update(pieces: Vec<Piece>) -> Vec<u8> {
    let threads = std::thread::available_parallelism().map(|n| n.get()).unwrap_or(1).clamp(1, MAX_THREADS);
    let mut pngs: Vec<Vec<u8>> = vec![Vec::new(); pieces.len()];
    if threads == 1 || pieces.len() == 1 && pieces[0].h as usize <= TILE {
        for (out, p) in pngs.iter_mut().zip(&pieces) {
            *out = encode_png(p.w as usize, p.h as usize, &p.rgb);
        }
    } else {
        // Hand out pieces one by one to a few threads.
        let next = std::sync::atomic::AtomicUsize::new(0);
        let results = parking_lot::Mutex::new(&mut pngs);
        std::thread::scope(|s| {
            for _ in 0..threads.min(pieces.len()) {
                s.spawn(|| loop {
                    let i = next.fetch_add(1, std::sync::atomic::Ordering::Relaxed);
                    let Some(p) = pieces.get(i) else { break };
                    let png = encode_png(p.w as usize, p.h as usize, &p.rgb);
                    results.lock()[i] = png;
                });
            }
        });
    }

    let total: usize = pngs.iter().map(|p| p.len() + 12).sum();
    let mut pkt = Vec::with_capacity(3 + total);
    pkt.push(PACKET_PNG);
    pkt.extend_from_slice(&(pieces.len() as u16).to_be_bytes());
    for (p, png) in pieces.iter().zip(&pngs) {
        pkt.extend_from_slice(&p.x.to_be_bytes());
        pkt.extend_from_slice(&p.y.to_be_bytes());
        pkt.extend_from_slice(&p.w.to_be_bytes());
        pkt.extend_from_slice(&p.h.to_be_bytes());
        pkt.extend_from_slice(&(png.len() as u32).to_be_bytes());
        pkt.extend_from_slice(png);
    }
    pkt
}

/// A minimal PNG (8-bit RGB, no interlace). Each row uses whichever of the None, Sub and
/// Up filters leaves the smallest numbers, which suits screen content well.
pub(crate) fn encode_png(w: usize, h: usize, rgb: &[u8]) -> Vec<u8> {
    let stride = w * 3;
    let mut filtered = Vec::with_capacity((stride + 1) * h);
    let mut sub = vec![0u8; stride];
    let mut up = vec![0u8; stride];
    let cost = |row: &[u8]| row.iter().map(|&b| (b as i8).unsigned_abs() as u32).sum::<u32>();
    for y in 0..h {
        let row = &rgb[y * stride..(y + 1) * stride];
        for i in 0..stride {
            sub[i] = row[i].wrapping_sub(if i >= 3 { row[i - 3] } else { 0 });
        }
        let (c_none, c_sub) = (cost(row), cost(&sub));
        let mut best: (u8, &[u8], u32) = if c_sub < c_none { (1, &sub, c_sub) } else { (0, row, c_none) };
        if y > 0 {
            let prev = &rgb[(y - 1) * stride..y * stride];
            for i in 0..stride {
                up[i] = row[i].wrapping_sub(prev[i]);
            }
            let c_up = cost(&up);
            if c_up < best.2 {
                best = (2, &up, c_up);
            }
        }
        filtered.push(best.0);
        filtered.extend_from_slice(best.1);
    }

    let mut z = ZlibEncoder::new(Vec::with_capacity(filtered.len() / 8), Compression::fast());
    let _ = z.write_all(&filtered);
    let idat = z.finish().unwrap_or_default();

    let mut out = Vec::with_capacity(idat.len() + 64);
    out.extend_from_slice(&[0x89, b'P', b'N', b'G', 0x0D, 0x0A, 0x1A, 0x0A]);
    let mut ihdr = Vec::with_capacity(13);
    ihdr.extend_from_slice(&(w as u32).to_be_bytes());
    ihdr.extend_from_slice(&(h as u32).to_be_bytes());
    ihdr.extend_from_slice(&[8, 2, 0, 0, 0]); // 8-bit, RGB, deflate, adaptive filters, no interlace
    chunk(&mut out, b"IHDR", &ihdr);
    chunk(&mut out, b"IDAT", &idat);
    chunk(&mut out, b"IEND", &[]);
    out
}

fn chunk(out: &mut Vec<u8>, kind: &[u8; 4], data: &[u8]) {
    out.extend_from_slice(&(data.len() as u32).to_be_bytes());
    out.extend_from_slice(kind);
    out.extend_from_slice(data);
    let mut crc = Crc::new();
    crc.update(kind);
    crc.update(data);
    out.extend_from_slice(&crc.sum().to_be_bytes());
}

#[cfg(test)]
mod tests {
    use super::*;

    fn tile(x: u16, y: u16, w: u16, h: u16, v: u8) -> Vec<u8> {
        let mut p = vec![0x01];
        for n in [x, y, w, h] {
            p.extend_from_slice(&n.to_be_bytes());
        }
        for _ in 0..(w as usize * h as usize) {
            p.extend_from_slice(&[v, v, v, 255]);
        }
        p
    }

    /// Undo the PNG: inflate and reverse the filters, back to RGB.
    fn decode(png: &[u8]) -> (usize, usize, Vec<u8>) {
        use std::io::Read;
        assert_eq!(&png[..8], &[0x89, b'P', b'N', b'G', 0x0D, 0x0A, 0x1A, 0x0A]);
        let w = u32::from_be_bytes(png[16..20].try_into().unwrap()) as usize;
        let h = u32::from_be_bytes(png[20..24].try_into().unwrap()) as usize;
        let idat_len = u32::from_be_bytes(png[33..37].try_into().unwrap()) as usize;
        assert_eq!(&png[37..41], b"IDAT");
        let mut raw = Vec::new();
        flate2::read::ZlibDecoder::new(&png[41..41 + idat_len]).read_to_end(&mut raw).unwrap();
        let stride = w * 3;
        let mut out = vec![0u8; stride * h];
        for y in 0..h {
            let f = raw[y * (stride + 1)];
            for i in 0..stride {
                let v = raw[y * (stride + 1) + 1 + i];
                let left = if i >= 3 { out[y * stride + i - 3] } else { 0 };
                let above = if y > 0 { out[(y - 1) * stride + i] } else { 0 };
                out[y * stride + i] = match f {
                    0 => v,
                    1 => v.wrapping_add(left),
                    2 => v.wrapping_add(above),
                    _ => panic!("unexpected filter"),
                };
            }
        }
        (w, h, out)
    }

    #[test]
    fn png_round_trip() {
        let (w, h) = (37, 21);
        let rgb: Vec<u8> = (0..w * h * 3).map(|i| ((i * 7) % 251) as u8).collect();
        let png = encode_png(w, h, &rgb);
        assert_eq!(decode(&png), (w, h, rgb));
    }

    #[test]
    fn only_changed_squares_are_sent() {
        let mut s = Screen::default();
        s.resize(200, 130);
        s.apply(&tile(0, 0, 200, 130, 10));
        let first = s.take_changes();
        let area: usize = first.iter().map(|p| p.w as usize * p.h as usize).sum();
        assert_eq!(area, 200 * 130, "first picture covers the whole screen");
        assert!(!s.has_changes());

        // Same pixels again: nothing to send.
        s.apply(&tile(0, 0, 200, 130, 10));
        assert!(!s.has_changes());

        // A small change inside one square sends just that square.
        s.apply(&tile(70, 70, 5, 5, 99));
        let pieces = s.take_changes();
        assert_eq!(pieces.len(), 1);
        assert_eq!((pieces[0].x, pieces[0].y, pieces[0].w, pieces[0].h), (64, 64, 64, 64));
        assert_eq!(&pieces[0].rgb[(6 * 64 + 6) * 3..(6 * 64 + 6) * 3 + 3], &[99, 99, 99]);
    }

    #[test]
    fn several_changes_merge_into_the_newest_picture() {
        let mut s = Screen::default();
        s.resize(64, 64);
        s.apply(&tile(0, 0, 64, 64, 1));
        s.take_changes();
        s.apply(&tile(0, 0, 10, 10, 2));
        s.apply(&tile(0, 0, 10, 10, 3));
        let pieces = s.take_changes();
        assert_eq!(pieces.len(), 1);
        assert_eq!(&pieces[0].rgb[..3], &[3, 3, 3]);
    }

    #[test]
    fn update_packet_layout() {
        let mut s = Screen::default();
        s.resize(300, 300);
        s.apply(&tile(0, 0, 300, 300, 50));
        let pkt = encode_update(s.take_changes());
        assert_eq!(pkt[0], PACKET_PNG);
        let count = be16(&pkt, 1);
        let mut at = 3;
        let mut covered = 0;
        for _ in 0..count {
            let (w, h) = (be16(&pkt, at + 4), be16(&pkt, at + 6));
            let len = u32::from_be_bytes(pkt[at + 8..at + 12].try_into().unwrap()) as usize;
            let (dw, dh, rgb) = decode(&pkt[at + 12..at + 12 + len]);
            assert_eq!((dw, dh), (w, h));
            assert!(rgb.iter().all(|&b| b == 50));
            covered += w * h;
            at += 12 + len;
        }
        assert_eq!(at, pkt.len());
        assert_eq!(covered, 300 * 300);
    }
}
