//! Remote addition (#11): where the windows of a RemoteApp session are.
//!
//! In a RemoteApp session Windows draws no desktop: only the application's windows are
//! painted, and nothing repaints the place a window has just left. Windows describes every
//! window (position, size, visible parts, shown or hidden) in window orders, sent as
//! alternate secondary drawing orders in Fast-Path "orders" updates (MS-RDPERP 2.2.1.3.1).
//! This tracker reads those orders, and the picture sent to the browser is blanked outside
//! the visible windows, so moved and closed windows leave no trails.
//!
//! It also keeps what the app bar in the browser shows (#50): each window's title, whether it
//! is minimised, its icon, and which window is active (desktop orders, MS-RDPERP 2.2.1.3.3).
//!
//! Only reading: the frames are passed on to the session unchanged.

use std::collections::HashMap;

const ORDERS_UPDATE: u8 = 0x0;
const ALT_SECONDARY: u8 = 0x02;
const ORDER_WINDOW: u8 = 0x0B;

const TYPE_WINDOW: u32 = 0x0100_0000;
const TYPE_DESKTOP: u32 = 0x0400_0000;
const DESKTOP_NONE: u32 = 0x0000_0001;
const DESKTOP_ZORDER: u32 = 0x0000_0010;
const DESKTOP_ACTIVEWND: u32 = 0x0000_0020;
const FIELD_ICON_BIG: u32 = 0x0000_2000;
/// Extended window styles: tool windows have no taskbar button, app windows always have one.
const WS_EX_TOOLWINDOW: u32 = 0x0000_0080;
const WS_EX_APPWINDOW: u32 = 0x0004_0000;
/// Largest icon side that is read (Windows sends 16 or 32 pixels, sometimes 48 or 64).
const MAX_ICON_SIDE: u16 = 256;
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

/// A window icon as RGBA pixels, row by row from the top.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Icon {
    pub width: u16,
    pub height: u16,
    pub rgba: Vec<u8>,
}

/// One entry of the app bar: a window that would have a taskbar button.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct BarWindow {
    pub id: u32,
    pub title: String,
    pub minimized: bool,
}

#[derive(Debug, Clone, Default)]
struct Window {
    show: Option<u8>,
    owner: u32,
    language_bar: bool,
    title: String,
    ex_style: u32,
    icon: Option<Icon>,
    /// The icon came as a big one (kept over small ones).
    icon_big: bool,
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

/// Reads TS_ICON_INFO (MS-RDPERP 2.2.1.2.3) into RGBA pixels, and keeps it in the icon cache
/// when Windows asks for that. Bitmaps are stored bottom row first; the AND mask (1 bit per
/// pixel, set = transparent) is used where the colours carry no transparency of their own.
fn read_icon(r: &mut Reader<'_>, cache: &mut HashMap<(u8, u16), Icon>) -> Option<Icon> {
    let entry = r.u16()?;
    let cache_id = r.u8()?;
    let bpp = r.u8()?;
    let width = r.u16()?;
    let height = r.u16()?;
    let cb_table = if matches!(bpp, 1 | 4 | 8) { r.u16()? as usize } else { 0 };
    let cb_mask = r.u16()? as usize;
    let cb_color = r.u16()? as usize;
    let mask = r.take(cb_mask)?;
    let table = r.take(cb_table)?;
    let color = r.take(cb_color)?;
    if width == 0 || height == 0 || width > MAX_ICON_SIDE || height > MAX_ICON_SIDE {
        return None;
    }
    let icon = icon_pixels(bpp, width, height, mask, table, color)?;
    if cache_id != 0xFF && entry != 0xFFFF {
        cache.insert((cache_id, entry), icon.clone());
    }
    Some(icon)
}

fn icon_pixels(bpp: u8, width: u16, height: u16, mask: &[u8], table: &[u8], color: &[u8]) -> Option<Icon> {
    let (w, h) = (usize::from(width), usize::from(height));
    let stride = color.len() / h;
    if stride * 8 < w * usize::from(bpp) {
        return None;
    }
    let mask_stride = if mask.is_empty() { 0 } else { mask.len() / h };
    let mut rgba = vec![0u8; w * h * 4];
    let mut any_alpha = false;
    for y in 0..h {
        let row = &color[(h - 1 - y) * stride..][..stride];
        for x in 0..w {
            let (b, g, red, a) = match bpp {
                32 => (row[x * 4], row[x * 4 + 1], row[x * 4 + 2], row[x * 4 + 3]),
                24 => (row[x * 3], row[x * 3 + 1], row[x * 3 + 2], 0),
                16 => {
                    // RGB 5-5-5.
                    let v = u16::from_le_bytes([row[x * 2], row[x * 2 + 1]]);
                    let c = |s: u16| (((v >> s) & 0x1F) as u8) << 3;
                    (c(0), c(5), c(10), 0)
                }
                1 | 4 | 8 => {
                    let bits = usize::from(bpp);
                    let byte = row[x * bits / 8];
                    let shift = 8 - bits - (x * bits % 8);
                    let index = usize::from((byte >> shift) & ((1u16 << bits) - 1) as u8);
                    let q = table.get(index * 4..index * 4 + 4)?;
                    (q[0], q[1], q[2], 0)
                }
                _ => return None,
            };
            any_alpha |= a != 0;
            let o = (y * w + x) * 4;
            rgba[o..o + 4].copy_from_slice(&[red, g, b, a]);
        }
    }
    if !any_alpha {
        for y in 0..h {
            for x in 0..w {
                let transparent = mask_stride > 0
                    && mask
                        .get((h - 1 - y) * mask_stride + x / 8)
                        .is_some_and(|m| m & (0x80 >> (x % 8)) != 0);
                rgba[(y * w + x) * 4 + 3] = if transparent { 0 } else { 255 };
            }
        }
    }
    Some(Icon { width, height, rgba })
}

#[derive(Debug, Default)]
pub struct WindowTracker {
    windows: HashMap<u32, Window>,
    /// Per row, the column ranges outside every visible window (to blank), rebuilt after a change.
    gaps: Vec<Vec<(usize, usize)>>,
    mask_size: (u16, u16),
    dirty: bool,
    /// Icons Windows asked to keep, by cache and entry, for later cached-icon orders.
    icon_cache: HashMap<(u8, u16), Icon>,
    /// Windows whose icon changed since `take_icons`.
    new_icons: Vec<u32>,
    /// The active window from desktop orders, or the one Remote last activated.
    active: Option<u32>,
    /// Desktop orders arrived: the active window comes from Windows itself.
    active_from_server: bool,
    /// Windows in the order they appeared (the app bar keeps this order).
    order: Vec<u32>,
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
        let changed = self.dirty || !self.new_icons.is_empty();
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
        if fields & TYPE_DESKTOP != 0 {
            return self.desktop_order(fields, &mut r);
        }
        if fields & TYPE_WINDOW == 0 {
            return None;
        }
        let id = r.u32()?;
        if fields & STATE_DELETED != 0 {
            if self.windows.remove(&id).is_some() {
                self.order.retain(|x| *x != id);
                if self.active == Some(id) {
                    self.active = None;
                }
                self.dirty = true;
            }
            return Some(());
        }
        if fields & FIELD_ICON != 0 {
            let icon = read_icon(&mut r, &mut self.icon_cache);
            self.set_icon(id, icon, fields & FIELD_ICON_BIG != 0);
            return Some(());
        }
        if fields & FIELD_CACHEDICON != 0 {
            let entry = r.u16()?;
            let cache = r.u8()?;
            let icon = self.icon_cache.get(&(cache, entry)).cloned();
            self.set_icon(id, icon, fields & FIELD_ICON_BIG != 0);
            return Some(());
        }
        if fields & STATE_NEW != 0 {
            // Windows may announce a window again without its title: keep what is known.
            let old = self.windows.remove(&id).unwrap_or_default();
            self.windows.insert(
                id,
                Window { language_bar: old.language_bar, title: old.title, icon: old.icon, icon_big: old.icon_big, ..Window::default() },
            );
        }
        if !self.order.contains(&id) {
            self.order.push(id);
        }
        let w = self.windows.entry(id).or_default();
        if fields & FIELD_OWNER != 0 {
            w.owner = r.u32()?;
        }
        if fields & FIELD_STYLE != 0 {
            r.u32()?;
            w.ex_style = r.u32()?;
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
            w.title = title.trim_end_matches('\0').to_string();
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

    fn desktop_order(&mut self, fields: u32, r: &mut Reader<'_>) -> Option<()> {
        if fields & DESKTOP_NONE != 0 {
            return Some(());
        }
        if fields & DESKTOP_ACTIVEWND != 0 {
            let id = r.u32()?;
            self.active_from_server = true;
            // 0 or 0xFFFFFFFF: no window of the session is active (the desktop or nothing).
            let active = (id != 0 && id != u32::MAX).then_some(id);
            if self.active != active {
                self.active = active;
                self.dirty = true;
            }
        }
        if fields & DESKTOP_ZORDER != 0 {
            let n = r.u8()?;
            for _ in 0..n {
                r.u32()?;
            }
        }
        Some(())
    }

    fn set_icon(&mut self, id: u32, icon: Option<Icon>, big: bool) {
        let Some(icon) = icon else { return };
        let w = self.windows.entry(id).or_default();
        // A big icon is kept over a small one (it looks better on a Home tile).
        if w.icon_big && !big && w.icon.is_some() {
            return;
        }
        if w.icon.as_ref() != Some(&icon) {
            w.icon = Some(icon);
            w.icon_big = big;
            if !self.new_icons.contains(&id) {
                self.new_icons.push(id);
            }
        }
    }

    /// The windows the app bar shows, in the order they appeared: like a taskbar, windows
    /// without an owner that are not hidden and not tool windows, or that ask for a button.
    pub fn bar_windows(&self) -> Vec<BarWindow> {
        self.order
            .iter()
            .filter_map(|id| self.windows.get(id).map(|w| (*id, w)))
            .filter(|(_, w)| {
                !w.language_bar
                    && !w.title.is_empty()
                    && w.show != Some(SHOW_HIDDEN)
                    && (w.ex_style & WS_EX_APPWINDOW != 0 || (w.owner == 0 && w.ex_style & WS_EX_TOOLWINDOW == 0))
            })
            .map(|(id, w)| BarWindow { id, title: w.title.clone(), minimized: w.show == Some(SHOW_MINIMIZED) })
            .collect()
    }

    /// The active window, if it is one the app bar shows (or a window owned by one of them).
    pub fn active(&self) -> Option<u32> {
        let mut id = self.active?;
        // A dialog is active: its main window is the one marked in the bar.
        for _ in 0..8 {
            match self.windows.get(&id) {
                Some(w) if w.owner != 0 && self.windows.contains_key(&w.owner) => id = w.owner,
                Some(_) => return Some(id),
                None => return None,
            }
        }
        Some(id)
    }

    /// Remote activated a window (a click, or the app bar). Desktop orders, when Windows
    /// sends them, say the same a moment later.
    pub fn note_activated(&mut self, id: u32) {
        if !self.active_from_server && self.active != Some(id) {
            self.active = Some(id);
            self.dirty = true;
        }
    }

    /// Icons that changed since the last call, with their window.
    pub fn take_icons(&mut self) -> Vec<(u32, Icon)> {
        let ids = std::mem::take(&mut self.new_icons);
        ids.into_iter()
            .filter_map(|id| self.windows.get(&id).and_then(|w| w.icon.clone()).map(|i| (id, i)))
            .collect()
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
        self.update_mask(width, height);
        self.blank_area(buffer, (0, 0, usize::from(width)), height, pointer);
    }

    /// Brings the outline of the windows up to date. Returns the rows whose blanking changed
    /// (first, end), so only those need sending again: a window that moved or closed leaves
    /// old pixels behind that Windows does not repaint.
    pub fn update_mask(&mut self, width: u16, height: u16) -> Option<(usize, usize)> {
        if !self.dirty && self.mask_size == (width, height) {
            return None;
        }
        let resized = self.mask_size != (width, height);
        let old = std::mem::take(&mut self.gaps);
        self.rebuild_mask(width, height);
        if resized {
            return Some((0, usize::from(height)));
        }
        let differs = |y: &usize| old.get(*y) != self.gaps.get(*y);
        let first = (0..self.gaps.len()).find(differs)?;
        let last = (0..self.gaps.len()).rev().find(differs)?;
        Some((first, last + 1))
    }

    /// Blanks what lies outside the windows in one area of the screen: `buffer` holds the
    /// area's pixels, `area` is its left edge, top edge and width. Around the pointer
    /// nothing is blanked, so it stays visible between windows.
    pub fn blank_area(&mut self, buffer: &mut [u32], area: (usize, usize, usize), height: u16, pointer: (u16, u16)) {
        let (ax, ay, aw) = area;
        if aw == 0 || buffer.len() % aw != 0 {
            return;
        }
        let rows = buffer.len() / aw;
        let (w, h) = (usize::from(self.mask_size.0), usize::from(height));
        if ay + rows > h.min(self.gaps.len()) || ax + aw > w {
            return;
        }
        let (px0, py0, px1, py1) = Self::pointer_area(pointer);
        let (px1, py1) = (px1.min(w), py1.min(h));
        for r in 0..rows {
            let y = ay + r;
            let row = &mut buffer[r * aw..(r + 1) * aw];
            let near_pointer = y >= py0 && y < py1 && px0 < px1;
            // Fill [a, b) in screen columns, clipped to the area.
            let mut fill = |a: usize, b: usize| {
                let (a, b) = (a.max(ax), b.min(ax + aw));
                if a < b {
                    row[a - ax..b - ax].fill(0);
                }
            };
            for &(a, b) in &self.gaps[y] {
                if near_pointer {
                    if a < px0 {
                        fill(a, b.min(px0));
                    }
                    if b > px1 {
                        fill(a.max(px1), b);
                    }
                } else {
                    fill(a, b);
                }
            }
        }
    }

    /// The area kept clear around the pointer: left, top, right, bottom (exclusive).
    pub fn pointer_area(pointer: (u16, u16)) -> (usize, usize, usize, usize) {
        let (x, y) = (usize::from(pointer.0), usize::from(pointer.1));
        (x.saturating_sub(32), y.saturating_sub(32), x + 48, y + 48)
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

    #[test]
    fn only_the_rows_whose_blanking_changed_are_reported() {
        let mut t = WindowTracker::new();
        assert!(t.feed(&fastpath(&[window_order(geo_fields(), 7, &geometry(2, 1, 3, 2))])));
        // A new size reports everything, then nothing until a window changes.
        assert_eq!(t.update_mask(10, 8), Some((0, 8)));
        assert_eq!(t.update_mask(10, 8), None);
        // Moved down by three rows: the old rows 1-2 and the new rows 4-5.
        let mut off = 2i32.to_le_bytes().to_vec();
        off.extend_from_slice(&4i32.to_le_bytes());
        assert!(t.feed(&fastpath(&[window_order(TYPE_WINDOW | FIELD_WNDOFFSET, 7, &off)])));
        assert_eq!(t.update_mask(10, 8), Some((1, 6)));
        // Activated (app bar only): the outline is the same.
        t.note_activated(7);
        assert_eq!(t.update_mask(10, 8), None);
    }

    #[test]
    fn blanking_an_area_matches_blanking_the_whole_screen() {
        let mut t = WindowTracker::new();
        assert!(t.feed(&fastpath(&[window_order(geo_fields(), 7, &geometry(2, 1, 3, 2))])));
        let (w, h) = (10usize, 5usize);
        for pointer in [(1000, 1000), (3, 2), (0, 0)] {
            let mut full: Vec<u32> = (1..=(w * h) as u32).collect();
            t.blank_outside(&mut full, w as u16, h as u16, pointer);
            // Area from column 1 to 7, rows 1 to 3.
            let (ax, ay, aw, ah) = (1, 1, 6, 3);
            let mut area: Vec<u32> = (0..ah).flat_map(|r| (0..aw).map(move |c| ((ay + r) * w + ax + c + 1) as u32)).collect();
            t.blank_area(&mut area, (ax, ay, aw), h as u16, pointer);
            let expected: Vec<u32> = (0..ah).flat_map(|r| full[(ay + r) * w + ax..(ay + r) * w + ax + aw].to_vec()).collect();
            assert_eq!(area, expected, "pointer at {pointer:?}");
        }
    }

    fn geo_fields() -> u32 {
        TYPE_WINDOW | STATE_NEW | FIELD_SHOW | FIELD_WNDOFFSET | FIELD_WNDSIZE
    }

    fn titled(title: &str, show: u8, owner: u32, ex_style: u32) -> Vec<u8> {
        // Fields in wire order: owner, style, show, title.
        let mut v = owner.to_le_bytes().to_vec();
        v.extend_from_slice(&0u32.to_le_bytes());
        v.extend_from_slice(&ex_style.to_le_bytes());
        v.push(show);
        let t: Vec<u8> = title.encode_utf16().flat_map(|u| u.to_le_bytes()).collect();
        v.extend_from_slice(&(t.len() as u16).to_le_bytes());
        v.extend_from_slice(&t);
        v
    }

    #[test]
    fn the_app_bar_lists_main_windows_and_the_active_one() {
        let mut t = WindowTracker::new();
        let f = TYPE_WINDOW | STATE_NEW | FIELD_OWNER | FIELD_STYLE | FIELD_SHOW | FIELD_TITLE;
        t.feed(&fastpath(&[
            window_order(f, 1, &titled("Notepad", 5, 0, 0)),
            window_order(f, 2, &titled("Save as", 5, 1, 0)),
            window_order(f, 3, &titled("Palette", 5, 0, WS_EX_TOOLWINDOW)),
            window_order(f, 4, &titled("Hidden", SHOW_HIDDEN, 0, 0)),
            window_order(f, 5, &titled("Calculator", SHOW_MINIMIZED, 0, 0)),
        ]));
        let bar = t.bar_windows();
        assert_eq!(
            bar,
            vec![
                BarWindow { id: 1, title: "Notepad".into(), minimized: false },
                BarWindow { id: 5, title: "Calculator".into(), minimized: true },
            ]
        );
        // Desktop order: the dialog is active, so its main window is marked.
        let mut desk = (TYPE_DESKTOP | DESKTOP_ACTIVEWND).to_le_bytes().to_vec();
        desk.extend_from_slice(&2u32.to_le_bytes());
        let mut order = vec![(ORDER_WINDOW << 2) | ALT_SECONDARY];
        order.extend_from_slice(&((3 + desk.len()) as u16).to_le_bytes());
        order.extend_from_slice(&desk);
        assert!(t.feed(&fastpath(&[order])));
        assert_eq!(t.active(), Some(1));
        // Once Windows reports the active window, Remote's own guess is not used.
        t.note_activated(5);
        assert_eq!(t.active(), Some(1));
        // A closed window leaves the bar and is no longer active.
        t.feed(&fastpath(&[window_order(TYPE_WINDOW | STATE_DELETED, 2, &[]), window_order(TYPE_WINDOW | STATE_DELETED, 1, &[])]));
        assert_eq!(t.active(), None);
        assert_eq!(t.bar_windows().len(), 1);
    }

    #[test]
    fn icons_are_read_and_cached() {
        let mut t = WindowTracker::new();
        // A 2x2 icon, 32 bits with alpha, bottom row first: bottom row blue, top row red.
        let mut info = Vec::new();
        info.extend_from_slice(&3u16.to_le_bytes()); // cache entry
        info.push(1); // cache id
        info.push(32);
        info.extend_from_slice(&2u16.to_le_bytes());
        info.extend_from_slice(&2u16.to_le_bytes());
        info.extend_from_slice(&4u16.to_le_bytes()); // mask: 2 bytes per row
        info.extend_from_slice(&16u16.to_le_bytes());
        info.extend_from_slice(&[0; 4]);
        for px in [[255, 0, 0, 255], [255, 0, 0, 255], [0, 0, 255, 255], [0, 0, 255, 128]] {
            info.extend_from_slice(&px);
        }
        assert!(t.feed(&fastpath(&[window_order(TYPE_WINDOW | FIELD_ICON | FIELD_ICON_BIG, 7, &info)])));
        let icons = t.take_icons();
        assert_eq!(icons.len(), 1);
        let (id, icon) = &icons[0];
        assert_eq!((*id, icon.width, icon.height), (7, 2, 2));
        assert_eq!(&icon.rgba[..4], &[255, 0, 0, 255], "top left is red");
        assert_eq!(&icon.rgba[12..16], &[0, 0, 255, 255], "bottom right is blue");
        assert_eq!(icon.rgba[7], 128);
        assert!(t.take_icons().is_empty());
        // Another window uses the cached icon.
        let mut cached = 3u16.to_le_bytes().to_vec();
        cached.push(1);
        assert!(t.feed(&fastpath(&[window_order(TYPE_WINDOW | FIELD_CACHEDICON, 8, &cached)])));
        assert_eq!(t.take_icons()[0].1, icon.clone());
        // A small icon does not replace the big one.
        let mut small = info.clone();
        small[2] = 0xFF;
        small[13..].fill(0);
        t.feed(&fastpath(&[window_order(TYPE_WINDOW | FIELD_ICON, 7, &small)]));
        assert!(t.take_icons().is_empty());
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
