import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { createServer, SERVER_VERSION } from "./app.js";
import { BridgeServer } from "./bridge.js";
import { ensureHome, homePaths, readConfig } from "./home.js";

async function main(): Promise<void> {
  const home = homePaths();
  ensureHome(home);
  const log = (m: string) => process.stderr.write(`[lightroom-mcp-safe] ${m}\n`);
  const bridge = new BridgeServer(home, log);
  try {
    await bridge.start(readConfig(home).port);
  } catch (e) {
    // Stay up so the MCP client still gets lr_status/lr_guide and a clear explanation.
    log(String((e as Error)?.message ?? e));
  }
  const server = createServer({ home, bridge });
  await server.connect(new StdioServerTransport());
  // stdout is the MCP channel; diagnostics go to stderr only.
  log(bridge.port ? `${SERVER_VERSION} running; waiting for the Lightroom plugin on 127.0.0.1:${bridge.port}` : `${SERVER_VERSION} running without a Lightroom port`);
  const shutdown = () => void bridge.stop().finally(() => process.exit(0));
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
  process.stdin.on("close", shutdown);
}

main().catch((e: unknown) => {
  const msg = String((e as Error)?.message ?? e);
  process.stderr.write(`Fatal: ${msg}\n`);
  process.exit(1);
});
