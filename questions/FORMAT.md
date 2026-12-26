# Question format

Every question lives in a small JSON file:

```
questions/<language>/<subject>/<topic>/<name>.json
```

for example `questions/en/aptitude/percentages/03.json`. The subject and the
topic come from the folders, so a question does not repeat them. The subjects
and topics that exist are listed in [`catalog.json`](catalog.json).

A file is one JSON array of about ten questions (25 at most), saved as UTF-8
without a BOM. A file holds one kind of question only. A file name uses small
letters, digits and hyphens only.

There are six kinds of question:

| `kind` | What it is | `options` | `answer` |
| --- | --- | --- | --- |
| `mcq` | multiple choice, one right option | exactly 4 | position of the right one, from 0 |
| `multi` | choose all that apply | 4 to 6 | list of the right positions, such as `[0, 2]` |
| `tf` | true or false | none | `true` or `false` |
| `num` | type the number | none | a number |
| `order` | put the items in order | 3 to 6, written in the right order | none |
| `qa` | a card: a question and a model answer | none | none |

## A multiple-choice question

```json
{
  "id": 1,
  "kind": "mcq",
  "difficulty": 2,
  "text": "If $f(x) = x^3 - 3x$, then $f'(2)$ equals",
  "options": ["3", "6", "9", "12"],
  "answer": 2,
  "explanation": "$f'(x) = 3x^2 - 3$, so $f'(2) = 12 - 3 = 9$."
}
```

- `id`: a whole number, different for every question in the file. Number them
  1, 2, 3 and so on. Once a file is merged an id never changes, because
  translations and saved progress point at it.
- `kind`: `"mcq"`.
- `difficulty`: 1 (recall), 2 (standard), 3 (hard or multi-step).
- `options`: exactly four strings, all different, without "A)" style prefixes.
  No "All of the above", "None of the above" or "Both A and B".
- `answer`: the position of the one correct option, counting from zero, so `2`
  means the third option.
- `explanation`: one to three sentences saying why that option is right. Show
  the working for anything calculated.

## Choose all that apply

```json
{
  "id": 1,
  "kind": "multi",
  "difficulty": 2,
  "text": "Which of these sorting algorithms are stable?",
  "options": ["Merge sort", "Quicksort", "Insertion sort", "Heapsort"],
  "answer": [0, 2],
  "explanation": "Merge sort and insertion sort keep equal keys in their first order; quicksort and heapsort do not."
}
```

Four to six options, at least two right and at least one wrong. `answer` lists
the right positions in rising order. Every option must be clearly right or
clearly wrong.

## True or false

```json
{
  "id": 1,
  "kind": "tf",
  "difficulty": 1,
  "text": "A primary key column may hold NULL.",
  "answer": false,
  "explanation": "A primary key is unique and NOT NULL by definition."
}
```

`text` is one statement. The explanation says what is true.

## Type the number

```json
{
  "id": 1,
  "kind": "num",
  "difficulty": 2,
  "text": "How many usable host addresses does a /26 IPv4 network have?",
  "answer": 62,
  "unit": "hosts",
  "explanation": "$2^6 - 2 = 62$: six host bits, less the network and broadcast addresses."
}
```

`answer` is a number, written without quotes. `unit` is optional (20 characters
at most) and is shown beside the box. The typed number must equal the answer,
so the question says what form it takes ("to two decimal places", "in percent")
and has exactly one right number.

## Put in order

```json
{
  "id": 1,
  "kind": "order",
  "difficulty": 1,
  "text": "Put the segments of a TCP three-way handshake in order, first to last.",
  "options": ["SYN", "SYN-ACK", "ACK"],
  "explanation": "The client opens with SYN, the server answers SYN-ACK, and the client confirms with ACK."
}
```

`options` holds three to six items **written in the right order**; the website
shuffles them. There is no `answer`. The question says what the order is by, and
only one order is right.

## A card

A card is an interview question with a model answer, for questions that have
no single right answer.

```json
{
  "id": 1,
  "kind": "qa",
  "difficulty": 1,
  "text": "What is a deadlock, and how would you prevent one?",
  "explanation": "A model answer of three to six sentences."
}
```

A card has no `options` and no `answer`.

## How a question is named

A question is known by its place and its id: `aptitude/percentages/03#7` is
question 7 of `questions/en/aptitude/percentages/03.json`. The website shows
this under every answered question, and the "Wrong question" form asks for it.

## Translations

A translation of `questions/en/aptitude/percentages/03.json` into Spanish is
the file `questions/es/aptitude/percentages/03.json`: the same path and name
under the other language's folder. It holds the same ids as the English file.
Translate `text`, `options`, `unit` and `explanation`; leave `id`, `kind`,
`difficulty` and `answer` exactly as they are, and keep the options in the same
order. Formulas, code and drawings are not translated.

The first file in a new language also adds that language to the `languages`
list in `catalog.json`, with its
[two-letter code](https://en.wikipedia.org/wiki/List_of_ISO_639_language_codes):

```json
{ "code": "es", "name": "Español" }
```

## Maths and formulas

Inline LaTeX goes between single dollar signs and is drawn by KaTeX:
`"$\\frac{1}{2}mv^2$"`. In JSON every backslash is doubled. Use LaTeX only
where it is needed (fractions, roots, powers, subscripts, Greek letters). Do
not use display maths (`$$`) or environments. Never use a dollar sign for
money: write the currency as a word or a code, such as "USD 40" or "40 euros".

## Code

A question about code shows it in a block. The block starts with three
backticks and the language on a line of its own, and ends with three backticks
on a line of its own. In JSON a line break is written `\n`:

```json
"text": "What does this print?\n```python\nxs = [1, 2, 3]\nprint(xs[-1])\n```"
```

A few words of code inside a sentence go between single backticks:
`` "Which call gives the length of `xs`?" ``. An option may use inline code but
not a block. Inside code a dollar sign is just a dollar sign.

Say which language a block is in (`python`, `java`, `js`, `c`, `cpp`, `sql`,
`bash`). Do not ask about behaviour a language leaves undefined, or that
differs between compilers or machines.

## Tables

Data may be given as a table, written on lines of its own inside `text` or
`explanation`: a header row, a row of dashes, then the rows.

```json
"text": "The table shows units sold.\n| Shop | Mon | Tue |\n| --- | --- | --- |\n| North | 40 | 55 |\n| South | 30 | 45 |\nWhich shop sold more in all?"
```

## Drawings

A question may carry a line drawing, written inside its `text` (never in an
option). The website draws it under the wording:

```
"text": "How many triangles are there in the figure? [[fig 200 160: P 100 20 20 140 180 140; L 100 20 100 140]]"
```

`[[fig W H: ...]]` gives the board's width and height, then the strokes, parted
by semicolons. x runs right and y runs down. Use whole numbers.

| Stroke | Meaning |
| --- | --- |
| `L x1 y1 x2 y2` | a straight line |
| `P x1 y1 x2 y2 x3 y3 ...` | a closed shape through its corners |
| `R x y w h` | a rectangle from its top-left corner |
| `C cx cy r` | a circle |
| `D x y` | a dot |
| `T x y label` | a short label: letters, digits, spaces, `+ - '` only |

A board of about 200 by 200 with at most 80 strokes reads well on a phone. Keep
lines at least 12 units apart so they can be told apart, and keep labels clear
of the lines.

Counting questions ("How many triangles / squares / rectangles / straight lines
are there in the figure?") are recounted by `tools/check_figures.py`. It counts
every shape whose sides lie along drawn lines, large and small, and
"rectangles" include squares, as on a real paper. Take the right option from
that count: never count by eye.

## Rules for writing questions

1. Write original questions. Do not copy wording from past papers, books, apps
   or sites.
2. Write for readers anywhere in the world. No local currency, place names,
   holidays or units that a reader in another country would have to look up.
3. Use only facts that are certain and do not change. No current affairs, no
   office holders, no version numbers that will be out of date next year.
4. Exactly one answer is correct, and wrong options are believable.
5. Spread the correct option over the positions.
6. Solve every calculated question in full, then confirm it a second way
   (another method, or a short program) before writing the answer.
7. Each question stands alone: no reference to another question, and no
   picture other than a drawing written into the text.

## Checking a file

```
python tools/check_bank.py questions/en/<subject>/<topic>/<file>.json
node site/scripts/check-formulas.mjs questions/en/<subject>/<topic>/<file>.json
python tools/check_figures.py questions/en/<subject>/<topic>/<file>.json
```

The first checks the file's place and every question against the rules above,
shows where the right answers sit, checks a translation against its English
file, and looks for repeats across the whole bank. The second makes sure every
formula can be drawn. The third recounts every counting question that has a
drawing. Run any of them without a file name to check the whole bank. The same
checks run by themselves on every pull request.

A batch of questions (every kind but cards) is then answered a second time without
sight of the marked answers: `python tools/double_check.py blind <file>` prints
the questions without them, and `double_check.py compare <file> <answers>`
lists where the second answer differs from the marked one. Every difference is
read and settled before the file is merged.
