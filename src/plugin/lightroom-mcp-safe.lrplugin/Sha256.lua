--[[
  Pure Lua 5.1 SHA-256 and HMAC-SHA256 (no bit library needed).
  Used as a fallback and to self-test Lightroom's native LrDigest; Crypto.lua prefers the native digest.
]]

local Sha = {}

local floor = math.floor
local MOD = 4294967296

-- 8-bit lookup tables for xor/and, built once.
local XOR8, AND8 = {}, {}
do
  for a = 0, 255 do
    local rx, ra = {}, {}
    for b = 0, 255 do
      local x, y, rxor, rand, bit = a, b, 0, 0, 1
      for _ = 1, 8 do
        local xa, yb = x % 2, y % 2
        if xa ~= yb then rxor = rxor + bit end
        if xa == 1 and yb == 1 then rand = rand + bit end
        x, y, bit = floor(x / 2), floor(y / 2), bit * 2
      end
      rx[b], ra[b] = rxor, rand
    end
    XOR8[a], AND8[a] = rx, ra
  end
end

local function op32(t, a, b)
  local r, mul = 0, 1
  for _ = 1, 4 do
    r = r + t[a % 256][b % 256] * mul
    a, b, mul = floor(a / 256), floor(b / 256), mul * 256
  end
  return r
end
local function bxor(a, b) return op32(XOR8, a, b) end
local function band(a, b) return op32(AND8, a, b) end
local function bnot(a) return MOD - 1 - a end
local function rrot(x, n)
  local p = 2 ^ n
  local lo = x % p
  return floor(x / p) + lo * (MOD / p)
end
local function rshift(x, n) return floor(x / 2 ^ n) end

local K = {
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
}

local function preprocess(msg)
  local len = #msg
  local extra = 64 - ((len + 9) % 64)
  if extra == 64 then extra = 0 end
  local bits = len * 8
  local lenBytes = {}
  for i = 8, 1, -1 do
    lenBytes[i] = string.char(bits % 256)
    bits = floor(bits / 256)
  end
  return msg .. "\128" .. string.rep("\0", extra) .. table.concat(lenBytes)
end

local function digestBlock(msg, i, H)
  local w = {}
  for j = 1, 16 do
    local a, b, c, d = msg:byte(i + (j - 1) * 4, i + (j - 1) * 4 + 3)
    w[j] = ((a * 256 + b) * 256 + c) * 256 + d
  end
  for j = 17, 64 do
    local v15, v2 = w[j - 15], w[j - 2]
    local s0 = bxor(bxor(rrot(v15, 7), rrot(v15, 18)), rshift(v15, 3))
    local s1 = bxor(bxor(rrot(v2, 17), rrot(v2, 19)), rshift(v2, 10))
    w[j] = (w[j - 16] + s0 + w[j - 7] + s1) % MOD
  end
  local a, b, c, d, e, f, g, h = H[1], H[2], H[3], H[4], H[5], H[6], H[7], H[8]
  for j = 1, 64 do
    local S1 = bxor(bxor(rrot(e, 6), rrot(e, 11)), rrot(e, 25))
    local ch = bxor(band(e, f), band(bnot(e), g))
    local t1 = (h + S1 + ch + K[j] + w[j]) % MOD
    local S0 = bxor(bxor(rrot(a, 2), rrot(a, 13)), rrot(a, 22))
    local maj = bxor(bxor(band(a, b), band(a, c)), band(b, c))
    local t2 = (S0 + maj) % MOD
    h, g, f, e, d, c, b, a = g, f, e, (d + t1) % MOD, c, b, a, (t1 + t2) % MOD
  end
  H[1] = (H[1] + a) % MOD; H[2] = (H[2] + b) % MOD; H[3] = (H[3] + c) % MOD; H[4] = (H[4] + d) % MOD
  H[5] = (H[5] + e) % MOD; H[6] = (H[6] + f) % MOD; H[7] = (H[7] + g) % MOD; H[8] = (H[8] + h) % MOD
end

--- Raw 32-byte digest.
function Sha.digest(msg)
  msg = preprocess(msg)
  local H = { 0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19 }
  for i = 1, #msg, 64 do digestBlock(msg, i, H) end
  local out = {}
  for i = 1, 8 do
    local v = H[i]
    out[i] = string.char(floor(v / 16777216) % 256, floor(v / 65536) % 256, floor(v / 256) % 256, v % 256)
  end
  return table.concat(out)
end

function Sha.toHex(bin)
  return (bin:gsub(".", function(c) return string.format("%02x", c:byte()) end))
end

function Sha.fromHex(hex)
  return (hex:gsub("%x%x", function(h) return string.char(tonumber(h, 16)) end))
end

function Sha.hex(msg)
  return Sha.toHex(Sha.digest(msg))
end

--- HMAC-SHA256 with a binary key; returns lowercase hex.
function Sha.hmacHex(keyBin, msg)
  if #keyBin > 64 then keyBin = Sha.digest(keyBin) end
  keyBin = keyBin .. string.rep("\0", 64 - #keyBin)
  local ipad, opad = {}, {}
  for i = 1, 64 do
    local k = keyBin:byte(i)
    ipad[i] = string.char(XOR8[k][0x36])
    opad[i] = string.char(XOR8[k][0x5c])
  end
  return Sha.toHex(Sha.digest(table.concat(opad) .. Sha.digest(table.concat(ipad) .. msg)))
end

return Sha
