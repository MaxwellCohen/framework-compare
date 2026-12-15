# Register card: Framework Compare (serious comparison)

Based on `tone-forge/registers/serious-comparison.md`.

## Purpose

- **Readers:** (1) an engineer choosing a meta-framework for a site where first paint matters; (2) a framework maintainer checking how their framework was labeled and scored, ready to file a correction; (3) a coding agent reading the markdown twins and JSON.
- **What they do next:** shortlist frameworks, open the vendor docs a cell links, reproduce a test or measurement, or open an issue against a label.
- **Thesis:** the site reports what each framework's own docs say it provides for each speed feature, scores that with fixed published rules, and shows separately what the Books ports measured. The rules pick the ranking; the prose does not.
- **Stance:** neutral and checkable. A maintainer of any listed framework should read their page and find nothing they could call unfair, only things they could check.

## Voice rules

1. **Every claim is checkable.** A sentence about a framework points to its docs (the cell's link), a feature test, a measurement, or a code example on the page. Anything else is cut or labeled as the site's judgment ("We count this as Manual because...").
2. **One term per thing.** Labels are exactly `1st-party`, `Experimental`, `Third-party`, `Skill`, `Manual`. Use "speed features", "first-paint levers", "agentic and SEO features", "Books ports", "FCP" consistently. Never alternate synonyms ("perf features", "capabilities").
3. **Symmetric frames.** Describe every framework with the same sentence frame. If one framework "has no built-in X", every framework without X gets that same phrasing; no "unfortunately lacks", "still doesn't", "only".
4. **Numbers carry conditions.** FCP values say mobile Lighthouse, the throttling, where it ran and the date or run. Scores say out of what. Counts match the generated data (27 frameworks, 15 speed + 8 agentic/SEO features at the time of writing; check `src/data/generated` before writing any count).
5. **Limits next to the claim.** Caveats (docs are not measurements; a Books port is one app; FCP is one metric) appear beside the number they qualify, once, plainly.
6. **No hype, no dunking, no hedging.** No "blazing", "powerful", "best-in-class", "sadly", "unfortunately", "simply", "just", "clearly". Ranking adjectives need data.
7. **Plain.** `writeup` rules apply: active voice, present tense, sentences under 25 words, sentence-case headings, straight quotes.
8. **Lastro is a parody.** It appears in the data and is scored by the same rules. Say once, plainly, that it is a parody built to finish last; never joke about it on this site.

## Gold lines

- "A label describes the framework. If the framework ships the feature, the cell is 1st-party even where our Books port wired it by hand."
- "A feature you opt into scores the same as one that is on by default."
- "Manual means nothing covers the feature, so the app wires it by hand or goes without."
- "Every cell links the vendor docs behind its label."
- "Links do not preload until you set `defaultPreload`."
- "The framework has nothing built in, but its team publishes an agent skill that writes the code."

## Lead lines (what to fix)

- "A static reference site comparing web meta-frameworks on 12 performance features" (README): the count is stale; the site has 15 speed + 8 agentic and SEO features.
- Any sentence that could appear unchanged on another comparison site.
- "X offers a robust caching story." : AI vocabulary, not checkable.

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

1. **Checkable:** could a reader verify each claim from the page or a linked source?
2. **Fair:** would a maintainer of every framework named accept it as accurate?
3. **Clear:** can the reader act on it after one read?
4. **Economy:** is any word doing no work?
5. **Fit:** sounds like the gold lines, not the lead lines?

Checkable or Fair below 3 loses.
