--[[
  Minimal, safe JSON for the bridge (Lua 5.1, no loadstring).
  encode(): non-ASCII is written as \uXXXX (UTF-8 decoded; invalid bytes become U+FFFD), so the text is pure ASCII
  and the HMAC on both sides covers identical bytes. Arrays: tables with t[1] ~= nil, or Json.array().
  decode(): strict recursive-descent parser with depth and size limits; null decodes to nil.
]]

local Json = {}

local ARRAY_MT = { __jsonArray = true }
function Json.array(t)
  return setmetatable(t or {}, ARRAY_MT)
end

local MAX_DEPTH = 64

local escapes = { ['"'] = '\\"', ['\\'] = '\\\\', ['\b'] = '\\b', ['\f'] = '\\f', ['\n'] = '\\n', ['\r'] = '\\r', ['\t'] = '\\t' }

local function u16(n)
  return string.format("\\u%04x", n)
end

local function encodeString(s)
  local out, i, len = {}, 1, #s
  while i <= len do
    local c = s:byte(i)
    if c < 0x80 then
      local ch = string.char(c)
      if escapes[ch] then out[#out + 1] = escapes[ch]
      elseif c < 0x20 or c == 0x7f then out[#out + 1] = u16(c)
      else out[#out + 1] = ch end
      i = i + 1
    else
      local cp, n
      if c >= 0xC2 and c <= 0xDF then cp, n = c - 0xC0, 1
      elseif c >= 0xE0 and c <= 0xEF then cp, n = c - 0xE0, 2
      elseif c >= 0xF0 and c <= 0xF4 then cp, n = c - 0xF0, 3
      else cp, n = nil, 0 end
      local ok = cp ~= nil and i + n <= len
      if ok then
        for k = 1, n do
          local b = s:byte(i + k)
          if b < 0x80 or b > 0xBF then ok = false break end
          cp = cp * 64 + (b - 0x80)
        end
      end
      if ok and ((n == 2 and cp < 0x800) or (n == 3 and (cp < 0x10000 or cp > 0x10FFFF)) or (cp >= 0xD800 and cp <= 0xDFFF)) then ok = false end
      if not ok then
        out[#out + 1] = "\\ufffd"
        i = i + 1
      else
        if cp >= 0x10000 then
          local v = cp - 0x10000
          out[#out + 1] = u16(0xD800 + math.floor(v / 0x400)) .. u16(0xDC00 + (v % 0x400))
        else
          out[#out + 1] = u16(cp)
        end
        i = i + n + 1
      end
    end
  end
  return '"' .. table.concat(out) .. '"'
end

local function isArray(t)
  if getmetatable(t) == ARRAY_MT then return true end
  return t[1] ~= nil
end

local encodeValue

local function encodeNumber(n)
  if n ~= n or n == math.huge or n == -math.huge then return "null" end
  -- "%.0f", not "%d": on Windows Lightroom's Lua formats %d through a 32-bit C long, which overflows for
  -- millisecond timestamps (about 1.8e12) and sent wrong times to the server.
  if n == math.floor(n) and math.abs(n) < 1e15 then return string.format("%.0f", n) end
  return string.format("%.10g", n)
end

encodeValue = function(v, depth)
  if depth > MAX_DEPTH then error("json: too deep", 0) end
  local t = type(v)
  if v == nil then return "null"
  elseif t == "boolean" then return v and "true" or "false"
  elseif t == "number" then return encodeNumber(v)
  elseif t == "string" then return encodeString(v)
  elseif t == "table" then
    local parts = {}
    if isArray(v) then
      for i = 1, #v do parts[i] = encodeValue(v[i], depth + 1) end
      return "[" .. table.concat(parts, ",") .. "]"
    end
    local keys = {}
    for k in pairs(v) do
      if type(k) == "string" then keys[#keys + 1] = k end
    end
    table.sort(keys)
    for _, k in ipairs(keys) do
      local val = v[k]
      if type(val) ~= "function" and type(val) ~= "userdata" then
        parts[#parts + 1] = encodeString(k) .. ":" .. encodeValue(val, depth + 1)
      end
    end
    return "{" .. table.concat(parts, ",") .. "}"
  end
  return "null"
end

function Json.encode(v)
  return encodeValue(v, 0)
end

-- ---- decoder ------------------------------------------------------------------

local function utf8char(cp)
  if cp < 0x80 then return string.char(cp)
  elseif cp < 0x800 then return string.char(0xC0 + math.floor(cp / 64), 0x80 + cp % 64)
  elseif cp < 0x10000 then return string.char(0xE0 + math.floor(cp / 4096), 0x80 + math.floor(cp / 64) % 64, 0x80 + cp % 64)
  else return string.char(0xF0 + math.floor(cp / 262144), 0x80 + math.floor(cp / 4096) % 64, 0x80 + math.floor(cp / 64) % 64, 0x80 + cp % 64) end
end

function Json.decode(s, maxBytes)
  if type(s) ~= "string" then error("json: not a string", 0) end
  if maxBytes and #s > maxBytes then error("json: too large", 0) end
  local pos = 1
  local function fail(msg) error("json: " .. msg .. " at " .. pos, 0) end
  local function ws()
    pos = s:find("[^ \t\r\n]", pos) or (#s + 1)
  end
  local value
  local function str()
    pos = pos + 1
    local out = {}
    while true do
      local c = s:sub(pos, pos)
      if c == "" then fail("unterminated string") end
      if c == '"' then pos = pos + 1 break end
      if c == "\\" then
        local e = s:sub(pos + 1, pos + 1)
        local map = { ['"'] = '"', ['\\'] = '\\', ['/'] = '/', b = '\b', f = '\f', n = '\n', r = '\r', t = '\t' }
        if map[e] then out[#out + 1] = map[e]; pos = pos + 2
        elseif e == "u" then
          local hex = s:sub(pos + 2, pos + 5)
          if not hex:match("^%x%x%x%x$") then fail("bad \\u escape") end
          local cp = tonumber(hex, 16)
          pos = pos + 6
          if cp >= 0xD800 and cp <= 0xDBFF and s:sub(pos, pos + 1) == "\\u" then
            local lo = tonumber(s:sub(pos + 2, pos + 5), 16)
            if lo and lo >= 0xDC00 and lo <= 0xDFFF then
              cp = 0x10000 + (cp - 0xD800) * 0x400 + (lo - 0xDC00)
              pos = pos + 6
            end
          end
          if cp >= 0xD800 and cp <= 0xDFFF then cp = 0xFFFD end
          out[#out + 1] = utf8char(cp)
        else fail("bad escape") end
      else
        local j = s:find('["\\]', pos)
        if not j then fail("unterminated string") end
        local chunk = s:sub(pos, j - 1)
        if chunk:find("[%z\1-\31]") then fail("control character in string") end
        out[#out + 1] = chunk
        pos = j
      end
    end
    return table.concat(out)
  end
  local function num()
    local n = s:match("^-?%d+%.?%d*[eE]?[-+]?%d*", pos)
    if not n or n == "" or n == "-" then fail("bad number") end
    pos = pos + #n
    local v = tonumber(n)
    if not v then fail("bad number") end
    return v
  end
  value = function(depth)
    if depth > MAX_DEPTH then fail("too deep") end
    ws()
    local c = s:sub(pos, pos)
    if c == "{" then
      pos = pos + 1
      local t = {}
      ws()
      if s:sub(pos, pos) == "}" then pos = pos + 1 return t end
      while true do
        ws()
        if s:sub(pos, pos) ~= '"' then fail("expected key") end
        local k = str()
        ws()
        if s:sub(pos, pos) ~= ":" then fail("expected :") end
        pos = pos + 1
        t[k] = value(depth + 1)
        ws()
        local d = s:sub(pos, pos)
        pos = pos + 1
        if d == "}" then return t end
        if d ~= "," then fail("expected , or }") end
      end
    elseif c == "[" then
      pos = pos + 1
      local t = Json.array({})
      ws()
      if s:sub(pos, pos) == "]" then pos = pos + 1 return t end
      local i = 0
      while true do
        i = i + 1
        t[i] = value(depth + 1)
        ws()
        local d = s:sub(pos, pos)
        pos = pos + 1
        if d == "]" then return t end
        if d ~= "," then fail("expected , or ]") end
      end
    elseif c == '"' then return str()
    elseif c == "t" and s:sub(pos, pos + 3) == "true" then pos = pos + 4 return true
    elseif c == "f" and s:sub(pos, pos + 4) == "false" then pos = pos + 5 return false
    elseif c == "n" and s:sub(pos, pos + 3) == "null" then pos = pos + 4 return nil
    elseif c:match("[-%d]") then return num()
    end
    fail("unexpected character")
  end
  local v = value(0)
  ws()
  if pos <= #s then fail("trailing data") end
  return v
end

return Json
