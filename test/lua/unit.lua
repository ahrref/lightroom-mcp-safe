-- Lua-side unit checks (run by test/lua-unit.test.ts). Prints "OK <n>" or raises an error.
local pluginDir = arg[1]
package.path = pluginDir .. "/?.lua;" .. package.path
WIN_ENV = false
local prefs = {}
local mocks = {
  LrApplication = {}, LrDialogs = {}, LrPathUtils = {}, LrFileUtils = {}, LrApplicationView = {}, LrHttp = {}, LrSelection = {},
  LrDevelopController = {}, LrExportSession = {},
  LrTasks = { pcall = pcall, sleep = function() end, startAsyncTask = function() end },
  LrDate = { currentTime = function() return os.time() - 978307200 end },
  LrPrefs = { prefsForPlugin = function() return prefs end },
}
function import(n) return assert(mocks[n], "unmocked " .. n) end

local n = 0
local function check(cond, msg) n = n + 1 if not cond then error("FAILED: " .. msg, 2) end end
local function fails(fn, pattern, msg)
  local ok, err = pcall(fn)
  check(not ok, msg .. " (should fail)")
  local text = type(err) == "table" and (tostring(err.code) .. " " .. tostring(err.message)) or tostring(err)
  check(text:find(pattern) ~= nil, msg .. " -> " .. text)
end

local Core = require "Core"
local Json = require "Json"
local Crypto = require "Crypto"
local Bridge = require "Bridge"
local Dev = require "OpsDevelop"

-- JSON
local t = Json.decode(Json.encode({ a = "عربي", b = Json.array({ 1, 2.5, true }), c = { d = "x\"y\\z\n" } }))
check(t.a == "عربي" and t.b[2] == 2.5 and t.b[3] == true and t.c.d == "x\"y\\z\n", "json round trip")
check(not Json.encode({ s = "\255\254" }):find("[\128-\255]"), "invalid utf-8 is escaped, output is ascii")
fails(function() Json.decode('{"a":1} trailing') end, "trailing", "json trailing data")
fails(function() Json.decode(string.rep("[", 100) .. string.rep("]", 100)) end, "deep", "json depth limit")
fails(function() Json.decode('{"a":"x', nil) end, "unterminated", "json unterminated")

check(Json.encode(1796591667089) == "1796591667089" and Json.encode(-3000000000) == "-3000000000" and Json.encode(0) == "0", "large integers encoded exactly")
check(Json.encode(1.5) == "1.5", "fractions kept")

-- HMAC vectors match Node (RFC 4231 case 2)
check(Crypto.hmac("Jefe", "what do ya want for nothing?") == "5bdcc146bf60754e6a042426089575c75a003f089d2739839dec58b964ec3843", "hmac rfc4231")
check(Crypto.equal("abcd", "abcd") and not Crypto.equal("abcd", "abce") and not Crypto.equal("ab", "abcd"), "equal")

-- Answers from the server must be signed with the key and bound to the poll nonce
Core.secret = string.rep("ab", 32)
local body = Json.encode({ t = "idle", replyTo = "n1", ts = Core.nowMs() })
local good = Json.encode({ body = body, sig = Crypto.hmac(Core.secret, "srv\n" .. body) })
check(Bridge.openAnswer(good, "n1") ~= nil, "good answer accepted")
local inner, why = Bridge.openAnswer(good, "n2")
check(inner == nil and why:find("not for this poll"), "answer for another poll refused")
local forged = Json.encode({ body = body, sig = Crypto.hmac(string.rep("cd", 32), "srv\n" .. body) })
inner, why = Bridge.openAnswer(forged, "n1")
check(inner == nil and why:find("signature"), "forged answer refused")
local wrongKind = Json.encode({ body = body, sig = Crypto.hmac(Core.secret, "poll\n" .. body) })
check(Bridge.openAnswer(wrongKind, "n1") == nil, "signature of another kind refused")
local oldBody = Json.encode({ t = "idle", replyTo = "n1", ts = Core.nowMs() - 3600 * 1000 })
check(Bridge.openAnswer(Json.encode({ body = oldBody, sig = Crypto.hmac(Core.secret, "srv\n" .. oldBody) }), "n1") == nil, "stale answer refused")

-- Paths
Core.setConfig({ roots = { media = { "/home/u/Photos" }, output = { "/home/u/Export" } } })
check(Core.checkPath("output", "/home/u/Export", true) ~= nil, "output root itself ok for folders")
check(Core.checkPath("media", "/home/u/Photos/a/b.jpg", false) ~= nil, "inside media ok")
fails(function() Core.checkPath("media", "/home/u/Photos/../secret.jpg") end, "PATH_DENIED", "traversal refused")
fails(function() Core.checkPath("media", "/home/u/PhotosX/a.jpg") end, "PATH_DENIED", "prefix trick refused")
fails(function() Core.checkPath("output", "/home/u/Photos", true) end, "PATH_DENIED", "wrong purpose refused")
fails(function() Core.checkPath("media", "relative/a.jpg") end, "PATH_DENIED", "relative refused")
fails(function() Core.checkPath("media", "/home/u/Photos/a\0.jpg") end, "PATH_DENIED", "nul refused")

-- Native paths
Core.isWindows = true
check(Core.nativePath("C:/Users/AH/a b/x.ARW") == "C:\\Users\\AH\\a b\\x.ARW", "windows native path")
Core.isWindows = false
check(Core.nativePath("/home/u/x.jpg") == "/home/u/x.jpg", "posix path unchanged")

-- Develop allowlist
check(Dev.validate({ Exposure2012 = 1, ConvertToGrayscale = true }) ~= nil, "valid settings")
fails(function() Dev.validate({ Exposure2012 = 7 }) end, "BAD_ARGS", "out of range refused")
fails(function() Dev.validate({ RetouchAreas = {} }) end, "not allowed", "unknown key refused")
fails(function() Dev.validate({ CameraProfile = "a\nb" }) end, "invalid", "control chars refused")

-- Run rules: unknown op, level mismatch, not accepting, expired
Core.registerOp("test.read", "read", function() return { fine = true } end)
Core.setAccept(true)
local ok, res = Core.run({ op = "nope", level = "read", exp = Core.nowMs() + 1000 })
check(not ok and res.code == "UNKNOWN_OP", "unknown op")
ok, res = Core.run({ op = "test.read", level = "write", exp = Core.nowMs() + 1000 })
check(not ok and res.code == "LEVEL_MISMATCH", "level mismatch")
ok, res = Core.run({ op = "test.read", level = "read", exp = Core.nowMs() - 1 })
check(not ok and res.code == "EXPIRED", "expired")
Core.setAccept(false)
ok, res = Core.run({ op = "test.read", level = "read", exp = Core.nowMs() + 1000 })
check(not ok and res.code == "NOT_ACCEPTING", "kill switch")
Core.setAccept(true)
ok, res = Core.run({ op = "test.read", level = "read", exp = Core.nowMs() + 1000 })
check(ok and res.fine, "allowed read runs")
Core.registerOp("test.boom", "read", function() error("C:\\Users\\ahmed\\secret\\file.lua:12: kaboom /home/u/x/y.txt") end)
ok, res = Core.run({ op = "test.boom", level = "read", exp = Core.nowMs() + 1000 })
check(not ok and not res.message:find("Users") and not res.message:find("/home/u"), "errors scrubbed: " .. res.message)

-- Discovery: ports are tried one after another and only a port that answers gets its own polling task.
do
  local tried, started = {}, {}
  mocks.LrHttp.post = function(url)
    local port = tonumber(url:match(":(%d+)/"))
    tried[#tried + 1] = port
    if port ~= Core.basePort + 3 then return nil, nil end
    local inner = Json.encode({ t = "idle", replyTo = "x", ts = Core.nowMs() })
    return Json.encode({ body = inner, sig = "bad" }), { status = 200 }
  end
  mocks.LrTasks.startAsyncTask = function(_, name) started[#started + 1] = name end
  -- Accept any answer for this check by stubbing the answer verification.
  local realOpen = Bridge.openAnswer
  Bridge.openAnswer = function() return { t = "idle" } end
  Core.secret = string.rep("ab", 32)
  Bridge.discover()
  check(#tried == Bridge.PORT_COUNT, "every port tried once per sweep")
  check(#started == 1 and started[1]:find(tostring(Core.basePort + 3)), "only the answering port gets a task")
  tried, started = {}, {}
  Bridge.discover()
  check(#tried == Bridge.PORT_COUNT - 1 and #started == 0, "an active port is not probed or started again")
  Bridge.openAnswer = realOpen
end

print("OK " .. n)
