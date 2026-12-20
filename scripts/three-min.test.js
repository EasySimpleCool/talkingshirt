import { describe, expect, it } from "vitest";
import { FILES, upToDate } from "./three-min.mjs";

// The page loads public/js/vendor/three-min, a minified copy of public/js/vendor/three.
describe("public/js/vendor/three-min", () => {
  it.each(FILES)("%s matches the vendored source (else run `npm run three:min`)", async (file) => {
    expect(await upToDate(file)).toBe(true);
  });
});
