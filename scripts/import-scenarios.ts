import { PrismaClient } from "@prisma/client";
import { loadScenarioFiles, formatIssues } from "../src/lib/scenario-loader";
import { importScenario } from "../src/lib/scenario-import";

const db = new PrismaClient();
async function main() {
  let failed = 0;
  for (const { file, result } of loadScenarioFiles()) {
    if (!result.success) {
      failed++;
      console.error(`FAIL ${file}\n${formatIssues(result)}`);
      continue;
    }
    const r = await importScenario(db, result.data);
    console.log(r.skipped ? `SKIP ${r.slug}: ${r.reason}` : `IMPORTED ${r.slug}${r.archived ? ` (older edition kept as ${r.archived})` : ""}`);
  }
  if (failed) process.exitCode = 1;
}
main().finally(() => db.$disconnect());
