-- Human-readable status shared by the menu and the Plug-in Manager.
local Core = require "Core"
local Bridge = require "Bridge"
local Crypto = require "Crypto"

return function()
  local lines = {}
  lines[#lines + 1] = "Accepting AI requests: " .. (Core.accepting() and "ON" or "OFF")
  lines[#lines + 1] = "Connected MCP servers: " .. Bridge.connectedCount()
  lines[#lines + 1] = "Pairing key: " .. (Core.secret and "found" or "missing (run the installer)")
  lines[#lines + 1] = "Ports polled: 127.0.0.1:" .. Core.basePort .. "-" .. (Core.basePort + Bridge.PORT_COUNT - 1)
  lines[#lines + 1] = "Approval for dangerous operations: " .. (Core.config.approvalForDanger and "on" or "off")
  lines[#lines + 1] = "Approval for imports: " .. ((Core.config.approvalForDanger and Core.config.approvalForImport) and "on" or "off")
  lines[#lines + 1] = "Approval for removing from catalog: " .. ((Core.config.approvalForDanger and Core.config.approvalForRemove) and "on" or "off")
  lines[#lines + 1] = "Approval for folder grants: " .. (Core.config.approvalForGrants and "on" or "off")
  lines[#lines + 1] = "Approval above " .. Core.config.bulkApprovalThreshold .. " photos: on"
  lines[#lines + 1] = "Signature engine: " .. (Crypto.native and "Lightroom native" or "built-in")
  lines[#lines + 1] = "Plugin version: " .. Core.VERSION
  if Core.lastError then lines[#lines + 1] = "Last problem: " .. Core.lastError end
  return table.concat(lines, "\n")
end
