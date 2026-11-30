# HTTPS

Browsers only allow some features on pages opened over https: copying to the clipboard, the microphone in remote desktops, and installing Remote as an app. There are two ways to get https:

- **A reverse proxy** in front of Remote that does https (see [reverse-proxy.md](reverse-proxy.md)). Leave Remote's own https off.
- **Remote's built-in https**, described here. Handy on a home or office network without a proxy.

## Switching it on

In `config.toml`:

```toml
[tls]
mode = "self-signed"
```

Restart Remote and open `https://<server>:8088/`. Plain `http://` on the same port is sent on to `https://` automatically.

### Self-signed certificate

Remote makes its own certificate on first start and keeps it in `<data_dir>/tls/` (back it up with the rest of the data folder). It covers `localhost`, the computer's name, its main address and the address Remote listens on. Add other names or addresses (for example a DNS name or a second network) under `names`:

```toml
[tls]
mode = "self-signed"
names = ["remote.home.lan", "192.168.20.5"]
```

The certificate is valid for 825 days and renewed automatically a month before it runs out (checked at start and once a day). It is also made again when the names change.

Browsers do not know this certificate, so each device shows a warning once ("Your connection is not private"). Before accepting it, compare the fingerprint the browser shows with the one in **Admin > Server** (also in the server log at start). If they match, you are talking to your own Remote server.

To get rid of the warning entirely, import `<data_dir>/tls/self-signed.crt` as a trusted certificate on your devices.

### Your own certificate

```toml
[tls]
mode = "files"
cert_file = "/etc/remote/cert.pem"   # PEM, with the chain
key_file = "/etc/remote/key.pem"     # PEM private key
```

The files are read again once a day, so a renewed certificate is picked up without a restart.

## Docker

The same settings apply; the self-signed certificate is kept in the data volume. The health check keeps working over plain http (it gets a redirect, which counts as healthy).

## Behind a reverse proxy

With built-in https on, the proxy must connect to Remote with `https://` and accept its certificate (or trust the self-signed one). Usually it is simpler to leave Remote's https off and let the proxy do it.
