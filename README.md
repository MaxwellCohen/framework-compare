# Framework Compare

A static reference site comparing 27 web meta-frameworks on 15 speed features,
with 8 agentic and SEO features scored separately. It's for engineers choosing a
framework and for maintainers checking how theirs is labeled.

For each feature, the site reports what the framework's documentation says it
provides: 1st-party, Experimental, Third-party, Skill or Manual. Fixed rules turn
those labels into scores and a ranking. The site separately shows Lighthouse FCP
(First Contentful Paint) measurements of the Books ports, which are versions of
one app from the [books-demo](https://github.com/MaxwellCohen/books-demo) repo.

Built with [Pracht](https://pracht.resynapse.dev/) (Preact + Vite) as a fully
prerendered static export.

## Data

The site's content comes from three markdown files in the books-demo repo:

- `framework-feature-comparison.md` (the comparison doc) holds every label and score.
- `fcp-groupings.md` holds the FCP write-up.
- `README.md` has the deployments table, which supplies the deploy URLs.

`scripts/build-data.mjs` (the data script) parses them, plus the files in
`content/`, into `src/data/generated/*.json`. That output is committed, so
`npm run build` needs nothing outside this repo.

To regenerate the committed data, run `npm run data:reviewed`. It reads the three
files from the books-demo branch `docs/comparison-doc-revisions`.

By default, the data script expects this repo to sit inside a books-demo checkout.
If yours is elsewhere, set `BENCH_SOURCE_DIR`. `BENCH_SOURCE_REF` reads the files
from a git ref without checking it out. Without it, the script reads the files on
disk.

```bash
npm run data                                   # sources from ../
BENCH_SOURCE_DIR=/path/to/books-demo npm run data
BENCH_SOURCE_DIR=/path/to/books-demo BENCH_SOURCE_REF=docs/comparison-doc-revisions npm run data
```

The script validates structure, scores and links, and writes nothing if it finds
a mismatch.

## Benchmark

The Benchmark page shows our own lab measurements. `bench/cwv-bench.mjs` runs
PageSpeed Insights (mobile Lighthouse) against every deployment listed in
`src/data/generated/capability.json`. Most Books ports have two builds on Vercel,
Netlify and Cloudflare. The Void ports have one build, on Cloudflare. Lastro has
no port.

A target is one build on one host and one page (`/` or `/10145787`). The script
warms each target, takes three measured runs and keeps the median. It retries a
cold run (a slow server response) up to twice, and leaves cold runs out of the
median when it has a warm one.

You need a PageSpeed Insights API key to run it:

```bash
cp bench/.env.example bench/.env   # set PSI_API_KEY
npm run bench                      # measure changed deployments, import, rebuild data
npm run bench -- --all             # measure every deployment (about 2 hours)
npm run bench -- --framework solidstart  # re-measure one framework (ids or app names, comma-separated)
node bench/cwv-bench.mjs --help    # options: --framework, --filter, --hosts, --paths, --runs, --dry-run…
npm run bench:import [results-dir] # import a run made earlier
node scripts/import-bench.mjs --merge <dir>  # import a narrowed run made earlier
```

### Merge or replace

`npm run bench` imports its own results. It merges them if you narrowed the run
(`--framework`, `--filter`, `--hosts` or `--paths`) or it skipped any target.
When you import a run by hand, choose the mode yourself:

- With `--merge`, the targets in your run replace the same targets in the newest
  imported run. Every other target keeps its result and its `measuredAt` time.
- Without `--merge`, the imported file holds your run and nothing else. Leave it
  out only if the run measured every target. Otherwise the site loses the rest.

A merge also drops targets whose deployments are no longer listed in
`capability.json` or `bench/extra-sites.json`.

### Incremental runs

Before measuring, the script fetches each deployment's home page once. It
fingerprints the build from the hashed JS and CSS URLs in the HTML. It skips a
target if the fingerprint matches the newest imported result.

It measures the target anyway if that result is older than `--max-age-days` (28),
had an error, or came entirely from cold runs. If nothing needs measuring, it
makes no PageSpeed Insights calls and imports nothing. `--all` measures
everything.

Runs are kept in `content/benchmarks/<date>.json`, and
`scripts/build-bench-data.mjs` builds `src/data/generated/benchmark.json` from
them (newest run shown, older ones kept as history). It does not need the
markdown sources.

`.github/workflows/benchmark.yml` runs the benchmark every Monday, or on demand
from the Actions tab. It commits the results, which redeploys the site. It takes
`framework`, `all` and `runs` inputs, and needs a `PSI_API_KEY` repository secret.

## Adding a framework

See [ADDING-A-FRAMEWORK.md](ADDING-A-FRAMEWORK.md) for the full checklist. It
has four parts:

1. Score the framework in the comparison doc.
2. Build a Books port and deploy it on three hosts.
3. Register the port here.
4. Measure it.

## Files for agents and crawlers

`scripts/build-agent-files.mjs` writes these into `public/` from
`src/data/generated/*.json`; `npm run dev` and `npm run build` both run it first:

- `/llms.txt` and `/llms-full.txt` ([llmstxt.org](https://llmstxt.org) format);
- `/api/index.json`, a catalog that describes `/api/frameworks.json`,
  `/api/features.json`, `/api/matrix.json`, `/api/benchmark.json` and
  `/api/fcp-bands.json`;
- a markdown twin of each page (`/index.md`, `/frameworks/<id>.md`,
  `/features/<id>.md`, `/methodology.md`, `/measured.md`, `/benchmark.md`);
- `/sitemap.xml`.

The outputs are gitignored; `public/robots.txt` is hand-written and committed.
Set `SITE_URL` to build them for another origin; the default is the `url` in
`src/data/site.json`. Each page's `head` links its twin and carries JSON-LD
(helpers in `src/agents.ts`).

## Commands

- `npm install`
- `npm run dev` writes the agent files, runs typegen, then starts the dev server.
- `npm run build` writes the agent files, then runs `pracht build`.
- `npm run typecheck` runs typegen, then `tsrs` against `tsconfig.json` and `tsconfig.client.json`.
- `npm run preview` builds and serves the production output locally.

`pracht build` writes the whole site to `dist/client`. Upload that directory to any static host. There is no server to run. Configure the host to serve `index.html` for directory URLs and to use `404.html` as its error document.

A static export runs no server, so API routes, middleware, and `ssr`/`isg` routes are build errors. Fetch live data from the browser instead, or switch to a serverful adapter.

## Files

- `src/routes.ts` defines the route manifest: path, id, shell, render mode and hydration per route.
- `src/routes/home.tsx` serves `/` (id `home`).
- `src/routes/not-found.tsx` is the not-found page, wired via `notFound`.
- `tsconfig.json` runs server-capable whole-project TypeScript checks.
- `tsconfig.client.json` runs the same checks with the `browser` condition, limited to routes, shells, islands, and their imports.
- `src/styles/global.css` is the Tailwind CSS entry, imported by the shell.
- `.mcp.json` registers `pracht dev-mcp`, which serves the resolved app graph, diagnostics and scaffolding to MCP clients.

## Skills

`.claude/skills/` holds four pracht skills: `/pracht-scaffold`, `/pracht-debug`, `/pracht-deploy`, `/upgrade-pracht`. It also holds two writing skills: `/copywriting` and `/copy-editing`.

The rest of the catalog (audits, testing scaffolds, the `add-*` integrations) is published at [`/.well-known/agent-skills/index.json`](https://pracht.resynapse.dev/.well-known/agent-skills/index.json). Install what you need:

```bash
pracht skills list
pracht skills add audit-loaders add-db
```

## Navigating

Pracht navigates by route id, not by path: `<Link route="home">`, `href("home")`, `navigate({ route: "home" })`. Dynamic routes take their segments through `params`. The id survives a path change, and `pracht typegen` types both the id and its params, so `<Link href>` is a compile error. Use a plain `<a href>` for external and user-provided URLs.

## Checks

- The dev and typecheck scripts generate route, API, and capability types before running.
- `pracht verify` validates routes and constraints.
- `pracht plan --write` writes an app-graph snapshot to `.pracht/`, which you commit. `pracht plan` diffs the current graph against a base git ref.
- `pracht report` prints a PR-ready summary of the plan diff, the verify results and each route's client JS budget from the last build.
