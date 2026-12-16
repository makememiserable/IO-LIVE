import fs from "node:fs";
import path from "node:path";
import { scenarioSchema, type ScenarioFile } from "./scenario-schema";

export const SCENARIO_DIR = path.join(process.cwd(), "scenarios");

/** Reads every scenarios/<slug>/scenario.json and validates it. */
export function loadScenarioFiles(dir = SCENARIO_DIR): { file: string; result: ReturnType<typeof scenarioSchema.safeParse> }[] {
  return fs
    .readdirSync(dir, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => path.join(dir, d.name, "scenario.json"))
    .filter((f) => fs.existsSync(f))
    .map((file) => ({ file, result: scenarioSchema.safeParse(JSON.parse(fs.readFileSync(file, "utf8"))) }));
}

export function formatIssues(result: { success: false; error: { issues: { path: PropertyKey[]; message: string }[] } }) {
  return result.error.issues.map((i) => `  - ${i.path.join(".")}: ${i.message}`).join("\n");
}

export type { ScenarioFile };
