# Self-Hosted TURN Server (`coturn`) Setup Guide

> **Why TURN matters:** STUN alone works for most home Wi-Fi networks, but roughly 10–20% of corporate networks, strict firewalls, and symmetric NATs block direct peer-to-peer UDP packets. A **TURN** relay guarantees calls connect reliably by forwarding encrypted DTLS-SRTP packets when direct P2P fails.

---

## 1. Prerequisites

- A Linux VPS (e.g., Ubuntu 22.04/24.04) with a **public IPv4 address**.
- A domain name pointing to that server (e.g., `turn.example.com`) for **TURNS (TLS on port 443)**.
- Open firewall ports:
  - `3478/udp` and `3478/tcp` — STUN / TURN
  - `5349/tcp` (or `443/tcp`) — TURNS (TLS-encrypted relay through strict firewalls)
  - `49152–65535/udp` — media relay port range

---

## 2. Install `coturn` (Ubuntu / Debian)

```bash
sudo apt update && sudo apt install -y coturn
```

Enable the daemon in `/etc/default/coturn`:

```ini
TURNSERVER_ENABLED=1
```

---

## 3. Minimal `/etc/turnserver.conf`

Generate a strong static credential (or long-term secret for ephemeral REST credentials in production):

```ini
listening-port=3478
tls-listening-port=5349
fingerprint
lt-cred-mech

# Replace with your realm/domain and public IP
realm=turn.example.com
external-ip=YOUR_PUBLIC_SERVER_IP

# Static user for initial testing (rotate regularly or switch to use-auth-secret)
user=canopyuser:REPLACE_WITH_STRONG_RANDOM_PASSWORD

# TLS certificate (e.g., from Let's Encrypt / certbot)
cert=/etc/letsencrypt/live/turn.example.com/fullchain.pem
pkey=/etc/letsencrypt/live/turn.example.com/privkey.pem

# Relay port range & security hardening
min-port=49152
max-port=65535
no-multicast-peers
no-loopback-peers
denied-peer-ip=10.0.0.0-10.255.255.255
denied-peer-ip=192.168.0.0-192.168.255.255
denied-peer-ip=172.16.0.0-172.31.255.255
```

> **Production tip:** Instead of a static `user=` password, enable `use-auth-secret` + `static-auth-secret=<secret>` in `coturn` and have `/api/config/ice` mint short-lived HMAC-SHA1 credentials (TTL ~1 hour).

Start and enable the service:

```bash
sudo systemctl enable --now coturn
sudo systemctl status coturn
```

---

## 4. Wire Into Meeting Point (`.env`)

Never hardcode TURN credentials in client source code. Configure them in the server's `.env` file:

```env
STUN_URLS=stun:stun.l.google.com:19302,stun:turn.example.com:3478
TURN_URLS=turn:turn.example.com:3478?transport=udp,turn:turn.example.com:3478?transport=tcp,turns:turn.example.com:5349?transport=tcp
TURN_USERNAME=canopyuser
TURN_CREDENTIAL=REPLACE_WITH_STRONG_RANDOM_PASSWORD
```

Restart the backend — `GET /api/config/ice` automatically delivers these credentials to authenticated clients.

---

## 5. Verify Your TURN Server

1. Open Chrome/Firefox and visit the official WebRTC **Trickle ICE** tester: `https://webrtc.github.io/samples/src/content/peerconnection/trickle-ice/`.
2. Add your `turn:` URL, username, and credential, then click **Gather candidates**.
3. Confirm a candidate of type **`relay`** appears in the results table.
4. For deep debugging inside a live call, inspect `chrome://webrtc-internals`.
