#!/usr/bin/env bash
# Remote in a Proxmox container: run this in the Proxmox host's shell (as root).
#
#   bash -c "$(curl -fsSL https://raw.githubusercontent.com/Woofson/remote/main/scripts/proxmox-lxc.sh)"
#
# It asks a few questions (Enter takes the default), shows a summary, then creates an
# unprivileged Debian container, installs Remote in it with install.sh and tells you where to
# open it. Run it again to update a container made with it.
#
# Options: --yes (take every default, no questions), --dry-run (show what would be done).

set -euo pipefail

REPO="Woofson/remote"
INSTALL_URL="https://raw.githubusercontent.com/$REPO/main/scripts/install.sh"
TAG="remote"
ASSUME_YES=0
DRY_RUN=0

for a in "$@"; do
  case "$a" in
    --yes|-y) ASSUME_YES=1 ;;
    --dry-run) DRY_RUN=1 ;;
    -h|--help) sed -n '2,12p' "$0" 2>/dev/null || true; exit 0 ;;
    *) echo "Unknown option: $a" >&2; exit 1 ;;
  esac
done

if [ -t 1 ]; then
  B=$'\e[1m'; DIM=$'\e[2m'; AMBER=$'\e[33m'; GREEN=$'\e[32m'; RED=$'\e[31m'; R=$'\e[0m'
else
  B=""; DIM=""; AMBER=""; GREEN=""; RED=""; R=""
fi
step() { printf '%s==>%s %s\n' "$AMBER" "$R" "$*"; }
ok()   { printf '    %s%s%s\n' "$GREEN" "$*" "$R"; }
note() { printf '    %s\n' "$*"; }
die()  { printf '%sError:%s %s\n' "$RED" "$R" "$*" >&2; exit 1; }
run()  { if [ "$DRY_RUN" = 1 ]; then printf '    %s$ %s%s\n' "$DIM" "$*" "$R" >&2; else "$@"; fi; }

# ask "Question" default -> answer (Enter takes the default)
ask() {
  local q="$1" def="$2" ans
  if [ "$ASSUME_YES" = 1 ]; then echo "$def"; return; fi
  printf '  %s %s[%s]%s: ' "$q" "$DIM" "$def" "$R" >/dev/tty
  read -r ans </dev/tty || ans=""
  echo "${ans:-$def}"
}
ask_yes_no() {
  local q="$1" def="$2" hint ans
  if [ "$ASSUME_YES" = 1 ]; then [ "$def" = y ]; return; fi
  [ "$def" = y ] && hint="Y/n" || hint="y/N"
  printf '  %s %s[%s]%s: ' "$q" "$DIM" "$hint" "$R" >/dev/tty
  read -r ans </dev/tty || ans=""
  case "${ans:-$def}" in [Yy]*) return 0 ;; *) return 1 ;; esac
}

# ---------------------------------------------------------------- checks

[ "$(id -u)" = 0 ] || die "Run this as root in the Proxmox host's shell."
for c in pct pveam pvesm pvesh; do command -v "$c" >/dev/null || die "This is not a Proxmox host ('$c' is missing). On a Debian or Ubuntu machine, use install.sh instead."; done

echo
printf '%sRemote%s in a Proxmox container\n\n' "$B" "$R"

# ---------------------------------------------------------------- update an existing one?

existing="$(pct list 2>/dev/null | awk 'NR>1 {print $1}' | while read -r id; do
  pct config "$id" 2>/dev/null | grep -qE "^tags:.*\b$TAG\b" && echo "$id"
done | tr '\n' ' ' || true)"
if [ -n "${existing// /}" ]; then
  note "Containers made with this script: $existing"
  if ask_yes_no "Update one of them instead of creating a new one?" y; then
    first="${existing%% *}"
    id="$(ask "Which container ID?" "$first")"
    pct status "$id" | grep -q running || run pct start "$id"
    step "Updating Remote in container $id"
    run pct exec "$id" -- env LANG=C.UTF-8 LC_ALL=C.UTF-8 bash -c "command -v remote-update >/dev/null && remote-update || (curl -fsSL $INSTALL_URL | bash -s -- --yes)"
    exit 0
  fi
  echo
fi

# ---------------------------------------------------------------- questions

next_id="$(pvesh get /cluster/nextid 2>/dev/null || echo 100)"
storages="$(pvesm status --content rootdir 2>/dev/null | awk 'NR>1 && $3=="active" {print $1}' | tr '\n' ' ')"
tmpl_storages="$(pvesm status --content vztmpl 2>/dev/null | awk 'NR>1 && $3=="active" {print $1}' | tr '\n' ' ')"
bridges="$(ip -o link show type bridge 2>/dev/null | awk -F': ' '{print $2}' | cut -d@ -f1 | tr '\n' ' ' || true)"
[ -n "${storages// /}" ] || die "No storage for containers found (pvesm status --content rootdir)."
[ -n "${tmpl_storages// /}" ] || die "No storage for templates found (pvesm status --content vztmpl)."
[ -n "${bridges// /}" ] || bridges="vmbr0"
# Proxmox's own bridges (vmbr0, ...) first.
bridges="$(printf '%s\n' $bridges | sort -t r -k2 | awk '/^vmbr/ {print; next} {rest = rest $0 " "} END {printf "%s", rest}' | tr '\n' ' ')"

echo "${B}Web apps${R} open admin pages and dashboards from your network inside Remote."
echo "They add a browser to the container (about 300 MB of disk and more memory)."
if ask_yes_no "Include web apps?" n; then WEB=yes; else WEB=no; fi
echo
if [ "$WEB" = yes ]; then def_mem=2048; def_disk=6; else def_mem=1024; def_disk=4; fi

echo "${B}Container${R} (Enter takes the value in brackets)"
CTID="$(ask "Container ID" "$next_id")"
HOSTNAME_="$(ask "Name" "remote")"
CORES="$(ask "CPU cores" "1")"
MEMORY="$(ask "Memory in MB" "$def_mem")"
DISK="$(ask "Disk in GB" "$def_disk")"
STORAGE="$(ask "Storage for the disk (${storages% })" "${storages%% *}")"
TSTORAGE="$(ask "Storage for the template (${tmpl_storages% })" "${tmpl_storages%% *}")"
BRIDGE="$(ask "Network bridge (${bridges% })" "${bridges%% *}")"
IPCONF="$(ask "Address: dhcp, or a fixed one like 192.168.1.50/24" "dhcp")"
GATEWAY=""
if [ "$IPCONF" != dhcp ]; then
  GATEWAY="$(ask "Gateway" "$(ip route | awk '/^default/ {print $3; exit}')")"
fi

# Check the answers before anything is made.
[[ "$CTID" =~ ^[0-9]+$ ]] || die "The container ID must be a number."
pct status "$CTID" >/dev/null 2>&1 && die "Container $CTID already exists. Choose another ID."
[[ "$CORES" =~ ^[0-9]+$ && "$MEMORY" =~ ^[0-9]+$ && "$DISK" =~ ^[0-9]+$ ]] || die "Cores, memory and disk must be numbers."
[[ "$HOSTNAME_" =~ ^[a-zA-Z0-9][a-zA-Z0-9-]*$ ]] || die "The name may contain letters, digits and dashes."
if [ "$IPCONF" != dhcp ]; then
  [[ "$IPCONF" =~ ^[0-9.]+/[0-9]+$ ]] || die "A fixed address looks like 192.168.1.50/24."
  NET="name=eth0,bridge=$BRIDGE,ip=$IPCONF${GATEWAY:+,gw=$GATEWAY}"
else
  NET="name=eth0,bridge=$BRIDGE,ip=dhcp"
fi

echo
echo "${B}Summary${R}"
note "Container $CTID '$HOSTNAME_': $CORES core(s), $MEMORY MB memory, $DISK GB disk on $STORAGE"
note "Network: $BRIDGE, $IPCONF${GATEWAY:+ (gateway $GATEWAY)}"
note "Debian, unprivileged, starts with the host"
note "Remote: newest version; web apps: $WEB"
echo
ask_yes_no "Create it?" y || { echo "Nothing was changed."; exit 0; }
echo

# ---------------------------------------------------------------- template

step "Finding the Debian template"
run pveam update >/dev/null 2>&1 || true
# Only templates for this host's processor (Proxmox also lists arm64 ones).
ARCH="$(dpkg --print-architecture 2>/dev/null || echo amd64)"
TEMPLATE="$(pveam available --section system 2>/dev/null | awk '{print $2}' | grep -E "^debian-1[3-9]-standard_.*_${ARCH}\." | sort -V | tail -n1 || true)"
[ -n "$TEMPLATE" ] || TEMPLATE="$(pveam available --section system 2>/dev/null | awk '{print $2}' | grep -E "^debian-12-standard_.*_${ARCH}\." | sort -V | tail -n1 || true)"
[ -n "$TEMPLATE" ] || die "No Debian template for $ARCH found (pveam available --section system)."
if ! pveam list "$TSTORAGE" 2>/dev/null | grep -q "$TEMPLATE"; then
  note "Downloading $TEMPLATE"
  run pveam download "$TSTORAGE" "$TEMPLATE" >/dev/null
fi
ok "$TEMPLATE"

# ---------------------------------------------------------------- container

step "Creating container $CTID"
run pct create "$CTID" "$TSTORAGE:vztmpl/$TEMPLATE" \
  --hostname "$HOSTNAME_" --cores "$CORES" --memory "$MEMORY" --swap 512 \
  --rootfs "$STORAGE:$DISK" --net0 "$NET" \
  --unprivileged 1 --features nesting=1 --onboot 1 --ostype debian \
  --tags "$TAG" --description "Remote: web gateway for remote access. Update: pct exec $CTID -- remote-update" >/dev/null
run pct start "$CTID" || die "Container $CTID was created but does not start. See: pct start $CTID --debug, or journalctl. Remove it with: pct destroy $CTID"
ok "Started"

step "Waiting for the network"
if [ "$DRY_RUN" = 0 ]; then
  for _ in $(seq 1 60); do
    pct exec "$CTID" -- getent hosts github.com >/dev/null 2>&1 && break
    sleep 2
  done
  pct exec "$CTID" -- getent hosts github.com >/dev/null 2>&1 || die "Container $CTID has no internet connection. Check the bridge and the address, then run: pct exec $CTID -- bash -c \"curl -fsSL $INSTALL_URL | bash\""
fi
ok "Online"

# ---------------------------------------------------------------- Remote

step "Installing Remote in the container"
run pct exec "$CTID" -- env LANG=C.UTF-8 LC_ALL=C.UTF-8 bash -c "apt-get update -qq && DEBIAN_FRONTEND=noninteractive apt-get install -y -qq curl ca-certificates >/dev/null"
if [ "$WEB" = yes ]; then flag="--web-apps"; else flag="--no-web-apps"; fi
run pct exec "$CTID" -- env LANG=C.UTF-8 LC_ALL=C.UTF-8 bash -c "curl -fsSL $INSTALL_URL | bash -s -- --yes $flag"

if [ "$DRY_RUN" = 1 ]; then echo; echo "Dry run: nothing was changed."; exit 0; fi

addr="$(pct exec "$CTID" -- hostname -I 2>/dev/null | awk '{print $1}')"
pw="$(pct exec "$CTID" -- sed -n 's/^ *Password *: *//p' /opt/remote/data/initial_admin_credentials.txt 2>/dev/null | head -n1 || true)"
echo
printf '%sRemote is ready in container %s.%s\n' "$B" "$CTID" "$R"
note "Open:      ${B}http://${addr:-<container address>}:8088${R}"
[ -n "$pw" ] && note "Sign in:   ${B}admin${R} / ${B}$pw${R}  (you choose your own password right away)"
note "Update:    pct exec $CTID -- remote-update   (or run this script again)"
note "Shell:     pct enter $CTID"
note "Backups:   back up container $CTID in Proxmox, or /opt/remote inside it"
echo
