import type { RouteComponentProps } from "@pracht/core";
import {
  Container,
  LabelBadge,
  LABEL_ORDER,
  LABELS,
  NavLink,
  PageHeader,
  Tag,
} from "../components/index.ts";
import site from "../data/site.json";
import {
  DocSection,
  RankingTable,
  Toc,
  VersionList,
} from "../components/methodology/parts.tsx";
import type { FeatureId } from "../data/types.ts";
import { markdownAlternate, pageLd } from "../agents.ts";

export async function loader() {
  const {
    capability,
    featureTests,
    frameworks,
    getFramework,
    hasPort,
    fcpPairs,
    MAX_SCORE,
  } = await import("../data/index.ts");
  const top = capability.ranking[0];
  const topFw = getFramework(top.frameworkId)!;
  const slim = (f: (typeof frameworks)[number]) => ({
    id: f.id,
    name: f.name,
    shortName: f.shortName,
    version: f.version,
    versionNotes: f.versionNotes,
  });

  const tie = capability.ranking.find((r, i) =>
    capability.ranking.some((o, j) => j !== i && o.rank === r.rank),
  );
  return {
    example: {
      name: topFw.name,
      id: topFw.id,
      fcpScore: top.fcpScore,
      otherScore: top.otherScore,
      total: top.total,
      completeness: top.completeness,
      cells: capability.features
        .filter((f) => f.group === "fcp")
        .map((f) => {
          const c = capability.cells.find(
            (c) => c.frameworkId === top.frameworkId && c.featureId === f.id,
          )!;
          return { id: f.id, name: f.name, label: c.label, points: c.points };
        }),
    },
    tie: tie
      ? {
          rank: tie.rank,
          total: tie.total,
          names: capability.ranking
            .filter((r) => r.rank === tie.rank)
            .map((r) => getFramework(r.frameworkId)!.name),
          next: capability.ranking.find((r) => r.rank > tie.rank)?.rank,
        }
      : null,
    ranking: capability.ranking.map((r) => {
      const f = getFramework(r.frameworkId)!;
      return {
        ...r,
        framework: { id: f.id, name: f.name, shortName: f.shortName },
        tied: capability.ranking.some(
          (o) => o.frameworkId !== r.frameworkId && o.rank === r.rank,
        ),
      };
    }),
    frameworks: frameworks.map(slim),
    noPort: frameworks.filter((f) => !hasPort(f) && f.booksSupported).map((f) => f.name),
    unsupported: frameworks.filter((f) => !f.booksSupported).map((f) => f.name),
    featureCount: capability.features.length,
    tests: {
      ports: featureTests.frameworks.length,
      results: featureTests.results.filter((r) => r.status !== "n/a").length,
      passed: featureTests.results.filter((r) => r.status === "pass").length,
      failed: featureTests.results
        .filter((r) => r.status === "fail")
        .map((r) => ({
          frameworkId: r.frameworkId,
          featureId: r.featureId,
          framework: getFramework(r.frameworkId)!.shortName,
          feature: capability.features.find((f) => f.id === r.featureId)!.name,
        })),
      dates: [
        ...new Set(featureTests.frameworks.map((r) => r.testedAt.slice(0, 10))),
      ].sort(),
    },
    fcpCount: capability.features.filter((f) => f.group === "fcp").length,
    otherCount: capability.features.filter((f) => f.group === "other").length,
    agenticCount: capability.features.filter((f) => f.group === "agentic").length,
    max: MAX_SCORE,
    measuredCount: fcpPairs().filter((p) => p.naive != null && p.optimized != null).length,
  };
}

export function head() {
  const title =
    "Methodology · Framework Compare";
  const description =
    "How we turn framework docs into labels and scores, and how we test individual features in the Books ports. The framework versions are listed at the end.";
  return {
    title,
    meta: [{ name: "description", content: description }],
    link: [markdownAlternate("/methodology")],
    script: [pageLd("WebPage", "/methodology", title, description)],
  };
}

/** What "pass" means for each feature test (the same rule in every port). */
const PASS_RULES: { id: FeatureId; name: string; pass: string }[] = [
  {
    id: "css-inlining",
    name: "CSS inlining",
    pass: "The route's HTML includes its CSS in a <style> tag, and no render-blocking stylesheet link loads that CSS.",
  },
  {
    id: "font-optimization",
    name: "Fonts",
    pass: "The page makes no requests to Google Fonts, @font-face sets font-display, and the page preloads the font or ships a size-adjusted fallback.",
  },
  {
    id: "image-pipeline",
    name: "Images",
    pass: "The <img> has width and height attributes and uses lazy loading when offscreen. Its srcset lists at least two widths whose URLs return AVIF or WebP.",
  },
  {
    id: "caching",
    name: "Caching",
    pass: "The route returns the same timestamp or counter while the cache entry is valid, and a new value after expiry or invalidation.",
  },
  {
    id: "route-prefetching",
    name: "Prefetching",
    pass: "Hovering a link or scrolling it into view requests the target route's code or data before the click.",
  },
  {
    id: "islands",
    name: "Islands",
    pass: "The interactive island works after hydration, and no JavaScript the page loads contains a marker string from the static component.",
  },
  {
    id: "render-modes",
    name: "Render modes",
    pass: "One route has HTML in the build output and returns the same timestamp on every request. Another renders per request or in the browser.",
  },
  {
    id: "reactivity",
    name: "Reactivity",
    pass: "Updating state changes the bound text while the component's render counter stays at 1.",
  },
  {
    id: "bundle-analysis",
    name: "Bundle analysis",
    pass: "The documented analyzer command or plugin writes a report file (HTML or JSON).",
  },
  {
    id: "third-party-scripts",
    name: "Scripts",
    pass: "A stand-in third-party script loads with the documented strategy without blocking HTML parsing in <head>, then sets its global or runs in a worker.",
  },
  {
    id: "multi-host-deployment",
    name: "Multi-host",
    pass: "The port builds for at least two host targets with the framework's adapters, and each build writes its expected output.",
  },
];

const TOC = [
  { hash: "about", label: "Labels and measured numbers" },
  { hash: "labels", label: "How to read the labels" },
  { hash: "feature-tests", label: "How we test labels" },
  { hash: "scoring", label: "How scoring works" },
  { hash: "ranking", label: "Completeness score and ranking" },
  { hash: "versions", label: "Versions checked" },
];

export function Component({ data }: RouteComponentProps<typeof loader>) {
  const total = data.frameworks.length;
  return (
    <>
      <PageHeader
        eyebrow="Reference"
        title="Methodology"
        lede={`Every rank on this site comes from the points below. We compare ${total} frameworks across ${data.featureCount} features, and each matrix cell links to the source for its label.`}
        meta={
          <>
            <Tag>From vendor documentation</Tag>
          </>
        }
      />

      <Container class="grid gap-x-12 gap-y-8 py-8 lg:grid-cols-[14rem_minmax(0,1fr)] lg:py-10">
        <aside class="min-w-0">
          <Toc items={TOC} />
        </aside>

        <div class="min-w-0 max-w-[52rem]">
          <DocSection
            id="about"
            index="01"
            title="Labels and measured numbers"
          >
            <p class="max-w-prose text-ink-2">
              A label is what the vendor docs promise, and the score is the points on that label, so a measurement never moves a rank.{" "}
              <NavLink to={{ route: "measured" }} class="link">
                FCP bands
              </NavLink>{" "}
              compares First Contentful Paint (FCP) for {data.measuredCount} Books ports
              that have both a default and an optimized build. The Baseline band on that page, and the how-to
              figures, come from the September 2026 runs.{" "}
              <NavLink to={{ route: "benchmark" }} class="link">
                Benchmark
              </NavLink>{" "}
              is the latest PageSpeed Insights set, split by build, host, and page.
            </p>
            {data.unsupported.length > 0 && (
              <p class="mt-3 max-w-prose text-ink-2">
                {data.unsupported.join(" and ")} {data.unsupported.length === 1 ? "does" : "do"} not build on
                Vercel, Netlify or Cloudflare, so {data.unsupported.length === 1 ? "it has" : "they have"} no Books port. We apply the same
                labeling and scoring rules to{" "}
                {data.unsupported.length === 1 ? "it" : "them"}. Lastro is a parody framework built to finish last.
              </p>
            )}
            {data.noPort.length > 0 && (
              <p class="mt-3 max-w-prose text-ink-2">
                {total - data.noPort.length - data.unsupported.length} of the {total - data.unsupported.length} frameworks that can run the demo have a
                Books port. The others are{" "}
                {data.noPort.join(", ")}, labeled from the vendor docs, with no benchmark or FCP data.
              </p>
            )}
          </DocSection>

          <DocSection id="labels" index="02" title="How to read the labels">
            <p class="mb-5 max-w-prose text-ink-2">
              A cell can carry one of these {LABEL_ORDER.length} labels. The points beside them are what the ranking adds up, so this is the table to check if a cell looks wrong.
            </p>
            <div class="overflow-x-auto rounded-sm border border-rule-strong bg-surface">
              <table class="w-full min-w-[30rem] border-collapse text-sm">
                <thead>
                  <tr class="border-b border-rule-strong text-left">
                    <th scope="col" class="eyebrow px-4 py-2 font-normal">
                      Label
                    </th>
                    <th scope="col" class="eyebrow px-4 py-2 font-normal">
                      Points
                    </th>
                    <th scope="col" class="eyebrow px-4 py-2 font-normal">
                      Meaning
                    </th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-rule">
                  {LABEL_ORDER.map((label) => (
                    <tr key={label}>
                      <td class="px-4 py-2.5 whitespace-nowrap">
                        <LabelBadge label={label} />
                      </td>
                      <td class="num px-4 py-2.5 text-ink">
                        {LABELS[label].points}
                      </td>
                      <td class="px-4 py-2.5 text-ink-2">
                        {LABELS[label].description}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <h3 class="mt-8 mb-2 font-semibold text-ink">
              How a cell gets its label
            </h3>
            <ul class="max-w-prose list-disc space-y-2 pl-5 text-ink-2">
              {site.labelRules.map((rule) => (
                <li key={rule}>{rule}</li>
              ))}
            </ul>
          </DocSection>

          <DocSection id="feature-tests" index="03" title="How we test labels">
            <div class="max-w-prose space-y-4 text-ink-2">
              <p>
                {data.tests.ports} Books ports have a <code>feature-tests</code>{" "}
                branch, so a label can be checked against the running app. Each speed feature below has one automated Playwright
                test, and most of them sit on a route under{" "}
                <code>/feature-tests/</code>. The test follows the label: 1st-party calls the
                framework's own API, Experimental turns on the flagged option,
                Third-party uses the cited package, and Manual is code we wrote by hand. The tests leave out Skill cells, streaming SSR,
                Early Hints, service workers, CSS code splitting, and the agentic and SEO features.
              </p>
              <p>
                The browser tests load a local production build in Chrome.
                Bundle analysis and multi-host deployment tests check the
                build output rather than a page. A pass means the test saw the behavior below.
                A failure is written up on that framework's card on the feature page,
                with what the test found.
              </p>
            </div>
            <dl class="mt-5 max-w-prose divide-y divide-rule rounded-sm border border-rule-strong bg-surface text-sm">
              {PASS_RULES.map((r) => (
                <div
                  key={r.id}
                  class="grid gap-1 px-4 py-2.5 sm:grid-cols-[11rem_minmax(0,1fr)] sm:gap-4"
                >
                  <dt class="font-semibold text-ink">
                    <NavLink to={{ route: "feature", id: r.id }} class="link">
                      {r.name}
                    </NavLink>
                  </dt>
                  <dd class="text-ink-2">{r.pass}</dd>
                </div>
              ))}
            </dl>
            <p class="mt-5 max-w-prose text-ink-2">
              The tests covered {data.tests.ports} Books ports and{" "}
              {data.tests.results} cells on {data.tests.dates.join(" and ")}.{" "}
              <span class="num">{data.tests.passed}</span> passed and{" "}
              <span class="num">{data.tests.failed.length}</span> failed
              {data.tests.failed.length ? ": " : "."}
              {data.tests.failed.map((f, i) => (
                <>
                  {i > 0 &&
                    (i === data.tests.failed.length - 1 ? " and " : ", ")}
                  <NavLink
                    to={{
                      route: "feature",
                      id: f.featureId,
                      hash: f.frameworkId,
                    }}
                    class="link"
                  >
                    {f.feature.charAt(0).toLowerCase() + f.feature.slice(1)} in{" "}
                    {f.framework}
                  </NavLink>
                </>
              ))}
              {data.tests.failed.length ? "." : ""} A test checks the label the cell
              had on the day it ran. The Angular font test checked a
              1st-party label, and that cell is Third-party now. When a
              test and a label disagree, we re-read the vendor docs and update the
              label if the docs support the change. A test result on its own does not move a score.
            </p>
          </DocSection>

          <DocSection
            id="scoring"
            index="04"
            title="How scoring works, with a worked example"
          >
            <div class="max-w-prose space-y-4 text-ink-2">
              <p>
                1st-party is worth 2 points; Experimental, Third-party and Skill
                are worth 1 each; Manual is worth 0. So the {data.fcpCount}{" "}
                first-paint levers top out at {data.max.fcp} points and
                the {data.otherCount} other speed features at{" "}
                {data.max.other}. The{" "}
                {data.agenticCount} agentic and SEO features have their own score, out of{" "}
                {data.max.agentic}, and that score stays out of the speed total, completeness and the speed
                ranking. The home page adds it back onto the speed total for an overall ranking, with the
                same tie rule.
              </p>
              <p>
                Add the points on {data.example.name}'s first-paint levers and you get its
                first-paint score, in the total row. Each feature name links to {data.example.name}'s card on that feature page.
              </p>
            </div>
            <div class="mt-5 max-w-prose overflow-x-auto rounded-sm border border-rule-strong bg-surface">
              <table class="w-full min-w-[26rem] border-collapse text-sm">
                <thead>
                  <tr class="border-b border-rule-strong text-left">
                    <th scope="col" class="eyebrow px-4 py-2 font-normal">
                      {data.example.name}, first-paint
                    </th>
                    <th scope="col" class="eyebrow px-4 py-2 font-normal">
                      Label
                    </th>
                    <th
                      scope="col"
                      class="eyebrow px-4 py-2 text-right font-normal"
                    >
                      Points
                    </th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-rule">
                  {data.example.cells.map((c) => (
                    <tr key={c.id}>
                      <td class="px-4 py-2.5">
                        <NavLink
                          to={{
                            route: "feature",
                            id: c.id as FeatureId,
                            hash: data.example.id,
                          }}
                          class="link"
                        >
                          {c.name}
                        </NavLink>
                      </td>
                      <td class="px-4 py-2.5 whitespace-nowrap">
                        <LabelBadge label={c.label} showPoints={false} />
                      </td>
                      <td class="num px-4 py-2.5 text-right text-ink">
                        {c.points}
                      </td>
                    </tr>
                  ))}
                  <tr class="border-t border-rule-strong">
                    <th
                      scope="row"
                      class="px-4 py-2.5 text-left font-semibold text-ink"
                      colSpan={2}
                    >
                      Total
                    </th>
                    <td class="num px-4 py-2.5 text-right font-semibold text-ink">
                      {data.example.fcpScore}
                      <span class="font-normal text-ink-3">
                        /{data.max.fcp}
                      </span>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </DocSection>

          <DocSection
            id="ranking"
            index="05"
            title="Completeness score and ranking"
          >
            <div class="max-w-prose space-y-4 text-ink-2">
              <p>
                Add the two speed scores and you have the speed total, out of{" "}
                {data.max.fcp + data.max.other} points. Completeness is the
                share of those {data.max.fcp + data.max.other} points a framework
                earns, rounded to a whole percent. For {data.example.name} that is{" "}
                <span class="num">
                  {data.example.fcpScore} + {data.example.otherScore} ={" "}
                  {data.example.total}
                </span>
                {" "}points, and{" "}
                <span class="num">
                  {data.example.total} / {data.max.fcp + data.max.other}
                </span>{" "}
                rounds to <span class="num">{data.example.completeness}%</span>.
              </p>
              <p>
                We rank by speed total. Equal totals share a rank,
                and the next total down takes the rank after that
                {data.tie && data.tie.next
                  ? `. ${data.tie.names.join(" and ")} each score ${data.tie.total} points and share rank ${data.tie.rank}, so the next total down takes rank ${data.tie.next}`
                  : ""}
                .
              </p>
              <p>
                Read this ranking when you want documented support for the speed features.
                Page timings from the Books ports are a separate measurement, on{" "}
                <NavLink to={{ route: "benchmark" }} class="link">
                  Benchmark
                </NavLink>
                .
              </p>
            </div>
            <h3 class="mt-8 mb-3 font-semibold text-ink">Speed ranking</h3>
            <RankingTable rows={data.ranking} max={data.max} />
            <p class="mt-2 max-w-prose text-xs text-ink-3">
              "=" marks a tied rank, and the name links to that framework's page.
            </p>
          </DocSection>

          <DocSection id="versions" index="06" title="Versions checked">
            <p class="mb-5 max-w-prose text-ink-2">
              The labels apply to the versions listed here. A later release can change what the docs promise, and the cell stays as written until we re-check it.
            </p>
            <VersionList
              title={`Frameworks (${data.frameworks.length})`}
              aside="Version and notes"
              frameworks={data.frameworks}
            />
          </DocSection>
        </div>
      </Container>
    </>
  );
}
