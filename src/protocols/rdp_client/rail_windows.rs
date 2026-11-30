//! Remote addition (#11): where the windows of a RemoteApp session are.
//!
//! In a RemoteApp session Windows draws no desktop: only the application's windows are
//! painted, and nothing repaints the place a window has just left. Windows describes every
//! window (position, size, visible parts, shown or hidden) in window orders, sent as
//! alternate secondary drawing orders in Fast-Path "orders" updates (MS-RDPERP 2.2.1.3.1).
//! This tracker reads those orders, and the picture sent to the browser is blanked outside
//! the visible windows, so moved and closed windows leave no trails.
//!
//! Only reading: the frames are passed on to the session unchanged.

use std::collections::HashMap;

const ORDERS_UPDATE: u8 = 0x0;
const ALT_SECONDARY: u8 = 0x02;
const ORDER_WINDOW: u8 = 0x0B;

const TYPE_WINDOW: u32 = 0x0100_0000;
const STATE_NEW: u32 = 0x1000_0000;
const STATE_DELETED: u32 = 0x2000_0000;
const FIELD_ICON: u32 = 0x4000_0000;
const FIELD_CACHEDICON: u32 = 0x8000_0000;

const FIELD_OWNER: u32 = 0x0000_0002;
const FIELD_TITLE: u32 = 0x0000_0004;
const FIELD_STYLE: u32 = 0x0000_0008;
const FIELD_SHOW: u32 = 0x0000_0010;
const FIELD_RESIZE_MARGIN_X: u32 = 0x0000_0080;
const FIELD_WNDRECTS: u32 = 0x0000_0100;
const FIELD_VISIBILITY: u32 = 0x0000_0200;
const FIELD_WNDSIZE: u32 = 0x0000_0400;
const FIELD_WNDOFFSET: u32 = 0x0000_0800;
const FIELD_VISOFFSET: u32 = 0x0000_1000;
const FIELD_CLIENTAREAOFFSET: u32 = 0x0000_4000;
const FIELD_WNDCLIENTDELTA: u32 = 0x0000_8000;
const FIELD_CLIENTAREASIZE: u32 = 0x0001_0000;
const FIELD_RPCONTENT: u32 = 0x0002_0000;
const FIELD_ROOTPARENT: u32 = 0x0004_0000;
const FIELD_RESIZE_MARGIN_Y: u32 = 0x0800_0000;

/// SW_HIDE and SW_SHOWMINIMIZED: nothing of the window is on screen.
const SHOW_HIDDEN: u8 = 0;
const SHOW_MINIMIZED: u8 = 2;

/// Title of Windows' floating language bar, which RemoteApp sessions show on their own; it
/// is left out of the picture (the browser handles the keyboard layout).
const LANGUAGE_BAR_TITLE: &str = "TF_FloatingLangBar_WndTitle";

#[derive(Debug, Clone, Default)]
struct Window {
    show: Option<u8>,
    owner: u32,
    language_bar: bool,
    offset: (i32, i32),
    size: (u32, u32),
    vis_offset: (i32, i32),
    /// Visible parts relative to `vis_offset` (left, top, right, bottom; right/bottom exclusive).
    vis_rects: Option<Vec<(i32, i32, i32, i32)>>,
}

impl Window {
    fn on_screen(&self) -> Vec<(i32, i32, i32, i32)> {
        if self.language_bar || matches!(self.show, Some(SHOW_HIDDEN | SHOW_MINIMIZED)) {
            return Vec::new();
        }
        match &self.vis_rects {
            Some(rects) => rects
                .iter()
                .map(|&(l, t, r, b)| (l + self.vis_offset.0, t + self.vis_offset.1, r + self.vis_offset.0, b + self.vis_offset.1))
                .collect(),
            None => vec![(
                self.offset.0,
                self.offset.1,
                self.offset.0 + self.size.0 as i32,
                self.offset.1 + self.size.1 as i32,
            )],
        }
    }
}

struct Reader<'a> {
    data: &'a [u8],
    at: usize,
}

impl<'a> Reader<'a> {
    fn take(&mut self, n: usize) -> Option<&'a [u8]> {
        let s = self.data.get(self.at..self.at + n)?;
        self.at += n;
        Some(s)
    }
    fn u8(&mut self) -> Option<u8> {
        Some(self.take(1)?[0])
    }
    fn u16(&mut self) -> Option<u16> {
        let b = self.take(2)?;
        Some(u16::from_le_bytes([b[0], b[1]]))
    }
    fn u32(&mut self) -> Option<u32> {
        let b = self.take(4)?;
        Some(u32::from_le_bytes([b[0], b[1], b[2], b[3]]))
    }
    fn i32(&mut self) -> Option<i32> {
        Some(self.u32()? as i32)
    }
    fn rects(&mut self) -> Option<Vec<(i32, i32, i32, i32)>> {
        let n = self.u16()? as usize;
        let mut v = Vec::with_capacity(n.min(256));
        for _ in 0..n {
            let (l, t, r, b) = (self.u16()?, self.u16()?, self.u16()?, self.u16()?);
            v.push((i32::from(l as i16), i32::from(t as i16), i32::from(r as i16), i32::from(b as i16)));
        }
        Some(v)
    }
}

#[derive(Debug, Default)]
pub struct WindowTracker {
    windows: HashMap<u32, Window>,
    /// Per row, the column ranges outside every visible window (to blank), rebuilt after a change.
    gaps: Vec<Vec<(usize, usize)>>,
    mask_size: (u16, u16),
    dirty: bool,
}

impl WindowTracker {
    pub fn new() -> Self {
        Self { dirty: true, ..Self::default() }
    }

    /// Reads the window orders in a Fast-Path frame. True when a window changed.
    pub fn feed(&mut self, frame: &[u8]) -> bool {
        let before = self.dirty;
        self.dirty = false;
        let _ = self.feed_frame(frame);
        let changed = self.dirty;
        self.dirty |= before;
        changed
    }

    fn feed_frame(&mut self, frame: &[u8]) -> Option<()> {
        let mut r = Reader { data: frame, at: 0 };
        let header = r.u8()?;
        // Action FastPath (0), not encrypted with standard RDP security.
        if header & 0x03 != 0 || header >> 6 != 0 {
            return None;
        }
        let b = r.u8()?;
        if b & 0x80 != 0 {
            r.u8()?;
        }
        while r.at < frame.len() {
            let update = r.u8()?;
            let (code, fragmentation, compression) = (update & 0x0F, (update >> 4) & 0x03, update >> 6);
            if compression == 0x2 {
                // Compressed data cannot be read here (sessions are opened without compression).
                if r.u8()? & 0x20 != 0 {
                    return None;
                }
            }
            let size = r.u16()? as usize;
            let data = r.take(size)?;
            if code == ORDERS_UPDATE && fragmentation == 0 {
                self.feed_orders(data);
            }
        }
        Some(())
    }

    fn feed_orders(&mut self, data: &[u8]) -> Option<()> {
        let mut r = Reader { data, at: 0 };
        let count = r.u16()?;
        for _ in 0..count {
            let start = r.at;
            let control = r.u8()?;
            // Only alternate secondary orders carry their own size; anything else ends reading.
            if control & 0x03 != ALT_SECONDARY {
                return None;
            }
            let size = r.u16()? as usize;
            if size < 3 {
                return None;
            }
            let order = data.get(start..start + size)?;
            r.at = start + size;
            if control >> 2 == ORDER_WINDOW {
                self.window_order(&order[3..]);
            }
        }
        Some(())
    }

    fn window_order(&mut self, body: &[u8]) -> Option<()> {
        let mut r = Reader { data: body, at: 0 };
        let fields = r.u32()?;
        if fields & TYPE_WINDOW == 0 {
            return None;
        }
        let id = r.u32()?;
        if fields & STATE_DELETED != 0 {
            if self.windows.remove(&id).is_some() {
                self.dirty = true;
            }
            return Some(());
        }
        if fields & (FIELD_ICON | FIELD_CACHEDICON) != 0 {
            return Some(());
        }
        if fields & STATE_NEW != 0 {
            // Windows may announce a window again without its title: remember the language bar.
            let language_bar = self.windows.get(&id).is_some_and(|w| w.language_bar);
            self.windows.insert(id, Window { language_bar, ..Window::default() });
        }
        let w = self.windows.entry(id).or_default();
        if fields & FIELD_OWNER != 0 {
            w.owner = r.u32()?;
        }
        if fields & FIELD_STYLE != 0 {
            r.u32()?;
            r.u32()?;
        }
        if fields & FIELD_SHOW != 0 {
            w.show = Some(r.u8()?);
        }
        if fields & FIELD_TITLE != 0 {
            let n = r.u16()? as usize;
            let raw = r.take(n)?;
            let title: Vec<u16> = raw.chunks_exact(2).map(|c| u16::from_le_bytes([c[0], c[1]])).collect();
            let title = String::from_utf16_lossy(&title);
            tracing::debug!(id, %title, "RemoteApp window");
            w.language_bar = title.contains(LANGUAGE_BAR_TITLE);
        }
        if fields & FIELD_CLIENTAREAOFFSET != 0 {
            r.i32()?;
            r.i32()?;
        }
        if fields & FIELD_CLIENTAREASIZE != 0 {
            r.u32()?;
            r.u32()?;
        }
        if fields & FIELD_RESIZE_MARGIN_X != 0 {
            r.u32()?;
            r.u32()?;
        }
        if fields & FIELD_RESIZE_MARGIN_Y != 0 {
            r.u32()?;
            r.u32()?;
        }
        if fields & FIELD_RPCONTENT != 0 {
            r.u8()?;
        }
        if fields & FIELD_ROOTPARENT != 0 {
            r.u32()?;
        }
        if fields & FIELD_WNDOFFSET != 0 {
            w.offset = (r.i32()?, r.i32()?);
        }
        if fields & FIELD_WNDCLIENTDELTA != 0 {
            r.i32()?;
            r.i32()?;
        }
        if fields & FIELD_WNDSIZE != 0 {
            w.size = (r.u32()?, r.u32()?);
        }
        if fields & FIELD_WNDRECTS != 0 {
            r.rects()?;
        }
        if fields & FIELD_VISOFFSET != 0 {
            w.vis_offset = (r.i32()?, r.i32()?);
        }
        if fields & FIELD_VISIBILITY != 0 {
            w.vis_rects = Some(r.rects()?);
        }
        self.dirty = true;
        Some(())
    }

    /// The window shown at a point: its visible parts (which Windows sends without the parts
    /// other windows cover) contain the point. Used to activate the window that was clicked.
    pub fn window_at(&self, x: i32, y: i32) -> Option<u32> {
        let inside = |w: &Window| w.on_screen().iter().any(|&(l, t, r, b)| x >= l && x < r && y >= t && y < b);
        // Windows with visibility information first: their parts never overlap.
        self.windows
            .iter()
            .filter(|(_, w)| w.vis_rects.is_some() && inside(w))
            .chain(self.windows.iter().filter(|(_, w)| w.vis_rects.is_none() && inside(w)))
            .map(|(id, _)| *id)
            .next()
    }

    /// Minimised main windows (no owner), which have nothing to click to bring them back.
    pub fn minimized(&self) -> Vec<u32> {
        let mut ids: Vec<u32> = self
            .windows
            .iter()
            .filter(|(_, w)| w.owner == 0 && !w.language_bar && w.show == Some(SHOW_MINIMIZED))
            .map(|(id, _)| *id)
            .collect();
        ids.sort_unstable();
        ids
    }

    /// Blanks the pixels outside the visible windows, except around the mouse pointer (which is
    /// drawn into the picture). `buffer` holds one pixel per u32, row by row. Works on whole runs
    /// of pixels, so it stays cheap on large screens.
    pub fn blank_outside(&mut self, buffer: &mut [u32], width: u16, height: u16, pointer: (u16, u16)) {
        if self.dirty || self.mask_size != (width, height) {
            self.rebuild_mask(width, height);
        }
        let (w, h) = (usize::from(width), usize::from(height));
        if buffer.len() != w * h {
            return;
        }
        let (px0, py0) = (usize::from(pointer.0).saturating_sub(32), usize::from(pointer.1).saturating_sub(32));
        let (px1, py1) = ((usize::from(pointer.0) + 48).min(w), (usize::from(pointer.1) + 48).min(h));
        for (y, gaps) in self.gaps.iter().enumerate() {
            let row = &mut buffer[y * w..(y + 1) * w];
            let near_pointer = y >= py0 && y < py1 && px0 < px1;
            for &(a, b) in gaps {
                if near_pointer {
                    if a < px0 {
                        row[a..b.min(px0)].fill(0);
                    }
                    if b > px1 {
                        row[a.max(px1)..b].fill(0);
                    }
                } else {
                    row[a..b].fill(0);
                }
            }
        }
    }

    fn rebuild_mask(&mut self, width: u16, height: u16) {
        let (w, h) = (i32::from(width), i32::from(height));
        let rects: Vec<(i32, i32, i32, i32)> = self
            .windows
            .values()
            .flat_map(|win| win.on_screen())
            .map(|(l, t, r, b)| (l.clamp(0, w), t.clamp(0, h), r.clamp(0, w), b.clamp(0, h)))
            .filter(|&(l, t, r, b)| l < r && t < b)
            .collect();
        self.gaps.clear();
        let mut covered: Vec<(i32, i32)> = Vec::new();
        for y in 0..h {
            covered.clear();
            covered.extend(rects.iter().filter(|r| y >= r.1 && y < r.3).map(|r| (r.0, r.2)));
            covered.sort_unstable();
            let mut gaps = Vec::new();
            let mut x = 0;
            for &(l, r) in &covered {
                if l > x {
                    gaps.push((x as usize, l as usize));
                }
                x = x.max(r);
            }
            if x < w {
                gaps.push((x as usize, w as usize));
            }
            self.gaps.push(gaps);
        }
        self.mask_size = (width, height);
        self.dirty = false;
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn window_order(fields: u32, id: u32, extra: &[u8]) -> Vec<u8> {
        let mut body = fields.to_le_bytes().to_vec();
        body.extend_from_slice(&id.to_le_bytes());
        body.extend_from_slice(extra);
        let mut order = vec![(ORDER_WINDOW << 2) | ALT_SECONDARY];
        order.extend_from_slice(&((3 + body.len()) as u16).to_le_bytes());
        order.extend_from_slice(&body);
        order
    }

    fn fastpath(orders: &[Vec<u8>]) -> Vec<u8> {
        let mut data = (orders.len() as u16).to_le_bytes().to_vec();
        for o in orders {
            data.extend_from_slice(o);
        }
        let mut update = vec![ORDERS_UPDATE];
        update.extend_from_slice(&(data.len() as u16).to_le_bytes());
        update.extend_from_slice(&data);
        let total = 3 + update.len();
        let mut frame = vec![0x00, 0x80 | (total >> 8) as u8, total as u8];
        frame.extend_from_slice(&update);
        frame
    }

    fn geometry(x: i32, y: i32, w: u32, h: u32) -> Vec<u8> {
        let mut v = Vec::new();
        v.push(5); // show
        v.extend_from_slice(&x.to_le_bytes());
        v.extend_from_slice(&y.to_le_bytes());
        v.extend_from_slice(&w.to_le_bytes());
        v.extend_from_slice(&h.to_le_bytes());
        v
    }

    #[test]
    fn windows_are_kept_and_the_rest_is_blanked() {
        let mut t = WindowTracker::new();
        let fields = TYPE_WINDOW | STATE_NEW | FIELD_SHOW | FIELD_WNDOFFSET | FIELD_WNDSIZE;
        assert!(t.feed(&fastpath(&[window_order(fields, 7, &geometry(2, 1, 3, 2))])));
        let mut buf = vec![0xFFFFFFu32; 10 * 5];
        t.blank_outside(&mut buf, 10, 5, (1000, 1000));
        let kept: Vec<usize> = (0..buf.len()).filter(|&i| buf[i] != 0).collect();
        assert_eq!(kept, vec![12, 13, 14, 22, 23, 24]);

        // Moved: the old place is blanked.
        let moved = TYPE_WINDOW | FIELD_WNDOFFSET;
        let mut off = 6i32.to_le_bytes().to_vec();
        off.extend_from_slice(&3i32.to_le_bytes());
        assert!(t.feed(&fastpath(&[window_order(moved, 7, &off)])));
        let mut buf = vec![0xFFFFFFu32; 10 * 5];
        t.blank_outside(&mut buf, 10, 5, (1000, 1000));
        let kept: Vec<usize> = (0..buf.len()).filter(|&i| buf[i] != 0).collect();
        assert_eq!(kept, vec![36, 37, 38, 46, 47, 48]);

        // Deleted: nothing left; frames without window orders change nothing.
        assert!(t.feed(&fastpath(&[window_order(TYPE_WINDOW | STATE_DELETED, 7, &[])])));
        assert!(!t.feed(&[0x00, 0x05, 0x01, 0x00, 0x00]));
        let mut buf = vec![0xFFFFFFu32; 10 * 5];
        t.blank_outside(&mut buf, 10, 5, (1000, 1000));
        assert!(buf.iter().all(|p| *p == 0));
        // The area around the pointer stays (the pointer is drawn into the picture).
        let mut buf = vec![0xFFFFFFu32; 10 * 5];
        t.blank_outside(&mut buf, 10, 5, (0, 0));
        assert!(buf.iter().all(|p| *p != 0));

        // Minimised windows are listed (they have no taskbar button to come back).
        let fields = TYPE_WINDOW | STATE_NEW | FIELD_SHOW | FIELD_WNDOFFSET | FIELD_WNDSIZE;
        let mut min = geometry(0, 0, 4, 4);
        min[0] = SHOW_MINIMIZED;
        assert!(t.feed(&fastpath(&[window_order(fields, 11, &min)])));
        assert_eq!(t.minimized(), vec![11]);
        assert!(t.feed(&fastpath(&[window_order(TYPE_WINDOW | STATE_DELETED, 11, &[])])));
        assert!(t.minimized().is_empty());

        // The floating language bar is left out.
        let title: Vec<u8> = LANGUAGE_BAR_TITLE.encode_utf16().flat_map(|u| u.to_le_bytes()).collect();
        let mut extra = vec![5u8];
        extra.extend_from_slice(&(title.len() as u16).to_le_bytes());
        extra.extend_from_slice(&title);
        extra.extend_from_slice(&geometry(0, 0, 10, 5)[1..]);
        let fields = TYPE_WINDOW | STATE_NEW | FIELD_SHOW | FIELD_TITLE | FIELD_WNDOFFSET | FIELD_WNDSIZE;
        assert!(t.feed(&fastpath(&[window_order(fields, 9, &extra)])));
        let mut buf = vec![0xFFFFFFu32; 10 * 5];
        t.blank_outside(&mut buf, 10, 5, (1000, 1000));
        assert!(buf.iter().all(|p| *p == 0));
        // Announced again without a title: still the language bar.
        assert!(t.feed(&fastpath(&[window_order(geo_fields(), 9, &geometry(0, 0, 10, 5))])));
        let mut buf = vec![0xFFFFFFu32; 10 * 5];
        t.blank_outside(&mut buf, 10, 5, (1000, 1000));
        assert!(buf.iter().all(|p| *p == 0));
    }

    fn geo_fields() -> u32 {
        TYPE_WINDOW | STATE_NEW | FIELD_SHOW | FIELD_WNDOFFSET | FIELD_WNDSIZE
    }

    #[test]
    fn the_window_under_a_click_is_found() {
        let mut t = WindowTracker::new();
        let geo = TYPE_WINDOW | STATE_NEW | FIELD_SHOW | FIELD_WNDOFFSET | FIELD_WNDSIZE;
        // A large window without visibility information, and a small one on top with it.
        t.feed(&fastpath(&[window_order(geo, 1, &geometry(0, 0, 10, 5))]));
        let mut small = geometry(6, 2, 3, 2);
        small.extend_from_slice(&6i32.to_le_bytes());
        small.extend_from_slice(&2i32.to_le_bytes());
        small.extend_from_slice(&1u16.to_le_bytes());
        for v in [0u16, 0, 3, 2] {
            small.extend_from_slice(&v.to_le_bytes());
        }
        t.feed(&fastpath(&[window_order(geo | FIELD_VISOFFSET | FIELD_VISIBILITY, 2, &small)]));
        assert_eq!(t.window_at(7, 3), Some(2));
        assert_eq!(t.window_at(1, 1), Some(1));
        assert_eq!(t.window_at(20, 20), None);
    }
}
