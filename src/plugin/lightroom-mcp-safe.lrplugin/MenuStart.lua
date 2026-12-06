local LrDialogs = import "LrDialogs"
local Core = require "Core"
Core.loadSecret()
if not Core.secret then
  LrDialogs.message("Lightroom MCP Safe", "The pairing key was not found. Run the installer (windows\\install.ps1) first, then try again.", "warning")
else
  Core.setAccept(true)
  LrDialogs.showBezel("AI requests: ON")
end
