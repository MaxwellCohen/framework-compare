import { ExternalLink } from "../links.tsx";
import { Tag } from "../Page.tsx";
import { METRIC_NAME, type BenchMetricKey } from "./format.ts";

/* --------------------------------------------------------------------------
   One plain sentence per metric, its "good" threshold and the page that sets
   it. Thresholds checked against web.dev and the Lighthouse docs.
   -------------------------------------------------------------------------- */

interface Entry {
  key: BenchMetricKey;
  short: string;
  cwv?: boolean;
  text: string;
  good: string;
  source: { href: string; name: string };
}

const WEB_DEV = "https://web.dev/articles/";
const LH = "https://developer.chrome.com/docs/lighthouse/performance/";

const LAB: Entry[] = [
  {
    key: "perf",
    short: "Perf",
    text: "Lighthouse weights FCP, Speed Index, LCP, TBT, and CLS into one score out of 100, so one slow metric can pull the score down even when FCP is fast.",
    good: "90 or more",
    source: { href: `${LH}performance-scoring`, name: "Lighthouse performance scoring" },
  },
  {
    key: "fcp",
    short: "FCP",
    text: "How long from navigation until the first text or image is drawn. The FCP bands are built from this number.",
    good: "1.8 s or less",
    source: { href: `${WEB_DEV}fcp`, name: "web.dev: FCP" },
  },
  {
    key: "fcpObs",
    short: "Raw FCP",
    text: "Lighthouse estimates throttled FCP from a load it ran unthrottled. Raw FCP is when content appeared in that load, so you can hold the estimate up against the measurement.",
    good: "no set threshold",
    source: { href: "https://github.com/GoogleChrome/lighthouse/blob/main/docs/throttling.md", name: "Lighthouse: throttling" },
  },
  {
    key: "lcp",
    short: "LCP",
    cwv: true,
    text: "How long from navigation until the largest image, text block, or video in the viewport is drawn. That is the main content someone is waiting on.",
    good: "2.5 s or less",
    source: { href: `${WEB_DEV}lcp`, name: "web.dev: LCP" },
  },
  {
    key: "tbt",
    short: "TBT",
    text: "Between FCP and Time to Interactive, Lighthouse sums the time each main-thread task spends past its first 50 ms. Paint can be fast while that main-thread work still delays input.",
    good: "under 200 ms on mobile",
    source: { href: `${WEB_DEV}tbt`, name: "web.dev: TBT" },
  },
  {
    key: "cls",
    short: "CLS",
    cwv: true,
    text: "The worst burst of unexpected layout shift. A page can paint quickly and still jump under the reader, and this is the score for that.",
    good: "0.1 or less",
    source: { href: `${WEB_DEV}cls`, name: "web.dev: CLS" },
  },
  {
    key: "si",
    short: "SI",
    text: "How quickly the visible page fills in during load. It can lag FCP when the first paint was only a sliver of the layout.",
    good: "3.4 s or less on mobile",
    source: { href: `${LH}speed-index`, name: "Lighthouse: Speed Index" },
  },
  {
    key: "tti",
    short: "TTI",
    text: "How long until the page can reliably respond to input. Lighthouse 10 dropped TTI from the performance score, so it no longer moves Perf.",
    good: "under 5 s on mobile",
    source: { href: `${WEB_DEV}tti`, name: "web.dev: TTI" },
  },
  {
    key: "doc",
    short: "Doc",
    text: "Doc times the successful HTML request from start to finish. If the server is slow to start sending HTML, the browser waits longer to discover the URLs in it.",
    good: "no set threshold (TTFB good is 0.8 s or less)",
    source: { href: `${WEB_DEV}ttfb`, name: "web.dev: TTFB" },
  },
];

const FIELD: Entry[] = [
  {
    key: "inp",
    short: "INP",
    cwv: true,
    text: "How long a click, tap or key press delays the next paint. INP uses the slowest interaction after dropping one of the slowest for every 50 interactions.",
    good: "200 ms or less",
    source: { href: `${WEB_DEV}inp`, name: "web.dev: INP" },
  },
  {
    key: "ttfb",
    short: "TTFB",
    text: "How long from the start of navigation until the first byte of HTML arrives. The rest of the chain waits on this.",
    good: "0.8 s or less",
    source: { href: `${WEB_DEV}ttfb`, name: "web.dev: TTFB" },
  },
];

function List({ entries }: { entries: Entry[] }) {
  return (
    <dl class="grid gap-x-8 gap-y-4 sm:grid-cols-2 xl:grid-cols-3">
      {entries.map((e) => (
        <div key={e.key} class="min-w-0 border-t border-rule pt-3">
          <dt class="flex flex-wrap items-baseline gap-x-2 gap-y-1">
            <span class="num font-semibold text-ink">{e.short}</span>
            <span class="text-sm text-ink-2">{METRIC_NAME[e.key]}</span>
            {e.cwv && <Tag tone="quiet">Core Web Vital</Tag>}
          </dt>
          <dd class="mt-1 text-sm text-ink-2 text-pretty">{e.text}</dd>
          <dd class="mt-1 text-xs text-ink-3">
            Good: <span class="num text-ink">{e.good}</span> ·{" "}
            <ExternalLink href={e.source.href}>{e.source.name}</ExternalLink>
          </dd>
        </div>
      ))}
    </dl>
  );
}

/** Lab metrics, plus INP and TTFB when the run has field data. */
export function MetricGuide({ field = false }: { field?: boolean }) {
  return (
    <div class="grid gap-6">
      <List entries={LAB} />
      {field && (
        <div>
          <h3 class="eyebrow mb-2 !text-ink-2">Field data only</h3>
          <List entries={FIELD} />
        </div>
      )}
    </div>
  );
}
