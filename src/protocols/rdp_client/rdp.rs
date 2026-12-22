use core::net::SocketAddr;
use core::num::NonZeroU16;
use core::time::Duration;
use std::sync::Arc;

use ironrdp_connector::connection_activation::ConnectionActivationState;
use ironrdp_connector::{ConnectionResult, ConnectorResult};
use ironrdp_core::WriteBuf;
use ironrdp_displaycontrol::client::DisplayControlClient;
use ironrdp_displaycontrol::pdu::MonitorLayoutEntry;
#[cfg(all(windows, any()))]
use ironrdp_dvc::DvcProcessor as _;
use ironrdp_echo::client::EchoClient;
use ironrdp_graphics::image_processing::PixelFormat;
use ironrdp_graphics::pointer::DecodedPointer;
use ironrdp_pdu::input::MousePdu;
use ironrdp_pdu::input::fast_path::FastPathInputEvent;
use ironrdp_pdu::input::mouse::PointerFlags;
#[cfg(any(any(), all(windows, any())))]
use ironrdp_pdu::pdu_other_err;
use ironrdp_session::image::DecodedImage;
use ironrdp_session::{ActiveStageBuilder, ActiveStageOutput, GracefulDisconnectReason, SessionResult};
use ironrdp_svc::SvcMessage;
use super::network::ReqwestNetworkClient;
use ironrdp_tokio::{FramedWrite, single_sequence_step_read, split_tokio_framed};
use smallvec::SmallVec;
use tokio::io::{AsyncRead, AsyncWrite};
use tokio::net::TcpStream;
use tokio::sync::mpsc;
#[cfg(any(all(), all(windows, any())))]
use tracing::error;
#[cfg(all())]
use tracing::warn;
use tracing::{debug, info, trace};

#[cfg(all())]
use super::config::ClipboardType;
#[cfg(all())]
use ironrdp_cliprdr::backend::{ClipboardMessage, CliprdrBackendFactory};
#[cfg(all(windows, any()))]
use ironrdp_dvc_com_plugin::load_dvc_plugin;
#[cfg(any())]
use ironrdp_dvc_pipe_proxy::DvcNamedPipeProxy;
#[cfg(any())]
use ironrdp_rdpsnd_native::cpal;

use super::config::{Config, RDCleanPathConfig, Transport};

// ── Public event types ────────────────────────────────────────────────────────

#[derive(Debug)]
pub enum RdpOutputEvent {
    /// Remote change: the pixels of the changed area only (`area`: left, top, width, height),
    /// on a screen of `width` x `height`.
    Image {
        buffer: Vec<u32>,
        width: NonZeroU16,
        height: NonZeroU16,
        area: (u16, u16, u16, u16),
    },
    ConnectionFailure(ironrdp_connector::ConnectorError),
    PointerDefault,
    PointerHidden,
    PointerPosition {
        x: u16,
        y: u16,
    },
    PointerBitmap(Arc<DecodedPointer>),
    Terminated(SessionResult<GracefulDisconnectReason>),
    /// Remote addition (#52): graphics commands and video for the browser, one ready packet.
    Graphics(Vec<u8>),
}

#[derive(Debug)]
pub enum RdpInputEvent {
    Resize {
        width: u16,
        height: u16,
        scale_factor: u32,
        /// Physical display size in millimetres (width, height).
        physical_size: Option<(u32, u32)>,
    },
    FastPath(SmallVec<[FastPathInputEvent; 2]>),
    Close,
    #[cfg(all())]
    Clipboard(ClipboardMessage),
    SendDvcMessages {
        channel_id: u32,
        messages: Vec<SvcMessage>,
    },
    /// Remote addition: stop (`true`) or resume (`false`) screen updates while the session
    /// is not visible (Suppress Output PDU, MS-RDPBCGR 2.2.11.3). Sound and input continue.
    SuppressOutput(bool),
    /// Remote addition: ask the server to redraw the whole screen (Refresh Rect PDU), for a
    /// viewer who joins a shared session (#32).
    RefreshScreen,
    /// Remote addition (#11): bring back the minimised windows of a RemoteApp session.
    RestoreAppWindows,
    /// Remote addition (#52): the browser decoded video picture `seq` (its size), or could not.
    VideoDecoded { seq: u32, size: Option<(u16, u16)> },
    /// Remote addition (#52): the browser lost the video; start the graphics channel over.
    VideoRestart,
    /// Remote addition (#52): allow video (`true`) or not, as long as someone watching cannot
    /// play it. Windows keeps to what was agreed when it connected, so the session reconnects.
    VideoAllowed(bool),
    /// Remote addition (#50): the app bar acts on one window.
    AppWindow { id: u32, action: AppWindowAction },
    /// Remote addition (#50): start another program in this RemoteApp session.
    AppLaunch(crate::protocols::rdp_remote_app::AppSpec),
}

/// What the app bar does with a window (#50).
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum AppWindowAction {
    /// Bring it to the front.
    Activate,
    /// Bring it back from minimised, then to the front.
    Restore,
    Minimize,
}

// ── RdpClient ─────────────────────────────────────────────────────────────────

pub struct RdpClient {
    config: Config,
    output_event_sender: mpsc::Sender<RdpOutputEvent>,
    input_event_sender: mpsc::UnboundedSender<RdpInputEvent>,
    input_event_receiver: mpsc::UnboundedReceiver<RdpInputEvent>,
}

impl RdpClient {
    pub fn new(config: Config, output_event_sender: mpsc::Sender<RdpOutputEvent>) -> Self {
        let (input_event_sender, input_event_receiver) = mpsc::unbounded_channel();
        Self {
            config,
            output_event_sender,
            input_event_sender,
            input_event_receiver,
        }
    }

    /// Return a clone of the input-event sender for injecting keyboard, mouse, and clipboard
    /// events from the GUI thread.
    pub fn input_sender(&self) -> mpsc::UnboundedSender<RdpInputEvent> {
        self.input_event_sender.clone()
    }

    pub async fn run(mut self) {
        // ── Clipboard initialisation ──────────────────────────────────────────
        //
        // Remote change: the engine never uses a clipboard of the machine running Remote. Remote
        // always selects `ClipboardType::Disable` and attaches its own browser clipboard
        // (`WebCliprdrBackend` in src/protocols/rdp.rs). The native clipboard library is left out:
        // since version 0.10 it brings X11 and Wayland support, which a server does not need.
        let cliprdr_factory: Option<Box<dyn CliprdrBackendFactory + Send>> = match self.config.channels.clipboard {
            ClipboardType::Disable | ClipboardType::Stub | ClipboardType::Enable => None,
        };

        // Resolve the per-connection cliprdr factory reference once.  `Option<&dyn …>` is `Copy`,
        // so it can be threaded into every connect attempt across reconnects.
        #[cfg(all())]
        let cliprdr_factory: CliprdrFactoryRef<'_> = cliprdr_factory.as_deref();
        #[cfg(not(all()))]
        let cliprdr_factory: CliprdrFactoryRef<'_> = core::marker::PhantomData;

        // ── Connection + session loop ─────────────────────────────────────────
        loop {
            let (connection_result, framed) = match &self.config.transport {
                Transport::Direct => {
                    match connect_direct(&self.config, &self.input_event_sender, cliprdr_factory).await {
                        Ok(r) => r,
                        Err(e) => {
                            let _ = self
                                .output_event_sender
                                .send(RdpOutputEvent::ConnectionFailure(e))
                                .await;
                            break;
                        }
                    }
                }

                #[cfg(any())]
                Transport::Gateway(gw) => {
                    match connect_gateway(&self.config, gw, &self.input_event_sender, cliprdr_factory).await {
                        Ok(r) => r,
                        Err(e) => {
                            let _ = self
                                .output_event_sender
                                .send(RdpOutputEvent::ConnectionFailure(e))
                                .await;
                            break;
                        }
                    }
                }

                Transport::RDCleanPath(rdcp) => {
                    match connect_rdcleanpath_transport(&self.config, rdcp, &self.input_event_sender, cliprdr_factory)
                        .await
                    {
                        Ok(r) => r,
                        Err(e) => {
                            let _ = self
                                .output_event_sender
                                .send(RdpOutputEvent::ConnectionFailure(e))
                                .await;
                            break;
                        }
                    }
                }
            };

            match active_session(
                framed,
                connection_result,
                &self.output_event_sender,
                &mut self.input_event_receiver,
                self.config.fake_events_interval,
                &self.config.channels,
            )
            .await
            {
                Ok(RdpControlFlow::ReconnectWithNewSize { width, height }) => {
                    self.config.connector.desktop_size.width = width;
                    self.config.connector.desktop_size.height = height;
                }
                Ok(RdpControlFlow::ReconnectForVideo) => {}
                Ok(RdpControlFlow::TerminatedGracefully(reason)) => {
                    let _ = self
                        .output_event_sender
                        .send(RdpOutputEvent::Terminated(Ok(reason)))
                        .await;
                    break;
                }
                Err(e) => {
                    let _ = self.output_event_sender.send(RdpOutputEvent::Terminated(Err(e))).await;
                    break;
                }
            }
        }
    }
}

// ── Connector builder ─────────────────────────────────────────────────────────

/// Reference to the cliprdr backend factory threaded into the connect helpers.
///
/// Collapses to a zero-sized placeholder when the `clipboard` feature is disabled, so the
/// connect-helper signatures don't need `#[cfg]` on this parameter.
#[cfg(all())]
type CliprdrFactoryRef<'a> = Option<&'a (dyn CliprdrBackendFactory + Send)>;
#[cfg(not(all()))]
type CliprdrFactoryRef<'a> = core::marker::PhantomData<&'a ()>;

/// Build a fully wired [`ironrdp_connector::ClientConnector`] with all feature-gated channels attached.
///
/// This helper is used by all transport paths. The cliprdr backend is (re)built here, per
/// connection, from `cliprdr_factory`.
fn build_connector(
    config: &Config,
    client_addr: SocketAddr,
    input_sender: &mpsc::UnboundedSender<RdpInputEvent>,
    cliprdr_factory: CliprdrFactoryRef<'_>,
) -> ironrdp_connector::ClientConnector {
    // `input_sender` is only consumed by the optional DVC wirings below, and `cliprdr_factory`
    // only by the optional CLIPRDR attachment; discard them explicitly when those are compiled out.
    #[cfg(not(any(any(), all(windows, any()))))]
    let _ = input_sender;
    #[cfg(not(all()))]
    let _ = cliprdr_factory;

    let mut drdynvc = ironrdp_dvc::DrdynvcClient::new()
        .with_dynamic_channel(DisplayControlClient::new(|_| Ok(Vec::new())))
        .with_dynamic_channel(EchoClient::new());
    // Remote addition (#52): the graphics pipeline; ActiveStage paints it into the session picture.
    if config.channels.graphics_pipeline {
        drdynvc = match &config.channels.graphics_video {
            Some(link) => drdynvc.with_dynamic_channel(super::graphics::video_client(link.clone())),
            None => drdynvc.with_dynamic_channel(super::graphics::client()),
        };
    }

    // Attach DVC pipe proxies.
    #[cfg(any())]
    for proxy in &config.dvc_pipe_proxies {
        let channel_name = proxy.channel_name.clone();
        let pipe_name = proxy.pipe_name.clone();
        trace!(%channel_name, %pipe_name, "Creating DVC pipe proxy");
        let sender = input_sender.clone();
        drdynvc = drdynvc.with_dynamic_channel(DvcNamedPipeProxy::new(
            &channel_name,
            &pipe_name,
            move |channel_id, messages| {
                sender
                    .send(RdpInputEvent::SendDvcMessages { channel_id, messages })
                    .map_err(|_| pdu_other_err!("send DVC messages to the event loop"))?;
                Ok(())
            },
        ));
    }

    // Load DVC COM plugins (Windows + dvc-com-plugin feature).
    #[cfg(all(windows, any()))]
    {
        for plugin_path in &config.dvc_plugins {
            info!(dll = %plugin_path.display(), "Loading DVC COM plugin");
            let sender_clone = input_sender.clone();
            match load_dvc_plugin(plugin_path, move || {
                let sender = sender_clone.clone();
                Box::new(move |channel_id, messages| {
                    sender
                        .send(RdpInputEvent::SendDvcMessages { channel_id, messages })
                        .map_err(|_| pdu_other_err!("send COM DVC messages to the event loop"))?;
                    Ok(())
                })
            }) {
                Ok(channels) => {
                    for channel in channels {
                        info!(channel_name = %channel.channel_name(), "Registered COM DVC channel");
                        drdynvc = drdynvc.with_dynamic_channel(channel);
                    }
                }
                Err(e) => {
                    error!(dll = %plugin_path.display(), error = %e, "Failed to load DVC COM plugin");
                }
            }
        }
    }

    // Attach user-defined DVC channels from the extension registry.
    for attach_dvc in &config.extensions.dvc_channels {
        attach_dvc(&mut drdynvc, &config.properties);
    }

    // Clone the connector config so we can apply runtime overrides before handing it to the
    // connector.  We want to set `enable_audio_playback` consistently with `channels.sound`.
    let mut connector_config = config.connector.clone();

    // If sound is disabled at runtime (or the feature is off) ensure the connector doesn't
    // advertise audio support, which would confuse the server.
    #[cfg(not(any()))]
    if !config.channels.external_audio {
        connector_config.audio_playback_mode = Some(ironrdp_connector::AudioPlaybackMode::Disabled);
    }
    #[cfg(any())]
    if !config.channels.sound && !config.channels.external_audio {
        connector_config.enable_audio_playback = false;
    }

    // Honor the runtime QOI/QOIZ codec toggles. Both codecs are compiled in and advertised by
    // default, but can be disabled at runtime; when disabled we drop them from the advertised
    // bitmap codec list so the server won't negotiate them.
    #[cfg(any(any(), any()))]
    if let Some(bitmap) = connector_config.bitmap.as_mut() {
        use ironrdp_pdu::rdp::capability_sets::CodecProperty;

        bitmap.codecs.0.retain(|codec| match codec.property {
            #[cfg(any())]
            CodecProperty::Qoi => config.channels.qoi,
            #[cfg(any())]
            CodecProperty::QoiZ => config.channels.qoiz,
            _ => true,
        });
    }

    let mut connector =
        ironrdp_connector::ClientConnector::new(connector_config, client_addr).with_static_channel(drdynvc);

    // Attach RDPSND (audio).
    #[cfg(any())]
    if config.channels.sound {
        connector = connector.with_static_channel(ironrdp_rdpsnd::client::Rdpsnd::new(Box::new(
            cpal::RdpsndBackend::new(),
        )));
    }

    // Attach RDPDR (device redirection).
    #[cfg(all())]
    if config.channels.rdpdr.enabled {
        #[cfg_attr(
            not(any()),
            expect(
                unused_mut,
                reason = "rdpdr_channel is only reassigned when the smartcard feature is enabled"
            )
        )]
        let mut rdpdr_channel =
            ironrdp_rdpdr::Rdpdr::new(Box::new(ironrdp_rdpdr::NoopRdpdrBackend), "IronRDP".to_owned());
        #[cfg(any())]
        if config.channels.rdpdr.smartcard {
            rdpdr_channel = rdpdr_channel.with_smartcard(0);
        }
        connector = connector.with_static_channel(rdpdr_channel);
    }

    // Attach CLIPRDR (clipboard redirection). The backend is built fresh per connection.
    #[cfg(all())]
    if let Some(factory) = cliprdr_factory {
        let backend = factory.build_cliprdr_backend();
        connector.attach_static_channel(ironrdp_cliprdr::Cliprdr::new(backend));
    }

    // Attach user-defined static channels from the extension registry.
    for attach_sc in &config.extensions.static_channels {
        attach_sc(&mut connector, &config.properties);
    }

    connector
}

// ── Transport-specific connect helpers ────────────────────────────────────────

trait AsyncReadWrite: AsyncRead + AsyncWrite {}
impl<T> AsyncReadWrite for T where T: AsyncRead + AsyncWrite {}
type UpgradedFramed = ironrdp_tokio::TokioFramed<Box<dyn AsyncReadWrite + Unpin + Send + Sync>>;

/// Direct TCP → TLS connection (no gateway).
async fn connect_direct(
    config: &Config,
    input_sender: &mpsc::UnboundedSender<RdpInputEvent>,
    cliprdr_factory: CliprdrFactoryRef<'_>,
) -> ConnectorResult<(ConnectionResult, UpgradedFramed)> {
    let dest = config.destination.to_string();
    let stream = TcpStream::connect(&dest)
        .await
        .map_err(|e| ironrdp_connector::custom_err!("TCP connect", e))?;
    let client_addr = stream
        .local_addr()
        .map_err(|e| ironrdp_connector::custom_err!("get socket local address", e))?;
    let connector = build_connector(config, client_addr, input_sender, cliprdr_factory);

    if config.channels.legacy_security {
        return legacy_handshake_and_finalize(stream, connector, config).await;
    }

    let framed = ironrdp_tokio::TokioFramed::new(stream);
    tls_handshake_and_finalize(framed, connector, config).await
}

/// Remote addition (#42): Legacy RDP. The stream translates the old RC4 security of
/// Windows XP and Server 2003, so the library sees a session without TLS and NLA.
async fn legacy_handshake_and_finalize(
    stream: TcpStream,
    mut connector: ironrdp_connector::ClientConnector,
    config: &Config,
) -> ConnectorResult<(ConnectionResult, UpgradedFramed)> {
    let legacy = super::legacy_security::LegacySecurity::new(stream);
    let mut framed = ironrdp_tokio::TokioFramed::new(legacy);
    let should_upgrade = ironrdp_tokio::connect_begin(&mut framed, &mut connector).await?;
    let (legacy, leftover_bytes) = framed.into_inner();
    // No TLS: the old security starts after the basic settings, inside the stream.
    let upgraded = ironrdp_tokio::mark_as_upgraded(should_upgrade, &mut connector);

    let mut add_flags = 0;
    if config.channels.audio_capture {
        add_flags |= super::audio_capture::INFO_AUDIOCAPTURE;
    }
    let stream = super::audio_capture::AudioCaptureFlag::with_options(legacy, add_flags, false);
    let erased_stream: Box<dyn AsyncReadWrite + Unpin + Send + Sync> = Box::new(stream);
    let mut upgraded_framed = ironrdp_tokio::TokioFramed::new_with_leftover(erased_stream, leftover_bytes);

    let connection_result = ironrdp_tokio::connect_finalize(
        upgraded,
        connector,
        &mut upgraded_framed,
        &mut ReqwestNetworkClient::new(),
        (&config.destination).into(),
        Vec::new(), // no server public key: NLA is off with the old security
        config.kerberos_config.clone(),
    )
    .await?;

    Ok((connection_result.into_connected()?, upgraded_framed))
}

/// RDS gateway TCP → gateway auth → TLS connection.
#[cfg(any())]
async fn connect_gateway(
    config: &Config,
    gw: &super::config::GatewayConfig,
    input_sender: &mpsc::UnboundedSender<RdpInputEvent>,
    cliprdr_factory: CliprdrFactoryRef<'_>,
) -> ConnectorResult<(ConnectionResult, UpgradedFramed)> {
    use ironrdp_mstsgu::GwConnectTarget;

    // Build the GwConnectTarget.  `server` is the RDP target derived from `config.destination`.
    // TODO: preserve the destination port; ironrdp-mstsgu may currently hard-code 3389.
    let gw_target = GwConnectTarget {
        gw_endpoint: gw.endpoint.clone(),
        gw_user: gw.username.clone(),
        gw_pass: gw.password.clone(),
        server: config.destination.name().to_owned(),
    };

    let (gw_stream, client_addr) = ironrdp_mstsgu::GwClient::connect(&gw_target, &config.connector.client_name)
        .await
        .map_err(|e| ironrdp_connector::custom_err!("GW connect", e))?;

    let framed = ironrdp_tokio::TokioFramed::new(gw_stream);

    let connector = build_connector(config, client_addr, input_sender, cliprdr_factory);

    tls_handshake_and_finalize(framed, connector, config).await
}

/// RDCleanPath WebSocket → RDCleanPath handshake connection.
async fn connect_rdcleanpath_transport(
    config: &Config,
    rdcp: &RDCleanPathConfig,
    input_sender: &mpsc::UnboundedSender<RdpInputEvent>,
    cliprdr_factory: CliprdrFactoryRef<'_>,
) -> ConnectorResult<(ConnectionResult, UpgradedFramed)> {
    let hostname = rdcp
        .url
        .host_str()
        .ok_or_else(|| ironrdp_connector::general_err!("host missing from the URL"))?;
    let port = rdcp.url.port_or_known_default().unwrap_or(443);

    let socket = TcpStream::connect((hostname, port))
        .await
        .map_err(|e| ironrdp_connector::custom_err!("TCP connect", e))?;
    socket
        .set_nodelay(true)
        .map_err(|e| ironrdp_connector::custom_err!("set TCP_NODELAY", e))?;
    let client_addr = socket
        .local_addr()
        .map_err(|e| ironrdp_connector::custom_err!("get socket local address", e))?;

    let (ws, _) = tokio_tungstenite::client_async_tls(rdcp.url.as_str(), socket)
        .await
        .map_err(|e| ironrdp_connector::custom_err!("WS connect", e))?;
    let ws = super::ws::websocket_compat(ws);
    let mut framed = ironrdp_tokio::TokioFramed::new(ws);

    let mut connector = build_connector(config, client_addr, input_sender, cliprdr_factory);

    let destination = config.destination.to_string();
    let (upgraded, server_public_key) =
        rdcleanpath_handshake(&mut framed, &mut connector, destination, rdcp.auth_token.clone(), None).await?;

    let connection_result = ironrdp_tokio::connect_finalize(
        upgraded,
        connector,
        &mut framed,
        &mut ReqwestNetworkClient::new(),
        (&config.destination).into(),
        server_public_key,
        config.kerberos_config.clone(),
    )
    .await?;

    let (ws, leftover_bytes) = framed.into_inner();
    let erased_stream: Box<dyn AsyncReadWrite + Unpin + Send + Sync> = Box::new(ws);
    let upgraded_framed = ironrdp_tokio::TokioFramed::new_with_leftover(erased_stream, leftover_bytes);

    Ok((connection_result.into_connected()?, upgraded_framed))
}

// ── Shared TLS handshake ──────────────────────────────────────────────────────

async fn tls_handshake_and_finalize<S>(
    mut framed: ironrdp_tokio::TokioFramed<S>,
    mut connector: ironrdp_connector::ClientConnector,
    config: &Config,
) -> ConnectorResult<(ConnectionResult, UpgradedFramed)>
where
    S: AsyncRead + AsyncWrite + Unpin + Send + Sync + 'static,
{
    let should_upgrade = ironrdp_tokio::connect_begin(&mut framed, &mut connector).await?;

    debug!("TLS upgrade");

    let (initial_stream, leftover_bytes) = framed.into_inner();

    let (tls_stream, tls_cert) = ironrdp_tls::upgrade(initial_stream, config.destination.name())
        .await
        .map_err(|e| ironrdp_connector::custom_err!("TLS upgrade", e))?;

    let upgraded = ironrdp_tokio::mark_as_upgraded(should_upgrade, &mut connector);

    // Remote additions: mark the Client Info PDU "can capture audio" when the microphone is on
    // (#37), and ask for a RemoteApp session for single apps (#11).
    let mut add_flags = 0;
    if config.channels.audio_capture {
        add_flags |= super::audio_capture::INFO_AUDIOCAPTURE;
    }
    if config.channels.remote_app {
        add_flags |= super::audio_capture::INFO_RAIL;
    }
    let tls_stream = super::audio_capture::AudioCaptureFlag::with_options(tls_stream, add_flags, config.channels.remote_app);
    let erased_stream: Box<dyn AsyncReadWrite + Unpin + Send + Sync> = Box::new(tls_stream);
    let mut upgraded_framed = ironrdp_tokio::TokioFramed::new_with_leftover(erased_stream, leftover_bytes);

    let server_public_key = ironrdp_tls::extract_tls_server_public_key(&tls_cert)
        .ok_or_else(|| ironrdp_connector::general_err!("unable to extract tls server public key"))?
        .to_owned();

    let connection_result = ironrdp_tokio::connect_finalize(
        upgraded,
        connector,
        &mut upgraded_framed,
        &mut ReqwestNetworkClient::new(),
        (&config.destination).into(),
        server_public_key,
        config.kerberos_config.clone(),
    )
    .await?;

    Ok((connection_result.into_connected()?, upgraded_framed))
}

// ── RDCleanPath handshake ─────────────────────────────────────────────────────

async fn rdcleanpath_handshake<S>(
    framed: &mut ironrdp_tokio::Framed<S>,
    connector: &mut ironrdp_connector::ClientConnector,
    destination: String,
    proxy_auth_token: String,
    pcb: Option<String>,
) -> ConnectorResult<(ironrdp_tokio::Upgraded, Vec<u8>)>
where
    S: ironrdp_tokio::FramedRead + FramedWrite,
{
    use ironrdp_connector::Sequence as _;
    use x509_cert::der::Decode as _;

    #[derive(Clone, Copy, Debug)]
    struct RDCleanPathHint;
    const RDCLEANPATH_HINT: RDCleanPathHint = RDCleanPathHint;

    impl ironrdp_pdu::PduHint for RDCleanPathHint {
        fn find_size(&self, bytes: &[u8]) -> ironrdp_core::DecodeResult<Option<(bool, usize)>> {
            match ironrdp_rdcleanpath::RDCleanPathPdu::detect(bytes) {
                ironrdp_rdcleanpath::DetectionResult::Detected { total_length, .. } => Ok(Some((true, total_length))),
                ironrdp_rdcleanpath::DetectionResult::NotEnoughBytes => Ok(None),
                ironrdp_rdcleanpath::DetectionResult::Failed => {
                    Err(ironrdp_core::other_err!("RDCleanPathHint", "detection failed"))
                }
            }
        }
    }

    let mut buf = WriteBuf::new();
    info!("Begin RDCleanPath connection procedure");

    // Send X224 + RDCleanPath request.
    {
        let ironrdp_connector::ClientConnectorState::ConnectionInitiationSendRequest = connector.state else {
            return Err(ironrdp_connector::general_err!(
                "invalid connector state (send request)"
            ));
        };
        debug_assert!(connector.next_pdu_hint().is_none());
        let written = connector.step_no_input(&mut buf)?;
        let x224_pdu_len = written.size().expect("written size");
        debug_assert_eq!(x224_pdu_len, buf.filled_len());
        let x224_pdu = buf.filled().to_vec();

        let rdcleanpath_req =
            ironrdp_rdcleanpath::RDCleanPathPdu::new_request(x224_pdu, destination, proxy_auth_token, pcb)
                .map_err(|e| ironrdp_connector::custom_err!("new RDCleanPath request", e))?;
        debug!(message = ?rdcleanpath_req, "Send RDCleanPath request");
        let rdcleanpath_req = rdcleanpath_req
            .to_der()
            .map_err(|e| ironrdp_connector::custom_err!("RDCleanPath request encode", e))?;
        framed
            .write_all(&rdcleanpath_req)
            .await
            .map_err(|e| ironrdp_connector::custom_err!("couldn't write RDCleanPath request", e))?;
    }

    // Read RDCleanPath response.
    {
        let rdcleanpath_res = framed
            .read_by_hint(&RDCLEANPATH_HINT)
            .await
            .map_err(|e| ironrdp_connector::custom_err!("read RDCleanPath response", e))?;
        let rdcleanpath_res = ironrdp_rdcleanpath::RDCleanPathPdu::from_der(&rdcleanpath_res)
            .map_err(|e| ironrdp_connector::custom_err!("RDCleanPath response decode", e))?;
        debug!(message = ?rdcleanpath_res, "Received RDCleanPath PDU");

        let (x224_connection_response, server_cert_chain) = match rdcleanpath_res
            .into_enum()
            .map_err(|e| ironrdp_connector::custom_err!("invalid RDCleanPath PDU", e))?
        {
            ironrdp_rdcleanpath::RDCleanPath::Request { .. } => {
                return Err(ironrdp_connector::general_err!(
                    "received unexpected RDCleanPath type (request)"
                ));
            }
            ironrdp_rdcleanpath::RDCleanPath::Response {
                x224_connection_response,
                server_cert_chain,
                server_addr: _,
            } => (x224_connection_response, server_cert_chain),
            ironrdp_rdcleanpath::RDCleanPath::GeneralErr(error) => {
                return Err(ironrdp_connector::custom_err!("received RDCleanPath error", error));
            }
            ironrdp_rdcleanpath::RDCleanPath::NegotiationErr {
                x224_connection_response,
            } => {
                if let Ok(x224_confirm) = ironrdp_core::decode::<
                    ironrdp_pdu::x224::X224<ironrdp_pdu::nego::ConnectionConfirm>,
                >(&x224_connection_response)
                {
                    if let ironrdp_pdu::nego::ConnectionConfirm::Failure { code } = x224_confirm.0 {
                        let negotiation_failure = ironrdp_connector::NegotiationFailure::from(code);
                        return Err(ironrdp_connector::ConnectorError::new(
                            "RDP negotiation failed",
                            ironrdp_connector::ConnectorErrorKind::Negotiation(negotiation_failure),
                        ));
                    }
                }
                return Err(ironrdp_connector::general_err!(
                    "received RDCleanPath negotiation error"
                ));
            }
        };

        let ironrdp_connector::ClientConnectorState::ConnectionInitiationWaitConfirm { .. } = connector.state else {
            return Err(ironrdp_connector::general_err!(
                "invalid connector state (wait confirm)"
            ));
        };
        debug_assert!(connector.next_pdu_hint().is_some());

        buf.clear();
        let written = connector.step(x224_connection_response.as_bytes(), None, &mut buf)?;
        debug_assert!(written.is_nothing());

        let server_cert = server_cert_chain
            .into_iter()
            .next()
            .ok_or_else(|| ironrdp_connector::general_err!("server cert chain missing from rdcleanpath response"))?;

        let cert = x509_cert::Certificate::from_der(server_cert.as_bytes())
            .map_err(|e| ironrdp_connector::custom_err!("server cert decode", e))?;

        let server_public_key = cert
            .tbs_certificate
            .subject_public_key_info
            .subject_public_key
            .as_bytes()
            .ok_or_else(|| ironrdp_connector::general_err!("subject public key BIT STRING is not aligned"))?
            .to_owned();

        let should_upgrade = ironrdp_tokio::skip_connect_begin(connector);
        let upgraded = ironrdp_tokio::mark_as_upgraded(should_upgrade, connector);

        Ok((upgraded, server_public_key))
    }
}

// ── Active session ────────────────────────────────────────────────────────────

enum RdpControlFlow {
    ReconnectWithNewSize { width: u16, height: u16 },
    /// Remote addition (#52): video switched on or off for everyone watching.
    ReconnectForVideo,
    TerminatedGracefully(GracefulDisconnectReason),
}

/// Remote addition (#11): Client Activate PDU (MS-RDPERP 2.2.2.6.1), the window gets focus.
fn activate_pdu(id: u32) -> Vec<u8> {
    let mut pdu = vec![0x02, 0x00, 0x09, 0x00];
    pdu.extend_from_slice(&id.to_le_bytes());
    pdu.push(1);
    pdu
}

const SC_MINIMIZE: u16 = 0xF020;
const SC_RESTORE: u16 = 0xF120;

/// Remote addition (#11): Client System Command PDU (MS-RDPERP 2.2.2.7.1).
fn syscommand_pdu(id: u32, command: u16) -> Vec<u8> {
    let mut pdu = vec![0x04, 0x00, 0x0A, 0x00];
    pdu.extend_from_slice(&id.to_le_bytes());
    pdu.extend_from_slice(&command.to_le_bytes());
    pdu
}

/// Remote addition (#11): RemoteApp channel messages ("rail"), ready to write.
/// Remote addition: a Save Session Info PDU carrying a logon notice whose kind the engine does
/// not know (MS-RDPBCGR 2.2.10.1.1.4.1.1), as (kind, data). The engine refuses such a PDU and
/// would end the session, although it is only information.
fn unreadable_logon_notice(frame: &[u8]) -> Option<(u32, u32)> {
    let u16le = |at: usize| frame.get(at..at + 2).map(|b| u16::from_le_bytes([b[0], b[1]]));
    let u32le = |at: usize| frame.get(at..at + 4).map(|b| u32::from_le_bytes([b[0], b[1], b[2], b[3]]));
    // TPKT (4), X.224 data (3), MCS Send Data Indication: type, initiator, channel, flags, length.
    if frame.first() != Some(&3) || frame.get(7).map(|b| b >> 2) != Some(26) {
        return None;
    }
    let len_at = 7 + 1 + 2 + 2 + 1;
    let mut at = len_at + if frame.get(len_at)? & 0x80 != 0 { 2 } else { 1 };
    // Share Control Header: data PDU (type 7).
    if u16le(at + 2)? & 0x0F != 7 {
        return None;
    }
    at += 6;
    // Share Data Header: Save Session Info (0x26), not compressed.
    if *frame.get(at + 8)? != 0x26 || frame.get(at + 9)? & 0x20 != 0 {
        return None;
    }
    at += 12;
    // Logon Info Extended (infoType 3) with the logon errors field.
    if u32le(at)? != 3 {
        return None;
    }
    at += 4;
    let fields = u32le(at + 2)?;
    at += 6;
    if fields & 0x2 == 0 {
        return None;
    }
    if fields & 0x1 != 0 {
        at += 4 + u32le(at)? as usize;
    }
    let kind = u32le(at + 4)?;
    let data = u32le(at + 8)?;
    // Kinds the engine reads itself.
    if (0xFFFF_FFF8..=0xFFFF_FFFF).contains(&kind) {
        return None;
    }
    Some((kind, data))
}

/// Remote addition: widens `area` (left, top, right, bottom; right and bottom exclusive) to
/// also cover `add`.
fn grow_area(area: &mut Option<(usize, usize, usize, usize)>, add: (usize, usize, usize, usize)) {
    *area = Some(match *area {
        None => add,
        Some(a) => (a.0.min(add.0), a.1.min(add.1), a.2.max(add.2), a.3.max(add.3)),
    });
}

fn rail_frame(active_stage: &mut ironrdp_session::ActiveStage, pdus: Vec<Vec<u8>>) -> SessionResult<Vec<u8>> {
    let messages = pdus
        .into_iter()
        .map(|pdu| SvcMessage::from(pdu).with_flags(ironrdp_svc::ChannelFlags::SHOW_PROTOCOL))
        .collect();
    let messages = ironrdp_svc::SvcProcessorMessages::<crate::protocols::rdp_remote_app::RemoteAppChannel>::new(messages);
    active_stage.process_svc_processor_messages(messages)
}

async fn active_session(
    framed: UpgradedFramed,
    connection_result: ConnectionResult,
    output_event_sender: &mpsc::Sender<RdpOutputEvent>,
    input_event_receiver: &mut mpsc::UnboundedReceiver<RdpInputEvent>,
    fake_events_interval: Option<Duration>,
    channels: &super::config::ChannelConfig,
) -> SessionResult<RdpControlFlow> {
    let remote_app = channels.remote_app;
    let windows_hook = channels.remote_app_windows.clone();
    let video = channels.graphics_video.clone();
    let (mut reader, mut writer) = split_tokio_framed(framed);
    // Remote addition (#11): in a RemoteApp session, blank the picture outside the app's windows.
    let mut windows = remote_app.then(super::rail_windows::WindowTracker::new);
    // Remote addition (#50): what the app bar was last told.
    let mut bar_seen: Option<(Vec<super::rail_windows::BarWindow>, Option<u32>)> = None;
    let desktop_size = connection_result.desktop_size;
    let mut image = DecodedImage::new(PixelFormat::RgbA32, desktop_size.width, desktop_size.height);

    // We retain the factory to drive the Deactivation-Reactivation Sequence locally.
    let activation_factory = connection_result.activation_factory;

    let mut active_stage = ActiveStageBuilder {
        static_channels: connection_result.static_channels,
        user_channel_id: connection_result.user_channel_id,
        io_channel_id: connection_result.io_channel_id,
        message_channel_id: connection_result.message_channel_id,
        share_id: connection_result.share_id,
        compression_type: connection_result.compression_type,
        enable_server_pointer: connection_result.enable_server_pointer,
        pointer_software_rendering: connection_result.pointer_software_rendering,
    }
    .build();

    // Timer interval for driving clipboard lock timeouts.
    let mut cleanup_interval = tokio::time::interval(Duration::from_secs(5));

    // Anti-idle: track the time of the last real input and the last known mouse position so we can
    // synthesize a no-op mouse move when the session has been idle for too long. Default to the
    // middle of the screen so a synthetic move before any real input doesn't snap the pointer to a
    // corner.
    let mut last_input = tokio::time::Instant::now();
    let mut last_mouse_pos = (desktop_size.width / 2, desktop_size.height / 2);
    let mut fake_events_interval =
        fake_events_interval.map(|interval| tokio::time::interval(core::cmp::max(interval, Duration::from_secs(1))));

    // Remote addition (#42): bitmap tiles stored wider than they are drawn (XP, Server 2003).
    let mut stride = super::bitmap_stride::BitmapStride::default();

    // Remote change: the screen size the browser side last got; a new size sends everything.
    let mut sent_size = (0u16, 0u16);
    // Remote addition (#52): while the browser decodes video, the graphics channel is checked
    // regularly, so a picture the browser never answers for is given up in time.
    let mut video_tick = tokio::time::interval(Duration::from_millis(50));
    video_tick.set_missed_tick_behavior(tokio::time::MissedTickBehavior::Delay);
    // Where the pointer was when the picture around it was last sent (app sessions keep a
    // small area around it unblanked).
    let mut blanked_pointer = last_mouse_pos;

    let disconnect_reason = 'outer: loop {
        // Remote change: the part of the picture changed in this round (left, top, right, bottom).
        let mut changed: Option<(usize, usize, usize, usize)> = None;
        let mut windows_changed = false;
        // Remote addition (#50): Remote activated a window; only the app bar needs telling.
        let mut bar_changed = false;
        let outputs = tokio::select! {
            frame = reader.read_pdu() => {
                let (action, payload) = frame.map_err(|e| ironrdp_session::custom_err!("read frame", e))?;
                trace!(?action, frame_length = payload.len(), "Frame received");
                if let Some(tracker) = windows.as_mut() {
                    windows_changed = action == ironrdp_pdu::Action::FastPath && tracker.feed(&payload);
                }
                // Remote addition: a logon notice the engine cannot read (Windows telling about
                // another session of the account) is noted and skipped instead of ending the session.
                let notice = (action == ironrdp_pdu::Action::X224).then(|| unreadable_logon_notice(&payload)).flatten();
                if let Some((kind, data)) = notice {
                    info!(kind = format_args!("{kind:#010x}"), data = format_args!("{data:#010x}"), "Windows sent a logon notice (this account may have another session)");
                }
                if notice.is_some() {
                    Vec::new()
                } else {
                match (action == ironrdp_pdu::Action::FastPath).then(|| stride.fix(&payload)).flatten() {
                    Some(frames) => {
                        let mut outs = Vec::new();
                        for f in frames {
                            outs.extend(active_stage.process(&mut image, action, &f, Some(monotonic_now()))?);
                        }
                        outs
                    }
                    None => match active_stage.process(&mut image, action, &payload, Some(monotonic_now())) {
                        Ok(o) => o,
                        Err(e) => {
                            debug!(?action, len = payload.len(), head = %hex::encode(&payload[..payload.len().min(96)]), "Frame the session could not read");
                            return Err(e);
                        }
                    },
                }
                }
            }
            input_event = input_event_receiver.recv() => {
                let input_event = input_event.ok_or_else(|| ironrdp_session::general_err!("GUI is stopped"))?;

                last_input = tokio::time::Instant::now();

                match input_event {
                    RdpInputEvent::Resize { width, height, scale_factor, physical_size } => {
                        trace!(width, height, "Resize event");
                        let width = u32::from(width);
                        let height = u32::from(height);
                        // TODO: Make adjust_display_size take and return width and height as u16.
                        // From the function's doc comment, the width and height values must be less than or equal to 8192 pixels.
                        // Therefore, we can remove unnecessary casts from u16 to u32 and back.
                        let (width, height) = MonitorLayoutEntry::adjust_display_size(width, height);
                        debug!(width, height, "Adjusted display size");
                        if let Some(response_frame) = active_stage.encode_resize(width, height, Some(scale_factor), physical_size) {
                            let mut outs = vec![ActiveStageOutput::ResponseFrame(response_frame?)];
                            // Remote addition (#50): an app session's work area follows the new size
                            // (maximised windows stay clear of the app bar).
                            if windows.is_some() {
                                let pdus = crate::protocols::rdp_remote_app::work_area_messages(
                                    u16::try_from(width).unwrap_or(u16::MAX),
                                    u16::try_from(height).unwrap_or(u16::MAX),
                                );
                                outs.push(ActiveStageOutput::ResponseFrame(rail_frame(&mut active_stage, pdus)?));
                            }
                            outs
                        } else {
                            // TODO(#271): use the "auto-reconnect cookie": https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-rdpbcgr/15b0d1c9-2891-4adb-a45e-deb4aeeeab7c
                            debug!("Reconnecting with new size");
                            let width = u16::try_from(width).expect("always in the range");
                            let height = u16::try_from(height).expect("always in the range");
                            return Ok(RdpControlFlow::ReconnectWithNewSize { width, height })
                        }
                    }
                    RdpInputEvent::FastPath(events) => {
                        trace!(?events);
                        // Remote addition (#11): in a RemoteApp session the client activates
                        // windows; a button press activates the window under the pointer
                        // (Client Activate PDU, MS-RDPERP 2.2.2.6.1), before the press itself.
                        let mut activate = None;
                        for event in &events {
                            if let FastPathInputEvent::MouseEvent(mouse) = event {
                                last_mouse_pos = (mouse.x_position, mouse.y_position);
                                let pressed = mouse.flags.contains(PointerFlags::DOWN)
                                    && mouse.flags.intersects(PointerFlags::LEFT_BUTTON | PointerFlags::RIGHT_BUTTON);
                                if pressed {
                                    activate = windows
                                        .as_ref()
                                        .and_then(|t| t.window_at(i32::from(mouse.x_position), i32::from(mouse.y_position)));
                                }
                            }
                        }
                        let mut outputs = Vec::new();
                        if let Some(id) = activate {
                            if let Some(t) = windows.as_mut() {
                                t.note_activated(id);
                                bar_changed = true;
                            }
                            outputs.push(ActiveStageOutput::ResponseFrame(rail_frame(&mut active_stage, vec![activate_pdu(id)])?));
                        }
                        outputs.extend(active_stage.process_fastpath_input(&mut image, &events)?);
                        outputs
                    }
                    RdpInputEvent::Close => {
                        active_stage.graceful_shutdown()?
                    }
                    #[cfg(all())]
                    RdpInputEvent::Clipboard(event) => {
                        if let Some(cliprdr_client) = active_stage.get_svc_processor_mut::<ironrdp_cliprdr::CliprdrClient>() {
                            if let Some(svc_messages) = match event {
                                ClipboardMessage::SendInitiateCopy(formats) => {
                                    Some(cliprdr_client.initiate_copy(&formats)
                                        .map_err(|e| ironrdp_session::custom_err!("CLIPRDR", e))?)
                                }
                                ClipboardMessage::SendInitiateFileCopy(files) => {
                                    Some(cliprdr_client.initiate_file_copy(files)
                                        .map_err(|e| ironrdp_session::custom_err!("CLIPRDR", e))?)
                                }
                                ClipboardMessage::SendFormatData(response) => {
                                    Some(cliprdr_client.submit_format_data(response)
                                        .map_err(|e| ironrdp_session::custom_err!("CLIPRDR", e))?)
                                }
                                ClipboardMessage::SendInitiatePaste(format) => {
                                    Some(cliprdr_client.initiate_paste(format)
                                        .map_err(|e| ironrdp_session::custom_err!("CLIPRDR", e))?)
                                }
                                ClipboardMessage::SendFileContentsRequest(request) => {
                                    Some(cliprdr_client.request_file_contents(request)
                                        .map_err(|e| ironrdp_session::custom_err!("CLIPRDR", e))?)
                                }
                                ClipboardMessage::SendFileContentsResponse(response) => {
                                    Some(cliprdr_client.submit_file_contents(response)
                                        .map_err(|e| ironrdp_session::custom_err!("CLIPRDR", e))?)
                                }
                                ClipboardMessage::Error(e) => {
                                    error!("Clipboard backend error: {}", e);
                                    None
                                }
                            } {
                                let frame = active_stage.process_svc_processor_messages(svc_messages)?;
                                vec![ActiveStageOutput::ResponseFrame(frame)]
                            } else {
                                Vec::new()
                            }
                        } else {
                            warn!("Clipboard event received, but Cliprdr is not available");
                            Vec::new()
                        }
                    }
                    RdpInputEvent::AppWindow { id, action } => {
                        let pdus = match action {
                            AppWindowAction::Activate => vec![activate_pdu(id)],
                            AppWindowAction::Restore => vec![syscommand_pdu(id, SC_RESTORE), activate_pdu(id)],
                            AppWindowAction::Minimize => vec![syscommand_pdu(id, SC_MINIMIZE)],
                        };
                        if action != AppWindowAction::Minimize {
                            if let Some(t) = windows.as_mut() {
                                t.note_activated(id);
                                bar_changed = true;
                            }
                        }
                        if windows.is_some() {
                            vec![ActiveStageOutput::ResponseFrame(rail_frame(&mut active_stage, pdus)?)]
                        } else {
                            Vec::new()
                        }
                    }
                    RdpInputEvent::AppLaunch(app) => {
                        if windows.is_some() {
                            info!(program = %app.program, "RemoteApp: starting another program in the session");
                            let pdu = crate::protocols::rdp_remote_app::exec_message(&app);
                            vec![ActiveStageOutput::ResponseFrame(rail_frame(&mut active_stage, vec![pdu])?)]
                        } else {
                            Vec::new()
                        }
                    }
                    RdpInputEvent::RestoreAppWindows => {
                        // Client System Command PDU (MS-RDPERP 2.2.2.6.1): SC_RESTORE per window.
                        let ids = windows.as_ref().map(|t| t.minimized()).unwrap_or_default();
                        if ids.is_empty() {
                            Vec::new()
                        } else {
                            let pdus = ids
                                .iter()
                                .map(|id| syscommand_pdu(*id, SC_RESTORE))
                                .collect();
                            vec![ActiveStageOutput::ResponseFrame(rail_frame(&mut active_stage, pdus)?)]
                        }
                    }
                    RdpInputEvent::SuppressOutput(pause) => {
                        use ironrdp_pdu::geometry::InclusiveRectangle;
                        use ironrdp_pdu::rdp::headers::ShareDataPdu;
                        use ironrdp_pdu::rdp::suppress_output::SuppressOutputPdu;
                        debug!(pause, "Suppress output");
                        // Resuming names the whole desktop, which the server then repaints.
                        let desktop_rect = (!pause).then(|| InclusiveRectangle {
                            left: 0,
                            top: 0,
                            right: image.width().saturating_sub(1),
                            bottom: image.height().saturating_sub(1),
                        });
                        let mut frame = WriteBuf::new();
                        active_stage.encode_static(&mut frame, ShareDataPdu::SuppressOutput(SuppressOutputPdu { desktop_rect }))?;
                        vec![ActiveStageOutput::ResponseFrame(frame.into_inner())]
                    }
                    RdpInputEvent::VideoDecoded { seq, size } => match video.as_ref() {
                        Some(link) => {
                            link.decoded(seq, size);
                            active_stage.poll_graphics_pipeline(&mut image, monotonic_now())?
                        }
                        None => Vec::new(),
                    },
                    // With video, a fresh start of the graphics channel also clears the cache and
                    // starts the video at a key frame, for every browser watching (#52).
                    RdpInputEvent::VideoRestart | RdpInputEvent::RefreshScreen
                        if video.is_some() && graphics_restart_possible(&mut active_stage) =>
                    {
                        info!("Graphics pipeline: starting over for a fresh picture");
                        graphics_restart(&mut active_stage)?
                    }
                    RdpInputEvent::VideoRestart => Vec::new(),
                    RdpInputEvent::VideoAllowed(allow) => {
                        // A restart of the graphics channel with video switched off is confirmed
                        // by Windows but not kept to (tested on Windows 11): reconnect instead.
                        if video.as_ref().is_some_and(|link| link.set_allowed(allow)) {
                            info!(allow, "Graphics pipeline: reconnecting to switch video for everyone watching");
                            return Ok(RdpControlFlow::ReconnectForVideo);
                        }
                        Vec::new()
                    }
                    RdpInputEvent::RefreshScreen => {
                        use ironrdp_pdu::geometry::InclusiveRectangle;
                        use ironrdp_pdu::rdp::headers::ShareDataPdu;
                        use ironrdp_pdu::rdp::refresh_rectangle::RefreshRectanglePdu;
                        let rect = InclusiveRectangle {
                            left: 0,
                            top: 0,
                            right: image.width().saturating_sub(1),
                            bottom: image.height().saturating_sub(1),
                        };
                        let mut frame = WriteBuf::new();
                        active_stage.encode_static(&mut frame, ShareDataPdu::RefreshRectangle(RefreshRectanglePdu { areas_to_refresh: vec![rect] }))?;
                        vec![ActiveStageOutput::ResponseFrame(frame.into_inner())]
                    }
                    RdpInputEvent::SendDvcMessages { channel_id, messages } => {
                        trace!(channel_id, ?messages, "Send DVC messages");
                        let frame = active_stage.encode_dvc_messages(messages)?;
                        vec![ActiveStageOutput::ResponseFrame(frame)]
                    }
                }
            }
            _ = video_tick.tick(), if video.as_ref().is_some_and(|l| l.waiting()) => {
                active_stage.poll_graphics_pipeline(&mut image, monotonic_now())?
            }
            _ = cleanup_interval.tick() => {
                // Drive clipboard lock timeout cleanup.
                #[cfg(all())]
                if let Some(cliprdr_client) = active_stage.get_svc_processor_mut::<ironrdp_cliprdr::CliprdrClient>() {
                    match cliprdr_client.drive_timeouts() {
                        Ok(svc_messages) => {
                            let frame = active_stage.process_svc_processor_messages(svc_messages)?;
                            if !frame.is_empty() {
                                vec![ActiveStageOutput::ResponseFrame(frame)]
                            } else {
                                Vec::new()
                            }
                        }
                        Err(e) => {
                            warn!(error = %e, "Clipboard timeout cleanup failed");
                            Vec::new()
                        }
                    }
                } else {
                    Vec::new()
                }
                #[cfg(not(all()))]
                Vec::new()
            }
            _ = async { match fake_events_interval.as_mut() {
                Some(interval) => interval.tick().await,
                None => core::future::pending().await,
            }} => {
                // Anti-idle: synthesize a no-op mouse move if the session has been idle for at least
                // the configured interval, keeping the connection alive without user interaction.
                if last_input.elapsed() >= fake_events_interval.as_ref().map_or(Duration::MAX, |i| i.period()) {
                    last_input = tokio::time::Instant::now();
                    let mut events = SmallVec::<[FastPathInputEvent; 2]>::new();
                    events.push(FastPathInputEvent::MouseEvent(MousePdu {
                        flags: PointerFlags::MOVE,
                        number_of_wheel_rotation_units: 0,
                        x_position: last_mouse_pos.0,
                        y_position: last_mouse_pos.1,
                    }));
                    active_stage.process_fastpath_input(&mut image, &events)?
                } else {
                    Vec::new()
                }
            }
        };

        if windows_changed || bar_changed {
            if let (Some(tracker), Some(hook)) = (windows.as_mut(), windows_hook.as_ref()) {
                for (id, icon) in tracker.take_icons() {
                    (hook.0)(super::config::AppWindowsEvent::Icon { id, icon });
                }
                let now = (tracker.bar_windows(), tracker.active());
                if bar_seen.as_ref() != Some(&now) {
                    (hook.0)(super::config::AppWindowsEvent::List { windows: now.0.clone(), active: now.1 });
                    bar_seen = Some(now);
                }
            }
        }

        for out in outputs {
            match out {
                ActiveStageOutput::ResponseFrame(frame) => writer
                    .write_all(&frame)
                    .await
                    .map_err(|e| ironrdp_session::custom_err!("write response", e))?,
                ActiveStageOutput::GraphicsUpdate(region) => {
                    grow_area(
                        &mut changed,
                        (
                            usize::from(region.left),
                            usize::from(region.top),
                            usize::from(region.right) + 1,
                            usize::from(region.bottom) + 1,
                        ),
                    );
                }
                ActiveStageOutput::PointerDefault => {
                    output_event_sender
                        .send(RdpOutputEvent::PointerDefault)
                        .await
                        .map_err(|e| ironrdp_session::custom_err!("output_event_sender", e))?;
                }
                ActiveStageOutput::PointerHidden => {
                    output_event_sender
                        .send(RdpOutputEvent::PointerHidden)
                        .await
                        .map_err(|e| ironrdp_session::custom_err!("output_event_sender", e))?;
                }
                ActiveStageOutput::PointerPosition { x, y } => {
                    output_event_sender
                        .send(RdpOutputEvent::PointerPosition { x, y })
                        .await
                        .map_err(|e| ironrdp_session::custom_err!("output_event_sender", e))?;
                }
                ActiveStageOutput::PointerBitmap(pointer) => {
                    output_event_sender
                        .send(RdpOutputEvent::PointerBitmap(pointer))
                        .await
                        .map_err(|e| ironrdp_session::custom_err!("output_event_sender", e))?;
                }
                ActiveStageOutput::DeactivateAll => {
                    // Deactivation-Reactivation Sequence:
                    // https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-rdpbcgr/dfc234ce-481a-4674-9a5d-2a7bafb14432
                    debug!("Executing Deactivation-Reactivation Sequence");
                    let mut connection_activation = activation_factory.create();
                    let mut buf = WriteBuf::new();
                    'activation_seq: loop {
                        let written = single_sequence_step_read(&mut reader, &mut connection_activation, &mut buf)
                            .await
                            .map_err(|e| {
                                ironrdp_session::custom_err!("read deactivation-reactivation sequence step", e)
                            })?;
                        if written.size().is_some() {
                            writer.write_all(buf.filled()).await.map_err(|e| {
                                ironrdp_session::custom_err!("write deactivation-reactivation sequence step", e)
                            })?;
                        }
                        if let ConnectionActivationState::Finalized {
                            desktop_size,
                            share_id,
                            enable_server_pointer,
                            pointer_software_rendering,
                            static_channel_chunk_size,
                            ..
                        } = connection_activation.connection_activation_state()
                        {
                            debug!(?desktop_size, "Deactivation-Reactivation Sequence completed");
                            image = DecodedImage::new(PixelFormat::RgbA32, desktop_size.width, desktop_size.height);
                            // Keeps the compression history, which the library now carries over.
                            if !active_stage.reactivate(
                                connection_activation.io_channel_id(),
                                connection_activation.user_channel_id(),
                                share_id,
                                enable_server_pointer,
                                pointer_software_rendering,
                                static_channel_chunk_size,
                            ) {
                                return Err(ironrdp_session::general_err!("invalid static channel chunk size"));
                            }
                            break 'activation_seq;
                        }
                    }
                }
                ActiveStageOutput::MultitransportRequest(pdu) => {
                    debug!(
                        request_id = pdu.request_id,
                        requested_protocol = ?pdu.requested_protocol,
                        "Multitransport request received (UDP transport not implemented)"
                    );
                }
                ActiveStageOutput::AutoDetect(request) => {
                    debug!(?request, "Auto-detect");
                }
                ActiveStageOutput::Terminate(reason) => break 'outer reason,
                // Remote change: events added in later library versions that Remote does not use
                // (monitor layout, logon notices, reconnect cookies, keyboard lights and others).
                other => debug!(?other, "Session event not used"),
            }
        }

        // Remote addition (#52): with video the browser builds the screen from the commands;
        // the picture is only used for its size.
        if let Some(link) = video.as_ref() {
            let (width, height) = (image.width(), image.height());
            if sent_size != (width, height) {
                sent_size = (width, height);
                output_event_sender
                    .send(RdpOutputEvent::Image {
                        buffer: Vec::new(),
                        width: NonZeroU16::new(width).ok_or_else(|| ironrdp_session::general_err!("width is zero"))?,
                        height: NonZeroU16::new(height).ok_or_else(|| ironrdp_session::general_err!("height is zero"))?,
                        area: (0, 0, 0, 0),
                    })
                    .await
                    .map_err(|e| ironrdp_session::custom_err!("output_event_sender", e))?;
            }
            for pkt in link.take_packets() {
                output_event_sender
                    .send(RdpOutputEvent::Graphics(pkt))
                    .await
                    .map_err(|e| ironrdp_session::custom_err!("output_event_sender", e))?;
            }
            continue;
        }

        // Remote change: send only the part of the picture that changed, not the whole screen.
        let (width, height) = (image.width(), image.height());
        if sent_size != (width, height) {
            sent_size = (width, height);
            changed = Some((0, 0, usize::from(width), usize::from(height)));
        }
        if let Some(tracker) = windows.as_mut() {
            // A window moved or closed: the rows whose blanking changed.
            if let Some((top, bottom)) = tracker.update_mask(width, height) {
                grow_area(&mut changed, (0, top, usize::from(width), bottom));
            }
            // The unblanked area around the pointer moved.
            if blanked_pointer != last_mouse_pos {
                grow_area(&mut changed, super::rail_windows::WindowTracker::pointer_area(blanked_pointer));
                grow_area(&mut changed, super::rail_windows::WindowTracker::pointer_area(last_mouse_pos));
                blanked_pointer = last_mouse_pos;
            }
        }
        if let Some((left, top, right, bottom)) = changed {
            let (iw, ih) = (usize::from(width), usize::from(height));
            let (right, bottom) = (right.min(iw), bottom.min(ih));
            if left < right && top < bottom {
                let aw = right - left;
                let data = image.data();
                let mut buffer: Vec<u32> = Vec::with_capacity(aw * (bottom - top));
                for y in top..bottom {
                    let start = (y * iw + left) * 4;
                    buffer.extend(
                        data[start..start + aw * 4]
                            .chunks_exact(4)
                            .map(|p| u32::from_be_bytes([0, p[0], p[1], p[2]])),
                    );
                }
                if let Some(tracker) = windows.as_mut() {
                    tracker.blank_area(&mut buffer, (left, top, aw), height, last_mouse_pos);
                }
                // Positions fit: they are within the screen, whose size is a u16.
                let area = (left as u16, top as u16, aw as u16, (bottom - top) as u16);
                output_event_sender
                    .send(RdpOutputEvent::Image {
                        buffer,
                        width: NonZeroU16::new(width).ok_or_else(|| ironrdp_session::general_err!("width is zero"))?,
                        height: NonZeroU16::new(height)
                            .ok_or_else(|| ironrdp_session::general_err!("height is zero"))?,
                        area,
                    })
                    .await
                    .map_err(|e| ironrdp_session::custom_err!("output_event_sender", e))?;
            }
        }
    };

    Ok(RdpControlFlow::TerminatedGracefully(disconnect_reason))
}

/// Remote addition (#52): one clock for everything handed to the graphics channel, so its
/// waiting times compare readings from the same start.
fn monotonic_now() -> ironrdp_core::MonotonicInstant {
    static EPOCH: std::sync::LazyLock<std::time::Instant> = std::sync::LazyLock::new(std::time::Instant::now);
    ironrdp_core::MonotonicInstant::from_millis(u64::try_from(EPOCH.elapsed().as_millis()).unwrap_or(u64::MAX))
}

/// Remote addition (#52): whether the graphics channel can start over within the session
/// (channel versions 10.3 to 10.7, once Windows confirmed one).
fn graphics_restart_possible(active_stage: &mut ironrdp_session::ActiveStage) -> bool {
    use ironrdp_egfx::pdu::CapabilitySet as C;
    active_stage
        .get_dvc::<ironrdp_egfx::client::GraphicsPipelineClient>()
        .and_then(|gfx| gfx.processor().negotiated_capabilities().cloned())
        .is_some_and(|caps| {
            matches!(caps, C::V10_3 { .. } | C::V10_4 { .. } | C::V10_5 { .. } | C::V10_6 { .. } | C::V10_6Err { .. } | C::V10_7 { .. })
        })
}

/// Remote addition (#52): start the graphics channel over: Windows clears the surfaces and the
/// cache on both sides, then draws everything anew, the video from a key frame.
fn graphics_restart(active_stage: &mut ironrdp_session::ActiveStage) -> SessionResult<Vec<ActiveStageOutput>> {
    let Some(mut gfx) = active_stage.get_dvc_mut::<ironrdp_egfx::client::GraphicsPipelineClient>() else {
        return Ok(Vec::new());
    };
    let channel_id = gfx.channel_id();
    let Some(pdu) = gfx.processor_mut().request_protocol_reset() else {
        return Ok(Vec::new());
    };
    let messages: Vec<ironrdp_dvc::DvcMessage> = vec![Box::new(pdu)];
    let messages = ironrdp_dvc::encode_dvc_messages(channel_id, messages, ironrdp_svc::ChannelFlags::empty())
        .map_err(|e| ironrdp_session::custom_err!("graphics restart", e))?;
    let frame = active_stage.encode_dvc_messages(messages)?;
    Ok(vec![ActiveStageOutput::ResponseFrame(frame)])
}

#[cfg(test)]
mod tests {
    use super::*;

    /// A Save Session Info PDU as Windows sent it when the account had another session,
    /// with the notice's kind and data at the end.
    fn logon_notice(kind: u32, data: u32) -> Vec<u8> {
        let mut f = hex::decode(concat!("0300002e02f08068000103eb7020", "20001700ea03", "ea0301000001200026000000", "03000000", "120002000000", "08000000")).unwrap();
        f.extend_from_slice(&kind.to_le_bytes());
        f.extend_from_slice(&data.to_le_bytes());
        f
    }

    #[test]
    fn logon_notices_the_engine_cannot_read_are_recognised() {
        assert_eq!(unreadable_logon_notice(&logon_notice(0x0000_0003, 0x2)), Some((3, 2)));
        // Kinds the engine knows are left to it.
        assert_eq!(unreadable_logon_notice(&logon_notice(0xFFFF_FFFE, 0x2)), None);
        // Other PDUs are not touched.
        let mut other = logon_notice(3, 2);
        other[28] = 0x1F; // another kind of data PDU
        assert_eq!(unreadable_logon_notice(&other), None);
        assert_eq!(unreadable_logon_notice(&[0x03, 0x00]), None);
    }
}
