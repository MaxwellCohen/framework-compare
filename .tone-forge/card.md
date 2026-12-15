# Register card: Framework Compare (serious comparison, human voice)

Based on `tone-forge/registers/serious-comparison.md`.

## Purpose

- **Readers:** (1) an engineer choosing a meta-framework for a site where first paint matters; (2) a framework maintainer checking how their framework was labeled and scored, ready to file a correction; (3) a coding agent reading the markdown twins and JSON.
- **What they do next:** shortlist frameworks, open the vendor docs a cell links, reproduce a test or measurement, or open an issue against a label.
- **Thesis:** the site reports what each framework's own docs say it provides for each speed feature, scores that with fixed published rules, and shows separately what the Books ports measured. The rules pick the ranking; the prose does not.
- **Stance:** fair and checkable, written by a person. A maintainer of any listed framework should find nothing they could call unfair. An engineer should feel they are reading notes from someone who built the same app in every framework they could and measured each one, not a spec sheet.

## Voice

Write like a senior engineer explaining their own project to a peer over coffee: direct, specific, a little dry, never selling. The site has an author. That author ported Books to each framework, ran the benchmarks, read the docs, and has opinions about what matters, kept separate from the scores.

### Do

1. **Talk to the reader.** Use "we" for the site and "you" for the reader. Contractions are normal ("doesn't", "you'll", "we've").
2. **Say why before what.** Open a section with what the reader gets out of it or the question it answers, then the mechanics. "A label tells you what the docs promise, not how fast the page is. For speed, we measured." beats "A label is not a speed measurement."
3. **Vary the rhythm.** Mix a short sentence with a longer one that carries a whole thought. Sentences can run past 25 words when they read cleanly aloud. Three short declaratives in a row is a smell.
4. **Connect ideas.** Use the words people use to reason: "so", "but", "that's why", "in practice", "the catch is". A paragraph is an argument, not a list of facts with periods between them.
5. **Be concrete.** Name the framework, the file, the request, the number. An example beats a definition.
6. **Own judgment as judgment.** Opinions are allowed when labeled and kept out of the scores: "We think this matters more than it looks", "In our ports this was the easiest win". The rules pick the ranking; the prose can still explain what we learned.
7. **Plain words.** "Uses" not "utilizes", "shows" not "surfaces", "fast" with a number next to it.

### Keep (unchanged from the checkable register)

1. **Every factual claim is checkable** from the page, a linked doc, a test, a measurement or the code. Judgment is labeled as ours.
2. **One term per thing.** Labels are exactly `1st-party`, `Experimental`, `Third-party`, `Skill`, `Manual`. Keep "speed features", "first-paint levers", "agentic and SEO features", "Books ports", "FCP". Variety comes from sentence shape, not synonyms for defined terms.
3. **Fair to every framework.** Label descriptions use the same frame across frameworks. No "unfortunately lacks", "still doesn't". No winners the data doesn't pick.
4. **Numbers carry conditions** (mobile Lighthouse, throttling, hosts, date; scores out of what). Counts come from `src/data/generated`.
5. **Limits next to the claim**, said once, in plain words.
6. **No hype.** No "blazing", "powerful", "best-in-class", "game-changing".
7. **Lastro is a parody** built to finish last. Say so once, plainly. No jokes about it.

### Don't (machine tells to remove)

- Stacked definitions: "X is Y. Z is W. Q is R." Fold them into one sentence that says why the reader cares, or into the table header where they belong.
- Every sentence starting with "Each", "The", "We" or the same noun. Read the paragraph's first words down the left edge.
- Noun piles: "Books port benchmark results dataset". Use a verb.
- Repeating a full noun phrase where "it" or "they" is clear.
- Reflexive caveats on every line. One caveat, next to the number it limits.
- "X, not Y" reveals, "no X, no Y, no Z" lists, triads for rhythm, sentences that end in a tacked-on participle ("..., making it ideal for").
- Throat-clearing openers: "This section explains", "Below you'll find", "It's worth noting".

## Gold lines

Factual and fair, and a person wrote them:

- "A label describes the framework. If the framework ships the feature, the cell is 1st-party even where our Books port wired it by hand."
- "A feature you opt into scores the same as one that is on by default."
- "Manual means nothing covers the feature, so the app wires it by hand or goes without."
- "Links do not preload until you set `defaultPreload`."
- "The framework has nothing built in, but its team publishes an agent skill that writes the code."
- "Docs tell you what a framework promises. They don't tell you how fast your page is, so we built the same app in each framework we could and measured it." (target voice)
- "Most of the gap between Middle and Fast is one stylesheet. Inline it and the browser can paint from the HTML alone." (target voice: concrete, causal, short then long)

## Lead lines (what to fix)

- "Each row compares a Books port's default and optimized builds on the book list page. We include only frameworks with results for both builds. First Contentful Paint (FCP) measures when the first text or image appears. Largest Contentful Paint (LCP) measures when the largest image, text block, or video in the viewport appears." : stacked definitions, every sentence the same shape, nothing says why the reader should look.
- "Labels run from 1st-party (2 points) to Manual (0). The total is out of 46. Agentic and SEO features have a separate score." : a spec sheet read aloud.
- "A static reference site comparing web meta-frameworks on 12 performance features" (README): stale count.
- "X offers a robust caching story." : AI vocabulary, not checkable.
- Any sentence that could appear unchanged on another comparison site.

## Bans

lint-ban: unfortunately, sadly, blazing, best-in-class, powerful, simply, clearly, only just, game-changing
lint-on: x-not-y

## Protected

- Titles: page titles (`<title>`, `og:title`), h1s, section headings and the twin headings that mirror them. Never change one without the user's approval; propose alternatives instead. A reviewer's request to change a title is a proposal for the user, not a blocking item.
- Label names, framework names and ids, feature names and ids, scores, ranks, counts and every number that comes from `src/data/generated/*.json` or `content/benchmarks`.
- `src/data/generated/*.json` is generated from the books-demo repo: never edit it by hand. Its prose is out of scope; report problems found there as follow-ups.
- `content/framework-gotchas.md`: headings and bullet counts (the data script parses them); bullets repeated across frameworks stay word-for-word identical.
- `content/manual-examples/*.md`: headings and code blocks.
- In `.tsx`/`.ts`: only string literals and JSX text may change. Component props, ids, classes, routes and the code around them stay byte-identical.
- JSON field names and schema text agents rely on (`scripts/build-agent-files.mjs`, `/api/index.json` descriptions): reword descriptions only if they stay accurate to the field.

## Rubric for judges (1 to 5 each, sum)

1. **Human:** read it aloud. Would a reader believe one engineer wrote it for another? Varied rhythm, reasons given, no machine tells from the Don't list.
2. **Checkable:** could a reader verify each factual claim from the page or a linked source? Is judgment labeled as ours?
3. **Fair:** would a maintainer of every framework named accept it as accurate?
4. **Clear:** can the reader act on it after one read?
5. **Fit:** sounds like the gold lines, not the lead lines?

Checkable or Fair below 3 loses. Human below 4 loses.
