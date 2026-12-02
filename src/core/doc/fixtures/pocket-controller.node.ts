import { readFileSync } from "node:fs";

export default readFileSync(new URL("./pocket-controller.step", import.meta.url), "utf8");
