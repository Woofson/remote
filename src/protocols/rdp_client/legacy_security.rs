//! Remote addition (#42): Legacy RDP, the old "Standard RDP Security" of Windows XP and
//! Server 2003 (RC4 encryption, keys exchanged with the server's RSA key, MS-RDPBCGR 5.3).
//!
//! The RDP library only speaks TLS and NLA and refuses the old security on purpose. This
//! stream sits between the TCP socket and the library and makes the old security look like
//! a plain TLS-less session to it:
//!
//! - Negotiation: the request asks for the old security; the server's answer is shown to the
//!   library as "TLS selected", and the TLS step is skipped by the caller.
//! - Basic settings: the client offers the RC4 key sizes, and the server's random and
//!   certificate are read from its reply and hidden from the library (method "none").
//! - Security commencement: before the Client Info PDU the Security Exchange PDU (the client
//!   random, encrypted with the server's RSA key) is sent, and the session keys are made.
//! - From then on every slow-path PDU gets a security header with an 8-byte signature and is
//!   RC4-encrypted (and decrypted and stripped on the way in); fast-path PDUs likewise. The
//!   keys are renewed every 4096 packets in each direction.
//!
//! RC4 is weak: only for trusted networks. The browser side stays protected by Remote's https.

use core::pin::Pin;
use core::task::{Context, Poll};

use md5::{Digest as _, Md5};
use num_bigint::BigUint;
use sha1::Sha1;
use tokio::io::{AsyncRead, AsyncWrite, ReadBuf};

const SEC_EXCHANGE_PKT: u16 = 0x0001;
const SEC_ENCRYPT: u16 = 0x0008;
const SEC_INFO_PKT: u16 = 0x0040;
const SEC_LICENSE_PKT: u16 = 0x0080;

const ENC_40: u32 = 0x01;
const ENC_128: u32 = 0x02;
const ENC_56: u32 = 0x08;

/// Packets per key before it is renewed (MS-RDPBCGR 5.3.7).
const KEY_UPDATE_AFTER: u32 = 4096;
/// Largest frame accepted from either side (TPKT and fast-path lengths stop at 0x7FFF anyway).
const MAX_FRAME: usize = 0x1_0000;

const PAD1: [u8; 40] = [0x36; 40];
const PAD2: [u8; 48] = [0x5C; 48];

// ── RC4 ──────────────────────────────────────────────────────────────────────

#[derive(Clone)]
struct Rc4 {
    s: [u8; 256],
    i: u8,
    j: u8,
}

impl Rc4 {
    fn new(key: &[u8]) -> Self {
        let mut s = [0u8; 256];
        for (i, v) in s.iter_mut().enumerate() {
            *v = i as u8;
        }
        let mut j: u8 = 0;
        for i in 0..256 {
            j = j.wrapping_add(s[i]).wrapping_add(key[i % key.len()]);
            s.swap(i, j as usize);
        }
        Self { s, i: 0, j: 0 }
    }

    fn apply(&mut self, data: &mut [u8]) {
        for b in data.iter_mut() {
            self.i = self.i.wrapping_add(1);
            self.j = self.j.wrapping_add(self.s[self.i as usize]);
            self.s.swap(self.i as usize, self.j as usize);
            let k = self.s[(self.s[self.i as usize].wrapping_add(self.s[self.j as usize])) as usize];
            *b ^= k;
        }
    }
}

// ── Keys (MS-RDPBCGR 5.3.5) ──────────────────────────────────────────────────

fn md5(parts: &[&[u8]]) -> [u8; 16] {
    let mut h = Md5::new();
    for p in parts {
        h.update(p);
    }
    h.finalize().into()
}

fn sha1(parts: &[&[u8]]) -> [u8; 20] {
    use sha1::Digest as _;
    let mut h = Sha1::new();
    for p in parts {
        h.update(p);
    }
    h.finalize().into()
}

fn salted_hash(s: &[u8], i: &[u8], client_random: &[u8; 32], server_random: &[u8; 32]) -> [u8; 16] {
    let inner = sha1(&[i, s, client_random, server_random]);
    md5(&[s, &inner])
}

/// 40- and 56-bit keys are 64-bit keys with their first bytes replaced by fixed values.
fn salt(key: &mut [u8], method: u32) {
    match method {
        ENC_40 => key[..3].copy_from_slice(&[0xD1, 0x26, 0x9E]),
        ENC_56 => key[0] = 0xD1,
        _ => {}
    }
}

fn key_len(method: u32) -> usize {
    if method == ENC_128 { 16 } else { 8 }
}

#[derive(Clone)]
struct SessionKeys {
    method: u32,
    mac_key: Vec<u8>,
    /// Client to server.
    encrypt_key: Vec<u8>,
    /// Server to client.
    decrypt_key: Vec<u8>,
}

impl SessionKeys {
    fn derive(client_random: &[u8; 32], server_random: &[u8; 32], method: u32) -> Self {
        let mut pre_master = [0u8; 48];
        pre_master[..24].copy_from_slice(&client_random[..24]);
        pre_master[24..].copy_from_slice(&server_random[..24]);
        let pmh = |i: &[u8]| salted_hash(&pre_master, i, client_random, server_random);
        let master: Vec<u8> = [pmh(b"A"), pmh(b"BB"), pmh(b"CCC")].concat();
        let mh = |i: &[u8]| salted_hash(&master, i, client_random, server_random);
        let blob: Vec<u8> = [mh(b"X"), mh(b"YY"), mh(b"ZZZ")].concat();
        let n = key_len(method);
        let mut mac_key = blob[..16].to_vec();
        let mut decrypt_key = md5(&[&blob[16..32], client_random, server_random]).to_vec();
        let mut encrypt_key = md5(&[&blob[32..48], client_random, server_random]).to_vec();
        for k in [&mut mac_key, &mut decrypt_key, &mut encrypt_key] {
            k.truncate(n);
            salt(k, method);
        }
        Self { method, mac_key, encrypt_key, decrypt_key }
    }
}

/// MAC signature of unencrypted data (MS-RDPBCGR 5.3.6.1, not salted).
fn mac_signature(mac_key: &[u8], data: &[u8]) -> [u8; 8] {
    let len = (data.len() as u32).to_le_bytes();
    let inner = sha1(&[mac_key, &PAD1, &len, data]);
    let outer = md5(&[mac_key, &PAD2, &inner]);
    outer[..8].try_into().expect("8 bytes")
}

/// The next key after 4096 packets (MS-RDPBCGR 5.3.7).
fn update_key(initial: &[u8], current: &[u8], method: u32) -> Vec<u8> {
    let inner = sha1(&[initial, &PAD1, current]);
    let temp = md5(&[initial, &PAD2, &inner]);
    let mut key = temp[..key_len(method)].to_vec();
    Rc4::new(&key.clone()).apply(&mut key);
    salt(&mut key, method);
    key
}

/// One direction of an RC4 session: the cipher plus the counter for key renewal.
struct Direction {
    method: u32,
    initial: Vec<u8>,
    current: Vec<u8>,
    rc4: Rc4,
    used: u32,
}

impl Direction {
    fn new(key: &[u8], method: u32) -> Self {
        Self { method, initial: key.to_vec(), current: key.to_vec(), rc4: Rc4::new(key), used: 0 }
    }

    fn apply(&mut self, data: &mut [u8]) {
        if self.used == KEY_UPDATE_AFTER {
            self.current = update_key(&self.initial, &self.current, self.method);
            self.rc4 = Rc4::new(&self.current);
            self.used = 0;
            tracing::debug!("Legacy RDP: key renewed");
        }
        self.rc4.apply(data);
        self.used += 1;
    }
}

// ── The server's public key ──────────────────────────────────────────────────

struct ServerKey {
    /// Modulus, little-endian, without padding.
    modulus_le: Vec<u8>,
    exponent: u32,
}

impl ServerKey {
    /// From the server certificate: the proprietary form (XP, 2003) or an X.509 chain.
    fn from_certificate(cert: &[u8]) -> Result<Self, String> {
        let u32_at = |b: &[u8], at: usize| b.get(at..at + 4).map(|s| u32::from_le_bytes(s.try_into().unwrap()));
        let version = u32_at(cert, 0).ok_or("server certificate too short")? & 0x7FFF_FFFF;
        match version {
            1 => {
                // dwSigAlgId, dwKeyAlgId, wPublicKeyBlobType, wPublicKeyBlobLen, then RSA1 blob.
                let blob = cert.get(16..).ok_or("server certificate too short")?;
                if u32_at(blob, 0) != Some(0x3141_5352) {
                    return Err("server key is not an RSA key".into());
                }
                let key_len = u32_at(blob, 4).ok_or("bad server key")? as usize;
                let bit_len = u32_at(blob, 8).ok_or("bad server key")? as usize;
                let exponent = u32_at(blob, 16).ok_or("bad server key")?;
                let modulus = blob.get(20..20 + key_len).ok_or("bad server key")?;
                let n = (bit_len / 8).min(modulus.len());
                Ok(Self { modulus_le: modulus[..n].to_vec(), exponent })
            }
            2 => {
                let count = u32_at(cert, 4).ok_or("server certificate too short")? as usize;
                let mut at = 8;
                let mut last: Option<&[u8]> = None;
                for _ in 0..count.min(16) {
                    let len = u32_at(cert, at).ok_or("bad certificate chain")? as usize;
                    last = Some(cert.get(at + 4..at + 4 + len).ok_or("bad certificate chain")?);
                    at += 4 + len;
                }
                let (n_be, e) = rsa_key_from_x509(last.ok_or("empty certificate chain")?).ok_or("no RSA key in the server certificate")?;
                let exponent = e.iter().fold(0u32, |acc, b| (acc << 8) | *b as u32);
                let n_be: Vec<u8> = n_be.iter().copied().skip_while(|b| *b == 0).collect();
                Ok(Self { modulus_le: n_be.into_iter().rev().collect(), exponent })
            }
            v => Err(format!("unknown server certificate version {v}")),
        }
    }

    /// The client random encrypted for the Security Exchange PDU: raw RSA on little-endian
    /// numbers, followed by 8 bytes of zero padding.
    fn encrypt_client_random(&self, client_random: &[u8; 32]) -> Vec<u8> {
        let n = BigUint::from_bytes_le(&self.modulus_le);
        let c = BigUint::from_bytes_le(client_random).modpow(&BigUint::from(self.exponent), &n);
        let mut out = c.to_bytes_le();
        out.resize(self.modulus_le.len() + 8, 0);
        out
    }
}

/// Reads one DER element at `at`: (tag, content start, content end).
fn der_at(b: &[u8], at: usize) -> Option<(u8, usize, usize)> {
    let tag = *b.get(at)?;
    let first = *b.get(at + 1)? as usize;
    let (len, start) = if first < 0x80 {
        (first, at + 2)
    } else {
        let n = first & 0x7F;
        if n == 0 || n > 3 {
            return None;
        }
        let mut len = 0usize;
        for i in 0..n {
            len = (len << 8) | *b.get(at + 2 + i)? as usize;
        }
        (len, at + 2 + n)
    };
    (start + len <= b.len()).then_some((tag, start, start + len))
}

/// The RSA modulus and exponent (big-endian) from an X.509 certificate.
fn rsa_key_from_x509(der: &[u8]) -> Option<(Vec<u8>, Vec<u8>)> {
    const RSA_OID: [u8; 11] = [0x06, 0x09, 0x2A, 0x86, 0x48, 0x86, 0xF7, 0x0D, 0x01, 0x01, 0x01];
    let pos = der.windows(RSA_OID.len()).position(|w| w == RSA_OID)?;
    // AlgorithmIdentifier ends after the OID (and an optional NULL); the BIT STRING follows.
    let mut at = pos + RSA_OID.len();
    if der.get(at..at + 2) == Some(&[0x05, 0x00]) {
        at += 2;
    }
    let (tag, start, _) = der_at(der, at)?;
    if tag != 0x03 {
        return None;
    }
    let (tag, seq, _) = der_at(der, start + 1)?; // skip the unused-bits byte
    if tag != 0x30 {
        return None;
    }
    let (t1, n_start, n_end) = der_at(der, seq)?;
    let (t2, e_start, e_end) = der_at(der, n_end)?;
    (t1 == 0x02 && t2 == 0x02).then(|| (der[n_start..n_end].to_vec(), der[e_start..e_end].to_vec()))
}

// ── Frames ───────────────────────────────────────────────────────────────────

/// Length of the first complete frame in `buf` (TPKT or fast-path), if it is all there.
fn frame_len(buf: &[u8]) -> Option<usize> {
    let first = *buf.first()?;
    let len = if first == 0x03 {
        u16::from_be_bytes([*buf.get(2)?, *buf.get(3)?]) as usize
    } else {
        let b1 = *buf.get(1)? as usize;
        if b1 & 0x80 != 0 { ((b1 & 0x7F) << 8) | *buf.get(2)? as usize } else { b1 }
    };
    (len >= 2 && buf.len() >= len).then_some(len)
}

/// An MCS Send Data Request (25) or Indication (26) inside TPKT + X.224 data.
struct SendData<'a> {
    kind: u8,
    initiator: u16,
    channel: u16,
    priority: u8,
    user_data: &'a [u8],
}

fn parse_send_data(frame: &[u8]) -> Option<SendData<'_>> {
    if frame.len() < 12 || frame[0] != 3 || frame[4] != 2 || frame[5] != 0xF0 || frame[6] != 0x80 {
        return None;
    }
    let kind = frame[7] >> 2;
    if kind != 25 && kind != 26 {
        return None;
    }
    let initiator = u16::from_be_bytes([frame[8], frame[9]]);
    let channel = u16::from_be_bytes([frame[10], frame[11]]);
    let priority = *frame.get(12)?;
    let (len, data) = if *frame.get(13)? & 0x80 != 0 {
        ((((frame[13] & 0x7F) as usize) << 8) | *frame.get(14)? as usize, 15)
    } else {
        (frame[13] as usize, 14)
    };
    (data + len == frame.len()).then(|| SendData { kind, initiator, channel, priority, user_data: &frame[data..] })
}

fn build_send_data(kind: u8, initiator: u16, channel: u16, priority: u8, user_data: &[u8]) -> Vec<u8> {
    let mut mcs = vec![kind << 2];
    mcs.extend_from_slice(&initiator.to_be_bytes());
    mcs.extend_from_slice(&channel.to_be_bytes());
    mcs.push(priority);
    if user_data.len() < 0x80 {
        mcs.push(user_data.len() as u8);
    } else {
        mcs.extend_from_slice(&(0x8000 | user_data.len() as u16).to_be_bytes());
    }
    mcs.extend_from_slice(user_data);
    let total = 4 + 3 + mcs.len();
    let mut out = vec![3, 0];
    out.extend_from_slice(&(total as u16).to_be_bytes());
    out.extend_from_slice(&[2, 0xF0, 0x80]);
    out.extend_from_slice(&mcs);
    out
}

/// A fast-path frame: header byte, then the data after the length (and signature).
fn build_fast_path(header: u8, body: &[u8]) -> Vec<u8> {
    let short = 2 + body.len();
    let mut out = vec![header];
    if short < 0x80 {
        out.push(short as u8);
    } else {
        out.extend_from_slice(&(0x8000 | (3 + body.len()) as u16).to_be_bytes());
    }
    out.extend_from_slice(body);
    out
}

fn fast_path_body(frame: &[u8]) -> &[u8] {
    if frame[1] & 0x80 != 0 { &frame[3..] } else { &frame[2..] }
}

/// The GCC user data blocks of a Connect Initial or Connect Response: the offset of the
/// first block, found by walking block lengths exactly to the end of the frame.
fn gcc_blocks_at(frame: &[u8], first_type: u16) -> Option<usize> {
    let marker = first_type.to_le_bytes();
    (0..frame.len().saturating_sub(4)).find(|&i| {
        if frame[i..i + 2] != marker {
            return false;
        }
        let mut j = i;
        while j + 4 <= frame.len() {
            let len = u16::from_le_bytes([frame[j + 2], frame[j + 3]]) as usize;
            if len < 4 {
                return false;
            }
            j += len;
        }
        j == frame.len()
    })
}

fn gcc_block(frame: &[u8], start: usize, ty: u16) -> Option<(usize, usize)> {
    let mut j = start;
    while j + 4 <= frame.len() {
        let t = u16::from_le_bytes([frame[j], frame[j + 1]]);
        let len = u16::from_le_bytes([frame[j + 2], frame[j + 3]]) as usize;
        if t == ty {
            return Some((j, len));
        }
        j += len;
    }
    None
}

/// XP and Server 2003 leave the 64-byte IME file name of their Input capability set
/// (MS-RDPBCGR 2.2.7.1.6) filled with leftover memory. The library reads it as UTF-16 and
/// refuses the whole Demand Active when those bytes are not valid text, so the connection
/// fails now and then. The name means nothing from a server: blank it.
fn blank_server_ime_name(mut data: Vec<u8>) -> Vec<u8> {
    let u16_at = |d: &[u8], at: usize| u16::from_le_bytes([d[at], d[at + 1]]) as usize;
    // Share Control Header: totalLength, pduType (low 4 bits 1 = Demand Active), pduSource.
    if data.len() < 14 || u16_at(&data, 2) & 0x000F != 0x1 {
        return data;
    }
    // shareId, lengthSourceDescriptor, lengthCombinedCapabilities, sourceDescriptor.
    let mut at = 14 + u16_at(&data, 10);
    if at + 4 > data.len() {
        return data;
    }
    let count = u16_at(&data, at);
    at += 4;
    for _ in 0..count {
        if at + 4 > data.len() {
            break;
        }
        let (kind, len) = (u16_at(&data, at), u16_at(&data, at + 2));
        if len < 4 || at + len > data.len() {
            break;
        }
        // Input: header 4, flags 2, padding 2, layout, type, subtype, function keys 4 each.
        if kind == 0x000D && len >= 24 + 64 {
            data[at + 24..at + 24 + 64].fill(0);
        }
        at += len;
    }
    data
}

/// XP sends Deactivate All as a bare 4-byte Share Control header (length 4, type 6) when it
/// switches to the signed-in session; the library only reads the full PDU. Expand it.
fn expand_short_deactivate_all(data: Vec<u8>, server_channel: u16) -> Vec<u8> {
    if data.len() != 4 || u16::from_le_bytes([data[0], data[1]]) != 4 || u16::from_le_bytes([data[2], data[3]]) & 0x000F != 0x6 {
        return data;
    }
    let mut out = Vec::with_capacity(13);
    out.extend_from_slice(&13u16.to_le_bytes()); // totalLength
    out.extend_from_slice(&data[2..4]); // pduType
    out.extend_from_slice(&server_channel.to_le_bytes()); // pduSource
    out.extend_from_slice(&0x0001_03EAu32.to_le_bytes()); // shareId
    out.extend_from_slice(&1u16.to_le_bytes()); // lengthSourceDescriptor
    out.push(0); // sourceDescriptor
    out
}

// ── The stream ───────────────────────────────────────────────────────────────

enum Phase {
    /// Before the server's Connection Confirm.
    Negotiation,
    /// Until the server's Connect Response (rewritten).
    BasicSettings,
    /// Until the Client Info PDU (which gets the Security Exchange PDU in front of it).
    Commencement,
    /// RC4 from here on.
    Secure,
}

pub struct LegacySecurity<S> {
    inner: S,
    phase: Phase,
    server_random: Option<[u8; 32]>,
    server_key: Option<ServerKey>,
    method: u32,
    mac_key: Vec<u8>,
    encrypt: Option<Direction>,
    decrypt: Option<Direction>,
    /// Licensing PDUs (with their own header) pass unencrypted until the server's first
    /// normal PDU arrives.
    licensing: bool,
    /// Drive redirection: the version XP announced (see `fix_rdpdr_reply`).
    rdpdr_minor: Option<u16>,
    /// Bytes from the library not yet a whole frame.
    wbuf: Vec<u8>,
    /// Translated bytes waiting for the socket.
    wout: Vec<u8>,
    /// Bytes from the socket not yet a whole frame.
    rbuf: Vec<u8>,
    /// Translated bytes waiting for the library.
    rout: Vec<u8>,
    error: Option<String>,
}

impl<S> LegacySecurity<S> {
    pub fn new(inner: S) -> Self {
        Self {
            inner,
            phase: Phase::Negotiation,
            server_random: None,
            server_key: None,
            method: 0,
            mac_key: Vec::new(),
            encrypt: None,
            decrypt: None,
            licensing: true,
            rdpdr_minor: None,
            wbuf: Vec::new(),
            wout: Vec::new(),
            rbuf: Vec::new(),
            rout: Vec::new(),
            error: None,
        }
    }

    fn fail(&mut self, msg: impl Into<String>) {
        if self.error.is_none() {
            self.error = Some(msg.into());
        }
    }

    // ---- client to server ----

    fn outgoing(&mut self, frame: Vec<u8>) {
        let out = match self.phase {
            Phase::Negotiation => Some(Self::ask_for_old_security(frame)),
            Phase::BasicSettings => Some(Self::offer_rc4(frame)),
            Phase::Commencement => self.commence(frame),
            Phase::Secure => self.seal_frame(frame, false),
        };
        if let Some(out) = out {
            self.wout.extend_from_slice(&out);
        }
    }

    /// Connection Request: ask for the old security (requestedProtocols = 0).
    fn ask_for_old_security(mut frame: Vec<u8>) -> Vec<u8> {
        let n = frame.len();
        if n >= 19 && frame[5] == 0xE0 && frame[n - 8] == 0x01 && frame[n - 6] == 0x08 {
            frame[n - 4..].copy_from_slice(&0u32.to_le_bytes());
        }
        frame
    }

    /// Connect Initial: offer the RC4 key sizes, say the old security was selected, and leave
    /// out what XP-era servers do not know (the message channel and later blocks, the newest
    /// core fields): XP drops the connection on them.
    fn offer_rc4(frame: Vec<u8>) -> Vec<u8> {
        Self::rebuild_connect_initial(&frame).unwrap_or_else(|| {
            tracing::warn!("Legacy RDP: could not adjust the client settings; sending them as they are");
            frame
        })
    }

    fn rebuild_connect_initial(frame: &[u8]) -> Option<Vec<u8>> {
        use ironrdp_pdu::gcc::{ConferenceCreateRequest, EncryptionMethod};
        use ironrdp_pdu::mcs::ConnectInitial;
        use ironrdp_pdu::nego::SecurityProtocol;
        use ironrdp_pdu::x224::{X224, X224Data};

        let x224: X224<X224Data<'_>> = ironrdp_core::decode(frame).ok()?;
        let initial: ConnectInitial = ironrdp_core::decode(x224.0.data.as_ref()).ok()?;
        let ConnectInitial { conference_create_request, calling_domain_selector, called_domain_selector, upward_flag, target_parameters, min_parameters, max_parameters } = initial;
        let mut blocks = conference_create_request.into_gcc_blocks();
        blocks.security.encryption_methods = EncryptionMethod::BIT_40 | EncryptionMethod::BIT_56 | EncryptionMethod::BIT_128;
        blocks.security.ext_encryption_methods = 0;
        blocks.message_channel = None;
        blocks.multi_transport_channel = None;
        blocks.monitor = None;
        blocks.monitor_extended = None;
        let core = &mut blocks.core.optional_data;
        core.server_selected_protocol = Some(SecurityProtocol::empty());
        core.desktop_physical_width = None;
        core.desktop_physical_height = None;
        core.desktop_orientation = None;
        core.desktop_scale_factor = None;
        core.device_scale_factor = None;
        let initial = ConnectInitial {
            conference_create_request: ConferenceCreateRequest::new(blocks).ok()?,
            calling_domain_selector,
            called_domain_selector,
            upward_flag,
            target_parameters,
            min_parameters,
            max_parameters,
        };
        let mut buf = ironrdp_core::WriteBuf::new();
        ironrdp_connector::encode_x224_packet(&initial, &mut buf).ok()?;
        Some(buf.into_inner())
    }

    /// The Client Info PDU: send the Security Exchange PDU first, make the keys, then send
    /// the Info PDU encrypted. Other frames (channel joins) pass unchanged.
    fn commence(&mut self, frame: Vec<u8>) -> Option<Vec<u8>> {
        let Some(sd) = parse_send_data(&frame) else { return Some(frame) };
        if sd.kind != 25 || sd.user_data.len() < 4 || u16::from_le_bytes([sd.user_data[0], sd.user_data[1]]) & SEC_INFO_PKT == 0 {
            return Some(frame);
        }
        let (Some(server_random), Some(key)) = (self.server_random, self.server_key.as_ref()) else {
            self.fail("the server sent no key for the old Remote Desktop security");
            return None;
        };
        let mut client_random = [0u8; 32];
        if getrandom::getrandom(&mut client_random).is_err() {
            self.fail("no random numbers available");
            return None;
        }
        let encrypted = key.encrypt_client_random(&client_random);
        let mut exchange = Vec::with_capacity(8 + encrypted.len());
        exchange.extend_from_slice(&SEC_EXCHANGE_PKT.to_le_bytes());
        exchange.extend_from_slice(&0u16.to_le_bytes());
        exchange.extend_from_slice(&(encrypted.len() as u32).to_le_bytes());
        exchange.extend_from_slice(&encrypted);
        let mut out = build_send_data(25, sd.initiator, sd.channel, sd.priority, &exchange);

        let keys = SessionKeys::derive(&client_random, &server_random, self.method);
        self.mac_key = keys.mac_key.clone();
        self.encrypt = Some(Direction::new(&keys.encrypt_key, keys.method));
        self.decrypt = Some(Direction::new(&keys.decrypt_key, keys.method));
        self.phase = Phase::Secure;
        out.extend_from_slice(&self.seal_frame(frame, true)?);
        Some(out)
    }

    /// Sign and encrypt `data`: returns signature + encrypted data.
    fn seal(&mut self, data: &[u8]) -> Vec<u8> {
        let sig = mac_signature(&self.mac_key, data);
        let mut body = data.to_vec();
        self.encrypt.as_mut().expect("keys are made").apply(&mut body);
        [sig.as_slice(), &body].concat()
    }

    #[cfg(test)]
    fn encrypt_frame(&mut self, frame: Vec<u8>) -> Option<Vec<u8>> {
        self.seal_frame(frame, false)
    }

    /// `info`: this is the Client Info PDU, which carries its own security header. Other
    /// PDUs only have one while licensing (their first bytes are otherwise a length, so the
    /// header flags are only looked at then).
    fn seal_frame(&mut self, frame: Vec<u8>, info: bool) -> Option<Vec<u8>> {
        if frame[0] == 0x03 {
            let Some(sd) = parse_send_data(&frame) else { return Some(frame) };
            if sd.kind != 25 {
                return Some(frame);
            }
            let (initiator, channel, priority) = (sd.initiator, sd.channel, sd.priority);
            let user = sd.user_data.to_vec();
            let flags = (user.len() >= 4).then(|| u16::from_le_bytes([user[0], user[1]])).unwrap_or(0);
            let (flags, flags_hi, data) = if info {
                (flags, u16::from_le_bytes([user[2], user[3]]), &user[4..])
            } else if self.licensing && flags & SEC_LICENSE_PKT != 0 {
                return Some(frame); // licensing goes unencrypted
            } else {
                (0, 0, &user[..])
            };
            let fixed;
            let data = if !info && self.rdpdr_minor.is_some() {
                fixed = self.fix_rdpdr_reply(data);
                &fixed[..]
            } else {
                data
            };
            let sealed = self.seal(data);
            let mut payload = Vec::with_capacity(4 + sealed.len());
            payload.extend_from_slice(&(flags | SEC_ENCRYPT).to_le_bytes());
            payload.extend_from_slice(&flags_hi.to_le_bytes());
            payload.extend_from_slice(&sealed);
            Some(build_send_data(25, initiator, channel, priority, &payload))
        } else {
            // Fast-path input: flag "encrypted" (bit 7 of the header), signature, then data.
            let header = frame[0] | 0x80;
            let sealed = self.seal(fast_path_body(&frame));
            Some(build_fast_path(header, &sealed))
        }
    }

    // ---- server to client ----

    fn incoming(&mut self, frame: Vec<u8>) -> Option<Vec<u8>> {
        match self.phase {
            Phase::Negotiation => {
                self.phase = Phase::BasicSettings;
                Some(Self::confirm_as_tls(frame))
            }
            Phase::BasicSettings => {
                if parse_send_data(&frame).is_none() && gcc_blocks_at(&frame, 0x0C01).is_some() {
                    let out = self.read_server_security(frame);
                    self.phase = Phase::Commencement;
                    return out;
                }
                Some(frame)
            }
            Phase::Commencement => Some(frame),
            Phase::Secure => self.decrypt_frame(frame),
        }
    }

    /// Connection Confirm: XP sends no negotiation answer (or later servers pick the old
    /// security, 0). Show the library "TLS selected" so it carries on; the TLS step is skipped.
    fn confirm_as_tls(frame: Vec<u8>) -> Vec<u8> {
        if frame.len() < 11 || frame[0] != 3 || frame[5] != 0xD0 {
            return frame;
        }
        if frame.len() == 11 {
            let mut out = frame.clone();
            out[2..4].copy_from_slice(&19u16.to_be_bytes());
            out[4] = 14;
            out.extend_from_slice(&[0x02, 0x00, 0x08, 0x00, 0x01, 0x00, 0x00, 0x00]);
            return out;
        }
        let mut out = frame;
        let n = out.len();
        if n >= 19 && out[n - 8] == 0x02 && u32::from_le_bytes(out[n - 4..].try_into().unwrap()) == 0 {
            out[n - 4..].copy_from_slice(&1u32.to_le_bytes());
        }
        out
    }

    /// Connect Response: take the server random, certificate and RC4 key size, and show the
    /// library "no encryption" (method and level 0; the rest of the block is ignored).
    fn read_server_security(&mut self, mut frame: Vec<u8>) -> Option<Vec<u8>> {
        let start = gcc_blocks_at(&frame, 0x0C01)?;
        let Some((at, len)) = gcc_block(&frame, start, 0x0C02) else {
            self.fail("the server sent no security settings");
            return Some(frame);
        };
        let block = frame[at + 4..at + len].to_vec();
        let u32_at = |i: usize| block.get(i..i + 4).map(|s| u32::from_le_bytes(s.try_into().unwrap()));
        let method = u32_at(0).unwrap_or(0);
        let level = u32_at(4).unwrap_or(0);
        if method == 0 || level == 0 {
            self.fail("the machine did not choose the old Remote Desktop security (try Security: Automatic)");
            return Some(frame);
        }
        if ![ENC_40, ENC_56, ENC_128].contains(&method) {
            self.fail(format!("the machine wants an encryption Remote does not support (method {method:#x}, FIPS?)"));
            return Some(frame);
        }
        let random_len = u32_at(8).unwrap_or(0) as usize;
        let cert_len = u32_at(12).unwrap_or(0) as usize;
        let (Some(random), Some(cert)) = (block.get(16..16 + random_len), block.get(16 + random_len..16 + random_len + cert_len)) else {
            self.fail("the server's security settings are incomplete");
            return Some(frame);
        };
        if random_len != 32 {
            self.fail("the server random has an unexpected length");
            return Some(frame);
        }
        match ServerKey::from_certificate(cert) {
            Ok(key) => self.server_key = Some(key),
            Err(e) => {
                self.fail(e);
                return Some(frame);
            }
        }
        self.server_random = Some(random.try_into().unwrap());
        self.method = method;
        tracing::info!(bits = match method { ENC_40 => 40, ENC_56 => 56, _ => 128 }, "Legacy RDP: old Remote Desktop security (RC4)");
        frame[at + 4..at + 12].fill(0);
        Some(frame)
    }

    /// Drive redirection (MS-RDPEFS 2.2.2.2): a Server Announce inside a channel PDU.
    fn note_rdpdr_announce(&mut self, data: &[u8]) {
        if data.len() >= 8 + 12 && data[8..12] == [0x72, 0x44, 0x6E, 0x49] {
            self.rdpdr_minor = Some(u16::from_le_bytes([data[14], data[15]]));
        }
    }

    /// The library answers every Server Announce with its own version (1.13). Servers before
    /// 1.12 (XP: 1.5 / 1.6) expect their own version back and ignore the reply otherwise
    /// (MS-RDPEFS 2.2.2.3), so no drives appear. Fix that one reply. The client ID is left
    /// alone: since `ironrdp-rdpdr` 0.10 the library picks its own ID for these servers and
    /// refuses a Client ID Confirm that does not repeat it (before, Remote chose the ID here).
    fn fix_rdpdr_reply(&self, data: &[u8]) -> Vec<u8> {
        let mut out = data.to_vec();
        let Some(minor) = self.rdpdr_minor else { return out };
        if out.len() == 8 + 12 && out[8..12] == [0x72, 0x44, 0x43, 0x43] && minor < 12 {
            out[14..16].copy_from_slice(&minor.to_le_bytes());
        }
        // Device List Announce: XP shows a drive by its 8-byte DOS name, where the library
        // writes "ignored" (newer servers read the full name from the device data).
        if out.len() >= 8 + 8 && out[8..12] == [0x72, 0x44, 0x41, 0x44] {
            let count = u32::from_le_bytes([out[12], out[13], out[14], out[15]]) as usize;
            let mut at = 16;
            for _ in 0..count.min(64) {
                if at + 20 > out.len() {
                    break;
                }
                let kind = u32::from_le_bytes([out[at], out[at + 1], out[at + 2], out[at + 3]]);
                let data_len = u32::from_le_bytes([out[at + 16], out[at + 17], out[at + 18], out[at + 19]]) as usize;
                let data_end = (at + 20 + data_len).min(out.len());
                if kind == 0x08 {
                    let name: Vec<u8> = out[at + 20..data_end].iter().copied().take_while(|b| *b != 0).filter(u8::is_ascii_graphic).take(7).collect();
                    if !name.is_empty() {
                        let mut dos = [0u8; 8];
                        dos[..name.len()].copy_from_slice(&name);
                        out[at + 8..at + 16].copy_from_slice(&dos);
                    }
                }
                at = data_end;
            }
        }
        out
    }

    fn open(&mut self, sig: &[u8], data: &[u8]) -> Vec<u8> {
        let mut body = data.to_vec();
        self.decrypt.as_mut().expect("keys are made").apply(&mut body);
        if mac_signature(&self.mac_key, &body) != sig {
            tracing::warn!("Legacy RDP: a packet's signature does not match");
        }
        body
    }

    fn decrypt_frame(&mut self, frame: Vec<u8>) -> Option<Vec<u8>> {
        if frame[0] == 0x03 {
            let Some(sd) = parse_send_data(&frame) else { return Some(frame) };
            if sd.kind != 26 || sd.user_data.len() < 4 {
                return Some(frame);
            }
            let (initiator, channel, priority) = (sd.initiator, sd.channel, sd.priority);
            let user = sd.user_data.to_vec();
            let flags = u16::from_le_bytes([user[0], user[1]]);
            let flags_hi = u16::from_le_bytes([user[2], user[3]]);
            let data = if flags & SEC_ENCRYPT != 0 {
                if user.len() < 12 {
                    return Some(frame);
                }
                self.open(&user[4..12], &user[12..])
            } else {
                user[4..].to_vec()
            };
            let data = blank_server_ime_name(expand_short_deactivate_all(data, initiator));
            self.note_rdpdr_announce(&data);
            let payload = if flags & SEC_LICENSE_PKT != 0 {
                // The library reads licensing PDUs with their basic security header.
                [&(flags & !SEC_ENCRYPT).to_le_bytes()[..], &flags_hi.to_le_bytes(), &data].concat()
            } else {
                self.licensing = false;
                data
            };
            Some(build_send_data(26, initiator, channel, priority, &payload))
        } else {
            let header = frame[0];
            if header & 0x80 == 0 {
                return Some(frame);
            }
            let body = fast_path_body(&frame);
            if body.len() < 8 {
                return Some(frame);
            }
            let data = self.open(&body[..8], &body[8..]);
            Some(build_fast_path(header & !0xC0, &data))
        }
    }
}

impl<S: AsyncWrite + Unpin> LegacySecurity<S> {
    fn drain(&mut self, cx: &mut Context<'_>) -> Poll<std::io::Result<()>> {
        while !self.wout.is_empty() {
            match Pin::new(&mut self.inner).poll_write(cx, &self.wout) {
                Poll::Ready(Ok(0)) => return Poll::Ready(Err(std::io::ErrorKind::WriteZero.into())),
                Poll::Ready(Ok(n)) => {
                    self.wout.drain(..n);
                }
                Poll::Ready(Err(e)) => return Poll::Ready(Err(e)),
                Poll::Pending => return Poll::Pending,
            }
        }
        Poll::Ready(Ok(()))
    }
}

fn io_error(msg: &str) -> std::io::Error {
    std::io::Error::other(format!("Legacy RDP: {msg}"))
}

impl<S: AsyncWrite + Unpin> AsyncWrite for LegacySecurity<S> {
    fn poll_write(mut self: Pin<&mut Self>, cx: &mut Context<'_>, buf: &[u8]) -> Poll<std::io::Result<usize>> {
        let this = &mut *self;
        if let Some(e) = &this.error {
            return Poll::Ready(Err(io_error(e)));
        }
        // Keep the queue short: finish what is waiting before taking more.
        if this.wout.len() > MAX_FRAME {
            match this.drain(cx) {
                Poll::Ready(Ok(())) => {}
                other => return other.map(|r| r.map(|_| 0)),
            }
        }
        this.wbuf.extend_from_slice(buf);
        while let Some(n) = frame_len(&this.wbuf) {
            let frame: Vec<u8> = this.wbuf.drain(..n).collect();
            this.outgoing(frame);
        }
        if let Some(e) = &this.error {
            return Poll::Ready(Err(io_error(e)));
        }
        let _ = this.drain(cx);
        Poll::Ready(Ok(buf.len()))
    }

    fn poll_flush(mut self: Pin<&mut Self>, cx: &mut Context<'_>) -> Poll<std::io::Result<()>> {
        let this = &mut *self;
        match this.drain(cx) {
            Poll::Ready(Ok(())) => Pin::new(&mut this.inner).poll_flush(cx),
            other => other,
        }
    }

    fn poll_shutdown(mut self: Pin<&mut Self>, cx: &mut Context<'_>) -> Poll<std::io::Result<()>> {
        let this = &mut *self;
        match this.drain(cx) {
            Poll::Ready(Ok(())) => Pin::new(&mut this.inner).poll_shutdown(cx),
            other => other,
        }
    }
}

impl<S: AsyncRead + Unpin> AsyncRead for LegacySecurity<S> {
    fn poll_read(mut self: Pin<&mut Self>, cx: &mut Context<'_>, buf: &mut ReadBuf<'_>) -> Poll<std::io::Result<()>> {
        let this = &mut *self;
        loop {
            if !this.rout.is_empty() {
                let n = this.rout.len().min(buf.remaining());
                buf.put_slice(&this.rout[..n]);
                this.rout.drain(..n);
                return Poll::Ready(Ok(()));
            }
            if let Some(e) = &this.error {
                return Poll::Ready(Err(io_error(e)));
            }
            if let Some(n) = frame_len(&this.rbuf) {
                let frame: Vec<u8> = this.rbuf.drain(..n).collect();
                if let Some(out) = this.incoming(frame) {
                    this.rout.extend_from_slice(&out);
                }
                continue;
            }
            if this.rbuf.len() > MAX_FRAME {
                return Poll::Ready(Err(io_error("a packet from the machine is too large")));
            }
            let mut tmp = [0u8; 16 * 1024];
            let mut rb = ReadBuf::new(&mut tmp);
            match Pin::new(&mut this.inner).poll_read(cx, &mut rb) {
                Poll::Ready(Ok(())) => {
                    if rb.filled().is_empty() {
                        // End of stream: hand over what is left as it is.
                        let rest = std::mem::take(&mut this.rbuf);
                        if rest.is_empty() {
                            return Poll::Ready(Ok(()));
                        }
                        this.rout.extend_from_slice(&rest);
                        continue;
                    }
                    this.rbuf.extend_from_slice(rb.filled());
                }
                Poll::Ready(Err(e)) => return Poll::Ready(Err(e)),
                Poll::Pending => return Poll::Pending,
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn rc4_matches_the_known_test_vector() {
        // "Key" / "Plaintext" -> BBF316E8D940AF0AD3
        let mut data = *b"Plaintext";
        Rc4::new(b"Key").apply(&mut data);
        assert_eq!(hex::encode(data), "bbf316e8d940af0ad3");
    }

    #[test]
    fn keys_are_salted_and_sized_per_method() {
        let cr = [1u8; 32];
        let sr = [2u8; 32];
        let k128 = SessionKeys::derive(&cr, &sr, ENC_128);
        assert_eq!((k128.mac_key.len(), k128.encrypt_key.len(), k128.decrypt_key.len()), (16, 16, 16));
        assert_ne!(k128.encrypt_key, k128.decrypt_key);
        let k40 = SessionKeys::derive(&cr, &sr, ENC_40);
        assert_eq!(&k40.encrypt_key[..3], &[0xD1, 0x26, 0x9E]);
        assert_eq!(k40.encrypt_key.len(), 8);
        let k56 = SessionKeys::derive(&cr, &sr, ENC_56);
        assert_eq!(k56.decrypt_key[0], 0xD1);
        // Same inputs, same keys (both sides must agree).
        assert_eq!(SessionKeys::derive(&cr, &sr, ENC_128).encrypt_key, k128.encrypt_key);
    }

    #[test]
    fn rsa_encryption_round_trips_with_a_small_key() {
        // A toy 64-bit key: n = p*q, e = 65537, d computed for the check.
        let p = BigUint::from(4_294_967_291u64);
        let q = BigUint::from(4_294_967_279u64);
        let n = &p * &q;
        let key = ServerKey { modulus_le: n.to_bytes_le(), exponent: 65537 };
        let phi = (&p - 1u32) * (&q - 1u32);
        let d = BigUint::from(65537u32).modinv(&phi).unwrap();
        let mut cr = [0u8; 32];
        cr[..7].copy_from_slice(&[9, 8, 7, 6, 5, 4, 3]); // smaller than n
        let enc = key.encrypt_client_random(&cr);
        assert_eq!(enc.len(), key.modulus_le.len() + 8);
        let back = BigUint::from_bytes_le(&enc[..key.modulus_le.len()]).modpow(&d, &n);
        assert_eq!(back, BigUint::from_bytes_le(&cr));
    }

    #[test]
    fn a_proprietary_certificate_gives_the_key() {
        let modulus: Vec<u8> = (1..=64u8).collect();
        let mut cert = Vec::new();
        cert.extend_from_slice(&1u32.to_le_bytes()); // version
        cert.extend_from_slice(&1u32.to_le_bytes()); // sig alg
        cert.extend_from_slice(&1u32.to_le_bytes()); // key alg
        cert.extend_from_slice(&6u16.to_le_bytes());
        cert.extend_from_slice(&((20 + 72) as u16).to_le_bytes());
        cert.extend_from_slice(&0x3141_5352u32.to_le_bytes());
        cert.extend_from_slice(&72u32.to_le_bytes()); // keylen (64 + 8 padding)
        cert.extend_from_slice(&512u32.to_le_bytes()); // bitlen
        cert.extend_from_slice(&63u32.to_le_bytes());
        cert.extend_from_slice(&65537u32.to_le_bytes());
        cert.extend_from_slice(&modulus);
        cert.extend_from_slice(&[0u8; 8]);
        let key = ServerKey::from_certificate(&cert).unwrap();
        assert_eq!(key.exponent, 65537);
        assert_eq!(key.modulus_le, modulus);
    }

    #[test]
    fn the_confirm_without_negotiation_looks_like_tls_to_the_library() {
        let xp = hex::decode("0300000b06d00000123400").unwrap();
        let out = LegacySecurity::<Vec<u8>>::confirm_as_tls(xp);
        assert_eq!(out.len(), 19);
        let cc: ironrdp_pdu::x224::X224<ironrdp_pdu::nego::ConnectionConfirm> = ironrdp_core::decode(&out).unwrap();
        match cc.0 {
            ironrdp_pdu::nego::ConnectionConfirm::Response { protocol, .. } => assert_eq!(protocol, ironrdp_pdu::nego::SecurityProtocol::SSL),
            other => panic!("unexpected {other:?}"),
        }
    }

    /// Both ends of an RC4 session, the "server" built from the same randoms.
    fn pair() -> (LegacySecurity<Vec<u8>>, Direction, Direction, Vec<u8>) {
        let cr = [7u8; 32];
        let sr = [3u8; 32];
        let keys = SessionKeys::derive(&cr, &sr, ENC_128);
        let mut client = LegacySecurity::new(Vec::new());
        client.phase = Phase::Secure;
        client.licensing = false;
        client.mac_key = keys.mac_key.clone();
        client.encrypt = Some(Direction::new(&keys.encrypt_key, ENC_128));
        client.decrypt = Some(Direction::new(&keys.decrypt_key, ENC_128));
        // The server decrypts with the client's encrypt key and encrypts with its decrypt key.
        (client, Direction::new(&keys.encrypt_key, ENC_128), Direction::new(&keys.decrypt_key, ENC_128), keys.mac_key)
    }

    #[test]
    fn slow_path_pdus_are_sealed_and_opened() {
        let (mut client, mut server_in, mut server_out, mac_key) = pair();
        let pdu: Vec<u8> = (0..300u32).map(|i| (i * 7) as u8).collect();
        let frame = build_send_data(25, 1007, 1003, 0x70, &pdu);
        let sent = client.encrypt_frame(frame).unwrap();
        let sd = parse_send_data(&sent).unwrap();
        assert_eq!(u16::from_le_bytes([sd.user_data[0], sd.user_data[1]]) & SEC_ENCRYPT, SEC_ENCRYPT);
        let mut body = sd.user_data[12..].to_vec();
        server_in.apply(&mut body);
        assert_eq!(body, pdu, "the server reads the PDU");
        assert_eq!(mac_signature(&mac_key, &body), sd.user_data[4..12], "and the signature matches");

        // Server to client: encrypted with a security header; the client strips it.
        let reply: Vec<u8> = b"demand active and more".to_vec();
        let sig = mac_signature(&mac_key, &reply);
        let mut enc = reply.clone();
        server_out.apply(&mut enc);
        let user = [&SEC_ENCRYPT.to_le_bytes()[..], &[0, 0], &sig, &enc].concat();
        let got = client.decrypt_frame(build_send_data(26, 1002, 1003, 0x70, &user)).unwrap();
        assert_eq!(parse_send_data(&got).unwrap().user_data, &reply[..]);
    }

    #[test]
    fn fast_path_input_and_output_are_sealed_and_opened() {
        let (mut client, mut server_in, mut server_out, mac_key) = pair();
        let events = vec![0x10u8, 0x20, 0x30, 0x40];
        let sent = client.encrypt_frame(build_fast_path(0x04, &events)).unwrap();
        assert_eq!(sent[0] & 0x80, 0x80, "flagged encrypted");
        let body = fast_path_body(&sent);
        let mut data = body[8..].to_vec();
        server_in.apply(&mut data);
        assert_eq!(data, events);

        let update = vec![0xAAu8; 200];
        let sig = mac_signature(&mac_key, &update);
        let mut enc = update.clone();
        server_out.apply(&mut enc);
        let frame = build_fast_path(0x80, &[sig.as_slice(), &enc].concat());
        let got = client.decrypt_frame(frame).unwrap();
        assert_eq!(got[0] & 0xC0, 0, "flags cleared for the library");
        assert_eq!(fast_path_body(&got), &update[..]);
    }

    #[test]
    fn keys_renew_after_4096_packets_on_both_sides() {
        let (mut client, mut server_in, _, _) = pair();
        for i in 0..5000u32 {
            let pdu = i.to_le_bytes().repeat(4);
            let sent = client.encrypt_frame(build_send_data(25, 1007, 1003, 0x70, &pdu)).unwrap();
            let sd = parse_send_data(&sent).unwrap();
            let mut body = sd.user_data[12..].to_vec();
            server_in.apply(&mut body);
            assert_eq!(body, pdu, "packet {i}");
        }
    }

    #[test]
    fn xps_leftover_ime_name_is_blanked_so_the_library_reads_the_demand_active() {
        // A real Demand Active from the XP test machine (Input capability with leftover memory).
        let pdu = hex::decode("2c011100ea03ea03010004001601524450000a00000009000800ea0305e101001800010003000002000000001d04000000000000010114000800020000000e00040002001c00100001000100010000040003000001000100000001000000030058000000000000000000000000000000000040420f000100140000000100000022000101010101000001010101010000000101010101010101000101010100000000a106000040420f0040420f0001000000000000000a00080006000000120008000100000008000a000100190019000d00580035000000a106000040420f0024b771b9df9079b9086005e16e3e7ab958b771b904000000bc2305e1082005e108000000082005e10100000050b771b98a2a7ab9082005e144b771b90000000008000a000100190000000000").unwrap();
        // Make the leftover bytes invalid UTF-16 (a lone low surrogate), as XP sometimes sends.
        let mut bad = pdu.clone();
        let ime = bad.windows(4).position(|w| w == [0x0d, 0x00, 0x58, 0x00]).unwrap() + 24;
        bad[ime..ime + 2].copy_from_slice(&0xDC00u16.to_le_bytes());
        assert!(ironrdp_core::decode::<ironrdp_pdu::rdp::headers::ShareControlHeader>(&bad).is_err(), "the library refuses it as sent");
        let fixed = blank_server_ime_name(bad);
        assert!(fixed[ime..ime + 64].iter().all(|b| *b == 0));
        let header: ironrdp_pdu::rdp::headers::ShareControlHeader = ironrdp_core::decode(&fixed).expect("the library reads it");
        assert!(matches!(header.share_control_pdu, ironrdp_pdu::rdp::headers::ShareControlPdu::ServerDemandActive(_)));
        // Other PDUs pass unchanged.
        let other = vec![0x10, 0x00, 0x17, 0x00, 0xea, 0x03, 1, 2, 3, 4, 5, 6, 7, 8];
        assert_eq!(blank_server_ime_name(other.clone()), other);
    }

    #[test]
    fn xps_short_deactivate_all_is_expanded_for_the_library() {
        let out = expand_short_deactivate_all(vec![0x04, 0x00, 0x16, 0x00], 1002);
        let pdu: ironrdp_pdu::rdp::headers::ShareControlHeader = ironrdp_core::decode(&out).expect("the library reads it");
        assert!(matches!(pdu.share_control_pdu, ironrdp_pdu::rdp::headers::ShareControlPdu::ServerDeactivateAll(_)));
        let other = vec![0x10, 0x00, 0x17, 0x00];
        assert_eq!(expand_short_deactivate_all(other.clone(), 1002), other);
    }

    #[test]
    fn the_drive_reply_gets_xps_version_and_keeps_the_librarys_client_id() {
        let (mut client, _, _, _) = pair();
        let chan = |body: &[u8]| [&(body.len() as u32).to_le_bytes()[..], &3u32.to_le_bytes(), body].concat();
        let announce = chan(&[0x72, 0x44, 0x6E, 0x49, 1, 0, 6, 0, 0xFF, 0xFF, 0xFF, 0xFF]);
        client.note_rdpdr_announce(&announce);
        assert_eq!(client.rdpdr_minor, Some(6));
        let reply = chan(&[0x72, 0x44, 0x43, 0x43, 1, 0, 13, 0, 0x12, 0x34, 0x56, 0x78]);
        let fixed = client.fix_rdpdr_reply(&reply);
        assert_eq!(u16::from_le_bytes([fixed[14], fixed[15]]), 6);
        assert_eq!(&fixed[16..20], &[0x12, 0x34, 0x56, 0x78], "the library's client ID stays");
        // A drive announced as "ignored" gets its real name.
        let mut dev = vec![0x72, 0x44, 0x41, 0x44];
        dev.extend_from_slice(&1u32.to_le_bytes());
        dev.extend_from_slice(&8u32.to_le_bytes()); // filesystem
        dev.extend_from_slice(&1u32.to_le_bytes());
        dev.extend_from_slice(b"ignored\0");
        dev.extend_from_slice(&6u32.to_le_bytes());
        dev.extend_from_slice(b"Files\0");
        let fixed = client.fix_rdpdr_reply(&chan(&dev));
        assert_eq!(&fixed[8 + 16..8 + 24], b"Files\0\0\0");
        let other = chan(&[0x72, 0x44, 0x4E, 0x43, 0, 0, 0, 0, 0, 0, 0, 0]);
        assert_eq!(client.fix_rdpdr_reply(&other), other, "other drive messages unchanged");
    }

    #[test]
    fn licensing_pdus_keep_their_header_and_pass_unencrypted() {
        let (mut client, _, _, _) = pair();
        client.licensing = true;
        let lic = [&SEC_LICENSE_PKT.to_le_bytes()[..], &[0, 0], b"license"].concat();
        let frame = build_send_data(25, 1007, 1003, 0x70, &lic);
        assert_eq!(client.encrypt_frame(frame.clone()).unwrap(), frame);
    }
}
