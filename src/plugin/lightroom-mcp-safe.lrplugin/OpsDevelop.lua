--[[
  Develop operations. Every written setting must be in the allowlist below with a value in range;
  the server keeps the same list (src/server/tools/develop.ts) and a contract test compares them.
]]
local LrApplication = import "LrApplication"
local LrDevelopController = import "LrDevelopController"
local LrApplicationView = import "LrApplicationView"
local LrTasks = import "LrTasks"

local Core = require "Core"
local Json = require "Json"

local reg = Core.registerOp
local M = {}

-- BEGIN ALLOWLIST (generated from src/server/tools/develop.ts; keep in sync)
M.NUMERIC = {
  Temperature = { 1500, 50000 },
  Tint = { -150, 150 },
  Exposure2012 = { -5, 5 },
  Contrast2012 = { -100, 100 },
  Highlights2012 = { -100, 100 },
  Shadows2012 = { -100, 100 },
  Whites2012 = { -100, 100 },
  Blacks2012 = { -100, 100 },
  Texture = { -100, 100 },
  Clarity2012 = { -100, 100 },
  Dehaze = { -100, 100 },
  Vibrance = { -100, 100 },
  Saturation = { -100, 100 },
  ProfileAmount = { 0, 200 },
  ParametricShadows = { -100, 100 },
  ParametricDarks = { -100, 100 },
  ParametricLights = { -100, 100 },
  ParametricHighlights = { -100, 100 },
  ParametricShadowSplit = { 10, 70 },
  ParametricMidtoneSplit = { 20, 80 },
  ParametricHighlightSplit = { 30, 90 },
  ColorGradeShadowHue = { 0, 359 },
  ColorGradeShadowSat = { 0, 100 },
  ColorGradeShadowLum = { -100, 100 },
  ColorGradeMidtoneHue = { 0, 359 },
  ColorGradeMidtoneSat = { 0, 100 },
  ColorGradeMidtoneLum = { -100, 100 },
  ColorGradeHighlightHue = { 0, 359 },
  ColorGradeHighlightSat = { 0, 100 },
  ColorGradeHighlightLum = { -100, 100 },
  ColorGradeGlobalHue = { 0, 359 },
  ColorGradeGlobalSat = { 0, 100 },
  ColorGradeGlobalLum = { -100, 100 },
  ColorGradeBlending = { 0, 100 },
  SplitToningBalance = { -100, 100 },
  Sharpness = { 0, 150 },
  SharpenRadius = { 0.5, 3 },
  SharpenDetail = { 0, 100 },
  SharpenEdgeMasking = { 0, 100 },
  LuminanceSmoothing = { 0, 100 },
  LuminanceNoiseReductionDetail = { 0, 100 },
  LuminanceNoiseReductionContrast = { 0, 100 },
  ColorNoiseReduction = { 0, 100 },
  ColorNoiseReductionDetail = { 0, 100 },
  ColorNoiseReductionSmoothness = { 0, 100 },
  PostCropVignetteAmount = { -100, 100 },
  PostCropVignetteMidpoint = { 0, 100 },
  PostCropVignetteRoundness = { -100, 100 },
  PostCropVignetteFeather = { 0, 100 },
  PostCropVignetteHighlightContrast = { 0, 100 },
  PostCropVignetteStyle = { 1, 3 },
  GrainAmount = { 0, 100 },
  GrainSize = { 0, 100 },
  GrainFrequency = { 0, 100 },
  LensProfileEnable = { 0, 1 },
  AutoLateralCA = { 0, 1 },
  LensManualDistortionAmount = { -100, 100 },
  VignetteAmount = { -100, 100 },
  VignetteMidpoint = { 0, 100 },
  DefringePurpleAmount = { 0, 20 },
  DefringeGreenAmount = { 0, 20 },
  PerspectiveUpright = { 0, 5 },
  PerspectiveVertical = { -100, 100 },
  PerspectiveHorizontal = { -100, 100 },
  PerspectiveRotate = { -10, 10 },
  PerspectiveScale = { 50, 150 },
  PerspectiveAspect = { -100, 100 },
  PerspectiveX = { -100, 100 },
  PerspectiveY = { -100, 100 },
  ShadowTint = { -100, 100 },
  RedHue = { -100, 100 },
  RedSaturation = { -100, 100 },
  GreenHue = { -100, 100 },
  GreenSaturation = { -100, 100 },
  BlueHue = { -100, 100 },
  BlueSaturation = { -100, 100 },
  CropTop = { 0, 1 },
  CropLeft = { 0, 1 },
  CropBottom = { 0, 1 },
  CropRight = { 0, 1 },
  CropAngle = { -45, 45 },
  HueAdjustmentRed = { -100, 100 },
  SaturationAdjustmentRed = { -100, 100 },
  LuminanceAdjustmentRed = { -100, 100 },
  GrayMixerRed = { -100, 100 },
  HueAdjustmentOrange = { -100, 100 },
  SaturationAdjustmentOrange = { -100, 100 },
  LuminanceAdjustmentOrange = { -100, 100 },
  GrayMixerOrange = { -100, 100 },
  HueAdjustmentYellow = { -100, 100 },
  SaturationAdjustmentYellow = { -100, 100 },
  LuminanceAdjustmentYellow = { -100, 100 },
  GrayMixerYellow = { -100, 100 },
  HueAdjustmentGreen = { -100, 100 },
  SaturationAdjustmentGreen = { -100, 100 },
  LuminanceAdjustmentGreen = { -100, 100 },
  GrayMixerGreen = { -100, 100 },
  HueAdjustmentAqua = { -100, 100 },
  SaturationAdjustmentAqua = { -100, 100 },
  LuminanceAdjustmentAqua = { -100, 100 },
  GrayMixerAqua = { -100, 100 },
  HueAdjustmentBlue = { -100, 100 },
  SaturationAdjustmentBlue = { -100, 100 },
  LuminanceAdjustmentBlue = { -100, 100 },
  GrayMixerBlue = { -100, 100 },
  HueAdjustmentPurple = { -100, 100 },
  SaturationAdjustmentPurple = { -100, 100 },
  LuminanceAdjustmentPurple = { -100, 100 },
  GrayMixerPurple = { -100, 100 },
  HueAdjustmentMagenta = { -100, 100 },
  SaturationAdjustmentMagenta = { -100, 100 },
  LuminanceAdjustmentMagenta = { -100, 100 },
  GrayMixerMagenta = { -100, 100 },
}
M.BOOLEAN = { ConvertToGrayscale = true, HasCrop = true, CropConstrainToWarp = true }
M.STRING = { WhiteBalance = true, CameraProfile = true }
M.CURVE = { ToneCurvePV2012 = true, ToneCurvePV2012Red = true, ToneCurvePV2012Green = true, ToneCurvePV2012Blue = true }
M.LOCAL = { local_Exposure = true, local_Contrast = true, local_Highlights = true, local_Shadows = true, local_Whites2012 = true, local_Blacks2012 = true, local_Texture = true, local_Clarity = true, local_Dehaze = true, local_Saturation = true, local_Temperature = true, local_Tint = true, local_Sharpness = true, local_LuminanceNoise = true, local_Hue = true, local_Amount = true }
-- END ALLOWLIST

local RAW_TYPES = { RAW = true, DNG = true }

local function isRaw(photo)
  local ok, t = LrTasks.pcall(function() return photo:getRawMetadata("fileFormat") end)
  return ok and RAW_TYPES[tostring(t or ""):upper()] == true
end

--- Validates a settings table against the allowlist; returns a clean copy.
function M.validate(settings)
  if type(settings) ~= "table" then Core.fail("BAD_ARGS", "settings must be an object") end
  local out, n = {}, 0
  for k, v in pairs(settings) do
    if type(k) ~= "string" then Core.fail("BAD_ARGS", "Invalid setting name") end
    local range = M.NUMERIC[k]
    if range then
      if type(v) ~= "number" or v ~= v or v < range[1] or v > range[2] then Core.fail("BAD_ARGS", k .. " must be from " .. range[1] .. " to " .. range[2]) end
    elseif M.BOOLEAN[k] then
      if type(v) ~= "boolean" then Core.fail("BAD_ARGS", k .. " must be true or false") end
    elseif M.STRING[k] then
      if type(v) ~= "string" or #v == 0 or #v > 240 or v:find("[%z\1-\31]") then Core.fail("BAD_ARGS", k .. " has an invalid value") end
    elseif M.CURVE[k] then
      if type(v) ~= "table" or #v < 4 or #v % 2 ~= 0 or #v > 64 then Core.fail("BAD_ARGS", k .. " must be x,y pairs") end
      for _, c in ipairs(v) do
        if type(c) ~= "number" or c < 0 or c > 255 then Core.fail("BAD_ARGS", k .. " values must be 0-255") end
      end
      v = Json.array({ unpack(v) })
    else
      Core.fail("BAD_ARGS", "Develop setting " .. k .. " is not allowed")
    end
    out[k] = v
    n = n + 1
  end
  return out, n
end

-- Setting groups for reading and copying.
local GROUPS = {
  basic = { "^WhiteBalance$", "^Temperature$", "^Tint$", "^Incremental", "2012$", "^Texture$", "^Dehaze$", "^Vibrance$", "^Saturation$", "^ProcessVersion$" },
  toneCurve = { "^Parametric", "^ToneCurve" },
  hsl = { "^HueAdjustment", "^SaturationAdjustment", "^LuminanceAdjustment", "^GrayMixer", "^ConvertToGrayscale$" },
  colorGrading = { "^ColorGrade", "^SplitToning" },
  detail = { "^Sharpen", "^Sharpness$", "^LuminanceSmoothing$", "^LuminanceNoise", "^ColorNoise" },
  effects = { "^PostCropVignette", "^Grain" },
  lens = { "^LensProfile", "^AutoLateralCA$", "^LensManual", "^Vignette", "^Defringe", "^ChromaticAberration" },
  transform = { "^Perspective", "^Upright" },
  calibration = { "^ShadowTint$", "^RedHue$", "^RedSaturation$", "^GreenHue$", "^GreenSaturation$", "^BlueHue$", "^BlueSaturation$" },
  crop = { "^Crop", "^HasCrop$" },
  profile = { "^CameraProfile$", "^ProfileAmount$" },
}
-- Big or internal structures never returned or copied.
local NEVER = { RetouchAreas = true, MaskGroupBasedCorrections = true, CircularGradientBasedCorrections = true, GradientBasedCorrections = true,
  PaintBasedCorrections = true, LookTable = true, Look = true, RedEyeInfo = true, RetouchInfo = true }

local function inGroup(key, group)
  for _, pat in ipairs(GROUPS[group] or {}) do
    if key:find(pat) then return true end
  end
  return false
end

local function plain(v)
  local t = type(v)
  if t == "number" or t == "boolean" then return v end
  if t == "string" then return #v > 160 and (v:sub(1, 160) .. "...") or v end
  if t == "table" and #v > 0 and #v <= 64 and type(v[1]) == "number" then return Json.array({ unpack(v) }) end
  return nil
end

reg("develop.get", "read", function(args)
  local p = Core.photo(args)
  local s = p:getDevelopSettings() or {}
  local out, count = {}, 0
  local group = args.group or "basic"
  if type(args.keys) == "table" and #args.keys > 0 then
    for _, k in ipairs(args.keys) do
      if type(k) == "string" and not NEVER[k] then out[k] = plain(s[k]) end
    end
  else
    for k, v in pairs(s) do
      if type(k) == "string" and not NEVER[k] and (group == "all" or inGroup(k, group)) and count < 400 then
        local pv = plain(v)
        if pv ~= nil then out[k] = pv; count = count + 1 end
      end
    end
  end
  return { photo = Core.uuid(p), raw = isRaw(p), group = group, settings = out }
end)

local function snapshotAll(photos, name)
  local made = 0
  for _, p in ipairs(photos) do
    local ok = LrTasks.pcall(function() p:createDevelopSnapshot(name, false) end)
    if ok then made = made + 1 end
  end
  return made
end

--- Applies settings to photos in one undo step; handles raw vs. non-raw white balance.
function M.apply(photos, settings, historyName, opts)
  opts = opts or {}
  local notes = Json.array()
  local snapshots = 0
  Core.withWrite("AI: " .. historyName, function()
    if opts.snapshot then snapshots = snapshotAll(photos, "Before AI edit") end
    for _, p in ipairs(photos) do
      local s = {}
      for k, v in pairs(settings) do s[k] = v end
      if not isRaw(p) then
        if s.Temperature then s.Temperature = nil; notes[#notes + 1] = "Kelvin temperature skipped on non-raw photos" end
        if s.Tint then s.IncrementalTint = s.Tint; s.Tint = nil end
        if opts.relativeTemperature then s.IncrementalTemperature = opts.relativeTemperature end
      elseif opts.relativeTemperature then
        notes[#notes + 1] = "Relative temperature skipped on raw photos (use Kelvin)"
      end
      if next(s) ~= nil then p:applyDevelopSettings(s, historyName) end
    end
  end)
  local uniq, seen = Json.array(), {}
  for _, n in ipairs(notes) do if not seen[n] then seen[n] = true; uniq[#uniq + 1] = n end end
  return { changed = #photos, snapshots = snapshots, notes = uniq }
end

reg("develop.set", "write", function(args)
  local photos = Core.photos(args)
  local settings, n = M.validate(args.settings or {})
  local rel = args.relativeTemperature
  if rel ~= nil and (type(rel) ~= "number" or rel < -150 or rel > 150) then Core.fail("BAD_ARGS", "relative temperature must be -150..150") end
  if n == 0 and rel == nil then Core.fail("BAD_ARGS", "Nothing to change") end
  Core.bulkCheck(#photos, "Develop")
  local snapshot = args.snapshot
  if snapshot == nil then snapshot = #photos > 1 end
  local name = type(args.historyName) == "string" and args.historyName:sub(1, 80) or "AI develop"
  local res = M.apply(photos, settings, name, { snapshot = snapshot, relativeTemperature = rel })
  local keys = Json.array()
  for k in pairs(settings) do keys[#keys + 1] = k end
  table.sort(keys)
  res.settings = keys
  return res
end)

local function cropFor(photo, args)
  if args.reset then return { HasCrop = false, CropLeft = 0, CropTop = 0, CropRight = 1, CropBottom = 1, CropAngle = 0 } end
  local s = {}
  if args.rect then
    local r = args.rect
    if r.right <= r.left or r.bottom <= r.top then Core.fail("BAD_ARGS", "rect must have right > left and bottom > top") end
    s.CropLeft, s.CropTop, s.CropRight, s.CropBottom, s.HasCrop = r.left, r.top, r.right, r.bottom, true
  elseif args.aspect then
    local aw, ah = args.aspect:match("^([%d%.]+):([%d%.]+)$")
    aw, ah = tonumber(aw), tonumber(ah)
    if not aw or not ah or aw <= 0 or ah <= 0 then Core.fail("BAD_ARGS", "aspect must look like 4:5") end
    local dims = photo:getRawMetadata("dimensions") or {}
    local W, H = tonumber(dims.width), tonumber(dims.height)
    if not W or not H or W <= 0 or H <= 0 then Core.fail("FAILED", "Photo dimensions unknown") end
    local orient = tostring(photo:getRawMetadata("orientation") or "AB")
    local rotated = orient == "BC" or orient == "DA"
    local pos = args.position or "center"
    if rotated and pos ~= "center" then Core.fail("BAD_ARGS", "For rotated photos only position center is supported") end
    local target, R = aw / ah, W / H
    local fw, fh = 1, 1
    if R > target then fw = target / R else fh = R / target end
    if rotated then fw, fh = fh, fw end
    local left, top = (1 - fw) / 2, (1 - fh) / 2
    if pos == "top" then top = 0 elseif pos == "bottom" then top = 1 - fh elseif pos == "left" then left = 0 elseif pos == "right" then left = 1 - fw end
    s.CropLeft, s.CropTop, s.CropRight, s.CropBottom, s.HasCrop = left, top, left + fw, top + fh, true
  end
  if args.angle then s.CropAngle = args.angle; s.HasCrop = true end
  if next(s) == nil then Core.fail("BAD_ARGS", "Give aspect, rect, angle or reset") end
  return s
end

reg("develop.crop", "write", function(args)
  local photos = Core.photos(args)
  Core.bulkCheck(#photos, "Crop")
  Core.withWrite("AI: Crop", function()
    if args.snapshot then snapshotAll(photos, "Before AI crop") end
    for _, p in ipairs(photos) do
      local s = M.validate(cropFor(p, args))
      p:applyDevelopSettings(s, "AI crop")
    end
  end)
  return { changed = #photos }
end)

reg("develop.auto", "write", function(args)
  local photos = Core.photos(args)
  Core.bulkCheck(#photos, "Auto settings")
  local tone = args.tone ~= false
  local wb = args.whiteBalance == true
  if not tone and not wb then Core.fail("BAD_ARGS", "Choose tone and/or whiteBalance") end
  local cat = Core.catalog()
  local before = cat:getTargetPhotos()
  local done = 0
  for _, p in ipairs(photos) do
    Core.openInDevelop(p)
    if tone then LrDevelopController.setAutoTone() end
    if wb then LrDevelopController.setAutoWhiteBalance() end
    LrTasks.sleep(0.3)
    done = done + 1
  end
  if before and #before > 0 and #before <= 500 then
    local rest = {}
    for i = 2, #before do rest[#rest + 1] = before[i] end
    LrTasks.pcall(function() cat:setSelectedPhotos(before[1], rest) end)
  end
  return { changed = done, tone = tone, whiteBalance = wb }
end)

local DEFAULT_COPY = { "basic", "toneCurve", "hsl", "colorGrading", "detail", "effects", "lens", "calibration", "profile" }

reg("develop.copy", "write", function(args)
  local source = Core.photoByUuid(args.source)
  local targets = Core.photos(args)
  local groups = (type(args.groups) == "table" and #args.groups > 0) and args.groups or DEFAULT_COPY
  for _, g in ipairs(groups) do
    if not GROUPS[g] then Core.fail("BAD_ARGS", "Unknown group " .. tostring(g)) end
  end
  local src = source:getDevelopSettings() or {}
  local s = {}
  for k, v in pairs(src) do
    if type(k) == "string" and not NEVER[k] and k ~= "ProcessVersion" then
      for _, g in ipairs(groups) do
        if inGroup(k, g) then s[k] = v break end
      end
    end
  end
  local list = {}
  for _, p in ipairs(targets) do if p ~= source then list[#list + 1] = p end end
  if #list == 0 then Core.fail("BAD_ARGS", "No target photos besides the source") end
  Core.bulkCheck(#list, "Sync settings")
  local snapshot = args.snapshot
  if snapshot == nil then snapshot = true end
  local srcRaw = isRaw(source)
  local notes = Json.array()
  Core.withWrite("AI: Sync settings", function()
    if snapshot then snapshotAll(list, "Before AI sync") end
    for _, p in ipairs(list) do
      local copy = {}
      for k, v in pairs(s) do copy[k] = v end
      if srcRaw ~= isRaw(p) then
        copy.Temperature, copy.Tint, copy.IncrementalTemperature, copy.IncrementalTint, copy.WhiteBalance = nil, nil, nil, nil, nil
        notes[1] = "White balance not copied between raw and non-raw photos"
      end
      p:applyDevelopSettings(copy, "AI sync")
    end
  end)
  return { changed = #list, groups = groups, notes = notes }
end)

reg("develop.presets", "read", function(args)
  local out = Json.array()
  for _, folder in ipairs(LrApplication.developPresetFolders() or {}) do
    local name = folder:getName()
    if not args.folder or name == args.folder then
      local presets = Json.array()
      for _, p in ipairs(folder:getDevelopPresets() or {}) do
        presets[#presets + 1] = { id = p:getUuid(), name = p:getName() }
        if #presets >= 500 then break end
      end
      out[#out + 1] = { folder = name, presets = presets }
    end
  end
  return { folders = out }
end)

reg("develop.applyPreset", "write", function(args)
  local preset = LrApplication.developPresetByUuid(args.presetId)
  if not preset then Core.fail("NOT_FOUND", "No develop preset with that id (use presets_list)") end
  local photos = Core.photos(args)
  Core.bulkCheck(#photos, "Apply preset")
  local snapshot = args.snapshot
  if snapshot == nil then snapshot = #photos > 1 end
  Core.withWrite("AI: Apply preset " .. preset:getName(), function()
    if snapshot then snapshotAll(photos, "Before AI preset") end
    for _, p in ipairs(photos) do p:applyDevelopPreset(preset, _PLUGIN) end
  end)
  return { changed = #photos, preset = preset:getName() }
end)

reg("develop.snapshot", "write", function(args)
  local photos = Core.photos(args)
  if type(args.name) ~= "string" or args.name == "" then Core.fail("BAD_ARGS", "name required") end
  Core.bulkCheck(#photos, "Create snapshots")
  local made = 0
  Core.withWrite("AI: Create snapshot", function() made = snapshotAll(photos, args.name:sub(1, 80)) end)
  if made == 0 then Core.fail("FAILED", "Lightroom did not create the snapshot") end
  return { created = made, name = args.name }
end)

reg("develop.reset", "danger", function(args)
  local photos = Core.photos(args)
  if #photos > 200 then Core.fail("TOO_MANY", "At most 200 photos at a time") end
  local done = 0
  for _, p in ipairs(photos) do
    Core.openInDevelop(p)
    LrDevelopController.resetAllDevelopAdjustments()
    LrTasks.sleep(0.2)
    done = done + 1
  end
  return { reset = done }
end)

-- ---- masks ---------------------------------------------------------------------------------

local LOCAL_RANGE = { local_Exposure = { -4, 4 }, local_Hue = { -180, 180 }, local_Amount = { 0, 200 } }

local function applyLocal(localSettings)
  local applied = Json.array()
  for k, v in pairs(localSettings or {}) do
    if not M.LOCAL[k] then Core.fail("BAD_ARGS", "Local setting " .. tostring(k) .. " is not allowed") end
    local r = LOCAL_RANGE[k] or { -100, 100 }
    if type(v) ~= "number" or v < r[1] or v > r[2] then Core.fail("BAD_ARGS", k .. " must be from " .. r[1] .. " to " .. r[2]) end
  end
  for k, v in pairs(localSettings or {}) do
    LrDevelopController.setValue(k, v)
    applied[#applied + 1] = k
  end
  return applied
end

local function maskId(v)
  if type(v) == "number" then return v end
  if type(v) == "string" and #v > 0 and #v <= 80 then return tonumber(v) or v end
  Core.fail("BAD_ARGS", "maskId required")
end

local function maskList()
  local raw = LrDevelopController.getAllMasks() or {}
  local out = Json.array()
  for i, m in ipairs(raw) do
    if type(m) == "table" then
      local item = {}
      for k, v in pairs(m) do
        if type(k) == "string" and (type(v) == "string" or type(v) == "number" or type(v) == "boolean") then item[k] = v end
      end
      out[#out + 1] = item
    else
      out[#out + 1] = { id = m, index = i }
    end
  end
  return out
end

reg("mask.list", "read", function(args)
  local p = Core.photo(args)
  Core.openInDevelop(p)
  return { photo = Core.uuid(p), selected = LrDevelopController.getSelectedMask(), masks = maskList() }
end)

local MASK_TYPES = {
  subject = { "aiSelection", "subject" }, sky = { "aiSelection", "sky" }, background = { "aiSelection", "subject", invert = true },
  radial = { "radialGradient" }, linear = { "gradient" }, luminance = { "rangeMask", "luminance" }, color = { "rangeMask", "color" },
  depth = { "rangeMask", "depth" },
}

reg("mask.create", "write", function(args)
  local spec = MASK_TYPES[args.type or ""]
  if not spec then Core.fail("BAD_ARGS", "Unknown mask type") end
  local p = Core.photo(args)
  Core.openInDevelop(p)
  LrDevelopController.goToMasking()
  LrTasks.sleep(0.5)
  local before = LrDevelopController.getSelectedMask()
  LrDevelopController.createNewMask(spec[1], spec[2])
  -- AI masks are computed on the device; wait until Lightroom selects the new mask.
  local id, waited = nil, 0
  repeat
    LrTasks.sleep(0.5)
    waited = waited + 0.5
    id = LrDevelopController.getSelectedMask()
  until (id ~= nil and id ~= before) or waited >= 30
  if id == nil or id == before then Core.fail("MASK_FAILED", "Lightroom did not create the mask (is the photo supported by AI masking?)") end
  if spec.invert then
    LrDevelopController.invertMask(id)
    LrTasks.sleep(0.5)
  end
  local applied = applyLocal(args["local"])
  return { photo = Core.uuid(p), maskId = id, type = args.type, applied = applied }
end)

reg("mask.adjust", "write", function(args)
  local p = Core.photo(args)
  Core.openInDevelop(p)
  LrDevelopController.goToMasking()
  local id = maskId(args.maskId)
  LrDevelopController.selectMask(id)
  LrTasks.sleep(0.3)
  return { photo = Core.uuid(p), maskId = id, applied = applyLocal(args["local"]) }
end)

reg("mask.invert", "write", function(args)
  local p = Core.photo(args)
  Core.openInDevelop(p)
  LrDevelopController.goToMasking()
  local id = maskId(args.maskId)
  LrDevelopController.invertMask(id)
  return { photo = Core.uuid(p), maskId = id, inverted = true }
end)

reg("mask.delete", "danger", function(args)
  local p = Core.photo(args)
  Core.openInDevelop(p)
  LrDevelopController.goToMasking()
  if args.all then
    LrDevelopController.resetMasking()
    return { photo = Core.uuid(p), deleted = "all" }
  end
  local id = maskId(args.maskId)
  LrDevelopController.deleteMask(id)
  return { photo = Core.uuid(p), deleted = id }
end)

Core.Develop = M
return M
