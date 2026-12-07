# Security

## Threat model

| Threat | Mitigation |
|---|---|
| Another process on the machine sends commands to Lightroom through this bridge | The server listens on 127.0.0.1 only. Every poll, answer and result is an envelope signed with HMAC-SHA256 over a 256-bit pairing key (`kind + "\n" + body`, distinct kinds per direction). Polls carry a fresh nonce and timestamp; the server rejects replays and clock skew over 2 minutes; answers echo the poll's nonce so the plugin rejects replayed or foreign answers. Five failed attempts per minute lock the endpoint for a minute. Requests with an `Origin` header (browsers) are refused. |
| A fake server on the plugin's port | The plugin verifies the server's signature with the same key before acting on any answer; without the key no request can be injected. |
| Code execution inside Lightroom | The plugin has no `loadstring`, `load`, `dofile`, `loadfile`, `setfenv`, `debug`, `os.execute`, `io.popen`, `io.open`, `LrTasks.execute`, `LrShell` or `LrSocket` (enforced by tests and CI). Requests can only name a registered operation; arguments are validated in the server (zod) and again in the plugin (develop settings allowlist with ranges, path checks). |
| Request/level spoofing | The plugin refuses requests whose level differs from the registered operation's level, expired requests (checked before and after approval) and anything while "accept requests" is off. |
| AI client misled by catalog content (prompt injection) | All results are wrapped with a notice that titles, captions, keywords, names and metadata are untrusted data. |
| Destructive or costly actions | `danger` operations (import, remove from catalog, reset develop, delete masks) and folder grants wait for Approve in a Lightroom dialog (the owner can switch the dialog off for imports and for folder grants separately, see setup); writes touching more photos than `bulkApprovalThreshold` (default 50) ask too; optional approval for every write. Every catalog change is one named History step; bulk develop changes create a snapshot first. Files are never deleted; exports use "rename" collision handling and never overwrite. |
| Reading or writing arbitrary files | Imports are limited to `media` folders and exports to `output` folders, after resolving `..`, `~` and symlinks in the server and re-checked (prefix with separator, no `..`) in the plugin. Extra folders only through `folder_grant`, which asks unless the owner switched it off with `setup --no-grant-approval`; drive roots, the home folder, hidden, system and application-data folders are refused first. |
| Information leaks | Error messages are scrubbed of paths and Lua file/line prefixes; the key is filtered from every result and never logged (tested); exports remove GPS and face data by default; the audit log is local and redacted; the plugin's only network call is `LrHttp.post` to `http://127.0.0.1:<port>`; no telemetry. |
| Installer abuse | The installer never elevates privileges, never downloads anything, passes arguments without shell interpolation and backs up client configs before editing them. |
| Vulnerable dependencies | Two runtime dependencies (MCP SDK, zod); `npm audit` and gitleaks secret scanning in CI on every push. |

## Residual risks
- Malware running as the same OS user can read the pairing key from `%APPDATA%\lr-mcp-safe`. It still cannot run code through the plugin, only the listed operations, and dangerous ones still need Approve.
- The bridge uses plain HTTP on the loopback interface (authenticated, not encrypted). Other local users of the same machine cannot forge requests without the key, but a process with administrator rights could observe loopback traffic.
- Lightroom SDK limitations: radial/linear masks are created at Lightroom's default position; masks and auto settings need the photo to be visible in the current source; `LrSelection.removeFromCatalog` may show Lightroom's own confirmation.
- The plugin cannot be exercised by automated tests inside Lightroom; the Lua code is tested under Lua 5.1 with mocked SDK modules. See `docs/LR-TEST-CHECKLIST.md` for the manual checks.

## Reporting
Report vulnerabilities privately through GitHub: the repository's **Security** tab → **Report a vulnerability** (private vulnerability reporting). Do not open public issues for security problems.
