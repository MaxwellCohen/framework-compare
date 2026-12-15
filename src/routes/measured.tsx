import type { HeadArgs, RouteComponentProps } from "@pracht/core";
import { markdownAlternate, pageLd } from "../agents.ts";
import { Callout, Card, DotChart, FrameworkName, NavLink, PageHeader, Prose, Section, Tag } from "../components/index.ts";
import { LaneChart, type LaneGroup } from "../components/measured/LaneChart.tsx";
import { ANCHOR, FCP_DOMAIN, FCP_TICKS, JumpNav, RunLegend, SubHeading } from "../components/measured/parts.tsx";
import type { FrameworkId } from "../data/types.ts";

export async function loader() {
  const [{ measured, benchmark, frameworks, hasPort, fcpPairs }, story] = await Promise.all([
    import("../data/index.ts"),
    import("../../content/fcp-story.json").then((m) => m.default),
  ]);

  // Only builds with both a naive and an optimized figure belong in a pair chart.
  const pairs = fcpPairs().filter((p) => p.naive != null && p.optimized != null);
  const earlier = measured.averages
    .filter((a) => a.build === "baseline")
    .flatMap((a) => {
      const after = measured.averages.find((o) => o.frameworkId === a.frameworkId && o.build === "optimized");
      return after ? [{ frameworkId: a.frameworkId, naive: a.fcp, optimized: after.fcp }] : [];
    });

  return {
    portCount: frameworks.filter(hasPort).length,
    bands: measured.bands,
    story,
    pairs: pairs.map((p) => ({ frameworkId: p.frameworkId, naive: p.naive!, optimized: p.optimized! })),
    earlier,
    hosts: benchmark.latest?.hosts ?? [],
    steps: measured.steps,
    oneSentenceHtml: measured.oneSentenceHtml,
    frameworks: frameworks.map((f) => ({ id: f.id, name: f.name, shortName: f.shortName, hasPort: hasPort(f), booksSupported: f.booksSupported })),
  };
}

export function head({ data }: HeadArgs<typeof loader>) {
  const title = `${data.bands.length} first-paint bands in the Books ports · Framework Compare`;
  const description = `We compare First Contentful Paint for the default and optimized builds of ${data.pairs.length} Books ports. The mobile Lighthouse results, with simulated Slow 4G and a 4× CPU slowdown, fall into ${data.bands.length} bands.`;
  return {
    title,
    meta: [{ name: "description", content: description }],
    link: [markdownAlternate("/measured")],
    script: [pageLd("WebPage", "/measured", title, description)],
  };
}

type Data = Awaited<ReturnType<typeof loader>>;
type Fw = Data["frameworks"][number];
type Band = Data["bands"][number];
type Pair = Data["pairs"][number];

/**
 * The band a value falls in. Values faster than the first band count as the
 * first, slower than the last as the last; a value in a gap has no band.
 */
function bandOf(value: number, bands: Band[]): Band | undefined {
  // Band edges are given to 0.1 s, so compare at that precision.
  const v = Math.round(value * 10) / 10;
  if (v < bands[0].min) return bands[0];
  if (v > bands[bands.length - 1].max) return bands[bands.length - 1];
  return bands.find((b) => v >= b.min && v <= b.max);
}

/** "Middle", or "between Middle and Slow-middle" for a value in a gap. */
function bandLabel(v: number, bands: Band[]): string {
  const b = bandOf(v, bands);
  if (b) return b.name;
  const i = bands.findIndex((b) => b.min > Math.round(v * 10) / 10);
  return `between ${bands[i - 1].name} and ${bands[i].name}`;
}

/** Band position for sorting: the band's index, or halfway between two bands for a value in a gap. */
function bandRank(v: number, bands: Band[]): number {
  const b = bandOf(v, bands);
  if (b) return bands.indexOf(b);
  return bands.findIndex((b) => b.min > Math.round(v * 10) / 10) - 0.5;
}

/**
 * Rows sort by band, not by value: inside a band the differences are noise in the
 * Lighthouse estimate, so a port listed first within a band isn't faster.
 */
function pairGroups(pairs: Pair[], fw: Map<FrameworkId, Fw>, bands: Band[]): LaneGroup[] {
  const name = (id: FrameworkId) => fw.get(id)?.name ?? id;
  return [...pairs]
    .sort(
      (a, b) =>
        bandRank(b.naive, bands) - bandRank(a.naive, bands) ||
        bandRank(b.optimized, bands) - bandRank(a.optimized, bands) ||
        name(a.frameworkId).localeCompare(name(b.frameworkId)),
    )
    .map((p) => {
      const from = bandLabel(p.naive, bands);
      const to = bandLabel(p.optimized, bands);
      return {
        key: p.frameworkId,
        label: <FrameworkName framework={fw.get(p.frameworkId)!} />,
        note: from === to ? `${to} in both builds` : `${from} → ${to}`,
        lanes: [{ key: "fcp", series: 0, from: p.naive, value: p.optimized }],
      };
    });
}

const BUILDS = { hollow: "default", filled: "optimized" };

export function Component({ data }: RouteComponentProps<typeof loader>) {
  const fw = new Map(data.frameworks.map((f) => [f.id, f]));
  const laneBands = data.bands.map((b) => ({ name: b.name, min: b.min, max: b.max }));
  const n = data.pairs.length;

  const list = (ids: FrameworkId[]) =>
    ids.map((id, i) => (
      <>
        {i > 0 && (i === ids.length - 1 ? " and " : ", ")}
        <FrameworkName framework={fw.get(id)!} />
      </>
    ));
  /** "every port", "every port except A and B", or the names. */
  const who = (ids: FrameworkId[]) => {
    const rest = data.pairs.map((p) => p.frameworkId).filter((id) => !ids.includes(id));
    if (!rest.length) return <>every port</>;
    return rest.length < ids.length ? <>every port except {list(rest)}</> : list(ids);
  };
  const inBand = (rows: { frameworkId: FrameworkId; naive: number; optimized: number }[], key: "naive" | "optimized", b: Band) =>
    rows.filter((r) => bandOf(r[key], data.bands)?.id === b.id).map((r) => r.frameworkId);

  const fastByDefault = data.pairs.filter((p) => bandOf(p.naive, data.bands)?.id === data.bands[0].id).map((p) => p.frameworkId);
  const named = (vs: number[]) => [...new Set(vs.map((v) => bandOf(v, data.bands)?.name).filter((x): x is string => !!x))];
  const optimizedBands = named(data.pairs.map((p) => p.optimized));
  const median = (vs: number[]) => {
    const s = [...vs].sort((a, b) => a - b);
    return s.length % 2 ? s[s.length >> 1] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2;
  };
  const slowNaive = data.pairs.filter((p) => !fastByDefault.includes(p.frameworkId));
  const typicalNaive = slowNaive.length ? median(slowNaive.map((p) => p.naive)) : null;
  const typicalOptimized = median(data.pairs.map((p) => p.optimized));
  const noPortFw = data.frameworks.filter((f) => !f.hasPort && f.booksSupported);

  return (
    <>
      <PageHeader
        eyebrow="FCP bands"
        title={`${data.bands.length} first-paint bands in the Books ports`}
        lede={`We compared the default and optimized builds of ${n} Books ports on First Contentful Paint (FCP), the time until the browser first draws text or an image. We grouped the results into ${data.bands.length} bands so you can see which builds moved into a faster range. Benchmark also includes ports with a single build.`}
        meta={
          <>
            <Tag>Mobile Lighthouse</Tag>
            <Tag>Simulated Slow 4G, 4× CPU slowdown</Tag>
            <Tag>{n} ports with paired builds</Tag>
          </>
        }
      />

      <JumpNav
        items={[
          { hash: "bands", label: "The bands" },
          { hash: "ports", label: "Every port" },
          { hash: "anatomy", label: "What each band waits on" },
          { hash: "why", label: "Why bands form" },
          { hash: "baseline-builds", label: "The Baseline band" },
          { hash: "steps", label: "Moving down a band" },
          { hash: "caveats", label: "Caveats" },
        ]}
      />

      <Section id="bands" title={`The ${data.bands.length} bands`} class={ANCHOR}>
        <div class="max-w-prose">
          <p>
            We grouped builds by FCP into {data.bands.length} bands. The notes for each band describe what can delay first paint. If a stylesheet points to a font that blocks paint, the browser has to fetch the stylesheet before it can request the font. Removing that wait can move a build into a faster band.
          </p>
        </div>
        <div class="my-6 max-w-[64rem]">
          <DotChart
            title={`The ${data.bands.length} FCP bands`}
            domain={FCP_DOMAIN}
            ticks={FCP_TICKS}
            rows={data.bands.map((b) => ({
              key: b.id,
              label: (
                <div class="py-0.5 sm:max-w-[23rem]">
                  <NavLink to={{ route: "measured", hash: `band-${b.id}` }} class="link font-semibold">
                    {b.name}
                  </NavLink>
                  <div class="text-xs text-ink-2 text-pretty">{b.shape}</div>
                </div>
              ),
              range: { min: b.min, max: b.max },
            }))}
            caption={`FCP in seconds from mobile Lighthouse with simulated Slow 4G and a 4× CPU slowdown. We round to 0.1 s before assigning a band. Values below Fast count as Fast, values above Baseline count as Baseline, and values in a gap stay between bands. Every FCP chart on this page uses the same ${FCP_DOMAIN[0]}–${FCP_DOMAIN[1]} s axis.`}
          />
        </div>
      </Section>

      <Section
        id="ports"
        title="Every port, default vs optimized"
        class={`border-t border-rule ${ANCHOR}`}
        intro={
          <>
            We measured first paint on the book list page. The hollow marker shows the default build and the filled marker shows the optimized build.{" "}
            {typicalNaive != null && (
              <>
                Default builds outside Fast have a median FCP of {typicalNaive.toFixed(1)} s, in {bandLabel(typicalNaive, data.bands)}.{" "}
              </>
            )}
            Optimized builds have a median FCP of {typicalOptimized.toFixed(1)} s and fall in {optimizedBands.join(" or ")}.
            {fastByDefault.length > 0 && (
              <>
                {" "}
                {list(fastByDefault)} {fastByDefault.length === 1 ? "is" : "are"} in {data.bands[0].name} with the default
                build.
              </>
            )}
          </>
        }
      >
        <div class="max-w-[64rem]">
          <LaneChart
            groups={pairGroups(data.pairs, fw, data.bands)}
            domain={FCP_DOMAIN}
            ticks={FCP_TICKS}
            digits={2}
            bands={laneBands}
            named={false}
            paired
            valueHeader="FCP, s"
            legend={<RunLegend hosts={false} builds={BUILDS} />}
            caption={
              <>
                Book list FCP in seconds from the latest PageSpeed Insights benchmark, which uses mobile Lighthouse with simulated Slow 4G and a 4× CPU slowdown.
                For each figure, we take the median of the medians from up to{" "}
                {data.hosts.length} hosts. We order the rows from the slowest default band to the fastest, then by optimized band and name. Within a band, we treat differences in the Lighthouse estimate as noise.
                For per-host results and the means across hosts, see <NavLink to={{ route: "benchmark" }} class="link">Benchmark</NavLink>.
              </>
            }
          />
        </div>
      </Section>

      <Section id="anatomy" title="What each band waits on" class={`border-t border-rule ${ANCHOR}`}>
        <div class="grid gap-4 lg:grid-cols-2">
          {data.bands.map((b) => {
            const naive = inBand(data.pairs, "naive", b);
            const optimized = inBand(data.pairs, "optimized", b);
            const earlierNaive = inBand(data.earlier, "naive", b);
            const earlierOptimized = inBand(data.earlier, "optimized", b);
            const lines = [
              naive.length > 0 && <>Default builds for {who(naive)}.</>,
              optimized.length > 0 && <>Optimized builds for {who(optimized)}.</>,
              naive.length + optimized.length === 0 && earlierNaive.length > 0 && (
                <>
                  No current paired build lands here. The{" "}
                  <NavLink to={{ route: "measured", hash: "baseline-builds" }} class="link">
                    earlier default builds
                  </NavLink>{" "}
                  of {list(earlierNaive)} did.
                </>
              ),
              naive.length + optimized.length === 0 && earlierNaive.length === 0 && earlierOptimized.length > 0 && (
                <>
                  No current paired build lands here. The{" "}
                  <NavLink to={{ route: "measured", hash: "baseline-builds" }} class="link">
                    earlier optimized builds
                  </NavLink>{" "}
                  of {list(earlierOptimized)} did.
                </>
              ),
            ].filter(Boolean);
            return (
              <Card
                key={b.id}
                id={`band-${b.id}`}
                as="section"
                class={ANCHOR}
                title={
                  <>
                    <span class="num mr-2 font-normal text-ink-2">
                      {b.min.toFixed(1)}–{b.max.toFixed(1)} s
                    </span>
                    {b.anatomyTitle}
                  </>
                }
                aside={<Tag>{b.name}</Tag>}
              >
                <Prose size="sm" html={data.story.bands[b.id as keyof typeof data.story.bands] ?? b.anatomyHtml} />
                {lines.length === 0 && (
                  <p class="mt-3 border-t border-rule pt-3 text-sm text-ink-2">
                    None of the combined results fall in this band. An individual run can land here if it starts with a cold cache or worker.
                  </p>
                )}
                {lines.length > 0 && (
                  <ul class="mt-3 grid gap-1 border-t border-rule pt-3 text-sm text-ink-2">
                    {lines.map((l) => (
                      <li>{l}</li>
                    ))}
                  </ul>
                )}
              </Card>
            );
          })}
        </div>
      </Section>

      <Section id="why" title="Why FCP moves in steps" width="prose" class={`border-t border-rule ${ANCHOR}`}>
        <Prose html={data.story.whyHtml} />
      </Section>

      {data.earlier.length > 0 && (
        <Section id="baseline-builds" title="Where the Baseline band comes from" class={`border-t border-rule ${ANCHOR}`}>
          <div class="grid gap-x-10 gap-y-5 lg:grid-cols-[minmax(0,1fr)_21rem]">
            <LaneChart
              groups={pairGroups(data.earlier, fw, data.bands)}
              domain={FCP_DOMAIN}
              ticks={FCP_TICKS}
              bands={laneBands}
              named={false}
              paired
              valueHeader="FCP, s"
              legend={<RunLegend hosts={false} builds={{ hollow: "earlier default build", filled: "earlier optimized build" }} />}
              caption="We measured FCP in seconds on 22 September 2026 with mobile Lighthouse, simulated Slow 4G and a 4× CPU slowdown. For each figure, we averaged one run apiece on Vercel, Netlify and Cloudflare."
            />
            <div class="min-w-0">
              <Prose size="sm" html={data.story.earlierHtml} />
              <Prose size="sm" html={data.story.earlierNoteHtml} class="mt-3 text-ink-2" />
            </div>
          </div>
        </Section>
      )}

      <Section id="steps" title="How to move an app into a faster band" width="prose" class={`border-t border-rule ${ANCHOR}`}>
        <ol class="grid grid-cols-[minmax(0,1fr)] gap-8">
          {data.steps.map((step, i) => (
            <li key={step.title} id={`step-${i + 1}`} class={ANCHOR}>
              <SubHeading kicker={String(i + 1).padStart(2, "0")}>{step.title}</SubHeading>
              <Prose html={step.html} class="mt-2" />
            </li>
          ))}
        </ol>
        <div class="mt-10">
          <SubHeading id="one-sentence">Requests before first paint</SubHeading>
          <Prose html={data.oneSentenceHtml} class="mt-2" />
        </div>
      </Section>

      <Section id="caveats" title="Caveats" width="prose" class={`border-t border-rule ${ANCHOR}`}>
        <Callout kind="caveat" title="Limits of these measurements">
          <ul class="grid gap-2">
            <li dangerouslySetInnerHTML={{ __html: data.story.tieHtml }} />
            <li>
              We start every lab run with a fresh browser load. Visitors who already have files cached or whose connection is faster than the simulated Slow 4G may see an earlier first paint.
            </li>
            <li>
              We measure FCP on the initial page load. Prefetching can make the next page feel faster, as can starting navigation on pointer-down or keeping data in memory. Those later navigations are outside this measurement.
            </li>
            <li>
              If the same build falls into different bands on different hosts, check the per-host results before attributing the difference to the framework. One host may have started with a cold cache or worker.
            </li>
            <li>
              Inlining CSS makes the first document larger because the styles are part of every HTML response. The browser can cache a separate stylesheet and use it again on the next page.
            </li>
          </ul>
          {noPortFw.length > 0 && <p>No Books port yet for {list(noPortFw.map((f) => f.id))}.</p>}
        </Callout>
        <p class="mt-8 text-sm text-ink-2">
          <NavLink to={{ route: "benchmark" }} class="link">Benchmark</NavLink> shows every Books port we measured, with FCP and the other metrics we collected.
          For documented support for speed features, see the{" "}
          <NavLink to={{ route: "home", hash: "matrix" }} class="link">
            capability matrix
          </NavLink>
          .
        </p>
      </Section>
    </>
  );
}
