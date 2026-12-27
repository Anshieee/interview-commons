# Interview Commons

[![Checks](https://github.com/brishabkc24/interview-commons/actions/workflows/checks.yml/badge.svg)](https://github.com/brishabkc24/interview-commons/actions/workflows/checks.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue)](LICENSE)
[![Good first issues](https://img.shields.io/github/issues/brishabkc24/interview-commons/good%20first%20issue?label=good%20first%20issues&color=7057ff)](https://github.com/brishabkc24/interview-commons/labels/good%20first%20issue)

Free, open-source practice for tech interviews and aptitude tests.

No ads, no account and no paywall. Every question comes with its answer and
the working behind it, and every question is a few lines in a small file that
anyone can read, fix or translate.

**Practise:** https://brishabkc24.github.io/interview-commons/

[![The home page of Interview Commons](docs/screenshots/home.webp)](https://brishabkc24.github.io/interview-commons/)

## What is in it

| Subject | Topics | Questions | Interview cards |
| --- | --- | --- | --- |
| Aptitude | 86 | 9,563 | |
| Programming | 11 | 1,778 | 281 |
| Data Structures and Algorithms | 16 | 1,309 | 371 |
| SQL and Databases | 7 | 933 | 292 |
| Operating Systems | 12 | 825 | 253 |
| Networking | 9 | 957 | 177 |
| System Design | 5 | 540 | 205 |
| Security | 4 | 450 | 155 |
| Web Development | 5 | 360 | 84 |
| Software Engineering | 7 | 720 | 330 |
| HR and Behavioural | 5 | | 779 |
| **Total** | **167** | **17,435** | **2,927** |

- **Practice sets** of ten questions by topic and difficulty. New questions
  come first, then the ones you got wrong.
- **Six kinds of question**: multiple choice, choose all that apply, true or
  false, type the number, put in order, and interview cards with a model
  answer. Questions can show code, tables, formulas and line drawings.
- **Timed tests**: a quick test for each subject, a full mock round, or a
  paper you build yourself. Each is drawn afresh from the bank, with a
  breakdown by section and the topics to work on next.
- **A daily challenge**, the same ten questions for everyone that day.
- **Interview cards on a review schedule**: a card you knew comes back after a
  longer gap each time.
- **Search** across the whole bank, and a page for every question that can be
  shared.
- **Progress, saved questions and mistakes**, kept in your browser only, with
  a backup file to move them to another device.
- **Light and dark themes**, and it installs as an app and works offline for
  what you have already opened.

<p align="center">
  <img src="docs/screenshots/question.webp" width="32%" alt="A Python question answered, with its explanation, in the dark theme">
  <img src="docs/screenshots/result.webp" width="32%" alt="The result of a full mock round: 28 right out of 35">
  <img src="docs/screenshots/write.webp" width="32%" alt="The Write questions form">
</p>

## Contribute

One small file is a complete contribution:

- **Add ten questions** on a topic you know.
- **Translate** one file of ten questions into your language.
- **Report** a wrong answer from the link under any question.

No setup is needed: the site's
[Write questions](https://brishabkc24.github.io/interview-commons/#/write)
page builds the file for you and opens GitHub with it filled in. Start with
[CONTRIBUTING.md](CONTRIBUTING.md), or pick a
[good first issue](https://github.com/brishabkc24/interview-commons/labels/good%20first%20issue).

## How answers are checked

Checks run on every pull request:

- every question against the format and the writing rules;
- repeats across the whole bank;
- every formula, to be sure it can be drawn;
- every counting figure, recounted by program;
- every translation against the English file it translates.

Each batch of questions is then answered a second time without
sight of the marked answers, and every difference is settled before the batch
is merged. Mistakes still get through; when you find one, please
[report it](https://github.com/brishabkc24/interview-commons/issues/new?template=wrong-question.yml).

## How it is put together

```
questions/      the question bank: catalog.json, FORMAT.md, and
                <language>/<subject>/<topic>/<name>.json
tools/          the checks (Python, no packages needed)
site/           the website (React and Vite); plain files once built
.github/        issue forms and the checks that run on pull requests
```

The website has no server and no database. `site/scripts/build-bank.mjs` turns
the question files into the bundles the pages load, `build-pages.mjs` writes
every question as a plain page that search engines can read, and the result is
hosted on GitHub Pages.

## Run it on your computer

```
cd site
npm install
npm run dev
```

Then open http://127.0.0.1:5193. To run the checks:

```
python tools/check_bank.py
python tools/check_figures.py
node site/scripts/check-formulas.mjs
```

## Licence

[MIT](LICENSE), for the code and the questions alike.
