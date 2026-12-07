# Contributing

Thanks for helping improve lightroom-mcp-safe. Contributions in English or Arabic are welcome.

## Before you start
- Open an issue first for anything larger than a small fix, so we can agree on the approach.
- Security problems: do **not** open a public issue. Use the Security tab → Report a vulnerability (see SECURITY.md).

## Development
Requirements: Node.js 22+, Lua 5.1 (for the plugin tests), and Lightroom Classic 15 or 16 for manual testing.

```bash
npm ci
npm run check   # typecheck, lint, tests, build
```

`npm run check` must pass. CI runs the same checks plus a secret scan on every push and pull request.

## Rules that keep the project safe
These are enforced by tests (`test/contract.test.ts`) and will fail CI if broken:
- Every MCP tool maps to one registered plugin operation with the same level (`read`, `write`, `danger`).
- The plugin never uses `loadstring`, `load`, `dofile`, `loadfile`, `setfenv`, `debug`, `os.execute`, `io.popen`, `io.open`, `LrTasks.execute`, `LrShell` or `LrSocket`.
- Develop settings go through the allowlist, which must match between server and plugin.
- Inside Lightroom use `LrTasks.pcall`, never plain `pcall`, around code that can yield.
- Use `%.0f`, not `%d`, for large integers in `string.format` (Windows Lua is 32-bit there).
- Paths are checked in the server and again in the plugin. New file access must stay inside allowed folders.
- New `danger` operations must ask for Approve by default.

## Adding a tool
1. Add the operation in the right `Ops*.lua` file with `reg("area.name", level, fn)`.
2. Add the MCP tool in `src/server/tools/*.ts` with a zod schema and the same `op` and `level`.
3. Add tests (vitest for the server, `test/lua/unit.lua` or the e2e harness for the plugin).
4. Add a line to CHANGELOG.md.

## Pull requests
- One topic per pull request, with a short description of what and why.
- Do not commit secrets, catalogs, photos, logs or files from your own machine.
- By contributing you agree your work is released under the MIT license of this project.
