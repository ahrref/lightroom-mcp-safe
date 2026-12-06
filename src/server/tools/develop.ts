import { z } from "zod";
import { Hue360, P100, PhotoRef, PhotosRef, S100, Uuid, type Args, type ToolDef } from "./types.js";

/**
 * Every Lightroom develop setting this server may write, with its allowed range.
 * The plugin keeps the same allowlist (OpsDevelop.lua) and refuses anything else; contract tests compare them.
 */
type Range = [number, number];
const N = (min: number, max: number): Range => [min, max];
const COLORS = ["Red", "Orange", "Yellow", "Green", "Aqua", "Blue", "Purple", "Magenta"] as const;

export const NUMERIC_SETTINGS: Record<string, Range> = {
  Temperature: N(1500, 50000), Tint: N(-150, 150), Exposure2012: N(-5, 5), Contrast2012: N(-100, 100), Highlights2012: N(-100, 100),
  Shadows2012: N(-100, 100), Whites2012: N(-100, 100), Blacks2012: N(-100, 100), Texture: N(-100, 100), Clarity2012: N(-100, 100),
  Dehaze: N(-100, 100), Vibrance: N(-100, 100), Saturation: N(-100, 100), ProfileAmount: N(0, 200),
  ParametricShadows: N(-100, 100), ParametricDarks: N(-100, 100), ParametricLights: N(-100, 100), ParametricHighlights: N(-100, 100),
  ParametricShadowSplit: N(10, 70), ParametricMidtoneSplit: N(20, 80), ParametricHighlightSplit: N(30, 90),
  ColorGradeShadowHue: N(0, 359), ColorGradeShadowSat: N(0, 100), ColorGradeShadowLum: N(-100, 100),
  ColorGradeMidtoneHue: N(0, 359), ColorGradeMidtoneSat: N(0, 100), ColorGradeMidtoneLum: N(-100, 100),
  ColorGradeHighlightHue: N(0, 359), ColorGradeHighlightSat: N(0, 100), ColorGradeHighlightLum: N(-100, 100),
  ColorGradeGlobalHue: N(0, 359), ColorGradeGlobalSat: N(0, 100), ColorGradeGlobalLum: N(-100, 100),
  ColorGradeBlending: N(0, 100), SplitToningBalance: N(-100, 100),
  Sharpness: N(0, 150), SharpenRadius: N(0.5, 3), SharpenDetail: N(0, 100), SharpenEdgeMasking: N(0, 100),
  LuminanceSmoothing: N(0, 100), LuminanceNoiseReductionDetail: N(0, 100), LuminanceNoiseReductionContrast: N(0, 100),
  ColorNoiseReduction: N(0, 100), ColorNoiseReductionDetail: N(0, 100), ColorNoiseReductionSmoothness: N(0, 100),
  PostCropVignetteAmount: N(-100, 100), PostCropVignetteMidpoint: N(0, 100), PostCropVignetteRoundness: N(-100, 100),
  PostCropVignetteFeather: N(0, 100), PostCropVignetteHighlightContrast: N(0, 100), PostCropVignetteStyle: N(1, 3),
  GrainAmount: N(0, 100), GrainSize: N(0, 100), GrainFrequency: N(0, 100),
  LensProfileEnable: N(0, 1), AutoLateralCA: N(0, 1), LensManualDistortionAmount: N(-100, 100), VignetteAmount: N(-100, 100),
  VignetteMidpoint: N(0, 100), DefringePurpleAmount: N(0, 20), DefringeGreenAmount: N(0, 20),
  PerspectiveUpright: N(0, 5), PerspectiveVertical: N(-100, 100), PerspectiveHorizontal: N(-100, 100), PerspectiveRotate: N(-10, 10),
  PerspectiveScale: N(50, 150), PerspectiveAspect: N(-100, 100), PerspectiveX: N(-100, 100), PerspectiveY: N(-100, 100),
  ShadowTint: N(-100, 100), RedHue: N(-100, 100), RedSaturation: N(-100, 100), GreenHue: N(-100, 100), GreenSaturation: N(-100, 100),
  BlueHue: N(-100, 100), BlueSaturation: N(-100, 100),
  CropTop: N(0, 1), CropLeft: N(0, 1), CropBottom: N(0, 1), CropRight: N(0, 1), CropAngle: N(-45, 45),
  ...Object.fromEntries(COLORS.flatMap((c) => [
    [`HueAdjustment${c}`, N(-100, 100)], [`SaturationAdjustment${c}`, N(-100, 100)], [`LuminanceAdjustment${c}`, N(-100, 100)],
    [`GrayMixer${c}`, N(-100, 100)],
  ])),
};
export const BOOLEAN_SETTINGS = ["ConvertToGrayscale", "HasCrop", "CropConstrainToWarp"] as const;
export const STRING_SETTINGS: Record<string, RegExp> = {
  WhiteBalance: /^(As Shot|Auto|Daylight|Cloudy|Shade|Tungsten|Fluorescent|Flash|Custom)$/,
  CameraProfile: /^[\p{L}\p{N} ._+\-()&/]{1,80}$/u,
};
export const CURVE_SETTINGS = ["ToneCurvePV2012", "ToneCurvePV2012Red", "ToneCurvePV2012Green", "ToneCurvePV2012Blue"] as const;

const SettingValue = z.union([z.number(), z.boolean(), z.string().max(80), z.array(z.number().min(0).max(255)).min(4).max(64)]);

/** Throws a readable error when a setting is unknown or out of range. */
export function validateSettings(settings: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(settings)) {
    if (k in NUMERIC_SETTINGS) {
      const [min, max] = NUMERIC_SETTINGS[k]!;
      if (typeof v !== "number" || !Number.isFinite(v) || v < min || v > max) throw new Error(`${k} must be a number from ${min} to ${max}`);
    } else if ((BOOLEAN_SETTINGS as readonly string[]).includes(k)) {
      if (typeof v !== "boolean") throw new Error(`${k} must be true or false`);
    } else if (k in STRING_SETTINGS) {
      if (typeof v !== "string" || !STRING_SETTINGS[k]!.test(v)) throw new Error(`${k} has an invalid value`);
    } else if ((CURVE_SETTINGS as readonly string[]).includes(k)) {
      if (!Array.isArray(v) || v.length % 2 !== 0 || v.length < 4 || v.some((n) => typeof n !== "number" || n < 0 || n > 255)) {
        throw new Error(`${k} must be a flat list of x,y pairs from 0 to 255 (at least two points)`);
      }
    } else {
      throw new Error(`Develop setting ${k} is not supported`);
    }
    out[k] = v;
  }
  if (Object.keys(out).length === 0) throw new Error("Give at least one setting to change");
  return out;
}

/** Common arguments of the develop writing tools. */
const Apply = {
  ...PhotosRef,
  snapshot: z.boolean().optional().describe("Create a develop snapshot named \"Before AI edit\" first (default true when several photos)"),
};

/** Builds a develop.set call from a friendly-name → Lightroom-key map. */
function mapped(keys: Record<string, string>, extra?: (a: Args, s: Record<string, unknown>) => void, historyName = "AI develop") {
  return (a: Args): Args => {
    const settings: Record<string, unknown> = {};
    for (const [friendly, key] of Object.entries(keys)) if (a[friendly] !== undefined) settings[key] = a[friendly];
    extra?.(a, settings);
    return { photos: a.photos, snapshot: a.snapshot, historyName, settings: validateSettings(settings) };
  };
}

const colorShape = (min = -100, max = 100) => z.object(Object.fromEntries(COLORS.map((c) => [c.toLowerCase(), z.number().min(min).max(max).optional()]))).optional();

export const DEVELOP_TOOLS: ToolDef[] = [
  {
    name: "develop_get", title: "Read develop settings", level: "read", op: "develop.get",
    description: "Read a photo's develop settings (Lightroom names such as Exposure2012, Temperature, HueAdjustmentRed). Pass keys to read only some, or group to read one panel.",
    input: {
      ...PhotoRef,
      group: z.enum(["basic", "toneCurve", "hsl", "colorGrading", "detail", "effects", "lens", "transform", "calibration", "crop", "all"]).optional().describe("Default basic"),
      keys: z.array(z.string().max(60)).max(100).optional(),
    },
  },
  {
    name: "develop_set", title: "Set develop settings (advanced)", level: "write", op: "develop.set",
    description: "Write any supported develop setting by its Lightroom name, on one or many photos (e.g. {\"Exposure2012\": 0.3, \"HueAdjustmentBlue\": -10}). Prefer the panel tools (develop_basic, develop_hsl...) unless you need several panels at once. Unknown keys and out-of-range values are refused.",
    input: { ...Apply, settings: z.record(z.string().max(60), SettingValue), historyName: z.string().max(80).optional() },
    transform: (a) => ({ photos: a.photos, snapshot: a.snapshot, historyName: a.historyName ?? "AI develop", settings: validateSettings(a.settings as Record<string, unknown>) }),
  },
  {
    name: "develop_basic", title: "Basic panel", level: "write", op: "develop.set",
    description: "Basic panel: white balance (preset, temperature in Kelvin for raw or -150..150 for JPEG/TIFF, tint), exposure (-5..+5 EV), contrast, highlights, shadows, whites, blacks, texture, clarity, dehaze, vibrance, saturation and profile amount. Only the values you pass change.",
    input: {
      ...Apply,
      whiteBalance: z.enum(["As Shot", "Auto", "Daylight", "Cloudy", "Shade", "Tungsten", "Fluorescent", "Flash", "Custom"]).optional(),
      temperature: z.number().min(-150).max(50000).optional(), tint: z.number().min(-150).max(150).optional(),
      exposure: z.number().min(-5).max(5).optional(), contrast: S100.optional(), highlights: S100.optional(), shadows: S100.optional(),
      whites: S100.optional(), blacks: S100.optional(), texture: S100.optional(), clarity: S100.optional(), dehaze: S100.optional(),
      vibrance: S100.optional(), saturation: S100.optional(), profileAmount: z.number().min(0).max(200).optional(),
    },
    transform: (a) => {
      // Non-raw files use a -150..150 temperature scale; the plugin checks the file type per photo.
      const t = a.temperature as number | undefined;
      const settings: Record<string, unknown> = {};
      const keys: Record<string, string> = { whiteBalance: "WhiteBalance", tint: "Tint", exposure: "Exposure2012", contrast: "Contrast2012",
        highlights: "Highlights2012", shadows: "Shadows2012", whites: "Whites2012", blacks: "Blacks2012", texture: "Texture",
        clarity: "Clarity2012", dehaze: "Dehaze", vibrance: "Vibrance", saturation: "Saturation", profileAmount: "ProfileAmount" };
      for (const [f, k] of Object.entries(keys)) if (a[f] !== undefined) settings[k] = a[f];
      const out: Args = { photos: a.photos, snapshot: a.snapshot, historyName: "AI Basic panel", settings: Object.keys(settings).length ? validateSettings(settings) : {} };
      if (t !== undefined) {
        if (t >= 1500) out.settings = { ...(out.settings as object), Temperature: t };
        else if (t >= -150 && t <= 150) out.relativeTemperature = t;
        else throw new Error("temperature: use 1500-50000 K for raw files or -150..150 for JPEG/TIFF");
        if (!a.whiteBalance) (out.settings as Record<string, unknown>).WhiteBalance = "Custom";
      }
      if (Object.keys(out.settings as object).length === 0 && out.relativeTemperature === undefined) throw new Error("Give at least one setting to change");
      return out;
    },
  },
  {
    name: "develop_tone_curve", title: "Tone curve", level: "write", op: "develop.set",
    description: "Tone curve: parametric regions (highlights, lights, darks, shadows and the three split points) and/or point curves for RGB, red, green and blue as lists of [input, output] points from 0 to 255 (always include the end points, e.g. [[0,0],[64,56],[192,200],[255,255]] for a gentle S-curve).",
    input: {
      ...Apply,
      highlights: S100.optional(), lights: S100.optional(), darks: S100.optional(), shadows: S100.optional(),
      shadowSplit: z.number().min(10).max(70).optional(), midtoneSplit: z.number().min(20).max(80).optional(), highlightSplit: z.number().min(30).max(90).optional(),
      rgb: z.array(z.tuple([z.number().min(0).max(255), z.number().min(0).max(255)])).min(2).max(32).optional(),
      red: z.array(z.tuple([z.number().min(0).max(255), z.number().min(0).max(255)])).min(2).max(32).optional(),
      green: z.array(z.tuple([z.number().min(0).max(255), z.number().min(0).max(255)])).min(2).max(32).optional(),
      blue: z.array(z.tuple([z.number().min(0).max(255), z.number().min(0).max(255)])).min(2).max(32).optional(),
    },
    transform: mapped(
      { highlights: "ParametricHighlights", lights: "ParametricLights", darks: "ParametricDarks", shadows: "ParametricShadows",
        shadowSplit: "ParametricShadowSplit", midtoneSplit: "ParametricMidtoneSplit", highlightSplit: "ParametricHighlightSplit" },
      (a, s) => {
        const curves: Record<string, string> = { rgb: "ToneCurvePV2012", red: "ToneCurvePV2012Red", green: "ToneCurvePV2012Green", blue: "ToneCurvePV2012Blue" };
        for (const [f, k] of Object.entries(curves)) {
          const pts = a[f] as Array<[number, number]> | undefined;
          if (pts) s[k] = [...pts].sort((p, q) => p[0] - q[0]).flat();
        }
      }, "AI Tone curve"),
  },
  {
    name: "develop_hsl", title: "HSL / Color mixer", level: "write", op: "develop.set",
    description: "HSL color mixer: hue, saturation and luminance (-100..100) per color: red, orange, yellow, green, aqua, blue, purple, magenta. Example: blue sky deeper → saturation.blue 20, luminance.blue -25; warmer skin → hue.orange -5.",
    input: { ...Apply, hue: colorShape(), saturation: colorShape(), luminance: colorShape() },
    transform: mapped({}, (a, s) => {
      for (const [group, prefix] of [["hue", "HueAdjustment"], ["saturation", "SaturationAdjustment"], ["luminance", "LuminanceAdjustment"]] as const) {
        const g = a[group] as Record<string, number | undefined> | undefined;
        for (const c of COLORS) if (g?.[c.toLowerCase()] !== undefined) s[prefix + c] = g[c.toLowerCase()];
      }
    }, "AI HSL"),
  },
  {
    name: "develop_color_grading", title: "Color grading", level: "write", op: "develop.set",
    description: "Color grading wheels: hue (0-359), saturation (0-100) and luminance (-100..100) for shadows, midtones, highlights and global, plus blending and balance. Classic teal-orange: shadows hue 200 sat 20, highlights hue 40 sat 20.",
    input: {
      ...Apply,
      shadows: z.object({ hue: Hue360.optional(), saturation: P100.optional(), luminance: S100.optional() }).optional(),
      midtones: z.object({ hue: Hue360.optional(), saturation: P100.optional(), luminance: S100.optional() }).optional(),
      highlights: z.object({ hue: Hue360.optional(), saturation: P100.optional(), luminance: S100.optional() }).optional(),
      global: z.object({ hue: Hue360.optional(), saturation: P100.optional(), luminance: S100.optional() }).optional(),
      blending: P100.optional(), balance: S100.optional(),
    },
    transform: mapped({ blending: "ColorGradeBlending", balance: "SplitToningBalance" }, (a, s) => {
      for (const [w, k] of [["shadows", "Shadow"], ["midtones", "Midtone"], ["highlights", "Highlight"], ["global", "Global"]] as const) {
        const v = a[w] as { hue?: number; saturation?: number; luminance?: number } | undefined;
        if (v?.hue !== undefined) s[`ColorGrade${k}Hue`] = v.hue;
        if (v?.saturation !== undefined) s[`ColorGrade${k}Sat`] = v.saturation;
        if (v?.luminance !== undefined) s[`ColorGrade${k}Lum`] = v.luminance;
      }
    }, "AI Color grading"),
  },
  {
    name: "develop_detail", title: "Detail: sharpening and noise", level: "write", op: "develop.set",
    description: "Detail panel: sharpening (amount 0-150, radius 0.5-3, detail, masking) and manual noise reduction (luminance, detail, contrast; color, detail, smoothness). Portraits: masking 60-80 keeps skin smooth.",
    input: {
      ...Apply,
      sharpenAmount: z.number().min(0).max(150).optional(), sharpenRadius: z.number().min(0.5).max(3).optional(), sharpenDetail: P100.optional(),
      sharpenMasking: P100.optional(), noiseLuminance: P100.optional(), noiseLuminanceDetail: P100.optional(),
      noiseLuminanceContrast: P100.optional(), noiseColor: P100.optional(), noiseColorDetail: P100.optional(), noiseColorSmoothness: P100.optional(),
    },
    transform: mapped({ sharpenAmount: "Sharpness", sharpenRadius: "SharpenRadius", sharpenDetail: "SharpenDetail", sharpenMasking: "SharpenEdgeMasking",
      noiseLuminance: "LuminanceSmoothing", noiseLuminanceDetail: "LuminanceNoiseReductionDetail", noiseLuminanceContrast: "LuminanceNoiseReductionContrast",
      noiseColor: "ColorNoiseReduction", noiseColorDetail: "ColorNoiseReductionDetail", noiseColorSmoothness: "ColorNoiseReductionSmoothness" }, undefined, "AI Detail"),
  },
  {
    name: "develop_effects", title: "Effects: vignette and grain", level: "write", op: "develop.set",
    description: "Effects panel: post-crop vignette (amount, midpoint, roundness, feather, highlights, style 1=highlight priority 2=color priority 3=paint overlay) and grain (amount, size, roughness).",
    input: {
      ...Apply,
      vignetteAmount: S100.optional(), vignetteMidpoint: P100.optional(), vignetteRoundness: S100.optional(), vignetteFeather: P100.optional(),
      vignetteHighlights: P100.optional(), vignetteStyle: z.number().int().min(1).max(3).optional(),
      grainAmount: P100.optional(), grainSize: P100.optional(), grainRoughness: P100.optional(),
    },
    transform: mapped({ vignetteAmount: "PostCropVignetteAmount", vignetteMidpoint: "PostCropVignetteMidpoint", vignetteRoundness: "PostCropVignetteRoundness",
      vignetteFeather: "PostCropVignetteFeather", vignetteHighlights: "PostCropVignetteHighlightContrast", vignetteStyle: "PostCropVignetteStyle",
      grainAmount: "GrainAmount", grainSize: "GrainSize", grainRoughness: "GrainFrequency" }, undefined, "AI Effects"),
  },
  {
    name: "develop_lens", title: "Lens corrections", level: "write", op: "develop.set",
    description: "Lens corrections: enable profile corrections, remove chromatic aberration, manual distortion, lens vignetting and defringe (purple/green 0-20).",
    input: {
      ...Apply,
      profileCorrections: z.boolean().optional(), removeChromaticAberration: z.boolean().optional(), distortion: S100.optional(),
      vignetting: S100.optional(), vignettingMidpoint: P100.optional(), defringePurple: z.number().min(0).max(20).optional(), defringeGreen: z.number().min(0).max(20).optional(),
    },
    transform: mapped({ distortion: "LensManualDistortionAmount", vignetting: "VignetteAmount", vignettingMidpoint: "VignetteMidpoint",
      defringePurple: "DefringePurpleAmount", defringeGreen: "DefringeGreenAmount" }, (a, s) => {
      if (a.profileCorrections !== undefined) s.LensProfileEnable = a.profileCorrections ? 1 : 0;
      if (a.removeChromaticAberration !== undefined) s.AutoLateralCA = a.removeChromaticAberration ? 1 : 0;
    }, "AI Lens corrections"),
  },
  {
    name: "develop_transform", title: "Transform / Upright", level: "write", op: "develop.set",
    description: "Transform panel: Upright mode (off, auto, level, vertical, full) and manual vertical, horizontal, rotate (-10..10), aspect, scale (50-150), X and Y offset. Architecture: upright auto or vertical.",
    input: {
      ...Apply,
      upright: z.enum(["off", "auto", "level", "vertical", "full"]).optional(),
      vertical: S100.optional(), horizontal: S100.optional(), rotate: z.number().min(-10).max(10).optional(), aspect: S100.optional(),
      scale: z.number().min(50).max(150).optional(), offsetX: S100.optional(), offsetY: S100.optional(),
    },
    transform: mapped({ vertical: "PerspectiveVertical", horizontal: "PerspectiveHorizontal", rotate: "PerspectiveRotate", aspect: "PerspectiveAspect",
      scale: "PerspectiveScale", offsetX: "PerspectiveX", offsetY: "PerspectiveY" }, (a, s) => {
      if (a.upright) s.PerspectiveUpright = { off: 0, auto: 1, level: 2, vertical: 3, full: 4 }[a.upright as string];
    }, "AI Transform"),
  },
  {
    name: "develop_calibration", title: "Calibration", level: "write", op: "develop.set",
    description: "Calibration panel: shadows tint and hue/saturation of the red, green and blue primaries (-100..100). Blue primary saturation +20..+40 is a popular way to enrich colors.",
    input: {
      ...Apply,
      shadowTint: S100.optional(), redHue: S100.optional(), redSaturation: S100.optional(), greenHue: S100.optional(),
      greenSaturation: S100.optional(), blueHue: S100.optional(), blueSaturation: S100.optional(),
    },
    transform: mapped({ shadowTint: "ShadowTint", redHue: "RedHue", redSaturation: "RedSaturation", greenHue: "GreenHue",
      greenSaturation: "GreenSaturation", blueHue: "BlueHue", blueSaturation: "BlueSaturation" }, undefined, "AI Calibration"),
  },
  {
    name: "develop_black_white", title: "Black & white", level: "write", op: "develop.set",
    description: "Convert to black & white (or back to color) and set the B&W mix per color (-100..100): e.g. darker blue sky → blue -40; brighter skin → orange +15.",
    input: { ...Apply, enabled: z.boolean(), mix: colorShape() },
    transform: mapped({}, (a, s) => {
      s.ConvertToGrayscale = a.enabled;
      const m = a.mix as Record<string, number | undefined> | undefined;
      for (const c of COLORS) if (m?.[c.toLowerCase()] !== undefined) s[`GrayMixer${c}`] = m[c.toLowerCase()];
    }, "AI Black & white"),
  },
  {
    name: "develop_crop", title: "Crop and straighten", level: "write", op: "develop.crop",
    description: "Crop and straighten non-destructively. Give an aspect ratio (e.g. \"4:5\", \"16:9\", \"1:1\") to get the largest centered crop of that shape (or anchored with position), and/or a straighten angle (-45..45). Or give an exact rectangle as fractions 0..1 of the image. reset removes the crop.",
    input: {
      ...Apply,
      aspect: z.string().regex(/^\d{1,3}(\.\d{1,2})?:\d{1,3}(\.\d{1,2})?$/).optional().describe("Width:height, e.g. 4:5"),
      position: z.enum(["center", "top", "bottom", "left", "right"]).optional().describe("Where to keep the crop (default center)"),
      angle: z.number().min(-45).max(45).optional(),
      rect: z.object({ left: z.number().min(0).max(1), top: z.number().min(0).max(1), right: z.number().min(0).max(1), bottom: z.number().min(0).max(1) }).optional(),
      reset: z.boolean().optional(),
    },
  },
  {
    name: "develop_profile", title: "Set profile", level: "write", op: "develop.set",
    description: "Set the camera/creative profile by name, e.g. \"Adobe Color\", \"Adobe Landscape\", \"Adobe Portrait\", \"Adobe Vivid\", \"Adobe Monochrome\", \"Adobe Neutral\", \"Adobe Standard\" or a camera-matching profile such as \"Camera Standard\". Raw files support all profiles; JPEG/TIFF only Adobe ones.",
    input: { ...Apply, profile: z.string().min(1).max(80), amount: z.number().min(0).max(200).optional() },
    transform: mapped({ profile: "CameraProfile", amount: "ProfileAmount" }, undefined, "AI Profile"),
  },
  {
    name: "develop_auto", title: "Auto tone / auto white balance", level: "write", op: "develop.auto",
    description: "Apply Lightroom's Auto settings (tone and/or white balance) to photos, as a starting point. Switches to the Develop module.",
    input: { ...PhotosRef, tone: z.boolean().optional().describe("Default true"), whiteBalance: z.boolean().optional().describe("Default false") },
    timeoutMs: 180_000,
  },
  {
    name: "develop_copy_settings", title: "Copy / sync settings", level: "write", op: "develop.copy",
    description: "Copy develop settings from one photo to others (Sync). Choose groups; crop, masks, spot removal and transform are excluded unless named.",
    input: {
      source: Uuid.describe("Photo to copy from"),
      ...PhotosRef,
      groups: z.array(z.enum(["basic", "toneCurve", "hsl", "colorGrading", "detail", "effects", "lens", "transform", "calibration", "crop", "profile"])).min(1).max(11).optional()
        .describe("Default: basic, toneCurve, hsl, colorGrading, detail, effects, lens, calibration, profile"),
      snapshot: z.boolean().optional(),
    },
  },
  {
    name: "presets_list", title: "List develop presets", level: "read", op: "develop.presets",
    description: "Develop presets installed in Lightroom (folders, names and ids).",
    input: { folder: z.string().max(200).optional().describe("Only this preset folder") },
  },
  {
    name: "preset_apply", title: "Apply a develop preset", level: "write", op: "develop.applyPreset",
    description: "Apply a develop preset (by id from presets_list) to photos.",
    input: { ...PhotosRef, presetId: z.string().min(8).max(64), snapshot: z.boolean().optional() },
  },
  {
    name: "snapshot_create", title: "Create a develop snapshot", level: "write", op: "develop.snapshot",
    description: "Save the current develop state of photos as a named snapshot (restorable in Lightroom's Snapshots panel). Good before big changes.",
    input: { ...PhotosRef, name: z.string().min(1).max(80) },
  },
  {
    name: "develop_reset", title: "Reset all develop settings", level: "danger", op: "develop.reset",
    description: "Reset photos to Lightroom's default develop settings (removes all edits; still undoable in History).",
    input: { ...PhotosRef },
    timeoutMs: 180_000,
  },
];

const LOCAL = {
  exposure: z.number().min(-4).max(4).optional(), contrast: S100.optional(), highlights: S100.optional(), shadows: S100.optional(),
  whites: S100.optional(), blacks: S100.optional(), texture: S100.optional(), clarity: S100.optional(), dehaze: S100.optional(),
  saturation: S100.optional(), temperature: S100.optional(), tint: S100.optional(), sharpness: S100.optional(), noise: S100.optional(),
  hue: z.number().min(-180).max(180).optional(), amount: z.number().min(0).max(200).optional().describe("Overall mask amount (0-200)"),
};
export const LOCAL_KEYS: Record<keyof typeof LOCAL, string> = {
  exposure: "local_Exposure", contrast: "local_Contrast", highlights: "local_Highlights", shadows: "local_Shadows", whites: "local_Whites2012",
  blacks: "local_Blacks2012", texture: "local_Texture", clarity: "local_Clarity", dehaze: "local_Dehaze", saturation: "local_Saturation",
  temperature: "local_Temperature", tint: "local_Tint", sharpness: "local_Sharpness", noise: "local_LuminanceNoise", hue: "local_Hue",
  amount: "local_Amount",
};
function localTransform(a: Args): Args {
  const local: Record<string, number> = {};
  for (const [f, k] of Object.entries(LOCAL_KEYS)) if (typeof a[f] === "number") local[k] = a[f] as number;
  const out: Args = { ...a, local };
  for (const f of Object.keys(LOCAL_KEYS)) delete out[f];
  return out;
}

export const MASK_TOOLS: ToolDef[] = [
  {
    name: "mask_list", title: "List masks", level: "read", op: "mask.list",
    description: "Masks of the active photo in Develop (ids and which one is selected). Switches to the Develop module.",
    input: { ...PhotoRef },
  },
  {
    name: "mask_create", title: "Create a mask and adjust it", level: "write", op: "mask.create",
    description: "Create a mask on one photo with Lightroom's on-device AI or manual tools, then apply local adjustments to it: subject, sky, background (inverted subject), radial or linear gradient (created at Lightroom's default position; ask the user to move it if needed), luminance, color or depth range. Example: brighten a face → type subject, exposure 0.3, shadows 20. Local values are relative (-100..100, exposure -4..4).",
    input: {
      ...PhotoRef,
      type: z.enum(["subject", "sky", "background", "radial", "linear", "luminance", "color", "depth"]),
      ...LOCAL,
    },
    transform: localTransform,
    timeoutMs: 180_000,
  },
  {
    name: "mask_adjust", title: "Adjust a mask", level: "write", op: "mask.adjust",
    description: "Change the local adjustments of an existing mask (id from mask_list) on the active photo.",
    input: { ...PhotoRef, maskId: z.union([z.string().max(80), z.number()]), ...LOCAL },
    transform: localTransform,
    timeoutMs: 120_000,
  },
  {
    name: "mask_invert", title: "Invert a mask", level: "write", op: "mask.invert",
    description: "Invert a mask (id from mask_list) on the active photo, e.g. turn a subject mask into a background mask.",
    input: { ...PhotoRef, maskId: z.union([z.string().max(80), z.number()]) },
  },
  {
    name: "mask_delete", title: "Delete a mask", level: "danger", op: "mask.delete",
    description: "Delete a mask (id from mask_list) or all masks of the active photo.",
    input: { ...PhotoRef, maskId: z.union([z.string().max(80), z.number()]).optional(), all: z.boolean().optional() },
  },
];

export const EXPORT_TOOLS: ToolDef[] = [
  {
    name: "export_photos", title: "Export photos", level: "write", op: "export.photos",
    description: "Export photos with their edits to an allowed output folder. Formats: JPEG, TIFF, PSD, DNG or the original file. Resize by long edge / width-height / megapixels, set quality, color space, output sharpening and metadata. Existing files are never overwritten (a number is added). Location data is removed by default. Ready-made: Instagram 1080 px long edge JPEG q85 sRGB; print TIFF 16-bit AdobeRGB 300 ppi.",
    input: {
      ...PhotosRef,
      folder: z.string().min(1).max(4096).describe("Absolute output folder inside an allowed output folder"),
      subfolder: z.string().regex(/^[\p{L}\p{N} ._-]{1,80}$/u).optional().describe("Create this subfolder inside folder"),
      format: z.enum(["JPEG", "TIFF", "PSD", "DNG", "ORIGINAL"]).optional().describe("Default JPEG"),
      quality: z.number().int().min(1).max(100).optional().describe("JPEG quality, default 85"),
      colorSpace: z.enum(["sRGB", "AdobeRGB", "DisplayP3", "ProPhotoRGB"]).optional().describe("Default sRGB"),
      bitDepth: z.enum(["8", "16"]).optional().describe("TIFF/PSD only, default 8"),
      resize: z.object({
        mode: z.enum(["longEdge", "shortEdge", "widthHeight", "megapixels"]),
        value: z.number().min(1).max(65000).describe("Pixels (or megapixels for that mode)"),
        height: z.number().min(1).max(65000).optional().describe("For widthHeight: max height (value = max width)"),
        dontEnlarge: z.boolean().optional().describe("Default true"),
      }).optional(),
      resolution: z.number().int().min(72).max(1200).optional().describe("PPI written to the file, default 240"),
      sharpen: z.object({ for: z.enum(["screen", "matte", "glossy"]), amount: z.enum(["low", "standard", "high"]) }).optional(),
      fileName: z.enum(["original", "title", "date-sequence", "custom"]).optional().describe("Default original"),
      customName: z.string().regex(/^[\p{L}\p{N} ._-]{1,60}$/u).optional().describe("For fileName custom: base name; a sequence number is added"),
      metadata: z.enum(["all", "copyrightOnly", "copyrightAndContact", "allExceptCameraAndCameraRaw"]).optional().describe("Default copyrightAndContact"),
      keepLocation: z.boolean().optional().describe("Keep GPS data (default false)"),
      watermark: z.boolean().optional().describe("Use Lightroom's default simple copyright watermark (default false)"),
    },
    paths: [{ key: "folder", purpose: "output", mustExist: true, directory: true }],
    timeoutMs: 1_800_000,
  },
];
