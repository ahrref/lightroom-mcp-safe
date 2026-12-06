--[[
  Lightroom MCP Safe: lets an AI assistant (through a local MCP server) work in Lightroom Classic 15/16
  with a fixed list of operations, approvals for dangerous and bulk changes, and no code execution.
  MIT License (c) 2026 Ahmed Aref. Not affiliated with or endorsed by Adobe.
]]
return {
  LrSdkVersion = 15.0,
  LrSdkMinimumVersion = 15.0,
  LrToolkitIdentifier = "com.ahrref.lightroom-mcp-safe",
  LrPluginName = "Lightroom MCP Safe",
  LrPluginInfoUrl = "https://github.com/ahrref/lightroom-mcp-safe",
  LrInitPlugin = "Init.lua",
  LrShutdownPlugin = "Shutdown.lua",
  LrForceInitPlugin = true,
  LrPluginInfoProvider = "PluginInfoProvider.lua",
  LrExportMenuItems = {
    { title = "Start accepting AI requests", file = "MenuStart.lua" },
    { title = "Stop accepting AI requests (kill switch)", file = "MenuStop.lua" },
    { title = "AI bridge status...", file = "MenuStatus.lua" },
  },
  LrLibraryMenuItems = {
    { title = "Start accepting AI requests", file = "MenuStart.lua" },
    { title = "Stop accepting AI requests (kill switch)", file = "MenuStop.lua" },
    { title = "AI bridge status...", file = "MenuStatus.lua" },
  },
  VERSION = { major = 1, minor = 0, revision = 10, build = 0 },
}
