import { z } from "zod";
import type { Purpose } from "../home.js";

export type Level = "read" | "write" | "danger";
export type Args = Record<string, unknown>;

export interface PathArg {
  /** Argument key holding a path (string) or a list of paths (string[]). */
  key: string;
  purpose: Purpose;
  mustExist?: boolean;
  /** The argument names a folder, not a file. */
  directory?: boolean;
  /** The argument may be a file or a folder. */
  fileOrDirectory?: boolean;
}

export interface ToolDef {
  name: string;
  title: string;
  description: string;
  level: Level;
  /** Operation name registered in the Lightroom plugin (Ops*.lua). */
  op: string;
  input: z.ZodRawShape;
  paths?: PathArg[];
  timeoutMs?: number;
  /** Optional transformation of a successful result (for example, attaching an image). */
  post?: "image";
  /** Converts the validated, friendly arguments into the operation's arguments (runs in the server). */
  transform?: (args: Args) => Args;
}

// ---- shared schemas ----------------------------------------------------------

/** Lightroom photo identifier (photo uuid from photos_search, selection_get or photo_info). */
export const Uuid = z.string().regex(/^[0-9A-Za-z-]{8,64}$/, "Use a photo id from photos_search or selection_get");

export const PhotosRef = {
  photos: z.array(Uuid).min(1).max(5000).optional()
    .describe("Photo ids from photos_search / selection_get. Omit to use the photos currently selected in Lightroom."),
};

export const PhotoRef = {
  photo: Uuid.optional().describe("Photo id. Omit to use the most-selected (active) photo in Lightroom."),
};

export const Paging = {
  offset: z.number().int().min(0).max(1_000_000).optional().describe("Skip this many results"),
  limit: z.number().int().min(1).max(500).optional().describe("Max results (default 100)"),
};

export const Label = z.enum(["none", "red", "yellow", "green", "blue", "purple"]);
export const Flag = z.enum(["pick", "reject", "none"]);
export const Rating = z.number().int().min(0).max(5);
export const Text = (max = 2000) => z.string().max(max);
export const Name = z.string().min(1).max(255);
export const CollectionId = z.number().int().positive().describe("Collection id from collections_list");

/** Slider helpers. */
export const S100 = z.number().min(-100).max(100);
export const P100 = z.number().min(0).max(100);
export const Hue360 = z.number().min(0).max(359);
