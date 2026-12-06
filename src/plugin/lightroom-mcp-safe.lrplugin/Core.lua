--[[
  Core of the Lightroom MCP Safe plugin: operation registry, levels, approvals, path checks and photo lookup.
  Security rules enforced here (independently of the server):
    * only operations registered with registerOp can run, and the request's level must match the registered level;
    * nothing runs while "accept requests" is off (it is switched off every time Lightroom starts);
    * expired requests never run (checked before and after approval);
    * danger-level operations and folder grants need Approve in a Lightroom dialog; bulk writes too;
    * import/export paths must lie inside the allowed folders the server sent.
  There is deliberately no way to run code: no loadstring, dofile, shell or LrTasks.execute anywhere in the plugin.
]]

local LrApplication = import "LrApplication"
local LrDialogs = import "LrDialogs"
local LrTasks = import "LrTasks"
local LrDate = import "LrDate"
local LrPathUtils = import "LrPathUtils"
local LrFileUtils = import "LrFileUtils"
local LrApplicationView = import "LrApplicationView"
local LrPrefs = import "LrPrefs"

local Json = require "Json"

local Core = {
  VERSION = "1.0.10",
  ops = {},
  accept = false,
  pending = 0,
  running = true,
  busy = false,
  secret = nil,
  basePort = 47851,
  lastError = nil,
  connectedPorts = {},
  config = {
    approvalForWrites = false,
    approvalForDanger = true,
    approvalForImport = true,
    approvalForGrants = true,
    approvalForRemove = true,
    bulkApprovalThreshold = 50,
    previewMaxPx = 1024,
    roots = { media = {}, output = {} },
  },
}

Core.isWindows = (WIN_ENV == true)

-- The on/off switch lives in the plugin's preferences so that menu scripts and the polling tasks always see the
-- same value, whatever Lua environment each script runs in. Init.lua turns it off at every Lightroom start.
function Core.setAccept(on)
  LrPrefs.prefsForPlugin().acceptRequests = (on == true)
  Core.accept = (on == true)
end

function Core.accepting()
  return LrPrefs.prefsForPlugin().acceptRequests == true
end

-- ---- time ------------------------------------------------------------------------

Core.clockOffset = 0

--- Unix epoch milliseconds (LrDate counts seconds since 2001-01-01), corrected by the offset the server reported.
function Core.rawNowMs()
  return math.floor((LrDate.currentTime() + 978307200) * 1000)
end

function Core.nowMs()
  return Core.rawNowMs() + Core.clockOffset
end

-- ---- errors ----------------------------------------------------------------------

function Core.fail(code, message)
  error({ code = code, message = message }, 0)
end

--- Plain message without file names, line numbers or absolute paths.
function Core.scrub(msg)
  msg = tostring(msg or "")
  msg = msg:gsub("^[^\n]-%.lua:%d+: ", "")
  msg = msg:gsub("%a:[\\/][^%s\"']*[\\/]([^%s\"'\\/]+)", "%1")
  msg = msg:gsub("/[^%s\"']*/([^%s\"'/]+)", "%1")
  if #msg > 500 then msg = msg:sub(1, 500) .. "..." end
  return msg
end

-- ---- secret and settings file ----------------------------------------------------------

--- Candidate locations of the server's private folder "lr-mcp-safe". Lightroom's "appData" is Lightroom's own
--- folder (for example %APPDATA%\Adobe\Lightroom), so its parents are checked too, then the per-OS default.
function Core.homeCandidates()
  local list, seen = {}, {}
  local function add(dir)
    if type(dir) == "string" and dir ~= "" and not seen[dir] then
      seen[dir] = true
      list[#list + 1] = LrPathUtils.child(dir, "lr-mcp-safe")
    end
  end
  local okA, appData = pcall(LrPathUtils.getStandardFilePath, "appData")
  if okA and appData then
    local dir = appData
    for _ = 1, 4 do
      add(dir)
      local parent = LrPathUtils.parent(dir)
      if not parent or parent == dir then break end
      dir = parent
    end
  end
  local okH, home = pcall(LrPathUtils.getStandardFilePath, "home")
  if okH and home then
    if Core.isWindows then
      add(LrPathUtils.child(LrPathUtils.child(home, "AppData"), "Roaming"))
    else
      add(LrPathUtils.child(LrPathUtils.child(home, "Library"), "Application Support"))
    end
  end
  return list
end

function Core.homeDir()
  for _, dir in ipairs(Core.homeCandidates()) do
    if LrFileUtils.exists(LrPathUtils.child(dir, "secret.key")) then return dir end
  end
  return nil
end

--- Reads the pairing key written by the server's setup into the private folder of the same user.
function Core.loadSecret()
  local home = Core.homeDir()
  if not home then
    Core.secret = nil
    return false
  end
  local raw = LrFileUtils.readFile(LrPathUtils.child(home, "secret.key")) or ""
  raw = raw:gsub("%s", "")
  if raw:match("^%x+$") and #raw == 64 then
    Core.secret = raw:lower()
  else
    Core.secret = nil
  end
  local cfgPath = LrPathUtils.child(home, "config.json")
  if LrFileUtils.exists(cfgPath) then
    local ok, cfg = pcall(Json.decode, LrFileUtils.readFile(cfgPath) or "", 1024 * 1024)
    if ok and type(cfg) == "table" and type(cfg.port) == "number" and cfg.port >= 1024 and cfg.port <= 65525 then
      Core.basePort = math.floor(cfg.port)
    end
  end
  return Core.secret ~= nil
end

--- Applies the configuration sent by the server with each answer (already authenticated).
function Core.setConfig(cfg)
  if type(cfg) ~= "table" then return end
  local c = Core.config
  if type(cfg.approvalForWrites) == "boolean" then c.approvalForWrites = cfg.approvalForWrites end
  if type(cfg.approvalForDanger) == "boolean" then c.approvalForDanger = cfg.approvalForDanger end
  if type(cfg.approvalForImport) == "boolean" then c.approvalForImport = cfg.approvalForImport end
  if type(cfg.approvalForGrants) == "boolean" then c.approvalForGrants = cfg.approvalForGrants end
  if type(cfg.approvalForRemove) == "boolean" then c.approvalForRemove = cfg.approvalForRemove end
  if type(cfg.bulkApprovalThreshold) == "number" and cfg.bulkApprovalThreshold >= 1 then c.bulkApprovalThreshold = cfg.bulkApprovalThreshold end
  if type(cfg.previewMaxPx) == "number" and cfg.previewMaxPx >= 128 and cfg.previewMaxPx <= 2048 then c.previewMaxPx = cfg.previewMaxPx end
  if type(cfg.roots) == "table" then
    local function list(v)
      local out = {}
      if type(v) == "table" then
        for _, p in ipairs(v) do
          if type(p) == "string" and #p > 2 then out[#out + 1] = p end
        end
      end
      return out
    end
    c.roots = { media = list(cfg.roots.media), output = list(cfg.roots.output) }
  end
end

-- ---- registry ------------------------------------------------------------------------

local LEVELS = { read = true, write = true, danger = true }

--- Registers an operation. fn(args, ctx) returns a JSON-able result or calls Core.fail.
function Core.registerOp(name, level, fn)
  assert(type(name) == "string" and LEVELS[level] and type(fn) == "function", "bad registerOp")
  assert(Core.ops[name] == nil, "duplicate op " .. name)
  Core.ops[name] = { level = level, fn = fn }
end

-- ---- approvals -------------------------------------------------------------------------

local function summarize(args)
  local ok, text = pcall(Json.encode, args or {})
  if not ok then return "" end
  text = text:gsub("\\u(%x%x%x%x)", function(h)
    local cp = tonumber(h, 16)
    if cp < 0x80 then return string.char(cp) end
    if cp < 0x800 then return string.char(0xC0 + math.floor(cp / 64), 0x80 + cp % 64) end
    return string.char(0xE0 + math.floor(cp / 4096), 0x80 + math.floor(cp / 64) % 64, 0x80 + cp % 64)
  end)
  if #text > 700 then text = text:sub(1, 700) .. " ..." end
  return text
end

--- Shows a modal Approve/Deny dialog in Lightroom. Returns true only when the user clicks Approve.
function Core.ask(title, details)
  Core.pending = Core.pending + 1
  local ok, answer = LrTasks.pcall(function()
    return LrDialogs.confirm("AI request: " .. title, details .. "\n\nApprove only if you asked the AI for this.", "Approve", "Deny")
  end)
  Core.pending = Core.pending - 1
  return ok and answer == "ok"
end

--- Asks for approval when a write touches more photos than the threshold.
function Core.bulkCheck(count, what)
  if count > Core.config.bulkApprovalThreshold and not Core.currentApproved then
    if not Core.ask(what .. " on " .. count .. " photos", "This change affects " .. count .. " photos (more than " .. Core.config.bulkApprovalThreshold .. ").") then
      Core.fail("DENIED", "The user did not approve changing " .. count .. " photos")
    end
    Core.currentApproved = true
  end
end

-- ---- paths -----------------------------------------------------------------------------

local function normPath(p)
  p = tostring(p):gsub("\\", "/")
  p = p:gsub("/+$", "")
  if Core.isWindows then p = p:lower() end
  return p
end

--- Checks that a path lies inside one of the allowed folders for the purpose ("media" or "output").
function Core.checkPath(purpose, path, isDir)
  if type(path) ~= "string" or path == "" or #path > 4096 or path:find("%z") then Core.fail("PATH_DENIED", "Invalid path") end
  local n = normPath(path)
  if n:find("/%.%./") or n:find("/%.%.$") or n:find("^%.%./") then Core.fail("PATH_DENIED", "Relative segments are not allowed") end
  if not (n:match("^/") or n:match("^%a:/")) then Core.fail("PATH_DENIED", "Use an absolute path") end
  for _, root in ipairs(Core.config.roots[purpose] or {}) do
    local r = normPath(root)
    if n:sub(1, #r + 1) == r .. "/" or (isDir and n == r) then return path end
  end
  Core.fail("PATH_DENIED", "Path is outside the allowed " .. purpose .. " folders")
end

-- ---- photos ----------------------------------------------------------------------------

function Core.catalog()
  return LrApplication.activeCatalog()
end

function Core.photoByUuid(uuid)
  if type(uuid) ~= "string" or not uuid:match("^[%w%-]+$") then Core.fail("BAD_ARGS", "Invalid photo id") end
  local p = Core.catalog():findPhotoByUuid(uuid)
  if not p then Core.fail("NOT_FOUND", "No photo with id " .. uuid) end
  return p
end

--- Photos from args.photos, or the current selection.
function Core.photos(args)
  if type(args.photos) == "table" and #args.photos > 0 then
    local out = {}
    for i, id in ipairs(args.photos) do out[i] = Core.photoByUuid(id) end
    return out
  end
  local sel = Core.catalog():getTargetPhotos() or {}
  if #sel == 0 then Core.fail("NO_SELECTION", "No photos given and none selected in Lightroom") end
  return sel
end

function Core.photo(args)
  if args.photo then return Core.photoByUuid(args.photo) end
  local p = Core.catalog():getTargetPhoto()
  if not p then Core.fail("NO_SELECTION", "No photo given and none selected in Lightroom") end
  return p
end

function Core.uuid(photo)
  return photo:getRawMetadata("uuid")
end

--- Runs fn inside a catalog write transaction (one undo step named name).
function Core.withWrite(name, fn)
  local status = Core.catalog():withWriteAccessDo(name, fn, { timeout = 30 })
  if status == "aborted" then Core.fail("BUSY", "Lightroom's catalog is busy; try again in a moment") end
end

--- Selects one photo and opens the Develop module (needed by LrDevelopController).
function Core.openInDevelop(photo)
  local cat = Core.catalog()
  local target = cat:getTargetPhoto()
  if target ~= photo then
    cat:setSelectedPhotos(photo, {})
    LrTasks.sleep(0.3)
    if cat:getTargetPhoto() ~= photo then
      Core.fail("NOT_VISIBLE", "Lightroom could not select this photo; show its folder or collection in Library first")
    end
  end
  if LrApplicationView.getCurrentModuleName() ~= "develop" then
    LrApplicationView.switchToModule("develop")
    LrTasks.sleep(0.8)
  end
end

--- Path in the operating system's own form (Lightroom on Windows refuses forward slashes when adding photos).
function Core.nativePath(path)
  if Core.isWindows and type(path) == "string" then return (path:gsub("/", "\\")) end
  return path
end

function Core.baseName(path)
  if type(path) ~= "string" then return nil end
  return path:match("([^/\\]+)$") or path
end

-- ---- running a request -------------------------------------------------------------------

local function titleFor(op, args)
  if op == "system.grantFolder" then return "allow access to a folder" end
  return op
end

--- Runs one already-authenticated request. Returns ok, dataOrError.
function Core.run(req)
  local entry = Core.ops[req.op]
  if not entry then return false, { code = "UNKNOWN_OP", message = "Operation not available in this plugin version" } end
  if entry.level ~= req.level then return false, { code = "LEVEL_MISMATCH", message = "Request level does not match the operation" } end
  if not Core.accepting() then return false, { code = "NOT_ACCEPTING", message = "Lightroom is not accepting AI requests" } end
  if type(req.exp) ~= "number" or Core.nowMs() > req.exp then return false, { code = "EXPIRED", message = "Request expired" } end
  local args = type(req.args) == "table" and req.args or {}

  Core.currentApproved = false
  local needs
  if req.op == "system.grantFolder" then
    needs = Core.config.approvalForGrants
  elseif req.op == "organize.import" then
    needs = Core.config.approvalForDanger and Core.config.approvalForImport
  elseif req.op == "organize.removeFromCatalog" then
    needs = Core.config.approvalForDanger and Core.config.approvalForRemove
  else
    needs = (entry.level == "danger" and Core.config.approvalForDanger)
      or (entry.level == "write" and Core.config.approvalForWrites)
  end
  if needs then
    local details
    if req.op == "system.grantFolder" then
      details = "The AI asks to " .. ((args.purposes and table.concat(args.purposes, " and ")) or "use") .. " files in this folder:\n\n" .. tostring(args.path)
    else
      details = "Operation: " .. req.op .. "\n\n" .. summarize(args)
    end
    if not Core.ask(titleFor(req.op, args), details) then
      return false, { code = "DENIED", message = "The user did not approve this operation" }
    end
    Core.currentApproved = true
    if Core.nowMs() > req.exp then return false, { code = "EXPIRED", message = "Approved too late; the request had expired" } end
  end

  local ok, res = LrTasks.pcall(entry.fn, args, { level = entry.level, op = req.op })
  Core.currentApproved = false
  if ok then return true, res end
  if type(res) == "table" and res.code then return false, { code = tostring(res.code), message = Core.scrub(res.message) } end
  return false, { code = "LR_ERROR", message = Core.scrub(res) }
end

--- Runs a registered write operation from a batch (no further approval for writes).
function Core.runStep(op, args)
  local entry = Core.ops[op]
  if not entry or entry.level ~= "write" then Core.fail("NOT_ALLOWED", "Operation not allowed in a batch") end
  return entry.fn(type(args) == "table" and args or {}, { level = "write", op = op })
end

return Core
