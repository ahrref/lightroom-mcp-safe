-- Status section at the top of File > Plug-in Manager.
local status = require "Status"

return {
  sectionsForTopOfDialog = function(f, _)
    return {
      {
        title = "Lightroom MCP Safe",
        f:static_text { title = status(), fill_horizontal = 1, height_in_lines = 10 },
        f:static_text { title = "Start/stop: File > Plug-in Extras > Start / Stop accepting AI requests." },
      },
    }
  end,
}
