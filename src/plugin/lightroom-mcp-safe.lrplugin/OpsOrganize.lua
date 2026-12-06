-- Library organization: ratings, flags, labels, metadata, keywords, collections, virtual copies, import.
local LrTasks = import "LrTasks"
local LrSelection = import "LrSelection"
local LrFileUtils = import "LrFileUtils"
local LrPathUtils = import "LrPathUtils"

local Core = require "Core"
local Json = require "Json"

local reg = Core.registerOp

local function each(args, what, fn)
  local photos = Core.photos(args)
  Core.bulkCheck(#photos, what)
  Core.withWrite("AI: " .. what, function()
    for _, p in ipairs(photos) do fn(p) end
  end)
  return photos
end

reg("organize.rating", "write", function(args)
  local r = tonumber(args.rating)
  if not r or r < 0 or r > 5 or r ~= math.floor(r) then Core.fail("BAD_ARGS", "rating must be 0-5") end
  local photos = each(args, "Set rating", function(p) p:setRawMetadata("rating", r > 0 and r or nil) end)
  return { changed = #photos, rating = r }
end)

reg("organize.flag", "write", function(args)
  local v = ({ pick = 1, reject = -1, none = 0 })[args.flag or ""]
  if v == nil then Core.fail("BAD_ARGS", "flag must be pick, reject or none") end
  local photos = each(args, "Set flag", function(p) p:setRawMetadata("pickStatus", v) end)
  return { changed = #photos, flag = args.flag }
end)

local LABELS = { none = "", red = "red", yellow = "yellow", green = "green", blue = "blue", purple = "purple" }
reg("organize.label", "write", function(args)
  local v = LABELS[args.label or ""]
  if v == nil then Core.fail("BAD_ARGS", "Unknown label") end
  local photos = each(args, "Set color label", function(p) p:setRawMetadata("colorNameForLabel", v) end)
  return { changed = #photos, label = args.label }
end)

local META = { title = 500, caption = 4000, headline = 500, copyright = 500, creator = 300 }
reg("organize.metadata", "write", function(args)
  local fields = {}
  for k, max in pairs(META) do
    if args[k] ~= nil then
      if type(args[k]) ~= "string" or #args[k] > max * 4 then Core.fail("BAD_ARGS", k .. " is too long") end
      fields[k] = args[k]
    end
  end
  if next(fields) == nil then Core.fail("BAD_ARGS", "Give at least one field") end
  local photos = each(args, "Set metadata", function(p)
    for k, v in pairs(fields) do p:setRawMetadata(k, v) end
  end)
  local names = Json.array()
  for k in pairs(fields) do names[#names + 1] = k end
  table.sort(names)
  return { changed = #photos, fields = names }
end)

local function splitPath(name)
  local parts = {}
  for part in tostring(name):gmatch("[^>]+") do
    part = part:gsub("^%s+", ""):gsub("%s+$", "")
    if part ~= "" then parts[#parts + 1] = part end
  end
  if #parts == 0 or #parts > 8 then Core.fail("BAD_ARGS", "Invalid keyword: " .. tostring(name)) end
  return parts
end

--- Finds (and optionally creates, inside a write transaction) a keyword by "A > B" path.
local function keyword(name, create)
  local cat = Core.catalog()
  local parent, list = nil, cat:getKeywords()
  for _, part in ipairs(splitPath(name)) do
    local found
    for _, k in ipairs(list or {}) do
      if k:getName():lower() == part:lower() then found = k break end
    end
    if not found then
      if not create then return nil end
      found = cat:createKeyword(part, {}, true, parent, true)
    end
    parent, list = found, found:getChildren()
  end
  return parent
end

reg("organize.addKeywords", "write", function(args)
  if type(args.keywords) ~= "table" or #args.keywords == 0 then Core.fail("BAD_ARGS", "keywords required") end
  local photos = Core.photos(args)
  Core.bulkCheck(#photos, "Add keywords")
  Core.withWrite("AI: Add keywords", function()
    local kws = {}
    for i, k in ipairs(args.keywords) do kws[i] = keyword(k, true) end
    for _, p in ipairs(photos) do
      for _, k in ipairs(kws) do p:addKeyword(k) end
    end
  end)
  return { changed = #photos, keywords = args.keywords }
end)

reg("organize.removeKeywords", "write", function(args)
  if type(args.keywords) ~= "table" or #args.keywords == 0 then Core.fail("BAD_ARGS", "keywords required") end
  local kws, missing = {}, Json.array()
  for _, k in ipairs(args.keywords) do
    local kw = keyword(k, false)
    if kw then kws[#kws + 1] = kw else missing[#missing + 1] = k end
  end
  local photos = Core.photos(args)
  Core.bulkCheck(#photos, "Remove keywords")
  if #kws > 0 then
    Core.withWrite("AI: Remove keywords", function()
      for _, p in ipairs(photos) do
        for _, k in ipairs(kws) do p:removeKeyword(k) end
      end
    end)
  end
  return { changed = #photos, removed = #kws, notFound = missing }
end)

local function setByName(name)
  local set
  Core.withWrite("AI: Create collection set", function()
    set = Core.catalog():createCollectionSet(name, nil, true)
  end)
  return set
end

local function findChild(parent, name)
  for _, c in ipairs(parent:getChildCollections() or {}) do
    if c:getName() == name then return c end
  end
end

reg("organize.createCollection", "write", function(args)
  if type(args.name) ~= "string" or args.name == "" then Core.fail("BAD_ARGS", "name required") end
  local set = args.set and setByName(args.set) or nil
  local photos = args.addPhotos and Core.photos(args) or nil
  if photos then Core.bulkCheck(#photos, "Add to collection") end
  Core.withWrite("AI: Create collection", function()
    local c = Core.catalog():createCollection(args.name, set, true)
    if photos and c then c:addPhotos(photos) end
  end)
  local c = findChild(set or Core.catalog(), args.name)
  return { id = c and c.localIdentifier or nil, name = args.name, set = args.set, added = photos and #photos or 0 }
end)

local LABEL_NUM = { red = 1, yellow = 2, green = 3, blue = 4, purple = 5 }
reg("organize.createSmartCollection", "write", function(args)
  local rules = { combine = "intersect" }
  if args.minRating then rules[#rules + 1] = { criteria = "rating", operation = ">=", value = args.minRating } end
  if args.flag then rules[#rules + 1] = { criteria = "pick", operation = "==", value = ({ pick = 1, reject = -1, none = 0 })[args.flag] } end
  if args.label and args.label ~= "none" then rules[#rules + 1] = { criteria = "labelColor", operation = "==", value = LABEL_NUM[args.label] } end
  if args.keyword then rules[#rules + 1] = { criteria = "keywords", operation = "any", value = args.keyword } end
  if args.capturedInLastDays then rules[#rules + 1] = { criteria = "captureTime", operation = "inLast", value = args.capturedInLastDays, value_units = "days" } end
  if #rules == 0 then Core.fail("BAD_ARGS", "Give at least one rule") end
  local set = args.set and setByName(args.set) or nil
  Core.withWrite("AI: Create smart collection", function()
    Core.catalog():createSmartCollection(args.name, rules, set, true)
  end)
  local c = findChild(set or Core.catalog(), args.name)
  return { id = c and c.localIdentifier or nil, name = args.name, rules = #rules }
end)

local function regular(id)
  local c = Core.collectionById(id)
  if c:isSmartCollection() then Core.fail("BAD_ARGS", "This is a smart collection; its contents follow its rules") end
  return c
end

reg("organize.collectionAdd", "write", function(args)
  local c = regular(args.collectionId)
  local photos = Core.photos(args)
  Core.bulkCheck(#photos, "Add to collection")
  Core.withWrite("AI: Add to collection", function() c:addPhotos(photos) end)
  return { collection = c:getName(), added = #photos }
end)

reg("organize.collectionRemove", "write", function(args)
  local c = regular(args.collectionId)
  local photos = Core.photos(args)
  Core.bulkCheck(#photos, "Remove from collection")
  Core.withWrite("AI: Remove from collection", function() c:removePhotos(photos) end)
  return { collection = c:getName(), removed = #photos }
end)

--- Selects photos so that selection-based Lightroom commands act on them.
local function selectOnly(photos)
  local list = {}
  for i = 2, #photos do list[#list + 1] = photos[i] end
  Core.catalog():setSelectedPhotos(photos[1], list)
  LrTasks.sleep(0.3)
end

reg("organize.virtualCopy", "write", function(args)
  local photos = Core.photos(args)
  Core.bulkCheck(#photos, "Create virtual copies")
  selectOnly(photos)
  local created = Core.catalog():createVirtualCopies(args.copyName)
  local ids = Json.array()
  for _, p in ipairs(created or {}) do ids[#ids + 1] = Core.uuid(p) end
  return { created = #ids, photos = ids }
end)

reg("organize.rotate", "write", function(args)
  local photos = Core.photos(args)
  Core.bulkCheck(#photos, "Rotate")
  selectOnly(photos)
  if args.direction == "left" then LrSelection.rotateLeft() elseif args.direction == "right" then LrSelection.rotateRight()
  else Core.fail("BAD_ARGS", "direction must be left or right") end
  return { rotated = #photos, direction = args.direction }
end)

local IMPORTABLE = {}
for ext in ([[jpg jpeg tif tiff png psd psb heic heif avif jxl webp dng cr2 cr3 crw nef nrw arw srf sr2 orf raf rw2 rwl pef srw 3fr fff iiq mos x3f gpr erf mef mrw dcr kdc mp4 mov m4v avi]]):gmatch("%S+") do
  IMPORTABLE[ext] = true
end

reg("organize.import", "danger", function(args)
  if type(args.paths) ~= "table" or #args.paths == 0 then Core.fail("BAD_ARGS", "paths required") end
  local files = {}
  for _, rawPath in ipairs(args.paths) do
    local path = Core.nativePath(rawPath)
    if LrFileUtils.exists(path) == "directory" then
      Core.checkPath("media", path, true)
      local iter = args.recursive and LrFileUtils.recursiveFiles(path) or LrFileUtils.files(path)
      for f in iter do
        local name = LrPathUtils.leafName(f)
        local ext = (LrPathUtils.extension(f) or ""):lower()
        if IMPORTABLE[ext] and name:sub(1, 1) ~= "." then files[#files + 1] = f end
        if #files > 5000 then Core.fail("TOO_MANY", "More than 5000 files; import a narrower folder") end
      end
    else
      Core.checkPath("media", path, false)
      if not IMPORTABLE[(LrPathUtils.extension(path) or ""):lower()] then Core.fail("PATH_DENIED", "Not an importable file type") end
      files[#files + 1] = path
    end
  end
  local cat = Core.catalog()
  local collection = args.collectionId and regular(args.collectionId) or nil
  local added, skipped, failed, errors = {}, 0, 0, Json.array()
  for i = 1, #files, 50 do
    Core.withWrite("AI: Import photos", function()
      for j = i, math.min(i + 49, #files) do
        local f = Core.nativePath(files[j])
        if cat:findPhotoByPath(f) then
          skipped = skipped + 1
        else
          local ok, photo = LrTasks.pcall(function() return cat:addPhoto(f) end)
          if ok and photo then
            added[#added + 1] = photo
          else
            failed = failed + 1
            if #errors < 5 then errors[#errors + 1] = LrPathUtils.leafName(f) .. ": " .. Core.scrub(ok and "Lightroom returned no photo" or photo) end
          end
        end
      end
    end)
  end
  if collection and #added > 0 then
    Core.withWrite("AI: Add imported photos to collection", function() collection:addPhotos(added) end)
  end
  local ids = Json.array()
  for i = 1, math.min(#added, 200) do ids[i] = Core.uuid(added[i]) end
  return { imported = #added, alreadyInCatalog = skipped, failed = failed, errors = errors, photos = ids }
end)

reg("organize.removeFromCatalog", "danger", function(args)
  local photos = Core.photos(args)
  if #photos > 500 then Core.fail("TOO_MANY", "At most 500 photos at a time") end
  selectOnly(photos)
  LrSelection.removeFromCatalog()
  return { removedRequested = #photos, note = "Files on disk were not deleted." }
end)

return true
