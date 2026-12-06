-- System, catalog and selection operations.
local LrApplication = import "LrApplication"
local LrApplicationView = import "LrApplicationView"
local LrDate = import "LrDate"
local LrTasks = import "LrTasks"

local Core = require "Core"
local Json = require "Json"
local Base64 = require "Base64"

local reg = Core.registerOp

-- ---- helpers ---------------------------------------------------------------------------

local LABELS = { red = "red", yellow = "yellow", green = "green", blue = "blue", purple = "purple" }
local function labelOf(v)
  v = type(v) == "string" and v:lower() or ""
  return LABELS[v] or "none"
end
local function flagOf(v)
  if v == 1 then return "pick" elseif v == -1 then return "reject" end
  return "none"
end
local function isoDate(t)
  if type(t) ~= "number" then return nil end
  local ok, s = pcall(LrDate.timeToW3CDate, t)
  return ok and s or nil
end

--- Short summary of many photos with batch metadata calls.
local function summaries(photos)
  local cat = Core.catalog()
  local raw = cat:batchGetRawMetadata(photos, { "uuid", "rating", "pickStatus", "colorNameForLabel", "captureTime", "fileFormat", "isVirtualCopy" })
  local fmt = cat:batchGetFormattedMetadata(photos, { "fileName", "copyName" })
  local out = Json.array()
  for i, p in ipairs(photos) do
    local r, f = raw[p] or {}, fmt[p] or {}
    out[i] = {
      id = r.uuid, fileName = f.fileName, copyName = (f.copyName ~= "" and f.copyName) or nil, type = r.fileFormat,
      rating = r.rating or 0, flag = flagOf(r.pickStatus), label = labelOf(r.colorNameForLabel),
      captured = isoDate(r.captureTime), virtualCopy = r.isVirtualCopy or false,
    }
  end
  return out
end
Core.summaries = summaries

local function page(list, args)
  local offset = tonumber(args.offset) or 0
  local limit = math.min(tonumber(args.limit) or 100, 500)
  local out = {}
  for i = offset + 1, math.min(#list, offset + limit) do out[#out + 1] = list[i] end
  return out, #list
end

-- ---- system ------------------------------------------------------------------------------

reg("system.ping", "read", function()
  local cat = Core.catalog()
  local target = cat:getTargetPhoto()
  return {
    lrVersion = LrApplication.versionString(), pluginVersion = Core.VERSION, module = LrApplicationView.getCurrentModuleName(),
    catalog = Core.baseName(cat:getPath()), selected = #(cat:getTargetPhotos() or {}), activePhoto = target and Core.uuid(target) or nil,
  }
end)

reg("system.module", "write", function(args)
  if args.module ~= "library" and args.module ~= "develop" then Core.fail("BAD_ARGS", "module must be library or develop") end
  LrApplicationView.switchToModule(args.module)
  LrTasks.sleep(0.5)
  return { module = LrApplicationView.getCurrentModuleName() }
end)

-- The user approved the folder in Core.run's dialog; the server records the grant.
reg("system.grantFolder", "danger", function(args)
  return { granted = true, path = args.path }
end)

reg("batch.run", "write", function(args)
  local steps = type(args.steps) == "table" and args.steps or {}
  if #steps == 0 or #steps > 100 then Core.fail("BAD_ARGS", "1 to 100 steps") end
  local results = Json.array()
  for i, step in ipairs(steps) do
    local ok, res = LrTasks.pcall(Core.runStep, step.op, step.args)
    if ok then
      results[i] = { step = i - 1, ok = true, data = res }
    else
      local code = type(res) == "table" and res.code or "LR_ERROR"
      local message = Core.scrub(type(res) == "table" and res.message or res)
      results[i] = { step = i - 1, ok = false, code = code, message = message }
      if args.stopOnError ~= false then break end
    end
  end
  return { steps = results }
end)

-- ---- catalog -------------------------------------------------------------------------------

reg("catalog.info", "read", function()
  local cat = Core.catalog()
  local target = cat:getTargetPhoto()
  return {
    catalog = Core.baseName(cat:getPath()), photos = #(cat:getAllPhotos() or {}), module = LrApplicationView.getCurrentModuleName(),
    selected = #(cat:getTargetPhotos() or {}), activePhoto = target and Core.uuid(target) or nil, lrVersion = LrApplication.versionString(),
  }
end)

local function folderTree(folder, depth, maxDepth)
  local node = { name = folder:getName(), path = folder:getPath(), photos = #(folder:getPhotos(false) or {}) }
  if depth < maxDepth then
    local kids = Json.array()
    for _, c in ipairs(folder:getChildren() or {}) do kids[#kids + 1] = folderTree(c, depth + 1, maxDepth) end
    if #kids > 0 then node.children = kids end
  end
  return node
end

reg("catalog.folders", "read", function(args)
  local maxDepth = math.min(tonumber(args.depth) or 3, 8)
  local out = Json.array()
  for _, f in ipairs(Core.catalog():getFolders() or {}) do out[#out + 1] = folderTree(f, 1, maxDepth) end
  return { folders = out }
end)

local function collectionTree(parent)
  local out = Json.array()
  for _, set in ipairs(parent:getChildCollectionSets() or {}) do
    out[#out + 1] = { name = set:getName(), set = true, id = set.localIdentifier, children = collectionTree(set) }
  end
  for _, c in ipairs(parent:getChildCollections() or {}) do
    out[#out + 1] = { name = c:getName(), id = c.localIdentifier, smart = c:isSmartCollection(), photos = #(c:getPhotos() or {}) }
  end
  return out
end

reg("catalog.collections", "read", function()
  return { collections = collectionTree(Core.catalog()) }
end)

--- Finds a collection anywhere in the tree by localIdentifier.
function Core.collectionById(id)
  local function walk(parent)
    for _, c in ipairs(parent:getChildCollections() or {}) do
      if c.localIdentifier == id then return c end
    end
    for _, s in ipairs(parent:getChildCollectionSets() or {}) do
      local found = walk(s)
      if found then return found end
    end
  end
  local c = walk(Core.catalog())
  if not c then Core.fail("NOT_FOUND", "No collection with id " .. tostring(id)) end
  return c
end

local function keywordTree(kws, depth, maxDepth)
  local out = Json.array()
  for _, k in ipairs(kws or {}) do
    local node = { name = k:getName() }
    local syn = k:getSynonyms()
    if type(syn) == "table" and #syn > 0 then node.synonyms = syn end
    if depth < maxDepth then
      local kids = k:getChildren()
      if kids and #kids > 0 then node.children = keywordTree(kids, depth + 1, maxDepth) end
    end
    out[#out + 1] = node
  end
  return out
end

reg("catalog.keywords", "read", function(args)
  return { keywords = keywordTree(Core.catalog():getKeywords(), 1, math.min(tonumber(args.depth) or 4, 8)) }
end)

local TYPES = { raw = { RAW = true }, dng = { DNG = true }, jpeg = { JPG = true, JPEG = true }, tiff = { TIFF = true }, psd = { PSD = true },
  heic = { HEIC = true, HEIF = true }, png = { PNG = true }, video = { VIDEO = true } }

local function dayStart(s)
  local y, m, d = s:match("^(%d%d%d%d)%-(%d%d)%-(%d%d)$")
  if not y then Core.fail("BAD_ARGS", "Dates must be YYYY-MM-DD") end
  return LrDate.timeFromComponents(tonumber(y), tonumber(m), tonumber(d), 0, 0, 0, "local")
end

local function contains(hay, needle)
  if not needle or needle == "" then return true end
  return type(hay) == "string" and hay:lower():find(needle:lower(), 1, true) ~= nil
end

reg("catalog.search", "read", function(args)
  local cat = Core.catalog()
  local photos
  if args.collectionId then
    photos = Core.collectionById(args.collectionId):getPhotos()
  elseif args.folderPath then
    local f = cat:getFolderByPath(args.folderPath)
    if not f then Core.fail("NOT_FOUND", "No catalog folder with that path (use folders_list)") end
    photos = f:getPhotos(true)
  else
    photos = cat:getAllPhotos()
  end
  photos = photos or {}
  if #photos > 300000 then Core.fail("TOO_MANY", "Narrow the search with folderPath or collectionId") end
  local raw = cat:batchGetRawMetadata(photos, { "uuid", "rating", "pickStatus", "colorNameForLabel", "captureTime", "fileFormat", "isVirtualCopy" })
  local needFmt = args.keyword or args.fileName or args.camera or args.lens
  local fmt = needFmt and cat:batchGetFormattedMetadata(photos, { "fileName", "keywordTags", "cameraModel", "lens" }) or {}
  local after = args.capturedAfter and dayStart(args.capturedAfter)
  local before = args.capturedBefore and (dayStart(args.capturedBefore) + 86400)
  local flagWant = ({ pick = 1, reject = -1, none = 0 })[args.flag or ""]
  local matched = {}
  for _, p in ipairs(photos) do
    local r, f = raw[p] or {}, fmt[p] or {}
    local ok = true
    local rating = r.rating or 0
    if args.minRating and rating < args.minRating then ok = false end
    if ok and args.maxRating and rating > args.maxRating then ok = false end
    if ok and flagWant ~= nil and (r.pickStatus or 0) ~= flagWant then ok = false end
    if ok and args.label and labelOf(r.colorNameForLabel) ~= args.label then ok = false end
    if ok and args.fileType and not (TYPES[args.fileType] or {})[tostring(r.fileFormat or ""):upper()] then ok = false end
    if ok and after and (type(r.captureTime) ~= "number" or r.captureTime < after) then ok = false end
    if ok and before and (type(r.captureTime) ~= "number" or r.captureTime >= before) then ok = false end
    if ok and args.virtualCopies == "exclude" and r.isVirtualCopy then ok = false end
    if ok and args.virtualCopies == "only" and not r.isVirtualCopy then ok = false end
    if ok and needFmt then
      ok = contains(f.keywordTags, args.keyword) and contains(f.fileName, args.fileName) and contains(f.cameraModel, args.camera) and contains(f.lens, args.lens)
    end
    if ok then matched[#matched + 1] = { p = p, t = r.captureTime or 0, r = rating, n = "" } end
  end
  local sort = args.sort or "captureTime"
  if sort == "fileName" then
    local names = cat:batchGetFormattedMetadata((function() local l = {} for i, m in ipairs(matched) do l[i] = m.p end return l end)(), { "fileName" })
    for _, m in ipairs(matched) do m.n = (names[m.p] or {}).fileName or "" end
    table.sort(matched, function(a, b) return a.n < b.n end)
  elseif sort == "rating" then
    table.sort(matched, function(a, b) if a.r == b.r then return a.t < b.t end return a.r > b.r end)
  else
    table.sort(matched, function(a, b) return a.t < b.t end)
  end
  local slice, total = page(matched, args)
  local list = {}
  for i, m in ipairs(slice) do list[i] = m.p end
  return { total = total, scanned = #photos, offset = tonumber(args.offset) or 0, photos = summaries(list) }
end)

-- ---- selection and details ------------------------------------------------------------------

reg("photo.selection", "read", function(args)
  local cat = Core.catalog()
  local sel = cat:getTargetPhotos() or {}
  local target = cat:getTargetPhoto()
  local slice, total = page(sel, args)
  return { total = total, activePhoto = target and Core.uuid(target) or nil, photos = summaries(slice) }
end)

reg("photo.select", "write", function(args)
  local photos = Core.photos(args)
  local first = table.remove(photos, 1)
  Core.catalog():setSelectedPhotos(first, photos)
  LrTasks.sleep(0.2)
  return { selected = #photos + 1, activePhoto = Core.uuid(first) }
end)

local DEV_SUMMARY = { "ProcessVersion", "CameraProfile", "WhiteBalance", "Temperature", "Tint", "IncrementalTemperature", "IncrementalTint",
  "Exposure2012", "Contrast2012", "Highlights2012", "Shadows2012", "Whites2012", "Blacks2012", "Texture", "Clarity2012", "Dehaze",
  "Vibrance", "Saturation", "ConvertToGrayscale", "HasCrop", "CropAngle", "LensProfileEnable", "PostCropVignetteAmount", "GrainAmount" }

reg("photo.info", "read", function(args)
  local p = Core.photo(args)
  local function fmt(k) local ok, v = LrTasks.pcall(function() return p:getFormattedMetadata(k) end) return ok and v ~= "" and v or nil end
  local function raw(k) local ok, v = LrTasks.pcall(function() return p:getRawMetadata(k) end) return ok and v or nil end
  local kws = Json.array()
  for _, k in ipairs(raw("keywords") or {}) do kws[#kws + 1] = k:getName() end
  local cols = Json.array()
  for _, c in ipairs(p:getContainedCollections() or {}) do cols[#cols + 1] = { id = c.localIdentifier, name = c:getName() } end
  local dev = {}
  local okDev, settings = LrTasks.pcall(function() return p:getDevelopSettings() end)
  if okDev and type(settings) == "table" then
    for _, k in ipairs(DEV_SUMMARY) do if settings[k] ~= nil then dev[k] = settings[k] end end
  end
  local dims = raw("dimensions")
  return {
    id = raw("uuid"), fileName = fmt("fileName"), copyName = fmt("copyName"), type = raw("fileFormat"), virtualCopy = raw("isVirtualCopy") or false,
    width = type(dims) == "table" and dims.width or nil, height = type(dims) == "table" and dims.height or nil,
    captured = isoDate(raw("captureTime")), camera = fmt("cameraModel"), lens = fmt("lens"), shutter = fmt("exposure"),
    aperture = fmt("aperture"), iso = fmt("isoSpeedRating"), focalLength = fmt("focalLength"), hasGps = raw("gps") ~= nil,
    rating = raw("rating") or 0, flag = flagOf(raw("pickStatus")), label = labelOf(raw("colorNameForLabel")),
    title = fmt("title"), caption = fmt("caption"), headline = fmt("headline"), copyright = fmt("copyright"), creator = fmt("creator"),
    keywords = kws, collections = cols, develop = dev,
  }
end)

reg("photo.preview", "read", function(args)
  local p = Core.photo(args)
  local size = math.min(tonumber(args.size) or Core.config.previewMaxPx, Core.config.previewMaxPx)
  local done, jpeg, err = false, nil, nil
  local holder = p:requestJpegThumbnail(size, size, function(data, msg)
    if data then jpeg = data else err = msg end
    done = true
  end)
  local waited = 0
  while not done and waited < 30 do
    LrTasks.sleep(0.1)
    waited = waited + 0.1
  end
  holder = nil
  if not jpeg then Core.fail("PREVIEW_FAILED", "Lightroom did not render a preview" .. (err and (": " .. Core.scrub(err)) or "")) end
  if #jpeg > 8 * 1024 * 1024 then Core.fail("PREVIEW_FAILED", "Preview too large") end
  return { photo = Core.uuid(p), fileName = p:getFormattedMetadata("fileName"), jpegBase64 = Base64.encode(jpeg), width = size, height = size }
end)

return true
