#!/usr/bin/env bash
# Remote: install or update on Debian or Ubuntu (a machine, a VM or a container).
#
#   curl -fsSL https://raw.githubusercontent.com/Woofson/remote/main/scripts/install.sh | sudo bash
#
# Run it again to update: the program is replaced, config and data are kept.
#
# Options:
#   --yes             no questions: take the defaults (web apps stay as they are; off on a new install)
#   --version X.Y.Z   install this version instead of the newest
#   --web-apps        also install the browser for web apps and switch them on
#   --no-web-apps     do not install the browser (and do not ask)
#   --binary FILE     install this remoted file instead of downloading (offline or testing)
#   --uninstall       remove the program and services; the data folder is kept
#
# What it does: a "remote" system user, the program in /usr/local/bin/remoted, settings and data
# in /opt/remote, and a systemd service that starts at boot. With web apps: Chromium as its own
# service and user, listening only on 127.0.0.1:9222. Read docs/install-lxc.md for details.

set -euo pipefail

REPO="Woofson/remote"
BIN=/usr/local/bin/remoted
HOME_DIR=/opt/remote
SERVICE=remote
BROWSER_SERVICE=remote-browser
BROWSER_DIR=/var/lib/remote-browser
BROWSER_HOST=127.0.0.1:9222
UPDATE_CMD=/usr/local/sbin/remote-update
ASSET="remoted-x86_64-linux.tar.gz"

ASSUME_YES=0
WANT_VERSION=""
WEB_APPS=""        # "", "yes" or "no"
LOCAL_BINARY=""
UNINSTALL=0

# ---------------------------------------------------------------- output

if [ -t 1 ]; then
  B=$'\e[1m'; DIM=$'\e[2m'; AMBER=$'\e[33m'; GREEN=$'\e[32m'; RED=$'\e[31m'; R=$'\e[0m'
else
  B=""; DIM=""; AMBER=""; GREEN=""; RED=""; R=""
fi
step() { printf '%s==>%s %s\n' "$AMBER" "$R" "$*"; }
ok()   { printf '    %s%s%s\n' "$GREEN" "$*" "$R"; }
note() { printf '    %s\n' "$*"; }
die()  { printf '%sError:%s %s\n' "$RED" "$R" "$*" >&2; exit 1; }

# Questions work also when the script is piped in (curl | bash): answers come from the terminal.
ask_yes_no() { # ask_yes_no "Question" default(y|n)
  local q="$1" def="$2" hint ans
  if [ "$ASSUME_YES" = 1 ] || [ ! -r /dev/tty ]; then [ "$def" = y ]; return; fi
  [ "$def" = y ] && hint="[Y/n]" || hint="[y/N]"
  printf '%s %s ' "$q" "$hint" >/dev/tty
  read -r ans </dev/tty || ans=""
  ans="${ans:-$def}"
  case "$ans" in [Yy]*) return 0 ;; *) return 1 ;; esac
}

# ---------------------------------------------------------------- arguments

while [ $# -gt 0 ]; do
  case "$1" in
    --yes|-y) ASSUME_YES=1 ;;
    --version) WANT_VERSION="${2:-}"; shift ;;
    --web-apps) WEB_APPS=yes ;;
    --no-web-apps) WEB_APPS=no ;;
    --binary) LOCAL_BINARY="${2:-}"; shift ;;
    --uninstall) UNINSTALL=1 ;;
    -h|--help) sed -n '2,20p' "$0" 2>/dev/null || true; exit 0 ;;
    *) die "Unknown option: $1 (see --help)" ;;
  esac
  shift
done
WANT_VERSION="${WANT_VERSION#v}"

# ---------------------------------------------------------------- checks

[ "$(id -u)" = 0 ] || die "Run as root (for example: curl … | sudo bash)."
command -v systemctl >/dev/null || die "This script needs systemd."
command -v apt-get >/dev/null || die "This script is for Debian and Ubuntu (apt). For other systems, see the Docker guide."
case "$(uname -m)" in
  x86_64|amd64) ;;
  *) [ -n "$LOCAL_BINARY" ] || die "Ready-made files exist for x86_64 only (this is $(uname -m)). Use Docker, or 'cargo install remoted'." ;;
esac

# "remoted --version" exists from 0.34.0 on; older versions would start a server instead, so the
# question gets a few seconds and only an answer that looks like a version counts.
version_of() { timeout 5 "$1" --version 2>/dev/null </dev/null | awk '/^remoted [0-9]/ {print $2; exit}' || true; }
installed_version() { if [ -x "$BIN" ]; then v="$(version_of "$BIN")"; echo "${v:-older}"; fi; }
browser_installed() { systemctl list-unit-files "$BROWSER_SERVICE.service" >/dev/null 2>&1 && [ -f "/etc/systemd/system/$BROWSER_SERVICE.service" ]; }

# ---------------------------------------------------------------- uninstall

if [ "$UNINSTALL" = 1 ]; then
  step "Removing Remote (the data in $HOME_DIR stays)"
  systemctl disable --now "$SERVICE" "$BROWSER_SERVICE" 2>/dev/null || true
  rm -f "/etc/systemd/system/$SERVICE.service" "/etc/systemd/system/$BROWSER_SERVICE.service" "$BIN" "$UPDATE_CMD"
  systemctl daemon-reload
  ok "Removed. To delete all data too: rm -rf $HOME_DIR $BROWSER_DIR"
  exit 0
fi

OLD_VERSION="$(installed_version)"
FIRST_INSTALL=0
[ -z "$OLD_VERSION" ] && FIRST_INSTALL=1

echo
if [ "$FIRST_INSTALL" = 1 ]; then
  printf '%sRemote%s: installing\n\n' "$B" "$R"
else
  printf '%sRemote%s %s is installed: updating\n\n' "$B" "$R" "$OLD_VERSION"
fi

# Chromium comes from Debian's packages; Ubuntu only offers it as a snap, which does not work
# in containers. There, web apps use a browser elsewhere (see the web apps guide).
OS_ID="$(. /etc/os-release 2>/dev/null; echo "${ID:-}")"
if [ "$OS_ID" != debian ] && [ "$WEB_APPS" = yes ]; then
  die "The browser for web apps is installed from Debian's packages; this is ${OS_ID:-not Debian}. Run Remote's web apps with a browser container instead (docs/web-apps.md), or use Debian."
fi
[ "$OS_ID" != debian ] && [ -z "$WEB_APPS" ] && WEB_APPS=no

# Web apps: asked once, on a new install. Later: run again with --web-apps.
if [ -z "$WEB_APPS" ]; then
  if browser_installed; then
    WEB_APPS=keep
  elif [ "$FIRST_INSTALL" = 1 ]; then
    note "Web apps open admin pages and dashboards from your network inside Remote."
    note "They need a browser on this machine (about 300 MB of disk, more memory)."
    if ask_yes_no "    Install web apps?" n; then WEB_APPS=yes; else WEB_APPS=no; fi
    echo
  else
    WEB_APPS=no
  fi
fi

# ---------------------------------------------------------------- packages

step "Checking the tools this needs"
need=()
for p in curl ca-certificates tar; do dpkg -s "$p" >/dev/null 2>&1 || need+=("$p"); done
if [ "$WEB_APPS" = yes ] && ! command -v chromium >/dev/null; then need+=(chromium); fi
if [ ${#need[@]} -gt 0 ]; then
  note "Installing: ${need[*]}"
  export DEBIAN_FRONTEND=noninteractive
  apt-get update -qq
  apt-get install -y -qq --no-install-recommends "${need[@]}" >/dev/null
fi
ok "Ready"

# ---------------------------------------------------------------- the program

TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

if [ -n "$LOCAL_BINARY" ]; then
  [ -f "$LOCAL_BINARY" ] || die "No such file: $LOCAL_BINARY"
  cp "$LOCAL_BINARY" "$TMP/remoted"
  chmod 755 "$TMP/remoted"
else
  if [ -z "$WANT_VERSION" ]; then
    step "Looking up the newest version"
    WANT_VERSION="$(curl -fsSL "https://api.github.com/repos/$REPO/releases/latest" | sed -n 's/.*"tag_name": *"v\{0,1\}\([^"]*\)".*/\1/p' | head -n1)"
    [ -n "$WANT_VERSION" ] || die "Could not reach GitHub to find the newest version. Check the internet connection, or use --version."
    ok "$WANT_VERSION"
  fi
  if [ "$WANT_VERSION" = "$OLD_VERSION" ] && [ "$WEB_APPS" != yes ]; then
    ok "Remote $OLD_VERSION is already the newest version. Nothing to do."
    exit 0
  fi
  step "Downloading Remote $WANT_VERSION"
  base="https://github.com/$REPO/releases/download/v$WANT_VERSION"
  curl -fsSL -o "$TMP/$ASSET" "$base/$ASSET" || die "Download failed: $base/$ASSET (does version $WANT_VERSION have a Linux file?)"
  curl -fsSL -o "$TMP/$ASSET.sha256" "$base/$ASSET.sha256" || die "Download of the checksum failed."
  (cd "$TMP" && sha256sum -c "$ASSET.sha256" >/dev/null) || die "The download is damaged (checksum does not match). Try again."
  tar -xzf "$TMP/$ASSET" -C "$TMP" remoted
  ok "Checksum correct"
fi
NEW_VERSION="$(version_of "$TMP/remoted")"
[ -n "$NEW_VERSION" ] || die "This program does not answer --version: it does not run on this system, or it is older than 0.34.0 (install.sh needs 0.34.0 or newer)."

# ---------------------------------------------------------------- user, folders, service

step "Setting up the service"
if ! id remote >/dev/null 2>&1; then
  useradd --system --home-dir "$HOME_DIR" --shell /bin/bash --user-group remote
  ok "Created the system user 'remote'"
fi
mkdir -p "$HOME_DIR"
chown remote:remote "$HOME_DIR"
chmod 750 "$HOME_DIR"

was_running=0
systemctl is-active --quiet "$SERVICE" && was_running=1
[ "$was_running" = 1 ] && systemctl stop "$SERVICE"
install -m 755 "$TMP/remoted" "$BIN"

cat >"/etc/systemd/system/$SERVICE.service" <<EOF
[Unit]
Description=Remote, web gateway for remote access
Documentation=https://github.com/$REPO
After=network-online.target
Wants=network-online.target

[Service]
User=remote
Group=remote
WorkingDirectory=$HOME_DIR
ExecStart=$BIN
Restart=on-failure
RestartSec=3
Environment=RUST_LOG=remoted=info,tower_http=info
NoNewPrivileges=true
PrivateTmp=true
ProtectSystem=full
ProtectKernelTunables=true
ProtectControlGroups=true
RestrictSUIDSGID=true

[Install]
WantedBy=multi-user.target
EOF

# remote-update: fetches the newest version of this script and runs it.
cat >"$UPDATE_CMD" <<EOF
#!/usr/bin/env bash
# Update Remote to the newest version (keeps config and data).
set -euo pipefail
curl -fsSL https://raw.githubusercontent.com/$REPO/main/scripts/install.sh | bash -s -- --yes "\$@"
EOF
chmod 755 "$UPDATE_CMD"
ok "Service '$SERVICE' (starts at boot); update later with: remote-update"

# ---------------------------------------------------------------- web apps

if [ "$WEB_APPS" = yes ]; then
  step "Setting up web apps (browser on $BROWSER_HOST, only reachable from this machine)"
  command -v chromium >/dev/null || die "Chromium could not be installed."
  id remote-browser >/dev/null 2>&1 || useradd --system --home-dir "$BROWSER_DIR" --shell /usr/sbin/nologin --user-group remote-browser
  mkdir -p "$BROWSER_DIR"
  chown remote-browser:remote-browser "$BROWSER_DIR"
  # Chromium's sandbox needs user namespaces, which some containers do not allow.
  sandbox=""
  if ! runuser -u remote-browser -- timeout 30 chromium --headless=new --disable-gpu --user-data-dir="$BROWSER_DIR/probe" --dump-dom about:blank >/dev/null 2>&1; then
    sandbox="--no-sandbox"
    note "Chromium's sandbox is not available here; it runs without it, only for Remote."
  fi
  rm -rf "$BROWSER_DIR/probe"
  cat >"/etc/systemd/system/$BROWSER_SERVICE.service" <<EOF
[Unit]
Description=Headless browser for Remote's web apps
After=network-online.target
Wants=network-online.target
Before=$SERVICE.service

[Service]
User=remote-browser
Group=remote-browser
ExecStart=/usr/bin/chromium --headless=new --remote-debugging-address=127.0.0.1 --remote-debugging-port=${BROWSER_HOST##*:} --user-data-dir=$BROWSER_DIR/profile --no-first-run --disable-gpu --disable-dev-shm-usage $sandbox about:blank
Restart=on-failure
RestartSec=3
NoNewPrivileges=true
PrivateTmp=true

[Install]
WantedBy=multi-user.target
EOF
  systemctl daemon-reload
  systemctl enable --now "$BROWSER_SERVICE" >/dev/null 2>&1
  for _ in $(seq 1 20); do curl -fs "http://$BROWSER_HOST/json/version" >/dev/null 2>&1 && break; sleep 1; done
  curl -fs "http://$BROWSER_HOST/json/version" >/dev/null 2>&1 || die "The browser did not start: journalctl -u $BROWSER_SERVICE"
  (cd "$HOME_DIR" && runuser -u remote -- "$BIN" web-apps on "$BROWSER_HOST" >/dev/null)
  ok "Web apps switched on (Admin > Web apps shows the browser host $BROWSER_HOST)"
fi

# ---------------------------------------------------------------- start

step "Starting Remote $NEW_VERSION"
systemctl daemon-reload
systemctl enable "$SERVICE" >/dev/null 2>&1
systemctl restart "$SERVICE"
port=8088
for _ in $(seq 1 30); do
  if [ -f "$HOME_DIR/config.toml" ]; then
    port="$(sed -n 's/^bind_address *= *"[^"]*:\([0-9]*\)".*/\1/p' "$HOME_DIR/config.toml" | head -n1)"
    port="${port:-8088}"
  fi
  curl -fsk "http://127.0.0.1:$port/api/version" >/dev/null 2>&1 && break
  curl -fsk "https://127.0.0.1:$port/api/version" >/dev/null 2>&1 && break
  sleep 1
done
systemctl is-active --quiet "$SERVICE" || die "Remote did not start. See: journalctl -u $SERVICE"
ok "Running"

# ---------------------------------------------------------------- summary

addr="$(hostname -I 2>/dev/null | awk '{print $1}')"
scheme=http
grep -qE '^mode *= *"(self-signed|files)"' "$HOME_DIR/config.toml" 2>/dev/null && scheme=https
echo
printf '%s%s%s\n' "$B" "Remote $NEW_VERSION is ready." "$R"
[ -n "$OLD_VERSION" ] && [ "$OLD_VERSION" != "$NEW_VERSION" ] && note "Updated from $OLD_VERSION. Reload open browser tabs once."
note "Open:      $B$scheme://${addr:-<this machine>}:$port$R"
cred="$HOME_DIR/data/initial_admin_credentials.txt"
for _ in $(seq 1 10); do [ -f "$cred" ] || [ "$FIRST_INSTALL" = 0 ] && break; sleep 1; done
if [ -f "$cred" ]; then
  pw="$(sed -n 's/^ *Password *: *//p' "$cred" | head -n1)"
  note "Sign in:   ${B}admin${R} / ${B}${pw:-see $cred}${R}  (you choose your own password right away)"
fi
note "Data:      $HOME_DIR (back up the whole folder, including data/secret.key)"
note "Update:    remote-update"
note "Logs:      journalctl -u $SERVICE -f"
if [ "$WEB_APPS" = yes ] || [ "$WEB_APPS" = keep ]; then
  note "Web apps:  on (browser service '$BROWSER_SERVICE')"
else
  note "Web apps:  off. To add them later: remote-update --web-apps"
fi
echo
