-- Runs when Lightroom loads the plugin. Accepting requests always starts OFF.
local Core = require "Core"
require "OpsCatalog"
require "OpsOrganize"
require "OpsDevelop"
require "OpsExport"
local Bridge = require "Bridge"

Core.setAccept(false)
Core.running = true
if not Core.started then
  Core.started = true
  Bridge.start()
end
