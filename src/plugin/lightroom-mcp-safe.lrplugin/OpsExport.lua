-- Export with Lightroom's own renderer into an allowed output folder. Never overwrites existing files.
local LrExportSession = import "LrExportSession"
local LrPathUtils = import "LrPathUtils"
local LrFileUtils = import "LrFileUtils"

local Core = require "Core"
local Json = require "Json"

local FORMATS = { JPEG = true, TIFF = true, PSD = true, DNG = true, ORIGINAL = true }
local SPACES = { sRGB = "sRGB", AdobeRGB = "AdobeRGB", DisplayP3 = "DisplayP3", ProPhotoRGB = "ProPhotoRGB" }
local METADATA = { all = "all", copyrightOnly = "copyrightOnly", copyrightAndContact = "copyrightAndContact",
  allExceptCameraAndCameraRaw = "allExceptCameraAndCameraRawInfo" }
local RESIZE = { longEdge = "longEdge", shortEdge = "shortEdge", widthHeight = "wh", megapixels = "megapixels" }
local SHARPEN_LEVEL = { low = 1, standard = 2, high = 3 }
local NAME_TOKENS = {
  original = "{{image_originalName}}",
  title = "{{com.adobe.title}}",
  ["date-sequence"] = "{{date_YYYY}}{{date_MM}}{{date_DD}}-{{naming_sequenceNumber_3Digits}}",
  custom = "{{custom_token}}-{{naming_sequenceNumber_3Digits}}",
}

local function safeName(s, max)
  if type(s) ~= "string" or #s == 0 or #s > max * 4 or s:find("[/\\:%*%?\"<>|%z]") or s:find("%.%.") or s:match("^%.") then
    Core.fail("BAD_ARGS", "Invalid name")
  end
  return s
end

Core.registerOp("export.photos", "write", function(args)
  local photos = Core.photos(args)
  Core.bulkCheck(#photos, "Export")
  local folder = Core.nativePath(Core.checkPath("output", args.folder, true))
  if LrFileUtils.exists(folder) ~= "directory" then Core.fail("PATH_DENIED", "Output folder not found") end
  local format = args.format or "JPEG"
  if not FORMATS[format] then Core.fail("BAD_ARGS", "Unsupported format") end

  local s = {
    LR_export_destinationType = "specificFolder",
    LR_export_destinationPathPrefix = folder,
    LR_export_useSubfolder = false,
    LR_collisionHandling = "rename",
    LR_format = format,
    LR_export_colorSpace = SPACES[args.colorSpace or "sRGB"] or "sRGB",
    LR_extensionCase = "lowercase",
    LR_includeVideoFiles = false,
    LR_reimportExportedPhoto = false,
    LR_export_postProcessing = "doNothing",
    LR_embeddedMetadataOption = METADATA[args.metadata or "copyrightAndContact"] or "copyrightAndContact",
    LR_removeLocationMetadata = args.keepLocation ~= true,
    LR_removeFaceMetadata = true,
    LR_metadata_keywordOptions = "lightroomHierarchical",
    LR_size_resolution = tonumber(args.resolution) or 240,
    LR_size_resolutionUnits = "inch",
    LR_useWatermark = args.watermark == true,
    LR_watermarking_id = "<simpleCopyrightWatermark>",
    LR_outputSharpeningOn = false,
    LR_size_doConstrain = false,
    LR_renamingTokensOn = false,
  }
  if args.subfolder then
    s.LR_export_useSubfolder = true
    s.LR_export_destinationPathSuffix = safeName(args.subfolder, 80)
  end
  if format == "JPEG" then
    local q = tonumber(args.quality) or 85
    if q < 1 or q > 100 then Core.fail("BAD_ARGS", "quality must be 1-100") end
    s.LR_jpeg_quality = q / 100
  end
  if format == "TIFF" or format == "PSD" then s.LR_export_bitDepth = (args.bitDepth == "16") and 16 or 8 end
  if args.resize and format ~= "ORIGINAL" and format ~= "DNG" then
    local r = args.resize
    local mode = RESIZE[r.mode or ""]
    if not mode then Core.fail("BAD_ARGS", "Unknown resize mode") end
    s.LR_size_doConstrain = true
    s.LR_size_resizeType = mode
    s.LR_size_units = "pixels"
    s.LR_size_doNotEnlarge = r.dontEnlarge ~= false
    if mode == "megapixels" then
      s.LR_size_megapixels = r.value
    elseif mode == "wh" then
      s.LR_size_maxWidth, s.LR_size_maxHeight = r.value, r.height or r.value
    else
      s.LR_size_maxWidth, s.LR_size_maxHeight = r.value, r.value
    end
  end
  if args.sharpen and format ~= "ORIGINAL" and format ~= "DNG" then
    s.LR_outputSharpeningOn = true
    s.LR_outputSharpeningMedia = ({ screen = "screen", matte = "matte", glossy = "glossy" })[args.sharpen["for"]] or "screen"
    s.LR_outputSharpeningLevel = SHARPEN_LEVEL[args.sharpen.amount] or 2
  end
  local naming = args.fileName or "original"
  if naming ~= "original" then
    s.LR_renamingTokensOn = true
    s.LR_tokens = NAME_TOKENS[naming] or NAME_TOKENS.original
    if naming == "custom" then s.LR_tokenCustomString = safeName(args.customName or "photo", 60) end
  end

  local session = LrExportSession({ photosToExport = photos, exportSettings = s })
  local files, failed = Json.array(), Json.array()
  for _, rendition in session:renditions({ stopIfCanceled = true }) do
    local ok, pathOrMessage = rendition:waitForRender()
    if ok then
      files[#files + 1] = LrPathUtils.leafName(pathOrMessage)
    else
      failed[#failed + 1] = Core.scrub(pathOrMessage)
    end
  end
  return { exported = #files, failed = #failed, files = files, errors = failed, folder = Core.baseName(folder), subfolder = args.subfolder }
end)

return true
