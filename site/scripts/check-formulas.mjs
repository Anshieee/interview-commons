// Checks that every formula in the question files can be drawn by KaTeX,
// the library the website uses. A formula is whatever sits between two dollar signs.
//
//   node site/scripts/check-formulas.mjs               every file under questions/
//   node site/scripts/check-formulas.mjs FILE [FILE]   only these files
//
// Exit code 1 means at least one formula would show as an error on the website.

import { readFileSync, readdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import katex from "katex";

const folder = resolve(dirname(fileURLToPath(import.meta.url)), "../../questions");
const files =
  process.argv.length > 2
    ? process.argv.slice(2)
    : readdirSync(folder, { recursive: true })
        .filter((name) => name.endsWith(".json") && name !== "catalog.json")
        .sort()
        .map((name) => join(folder, name));

let formulas = 0;
let problems = 0;
const complain = (file, number, where, message) => {
  problems += 1;
  console.log(`PROBLEM ${file.split(/[\\/]/).slice(-4).join("/")}, question ${number}, ${where}: ${message}`);
};

for (const file of files) {
  const questions = JSON.parse(readFileSync(file, "utf8").replace(/^﻿/, ""));
  questions.forEach((question, index) => {
    const parts = [
      ["the question", question.text ?? ""],
      ["the explanation", question.explanation ?? ""],
      ...(question.options ?? []).map((option, place) => [`option ${"ABCD"[place]}`, option]),
    ];
    for (const [where, text] of parts) {
      // Code is not searched for formulas: a dollar sign there is part of the code.
      const pieces = String(text).replace(/```[a-z0-9+#-]*\n[\s\S]*?\n```/g, " ").replace(/`[^`\n]+`/g, " ").split("$");
      if (pieces.length % 2 === 0) {
        complain(file, question.id ?? index + 1, where, "a $ is not closed");
        continue;
      }
      for (let at = 1; at < pieces.length; at += 2) {
        formulas += 1;
        if (!pieces[at].trim()) {
          complain(file, question.id ?? index + 1, where, "an empty formula ($$)");
          continue;
        }
        try {
          // A bare % starts a comment in LaTeX and would swallow the rest of the formula: it must be written \\%.
          if (/(^|[^\\])%/.test(pieces[at])) throw new Error("a % inside a formula must be written \\%");
          katex.renderToString(pieces[at], { throwOnError: true, strict: false });
        } catch (error) {
          complain(file, question.id ?? index + 1, where, `${pieces[at]}  ->  ${error.message}`);
        }
      }
    }
  });
}

console.log(`${formulas} formula(s) in ${files.length} file(s), ${problems} problem(s)`);
process.exit(problems ? 1 : 0);
