// Checks that a language marked "rtl" in questions/catalog.json is read right to left,
// and every other language left to right (src/lib/direction.ts).
//
//   node --experimental-strip-types site/scripts/check-direction.mjs

import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { directionOf } from "../src/lib/direction.ts";

const languages = [{ code: "en", name: "English" }, { code: "ar", name: "Arabic", rtl: true }, { code: "fr", name: "French", rtl: false }];
const wanted = { en: "ltr", ar: "rtl", fr: "ltr", xx: "ltr" };
let problems = 0;
for (const [code, dir] of Object.entries(wanted)) {
  if (directionOf(languages, code) !== dir) {
    problems += 1;
    console.log(`PROBLEM ${code} should be ${dir}`);
  }
}

const catalog = JSON.parse(readFileSync(resolve(dirname(fileURLToPath(import.meta.url)), "../../questions/catalog.json"), "utf8"));
for (const language of catalog.languages ?? []) {
  if (directionOf(catalog.languages, language.code) !== (language.rtl ? "rtl" : "ltr")) {
    problems += 1;
    console.log(`PROBLEM catalog language ${language.code} has the wrong direction`);
  }
}

console.log(problems ? `${problems} problem(s)` : "Directions agree with the catalog.");
process.exit(problems ? 1 : 0);
