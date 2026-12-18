import fs from "node:fs";
import path from "node:path";
import { scenarioSchema, type ScenarioFile } from "./scenario-schema";
import { sniffMedia } from "./media-files";

export const SCENARIO_DIR = path.join(process.cwd(), "scenarios");

type Issue = { path: PropertyKey[]; message: string };
export type LoadResult = { success: true; data: ScenarioFile } | { success: false; error: { issues: Issue[] } };

/** Every media file an inject names must exist in the package's media/ folder and really be that kind of file. */
function checkMedia(dir: string, s: ScenarioFile): Issue[] {
  const issues: Issue[] = [];
  s.injects.forEach((inj, i) =>
    inj.media.forEach((m, j) => {
      const file = path.join(dir, "media", m.file);
      if (!fs.existsSync(file)) return issues.push({ path: ["injects", i, "media", j, "file"], message: `Missing file media/${m.file}` });
      const fd = fs.openSync(file, "r");
      const head = Buffer.alloc(32);
      fs.readSync(fd, head, 0, 32, 0);
      fs.closeSync(fd);
      const kind = sniffMedia(head)?.kind;
      const wantVideo = /\.(mp4|webm)$/.test(m.file);
      if (!kind || (kind === "VIDEO") !== wantVideo) issues.push({ path: ["injects", i, "media", j, "file"], message: `media/${m.file} is not a valid ${wantVideo ? "video" : "image"}` });
    }),
  );
  return issues;
}

/** Reads every scenarios/<slug>/scenario.json and validates it, including its media files. */
export function loadScenarioFiles(dir = SCENARIO_DIR): { file: string; result: LoadResult }[] {
  return fs
    .readdirSync(dir, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => path.join(dir, d.name, "scenario.json"))
    .filter((f) => fs.existsSync(f))
    .map((file) => {
      const parsed = scenarioSchema.safeParse(JSON.parse(fs.readFileSync(file, "utf8")));
      if (!parsed.success) return { file, result: { success: false as const, error: { issues: parsed.error.issues } } };
      const issues = checkMedia(path.dirname(file), parsed.data);
      if (path.basename(path.dirname(file)) !== parsed.data.slug) issues.push({ path: ["slug"], message: `Slug must match the folder name "${path.basename(path.dirname(file))}"` });
      return { file, result: issues.length ? { success: false as const, error: { issues } } : { success: true as const, data: parsed.data } };
    });
}

export function formatIssues(result: { success: false; error: { issues: Issue[] } }) {
  return result.error.issues.map((i) => `  - ${i.path.join(".")}: ${i.message}`).join("\n");
}

export type { ScenarioFile };
