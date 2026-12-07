# Changelog

## Unreleased
- The repository is now public. Added CONTRIBUTING.md, issue and pull request templates; security reports go through GitHub private vulnerability reporting.

## 1.0.10 - 2026-12-07
- New opt-in switch `setup --no-remove-approval`: photos_remove_from_catalog runs without the Approve dialog (files on disk are never deleted, at most 500 photos per call). Defaults to asking; undo with `--remove-approval`. Resetting edits and deleting masks still ask.
- Status (lr_status, the plugin status window and setup output) shows the switch.

## 1.0.9 - 2026-12-07
- New opt-in switches for owners who do not want to click Approve for routine work: `setup --no-import-approval` (photos_import runs without the dialog; still limited to allowed media folders) and `setup --no-grant-approval` (folder_grant runs without the dialog; drive roots, the home folder, hidden, system and application-data folders are still refused). Both default to asking. Removing photos from the catalog, resetting edits and deleting masks keep their own approval. Undo with `--import-approval` / `--grant-approval`.
- Status (lr_status, the plugin status window and setup output) shows both switches.

## 1.0.8 - 2026-12-07
- Fix (found while importing real photos on Windows): Lightroom refused to add photos given with forward slashes ("could not be read"); paths are now converted to the native Windows form before import and export.
- photos_import now reports the first errors Lightroom gives instead of only a failure count.
- Verified on the real machine: approval dialogs for folder grants and imports appear and wait for the user.

## 1.0.6 - 2026-12-07
- Lighter polling: instead of 10 parallel tasks polling all ports every few seconds (on Windows each refused loopback connection takes about 2 s), one discovery task tries the ports one after another every 15 s, and only a port with a live server gets its own long-polling task, which ends when the server goes away.

## 1.0.5 - 2026-12-07
- First successful real connection with Lightroom Classic 16.0 on Windows (lr_status ready, catalog_info, develop_get and photo_preview verified on a real catalog).
- Fix (found in that test): photo_info returned empty fields and raw files were reported as non-raw. Lightroom catalog calls yield, and plain `pcall` cannot yield in Lua 5.1; such calls now go through `LrTasks.pcall` and use colon syntax. Tests forbid plain `pcall(function` in operation code and `pcall(obj.method, obj)`.

## 1.0.3 - 2026-12-07
- Fix (found in the real test on Windows): the plugin's JSON encoder used `%d`, which Lightroom's Lua on Windows formats through a 32-bit C long, so millisecond timestamps overflowed and every poll looked stale. Integers are now written with `%.0f`. A test forbids `%d`/`%i` in the plugin and checks large integers.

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
