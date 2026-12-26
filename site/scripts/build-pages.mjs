// Writes every question as plain pages that a search engine (and a reader without JavaScript)
// can read: one page a topic under site/public/read/, an index of them, and a sitemap.
//
//   node site/scripts/build-pages.mjs
//
// The interactive site lives behind # addresses, which search engines do not follow. These
// pages hold the same questions as ordinary HTML and link into the interactive site.
// Set SITE_URL to the address the site is served from; it is only used in the sitemap.

import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import katex from "katex";

const SITE_URL = (process.env.SITE_URL ?? "https://brishabkc24.github.io/interview-commons/").replace(/\/?$/, "/");
const PER_PAGE = 100;
const here = dirname(fileURLToPath(import.meta.url));
const questions = resolve(here, "../../questions");
const pub = resolve(here, "../public");
const out = join(pub, "read");
const json = (file) => JSON.parse(readFileSync(file, "utf8").replace(/^\uFEFF/, ""));
const esc = (text) => String(text).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const catalog = json(join(questions, "catalog.json"));
rmSync(out, { recursive: true, force: true });

// A run of words: inline code, formulas (as MathML, which browsers draw themselves), line breaks.
const prose = (text) =>
  text
    .split(/(`[^`\n]+`)/)
    .map((piece, at) => {
      if (at % 2) return `<code>${esc(piece.slice(1, -1))}</code>`;
      return piece
        .replace(/\[\[fig[^\]]*\]\]/g, " (This question has a figure: open it on the practice site to see it.) ")
        .split("$")
        .map((part, place) => {
          if (place % 2 === 0) return esc(part).replace(/\n/g, "<br>");
          try {
            return katex.renderToString(part, { output: "mathml", throwOnError: true });
          } catch {
            return `<code>${esc(part)}</code>`;
          }
        })
        .join("");
    })
    .join("");

const table = (lines) => {
  const rows = lines.map((line) => line.trim().replace(/^\||\|$/g, "").split("|").map((cell) => cell.trim()));
  const ruled = rows.length > 1 && rows[1].every((cell) => /^:?-{2,}:?$/.test(cell));
  const row = (cells, tag) => `<tr>${cells.map((cell) => `<${tag}>${prose(cell)}</${tag}>`).join("")}</tr>`;
  return `<table>${ruled ? `<thead>${row(rows[0], "th")}</thead>` : ""}<tbody>${(ruled ? rows.slice(2) : rows).map((cells) => row(cells, "td")).join("")}</tbody></table>`;
};

// Words between code blocks: runs of lines that start with | become tables.
const words = (text) => {
  const html = [];
  let run = [];
  let isTable = false;
  const flush = () => {
    if (run.length) html.push(isTable ? table(run) : prose(run.join("\n").replace(/^\n+|\n+$/g, "")));
    run = [];
  };
  for (const line of text.split("\n")) {
    const row = /^\s*\|.*\|\s*$/.test(line);
    if (row !== isTable) flush();
    isTable = row;
    run.push(line);
  }
  flush();
  return html.join("");
};

const rich = (text) =>
  text
    .split(/```([a-z0-9+#-]*)\n([\s\S]*?)\n```/)
    .map((piece, at) => (at % 3 === 0 ? words(piece) : at % 3 === 2 ? `<pre><code>${esc(piece)}</code></pre>` : ""))
    .join("");

const LETTERS = "ABCDEF";
function answerOf(item) {
  switch (item.kind) {
    case "mcq":
      return `<strong>${LETTERS[item.answer]}.</strong> ${rich(item.options[item.answer])}`;
    case "multi":
      return item.answer.map((place) => `<strong>${LETTERS[place]}.</strong> ${rich(item.options[place])}`).join("; ");
    case "tf":
      return `<strong>${item.answer ? "True" : "False"}</strong>`;
    case "num":
      return `<strong>${item.answer}</strong> ${esc(item.unit ?? "")}`;
    case "order":
      return `<ol>${item.options.map((option) => `<li>${rich(option)}</li>`).join("")}</ol>`;
    default:
      return "";
  }
}
// The items of a put-in-order question are stored in the right order, so they are shown turned round.
const scrambled = (options) => [...options.slice(1), options[0]];

function block(item, number, practise) {
  const options =
    item.kind === "mcq" || item.kind === "multi"
      ? `<ol class="options" type="A">${item.options.map((option) => `<li>${rich(option)}</li>`).join("")}</ol>`
      : item.kind === "order"
        ? `<ul class="options">${scrambled(item.options).map((option) => `<li>${rich(option)}</li>`).join("")}</ul>`
        : "";
  const hint = { multi: "Choose all that apply.", tf: "True or false?", num: "Type the number.", order: "Put these in the right order." }[item.kind];
  const answer = item.kind === "qa" ? "" : `<p class="answer">Answer: ${answerOf(item)}</p>`;
  return `<article id="q${number}"><h2>${number}.</h2><div class="text">${rich(item.text)}</div>${hint ? `<p class="hint">${hint}</p>` : ""}${options}
<details><summary>${item.kind === "qa" ? "Show a model answer" : "Show the answer"}</summary>${answer}<div class="why">${rich(item.explanation)}</div></details>
<p class="try"><a href="${practise}">Try it on the practice site</a></p></article>`;
}

const STYLE = `body{margin:0;font:16px/1.6 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:#162033;background:#f6f9fc}
main,header,footer{max-width:46rem;margin:0 auto;padding:1rem}header a{font-weight:800;font-size:1.2rem;color:#2d5be3;text-decoration:none}
h1{font-size:1.8rem;line-height:1.15;margin:.5rem 0}article{margin:1rem 0;padding:1rem 1.25rem;border-radius:16px;background:#fff;box-shadow:0 1px 3px #1620331a}
article h2{float:left;margin:0 .5rem 0 0;font-size:1rem;color:#2d5be3}.text{font-weight:600}.options{margin:.5rem 0 0;padding-left:1.6rem}
details{margin-top:.75rem}summary{cursor:pointer;color:#2d5be3;font-weight:600}.answer{margin:.5rem 0 0}.why{margin-top:.25rem;color:#3b4a63}
.hint,.try,.crumbs,footer{font-size:.875rem;color:#5a6a85}.try{margin:.5rem 0 0}a{color:#2d5be3}
pre{overflow-x:auto;padding:.75rem 1rem;border-radius:10px;background:#162033;color:#eef2f8;font:500 .85rem/1.55 ui-monospace,Consolas,monospace}
code{font-family:ui-monospace,Consolas,monospace;font-size:.9em}table{border-collapse:collapse;margin:.5rem 0;font-size:.9rem}th,td{border:1px solid #c5cedd;padding:.25rem .6rem;text-align:left}
.cta{display:inline-block;margin:.5rem 0;padding:.6rem 1.1rem;border-radius:12px;background:#2d5be3;color:#fff;font-weight:700;text-decoration:none}
ul.topics{padding-left:1.2rem;columns:2}nav.pages a,nav.pages strong{margin-right:.6rem}
@media(prefers-color-scheme:dark){body{background:#0f1728;color:#e8edf6}article{background:#19233a}.why{color:#b9c4d8}th,td{border-color:#3a4763}}`;

const page = ({ title, description, root, body }) => `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)} · Interview Commons</title><meta name="description" content="${esc(description)}">
<link rel="icon" href="${root}favicon.svg" type="image/svg+xml"><style>${STYLE}</style></head>
<body><header><a href="${root}">Interview Commons</a></header><main>${body}</main>
<footer><p>Free and open source under the MIT licence. <a href="https://github.com/brishabkc24/interview-commons">Add questions or report a mistake on GitHub.</a></p></footer></body></html>
`;

const urls = [""];
const listing = [];
let pages = 0;
for (const subject of catalog.subjects) {
  const rows = [];
  for (const topic of subject.topics) {
    const dir = join(questions, "en", subject.slug, topic.slug);
    let names = [];
    try {
      names = readdirSync(dir).filter((name) => name.endsWith(".json")).sort();
    } catch {
      continue;
    }
    const items = names.flatMap((name) => json(join(dir, name)).map((item) => ({ ...item, file: name.slice(0, -5) })));
    if (!items.length) continue;
    const count = Math.ceil(items.length / PER_PAGE);
    const nameOf = (at) => `${topic.slug}${at ? `-${at + 1}` : ""}.html`;
    mkdirSync(join(out, subject.slug), { recursive: true });
    for (let at = 0; at < count; at++) {
      const slice = items.slice(at * PER_PAGE, (at + 1) * PER_PAGE);
      const cards = slice.every((item) => item.kind === "qa");
      const nav = count > 1 ? `<nav class="pages" aria-label="Pages">${Array.from({ length: count }, (_, n) => (n === at ? `<strong>${n + 1}</strong>` : `<a href="${nameOf(n)}">${n + 1}</a>`)).join("")}</nav>` : "";
      const practise = `../../#/${cards ? "cards" : "practice"}/${subject.slug}?topic=${topic.slug}`;
      const body = `<p class="crumbs"><a href="../index.html">All topics</a> › ${esc(subject.name)}</p>
<h1>${esc(topic.name)}: ${cards ? "interview questions and model answers" : "practice questions with answers"}</h1>
<p>${items.length} ${esc(subject.name)} question${items.length === 1 ? "" : "s"} on ${esc(topic.name)}, each with its answer and the working behind it.${count > 1 ? ` Page ${at + 1} of ${count}.` : ""}</p>
<a class="cta" href="${practise}">Practise ${esc(topic.name)} interactively</a>${nav}
${slice.map((item, n) => block(item, at * PER_PAGE + n + 1, `../../#/q/${subject.slug}/${topic.slug}/${item.file}/${item.id}`)).join("\n")}
${nav}`;
      writeFileSync(
        join(out, subject.slug, nameOf(at)),
        page({ title: `${topic.name} questions and answers (${subject.name})${at ? `, page ${at + 1}` : ""}`, description: `${items.length} free ${topic.name} practice questions for ${subject.name} interviews and tests, with answers and explanations.`, root: "../../", body }),
      );
      urls.push(`read/${subject.slug}/${nameOf(at)}`);
      pages++;
    }
    rows.push(`<li><a href="${subject.slug}/${topic.slug}.html">${esc(topic.name)}</a> (${items.length})</li>`);
  }
  if (rows.length) listing.push(`<h2>${esc(subject.name)}</h2><ul class="topics">${rows.join("")}</ul>`);
}
mkdirSync(out, { recursive: true });
writeFileSync(
  join(out, "index.html"),
  page({
    title: "All topics",
    description: "Every topic in Interview Commons: free practice questions for tech interviews and aptitude tests, with answers and explanations.",
    root: "../",
    body: `<h1>All topics</h1><p>Every question in the bank as a plain page, with its answer and working.</p><a class="cta" href="../">Open the practice site</a>${listing.join("")}`.replace(/<article/g, "<section"),
  }),
);
urls.push("read/index.html");
writeFileSync(join(pub, "sitemap.xml"), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((url) => `  <url><loc>${SITE_URL}${url}</loc></url>`).join("\n")}\n</urlset>\n`);
writeFileSync(join(pub, "robots.txt"), `User-agent: *\nAllow: /\nSitemap: ${SITE_URL}sitemap.xml\n`);
console.log(`pages: ${pages} topic page(s), sitemap of ${urls.length} address(es)`);
