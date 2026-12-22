//! Remote addition (#52): the graphics pipeline (MS-RDPEGFX, "Microsoft::Windows::RDS::Graphics").
//!
//! With this channel Windows sends the screen in its newer formats (RemoteFX Progressive,
//! ClearCodec, Planar, solid fills, surface caches) instead of the classic bitmap updates.
//! `ironrdp-session` decodes them and paints them into the same session picture as before, so
//! Remote's picture path, recording and session sharing stay unchanged.
//!
//! Video (H.264) is not offered yet: every capability set says "AVC disabled", and the client
//! has no H.264 decoder. The small cache (16 MB instead of 100 MB) keeps each session light.

use ironrdp_egfx::client::{GraphicsPipelineClient, GraphicsPipelineHandler};
use ironrdp_egfx::pdu::{
    CapabilitiesV103Flags, CapabilitiesV104Flags, CapabilitiesV107Flags, CapabilitiesV10Flags, CapabilitiesV8Flags,
    CapabilitySet,
};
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
}
