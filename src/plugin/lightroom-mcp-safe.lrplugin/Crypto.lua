--[[
  HMAC-SHA256 for the bridge. Prefers Lightroom's native LrDigest (fast) after checking it against the pure-Lua
  implementation on a known vector; falls back to the pure-Lua version if the native one is missing or disagrees.
]]
local Sha = require "Sha256"

local Crypto = { native = false }

local okImport, LrDigest = pcall(function() return import "LrDigest" end)

local function nativeHmac(keyBin, msg)
  local d = LrDigest.HMAC.init("SHA256", keyBin)
  if not d then return nil end
  d:update(msg)
  local hex = d:digest()
  if type(hex) ~= "string" then return nil end
  return string.lower(hex)
end

do
  if okImport and type(LrDigest) == "table" and LrDigest.HMAC and LrDigest.HMAC.init then
    local key = Sha.fromHex(string.rep("0b", 20))
    local ok, got = pcall(nativeHmac, key, "Hi There")
    if ok and got == "b0344c61d8db38535ca8afceaf0bf12b881dc200c9833da726e9376c2e32cff7" then Crypto.native = true end
  end
end

--- HMAC-SHA256(secretHex, msg) as lowercase hex.
function Crypto.hmac(secretHex, msg)
  local key = Sha.fromHex(secretHex)
  if Crypto.native then
    local ok, got = pcall(nativeHmac, key, msg)
    if ok and got then return got end
  end
  return Sha.hmacHex(key, msg)
end

--- Constant-time comparison of two hex strings.
function Crypto.equal(a, b)
  if type(a) ~= "string" or type(b) ~= "string" or #a ~= #b then return false end
  local diff = 0
  for i = 1, #a do
    if a:byte(i) ~= b:byte(i) then diff = diff + 1 end
  end
  return diff == 0
end

local counter = 0
--- 128-bit nonce as 32 hex chars (unique per message; secrecy comes from the HMAC key).
function Crypto.nonce(seed)
  counter = counter + 1
  return Sha.toHex(Sha.digest(tostring(seed) .. ":" .. counter .. ":" .. tostring(math.random()) .. ":" .. tostring(os.clock()))):sub(1, 32)
end

return Crypto
