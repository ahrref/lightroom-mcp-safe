# Changelog

## 1.0.0 - 2026-12-06
- First release: MCP server and Lightroom Classic 15/16 plugin.
- 56 tools: catalog and search, organizing (ratings, flags, labels, IPTC, keywords, collections, smart collections, virtual copies, import), every Develop panel, crop, profiles, auto tone/WB, sync settings, presets, snapshots, on-device AI and range masks with local adjustments, export, previews, folder grants, batch, status and a 13-topic guide.
- Security: HMAC-signed loopback polling with nonces and lockout, no code execution, kill switch off at every start, approvals for dangerous/bulk operations and folder grants, folder allowlists checked twice, scrubbed errors, redacted local audit log, no network beyond loopback.
- Windows installer (no admin rights): installs the plugin into Lightroom's Modules folder and registers the server in Claude Desktop.
