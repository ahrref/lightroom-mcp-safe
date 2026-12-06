# Changelog

## 1.0.2 - 2026-12-06
- Fix (found in the real test on Windows): the server refused the plugin's signatures. The HMAC key is now the 64-character hex pairing code as text on both sides (same 256-bit strength), so Lightroom's native HMAC, which takes a text key, matches. The native self-test now uses a key shaped like the real one.
- Clock difference handling: after a valid signature, a stale timestamp gets the server's time back so the plugin corrects its clock (e.g. Lightroom reporting local time); it no longer counts towards the lockout. Wrong keys still get nothing.
- Refusals carry a short reason (signature / stale / malformed) shown in the plugin status.

## 1.0.1 - 2026-12-06
- Fix (found in the first real test on Windows): the plugin now finds the pairing key. Lightroom's "appData" path is Lightroom's own folder, so the plugin also checks its parent folders and the per-OS default (%APPDATA% on Windows, Application Support on macOS).
- Fix: develop_tone_curve's input schema used tuple items, which the Claude API rejects; points are now plain [input, output] arrays. A contract test checks every tool schema for this.

## 1.0.0 - 2026-12-06
- First release: MCP server and Lightroom Classic 15/16 plugin.
- 56 tools: catalog and search, organizing (ratings, flags, labels, IPTC, keywords, collections, smart collections, virtual copies, import), every Develop panel, crop, profiles, auto tone/WB, sync settings, presets, snapshots, on-device AI and range masks with local adjustments, export, previews, folder grants, batch, status and a 13-topic guide.
- Security: HMAC-signed loopback polling with nonces and lockout, no code execution, kill switch off at every start, approvals for dangerous/bulk operations and folder grants, folder allowlists checked twice, scrubbed errors, redacted local audit log, no network beyond loopback.
- Windows installer (no admin rights): installs the plugin into Lightroom's Modules folder and registers the server in Claude Desktop.
