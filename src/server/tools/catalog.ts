import { z } from "zod";
import { CollectionId, Flag, Label, Paging, PhotoRef, PhotosRef, Rating, Uuid, type ToolDef } from "./types.js";

export const CATALOG_TOOLS: ToolDef[] = [
  {
    name: "catalog_info", title: "Catalog overview", level: "read", op: "catalog.info",
    description: "Overview of the open Lightroom Classic catalog: catalog file name, number of photos, current module (library/develop/...), number of selected photos and the active photo id. Start here.",
    input: {},
  },
  {
    name: "folders_list", title: "List catalog folders", level: "read", op: "catalog.folders",
    description: "Folders known to the catalog, as a tree with photo counts. Use folderPath from here in photos_search.",
    input: { depth: z.number().int().min(1).max(8).optional().describe("Levels to descend (default 3)") },
  },
  {
    name: "collections_list", title: "List collections", level: "read", op: "catalog.collections",
    description: "Collections and collection sets as a tree with ids, smart-collection flag and photo counts.",
    input: {},
  },
  {
    name: "keywords_list", title: "List keywords", level: "read", op: "catalog.keywords",
    description: "The catalog's keyword hierarchy (names and synonyms).",
    input: { depth: z.number().int().min(1).max(8).optional().describe("Levels to descend (default 4)") },
  },
  {
    name: "photos_search", title: "Find photos", level: "read", op: "catalog.search",
    description: "Find photos by rating, flag, color label, keyword, file name, camera, lens, file type, capture date, folder or collection. All criteria combine with AND. Returns photo ids (use them in other tools), file name, rating, flag, label and capture time. Large catalogs: narrow by folder or collection.",
    input: {
      folderPath: z.string().max(1024).optional().describe("Only photos in this catalog folder (path as folders_list shows it), including subfolders"),
      collectionId: CollectionId.optional(),
      minRating: Rating.optional(),
      maxRating: Rating.optional(),
      flag: Flag.optional(),
      label: Label.optional(),
      keyword: z.string().max(200).optional().describe("Keyword name contains this text (case-insensitive)"),
      fileName: z.string().max(200).optional().describe("File name contains this text"),
      camera: z.string().max(200).optional().describe("Camera model contains this text"),
      lens: z.string().max(200).optional().describe("Lens contains this text"),
      fileType: z.enum(["raw", "dng", "jpeg", "tiff", "psd", "heic", "png", "video"]).optional(),
      capturedAfter: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().describe("YYYY-MM-DD"),
      capturedBefore: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().describe("YYYY-MM-DD"),
      virtualCopies: z.enum(["include", "exclude", "only"]).optional().describe("Default include"),
      sort: z.enum(["captureTime", "fileName", "rating"]).optional().describe("Default captureTime"),
      ...Paging,
    },
    timeoutMs: 120_000,
  },
  {
    name: "selection_get", title: "Selected photos", level: "read", op: "photo.selection",
    description: "The photos currently selected in Lightroom (ids, file names, rating, flag, label) and which one is active.",
    input: { ...Paging },
  },
  {
    name: "selection_set", title: "Select photos", level: "write", op: "photo.select",
    description: "Select photos in Lightroom's filmstrip/grid. The first id becomes the active photo (the one shown in Develop). Photos must be in the current source (folder/collection) to be visible.",
    input: { photos: z.array(Uuid).min(1).max(5000) },
  },
  {
    name: "photo_info", title: "Photo details", level: "read", op: "photo.info",
    description: "Full details of one photo: file name (no folder), type, dimensions, capture time, camera, lens, exposure (shutter, aperture, ISO, focal length), GPS present or not, rating, flag, label, title, caption, keywords, collections, virtual-copy state and a summary of its develop settings.",
    input: { ...PhotoRef },
  },
  {
    name: "photo_preview", title: "See a photo", level: "read", op: "photo.preview", post: "image",
    description: "Returns a JPEG preview of the photo as currently developed, so you can check the result visually. Size is limited by the server (default longest edge 1024 px).",
    input: { ...PhotoRef, size: z.number().int().min(128).max(2048).optional().describe("Longest edge in pixels") },
    timeoutMs: 60_000,
  },
  {
    name: "module_switch", title: "Switch module", level: "write", op: "system.module",
    description: "Switch Lightroom to the Library or Develop module (masking and auto adjustments switch to Develop automatically).",
    input: { module: z.enum(["library", "develop"]) },
  },
];

export const ORGANIZE_TOOLS: ToolDef[] = [
  {
    name: "photo_set_rating", title: "Set star rating", level: "write", op: "organize.rating",
    description: "Set the star rating (0-5) of photos. One undo step in Lightroom.",
    input: { ...PhotosRef, rating: Rating },
  },
  {
    name: "photo_set_flag", title: "Pick or reject", level: "write", op: "organize.flag",
    description: "Flag photos as pick, reject or unflagged. Rejecting never deletes anything.",
    input: { ...PhotosRef, flag: Flag },
  },
  {
    name: "photo_set_label", title: "Set color label", level: "write", op: "organize.label",
    description: "Set the color label of photos (red, yellow, green, blue, purple or none).",
    input: { ...PhotosRef, label: Label },
  },
  {
    name: "photo_set_metadata", title: "Set title, caption, copyright", level: "write", op: "organize.metadata",
    description: "Set IPTC title, caption, headline, copyright and creator of photos. Arabic text is supported. Only the fields you pass change; pass an empty string to clear a field.",
    input: {
      ...PhotosRef,
      title: z.string().max(500).optional(),
      caption: z.string().max(4000).optional(),
      headline: z.string().max(500).optional(),
      copyright: z.string().max(500).optional(),
      creator: z.string().max(300).optional(),
    },
  },
  {
    name: "keywords_add", title: "Add keywords", level: "write", op: "organize.addKeywords",
    description: "Add keywords to photos. Missing keywords are created. Use \"Parent > Child\" to place a keyword under a parent.",
    input: { ...PhotosRef, keywords: z.array(z.string().min(1).max(200)).min(1).max(50) },
  },
  {
    name: "keywords_remove", title: "Remove keywords", level: "write", op: "organize.removeKeywords",
    description: "Remove keywords from photos (the keywords stay in the catalog).",
    input: { ...PhotosRef, keywords: z.array(z.string().min(1).max(200)).min(1).max(50) },
  },
  {
    name: "collection_create", title: "Create a collection", level: "write", op: "organize.createCollection",
    description: "Create a regular collection (optionally inside a collection set, created if missing) and optionally add photos to it. Returns the collection id. Existing collections with the same name are reused.",
    input: {
      name: z.string().min(1).max(200),
      set: z.string().min(1).max(200).optional().describe("Collection set name"),
      ...PhotosRef,
      addPhotos: z.boolean().optional().describe("Add the given or selected photos (default false)"),
    },
  },
  {
    name: "smart_collection_create", title: "Create a smart collection", level: "write", op: "organize.createSmartCollection",
    description: "Create a smart collection that always contains photos matching the rules (AND).",
    input: {
      name: z.string().min(1).max(200),
      set: z.string().min(1).max(200).optional(),
      minRating: Rating.optional(),
      flag: Flag.optional(),
      label: Label.optional(),
      keyword: z.string().max(200).optional().describe("Keywords contain this text"),
      capturedInLastDays: z.number().int().min(1).max(36500).optional(),
    },
  },
  {
    name: "collection_add_photos", title: "Add photos to a collection", level: "write", op: "organize.collectionAdd",
    description: "Add photos to a regular collection.",
    input: { collectionId: CollectionId, ...PhotosRef },
  },
  {
    name: "collection_remove_photos", title: "Remove photos from a collection", level: "write", op: "organize.collectionRemove",
    description: "Remove photos from a regular collection (the photos stay in the catalog).",
    input: { collectionId: CollectionId, ...PhotosRef },
  },
  {
    name: "virtual_copy_create", title: "Create virtual copies", level: "write", op: "organize.virtualCopy",
    description: "Create a virtual copy of each photo, to try another edit without touching the original edit. Returns the new ids.",
    input: { ...PhotosRef, copyName: z.string().max(100).optional().describe("Copy name, e.g. \"B&W\"") },
  },
  {
    name: "photo_rotate", title: "Rotate photos", level: "write", op: "organize.rotate",
    description: "Rotate photos 90° left or right (metadata only, non-destructive).",
    input: { ...PhotosRef, direction: z.enum(["left", "right"]) },
  },
  {
    name: "photos_import", title: "Import photos", level: "danger", op: "organize.import",
    description: "Add photos to the catalog in place (no copy or move) from an allowed media folder: one file, a list of files, or a whole folder. Optionally into a collection.",
    input: {
      paths: z.array(z.string().min(1).max(4096)).min(1).max(500).describe("Absolute file or folder paths inside an allowed media folder"),
      recursive: z.boolean().optional().describe("For folders: include subfolders (default false)"),
      collectionId: CollectionId.optional(),
    },
    paths: [{ key: "paths", purpose: "media", mustExist: true, fileOrDirectory: true }],
    timeoutMs: 600_000,
  },
  {
    name: "photos_remove_from_catalog", title: "Remove photos from the catalog", level: "danger", op: "organize.removeFromCatalog",
    description: "Remove photos from the catalog. Files on disk are never deleted, but their Lightroom edits, keywords and collection membership are lost unless saved to XMP.",
    input: { photos: z.array(Uuid).min(1).max(500) },
  },
];
