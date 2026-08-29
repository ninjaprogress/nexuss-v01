# NEXUS V1 — Your Personal Internet

A static, installable browser app for direct peer-to-peer transfer of files, text, and links.

## What V1 includes

- Room-code based peer discovery
- Shareable invite URL + QR pairing
- Browser-to-browser WebRTC data channels
- File transfer with progress UI
- Text and link transfer
- Connected-device presence + names
- Local transfer history
- IndexedDB storage for received/sent files
- Local vault + download/copy/open actions
- PWA manifest + service worker
- Responsive desktop/mobile UI
- Netlify security headers
- No NEXUS backend or account required

## Networking architecture

```text
Device A browser                 Device B browser
       │                                │
       ├──── peer discovery/signaling ──┤
       │       (Trystero / Nostr)       │
       │                                │
       └══════ WebRTC DataChannel ══════┘
                direct payload
```

Trystero is used only to help browsers discover each other and negotiate WebRTC. Transfer payloads are sent through WebRTC between peers. Extremely restrictive NAT/firewall combinations may require TURN relay support in a future version.

## Run locally

Because this project uses ES modules and a service worker, serve it over HTTP instead of opening `index.html` with `file://`.

### Python

```bash
cd NEXUS-V1
python -m http.server 8080
```

Then open `http://localhost:8080`.

### VS Code

You can also use the Live Server extension.

## Deploy to Netlify

1. Unzip the project.
2. Go to Netlify → Add new project → Deploy manually.
3. Drag the **NEXUS-V1 folder** into the deploy area.
4. Open the generated HTTPS URL on two devices.
5. Enter the same room code or use **Share invite / Show QR**.

No build command is required.

## Test checklist

- Open the site in two browser profiles or two devices.
- Join the same room.
- Verify both devices appear under **Live devices**.
- Send text in both directions.
- Send a small image/PDF in both directions.
- Verify progress reaches 100%.
- Open **Vault** and download the received file.
- Reload; activity and IndexedDB files should remain available locally.
- Test invite URL / QR on a phone.

## V2 directions

- Optional TURN relay for difficult NATs
- Trusted-device pairing and persistent cryptographic identity
- End-to-end room keys with explicit verification UI
- Clipboard auto-sync
- Temporary rooms / expiring shares
- Multi-device personal workspace sync
- Local AI commands and semantic local search
- Screen/camera/audio streams
- Capability routing / compute offloading

## Security note

WebRTC encrypts transport, but V1 room codes should still be treated like private invite secrets. Do not post active room links publicly.
