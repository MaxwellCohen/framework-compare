import type { HeadArgs, RouteComponentProps } from "@pracht/core";
import { Callout, Container, ExternalLink, FrameworkName, NavLink, PageHeader, Section, Tag } from "../components/index.ts";
import type { BuildTableRow } from "../components/benchmark/BuildTable.tsx";
import { HostTable, type HostTableGroup } from "../components/benchmark/HostTable.tsx";
import { FieldTable, type FieldTableGroup } from "../components/benchmark/FieldTable.tsx";
import { MetricGuide } from "../components/benchmark/MetricGuide.tsx";
import { rangeDomain } from "../components/benchmark/RangeChart.tsx";
import { LaneChart, type LaneGroup } from "../components/measured/LaneChart.tsx";
import { StatusKey } from "../components/benchmark/parts.tsx";
import { COLD_DOC_MS, hostName, listText, longDate, pathName } from "../components/benchmark/format.ts";
import { ANCHOR, JumpNav, RunLegend } from "../components/measured/parts.tsx";
import BenchTable from "../islands/BenchTable.tsx";
import type { FrameworkId } from "../data/types.ts";
import { href } from "../pracht-routes.ts";
import { markdownAlternate, pageLd } from "../agents.ts";


/** One change the optimized build makes; `framework` when it uses something the framework ships. */
interface Change {
  label: string;
  feature: string;
  framework: boolean;
}

const CHIP = "inline-block rounded-xs border px-1 leading-4 whitespace-nowrap";
const chipClass = (framework: boolean) =>
  framework ? `${CHIP} border-ink font-semibold text-ink` : `${CHIP} border-dashed border-rule text-ink-3`;

/** "LCP −2.8 s", or null when either build has no value or nothing changed. */
function saved(metric: string, v: { from: number | null; to: number | null }): string | null {
  if (v.from == null || v.to == null) return null;
  const d = v.from - v.to;
  if (Math.abs(d) < 0.05) return `${metric} about the same`;
  return `${metric} ${d > 0 ? "−" : "+"}${Math.abs(d).toFixed(1)} s`;
}

/**
 * Everything the page prints from the latest bench run, already grouped and
 * sorted. `latest` is null when no run has been imported.
 */
export async function loader() {
  const { benchmark, frameworks, benchBuildName, benchBranchRank, benchHostRank: hostRank, benchPathRank, BENCH_HOME_PATH, hasPort } =
    await import("../data/index.ts");
  const history = benchmark.history.map((h) => ({ date: h.date, dateText: longDate(h.date), targets: h.targets, withData: h.withData }));
  const run = benchmark.latest;
  const changes: Record<string, Change[]> = (await import("../../content/optimizations.json")).default as never;
  if (!run) return { latest: null, history, frameworkCount: frameworks.filter(hasPort).length, noPort: [] };

  const fwById = new Map(frameworks.map((f) => [f.id, f]));
  const fwOrder = (id: FrameworkId) => fwById.get(id)?.order ?? 999;
  const fwName = (id: FrameworkId) => fwById.get(id)?.name ?? id;
  const hosts = [...run.hosts].sort((a, b) => hostRank(a) - hostRank(b));
  const paths = [...run.paths].sort((a, b) => benchPathRank(a) - benchPathRank(b));
  const hostNote = (hs: string[]) =>
    hs.length >= hosts.length ? undefined : hs.length === 1 ? `${hostName(hs[0])} only` : listText(hs.map(hostName));

  // Main chart: the book list, one group per framework. Each lane runs from the
  // baseline build (framework defaults) to the fastest optimized build, for FCP
  // and LCP. Groups sort by the optimized LCP, fastest first.
  const home = run.builds.filter((b) => b.path === BENCH_HOME_PATH);
  const homeIds = [...new Set(home.map((b) => b.frameworkId))];
  const gains = homeIds
    .map((id) => {
      const f = fwById.get(id);
      const builds = home.filter((b) => b.frameworkId === id);
      const base = builds.find((b) => benchBuildName(b.branch) === "default");
      const opt = builds
        .filter((b) => b !== base && b.lcp != null)
        .sort((a, b) => a.lcp! - b.lcp! || benchBranchRank(a.branch) - benchBranchRank(b.branch))[0];
      return {
        key: id,
        framework: { id, name: f?.name ?? id, shortName: f?.shortName ?? id },
        build: opt ? benchBuildName(opt.branch) : null,
        changes: changes[id] ?? [],
        hosts: opt ? hostNote(opt.hosts) : undefined,
        fcp: { from: base?.fcp != null ? base.fcp / 1000 : null, to: opt?.fcp != null ? opt.fcp / 1000 : null },
        lcp: { from: base?.lcp != null ? base.lcp / 1000 : null, to: opt?.lcp != null ? opt.lcp / 1000 : null },
      };
    })
    .filter((g) => g.lcp.to != null)
    .sort((a, b) => a.lcp.to! - b.lcp.to! || (a.fcp.to ?? 99) - (b.fcp.to ?? 99) || fwOrder(a.key) - fwOrder(b.key));
  const chartMax = Math.max(0, ...gains.flatMap((g) => [g.fcp.from ?? 0, g.lcp.from ?? 0, g.lcp.to ?? 0]));

  // Builds table: every framework × build × path.
  const tableRows: BuildTableRow[] = run.builds.map((b) => ({
    key: `${b.frameworkId}|${b.branch}|${b.path}`,
    frameworkId: b.frameworkId,
    framework: fwName(b.frameworkId),
    href: fwById.has(b.frameworkId) ? href("framework", { params: { id: b.frameworkId } }) : null,
    build: benchBuildName(b.branch),
    branch: b.branch,
    buildRank: benchBranchRank(b.branch),
    path: b.path,
    perf: b.perf,
    fcp: b.fcp,
    fcpObs: b.fcpObs ?? null,
    lcp: b.lcp,
    tbt: b.tbt,
    cls: b.cls,
    si: b.si,
    tti: b.tti ?? null,
    doc: b.doc,
    hosts: [...b.hosts].sort((x, y) => hostRank(x) - hostRank(y)),
  }));

  // Per-host table: every target, grouped by framework.
  const targetIds = [...new Set(run.targets.map((t) => t.frameworkId))].sort((a, b) => fwOrder(a) - fwOrder(b));
  const hostGroups: HostTableGroup[] = targetIds.map((id) => ({
    key: id,
    name: fwName(id),
    rows: run.targets
      .filter((t) => t.frameworkId === id)
      .sort(
        (a, b) =>
          benchBranchRank(a.branch) - benchBranchRank(b.branch) ||
          a.branch.localeCompare(b.branch) ||
          benchPathRank(a.path) - benchPathRank(b.path) ||
          hostRank(a.host) - hostRank(b.host),
      )
      .map((t) => ({
        key: `${t.branch}|${t.path}|${t.host}`,
        build: benchBuildName(t.branch),
        branch: t.branch,
        path: t.path,
        host: t.host,
        url: t.url,
        median: t.median,
        runs: t.runs,
        usedRuns: t.usedRuns,
        coldSuspect: t.coldSuspect,
        error: t.error,
      })),
  }));

  // CrUX field data: only targets PSI returned page-level data for.
  const fieldGroups: FieldTableGroup[] = hostGroups
    .map((g) => ({
      key: g.key,
      name: g.name,
      rows: run.targets
        .filter((t) => t.frameworkId === g.key && t.field)
        .sort(
          (a, b) =>
            benchBranchRank(a.branch) - benchBranchRank(b.branch) ||
            benchPathRank(a.path) - benchPathRank(b.path) ||
            hostRank(a.host) - hostRank(b.host),
        )
        .map((t) => ({
          key: `${t.branch}|${t.path}|${t.host}`,
          build: benchBuildName(t.branch),
          branch: t.branch,
          path: t.path,
          host: t.host,
          url: t.url,
          field: t.field!,
        })),
    }))
    .filter((g) => g.rows.length);

  const withDataIds = new Set(run.targets.filter((t) => t.median).map((t) => t.frameworkId));
  const slimFw = (f: (typeof frameworks)[number]) => ({ id: f.id, name: f.name, shortName: f.shortName });
  const noPort = frameworks.filter((f) => !hasPort(f) && f.booksSupported).sort((a, b) => a.order - b.order).map(slimFw);
  const missing = frameworks
    .filter((f) => hasPort(f) && !withDataIds.has(f.id))
    .sort((a, b) => a.order - b.order)
    .map(slimFw);

  return {
    frameworkCount: frameworks.filter(hasPort).length,
    noPort,
    history,
    latest: {
      date: run.date,
      dateText: longDate(run.date),
      firstDate: run.startedAt?.slice(0, 10),
      tool: run.tool,
      strategy: run.strategy,
      runsPerTarget: run.runsPerTarget,
      psiRequests: run.psiRequests,
      aborted: run.aborted,
      hosts,
      paths,
      homePath: BENCH_HOME_PATH,
      targetCount: run.targets.length,
      withData: run.targets.filter((t) => t.median).length,
      errors: run.targets.filter((t) => t.error).length,
      coldSuspect: run.targets.filter((t) => t.coldSuspect).length,
      frameworksWithData: withDataIds.size,
      missing,
      buildCount: run.builds.length,
      gains,
      chartMax,
      tableRows,
      hostGroups,
      fieldGroups,
      fieldCount: fieldGroups.reduce((n, g) => n + g.rows.length, 0),
    },
  };
}

export function head({ data }: HeadArgs<typeof loader>) {
  const l = data.latest;
  const title = l ? `Books port benchmark through ${l.dateText} · Framework Compare` : "Benchmark · Framework Compare";
  const description = l
    ? `We measured the Books ports with PageSpeed Insights through ${l.dateText}. We have mobile Lighthouse medians for ${l.withData} of ${l.targetCount} targets, where a target is one build on one host and one page.`
    : "How to run a PageSpeed Insights benchmark of the Books ports and import it onto this page.";
  return {
    title,
    meta: [{ name: "description", content: description }],
    link: [markdownAlternate("/benchmark")],
    script: [pageLd("WebPage", "/benchmark", title, description)],
  };
}

type Latest = NonNullable<Awaited<ReturnType<typeof loader>>["latest"]>;

function Reproduce({ history }: { history: { date: string; dateText: string; targets: number; withData: number }[] }) {
  const code = "num block overflow-x-auto rounded-sm border border-rule bg-sunken px-3 py-2 text-xs text-ink whitespace-pre";
  return (
    <div class="grid gap-x-10 gap-y-6 lg:grid-cols-[minmax(0,44rem)_minmax(0,1fr)]">
      <div class="grid gap-4 text-ink-2">
        <p>
          To run the benchmark, copy{" "}
          <code class="num text-sm">bench/.env.example</code> to <code class="num text-sm">bench/.env</code> and set{" "}
          <code class="num text-sm">PSI_API_KEY</code> to your PageSpeed Insights API key, or set <code class="num text-sm">PSI_GCP_PROJECT</code> so gcloud can fetch a key.
          Run the commands from the site directory.
        </p>
        <div>
          <p class="eyebrow mb-1">Run and import automatically</p>
          <code class={code}>npm run bench</code>
        </div>
        <div>
          <p class="eyebrow mb-1">Run with custom options</p>
          <code class={code}>{"node bench/cwv-bench.mjs --help\nnpm run bench -- --hosts vercel --runs 3"}</code>
        </div>
        <p>
          <code class="num text-sm">npm run bench:import</code> reads the newest run under <code class="num text-sm">bench/results</code> unless you pass a run folder.
          It writes{" "}
          <code class="num text-sm">content/benchmarks/&lt;date&gt;.json</code> and rebuilds the data for this page.
          With --merge, the import updates the targets from the new run and keeps earlier results for other deployments that are still listed.
          Without --merge, the dated file contains that run alone. npm run bench enables --merge when you filter the run or it skips unchanged deployments.
        </p>
      </div>
      <div class="grid content-start gap-4">
        <div>
          <p class="eyebrow mb-2">Runs on file</p>
          {history.length ? (
            <ul class="grid gap-1 text-sm">
              {[...history].reverse().map((h) => (
                <li key={h.date} class="flex flex-wrap gap-x-3">
                  <time dateTime={h.date} class="num text-ink">
                    {h.dateText}
                  </time>
                  <span class="num text-ink-3">
                    {h.withData} of {h.targets} targets with data
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p class="text-sm text-ink-3">None yet.</p>
          )}
        </div>
        <p class="text-sm text-ink-2">
          The{" "}
          <NavLink to={{ route: "measured" }} class="link">
            FCP bands
          </NavLink>{" "}
          page groups the latest FCP results and shows which delays can move a build between bands. We use the September 2026 runs for its Baseline band.
        </p>
      </div>
    </div>
  );
}

export function Component({ data }: RouteComponentProps<typeof loader>) {
  const l = data.latest;

  if (!l) {
    return (
      <>
        <PageHeader
          eyebrow="Lab measurements"
          title="Benchmark"
          lede="Run PageSpeed Insights against the Books ports and import the results to see them here."
        />
        <Container class="py-6">
          <Callout kind="note" title="No benchmark data">
            <p>
              The September 2026 runs are still on the{" "}
              <NavLink to={{ route: "measured" }}>FCP bands</NavLink> page.
            </p>
          </Callout>
        </Container>
      <Section id="reproduce" title="How to run it" class="border-t border-rule">
          <Reproduce history={data.history} />
        </Section>
      </>
    );
  }

  const runsText = `${l.runsPerTarget} measured ${l.runsPerTarget === 1 ? "run" : "runs"}`;
  const pathText = listText(l.paths.map((p) => `${pathName(p).toLowerCase()} (${p})`));
  const domain = rangeDomain(l.chartMax ? l.chartMax * 1000 : null);

  return (
    <>
      <PageHeader
        eyebrow="Lab measurements"
        title="Benchmark"
        lede={
          <>
            We measured the Books ports with PageSpeed Insights through {l.dateText}, and when we merge a run we keep earlier results for skipped targets whose deployments are still listed.
            Each target is one build on one host and one page ({pathText}). After a warm-up we plan {runsText} per target and report the median. We flag a run as possibly cold
            when its document request takes more than {COLD_DOC_MS} ms, and leave flagged runs out of the median when the target has others. For each build and page, one figure averages the host medians.
          </>
        }
        meta={
          <>
            <Tag>{l.tool}</Tag>
            <Tag>{l.strategy === "mobile" ? "Mobile emulation" : l.strategy}</Tag>
            <Tag>Lab data</Tag>
            <Tag>
              {l.firstDate && l.firstDate !== l.date && `${l.firstDate} to `}
              <time dateTime={l.date}>{l.date}</time>
            </Tag>
          </>
        }
      />

      {(l.aborted || l.errors > 0 || l.coldSuspect > 0 || l.missing.length > 0 || data.noPort.length > 0) && (
        <Container class="py-6">
          <Callout kind="caveat" title={`Coverage: ${l.withData} of ${l.targetCount} targets`}>
            {l.aborted && <p class="font-semibold text-ink">We included the results from a run that stopped early.</p>}
            <p>
              We have results for {l.frameworksWithData} of {data.frameworkCount} frameworks with a Books port.
              {l.errors > 0 && ` ${l.errors} ${l.errors === 1 ? "target" : "targets"} failed.`}
              {l.coldSuspect > 0 &&
                ` ${l.coldSuspect} ${l.coldSuspect === 1 ? "target had" : "targets had"} every run flagged, so ${l.coldSuspect === 1 ? "its median uses" : "their medians use"} all runs.`}
            </p>
            {l.missing.length > 0 && (
              <p>
                No results yet for{" "}
                {l.missing.map((f, i) => (
                  <>
                    {i > 0 && ", "}
                    <FrameworkName framework={f} />
                  </>
                ))}
                .
              </p>
            )}
            {data.noPort.length > 0 && (
              <p>
                No Books port yet for{" "}
                {data.noPort.map((f, i) => (
                  <>
                    {i > 0 && ", "}
                    <FrameworkName framework={f} />
                  </>
                ))}
                .
              </p>
            )}
          </Callout>
        </Container>
      )}

      <JumpNav
        route="benchmark"
        items={[
          { hash: "ranking", label: "Optimizations" },
          { hash: "builds", label: "All builds" },
          { hash: "hosts", label: "By host" },
          ...(l.fieldCount ? [{ hash: "field", label: "Field data" }] : []),
          { hash: "metrics", label: "Metrics" },
          { hash: "reproduce", label: "Run it" },
        ]}
      />

      <Section
        id="ranking"
        title="Default and optimized builds on the book list"
        class={ANCHOR}
        intro={
          <>
            We ordered the optimized builds of the {pathName(l.homePath).toLowerCase()} page ({l.homePath}) from fastest to slowest Largest Contentful Paint (LCP), the time until the largest image, text block or video in the viewport appears.
            We also show First Contentful Paint (FCP), the time until the first text or image appears. Where we measured a default build, you can compare both timings with the optimized build.
            Each tag links to a feature the optimized build used. A solid border marks an API or package the framework ships, and a dashed border marks hand-written code or an external library. The tags show what we used in the port, while the matrix labels come from the framework docs.
          </>
        }
      >
        {l.gains.length ? (
          <div class="max-w-[64rem]">
            <LaneChart
              groups={l.gains.map(
                (g): LaneGroup => ({
                  key: g.key,
                  label: <FrameworkName framework={g.framework} />,
                  note: (
                    <>
                      {[
                        g.fcp.from != null && g.fcp.from < 1 ? "default FCP under 1 s" : saved("FCP", g.fcp),
                        saved("LCP", g.lcp),
                        g.build && g.build !== "optimized" ? `${g.build} build` : null,
                        g.hosts,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                      {g.changes.length > 0 && (
                        <ul class="mt-1 flex max-w-[18rem] flex-wrap gap-1 font-sans" aria-label="What the optimized build changes">
                          {g.changes.map((c) => (
                            <li key={c.label}>
                              <a
                                href={`${href("feature", { params: { id: c.feature } })}`}
                                class={chipClass(c.framework)}
                                title={c.framework ? "Uses an API or package the framework ships" : "Uses hand-written code or an external library"}
                              >
                                {c.label}
                              </a>
                            </li>
                          ))}
                        </ul>
                      )}
                    </>
                  ),
                  lanes: [
                    { key: "fcp", name: "FCP", series: 1, from: g.fcp.from, value: g.fcp.to },
                    { key: "lcp", name: "LCP", series: 2, from: g.lcp.from, value: g.lcp.to },
                  ],
                }),
              )}
              domain={[0, domain.max]}
              ticks={domain.ticks}
              digits={2}
              paired
              valueHeader="Default → optimized, s"
              legend={
                <div class="flex flex-wrap items-center gap-x-4 gap-y-1">
                  <RunLegend hosts={false} bands={false} builds={{ hollow: "default", filled: "optimized" }} />
                  <span class="flex items-center gap-1.5 text-xs text-ink-2">
                    <span class={chipClass(true)}>framework feature</span>
                    <span class={chipClass(false)}>hand-written or library</span>
                  </span>
                </div>
              }
              caption={
                <>
                  Timings are in seconds, and lower is better. We used mobile Lighthouse through PageSpeed Insights with simulated Slow 4G and a 4× CPU slowdown.
                  Results we kept from earlier benchmarks may use a different number of runs than the planned {runsText} per host.
                  We average the medians from up to {l.hosts.length} hosts for each value.
                  When a port has several optimized builds, we show the one with the lowest LCP as the filled marker.
                </>
              }
            />
          </div>
        ) : (
          <p class="text-ink-3">This run has no data for the book list page.</p>
        )}
      </Section>

      <Section
        id="builds"
        title="Every build and page"
        class={`border-t border-rule ${ANCHOR}`}
        intro={
          <>
            We show one row per build and page, with values averaged from the medians of up to {l.hosts.length} hosts listed in the Hosts column.
            Higher is better for Perf, Lighthouse's score out of 100. Lower is better for the other metrics. TBT and Doc are in milliseconds, and the other timings are in seconds.{" "}
            {l.tableRows.some((r) => r.fcpObs != null) && (
              <>
                Raw FCP records when content first appeared in the unthrottled load. You can compare it with Lighthouse's FCP estimate, which uses that same load to simulate throttling.{" "}
              </>
            )}
            Treat builds in the same{" "}
            <NavLink to={{ route: "measured", hash: "caveats" }} class="link">
              FCP band
            </NavLink>{" "}
            as tied on FCP because we treat differences within a band as noise in the Lighthouse estimate. Select a column heading to sort the table, or use Columns to change which metrics you see.{" "}
            <a href="#metrics" class="link">
              See metric definitions
            </a>
            .
          </>
        }
        actions={<StatusKey />}
      >
        <BenchTable
          rows={l.tableRows}
          paths={l.paths}
          hostCount={l.hosts.length}
          label="Benchmark results per framework, build and page, averaged across hosts"
          initial={{ key: "lcp", dir: "asc" }}
          client="visible"
        />
      </Section>

      <Section
        id="hosts"
        title="Per host"
        class={`border-t border-rule ${ANCHOR}`}
        intro={
          <>
            Each row shows the medians for one target, and the host name links to the deployment. Runs counts the unflagged runs out of every run we measured,
            and Doc is how long the document request took. If it exceeded {COLD_DOC_MS} ms on every run, we mark the target as cold suspect and use all its runs for the median.
          </>
        }
      >
        <HostTable groups={l.hostGroups} coldMs={COLD_DOC_MS} />
      </Section>

      {l.fieldCount > 0 && (
        <Section
          id="field"
          title="Field data from real visits"
          class={`border-t border-rule ${ANCHOR}`}
          intro={
            <>
              The Chrome UX Report (CrUX) reports actual Chrome visits to URLs that get enough traffic for a sample. The numbers here are 75th percentiles of those visits over a 28-day window.
              The lab medians above come from our test runs. {l.fieldCount} of {l.targetCount}{" "}
              {l.targetCount === 1 ? "target has" : "targets have"} page-level field data.
              When the report includes all three Core Web Vitals, LCP, INP, and CLS each have to be good at that percentile to pass (
              <ExternalLink href="https://web.dev/articles/vitals">web.dev</ExternalLink>).
            </>
          }
          actions={<StatusKey metrics={["lcp", "inp", "cls", "fcp", "ttfb"]} />}
        >
          <FieldTable groups={l.fieldGroups} />
        </Section>
      )}

      <Section
        id="metrics"
        title="What each metric means"
        class={`border-t border-rule ${ANCHOR}`}
        intro={
          <>
            We show each metric&apos;s &quot;good&quot; threshold when its source gives one. Follow the link to check what the number means and where the threshold comes from.
          </>
        }
      >
        <MetricGuide field={l.fieldCount > 0} />
      </Section>

      <Section id="reproduce" title="How to run it" class={`border-t border-rule ${ANCHOR}`}>
        <Reproduce history={data.history} />
        <p class="mt-6 text-sm text-ink-3">
          Google explains how it reports lab and field measurements and where the thresholds come from in{" "}
          <ExternalLink href="https://developers.google.com/speed/docs/insights/v5/about">About PageSpeed Insights</ExternalLink> and{" "}
          <ExternalLink href="https://web.dev/articles/vitals">Core Web Vitals thresholds</ExternalLink>.
        </p>
      </Section>
    </>
  );
}
