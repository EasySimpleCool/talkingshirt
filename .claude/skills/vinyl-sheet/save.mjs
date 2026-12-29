// Saves a mat's cut file to Downloads: node save.mjs <number of words> <svgAssets URL>...
import { writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const [count, ...urls] = process.argv.slice(2);
const files = await Promise.all(urls.map(async (url) => {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Download failed: ${res.status}`);
  return res.text();
}));
const svg = files.find((s) => /<g id="Cut [^"]+">/.test(s));
if (!svg) throw new Error("None of these is the Cut frame");

// Anything but a letter outline (a background, the mat's edge) would be cut too.
const extra = [...svg.matchAll(/<([a-zA-Z]+)/g)].map((m) => m[1]).filter((tag) => !["svg", "g", "path"].includes(tag));
if (extra.length || /\s(transform|stroke)="/.test(svg)) throw new Error(`Not only letter outlines: ${extra}`);
const words = new Set([...svg.matchAll(/ id="[^"]* (pi_\w+)"/g)].map((m) => m[1]));
if (words.size !== Number(count)) throw new Error(`Expected ${count} words, found ${words.size}`);

const name = svg.match(/<g id="(Cut [\w -]+)">/)[1];
const [, w, h] = svg.match(/viewBox="0 0 ([\d.]+) ([\d.]+)"/);
const d = [...svg.matchAll(/ d="([^"]+)"/g)].map((m) => m[1]).join("");
const file = join(homedir(), "Downloads", `${name}.svg`);
// One path, so the cutter's software keeps the words where they are. 72 px is an inch (sheet.js).
writeFileSync(file, `<svg xmlns="http://www.w3.org/2000/svg" width="${w / 72}in" height="${h / 72}in" viewBox="0 0 ${w} ${h}"><path fill-rule="evenodd" d="${d}"/></svg>\n`);
console.log(file);
