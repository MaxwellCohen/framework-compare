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
  const title = `Framework Compare: what ${data.frameworks.length} meta-frameworks do for page speed`;
  const description = `We read the docs of ${data.frameworks.length} meta-frameworks for ${data.features.filter((f) => f.group !== "agentic").length} page-speed features, from CSS inlining and image handling to prefetching and islands. Each cell says whether the framework ships the feature or you add it yourself, and links the docs.`;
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
        eyebrow="Meta-framework performance features"
        title={`What ${frameworks.length} meta-frameworks do for page speed`}
        lede={
          <>
            We read the docs of {frameworks.length} meta-frameworks and looked for {features.length} features that
            make pages load faster: inlined CSS, font and image handling, caching, prefetching, islands and others.
            Every framework gets one label per feature. <strong>1st-party</strong> ({LABELS["first-party"].points}{" "}
            points) means the framework ships it and documents it as stable. <strong>Experimental</strong> means it
            ships behind a flag or is marked unstable, <strong>Third-party</strong> means a package the framework
            doesn't ship, and <strong>Skill</strong> means an agent skill from the framework team writes the code.
            Each of those scores {LABELS.experimental.points}. <strong>Manual</strong> scores {LABELS.manual.points},
            and you write it yourself. The total, out of {maxTotal}, shows how much comes with the framework. It
            can't show how fast your site will be, so we also ported one small app, Books, to {data.ported} of them
            and measured it.
          </>
        }
        meta={
          <>
            <NavLink to={{ route: "methodology" }} class="link">
              How we assign labels and scores
            </NavLink>
            <NavLink to={{ route: "measured" }} class="link">
              Why first paint comes in steps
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
        intro={
          <>
            Features run down the side and frameworks run across the top, highest score first. Click a cell to see
            how to turn that feature on in that framework.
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
          The {fcpCount} first-paint levers are the features that decide how soon the browser draws anything. They
          are worth up to {fcpCount * maxPoints} points, and the {otherCount} other features are worth up
          to {otherCount * maxPoints}. To look at a few frameworks side by side, use{" "}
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
            Each row adds up one framework's points from the matrix above. Frameworks with the same total share a rank, and ranks don't skip after a tie.
            {data.awaiting > 0 &&
              ` We scored ${data.awaiting} from ${data.awaiting === 1 ? "its" : "their"} docs before porting Books to ${data.awaiting === 1 ? "it" : "them"}, so ${data.awaiting === 1 ? "it has" : "they have"} no benchmark or FCP data yet.`}
            {frameworks
              .filter((f) => !f.booksSupported)
              .map((f) => ` ${f.name} does not support hosting providers, so it has no Books port, benchmark or FCP data.`)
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
            These {agenticFeatures.length} features are about being found and read by search crawlers, by AI agents
            browsing a site and by coding agents building one. They cover per-route metadata, a sitemap, robots.txt,
            LLM-readable content, forms that work without JavaScript, coding-agent tooling, generated share images and
            JSON-LD structured data. Labels and points work the same way, for a score out of {max.agentic} that we
            keep out of the performance ranking. Frameworks are sorted by this score.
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
            The performance score plus the agentic &amp; SEO score, out of {maxTotal + max.agentic}. Ties share a rank
            here too.
          </>
        }
      >
        <OverallRankingTable frameworks={overallRows} max={max} />
      </Section>
    </>
  );
}
