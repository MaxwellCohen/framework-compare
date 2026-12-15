import type { HeadArgs, RouteComponentProps } from "@pracht/core";
import {
  CapabilityMatrix,
  LABELS,
  LabelLegend,
  NavLink,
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
  const title = "Framework Compare: what meta-frameworks do to make your web app great";
  const description = `Labels for ${data.features.filter((f) => f.group !== "agentic").length} speed features across ${data.frameworks.length} meta-frameworks, taken from each framework's own docs, with every cell linking the page its label came from. Agentic and SEO features get their own score, and what the Books ports measured is kept apart from the labels.`;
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
        eyebrow="Meta-framework speed features"
        title="What meta-frameworks do to make your web app great"
        lede={
          <>
            We read the docs of {frameworks.length} meta-frameworks for {features.length}{" "}
            speed features, among them inlined CSS, fonts, images, caching, prefetching and islands. Every cell gets a
            label and a link to the page that backs it. Labels run from{" "}
            <strong>1st-party</strong> ({LABELS["first-party"].points} points) down to <strong>Manual</strong> (
            {LABELS.manual.points}), so the most a framework can score on speed is {maxTotal}. Agentic and SEO features
            get a separate score. Docs tell you what a framework promises. They don't tell you how fast your page is,
            so we built one app, Books, in {data.ported} of these frameworks and measured each port.
          </>
        }
        meta={
          <>
            <NavLink to={{ route: "methodology" }} class="link">
              How we assign labels and scores
            </NavLink>
            <NavLink to={{ route: "measured" }} class="link">
              FCP bands for the Books ports
            </NavLink>
            <NavLink to={{ route: "benchmark" }} class="link">
              Our latest PageSpeed Insights run
            </NavLink>
          </>
        }
      />

      <Section
        id="matrix"
        index="01"
        title="Capability matrix"
        actions={<LabelLegend />}
      >
        <CapabilityMatrix
          frameworks={frameworks}
          features={features}
          cells={cells}
          label={`Capability matrix: ${features.length} features by ${frameworks.length} frameworks`}
        />
        <p class="mt-3 max-w-prose text-sm text-ink-2">
          We call {fcpCount} of these features first-paint levers, because they act on First Contentful Paint (FCP), the
          moment the browser first draws text or an image. Together they're worth {fcpCount * maxPoints} points, and the
          other {otherCount} features are worth {otherCount * maxPoints}. Open{" "}
          <NavLink to={{ route: "compare" }} class="link">
            Compare
          </NavLink>{" "}
          to put a few frameworks next to each other.
        </p>
      </Section>

      <Section
        id="ranking"
        index="02"
        title="Speed ranking"
        intro={
          <>
            A row adds up one framework's points from the matrix above, and Complete is that total as a share of the{" "}
            {maxTotal} available points. Equal totals share a rank, and the next total takes the next number, so rank 3 means
            two higher scores, however many frameworks hold them.
            {data.awaiting > 0 &&
              ` ${data.awaiting === 1 ? "One framework has" : `${data.awaiting} frameworks have`} no Books port yet, so ${data.awaiting === 1 ? "its score comes" : "their scores come"} from the docs alone, with no benchmark or FCP data.`}
            {frameworks
              .filter((f) => !f.booksSupported)
              .map((f) => ` ${f.name} is a parody framework built to finish last. It blocks deploys to Vercel, Netlify and Cloudflare, so it has no Books port, benchmark or FCP data.`)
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
            These {agenticFeatures.length} features are for search crawlers, AI agents, and coding agents working
            in your repo. The rows are per-route metadata, sitemap,
            robots.txt, LLM-readable content, no-JS form actions, coding-agent support, social images and JSON-LD.
            Labels and points work the same way, but this score, out of {max.agentic}, stays out of the speed ranking.
            The columns here are sorted by it.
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
            If you care about both, this ranking adds the speed score to the agentic and SEO score, for a total
            out of {maxTotal + max.agentic}. Ties share a rank here too.
          </>
        }
      >
        <OverallRankingTable frameworks={overallRows} max={max} />
      </Section>
    </>
  );
}
