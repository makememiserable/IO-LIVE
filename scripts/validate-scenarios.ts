import { loadScenarioFiles, formatIssues } from "../src/lib/scenario-loader";

let failed = 0;
for (const { file, result } of loadScenarioFiles()) {
  if (result.success) {
    console.log(`OK   ${file} (${result.data.injects.length} injects, ${result.data.personas.length} personas)`);
  } else {
    failed++;
    console.error(`FAIL ${file}\n${formatIssues(result)}`);
  }
}
process.exit(failed ? 1 : 0);
