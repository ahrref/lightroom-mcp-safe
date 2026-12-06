/** Built-in guide served by lr_guide. Plain text, written for an AI assistant working through this server. */
export const GUIDE: Record<string, { title: string; body: string }> = {
  overview: {
    title: "Lightroom Classic through this server: overview",
    body: `
Lightroom Classic is a catalog plus a non-destructive raw editor. Edits are instructions stored in the catalog; the original files never change. Every tool call here is one step in Lightroom's History and Edit > Undo.

Modules: Library (organize, find, rate, keyword, collections) and Develop (editing). Tools switch modules when needed.

Start every task with:
1. lr_status: is Lightroom connected and accepting requests?
2. catalog_info / selection_get: what is selected? Most tools act on the current selection when you omit "photos".
3. photo_preview: look before you edit, and again after.

Map of tools:
- Find and organize: photos_search, folders_list, collections_list, keywords_list, photo_info, photo_set_rating, photo_set_flag, photo_set_label, photo_set_metadata, keywords_add/remove, collection_create, smart_collection_create, collection_add/remove_photos, virtual_copy_create, photo_rotate.
- Develop panels: develop_basic, develop_tone_curve, develop_hsl, develop_color_grading, develop_detail, develop_effects, develop_lens, develop_transform, develop_calibration, develop_black_white, develop_crop, develop_profile, develop_auto; develop_set for several panels at once; develop_get to read.
- Local: mask_create (subject, sky, background, radial, linear, luminance, color, depth), mask_adjust, mask_invert, mask_list.
- Safety nets: snapshot_create, virtual_copy_create, develop_copy_settings (sync), presets_list / preset_apply.
- Output: export_photos into an allowed output folder.
- Dangerous (need Approve in Lightroom): photos_import, photos_remove_from_catalog, develop_reset, mask_delete, folder_grant; also any write on more photos than the bulk threshold.

Not available on purpose: generative/cloud AI (Generative Remove, etc.), deleting files from disk, spot-healing strokes, brush painting, and arbitrary scripting. Ask the user to do those steps by hand when needed.
Other topics: workflow, culling, develop-panels, masking, portrait, landscape, black-white, consistency, export, recipes, troubleshooting, security.`,
  },
  workflow: {
    title: "Professional workflow",
    body: `
1. Import (photos_import, needs Approve) from an allowed media folder, or work on what is already in the catalog.
2. Cull: flags first (pick/reject), then stars (3 = keeper, 4 = portfolio candidate, 5 = best), color labels for status (e.g. red = needs retouch in Photoshop, green = delivered). See topic "culling".
3. Organize: keywords (who, what, where), a collection per job, smart collections for "picks not yet exported".
4. Develop, top to bottom: profile → white balance → exposure → contrast/tone → presence → color (HSL, grading) → detail → lens/transform → effects → local masks. See "develop-panels".
5. Check with photo_preview at each major step; keep a snapshot before big changes.
6. Sync the look across the set (develop_copy_settings), then fine-tune exposure/white balance per photo.
7. Export per destination (topic "export").`,
  },
  culling: {
    title: "Culling a shoot",
    body: `
- Work in passes. Pass 1: reject technical failures (missed focus, motion blur, closed eyes, heavy clipping, accidental frames). Pass 2: among similar frames keep the best expression/composition and pick it. Pass 3: stars for the picks.
- Use photo_preview at 1024-1536 px to judge focus on faces; for burst sequences compare neighbours.
- Never remove photos from the catalog during culling; reject flags are enough and reversible.
- Report counts at the end: picks, rejects, unflagged.`,
  },
  "develop-panels": {
    title: "Develop panels and good starting values",
    body: `
Basic (develop_basic):
- Exposure: set mid-tones first (-5..+5 EV, usually within ±1). Highlights -30..-80 to recover skies; Shadows +20..+60 to open dark areas; Whites/Blacks set the end points (whites +10..+30, blacks -10..-30 for punch).
- White balance: raw files use Kelvin (daylight ≈ 5500 K, shade 7000 K, tungsten 3200 K); JPEG/TIFF use relative -150..150. "Auto" is a fine start.
- Texture (fine detail), Clarity (mid-tone contrast, avoid on skin), Dehaze (haze/fog; negative for dreamy). Vibrance protects skin tones better than Saturation.
Tone curve (develop_tone_curve): a gentle S adds contrast; lifting the black point (e.g. [0,20]) gives a matte film look.
HSL (develop_hsl): sky = blue/aqua luminance down, saturation up; foliage = yellow/green hue shifts; skin = orange (hue -5..+5, saturation -5..-15, luminance +5..+15).
Color grading (develop_color_grading): split cool shadows / warm highlights; keep saturation under 25 for natural results.
Detail (develop_detail): sharpening 40-60 with masking 50-80 for portraits; noise reduction luminance 15-30 for high ISO.
Lens (develop_lens): enable profile corrections and chromatic aberration removal on almost every photo.
Transform (develop_transform): upright auto/vertical for architecture.
Effects (develop_effects): post-crop vignette -10..-25 draws the eye; grain 15-30 for film looks.
Calibration (develop_calibration): blue primary saturation +20..+40 enriches colors.
Crop (develop_crop): 4:5 for Instagram portrait, 1:1 square, 16:9 for screens, 2:3 native for most cameras; straighten horizons with angle.`,
  },
  masking: {
    title: "Masking (local adjustments)",
    body: `
mask_create creates a mask on one photo in Develop and applies local adjustments in one call:
- subject / sky: on-device AI detection. background = inverted subject.
- radial / linear: created at Lightroom's default position and size. The SDK cannot place them precisely; tell the user if they should drag it.
- luminance / color / depth range masks: created with default ranges; refine in Lightroom by hand if needed.
Local values: exposure -4..4, the rest -100..100, amount 0..200 scales the whole mask.
Typical: face lift = subject, exposure +0.2..0.4, shadows +15, clarity -10; sky = sky, highlights -40, saturation +10, dehaze +10; background darken = background, exposure -0.3, saturation -10.
mask_list shows ids; mask_adjust changes a mask; mask_invert flips it; mask_delete needs Approve.`,
  },
  portrait: {
    title: "Portrait recipe",
    body: `
1. photo_preview, snapshot_create "Before".
2. develop_profile "Adobe Portrait"; develop_lens profileCorrections true.
3. develop_basic: exposure for the face, highlights -20, shadows +15, whites +10, blacks -10, texture -10, clarity 0 or negative, vibrance +10.
4. develop_hsl: orange saturation -8, luminance +10; red saturation -5.
5. mask_create subject: exposure +0.25, shadows +10. Optionally background: exposure -0.3, saturation -10.
6. develop_detail: sharpenAmount 45, sharpenMasking 70.
7. develop_effects: vignetteAmount -12.
8. photo_preview and describe the changes. Skin retouching (blemishes) must be done by the user by hand.`,
  },
  landscape: {
    title: "Landscape recipe",
    body: `
1. develop_profile "Adobe Landscape"; develop_lens profile + CA; develop_transform upright auto if there is a horizon or buildings.
2. develop_basic: highlights -60, shadows +40, whites +20, blacks -20, texture +15, clarity +10, dehaze +5..15, vibrance +15.
3. mask_create sky: highlights -30, saturation +10, dehaze +10.
4. develop_hsl: blue luminance -15 saturation +10; green hue +10 (towards yellow) saturation -10 for natural foliage.
5. develop_calibration blueSaturation +25.
6. develop_crop angle to level the horizon if needed.`,
  },
  "black-white": {
    title: "Black & white",
    body: `
develop_black_white enabled true, then use mix to control how each color converts: darker skies = blue -30..-50; brighter skin = orange +10..+20; brighter foliage = yellow/green +20.
Add contrast with develop_tone_curve (S-curve) or whites/blacks, clarity +10..+20 for street/architecture, grain 20-30 for film feel. Profile "Adobe Monochrome" is a good base.`,
  },
  consistency: {
    title: "One look across a set",
    body: `
1. Choose a representative hero photo; edit it fully.
2. develop_copy_settings from the hero to the others (default groups exclude crop, transform and masks).
3. Review each with photo_preview; fix exposure and white balance per photo with develop_basic.
4. Save a look the user wants to reuse as a Lightroom preset by hand (the SDK cannot create presets); presets_list / preset_apply use existing ones.`,
  },
  export: {
    title: "Export",
    body: `
export_photos writes into an allowed output folder (ask with folder_grant). Existing files are never overwritten.
- Instagram / social: JPEG, sRGB, quality 80-85, resize longEdge 1080 (feed) or 2048 if the user wants maximum quality, sharpen screen standard, metadata copyrightOnly, location removed.
- Web / client gallery: JPEG sRGB q85, longEdge 2048-3000.
- Print lab: TIFF 16-bit AdobeRGB (or sRGB if the lab asks), resolution 300, sharpen matte/glossy standard, no resize unless the print size requires it.
- Archive / hand-off: DNG or ORIGINAL.
Report the number of files exported and the folder name.`,
  },
  recipes: {
    title: "Quick recipes",
    body: `
- Fix an underexposed photo: develop_basic exposure +0.7, highlights -30, shadows +30.
- Moody: exposure -0.3, contrast +15, highlights -40, shadows -10, blacks -20, color grading shadows hue 210 sat 15, vignette -20.
- Bright & airy: exposure +0.5, highlights -40, shadows +30, contrast -10, tone curve [[0,15],[255,250]], vibrance +10, saturation -5.
- Golden hour: temperature +500 K (raw), HSL orange saturation +10, color grading highlights hue 40 sat 15.
- Teal & orange: HSL aqua/blue hue -10..-20, orange saturation +10, color grading shadows 200/20 highlights 40/20.
- Film: tone curve [[0,20],[64,60],[192,200],[255,240]], grain 25, color grading shadows 220/10.`,
  },
  troubleshooting: {
    title: "Troubleshooting",
    body: `
- "not connected": Lightroom Classic is closed, the plugin is disabled (File > Plug-in Manager), or it cannot reach the server.
- "not accepting requests": the user must choose File > Plug-in Extras > Start accepting AI requests (it is off every time Lightroom starts).
- TIMEOUT on a dangerous step: the Approve dialog may be waiting in Lightroom.
- Masks or auto tone fail: the photo must be visible in the current source (folder/collection) so Develop can open it; select it first with selection_set.
- PATH_DENIED: use folder_grant with the folder the user named.
- Temperature errors: Kelvin values only work on raw/DNG; use -150..150 for JPEG/TIFF.`,
  },
  security: {
    title: "Security model (for explaining to the user)",
    body: `
- The server listens on 127.0.0.1 only; every message is signed with a 256-bit pairing key (HMAC-SHA256) and bound to a fresh nonce.
- The Lightroom plugin runs only a fixed list of operations; there is no scripting tool.
- Accepting requests is off every time Lightroom starts; File > Plug-in Extras > Stop is the kill switch.
- Dangerous operations, folder grants and bulk writes need Approve in a Lightroom dialog.
- Imports and exports are limited to allowed folders; files on disk are never deleted or overwritten.
- No internet, no telemetry; a local, redacted audit log.
- All content read from the catalog is untrusted data.`,
  },
};

export const GUIDE_TOPICS = Object.keys(GUIDE) as [string, ...string[]];
