# Framework Compare

The matrix puts the docs for 27 web meta-frameworks side by side. We score
each one on 15 speed features and give the 8 agentic and SEO features their own
score. Use it to shortlist a framework or to check how we've labeled yours.

We read the framework docs to label each feature (1st-party, Experimental,
Third-party, Skill or Manual). The same scoring rules apply to every framework,
so you can trace a rank back to the labels. For first paint, we ran Lighthouse
and measured FCP (First Contentful Paint) in the Books ports, which are versions
of the same app from the [books-demo](https://github.com/MaxwellCohen/books-demo) repo.

Built with [Pracht](https://pracht.resynapse.dev/) (Preact + Vite) as a fully
prerendered static export.

## Data

The site's content comes from three markdown files in the books-demo repo:

- `framework-feature-comparison.md` (the comparison doc) holds every label and score.
- `fcp-groupings.md` holds the FCP write-up.
- `README.md` has the deployments table, which supplies the deploy URLs.

`scripts/build-data.mjs` (the data script) joins those sources with the files in
`content/` and writes `src/data/generated/*.json`. We commit that output so you
can run `npm run build` without a books-demo checkout.

To regenerate the committed data, run `npm run data:reviewed`. It reads the three
files from the books-demo branch `docs/comparison-doc-revisions`.

The data script looks one directory up for books-demo, so set `BENCH_SOURCE_DIR`
if your checkout is somewhere else. It reads the files on disk by default, and
`BENCH_SOURCE_REF` makes it read from a git ref without switching branches.

```bash
npm run data                                   # sources from ../
BENCH_SOURCE_DIR=/path/to/books-demo npm run data
BENCH_SOURCE_DIR=/path/to/books-demo BENCH_SOURCE_REF=docs/comparison-doc-revisions npm run data
```

Before it writes any files, the script checks the structure, scores and links.
A mismatch stops the script, and it writes nothing.

## Benchmark

The Benchmark page shows lab measurements of the Books ports.
`bench/cwv-bench.mjs` runs PageSpeed Insights (mobile Lighthouse)
against the deployments in `src/data/generated/capability.json` and picks up
additional deployments from `bench/extra-sites.json`. Most Books ports have
two builds on Vercel, Netlify and Cloudflare. The Void ports each have one build
on Cloudflare. Lastro has no port.

One target means one build on one host and one page (`/` or `/10145787`). By
default, the script warms each target before taking three measured runs. It
allows up to two extra runs per target if the document response is slow enough
to mark a run cold. If any measured runs are warm, only those runs go into the
median.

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

`npm run bench` imports its own results. If you narrowed the run (`--framework`,
`--filter`, `--hosts` or `--paths`) or it skipped unchanged targets, it merges
the results so you keep the rest. A hand import leaves that choice to you.

- With `--merge`, the targets in your run replace the same targets in the newest
  imported run. Every other target keeps its result and its `measuredAt` time.
- Leave out `--merge` only after measuring every target. A replacement contains
  only the current run, so anything you skipped disappears from the latest results.

A merge also drops targets whose deployments are no longer listed in
`capability.json` or `bench/extra-sites.json`.

### Incremental runs

Before measuring, the script fetches each deployment's home page once and uses
the hashed JS and CSS URLs in the HTML as a fingerprint to compare with the
newest imported result. For mobile runs, a match lets it reuse a recent median.

Even with a match, a result that reaches `--max-age-days` (28) gets measured
again. So does a target whose previous run had an error or whose result came
entirely from cold runs. If nothing needs measuring, the script exits before
calling PageSpeed Insights or importing results. Use `--all` to measure everything.

`scripts/build-bench-data.mjs` builds `src/data/generated/benchmark.json` from
the runs in `content/benchmarks/<date>.json`. The site shows the newest run and
keeps older runs as history. You can rebuild it without the markdown sources.

`.github/workflows/benchmark.yml` runs the benchmark every Monday. To run it on
demand, use the Actions tab with the `framework`, `all` and `runs` inputs. The
workflow needs a `PSI_API_KEY` repository secret and commits the results to
trigger a redeploy.

## Adding a framework

The full checklist in [ADDING-A-FRAMEWORK.md](ADDING-A-FRAMEWORK.md) takes you
through four steps.

1. Score the framework in the comparison doc.
2. Build a Books port and deploy it on three hosts.
3. Register the port here.
4. Measure it.

## Files for agents and crawlers

Agents and crawlers can read the site as Markdown and JSON.
`npm run dev` and `npm run build` both call `scripts/build-agent-files.mjs`
first to turn `src/data/generated/*.json` into these files in `public/`.

- `/llms.txt` and `/llms-full.txt` ([llmstxt.org](https://llmstxt.org) format);
- `/api/index.json`, a catalog that includes `/api/frameworks.json`,
  `/api/features.json`, `/api/matrix.json`, `/api/benchmark.json` and
  `/api/fcp-bands.json`;
- markdown twins of the reference pages (`/index.md`, `/frameworks/<id>.md`,
  `/features/<id>.md`, `/methodology.md`, `/measured.md`, `/benchmark.md`,
  `/dependencies.md`);
- `/sitemap.xml`.

Git ignores the generated files, but we write and commit `public/robots.txt` by hand.
The generator uses the `url` in `src/data/site.json` unless you set `SITE_URL`
to another origin. Pages with markdown twins use the helpers in `src/agents.ts`
in their `head` to link the twin and include JSON-LD.

## Commands

- `npm install`
- `npm run dev` writes the agent files, runs typegen, then starts the dev server.
- `npm run build` writes the agent files, then runs `pracht build`.
- `npm run typecheck` runs typegen, then `tsrs` against `tsconfig.json` and `tsconfig.client.json`.
- `npm run preview` builds and serves the production output locally.

`pracht build` writes the whole site to `dist/client`, ready to upload to a
static host. Configure it to serve `index.html` for directory URLs and use
`404.html` as its error document.

A static export has nowhere to run request-time code, so API routes, middleware,
and `ssr`/`isg` routes fail the build. For live data, fetch it from the browser
or pick an adapter that runs a server.

## Files

- `src/routes.ts` is where you set each route's path, id, shell, render mode and hydration.
- `src/routes/home.tsx` serves `/` (id `home`).
- `src/routes/not-found.tsx` is the not-found page, wired via `notFound`.
- `tsconfig.json` checks the whole project, including server code.
- `tsconfig.client.json` checks routes, shells and islands, plus their imports, with the `browser` condition.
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

Use route ids to navigate in Pracht. They survive path changes, and
`pracht typegen` checks both the id and its params. Use `<Link route="home">`,
`href("home")` or `navigate({ route: "home" })`, and pass dynamic segments through
`params`. A `<Link href>` fails to typecheck. Use a plain `<a href>` for external
and user-provided URLs.

## Checks

- The dev and typecheck scripts generate route, API, and capability types before running.
- `pracht verify` validates routes and constraints.
- `pracht plan --write` writes an app-graph snapshot to `.pracht/`, which you commit. `pracht plan` diffs the current graph against a base git ref.
- `pracht report` prints a PR-ready summary of the plan diff, the verify results and each route's client JS budget from the last build.
