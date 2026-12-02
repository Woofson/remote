//! Remote addition (#42): bitmap tiles whose stored width is wider than the area they cover.
//!
//! Older servers (Windows XP, Server 2003) round a bitmap's width up to a multiple of four
//! pixels while its destination rectangle keeps the real width. The RDP library unpacks such
//! a tile at the stored width but draws it with the rectangle's width, so every row slides
//! sideways and the picture turns into diagonal stripes. Newer Windows always sends matching
//! widths, which is why it rarely shows.
//!
//! Before a fast-path frame reaches the library, bitmap tiles with a mismatch are unpacked,
//! cropped to their rectangle and handed over uncompressed, one tile per frame. Everything
//! else passes through unchanged, in order. Fragmented bitmap updates are put together first.

use ironrdp_pdu::bitmap::{BitmapData, BitmapUpdateData, Compression};
use ironrdp_pdu::geometry::Rectangle as _;

const UPDATE_BITMAP: u8 = 0x1;
const FRAG_SINGLE: u8 = 0;
const FRAG_LAST: u8 = 1;
const FRAG_FIRST: u8 = 2;

/// Fragments of a bitmap update that spans several frames.
#[derive(Default)]
pub struct BitmapStride {
    pending: Option<Vec<u8>>,
}

/// One update inside a fast-path frame: its header byte(s) and its data.
struct Update<'a> {
    raw: &'a [u8],
    code: u8,
    fragmentation: u8,
    data: &'a [u8],
}

fn parse_updates(frame: &[u8]) -> Option<Vec<Update<'_>>> {
    let (len, mut at) = match *frame.get(1)? {
        b if b & 0x80 != 0 => ((((b & 0x7F) as usize) << 8) | *frame.get(2)? as usize, 3),
        b => (b as usize, 2),
    };
    if len != frame.len() {
        return None;
    }
    let mut out = Vec::new();
    while at < frame.len() {
        let start = at;
        let header = frame[at];
        at += 1;
        if header >> 6 == 0x2 {
            at += 1; // compressionFlags
        }
        let size = u16::from_le_bytes([*frame.get(at)?, *frame.get(at + 1)?]) as usize;
        at += 2;
        let data = frame.get(at..at + size)?;
        at += size;
        out.push(Update { raw: &frame[start..at], code: header & 0x0F, fragmentation: (header >> 4) & 0x3, data });
    }
    Some(out)
}

fn fast_path_frame(updates: &[u8]) -> Vec<u8> {
    let total = 3 + updates.len();
    let mut out = vec![0x00];
    out.extend_from_slice(&(0x8000 | total as u16).to_be_bytes());
    out.extend_from_slice(updates);
    out
}

fn bitmap_update_frame(rect: &BitmapData<'_>) -> Option<Vec<u8>> {
    let data = BitmapUpdateData { rectangles: vec![rect.clone()] };
    let body = ironrdp_core::encode_vec(&data).ok()?;
    let mut update = vec![UPDATE_BITMAP];
    update.extend_from_slice(&u16::try_from(body.len()).ok()?.to_le_bytes());
    update.extend_from_slice(&body);
    Some(fast_path_frame(&update))
}

/// A tile cropped to its rectangle, as uncompressed rows padded to four bytes. `None` when
/// the tile needs no change (or cannot be read, so the library reports it as usual).
fn cropped(rect: &BitmapData<'_>) -> Option<Vec<u8>> {
    let (w, h) = (usize::from(rect.width), usize::from(rect.height));
    let (rw, rh) = (usize::from(rect.rectangle.width()), usize::from(rect.rectangle.height()));
    if (w == rw && h == rh) || rw > w || rh > h || rw == 0 || rh == 0 {
        return None;
    }
    let bpp = usize::from(rect.bits_per_pixel);
    let px = bpp.div_ceil(8);
    let compressed = rect.compression_flags.contains(Compression::BITMAP_COMPRESSION);
    // Rows as stored: bottom-up, `w` pixels each.
    let rows: Vec<u8> = if compressed {
        if bpp == 32 {
            return None; // RDP 6.0 bitmap streams: not sent by these servers
        }
        let mut buf = Vec::new();
        ironrdp_graphics::rle::decompress(rect.bitmap_data, &mut buf, w, h, bpp).ok()?;
        buf
    } else {
        let padded = (w * px + 3) & !3;
        rect.bitmap_data.chunks(padded).flat_map(|r| r[..(w * px).min(r.len())].to_vec()).collect()
    };
    if rows.len() < w * h * px {
        return None;
    }
    // Keep the top `rh` rows (the last ones, bottom-up) and the left `rw` pixels of each.
    let out_row = (rw * px + 3) & !3;
    let mut out = Vec::with_capacity(out_row * rh);
    for y in (h - rh)..h {
        let row = &rows[y * w * px..y * w * px + rw * px];
        out.extend_from_slice(row);
        out.resize(out.len() + (out_row - rw * px), 0);
    }
    Some(out)
}

impl BitmapStride {
    /// Frames to hand to the library instead of `frame`, or `None` to pass it as it is.
    pub fn fix(&mut self, frame: &[u8]) -> Option<Vec<Vec<u8>>> {
        let updates = parse_updates(frame)?;
        if !updates.iter().any(|u| u.code == UPDATE_BITMAP) && self.pending.is_none() {
            return None;
        }
        let mut frames = Vec::new();
        let mut changed = false;
        for u in &updates {
            if u.code != UPDATE_BITMAP {
                frames.push(fast_path_frame(u.raw));
                continue;
            }
            let whole = match u.fragmentation {
                FRAG_SINGLE => u.data.to_vec(),
                FRAG_FIRST => {
                    self.pending = Some(u.data.to_vec());
                    changed = true;
                    continue;
                }
                _ => {
                    let Some(mut buf) = self.pending.take() else { continue };
                    buf.extend_from_slice(u.data);
                    if u.fragmentation != FRAG_LAST {
                        self.pending = Some(buf);
                        changed = true;
                        continue;
                    }
                    changed = true;
                    buf
                }
            };
            let Ok(update) = ironrdp_core::decode::<BitmapUpdateData<'_>>(&whole) else {
                frames.push(fast_path_frame(u.raw));
                continue;
            };
            let mut keep = Vec::new();
            for rect in &update.rectangles {
                match cropped(rect) {
                    Some(data) => {
                        changed = true;
                        let fixed = BitmapData {
                            rectangle: rect.rectangle.clone(),
                            width: rect.rectangle.width(),
                            height: rect.rectangle.height(),
                            bits_per_pixel: rect.bits_per_pixel,
                            compression_flags: Compression::empty(),
                            compressed_data_header: None,
                            bitmap_data: &data,
                        };
                        frames.extend(bitmap_update_frame(&fixed));
                    }
                    None => keep.push(rect.clone()),
                }
            }
            for rect in &keep {
                frames.extend(bitmap_update_frame(rect));
            }
        }
        changed.then_some(frames)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use ironrdp_pdu::geometry::InclusiveRectangle;

    fn rect(left: u16, top: u16, w: u16, h: u16) -> InclusiveRectangle {
        InclusiveRectangle { left, top, right: left + w - 1, bottom: top + h - 1 }
    }

    #[test]
    fn a_padded_uncompressed_tile_is_cropped_to_its_rectangle() {
        // 8 pixels stored, 5 shown, 16 bpp, 2 rows: each pixel's value is its column.
        let mut data = Vec::new();
        for _row in 0..2 {
            for x in 0..8u16 {
                data.extend_from_slice(&x.to_le_bytes());
            }
        }
        let tile = BitmapData {
            rectangle: rect(10, 20, 5, 2),
            width: 8,
            height: 2,
            bits_per_pixel: 16,
            compression_flags: Compression::empty(),
            compressed_data_header: None,
            bitmap_data: &data,
        };
        let out = cropped(&tile).expect("cropped");
        // 5 pixels * 2 bytes = 10, padded to 12 per row.
        assert_eq!(out.len(), 24);
        let first: Vec<u16> = out[..10].chunks(2).map(|c| u16::from_le_bytes([c[0], c[1]])).collect();
        assert_eq!(first, vec![0, 1, 2, 3, 4]);
    }

    #[test]
    fn matching_tiles_and_other_updates_pass_unchanged() {
        let data = vec![0u8; 4 * 2 * 2];
        let tile = BitmapData {
            rectangle: rect(0, 0, 4, 2),
            width: 4,
            height: 2,
            bits_per_pixel: 16,
            compression_flags: Compression::empty(),
            compressed_data_header: None,
            bitmap_data: &data,
        };
        assert!(cropped(&tile).is_none());
        let frame = bitmap_update_frame(&tile).unwrap();
        assert!(BitmapStride::default().fix(&frame).is_none(), "nothing to fix");
        // A pointer update only.
        let pointer = fast_path_frame(&[0x05, 0, 0]);
        assert!(BitmapStride::default().fix(&pointer).is_none());
    }

    #[test]
    fn a_frame_with_a_padded_tile_becomes_frames_the_library_reads() {
        let data = vec![7u8; 8 * 2 * 3];
        let tile = BitmapData {
            rectangle: rect(0, 0, 6, 3),
            width: 8,
            height: 3,
            bits_per_pixel: 16,
            compression_flags: Compression::empty(),
            compressed_data_header: None,
            bitmap_data: &data,
        };
        let frame = bitmap_update_frame(&tile).unwrap();
        let out = BitmapStride::default().fix(&frame).expect("fixed");
        assert_eq!(out.len(), 1);
        let updates = parse_updates(&out[0]).unwrap();
        let back: BitmapUpdateData<'_> = ironrdp_core::decode(updates[0].data).unwrap();
        assert_eq!(back.rectangles[0].width, 6);
        assert_eq!(back.rectangles[0].bitmap_data.len(), 12 * 3);
    }
}
