import type { HeadArgs, RouteComponentProps } from "@pracht/core";
import { Container, NavLink, PageHeader } from "../components/index.ts";
import {
  encodeLabel,
  MAX_PICK,
  MIN_PICK,
  type CompareBench,
  type CompareFeature,
  type CompareFramework,
} from "../components/compare/model.ts";
import type { HostTableRow } from "../components/benchmark/HostTable.tsx";
import { longDate } from "../components/benchmark/format.ts";
import CompareView from "../islands/CompareView.tsx";

/**
 * The compact matrix for the island: names, scores and one label code per cell
 * for every framework, plus feature names and one-line summaries. No `*Html`.
 */
export async function loader() {
  const { features, frameworksByRank, getCell, hasPort, benchmark, benchBranchRank, benchBuildName, benchHostRank, BENCH_HOME_PATH } =
    await import("../data/index.ts");
  const ranked = frameworksByRank();

  const frameworks: CompareFramework[] = ranked.map((f) => ({
    id: f.id,
    name: f.name,
    shortName: f.shortName,
    group: f.group,
    fcpScore: f.fcpScore,
    otherScore: f.otherScore,
    agenticScore: f.agenticScore,
    total: f.total,
    completeness: f.completeness,
    rank: f.rank,
    agenticRank: f.agenticRank,
    overallRank: f.overallRank,
    tied: ranked.some((o) => o.id !== f.id && o.rank === f.rank),
    hasPort: hasPort(f),
    booksSupported: f.booksSupported,
    labels: features.map((feature) => encodeLabel(getCell(f.id, feature.id).label)).join(""),
  }));

  const compareFeatures: CompareFeature[] = features.map((f) => ({
    id: f.id,
    number: f.number,
    name: f.name,
    shortName: f.shortName,
    group: f.group,
    summary: f.summary,
  }));

  // Latest benchmark, book list page only, so the island's props stay small.
  const run = benchmark.latest;
  let bench: CompareBench | null = null;
  if (run) {
    const rows: Partial<Record<string, HostTableRow[]>> = {};
    const targets = run.targets
      .filter((t) => t.path === BENCH_HOME_PATH)
      .sort(
        (a, b) =>
          benchBranchRank(a.branch) - benchBranchRank(b.branch) ||
          benchHostRank(a.host) - benchHostRank(b.host),
      );
    for (const t of targets) {
      (rows[t.frameworkId] ??= []).push({
        key: `${t.branch}|${t.host}`,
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
      });
    }
    bench = { date: run.date, dateText: longDate(run.date), path: BENCH_HOME_PATH, runsPerTarget: run.runsPerTarget, rows };
  }

  return {
    bench,
    frameworks,
    features: compareFeatures,
    // Default selection: the top three by rank.
    initial: ranked.slice(0, 3).map((f) => f.id),
  };
}

export function head({ data }: HeadArgs<typeof loader>) {
  const title = "Compare frameworks side by side · Framework Compare";
  const description = `Pick ${MIN_PICK} to ${MAX_PICK} of ${data.frameworks.length} meta-frameworks and compare their labels for ${data.features.length} speed, agentic and SEO features, including a list of the features where those labels differ.`;
  return {
    title,
    meta: [
      { name: "description", content: description },
      { property: "og:title", content: title },
      { property: "og:description", content: description },
    ],
  };
}

export function Component({ data }: RouteComponentProps<typeof loader>) {
  return (
    <>
      <PageHeader
        breadcrumbs={[{ label: "Matrix", to: { route: "home" } }, { label: "Compare" }]}
        title="Compare frameworks side by side"
        lede={
          <>
            Pick {MIN_PICK} to {MAX_PICK} frameworks and you get their scores, their columns of the capability matrix
            and the features where their labels differ. We took each label from the framework's own docs, and we measured
            page speed on the Books ports. The{" "}
            <NavLink to={{ route: "methodology" }} class="link">
              Methodology
            </NavLink>{" "}
            page shows how those labels turn into scores.
          </>
        }
      />
      <noscript>
        <Container class="pt-6">
          <p class="border-l-[3px] border-rule-strong bg-sunken px-4 py-3 text-ink-2">
            Without JavaScript you'll see the three highest-ranked frameworks and can't change the pick. The{" "}
            <NavLink to={{ route: "home", hash: "matrix" }} class="underline underline-offset-2">
              full matrix
            </NavLink>{" "}
            shows all {data.frameworks.length}.
          </p>
        </Container>
      </noscript>
      <CompareView frameworks={data.frameworks} features={data.features} initial={data.initial} bench={data.bench} />
    </>
  );
}
