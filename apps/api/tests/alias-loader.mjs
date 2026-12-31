import { registerHooks } from "node:module";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL, fileURLToPath } from "node:url";

const apiRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);
const repoRoot = path.resolve(apiRoot, "../..");

function withJsIfNeeded(absPath) {
  if (fs.existsSync(absPath) && fs.statSync(absPath).isFile()) return absPath;
  if (fs.existsSync(`${absPath}.js`)) return `${absPath}.js`;
  return absPath;
}

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith("@/")) {
      const target = withJsIfNeeded(path.join(apiRoot, "src", specifier.slice(2)));
      return { shortCircuit: true, url: pathToFileURL(target).href };
    }
    if (specifier === "@repo/db") {
      const target = path.join(repoRoot, "packages/db/src/index.js");
      return { shortCircuit: true, url: pathToFileURL(target).href };
    }
    if (
      (specifier.startsWith("./") || specifier.startsWith("../")) &&
      context.parentURL?.startsWith(pathToFileURL(path.join(apiRoot, "src")).href)
    ) {
      const parentDir = path.dirname(fileURLToPath(context.parentURL));
      const target = withJsIfNeeded(path.resolve(parentDir, specifier));
      return { shortCircuit: true, url: pathToFileURL(target).href };
    }
    return nextResolve(specifier, context);
  },
});
