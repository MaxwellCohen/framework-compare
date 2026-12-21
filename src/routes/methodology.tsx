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
    "How we use framework docs to assign labels and scores, which features we test in the Books ports, and which framework versions we checked.";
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
    pass: "The route's CSS arrives in a <style> tag in the HTML, with no render-blocking stylesheet link for those rules.",
  },
  {
    id: "font-optimization",
    name: "Fonts",
    pass: "The page loads fonts without contacting Google Fonts and sets font-display in @font-face. It also preloads the font or provides a size-adjusted fallback.",
  },
  {
    id: "image-pipeline",
    name: "Images",
    pass: "The <img> sets width and height and loads lazily when offscreen. Its srcset offers at least two widths whose URLs return AVIF or WebP.",
  },
  {
    id: "caching",
    name: "Caching",
    pass: "The route keeps returning the same timestamp or counter until the cache entry expires or is invalidated, then returns a new value.",
  },
  {
    id: "route-prefetching",
    name: "Prefetching",
    pass: "When you hover over a link or scroll it into view, the browser requests the target route's code or data before you click.",
  },
  {
    id: "islands",
    name: "Islands",
    pass: "The island responds after hydration. We search the JavaScript the page loads for a marker string from the static component and expect no matches.",
  },
  {
    id: "render-modes",
    name: "Render modes",
    pass: "The build writes HTML for one route, which serves the same timestamp on every request. A second route renders on each request or in the browser.",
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
    pass: "We load a stand-in third-party script the way the docs show. It sets its global or runs in a worker, and HTML parsing in <head> continues while it loads.",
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
        lede={`We compare ${total} frameworks across ${data.featureCount} features. This page explains how we choose the label in each cell of the matrix, how labels turn into points, and how the points add up to the rankings.`}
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
              This site has two kinds of information. The labels and rankings come from each framework's docs. The page speeds come from the Books ports, and they have no effect on the rankings.{" "}
              <NavLink to={{ route: "measured" }} class="link">
                FCP bands
              </NavLink>{" "}
              compares First Contentful Paint (FCP) for {data.measuredCount} Books ports
              with both a default and an optimized measurement. Its Baseline band and the figures in its how-to come from our September 2026 runs.{" "}
              <NavLink to={{ route: "benchmark" }} class="link">
                Benchmark
              </NavLink>{" "}
              shows the latest PageSpeed Insights results by build, host and page.
            </p>
            {data.unsupported.length > 0 && (
              <p class="mt-3 max-w-prose text-ink-2">
                {data.unsupported.join(" and ")} {data.unsupported.length === 1 ? "does" : "do"} not build on
                Vercel, Netlify or Cloudflare, so {data.unsupported.length === 1 ? "it has" : "they have"} no Books port. We label and score{" "}
                {data.unsupported.length === 1 ? "it" : "them"} by the same rules as the rest. Lastro is a parody framework built to finish last.
              </p>
            )}
            {data.noPort.length > 0 && (
              <p class="mt-3 max-w-prose text-ink-2">
                {total - data.noPort.length - data.unsupported.length} of the {total - data.unsupported.length} frameworks that can run the demo have a
                Books port. The others ({data.noPort.join(", ")}) have labels from their docs and no benchmark or FCP data.
              </p>
            )}
          </DocSection>

          <DocSection id="labels" index="02" title="How to read the labels">
            <p class="mb-5 max-w-prose text-ink-2">
              Every cell in the matrix gets one of {LABEL_ORDER.length} labels. This table shows what each one means and how many points it's worth.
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
                branch, where we check the labels against working code. Each speed feature listed below has one automated Playwright
                test, and most of the tests load a page under <code>/feature-tests/</code>.
              </p>
              <p>
                We build each feature the way its label says to. For 1st-party we call the framework's own API, and for
                Experimental we turn on the flagged option. For Third-party we install the package named in the cell, and for
                Manual we write the code by hand.
              </p>
              <p>
                We don't have tests yet for Skill cells, streaming SSR, Early Hints, service workers, CSS code splitting, or
                the agentic and SEO features.
              </p>
              <p>
                Most tests load a local production build in Chrome. For bundle analysis and multi-host deployment, we check the build output instead. A test passes when it sees the behavior listed below. When one fails, the framework's card on the feature page says what the test found.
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
              On {data.tests.dates.join(" and ")} we tested {data.tests.results} cells across {data.tests.ports} Books ports.{" "}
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
              {data.tests.failed.length ? "." : ""} Each test checks the label a cell had on the day of the run, and some labels have changed since. Angular fonts, for example, was 1st-party when we tested it and is now Third-party. If a test disagrees with a label, we read the docs again and change the label only if they support it.
            </p>
          </DocSection>

          <DocSection
            id="scoring"
            index="04"
            title="How scoring works, with a worked example"
          >
            <div class="max-w-prose space-y-4 text-ink-2">
              <p>
                A 1st-party label earns 2 points. Experimental, Third-party and Skill earn 1 point each, and Manual earns 0.
                The {data.fcpCount}{" "}
                first-paint levers are worth up to {data.max.fcp} points, and
                the {data.otherCount} other speed features up to{" "}
                {data.max.other}. The{" "}
                {data.agenticCount} agentic and SEO features have their own score, out of{" "}
                {data.max.agentic}.
              </p>
              <p>
                The speed total, completeness and the speed ranking count speed points alone. The overall ranking on the home
                page adds the agentic and SEO score and handles ties the same way.
              </p>
              <p>
                As an example, here is how {data.example.name} gets its first-paint score. Select a feature name to see{" "}
                {data.example.name}'s card on that page.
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
                The first-paint and other speed scores add up to a speed total out of{" "}
                {data.max.fcp + data.max.other}. Completeness is that total as a share of the {data.max.fcp + data.max.other} points
                available, rounded to a whole percent. For {data.example.name} that is{" "}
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
                We rank frameworks by speed total. Equal totals share a rank, and
                the next lower total takes the next rank
                {data.tie && data.tie.next
                  ? `. ${data.tie.names.join(" and ")} each earn ${data.tie.total} points and share rank ${data.tie.rank}, so the next lower total is rank ${data.tie.next}`
                  : ""}
                .
              </p>
              <p>
                The ranking tells you how much support for these features we found in each framework's docs. To see how fast the Books ports load, go to{" "}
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
              We checked the docs for the versions listed here. A newer release may deserve a different label, and we'll update the cell when we check that framework again.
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
