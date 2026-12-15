# Adding a framework

Use this checklist to add a framework to the site, or to add a Books port for a
framework that's already scored. A Books port is the Books demo app, rebuilt in
that framework, so the site can measure it. Do the steps in order, because later
steps read what earlier ones wrote.

There are two cases:

- **A. New framework, scored from docs.** Do part 1, then the build checks at the end of part 4.
- **B. New Books port.** If the framework isn't scored yet, do part 1 first. Then do parts 2, 3 and 4.

## Before you start

You need:

- Node 22.18 or later, with `npm install` run in this repo.
- A checkout of the [books-demo](https://github.com/MaxwellCohen/books-demo) repo,
  with this repo cloned inside it. In this guide, books-demo is `../`.
- For a port: accounts on Vercel, Netlify and Cloudflare, a Postgres database,
  and a PageSpeed Insights API key.

The steps use these placeholders:

| Placeholder | Meaning                                           | Example     |
| ----------- | ------------------------------------------------- | ----------- |
| `<Name>`    | The framework's column name in the comparison doc | `Qwik City` |
| `<id>`      | The framework's id on this site                   | `qwik-city` |
| `<x>`       | The short name in the port's repo name            | `qwik`      |

The **comparison doc** is `framework-feature-comparison.md` in books-demo. The
**data script** turns it into the site's data. Run it with:

```bash
npm run data:reviewed
```

It reads books-demo's markdown files from the branch
`docs/comparison-doc-revisions`. Commit your books-demo edits on that branch
before you run it, or the script won't see them.

## 1. Score it (books-demo `framework-feature-comparison.md`)

Every label, score and how-to on the site comes from the comparison doc. The data
script writes nothing if it finds a gap.

Write each label in the doc like this:

| In the doc        | Points |
| ----------------- | ------ |
| `✅ 1st-party`    | 2      |
| `🧪 Experimental` | 1      |
| `🧪 Third-party`  | 1      |
| `🧪 Skill`        | 1      |
| `🔧 Manual`       | 0      |

A new framework goes in the **Additional frameworks** part of the doc:

- [ ] Add a column to these three tables, with a label in every row and the score
      row filled in:
  - "Critical-path levers (additional frameworks)", which the site calls first-paint levers;
  - "Other performance features (additional frameworks)", which the site calls other features;
  - "Agentic and SEO features (additional frameworks)".
- [ ] Add a `## <Name>` section after the last framework, before "Completeness
      score and ranking". Copy the shape of the `## Analog` section:
  - a `**Version:**` line;
  - one bullet per table row, in the form
    `- **<Row name>** — <emoji> <Label>: <what the docs say, with a link>`;
  - an "Unscored extras:" list, for related features that don't count toward a score.
- [ ] Add a row to the ranking table under "Completeness score and ranking".
      Tied totals share a rank, and the next rank is skipped (1, 1, 3). The
      site re-ranks them without the gap (1, 1, 2).
- [ ] Update the framework counts and lists in the "Additional frameworks" intro
      and in the doc's opening sections.

Leave the "Versions checked" table alone. It lists the main-table frameworks, and
the data script treats every row in it as one.

The doc's totals include the `<picture>` row. The site shows that row under image
pipeline and leaves it out of scores, so the site's totals can be lower.

Then register the framework in this repo:

- [ ] `scripts/build-data.mjs`: add an entry to `FRAMEWORKS`. The key is the
      column name. Keep `port: false` until part 3, or use `port: "unsupported"`
      if the framework can't run the Books app.

  ```js
  Analog: { id: "analog", shortName: "Analog", port: false },
  ```

- [ ] `src/data/types.ts`: add the id to `FrameworkId`. The order must match the
      doc's columns, so if your column is last, add the id last.
- [ ] `content/framework-links.json`: add the homepage, main package, performance
      guide and issue tracker. The data script fails without them.

  ```json
  "analog": {
    "homepage": "https://analogjs.org",
    "package": { "name": "@analogjs/platform" },
    "performanceGuide": {
      "url": "https://analogjs.org/docs/features/server/static-site-generation",
      "title": "Static Site Generation | Analog"
    },
    "issues": "https://github.com/analogjs/analog/issues"
  }
  ```

  The site links the package on npmx.dev. If the package isn't on npm, also set
  `package.url` and `package.note`.

- [ ] `content/manual-examples/<id>.md`: add a code sample for each speed feature
      whose bullet in the doc has no code. Put each under a `## <featureId>`
      heading. The data script warns about each one that's missing.
- [ ] Optional: in `content/framework-gotchas.md`, add bullets under
      `## <featureId>`, then `### <id>`, where the framework behaves differently
      from its docs. A new `## <featureId>` section replaces the doc's gotchas for
      that feature, so copy the general ones under `### general`.
- [ ] Run `npm run data:reviewed`, then `npm run typecheck`. Fix every problem
      the data script prints, and read every warning.

## 2. Build the port

The port has a book list at `/` and a book page at `/<book id>`. It reads from
Postgres through `POSTGRES_URL`. Without that variable, it shows the preview
catalog, which is built-in sample data. Copy the closest existing port so markup
and styles match.

- [ ] Create a public repo `MaxwellCohen/<x>-books` and clone it to
      `books-demo/<x>-books`.
- [ ] On branch `main`, build the baseline: framework defaults, no tuning.
- [ ] On branch `optimized`, build the optimized version. Use the framework's own
      speed features (image, font, CSS inlining, caching, prerender, streaming,
      prefetch) before hand-written code. The goal is to show what each framework
      provides.
- [ ] List each change in `OPTIMIZATIONS.md` on `optimized`, and mark it
      "framework feature" or "hand-written".
- [ ] Add hosting config, adapted from `marko-books`: `vercel.json`,
      `netlify.toml`, `wrangler.jsonc` and a `deploy:cloudflare` script.
- [ ] Deploy both branches on all three hosts, with `POSTGRES_URL` set on each:

      | Build     | Vercel                         | Netlify                                | Cloudflare Workers                                   |
      | --------- | ------------------------------ | -------------------------------------- | ---------------------------------------------------- |
      | main      | `<x>-books.vercel.app`         | `<x>-books.netlify.app`                | `<x>-books.to-email-max.workers.dev`                 |
      | optimized | `<x>-books-optimized.vercel.app` | `<x>-books-max-optimized.netlify.app` | `<x>-books-optimized.to-email-max.workers.dev`       |

      Vercel and Netlify build from git. For Cloudflare, check out the branch and
      run `pnpm deploy:cloudflare`.
- [ ] Open all six URLs. Each must show real books (not the preview catalog)
      and a working detail page, such as `/10145787`.
- [ ] Optional: add a `feature-tests` branch that tests the labels against the
      port. It needs `feature-tests/results.json` and a Playwright spec for each
      feature listed in `FEATURES` in `scripts/import-feature-tests.mjs`. Copy
      the layout from an existing port's `feature-tests` branch.

## 3. Register the port here

- [ ] In books-demo's `README.md` deployments table, add one row per branch. The
      columns are App, Framework, Source, Branch, Vercel, Netlify, Cloudflare and
      Notes. Put the repo link in the first row's Source cell, and `same` in the
      next. The site and the benchmark get deploy URLs from this table.
- [ ] If the comparison doc says the framework has no Books port, remove that
      wording.
- [ ] Commit both books-demo edits on `docs/comparison-doc-revisions`.
- [ ] `scripts/build-data.mjs`: add `"<x>-books": "<id>"` to `APPS`, and
      remove `port: false` from the framework's `FRAMEWORKS` entry.
- [ ] `scripts/import-feature-tests.mjs`: add the same line to its `APPS`.
- [ ] If the port uses branch names other than `main` and `optimized`, add them
      to `BRANCH_ORDER` and `BRANCH_NAME` in `src/data/index.ts`. Otherwise the
      site shows the raw branch name as the build name.
- [ ] `content/optimizations.json`: under the framework's id, add one entry per
      change in `OPTIMIZATIONS.md`. The Benchmark page shows these as tags under
      its first chart. Here `label` is your short description of the change. It
      is not a label such as `1st-party`. Set `framework: true` if the change uses
      an API, config option or official package the framework ships.

  ```json
  { "label": "Router preloading", "feature": "route-prefetching", "framework": true }
  ```

- [ ] Optional: to benchmark a deployment that isn't in the README table, add it
      to `bench/extra-sites.json`.
- [ ] Run `npm run data:reviewed`. It fails if a framework without `port: false`
      has no README rows, or if one with `port: false` has them.
- [ ] Dependency tracker: add `"<x>-books": "<id>"` to `APPS` in
      `scripts/build-deps-data.mjs`, and a `frameworks.<id>` entry (`core`
      package, `firstParty` patterns, `compiledDir` if the core package
      vendors other packages in one folder) to `content/framework-packages.json`.
      Then run `npm run data:deps`; it fails on a framework with no `core`.

## 4. Measure it and check the site

- [ ] If you haven't set up the API key, run `cp bench/.env.example bench/.env`
      and set `PSI_API_KEY` in that file.
- [ ] List the targets without measuring them:
      `npm run bench -- --framework <id> --dry-run`.
- [ ] Benchmark the new port: `npm run bench -- --framework <id>`. A port with two
      builds takes about 4 minutes. The command imports the results and keeps
      every other framework's results. Later full runs, including the Monday run in
      `.github/workflows/benchmark.yml`, include the port automatically.
- [ ] If the port has a `feature-tests` branch, run
      `node scripts/import-feature-tests.mjs`, then `npm run data:reviewed`. The
      import reads port checkouts from `../_ft/<app>`, or from `FEATURE_TESTS_DIR`.
      It exits with an error that lists every port it can't read, after writing
      the files for the ports it can.
- [ ] Run `npm run typecheck`, `npm run build` and `npx pracht verify`.
- [ ] Run `npm run preview` and check these. In case A, check the first and last.
  - The home matrix and ranking include the framework.
  - `/frameworks/<id>` lists the repo and the six deploys.
  - `/benchmark` has a row for it in the first chart, with its tags, and its
    builds appear in the tables.
  - `/measured` shows its baseline and optimized FCP.
  - `/frameworks/<id>.md` and `/api/frameworks.json` include it.
- [ ] Commit your changes in this repo. books-demo is a separate repo, so its
      commits don't include them.

If you import a benchmark run by hand, pass `--merge`:
`node scripts/import-bench.mjs --merge <results dir>`. Without it, the site shows
only the targets in that run. The import fails if a result names a framework that
isn't in `src/data/generated/capability.json`, so finish part 3 first.
