import type { HeadArgs, RouteComponentProps } from "@pracht/core";
import {
  CapabilityMatrix,
  LABELS,
  LabelLegend,
  NavLink,
  notApplicable,
  PageHeader,
  Section,
} from "../components/index.ts";
import { markdownAlternate, matrixLd } from "../agents.ts";
import { OverallRankingTable, RankingTable } from "../components/home/RankingTable.tsx";

/**
 * Returns only what the page prints: scores and names per framework, names and
 * one-line summaries per feature, and label + points per cell. No `*Html` bodies.
 */
export async function loader() {
  const { cells, features, frameworksByRank, hasPort, awaitsPort, MAX_SCORE } = await import("../data/index.ts");
  const ranked = frameworksByRank();
  const ported = ranked.filter(hasPort).length;
  const awaiting = ranked.filter(awaitsPort).length;

  return {
    max: MAX_SCORE,
    ported,
    awaiting,
    // Columns of the matrix and rows of the ranking, both in rank order
    // (ties keep the source document's column order).
    frameworks: ranked.map((f) => ({
      id: f.id,
      name: f.name,
      shortName: f.shortName,
      group: f.group,
      fcpScore: f.fcpScore,
      otherScore: f.otherScore,
      agenticScore: f.agenticScore,
      agenticRank: f.agenticRank,
      overallRank: f.overallRank,
      total: f.total,
      completeness: f.completeness,
      rank: f.rank,
      tied: ranked.some((o) => o.id !== f.id && o.rank === f.rank),
      hasPort: hasPort(f),
      booksSupported: f.booksSupported,
    })),
    features: features.map((f) => ({
      id: f.id,
      number: f.number,
      name: f.name,
      shortName: f.shortName,
      group: f.group,
      summary: f.summary,
      firstParty: cells.filter((c) => c.featureId === f.id && c.label === "first-party").length,
    })),
    cells: cells.map((c) => ({
      frameworkId: c.frameworkId,
      featureId: c.featureId,
      label: c.label,
      points: c.points,
    })),
  };
}

export function head({ data }: HeadArgs<typeof loader>) {
  const title = `Framework Compare: the speed features meta-frameworks give you`;
  const description = `Compare the ${data.features.filter((f) => f.group !== "agentic").length} features ${data.frameworks.length} meta-frameworks offer to make sites fast, from CSS inlining and image optimization to route prefetching and islands. See which ones each framework builds in and which you have to add yourself.`;
  return {
    title,
    meta: [
      { name: "description", content: description },
      { property: "og:title", content: title },
      { property: "og:description", content: description },
    ],
    link: [markdownAlternate("/")],
    script: [
      matrixLd(
        description,
        data.frameworks.map((f) => f.name),
        data.features.filter((f) => f.group !== "agentic").map((f) => f.name),
      ),
    ],
  };
}

/** "Nuxt and Astro", "A, B and C". */
function listNames(names: string[]) {
  if (names.length <= 1) return names.join("");
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

export function Component({ data }: RouteComponentProps<typeof loader>) {
  const { frameworks, cells, max } = data;
  // The ranking and the main matrix cover the speed features; agentic and SEO is a separate score.
  const features = data.features.filter((f) => f.group !== "agentic");
  const agenticFeatures = data.features.filter((f) => f.group === "agentic");
  const byAgentic = [...frameworks].sort((a, b) => b.agenticScore - a.agenticScore);
  const maxTotal = max.fcp + max.other;
  const topScore = frameworks[0].total;
  const leaders = frameworks.filter((f) => f.total === topScore);
  const fcpCount = features.filter((f) => f.group === "fcp").length;
  const otherCount = features.length - fcpCount;
  const maxPoints = LABELS["first-party"].points;
  // Overall = performance total + agentic & SEO score. Equal sums share a rank.
  const overall = frameworks
    .map((f) => ({ ...f, overall: f.total + f.agenticScore }))
    .sort((a, b) => b.overall - a.overall);
  const overallRows = overall.map((f) => ({
    ...f,
    rank: f.overallRank,
    tied: overall.filter((o) => o.overall === f.overall).length > 1,
  }));

  return (
    <>
      <PageHeader
        eyebrow="Performance features, compared"
        title={`The speed features meta-frameworks give you`}
        lede={
          <>
            Frameworks ship features to make your site fast: inlined CSS, image optimization, route prefetching,
            islands and more. This
            compares {features.length} of them across {frameworks.length} frameworks. For each one, we checked the
            framework's docs and gave it a label. <strong>1st-party</strong> means it's built
            in ({LABELS["first-party"].points} points). <strong>Experimental</strong> means it's built in but flagged or
            unstable, and <strong>Third-party</strong> means you add a package ({LABELS.experimental.points} point each). <strong>Skill</strong> means a first-party agent skill adds it ({LABELS.skill.points} point).{" "}
            <strong>Manual</strong> means you build it yourself ({LABELS.manual.points} points). Add them up for a score
            out of {maxTotal}: the higher it is, the more speed features come built in.
          </>
        }
        meta={
          <>
            <NavLink to={{ route: "methodology" }} class="link">
              Methodology: how labels and scores are assigned
            </NavLink>
            <NavLink to={{ route: "measured" }} class="link">
              FCP bands: why first paint comes in steps
            </NavLink>
            <NavLink to={{ route: "benchmark" }} class="link">
              Benchmark: our latest PageSpeed Insights run
            </NavLink>
          </>
        }
      />

      <Section
        id="matrix"
        index="01"
        title="Capability matrix"
        intro={
          <>
            Speed features run down the side and frameworks across the top, highest score first. Each cell links to
            the steps for turning that feature on in that framework.
          </>
        }
        actions={<LabelLegend />}
      >
        <CapabilityMatrix
          frameworks={frameworks}
          features={features}
          cells={cells}
          label={`Capability matrix: ${features.length} features by ${frameworks.length} frameworks`}
        />
        <p class="mt-3 max-w-prose text-sm text-ink-2">
          First-paint levers are the features that
          decide how soon the browser shows the first content on screen. Together the {fcpCount} levers are worth up
          to {fcpCount * maxPoints} points, and the {otherCount} other features up to {otherCount * maxPoints}. To put a
          few frameworks side by side, use{" "}
          <NavLink to={{ route: "compare" }} class="link">
            Compare
          </NavLink>
          .
        </p>
      </Section>

      <Section
        id="ranking"
        index="02"
        title="Performance ranking"
        intro={
          <>
            Each row adds up one framework's points from the speed features in the matrix. Frameworks with the same total share a rank, and the next total takes the next rank.
            {data.awaiting > 0 &&
              ` ${data.awaiting} ${data.awaiting === 1 ? "is" : "are"} scored from their docs and have no Books port yet, so they have no benchmark or FCP data.`}
            {frameworks
              .filter((f) => !f.booksSupported)
              .map((f) => ` ${notApplicable(f.name)}, so it has no benchmark or FCP data.`)
              .join("")}
          </>
        }
      >
        <RankingTable frameworks={frameworks} max={max} />
      </Section>

      <Section
        id="agentic"
        index="03"
        title="Agentic & SEO"
        intro={
          <>
            What each framework gives you so that crawlers and AI agents can find, read and use a site, and so that
            coding agents can build with it: per-route metadata, a sitemap, robots.txt, LLM-readable content, forms that
            work without JavaScript, coding-agent tooling, generated share images, and JSON-LD structured data. Same
            labels and points, out of {max.agentic}. This is a separate score and does not count toward the performance
            ranking. Frameworks are sorted by this score.
          </>
        }
        actions={<LabelLegend />}
      >
        <CapabilityMatrix
          frameworks={byAgentic}
          features={agenticFeatures}
          cells={cells}
          label={`Agentic and SEO matrix: ${agenticFeatures.length} features by ${frameworks.length} frameworks`}
        />
      </Section>

      <Section
        id="overall"
        index="04"
        title="Overall ranking"
        intro={
          <>
            Performance and agentic &amp; SEO added together, out of {maxTotal + max.agentic}. Frameworks with the same
            overall score share a rank, and the next score takes the next rank.
          </>
        }
      >
        <OverallRankingTable frameworks={overallRows} max={max} />
      </Section>
    </>
  );
}
