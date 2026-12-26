// Checks that the rules the "Write questions" form applies in the browser (src/lib/validate.ts)
// agree with the bank: every question already in the bank must pass them, and a few broken
// questions must be refused. tools/bank.py holds the same rules for pull requests.
//
//   node site/scripts/check-validator.mjs

import { readFileSync, readdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { problemOf } from "../src/lib/validate.ts";

const folder = resolve(dirname(fileURLToPath(import.meta.url)), "../../questions");
let checked = 0;
let problems = 0;
for (const name of readdirSync(folder, { recursive: true })) {
  if (!name.endsWith(".json") || name === "catalog.json") continue;
  for (const item of JSON.parse(readFileSync(join(folder, name), "utf8"))) {
    checked += 1;
    const problem = problemOf(item);
    if (problem) {
      problems += 1;
      console.log(`PROBLEM the form would refuse ${name}, question ${item.id}: ${problem}`);
    }
  }
}

const good = { id: 1, kind: "mcq", difficulty: 2, text: "What is 2 + 2?", options: ["3", "4", "5", "6"], answer: 1, explanation: "2 + 2 = 4." };
const broken = [
  { ...good, options: ["3", "4", "5"] },
  { ...good, options: ["3", "4", "4 ", "6"] },
  { ...good, options: ["3", "4", "5", "None of the above"] },
  { ...good, answer: 4 },
  { ...good, difficulty: 5 },
  { ...good, text: "It costs $5." },
  { ...good, text: "What does this print?\n```js\nlet a = 1;" },
  { ...good, explanation: "" },
  { ...good, kind: "multi", options: ["a", "b", "c", "d"], answer: [1] },
  { ...good, kind: "multi", options: ["a", "b", "c", "d"], answer: [2, 0] },
  { id: 1, kind: "tf", difficulty: 1, text: "Water is wet.", answer: 1, explanation: "Yes." },
  { id: 1, kind: "num", difficulty: 1, text: "2 + 2?", answer: "4", explanation: "4." },
  { id: 1, kind: "order", difficulty: 1, text: "Order.", options: ["a", "b"], explanation: "x" },
  { id: 1, kind: "qa", difficulty: 1, text: "Why?", options: [], explanation: "Because." },
];
for (const item of broken) {
  if (!problemOf(item)) {
    problems += 1;
    console.log(`PROBLEM the form would accept a broken question: ${JSON.stringify(item)}`);
  }
}
if (problemOf(good)) {
  problems += 1;
  console.log("PROBLEM the form refuses a good question");
}
console.log(`${checked} question(s) pass the form's rules, ${broken.length} broken one(s) tried, ${problems} problem(s)`);
process.exit(problems ? 1 : 0);
