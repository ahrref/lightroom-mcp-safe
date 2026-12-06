import { describe, expect, it } from "vitest";
import { validateSettings } from "../src/server/tools/develop.js";
import { TOOLS_BY_NAME } from "../src/server/tools/index.js";

const t = (name: string, args: Record<string, unknown>) => TOOLS_BY_NAME.get(name)!.transform!(args);

describe("develop settings", () => {
  it("accepts known settings in range and refuses everything else", () => {
    expect(validateSettings({ Exposure2012: 0.5, ConvertToGrayscale: true, ToneCurvePV2012: [0, 0, 255, 255] })).toBeTruthy();
    expect(() => validateSettings({ Exposure2012: 9 })).toThrow(/-5 to 5/);
    expect(() => validateSettings({ "../../x": 1 })).toThrow(/not supported/);
    expect(() => validateSettings({ CameraProfile: "x\u0000" })).toThrow(/invalid/);
    expect(() => validateSettings({ ToneCurvePV2012: [0, 0, 300, 255] })).toThrow(/pairs/);
    expect(() => validateSettings({})).toThrow(/at least one/);
  });
  it("maps the Basic panel to Lightroom names, Kelvin vs relative temperature", () => {
    expect(t("develop_basic", { exposure: 0.3, shadows: 20 })).toMatchObject({ settings: { Exposure2012: 0.3, Shadows2012: 20 } });
    expect(t("develop_basic", { temperature: 5600 })).toMatchObject({ settings: { Temperature: 5600, WhiteBalance: "Custom" } });
    expect(t("develop_basic", { temperature: 20 })).toMatchObject({ relativeTemperature: 20, settings: { WhiteBalance: "Custom" } });
    expect(() => t("develop_basic", { temperature: 900 })).toThrow(/1500-50000/);
    expect(() => t("develop_basic", {})).toThrow(/at least one/);
  });
  it("maps HSL, color grading, curves, transform and B&W", () => {
    expect(t("develop_hsl", { saturation: { blue: 20 }, luminance: { orange: 10 } }).settings).toEqual({ SaturationAdjustmentBlue: 20, LuminanceAdjustmentOrange: 10 });
    expect(t("develop_color_grading", { shadows: { hue: 200, saturation: 20 }, blending: 50 }).settings).toEqual({ ColorGradeShadowHue: 200, ColorGradeShadowSat: 20, ColorGradeBlending: 50 });
    expect(t("develop_tone_curve", { rgb: [[255, 255], [0, 10], [128, 140]] }).settings).toEqual({ ToneCurvePV2012: [0, 10, 128, 140, 255, 255] });
    expect(t("develop_transform", { upright: "vertical" }).settings).toEqual({ PerspectiveUpright: 3 });
    expect(t("develop_black_white", { enabled: true, mix: { blue: -40 } }).settings).toEqual({ ConvertToGrayscale: true, GrayMixerBlue: -40 });
    expect(t("develop_lens", { profileCorrections: true, removeChromaticAberration: false }).settings).toEqual({ LensProfileEnable: 1, AutoLateralCA: 0 });
  });
  it("maps local mask adjustments to local_ keys", () => {
    expect(t("mask_create", { type: "subject", exposure: 0.3, shadows: 15 })).toEqual({ type: "subject", local: { local_Exposure: 0.3, local_Shadows: 15 } });
  });
});
