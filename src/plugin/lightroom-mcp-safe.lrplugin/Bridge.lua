--[[
  Polls the local MCP server(s) on 127.0.0.1 (ports basePort .. basePort+9) over HTTP.
  Every poll and result is signed with HMAC-SHA256 over the pairing key; every answer must carry the server's
  signature and echo this poll's nonce, so a process without the key can neither send nor inject requests.
  The only network access in the plugin is LrHttp.post to http://127.0.0.1:<port>/lrms/v1/...
]]

local LrHttp = import "LrHttp"
local LrTasks = import "LrTasks"
local LrApplication = import "LrApplication"
local LrApplicationView = import "LrApplicationView"

local Core = require "Core"
local Json = require "Json"
local Crypto = require "Crypto"

local Bridge = {}

Bridge.PORT_COUNT = 10
local MAX_SKEW_MS = 120000
local MAX_ANSWER_BYTES = 1024 * 1024
local seenIds, seenOrder = {}, {}

local function remember(id)
  seenIds[id] = true
  seenOrder[#seenOrder + 1] = id
  if #seenOrder > 500 then
    seenIds[table.remove(seenOrder, 1)] = nil
  end
end

local function url(port, route)
  return "http://127.0.0.1:" .. tostring(port) .. "/lrms/v1/" .. route
end

local function envelope(kind, value)
  local body = Json.encode(value)
  return Json.encode({ body = body, sig = Crypto.hmac(Core.secret, kind .. "\n" .. body) })
end

local function post(port, route, payload, timeout)
  return LrHttp.post(url(port, route), payload, { { field = "Content-Type", value = "application/json" } }, "POST", timeout)
end

local function lrVersion()
  local ok, v = LrTasks.pcall(function() return LrApplication.versionString() end)
  return ok and tostring(v):sub(1, 60) or "unknown"
end

local function state()
  local s = { autoRun = Core.accepting(), pending = Core.pending }
  LrTasks.pcall(function()
    s.module = LrApplicationView.getCurrentModuleName()
    local cat = LrApplication.activeCatalog()
    s.catalog = Core.baseName(cat:getPath())
    s.selected = #(cat:getTargetPhotos() or {})
  end)
  return s
end

--- Sends a signed result; retries once.
function Bridge.sendResult(port, id, ok, data)
  local msg = { t = "res", v = 1, ts = Core.nowMs(), nonce = Crypto.nonce(id), id = id, ok = ok }
  if ok then msg.data = data else msg.code = data.code; msg.message = data.message end
  local okEnc, payload = pcall(envelope, "res", msg)
  if not okEnc then
    msg = { t = "res", v = 1, ts = Core.nowMs(), nonce = Crypto.nonce(id), id = id, ok = false, code = "ENCODE_FAILED", message = "Result could not be encoded" }
    payload = envelope("res", msg)
  end
  for _ = 1, 2 do
    local body, headers = post(port, "result", payload, 60)
    if body and headers and headers.status == 200 then return true end
    LrTasks.sleep(0.5)
  end
  return false
end

--- Verifies a server answer; returns the decoded body or nil, reason.
function Bridge.openAnswer(raw, nonce)
  if type(raw) ~= "string" or #raw > MAX_ANSWER_BYTES then return nil, "answer too large" end
  local okOuter, outer = pcall(Json.decode, raw, MAX_ANSWER_BYTES)
  if not okOuter or type(outer) ~= "table" or type(outer.body) ~= "string" or type(outer.sig) ~= "string" then return nil, "malformed answer" end
  if not Crypto.equal(Crypto.hmac(Core.secret, "srv\n" .. outer.body), outer.sig) then return nil, "bad server signature" end
  local okInner, inner = pcall(Json.decode, outer.body, MAX_ANSWER_BYTES)
  if not okInner or type(inner) ~= "table" then return nil, "malformed body" end
  if inner.replyTo ~= nonce then return nil, "answer is not for this poll" end
  if type(inner.ts) ~= "number" or math.abs(Core.nowMs() - inner.ts) > MAX_SKEW_MS then return nil, "clock skew too large" end
  return inner
end

--- One long poll against one port. Returns "connected", "refused" or "error".
function Bridge.pollOnce(port)
  if not Core.secret and not Core.loadSecret() then
    Core.lastError = "Pairing key not found. Run the installer (or node build/setup.js) first."
    return "error"
  end
  local nonce = Crypto.nonce(port)
  local msg = { t = "poll", v = 1, ts = Core.nowMs(), nonce = nonce, pluginVersion = Core.VERSION, lrVersion = lrVersion(), state = state() }
  local body, headers = post(port, "poll", envelope("poll", msg), 25)
  if not body or not headers or not headers.status then
    Core.connectedPorts[port] = nil
    return "refused"
  end
  if headers.status == 401 then
    Core.connectedPorts[port] = nil
    local okR, why = pcall(Json.decode, body or "", 4096)
    why = okR and type(why) == "table" and why or {}
    if why.error == "stale" and type(why.now) == "number" then
      -- The key was accepted; only the clocks differ. Adopt the server's clock and poll again at once.
      Core.clockOffset = math.floor(why.now - Core.rawNowMs())
      Core.lastError = "Clock corrected by " .. math.floor(Core.clockOffset / 1000) .. " s"
      return "connected"
    end
    Core.lastError = "The server refused the pairing key (" .. tostring(why.error or "unauthorized") .. "). Restart Claude after running the installer again."
    Core.loadSecret()
    return "error"
  end
  if headers.status ~= 200 then
    Core.connectedPorts[port] = nil
    return "error"
  end
  local inner, reason = Bridge.openAnswer(body, nonce)
  if not inner then
    Core.connectedPorts[port] = nil
    Core.lastError = "Ignored an answer from port " .. port .. ": " .. tostring(reason)
    return "error"
  end
  Core.connectedPorts[port] = Core.nowMs()
  Core.lastError = nil
  Core.setConfig(inner.config)
  if inner.t == "req" and type(inner.req) == "table" then
    local req = inner.req
    if type(req.id) ~= "string" or not req.id:match("^%x+$") or #req.id ~= 32 or seenIds[req.id] then return "connected" end
    remember(req.id)
    while Core.busy do LrTasks.sleep(0.1) end
    Core.busy = true
    local ok, res = Core.run(req)
    Core.busy = false
    Bridge.sendResult(port, req.id, ok, res)
  end
  return "connected"
end

-- Polling strategy (kept light so Lightroom stays responsive):
--   * one discovery task tries the ports one after another, slowly (DISCOVERY_PAUSE between sweeps);
--     on Windows a connection to a closed loopback port takes about 2 s to be refused, so nothing runs in parallel;
--   * only a port where a server answered gets its own long-polling task; that task ends as soon as the
--     server goes away, and discovery finds it again later.
Bridge.DISCOVERY_PAUSE = 15
local active = {}

local function serve(port)
  local failures = 0
  while Core.running do
    local ok, outcome = LrTasks.pcall(Bridge.pollOnce, port)
    if not ok then
      Core.busy = false
      failures = failures + 1
      LrTasks.sleep(2)
    elseif outcome == "connected" then
      failures = 0
    else
      failures = failures + 1
      LrTasks.sleep(outcome == "error" and 10 or 2)
    end
    if failures >= 3 then break end
  end
  active[port] = nil
end

--- One sweep over the ports that have no task yet; starts a task for each port that answers.
function Bridge.discover()
  for i = 0, Bridge.PORT_COUNT - 1 do
    if not Core.running then return end
    local port = Core.basePort + i
    if not active[port] then
      local ok, outcome = LrTasks.pcall(Bridge.pollOnce, port)
      if ok and outcome == "connected" then
        active[port] = true
        LrTasks.startAsyncTask(function() serve(port) end, "lr-mcp-safe poll " .. port)
      end
    end
  end
end

function Bridge.start()
  Core.loadSecret()
  LrTasks.startAsyncTask(function()
    while Core.running do
      LrTasks.pcall(Bridge.discover)
      LrTasks.sleep(Bridge.DISCOVERY_PAUSE)
    end
  end, "lr-mcp-safe discovery")
end

--- Number of servers seen in the last 30 seconds.
function Bridge.connectedCount()
  local n, now = 0, Core.nowMs()
  for _, t in pairs(Core.connectedPorts) do
    if now - t < 30000 then n = n + 1 end
  end
  return n
end

return Bridge
