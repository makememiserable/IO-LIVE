import path from "node:path";

export type SniffedMedia = { kind: "IMAGE" | "VIDEO"; mime: string; ext: string };

const ascii = (b: Uint8Array, from: number, to: number) => String.fromCharCode(...b.subarray(from, to));

/**
 * Works out what a file really is from its first bytes, ignoring its name and the
 * browser's claimed type. Only formats every browser can show are accepted.
 * SVG is never accepted, because it can carry scripts.
 */
export function sniffMedia(b: Uint8Array): SniffedMedia | null {
  if (b.length < 12) return null;
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return { kind: "IMAGE", mime: "image/jpeg", ext: "jpg" };
  if (b[0] === 0x89 && ascii(b, 1, 4) === "PNG") return { kind: "IMAGE", mime: "image/png", ext: "png" };
  if (ascii(b, 0, 4) === "GIF8") return { kind: "IMAGE", mime: "image/gif", ext: "gif" };
  if (ascii(b, 0, 4) === "RIFF" && ascii(b, 8, 12) === "WEBP") return { kind: "IMAGE", mime: "image/webp", ext: "webp" };
  if (b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3) return { kind: "VIDEO", mime: "video/webm", ext: "webm" };
  if (ascii(b, 4, 8) === "ftyp") {
    const brand = ascii(b, 8, 12);
    if (/^(heic|heix|hevc|heim|heis|mif1|msf1|avif)/.test(brand)) return null; // HEIC/AVIF photos: not shown by every browser
    if (brand === "qt  ") return { kind: "VIDEO", mime: "video/quicktime", ext: "mov" };
    return { kind: "VIDEO", mime: "video/mp4", ext: "mp4" };
  }
  return null;
}

/** HEIC photos from iPhones get a clearer error message than "unsupported". */
export function looksLikeHeic(b: Uint8Array) {
  return b.length >= 12 && ascii(b, 4, 8) === "ftyp" && /^(heic|heix|mif1|msf1)/.test(ascii(b, 8, 12));
}

/** Folder for white cell uploads. Set STORAGE_DIR to keep them somewhere else. */
export function storageDir() {
  return path.resolve(/*turbopackIgnore: true*/ process.env.STORAGE_DIR || path.join(process.cwd(), "storage"));
}

export const SCENARIO_ROOT = path.join(process.cwd(), "scenarios");

/** Turns a storage key into a file path, refusing anything that would leave its folder. */
export function resolveStorageKey(key: string): string | null {
  const m = /^upload\/([A-Za-z0-9_-]+\.[a-z0-9]+)$/.exec(key) ?? null;
  if (m) return path.join(storageDir(), "uploads", m[1]);
  const s = /^scenario\/([a-z0-9-]+)\/([a-z0-9][a-z0-9._-]*)$/.exec(key);
  if (s && !s[2].includes("..")) return path.join(SCENARIO_ROOT, s[1], "media", s[2]);
  return null;
}
