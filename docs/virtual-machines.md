# Virtual machines on Proxmox

Remote can show whether the virtual machine behind a connection is running, start it when someone connects, and lets admins (and users they allow) start, shut down, reboot or force stop it from the connections list. Every power action is written to the activity log.

## 1. Make an API token in Proxmox

Remote only needs to see virtual machines and switch their power. Give it nothing more:

1. **Datacenter > Permissions > Roles**: create a role, for example `RemoteVM`, with the privileges `VM.Audit` and `VM.PowerMgmt`.
2. **Datacenter > Permissions > Users**: add a user for Remote, for example `remote` in the realm `pve` (Proxmox VE authentication server). It needs no password.
3. **Datacenter > Permissions > API Tokens**: add a token for that user, for example `remote`, with **privilege separation** on. Copy the secret: Proxmox shows it only once.
4. **Datacenter > Permissions > Add > API Token Permission** and **User Permission**: give the role on the path `/vms`, once to the user and once to the token. With privilege separation the token only gets what both have.

To let Remote see only some machines, use a resource pool (`/pool/<name>`) or single machines (`/vms/100`) instead of `/vms`.

The same can be done in a shell on the Proxmox host:

```sh
pveum role add RemoteVM --privs "VM.Audit,VM.PowerMgmt"
pveum user add remote@pve --comment "Remote"
pveum user token add remote@pve remote --privsep 1
pveum acl modify /vms --roles RemoteVM --users remote@pve
pveum acl modify /vms --roles RemoteVM --tokens 'remote@pve!remote'
```

## 2. Add the server in Remote

**Admin > Virtual machines > Add Proxmox server**: a name, the address (port 8006 unless you give another one), the token ID (`remote@pve!remote`) and the secret. The secret is stored encrypted with the server's secret key and is never sent back to the browser.

Press **Test**. It checks the connection, the token, both privileges and how many machines the token can see.

### Self-made certificates

Proxmox comes with a certificate it made itself, which browsers and Remote do not trust on their own. The test then shows the certificate's SHA-256 fingerprint. Compare it with the one in Proxmox (the node > **System > Certificates**, `pve-ssl.pem`) and press **Trust this certificate**. From then on Remote talks to this server only while it shows exactly that certificate; the API token is never sent before the certificate checks out. When you renew the certificate, test again and trust the new one.

A server with a certificate from a public certificate authority needs nothing extra.

## 3. Link a connection to its virtual machine

In the connection editor (**General** tab), choose the Proxmox server and the virtual machine under **Virtual machine**. Only admins can set or change this link.

The connections list then shows **Running**, **Stopped** or **Paused** next to the address, refreshed every 15 seconds while the list is open. Admins, and users allowed to (see below), get a power button with:

- **Start**: starts the machine, or resumes it when it is paused.
- **Shut down**: asks the guest to shut down, like a short press on the power button. Windows and most Linux systems do this on their own; installing the QEMU guest agent in the machine makes it more reliable.
- **Reboot**: restarts the guest the same way.
- **Force stop**: switches the machine off at once, like pulling the plug. Unsaved work is lost.

### Letting users start and stop their own machine

In the connection editor's **Access** tab, tick **Power** on a user's or group's assignment. They then get the same power button on the connection as admins, and every action is written to the activity log under their name. Only admins can give this permission; it is off unless ticked. A user without it who tries anyway is refused, and the attempt is logged.

### Starting the machine when someone connects

With **Start it when someone connects** ticked (the default), connecting to a machine that is off starts it first, and a paused machine is resumed. The session shows "Starting…" and connects as soon as the machine answers, waiting up to the time you set (180 seconds unless you choose otherwise). Anyone who may use the connection can start the machine this way; the start is written to the activity log under their name. If Proxmox cannot be reached, Remote simply tries to connect.

A connection linked to a virtual machine uses this instead of Wake-on-LAN.

Removing a Proxmox server keeps the connections working; they just no longer show the power state.
