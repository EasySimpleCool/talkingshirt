// Minifies the vendored three.js into public/js/vendor/three-min, which is what the page loads.
// vendor/three (outside public/, so it isn't deployed) stays the untouched copy from npm (three 0.187.0 ships no minified build);
// this only strips whitespace and shortens names, about a third of the size.
//
//   npm run three:min              rebuild the minified copy
//   npm run three:min -- --check   fail if it is out of date
//
// `npm test` runs the same check (scripts/three-min.test.js). After moving three to a new release
// (docs/3d-shirt.md), run this and commit the result.
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { transform } from "esbuild";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const SRC = join(ROOT, "vendor/three");
const OUT = join(ROOT, "public/js/vendor/three-min");

// Only what the page imports. The names and layout are kept, so the files' own relative imports
// (three.module.js -> ./three.core.js, GLTFLoader -> ../utils/...) still resolve.
export const FILES = [
  "three.module.js",
  "three.core.js",
  "addons/loaders/GLTFLoader.js",
  "addons/utils/BufferGeometryUtils.js",
  "addons/utils/SkeletonUtils.js",
  "addons/environments/RoomEnvironment.js",
];

const lf = (text) => text.split("\r\n").join("\n");

export async function minified(file) {
  const { code } = await transform(lf(readFileSync(join(SRC, file), "utf8")), { minify: true, format: "esm" });
  return code;
}

/** True if the minified copy of `file` on disk is what the vendored source gives now. */
export async function upToDate(file) {
  try {
    return lf(readFileSync(join(OUT, file), "utf8")) === await minified(file);
  } catch {
    return false;
  }
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const check = process.argv.includes("--check");
  let stale = 0;
  for (const file of FILES) {
    if (await upToDate(file)) continue;
    stale++;
    if (check) console.error(`vendor/three-min/${file} is out of date`);
    else {
      mkdirSync(dirname(join(OUT, file)), { recursive: true });
      writeFileSync(join(OUT, file), await minified(file));
      console.log(`wrote vendor/three-min/${file}`);
    }
  }
  if (!check) copyFileSync(join(SRC, "LICENSE"), join(OUT, "LICENSE"));
  if (check && stale) {
    console.error("Run `npm run three:min` and commit the result.");
    process.exit(1);
  }
  if (!stale) console.log(`${FILES.length} files, all up to date`);
}
