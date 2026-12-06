# Manual test checklist (inside Lightroom Classic)

Automated tests run the plugin's Lua code under Lua 5.1 with mocked SDK modules. These checks confirm the real Lightroom behaviour.
Use a test catalog (File > New Catalog) with ~10 photos (raw + JPEG). Mark each item PASS / FAIL.

## Install and connection
- [ ] Installer finishes; plugin listed in File > Plug-in Manager as "Lightroom MCP Safe", status section shows "Pairing key: found".
- [ ] After a Lightroom restart, AI bridge status shows "Accepting AI requests: OFF"; `lr_status` reports "not accepting".
- [ ] Start accepting AI requests → `lr_status` ready: true, shows Lightroom version, module, catalog name.
- [ ] Stop accepting → the next tool call fails with "not accepting".
- [ ] Status shows "Signature engine: Lightroom native" (fallback "built-in" also works, but slower for previews).

## Catalog and organizing
- [ ] `catalog_info`, `folders_list`, `collections_list`, `keywords_list` return real data.
- [ ] `photos_search` with minRating / keyword / fileType / dates returns the expected photos.
- [ ] `selection_get` matches the grid selection; `selection_set` changes it.
- [ ] `photo_info` shows camera, lens, exposure; no folder paths.
- [ ] `photo_preview` returns an image of the current edit.
- [ ] Rating, flag, label, title/caption (Arabic), keywords add/remove, collection create/add/remove, smart collection, virtual copy, rotate: visible in Lightroom; each is one Edit > Undo step.
- [ ] Rating 60 photos → Approve dialog appears; Deny → nothing changes.

## Develop
- [ ] `develop_basic` on a raw (Kelvin) and a JPEG (relative temperature) photo.
- [ ] Tone curve S-curve, HSL, color grading, detail, effects, lens, transform upright, calibration, black & white, profile.
- [ ] `develop_crop` aspect 4:5 on landscape and portrait photos; angle; reset.
- [ ] `develop_auto` tone/WB; `develop_copy_settings` excludes crop and masks; snapshot "Before AI sync" exists.
- [ ] `presets_list`, `preset_apply`, `snapshot_create`.
- [ ] `develop_reset` asks for Approve.

## Masks
- [ ] `mask_create` subject / sky / background with local adjustments; radial / linear / luminance / color / depth create a mask.
- [ ] `mask_list`, `mask_adjust`, `mask_invert`; `mask_delete` asks for Approve.

## Import and export
- [ ] `photos_import` of a file and a folder in the media folder asks for Approve, then adds photos.
- [ ] Import outside the allowed folders → PATH_DENIED without a dialog.
- [ ] `export_photos` JPEG 1080 px sRGB into the output folder; exporting twice adds a number, never overwrites; GPS removed.
- [ ] TIFF 16-bit, DNG, ORIGINAL exports.
- [ ] Export to another folder → `folder_grant` dialog shows the exact path; Deny → nothing granted.

## Security
- [ ] Editing `secret.key` to another value → plugin status shows the server refused the key; no requests run.
- [ ] Opening `http://127.0.0.1:47851/lrms/v1/poll` in a browser does nothing (refused).
- [ ] `%APPDATA%\lr-mcp-safe\audit.log` lists the calls and contains no key.
