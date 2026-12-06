-- Stops polling when Lightroom unloads the plugin.
local Core = require "Core"
Core.setAccept(false)
Core.running = false
Core.started = false
