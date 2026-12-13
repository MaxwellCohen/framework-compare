#!/usr/bin/env node
/**
 * src/data/generated/*.json → the files agents and crawlers read, written to
 * public/ so `pracht build` copies them into the static export:
 *
 *   /llms.txt, /llms-full.txt        llmstxt.org index and the full text
 *   /api/*.json                      the data as stable JSON (see /api/index.json)
 *   /index.md, /frameworks/<id>.md…  a markdown twin of each page
 *   /sitemap.xml                     every HTML route
 *
 * Runs before `pracht build` and `pracht dev` (see package.json). The outputs
 * are gitignored. public/robots.txt is hand-written and committed.
 *
 * The repo-root llms.txt is Pracht's authoring guide for coding agents and is
 * unrelated to the /llms.txt written here.
 */
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const PROJECT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const OUT = join(PROJECT, "public");
const read = (p) => JSON.parse(readFileSync(join(PROJECT, p), "utf8"));

const site = read("src/data/site.json");
const capability = read("src/data/generated/capability.json");
const measured = read("src/data/generated/measured.json");
const benchmark = read("src/data/generated/benchmark.json");
const deps = read("src/data/generated/dependencies.json");
const story = read("content/fcp-story.json");
const changes = read("content/optimizations.json");
const benchNotes = read("content/benchmark-notes.json");
const featureTests = read("src/data/generated/feature-tests.json");

const ORIGIN = (process.env.SITE_URL || site.url).replace(/\/+$/, "");
const abs = (path) => ORIGIN + path;

const { frameworks, features, cells } = capability;
const LABELS = site.labels;
const LABEL_ORDER = ["first-party", "experimental", "third-party", "skill", "manual"];
const GROUPS = { fcp: "First-paint levers", other: "Other features", agentic: "Agentic and SEO features" };
const MAX = {
  fcp: 2 * features.filter((f) => f.group === "fcp").length,
  other: 2 * features.filter((f) => f.group === "other").length,
  agentic: 2 * features.filter((f) => f.group === "agentic").length,
};
// The agentic score is separate: it is not part of total, completeness or rank.
MAX.total = MAX.fcp + MAX.other;
const speedCount = MAX.total / 2;
const GROUP_SCORE = { fcp: "fcpScore", other: "otherScore", agentic: "agenticScore" };

const fwById = new Map(frameworks.map((f) => [f.id, f]));
const cellOf = (fwId, featId) => cells.find((c) => c.frameworkId === fwId && c.featureId === featId);
const ranked = [...frameworks].sort((a, b) => a.rank - b.rank || a.order - b.order);
const tallyOf = (list) => Object.fromEntries(LABEL_ORDER.map((l) => [l, list.filter((c) => c.label === l).length]));
const tallyText = (t) => LABEL_ORDER.map((l) => `${t[l]} ${LABELS[l].text}`).join(", ");

// ---------------------------------------------------------------------------
// HTML → markdown. The `*Html` fields are pre-rendered from markdown with a
// small tag set (p, a, code, pre, ul/ol/li, em, strong, table, h3, div, span),
// so a small converter is enough. It throws on a tag it does not know.
// ---------------------------------------------------------------------------

const decode = (s) =>
  s
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&amp;/g, "&");

function parse(html) {
  const root = { tag: "root", attrs: {}, children: [] };
  const stack = [root];
  const re = /<(\/?)([a-z][a-z0-9]*)((?:\s+[a-z-]+(?:="[^"]*")?)*)\s*>|([^<]+)/g;
  let m;
  let last = 0;
  while ((m = re.exec(html))) {
    if (m.index !== last) throw new Error(`Unparsed HTML near: ${html.slice(last, last + 60)}`);
    last = re.lastIndex;
    const top = stack.at(-1);
    if (m[4] !== undefined) top.children.push(decode(m[4]));
    else if (m[1]) {
      if (top.tag !== m[2]) throw new Error(`Unbalanced </${m[2]}> inside <${top.tag}>`);
      stack.pop();
    } else {
      const attrs = {};
      for (const a of m[3].matchAll(/([a-z-]+)(?:="([^"]*)")?/g)) attrs[a[1]] = decode(a[2] ?? "");
      const node = { tag: m[2], attrs, children: [] };
      top.children.push(node);
      stack.push(node);
    }
  }
  if (last !== html.length || stack.length !== 1) throw new Error(`Unbalanced HTML: ${html.slice(0, 80)}`);
  return root;
}

const textOf = (n) => (typeof n === "string" ? n : n.children.map(textOf).join(""));
const link = (href) => (href.startsWith("/") ? abs(href) : href);

function inline(n) {
  if (typeof n === "string") return n.replace(/\s+/g, " ");
  const kids = () => n.children.map(inline).join("");
  switch (n.tag) {
    case "code": {
      const t = textOf(n);
      const fence = t.includes("`") ? "``" : "`";
      return fence === "``" ? `\`\` ${t} \`\`` : `\`${t}\``;
    }
    case "a":
      return `[${kids()}](${link(n.attrs.href)})`;
    case "strong":
      return `**${kids()}**`;
    case "em":
      return `*${kids()}*`;
    case "span":
      return kids();
    default:
      throw new Error(`Unexpected inline <${n.tag}>`);
  }
}

const BLOCK = new Set(["p", "pre", "ul", "ol", "table", "div", "h3"]);

function list(n, ordered) {
  const items = n.children.filter((c) => typeof c !== "string");
  return items
    .map((li, i) => {
      const marker = ordered ? `${i + 1}. ` : "- ";
      const body = blocks(li).join("\n\n");
      return marker + body.replace(/\n/g, `\n${" ".repeat(marker.length)}`);
    })
    .join("\n");
}

function table(n) {
  const rows = [];
  const walk = (x) => {
    if (typeof x === "string") return;
    if (x.tag === "tr")
      rows.push(x.children.filter((c) => typeof c !== "string").map((c) => c.children.map(inline).join("").trim().replace(/\|/g, "\\|")));
    else x.children.forEach(walk);
  };
  walk(n);
  const [head, ...body] = rows;
  return [head, head.map(() => "---"), ...body].map((r) => `| ${r.join(" | ")} |`).join("\n");
}

/** Markdown blocks for a node's children. Loose inline runs become paragraphs. */
function blocks(n) {
  const out = [];
  let run = "";
  const flush = () => {
    if (run.trim()) out.push(run.trim());
    run = "";
  };
  for (const c of n.children) {
    if (typeof c === "string" || !BLOCK.has(c.tag)) {
      run += inline(c);
      continue;
    }
    flush();
    if (c.tag === "p") out.push(c.children.map(inline).join("").trim());
    else if (c.tag === "pre") out.push(`\`\`\`${c.attrs["data-lang"] ?? ""}\n${textOf(c).replace(/\n+$/, "")}\n\`\`\``);
    else if (c.tag === "ul" || c.tag === "ol") out.push(list(c, c.tag === "ol"));
    else if (c.tag === "table") out.push(table(c));
    else if (c.tag === "h3") out.push(`### ${c.children.map(inline).join("").trim()}`);
    else if (c.tag === "div") out.push(...blocks(c));
  }
  flush();
  return out;
}

/** `shift` demotes headings, so a fragment's `###` can sit under a deeper section. */
function md(html, shift = 0) {
  if (!html) return "";
  const text = blocks(parse(html)).join("\n\n");
  return shift ? text.replace(/^(#{1,5}) /gm, (_, h) => `${"#".repeat(Math.min(6, h.length + shift))} `) : text;
}

/** First paragraph as one line of markdown. */
const firstPara = (html) => md(html).split("\n\n")[0].replace(/\n/g, " ");

/** External links in a fragment: the vendor docs or source a claim cites. */
function sources(...fragments) {
  const seen = new Map();
  const walk = (n) => {
    if (typeof n === "string") return;
    if (n.tag === "a" && /^https?:\/\//.test(n.attrs.href) && !seen.has(n.attrs.href))
      seen.set(n.attrs.href, textOf(n).replace(/\s+/g, " ").trim());
    n.children.forEach(walk);
  };
  for (const f of fragments) if (f) walk(parse(f));
  return [...seen].map(([url, text]) => ({ url, text }));
}

// ---------------------------------------------------------------------------
// Shared pieces
// ---------------------------------------------------------------------------

/** Plain text that names an HTML tag, made safe for markdown: `<style>` becomes code. */
const plain = (text) => text.replace(/<[^<>\s][^<>]*>/g, (tag) => `\`${tag}\``);
/** The FCP summary and band table, as on /measured. */
const fcpSummary = () =>
  [
    `FCP values cluster into ${measured.bands.length} bands with gaps between them. Each band matches how many sequential requests must finish before the page paints. Removing one request from that chain drops the app by a band. Band labels round FCP to 0.1 s before matching ranges; a value below the first range counts in the fastest band, one above the last range in the slowest, and a value in a gap shows as "between" two bands.`,
    bandsTable(),
  ].join("\n\n");

const row = (cols) => `| ${cols.join(" | ")} |`;
const tableMd = (head, rows) => [row(head), row(head.map(() => "---")), ...rows.map(row)].join("\n");
const fwUrl = (id) => abs(`/frameworks/${id}`);
const featUrl = (id) => abs(`/features/${id}`);
const cellUrl = (c) => abs(`/features/${c.featureId}#${c.frameworkId}`);
const labelText = (l) => `${LABELS[l].text} (${LABELS[l].points})`;
const n = (v, digits = 0) => (v == null ? "n/a" : digits ? v.toFixed(digits) : String(Math.round(v)));
const seconds = (ms) => (ms == null ? "n/a" : `${(ms / 1000).toFixed(2)} s`);

const labelKey = () =>
  tableMd(
    ["Label", "Points", "Meaning"],
    LABEL_ORDER.map((l) => [LABELS[l].text, LABELS[l].points, LABELS[l].description]),
  );

/** One section per framework × feature: label, how to enable it, gotchas, sources. */
function cellMd(cell, heading) {
  const out = [heading, `Label: **${LABELS[cell.label].text}** (${cell.points} of 2 points).`, md(cell.bodyHtml)];
  if (cell.exampleHtml) out.push("Code example:", md(cell.exampleHtml));
  if (cell.artDirection)
    out.push(
      `Art direction with \`<picture>\` (${LABELS[cell.artDirection.label].text}, not scored):`,
      md(cell.artDirection.bodyHtml),
      md(cell.artDirection.exampleHtml),
    );
  if (cell.gotchasHtml) out.push("Gotchas:", md(cell.gotchasHtml));
  return out.filter(Boolean).join("\n\n");
}

function matrixMd(group, link = true) {
  const feats = features.filter((f) => f.group === group);
  return tableMd(
    ["Framework", ...feats.map((f) => (link ? `[${f.shortName}](${featUrl(f.id)}.md)` : f.shortName)), "Score"],
    ranked.map((fw) => [
      link ? `[${fw.name}](${fwUrl(fw.id)}.md)` : fw.name,
      ...feats.map((f) => LABELS[cellOf(fw.id, f.id).label].text),
      `${fw[GROUP_SCORE[group]]}/${MAX[group]}`,
    ]),
  );
}

const rankingMd = () =>
  tableMd(
    ["Rank", "Framework", "First paint", "Other", "Total", "Completeness"],
    ranked.map((f) => [f.rank, `[${f.name}](${fwUrl(f.id)}.md)`, `${f.fcpScore}/${MAX.fcp}`, `${f.otherScore}/${MAX.other}`, `${f.total}/${MAX.total}`, `${f.completeness}%`]),
  );

const overallMd = () => {
  const rows = [...frameworks].sort((a, b) => a.overallRank - b.overallRank || a.order - b.order);
  const max = MAX.total + MAX.agentic;
  return tableMd(
    ["Rank", "Framework", "Performance", "Agentic & SEO", "Overall"],
    rows.map((f) => [f.overallRank, `[${f.name}](${fwUrl(f.id)}.md)`, `${f.total}/${MAX.total}`, `${f.agenticScore}/${MAX.agentic}`, `${f.total + f.agenticScore}/${max}`]),
  );
};

// Build names per git branch. Keep in step with BRANCH_NAME in src/data/index.ts.
const BRANCH_ORDER = ["main", "optimized"];
const BRANCH_NAME = { main: "baseline", optimized: "optimized" };
const buildName = (b) => BRANCH_NAME[b.branch] ?? b.branch;
const branchRank = (b) => {
  const i = BRANCH_ORDER.indexOf(b.branch);
  return i === -1 ? BRANCH_ORDER.length : i;
};
const pathName = (p) => (p === "/" ? "book list (/)" : `one book (${p})`);
const run = benchmark.latest;

/** `first` picks the leading column: the framework name, or the page measured. */
function benchTable(builds, first = "framework") {
  const raw = builds.some((b) => b.fcpObs != null);
  return tableMd(
    [first === "page" ? "Page" : "Framework", "Build", "Branch", "Hosts", "Performance", "FCP", ...(raw ? ["Raw FCP"] : []), "LCP", "TBT", "CLS"],
    builds.map((b) => [
      first === "page" ? pathName(b.path) : (fwById.get(b.frameworkId)?.name ?? b.frameworkId),
      b.branch === "main" ? "default" : buildName(b),
      `\`${b.branch}\``,
      b.hosts.join(", "),
      n(b.perf),
      seconds(b.fcp),
      ...(raw ? [seconds(b.fcpObs)] : []),
      seconds(b.lcp),
      b.tbt == null ? "n/a" : `${n(b.tbt)} ms`,
      n(b.cls, 3),
    ]),
  );
}

const benchSorted = (path) =>
  run.builds
    .filter((b) => b.path === path)
    .sort((a, b) => (a.fcp ?? Infinity) - (b.fcp ?? Infinity) || fwById.get(a.frameworkId).order - fwById.get(b.frameworkId).order);

const HOST_NAMES = { vercel: "Vercel", netlify: "Netlify", cloudflare: "Cloudflare" };
const hostList = (hosts) => hosts.map((h) => HOST_NAMES[h] ?? h).join(", ");
const lc1 = (s) => s.charAt(0).toLowerCase() + s.slice(1);

const benchMethod = (hosts = run?.hosts ?? []) =>
  run
    ? `Dataset dated ${run.date} (incremental runs; unchanged deployments keep prior measurements up to 28 days old). Measured with ${run.tool}, ${run.strategy} strategy, on these Books pages: ${run.paths.map(pathName).join(" and ")}. Each target aims for ${run.runsPerTarget} warm runs after warm-up fetches and one discarded run. We report the median and drop cold runs (document time over 1000 ms) when a warm run exists. A build's figure averages its deployed hosts' medians (${hostList(hosts)}). FCP is Lighthouse's Slow 4G estimate. Raw FCP is the unthrottled first paint behind that estimate. Builds in the same FCP band (${abs("/measured.md")}) are a tie.`
    : "No benchmark run has been published yet.";

/** Book list, per framework: baseline build → the optimized build with the lowest LCP. Same as the lead chart on /benchmark. */
function gainsTable() {
  const home = run.builds.filter((b) => b.path === "/");
  const rows = [...new Set(home.map((b) => b.frameworkId))]
    .map((id) => {
      const bs = home.filter((b) => b.frameworkId === id);
      const base = bs.find((b) => buildName(b) === "baseline");
      const opt = bs.filter((b) => b !== base && b.lcp != null).sort((a, b) => a.lcp - b.lcp || branchRank(a) - branchRank(b))[0];
      return { id, base, opt };
    })
    .filter((r) => r.opt)
    .sort((a, b) => a.opt.lcp - b.opt.lcp || fwById.get(a.id).order - fwById.get(b.id).order);
  const pair = (k, r) => `${seconds(r.base?.[k])} → ${seconds(r.opt[k])}`;
  return tableMd(
    ["Framework", "Optimized build", "FCP, default → optimized", "LCP, default → optimized", "What the optimized build changes (bold = framework API or package)"],
    rows.map((r) => [
      fwById.get(r.id)?.name ?? r.id,
      buildName(r.opt),
      pair("fcp", r),
      pair("lcp", r),
      (changes[r.id] ?? []).map((c) => (c.framework ? `**${c.label}**` : c.label)).join(", ") || "n/a",
    ]),
  );
}

function benchmarkBody(level = "##") {
  if (!run) return benchMethod();
  return [
    benchMethod(),
    `${level} What the optimized build saves in each framework, ${pathName("/")}`,
    "This table compares each framework's default build with its optimized build. Bold marks a framework API or official package (which may be a general helper even when the matrix cell is Third-party or Manual). Other changes are hand-written or community packages. Rows sort by optimized LCP, fastest first.",
    gainsTable(),
    ...run.paths.flatMap((p) => [`${level} Medians, ${pathName(p)}, fastest FCP first\n\nHost-averaged medians for this page. Performance is Lighthouse's 0-100 score; LCP is Largest Contentful Paint; TBT is Total Blocking Time; CLS is Cumulative Layout Shift.`, benchTable(benchSorted(p))]),
  ].join("\n\n");
}

const bandsTable = () =>
  tableMd(
    ["Band", "FCP", "What the browser waits for"],
    measured.bands.map((b) => [b.name, `${b.min}–${b.max} s`, b.shape]),
  );

function methodologyRules() {
  return [
    "### Labels",
    labelKey(),
    "How a cell gets its label:",
    site.labelRules.map((r) => `- ${r}`).join("\n"),
    "### Scoring",
    `Each feature scores 2, 1, or 0 points by its label. All ${speedCount} speed features count equally: ${MAX.fcp / 2} first-paint levers (max ${MAX.fcp}) and ${MAX.other / 2} other speed features (max ${MAX.other}), totaling ${MAX.total}. Completeness is total divided by ${MAX.total}, rounded to a whole percent. Equal totals share a rank, and the next total takes the next number (1, 1, 2). Scores come from docs labels alone; measured results never change them. A separate score covers ${MAX.agentic / 2} agentic and SEO features (max ${MAX.agentic}: metadata, sitemap, robots.txt, LLM-readable content, no-JS forms, coding-agent support, social images, JSON-LD). It stays out of the speed total and rank; the overall ranking on the home page adds it.`,
  ].join("\n\n");
}

// ---------------------------------------------------------------------------
// Output
// ---------------------------------------------------------------------------

const written = [];
function write(path, content) {
  const file = join(OUT, path);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, typeof content === "string" ? content.replace(/\n{3,}/g, "\n\n").trimEnd() + "\n" : JSON.stringify(content, null, 2) + "\n");
  written.push(path);
}

// Generated directories are rebuilt from scratch so a removed id leaves no stale file.
for (const dir of ["api", "frameworks", "features"]) rmSync(join(OUT, dir), { recursive: true, force: true });

const summary = `${site.name} compares ${speedCount} speed features and ${MAX.agentic / 2} separately scored agentic and SEO features across ${frameworks.length} web meta-frameworks. Frameworks covered: ${frameworks.map((f) => f.name).join(", ")}. Each cell links to the documentation behind its label. A 1st-party feature earns 2 points. Experimental, Third-party and Skill each earn 1 point. Manual earns 0. We rank frameworks by their total across the ${speedCount} speed features, out of ${MAX.total} points. The site also measures the Books demo, a book-list app ported to ${frameworks.filter((f) => f.repo).length} frameworks. Lastro is a parody built to finish last; it blocks deploys to Vercel, Netlify and Cloudflare, so it has no port.`;

// --- Markdown twins --------------------------------------------------------

const twinFooter = (htmlPath) => `---\n\nHTML version: ${abs(htmlPath)} · All pages: ${abs("/llms.txt")} · Data: ${abs("/api/index.json")}`;

write(
  "index.md",
  [
    `# ${site.name}: the speed features meta-frameworks give you`,
    summary,
    "## Labels",
    labelKey(),
    `How labels are assigned: ${abs("/methodology.md")}`,
    "## Performance ranking\n\nThis table counts speed features alone. Each score shows its maximum. Completeness is Total as a percent of its maximum.",
    rankingMd(),
    "## Overall ranking (performance + agentic and SEO)\n\nAdds the speed score and the agentic and SEO score. Each score shows its maximum.",
    overallMd(),
    `## Matrix: ${lc1(GROUPS.fcp)}\n\nFirst-paint levers are the features tied most directly to initial render and navigation speed. Each cell shows the framework's label.`,
    matrixMd("fcp"),
    `## Matrix: ${lc1(GROUPS.other)}`,
    matrixMd("other"),
    `## Matrix: ${lc1(GROUPS.agentic)} (separate score, not in the performance ranking)`,
    matrixMd("agentic"),
    "## Features",
    features.map((f) => `- [${f.name}](${featUrl(f.id)}.md): ${plain(f.summary)}`).join("\n"),
    "## More",
    [
      `- [FCP bands](${abs("/measured.md")}): why First Contentful Paint clusters into ${measured.bands.length} bands`,
      `- [Benchmark](${abs("/benchmark.md")}): the latest PageSpeed Insights run`,
      `- [Compare](${abs("/compare")}): pick frameworks and see them side by side (HTML only)`,
      `- [The matrix as JSON](${abs("/api/matrix.json")})`,
    ].join("\n"),
    twinFooter("/"),
  ].join("\n\n"),
);

for (const fw of frameworks) {
  const builds = run ? run.builds.filter((b) => b.frameworkId === fw.id).sort((a, b) => run.paths.indexOf(a.path) - run.paths.indexOf(b.path) || branchRank(a) - branchRank(b)) : [];
  const tied = ranked.filter((o) => o.id !== fw.id && o.rank === fw.rank).map((o) => o.name);
  write(
    `frameworks/${fw.id}.md`,
    [
      `# ${fw.name}`,
      `${fw.name} scores ${fw.total} of ${MAX.total} on speed features: ${fw.fcpScore}/${MAX.fcp} first-paint levers and ${fw.otherScore}/${MAX.other} other speed features. Its performance rank is ${fw.rank} across ${frameworks.length} frameworks (equal scores share a rank)${tied.length ? `, tied with ${tied.length > 1 ? `${tied.slice(0, -1).join(", ")} and ${tied.at(-1)}` : tied[0]}` : ""}. Its agentic and SEO score is ${fw.agenticScore}/${MAX.agentic}, scored separately from the performance ranking. Labels: ${tallyText(tallyOf(cells.filter((c) => c.frameworkId === fw.id)))}.`,
      [
        `- Version checked: ${fw.version}`,
        ...(fw.versionNotes ? [`- Version notes: ${fw.versionNotes}`] : []),
        `- Homepage: ${fw.links.homepage}`,
        `- Package: [${fw.links.package.name}](${fw.links.package.url})`,
        `- Performance / docs: [${fw.links.performanceGuide.title}](${fw.links.performanceGuide.url})`,
        `- Issue tracker: ${fw.links.issues}`,
        fw.repo ? `- Books demo port: [${fw.app}](${fw.repo})` : null,
        fw.booksSupported ? null : `- Books demo port: Not applicable (${fw.name} is a parody framework built to finish last; it blocks Vercel, Netlify and Cloudflare)`,
      ]
        .filter(Boolean)
        .join("\n"),
      "## Summary",
      tableMd(
        ["Feature", "Group", "Label", "Points"],
        features.map((f) => {
          const c = cellOf(fw.id, f.id);
          return [`[${f.name}](${featUrl(f.id)}.md)`, GROUPS[f.group], LABELS[c.label].text, c.points];
        }),
      ),
      ...Object.keys(GROUPS).flatMap((g) => [
        `## ${GROUPS[g]}`,
        ...features.filter((f) => f.group === g).map((f) => cellMd(cellOf(fw.id, f.id), `### ${f.name}`)),
      ]),
      ...(fw.extrasHtml ? ["## Other features (not scored)\n\nListed for reference. They do not change a framework's label or score.", md(fw.extrasHtml)] : []),
      ...(fw.deployments.length
        ? [
            "## Deployments of the Books demo",
            tableMd(
              ["Branch", "Note", "Vercel", "Netlify", "Cloudflare"],
              fw.deployments.map((d) => [`\`${d.branch}\``, d.note || "", d.urls.vercel ?? "", d.urls.netlify ?? "", d.urls.cloudflare ?? ""]),
            ),
          ]
        : []),
      ...(builds.length ? [`## Benchmark, ${run.date}`, benchMethod([...new Set(builds.flatMap((b) => b.hosts))]), benchTable(builds, "page"), `Full run: ${abs("/benchmark.md")}`] : []),
      ...(builds.length ? (benchNotes[fw.id] ?? []).flatMap((n) => [`### ${n.title} (${n.date})`, md(n.html)]) : []),
      twinFooter(`/frameworks/${fw.id}`),
    ]
      .filter(Boolean)
      .join("\n\n"),
  );
}

for (const f of features) {
  const fCells = frameworks.map((fw) => cellOf(fw.id, f.id));
  write(
    `features/${f.id}.md`,
    [
      `# ${f.name}`,
      `Feature ${f.number} of ${features.length}, in the group "${GROUPS[f.group]}". Labels across ${frameworks.length} meta-frameworks: ${tallyText(tallyOf(fCells))}.`,
      "## What it is and why it matters",
      md(f.whatHtml),
      ...(f.atAGlanceHtml ? ["## At a glance", md(f.atAGlanceHtml)] : []),
      ...(f.gotchasHtml ? ["## Gotchas", md(f.gotchasHtml)] : []),
      "## Labels",
      tableMd(
        ["Framework", "Label", "Points"],
        fCells.map((c) => [`[${fwById.get(c.frameworkId).name}](${fwUrl(c.frameworkId)}.md)`, LABELS[c.label].text, c.points]),
      ),
      "## How to enable it in each framework",
      ...fCells.map((c) => cellMd(c, `### ${fwById.get(c.frameworkId).name}`)),
      twinFooter(`/features/${f.id}`),
    ].join("\n\n"),
  );
}

/** Same summary as the "How we test labels" section of the methodology page. */
function featureTestsMd() {
  const ports = featureTests.frameworks.length;
  const results = featureTests.results.filter((r) => r.status !== "n/a");
  const passed = results.filter((r) => r.status === "pass").length;
  const failed = results.filter((r) => r.status === "fail");
  const dates = [...new Set(featureTests.frameworks.map((r) => r.testedAt.slice(0, 10)))].sort();
  const featName = (id) => features.find((f) => f.id === id).name;
  const failLinks = failed.map(
    (r) => {
      const name = featName(r.featureId);
      return `[${name.charAt(0).toLowerCase() + name.slice(1)} in ${fwById.get(r.frameworkId).shortName}](${featUrl(r.featureId)}.md)`;
    },
  );
  const list = failLinks.length > 1 ? `${failLinks.slice(0, -1).join(", ")} and ${failLinks.at(-1)}` : failLinks.join("");
  return [
    `${ports} Books ports have a \`feature-tests\` branch covering most speed features. The other speed features and all agentic and SEO features have no tests yet. Each tested feature has a Playwright test (an automated browser check), usually against a route under \`/feature-tests/\`. Each test uses the framework's API for 1st-party, its flagged option for Experimental, the cited package for Third-party, or hand-written code for Manual. No Skill cell has a test yet.`,
    "Each test runs in Chrome against a local production build. For bundle analysis and multi-host deployment, the test checks the build output instead of loading a page. Pass means the test saw the behavior the feature rule describes. Fail means it did not.",
    `The latest run covers ${ports} ports and ${results.length} cells (one framework and one feature each), on ${dates.join(" and ")}. ${passed} passed and ${failed.length} failed${failed.length ? `: ${list}.` : "."} Some tested cells have a different label now than when they were tested; the label shown is the current one. A test result does not change a label or score by itself. When a test contradicts a label, we recheck the vendor docs and update the label if the docs support it.`,
  ].join("\n\n");
}

write(
  "methodology.md",
  [
    "# Methodology",
    `How each of the ${frameworks.length} meta-frameworks gets a label for each of the ${features.length} features, how the labels add up to scores and a ranking, and which versions were checked.`,
    methodologyRules().replace(/^### /gm, "## "),
    "## How we test labels",
    featureTestsMd(),
    "## Ranking",
    rankingMd(),
    "## Versions checked",
    tableMd(
      ["Framework", "Version", "Notes"],
      frameworks.map((f) => [f.name, f.version, f.versionNotes || ""]),
    ),
    twinFooter("/methodology"),
  ].join("\n\n"),
);

/** Same rules as bandOf() in src/routes/measured.tsx: clamp at the ends, null in a gap. */
const bandOf = (value) => {
  const v = Math.round(value * 10) / 10;
  const bs = measured.bands;
  if (v < bs[0].min) return bs[0];
  if (v > bs[bs.length - 1].max) return bs[bs.length - 1];
  return bs.find((b) => v >= b.min && v <= b.max) ?? null;
};
const bandLabel = (v) => {
  const b = bandOf(v);
  if (b) return b.name;
  const i = measured.bands.findIndex((b) => b.min > Math.round(v * 10) / 10);
  return `between ${measured.bands[i - 1].name} and ${measured.bands[i].name}`;
};
const fwName = (id) => frameworks.find((f) => f.id === id)?.name ?? id;
/** Sort key: band index, or halfway between two bands for a value in a gap. Same as bandRank() in src/routes/measured.tsx. */
const bandRank = (v) => {
  const b = bandOf(v);
  return b ? measured.bands.indexOf(b) : measured.bands.findIndex((x) => x.min > Math.round(v * 10) / 10) - 0.5;
};
const medianOf = (vs) => {
  const s = [...vs].sort((a, b) => a - b);
  return s.length ? (s.length % 2 ? s[s.length >> 1] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : null;
};
/** Home-page FCP per port, naive (default settings) vs optimized: median across hosts, seconds. Same as fcpPairs() in src/data/index.ts. */
const fcpPairs = run
  ? [...new Set(run.targets.map((t) => t.frameworkId))]
      .map((id) => {
        const of = (build) =>
          medianOf(run.targets.filter((t) => t.frameworkId === id && t.path === "/" && buildName(t) === build && t.median?.fcp != null).map((t) => t.median.fcp / 1000));
        return { frameworkId: id, naive: of("baseline"), optimized: of("optimized") };
      })
      .filter((p) => p.naive != null && p.optimized != null)
      .sort((a, b) => bandRank(b.naive) - bandRank(a.naive) || bandRank(b.optimized) - bandRank(a.optimized) || fwName(a.frameworkId).localeCompare(fwName(b.frameworkId)))
  : [];
/** Earlier single-run averages, naive vs optimized, for the ports measured with the full Google Fonts waterfall. */
const earlierPairs = measured.averages
  .filter((a) => a.build === "baseline")
  .map((a) => ({ frameworkId: a.frameworkId, naive: a.fcp, optimized: measured.averages.find((o) => o.frameworkId === a.frameworkId && o.build === "optimized")?.fcp ?? null }))
  .filter((p) => p.optimized != null);
const pairTable = (pairs, digits) =>
  tableMd(
    ["Port", "Default FCP", "Optimized FCP", "Band"],
    pairs.map((p) => {
      const [a, b] = [bandLabel(p.naive), bandLabel(p.optimized)];
      return [fwName(p.frameworkId), `${p.naive.toFixed(digits)} s`, `${p.optimized.toFixed(digits)} s`, a === b ? `${b} in both builds` : `${a} → ${b}`];
    }),
  );

write(
  "measured.md",
  [
    `# Why FCP comes in ${measured.bands.length} bands`,
    `Of ${frameworks.filter((f) => f.repo).length} Books ports, ${fcpPairs.length} have FCP results for both the default build (branch \`main\`) and the optimized build. First Contentful Paint (FCP) is when the browser first draws text or an image. Across these builds, FCP falls into ${measured.bands.length} bands. Each request that has to wait for another can delay first paint. Numbers come from mobile Lighthouse on simulated Slow 4G with a 4x CPU throttle.`,
    fcpSummary(),
    "## Every port, default vs optimized",
    `Home-page FCP from the latest benchmark dataset. Each figure is the median across ${run?.hosts.length ?? 0} hosts (${hostList(run?.hosts ?? [])}) of each host's median PageSpeed Insights run. Rows sort by slowest default band first, then by name; order inside a band is not a speed ranking. Per-host medians are in ${abs("/api/benchmark.json")}. The benchmark page averages hosts instead of taking their median, so its FCP figures differ slightly.`,
    pairTable(fcpPairs, 2),
    "## What each band waits on",
    ...measured.bands.flatMap((b) => [`### ${b.name} (${b.min}–${b.max} s): ${b.anatomyTitle}`, md(story.bands[b.id] ?? b.anatomyHtml)]),
    "## Why FCP moves in steps",
    md(story.whyHtml),
    "## Where the Baseline band comes from",
    md(story.earlierHtml),
    pairTable(earlierPairs, 1),
    md(story.earlierNoteHtml),
    "## How to move an app into a faster band",
    ...measured.steps.flatMap((s, i) => [`### ${i + 1}. ${s.title}`, md(s.html)]),
    "## The short version",
    md(measured.oneSentenceHtml),
    "## Limits of these measurements",
    [
      `- ${md(story.tieHtml)}`,
      "- These are lab numbers from mobile Lighthouse on a cold, throttled first load. Real users with warm caches, faster connections or repeat visits see different numbers.",
      "- FCP measures the first load. Prefetching, navigating on pointer-down, and keeping data in memory speed up later navigations, which FCP does not capture.",
      "- One host can sit a band higher than the others. A cold cache or a cold worker adds a step on that host alone, so a single build can show up in two bands. The medians above smooth that out, and the benchmark data shows each host.",
      "- Inlined CSS isn't cached separately. It downloads again with every HTML response, which suits small stylesheets and hurts large ones.",
    ].join("\n"),
    twinFooter("/measured"),
  ].join("\n\n"),
);

write(
  "benchmark.md",
  [
    run ? `# Benchmark: PageSpeed Insights run of ${run.date}` : "# Benchmark",
    benchmarkBody("##"),
    run ? `Per-host medians for all ${run.targets.length} targets (one deployment on one page each): ${abs("/api/benchmark.json")}` : "",
    twinFooter("/benchmark"),
  ].join("\n\n"),
);

// --- Dependencies ----------------------------------------------------------

const depSum = (c) => c.prod + c.dev;
const depRows = deps.ports
  .map((p) => ({ p, name: fwById.get(p.frameworkId)?.name ?? p.frameworkId, adjusted: depSum(p.optimization.adjusted) }))
  .sort((a, b) => a.adjusted - b.adjusted || a.name.localeCompare(b.name));
const depChip = (d) => `${d.name}${d.scope === "dev" ? " (dev)" : ""}`;
const depList = (list) => (list.length ? list.map(depChip).join(", ") : "none");

function dependenciesBody(level = "##") {
  const h = (t) => `${level} ${t}`;
  const compare = tableMd(
    ["Framework", "First-party pkgs", "Core package", "Core own deps (prod)", "Core compiled", "Direct prod", "Direct dev", "Transitive prod", "Transitive all", "Duplicates", "First-party added (free, prod/dev)", "Outside added (counted, prod/dev)", "Outside installs", "Adjusted prod", "Adjusted dev"],
    depRows.map(({ p, name }) => {
      const o = p.optimized;
      const delta = (now, before) => (now === before ? `${now}` : `${now} (${now > before ? "+" : "−"}${Math.abs(now - before)})`);
      return [
        name,
        `${depSum(o.firstParty)} (${o.firstParty.prod}+${o.firstParty.dev})`,
        o.core ? `${o.core.package} ${o.core.version}` : "none",
        o.core ? (o.core.prod ?? "n/a") : "–",
        o.core ? o.core.compiled : "–",
        delta(o.app.prod, p.baseline.app.prod),
        delta(o.app.dev, p.baseline.app.dev),
        o.app.transitive.prod,
        o.app.transitive.all,
        o.app.duplicates,
        `${p.optimization.firstPartyAdded.prod}/${p.optimization.firstPartyAdded.dev}`,
        `${p.optimization.outsideAdded.prod}/${p.optimization.outsideAdded.dev}`,
        p.optimization.outsideInstalled,
        p.optimization.adjusted.prod,
        p.optimization.adjusted.dev,
      ];
    }),
  );
  const firstParty = [...depRows]
    .sort((a, b) => depSum(a.p.optimized.firstParty) - depSum(b.p.optimized.firstParty) || a.name.localeCompare(b.name))
    .map(({ p, name }) => {
      const o = p.optimized;
      const pkgs = o.dependencies.filter((d) => d.category === "first-party");
      return `- **${name}**: ${depSum(o.firstParty)} ${depSum(o.firstParty) === 1 ? "package" : "packages"}, ${o.firstParty.transitive} transitive. ${depList(pkgs)}`;
    })
    .join("\n");
  const added = depRows
    .map(({ p, name }) => {
      const op = p.optimization;
      if (!op.added.length && !op.removed.length) return `- **${name}**: no change`;
      const free = op.added.filter((d) => d.category === "first-party");
      const counted = op.added.filter((d) => d.category !== "first-party");
      return [
        `- **${name}**`,
        `  - Framework, not counted: ${depList(free)}`,
        `  - Counted: ${counted.length ? counted.map((d) => `${depChip(d)} [${d.category}]`).join(", ") : "none"}`,
        ...(op.removed.length ? [`  - Removed: ${depList(op.removed)}`] : []),
      ].join("\n");
    })
    .join("\n");
  const compiled = tableMd(
    ["Framework", "In core", "Whole graph, prod", "Whole graph, all", "Top carriers"],
    [...depRows]
      .sort((a, b) => (b.p.optimized.core?.compiled ?? 0) - (a.p.optimized.core?.compiled ?? 0) || b.p.optimized.compiled.all - a.p.optimized.compiled.all || a.name.localeCompare(b.name))
      .map(({ p, name }) => {
        const c = p.optimized.compiled;
        return [name, p.optimized.core ? p.optimized.core.compiled : "–", c.prod, c.all, c.carriers.slice(0, 3).map((x) => `${x.package} ${x.count}`).join(", ") || "none"];
      }),
  );
  const nuxt = deps.ports.find((p) => p.frameworkId === "nuxt");
  return [
    `The same Books app is built in each framework, once with default settings (the main branch) and once optimized. The split follows e18e's framework-performance tracker (https://github.com/e18e/framework-performance), applied to a real app: the core package of the framework, the first-party packages the app installs, and the whole app. Our addition is the optimization add-ons, what the optimized build installs that the default build does not. A first-party package added for an optimization is the framework's own feature and is not counted against it. A third-party library or host SDK is counted. Adjusted = the optimized build's direct dependencies minus the first-party packages it added. Counted from the lockfiles on ${deps.generatedAt}.`,
    h("Optimized builds side by side"),
    `Sorted by adjusted direct dependencies (prod plus dev), fewest first. A number in brackets is the change from the default build. Own deps are the core package's declared production dependencies; n/a means the registry does not list them.`,
    compare,
    h("Where the framework comes in"),
    `The framework team's packages the optimized build installs directly, fewest first. Transitive is every package the lockfile resolves under them.`,
    firstParty,
    h("What the optimized build adds"),
    `Packages in the optimized build that the default build does not have. First-party ones are the framework's own feature and are not counted.`,
    added,
    h("Compiled dependencies"),
    `Some packages ship other packages inside their own files, so no lockfile lists them. Next.js ships its dependencies pre-bundled inside the next package (dist/compiled). Vite inlines its dependencies and lists them in its LICENSE.md. We count them as extra packages, once for the core package and once across everything installed. A carrier is the installed package that holds the compiled copies, with the number found in it.`,
    compiled,
    h("Caveats"),
    [
      `- Nuxt's optimized branch is a different, larger app than its default build, so its add-ons include unrelated packages${nuxt ? ` (${nuxt.optimization.added.length} added)` : ""}.`,
      "- Fresh runs on Deno, so prod and dev are split by a heuristic (vite, tailwind and type packages are dev). Its core package comes from jsr, so its own dependencies are unknown.",
      "- React, Vue, Preact and rxjs count as third-party, as in e18e.",
      `- The whole-graph compiled scan reads the published files of each installed package from jsDelivr: compiled or vendor folders that have their own package.json or licence, and licence lists of bundled dependencies. jsDelivr would not list ${deps.unscanned.length} packages (native workerd binaries and one preview tarball), so those are not scanned.`,
      `- Counts come from origin/main and origin/optimized of each port repo, at the commits in ${abs("/api/dependencies.json")}. Data date: ${deps.generatedAt}.`,
    ].join("\n"),
  ].join("\n\n");
}

write("dependencies.md", ["# Dependencies", dependenciesBody("##"), twinFooter("/dependencies")].join("\n\n"));

// --- JSON ------------------------------------------------------------------

const labelsJson = LABEL_ORDER.map((id) => ({ id, text: LABELS[id].text, points: LABELS[id].points, description: LABELS[id].description }));
const scoring = { pointsPerFeature: 2, maxScore: MAX, completeness: `round(100 * total / ${MAX.total})`, ranking: "By total, highest first. Equal totals share a rank; the next total takes the next rank (1, 1, 2). agenticRank (by agenticScore) and overallRank (by total + agenticScore) use the same rule." };

write("api/frameworks.json", {
  count: frameworks.length,
  maxScore: MAX,
  frameworks: frameworks.map((f) => ({
    id: f.id,
    name: f.name,
    shortName: f.shortName,
    version: f.version,
    versionNotes: f.versionNotes,
    rank: f.rank,
    agenticRank: f.agenticRank,
    overallRank: f.overallRank,
    fcpScore: f.fcpScore,
    otherScore: f.otherScore,
    agenticScore: f.agenticScore,
    total: f.total,
    completeness: f.completeness,
    labelCounts: tallyOf(cells.filter((c) => c.frameworkId === f.id)),
    homepage: f.links.homepage,
    package: { name: f.links.package.name, url: f.links.package.url },
    performanceGuide: { url: f.links.performanceGuide.url, title: f.links.performanceGuide.title },
    issues: f.links.issues,
    demo: { booksSupported: f.booksSupported, app: f.app, repo: f.repo, deployments: f.deployments },
    url: fwUrl(f.id),
    markdownUrl: `${fwUrl(f.id)}.md`,
  })),
});

write("api/features.json", {
  count: features.length,
  groups: Object.entries(GROUPS).map(([id, name]) => ({ id, name, maxScore: MAX[id] })),
  features: features.map((f) => ({
    id: f.id,
    number: f.number,
    name: f.name,
    shortName: f.shortName,
    group: f.group,
    summary: f.summary,
    labelCounts: tallyOf(cells.filter((c) => c.featureId === f.id)),
    url: featUrl(f.id),
    markdownUrl: `${featUrl(f.id)}.md`,
  })),
});

write("api/matrix.json", {
  frameworks: frameworks.map((f) => f.id),
  features: features.map((f) => f.id),
  labels: labelsJson,
  scoring,
  cells: cells.map((c) => ({
    frameworkId: c.frameworkId,
    featureId: c.featureId,
    label: c.label,
    points: c.points,
    summary: firstPara(c.bodyHtml),
    sources: sources(c.bodyHtml),
    url: cellUrl(c),
  })),
});

write("api/dependencies.json", deps);

write("api/benchmark.json", {
  run: run && {
    date: run.date,
    startedAt: run.startedAt,
    finishedAt: run.finishedAt,
    tool: run.tool,
    strategy: run.strategy,
    runsPerTarget: run.runsPerTarget,
    aborted: run.aborted,
    paths: run.paths,
    hosts: run.hosts,
  },
  units: {
    perf: "Lighthouse Performance score, 0-100",
    fcp: "First Contentful Paint, ms. Lighthouse's estimate for simulated Slow 4G",
    fcpObs: "First Contentful Paint in the real, unthrottled load the estimate is built from, ms",
    lcp: "Largest Contentful Paint, ms",
    lcpObs: "Largest Contentful Paint in the real, unthrottled load, ms",
    tbt: "Total Blocking Time, ms",
    si: "Speed Index, ms",
    cls: "Cumulative Layout Shift, unitless",
    doc: "Document request time, ms",
  },
  builds: run ? run.builds.map((b) => ({ frameworkId: b.frameworkId, branch: b.branch, build: buildName(b), path: b.path, hosts: b.hosts, perf: b.perf, fcp: b.fcp, fcpObs: b.fcpObs ?? null, lcp: b.lcp, lcpObs: b.lcpObs ?? null, tbt: b.tbt, si: b.si, cls: b.cls, doc: b.doc })) : [],
  targets: run ? run.targets.map((t) => ({ frameworkId: t.frameworkId, app: t.app, branch: t.branch, build: buildName(t), host: t.host, path: t.path, url: t.url, median: t.median, runs: t.runs, usedRuns: t.usedRuns, coldSuspect: t.coldSuspect, error: t.error, ...(t.measuredAt ? { measuredAt: t.measuredAt } : {}) })) : [],
  history: benchmark.history.map((h) => ({ date: h.date, targets: h.targets, withData: h.withData })),
});

write("api/fcp-bands.json", {
  bands: measured.bands.map((b) => ({ id: b.id, name: b.name, minSeconds: b.min, maxSeconds: b.max, shape: b.shape })),
  pairs: fcpPairs.map((p) => ({ frameworkId: p.frameworkId, naiveSeconds: p.naive, optimizedSeconds: p.optimized, naiveBand: bandOf(p.naive)?.id ?? null, optimizedBand: bandOf(p.optimized)?.id ?? null })),
  runDate: run?.date ?? null,
  runs: measured.runs.map((r) => ({ date: r.date, title: r.title, samples: r.samples })),
  url: abs("/measured"),
  markdownUrl: abs("/measured.md"),
});

const ID = "string. Stable slug.";
write("api/index.json", {
  name: site.name,
  description: summary,
  url: ORIGIN,
  repository: site.repo,
  stability: "Field names and ids listed here are stable. New fields may be added. Every file is static, rebuilt on each deploy, and served with Access-Control-Allow-Origin: *.",
  counts: { frameworks: frameworks.length, features: features.length, cells: cells.length },
  benchmarkDate: run?.date ?? null,
  labels: labelsJson,
  scoring,
  endpoints: [
    {
      url: abs("/api/frameworks.json"),
      description: `The ${frameworks.length} meta-frameworks with version checked, scores, rank, vendor links and Books demo deployments.`,
      schema: {
        count: "number",
        maxScore: "{ fcp, other, agentic, total }: the highest possible scores",
        "frameworks[]": {
          id: ID,
          name: "string",
          shortName: "string",
          version: "string. The version the labels describe.",
          versionNotes: "string. May be empty.",
          rank: "number. Performance rank by total. 1 is best; equal scores share a rank and the next score takes the next rank (1, 1, 2).",
          agenticRank: "number. Rank by agenticScore, same rule as rank.",
          overallRank: "number. Rank by total + agenticScore, same rule as rank.",
          fcpScore: `number, 0-${MAX.fcp}. Points on first-paint levers.`,
          otherScore: `number, 0-${MAX.other}. Points on other features.`,
          agenticScore: `number, 0-${MAX.agentic}. Points on agentic and SEO features. Scored separately and left out of total, completeness and rank.`,
          total: `number, 0-${MAX.total}`,
          completeness: "number. Whole percent of the maximum total.",
          labelCounts: "{ first-party, experimental, third-party, skill, manual }: cells per label",
          homepage: "string. URL of the framework's homepage.",
          package: "{ name, url }: the main package and its npmx.dev page (jsr.io when the package is not on npm)",
          performanceGuide: "{ url, title }: the vendor's performance guide, or closest official page when none exists",
          issues: "string. URL of the issue tracker.",
          demo: "{ booksSupported (false = the framework blocks Vercel, Netlify and Cloudflare, so the Books comparison is not applicable), app (null without a port), repo, deployments[]: { branch, note, urls: { vercel?, netlify?, cloudflare? } } }",
          url: "string. HTML page.",
          markdownUrl: "string. Markdown version of the page.",
        },
      },
    },
    {
      url: abs("/api/features.json"),
      description: `The ${features.length} features with group, one-sentence summary and label counts.`,
      schema: {
        count: "number",
        "groups[]": "{ id: 'fcp' | 'other' | 'agentic', name, maxScore }",
        "features[]": {
          id: ID,
          number: "number. Position in the matrix, from 1.",
          name: "string",
          shortName: "string",
          group: "'fcp' (first-paint levers) | 'other' | 'agentic' (agentic and SEO, scored separately)",
          summary: "string. One plain-text sentence.",
          labelCounts: "{ first-party, experimental, third-party, skill, manual }: frameworks per label",
          url: "string. HTML page.",
          markdownUrl: "string. Markdown version of the page.",
        },
      },
    },
    {
      url: abs("/api/matrix.json"),
      description: `All ${cells.length} framework × feature cells with label, points, a one-paragraph summary and the vendor documentation each label cites.`,
      schema: {
        frameworks: "string[]. Framework ids in source column order.",
        features: "string[]. Feature ids in matrix order.",
        "labels[]": "{ id, text, points, description }",
        scoring: "{ pointsPerFeature, maxScore, completeness, ranking }",
        "cells[]": {
          frameworkId: "string. An id from /api/frameworks.json.",
          featureId: "string. An id from /api/features.json.",
          label: "'first-party' | 'experimental' | 'third-party' | 'skill' | 'manual'",
          points: "0 | 1 | 2",
          summary: "string. Markdown. The first paragraph of the how-to for this cell.",
          "sources[]": "{ url, text }: every external link in the cell's how-to, in order. The first is usually the vendor page the label rests on.",
          url: "string. The cell's section on the feature page.",
        },
      },
    },
    {
      url: abs("/api/benchmark.json"),
      description: "The latest PageSpeed Insights dataset of the Books demo ports: medians per target (deployment and page) and averages per build.",
      schema: {
        run: "{ date, startedAt, finishedAt, tool, strategy, runsPerTarget, aborted, paths[], hosts[] } | null when no run is published",
        units: "object. Unit of each metric key.",
        "builds[]": "{ frameworkId, branch, build, path, hosts[], perf, fcp, fcpObs, lcp, lcpObs, tbt, si, cls, doc }: the average of the hosts' medians. Any metric can be null.",
        "targets[]": "{ frameworkId, app, branch, build, host, path, url, median: { perf, fcp, fcpObs?, lcp, lcpObs?, tbt, si, tti, cls, doc } | null, runs, usedRuns, coldSuspect, error, measuredAt? (ISO time this target was measured; targets can differ after a one-framework re-run) }: one deployment and page",
        "history[]": "{ date, targets, withData }: every run, oldest first",
      },
    },
    {
      url: abs("/api/dependencies.json"),
      description: "Dependency counts of each Books port, default and optimized build, split as in e18e's framework-performance tracker, plus what the optimization adds.",
      schema: {
        generatedAt: "string. Date the lockfiles were counted.",
        unscanned: "string[]. Installed name@version entries whose published files could not be listed, so their compiled dependencies are not counted.",
        "ports[]": "{ frameworkId, app, baseline, optimized, optimization }: one per Books port. baseline is the main branch, optimized the optimized branch.",
        "ports[].baseline / optimized": "{ commit, lockfile, app, core, firstParty, host, thirdParty, compiled, dependencies[] }: one build",
        app: "{ prod, dev, transitive: { prod, all }, duplicates }: direct dependencies, packages the lockfile resolves under them, and names installed at more than one version",
        core: "{ package, version, prod, dev, transitive, compiled } | null: the framework's main package. prod and dev are its own declared dependencies (null when unknown, as for Fresh on jsr). transitive: packages under it. compiled: packages vendored in its published files.",
        firstParty: "{ prod, dev, transitive, duplicates }: the framework team's packages the app installs directly (prod, dev), the packages under them, and duplicates among them",
        host: "{ prod, dev }: direct host SDKs (for example @netlify/blobs)",
        thirdParty: "{ prod, dev }: every other direct dependency. React, Vue, Preact and rxjs count here.",
        compiled: "{ prod, all, carriers[]: { package, count } }: compiled or vendored packages across the installed graph, under production dependencies and under all, and the packages that hold the most",
        "dependencies[]": "{ name, version, scope: 'prod' | 'dev', category: 'first-party' | 'host' | 'third-party' }: every direct dependency",
        optimization: "{ added[], removed[], firstPartyAdded: { prod, dev }, outsideAdded: { prod, dev }, outsideInstalled, adjusted: { prod, dev } }. added and removed are dependency entries (optimized vs baseline). firstPartyAdded is not counted against the framework. outsideAdded (host and third-party) is. outsideInstalled is how many packages only the outside add-ons install. adjusted is the optimized build's direct dependencies minus firstPartyAdded.",
      },
    },
    {
      url: abs("/api/fcp-bands.json"),
      description: `The ${measured.bands.length} FCP bands, where each paired port's default and optimized builds land, and the earlier September 2026 Lighthouse runs.`,
      schema: {
        "bands[]": "{ id, name, minSeconds, maxSeconds, shape }",
        "pairs[]": "{ frameworkId, naiveSeconds, optimizedSeconds, naiveBand, optimizedBand }: home-page FCP from the latest benchmark dataset, median across hosts. naiveSeconds is the default build (branch main). Bands are band ids, or null for gap values.",
        runDate: "string | null. Date of the benchmark run behind pairs[].",
        "runs[]": "Earlier single Lighthouse runs, read from screenshots. { date, title, samples[]: { frameworkId, rowLabel, build, fcp: { vercel, netlify, cloudflare } in seconds or null } }",
        url: "string",
        markdownUrl: "string",
      },
    },
  ],
  text: {
    llmsTxt: abs("/llms.txt"),
    llmsFullTxt: abs("/llms-full.txt"),
    sitemap: abs("/sitemap.xml"),
    markdownPages: "Add .md to a page URL: /index.md, /frameworks/<id>.md, /features/<id>.md, /methodology.md, /measured.md, /benchmark.md, /dependencies.md",
  },
});

// --- llms.txt --------------------------------------------------------------

write(
  "llms.txt",
  [
    `# ${site.name}`,
    `> ${summary}`,
    `Every page below is markdown, and the HTML version is at the same URL without \`.md\`. Ids are stable. [llms-full.txt](${abs("/llms-full.txt")}) has everything in one file.`,
    "## Pages",
    [
      `- [Matrix and ranking](${abs("/index.md")}): every label, plus the ranking of all ${frameworks.length} meta-frameworks`,
      `- [Methodology](${abs("/methodology.md")}): label rules, scoring, feature tests, ranking, and versions checked`,
      `- [FCP bands](${abs("/measured.md")}): why First Contentful Paint clusters into ${measured.bands.length} bands, default vs optimized for ports with two builds`,
      `- [Benchmark](${abs("/benchmark.md")}): ${run ? `PageSpeed Insights medians from the run of ${run.date}` : "PageSpeed Insights medians"}`,
      `- [Dependencies](${abs("/dependencies.md")}): packages each Books port installs, default and optimized build, split into core, first-party and whole app`,
      `- [Compare](${abs("/compare")}): interactive side-by-side view of 2 to 4 frameworks (HTML only)`,
    ].join("\n"),
    "## Frameworks",
    ranked.map((f) => `- [${f.name}](${fwUrl(f.id)}.md): ${f.total}/${MAX.total} points, rank ${f.rank}. Version checked: ${f.version}`).join("\n"),
    "## Features",
    features.map((f) => `- [${f.name}](${featUrl(f.id)}.md): ${plain(f.summary)}`).join("\n"),
    "## Data",
    [
      `- [Catalog](${abs("/api/index.json")}): lists every JSON file with a description of its fields`,
      `- [Frameworks](${abs("/api/frameworks.json")}): versions, scores, ranks, vendor links, demo deployments`,
      `- [Features](${abs("/api/features.json")}): groups, summaries, label counts`,
      `- [Matrix](${abs("/api/matrix.json")}): all ${cells.length} cells with label, points and source URLs`,
      `- [Benchmark](${abs("/api/benchmark.json")}): medians per target and per build`,
      `- [FCP bands](${abs("/api/fcp-bands.json")}): band ranges and where each paired port's default and optimized builds land`,
      `- [Dependencies](${abs("/api/dependencies.json")}): dependency counts per port, default and optimized build`,
    ].join("\n"),
    "## Optional",
    [
      `- [Full text](${abs("/llms-full.txt")}): the matrix with a source link per cell, FCP bands, benchmark medians, dependency counts and methodology in one file`,
      `- [Sitemap](${abs("/sitemap.xml")}): every HTML page`,
      `- [Site source](${site.repo}): the Pracht app and the data scripts`,
      `- [Comparison source](${site.sourceRepo}): the markdown the labels are parsed from, and the Books demo ports`,
    ].join("\n"),
  ].join("\n\n"),
);

// --- llms-full.txt ---------------------------------------------------------

const srcLinks = (c) =>
  sources(c.bodyHtml)
    .slice(0, 3)
    .map((s) => `[${s.text.replace(/[[\]]/g, "")}](${s.url})`)
    .join(", ");

write(
  "llms-full.txt",
  [
    `# ${site.name}: full text`,
    `> ${summary}`,
    `Index: ${abs("/llms.txt")} · JSON: ${abs("/api/index.json")}`,
    "## Methodology",
    methodologyRules(),
    "### Versions checked",
    tableMd(
      ["Framework", "Version"],
      frameworks.map((f) => [f.name, f.version]),
    ),
    "## Ranking",
    rankingMd(),
    "## Matrix",
    `### ${GROUPS.fcp}`,
    matrixMd("fcp", false),
    `### ${GROUPS.other}`,
    matrixMd("other", false),
    `### ${GROUPS.agentic} (separate score, not in the performance ranking)`,
    matrixMd("agentic", false),
    "## Every cell, with sources",
    "One line per framework × feature: the label, the first paragraph of the how-to, and up to three of the links it cites. The full page linked under each feature heading has the complete how-to and the code.",
    ...features.flatMap((f) => [
      `### ${f.number}. ${f.name}`,
      `${plain(f.summary)} Full page: ${featUrl(f.id)}.md`,
      frameworks
        .map((fw) => {
          const c = cellOf(fw.id, f.id);
          return `- **${fw.name}**: ${labelText(c.label)}. ${firstPara(c.bodyHtml)} Sources: ${srcLinks(c)}`;
        })
        .join("\n"),
    ]),
    "## FCP bands",
    fcpSummary(),
    md(measured.oneSentenceHtml),
    `Full page: ${abs("/measured.md")}`,
    `## Benchmark${run ? `, run of ${run.date}` : ""}`,
    benchmarkBody("###"),
    `Per-host medians: ${abs("/api/benchmark.json")}`,
    "## Dependencies",
    dependenciesBody("###"),
    `Full data: ${abs("/api/dependencies.json")}`,
  ].join("\n\n"),
);

// --- sitemap.xml -----------------------------------------------------------

const routes = ["/", ...features.map((f) => `/features/${f.id}`), ...frameworks.map((f) => `/frameworks/${f.id}`), "/compare", "/measured", "/benchmark", "/dependencies", "/methodology"];
write(
  "sitemap.xml",
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${routes.map((r) => `  <url><loc>${abs(r)}</loc></url>`).join("\n")}\n</urlset>`,
);

console.log(`build-agent-files: wrote ${written.length} files to public/ (${ORIGIN})`);
