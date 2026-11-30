import process from "node:process";
import { appendFileSync } from "node:fs";
import { relative, sep } from "node:path";

/** Record completed cases as they finish. Fail-fast can interrupt other workers. */
export default class PassedTests {
  onBegin(config) {
    this.root = config.rootDir;
  }

  onTestEnd(test, result) {
    if (result.status !== test.expectedStatus || result.status === "skipped") return;
    const [, project, , ...titles] = test.titlePath();
    // Such a title cannot be represented unambiguously in a Playwright test list.
    if (titles.some(title => /[\r\n›]/.test(title))) return;
    const file = relative(this.root, test.location.file).split(sep).join("/");
    const entry = [`[${project}]`, file, ...titles].join(" › ");
    appendFileSync(process.env.CAD_E2E_CHECKPOINT, entry + "\n");
  }
}
