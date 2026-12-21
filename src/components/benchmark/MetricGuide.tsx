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
    text: "Lighthouse gives different weights to FCP, Speed Index, LCP, TBT and CLS to calculate a score out of 100. A slow result on one metric can lower the score even when FCP is fast.",
    good: "90 or more",
    source: { href: `${LH}performance-scoring`, name: "Lighthouse performance scoring" },
  },
  {
    key: "fcp",
    short: "FCP",
    text: "FCP is the time from navigation until the browser first draws text or an image, and we group builds into FCP bands by it.",
    good: "1.8 s or less",
    source: { href: `${WEB_DEV}fcp`, name: "web.dev: FCP" },
  },
  {
    key: "fcpObs",
    short: "Raw FCP",
    text: "Raw FCP is when content first appeared in the unthrottled load. We show it alongside Lighthouse's FCP estimate, which uses that same load to simulate throttling.",
    good: "no set threshold",
    source: { href: "https://github.com/GoogleChrome/lighthouse/blob/main/docs/throttling.md", name: "Lighthouse: throttling" },
  },
  {
    key: "lcp",
    short: "LCP",
    cwv: true,
    text: "LCP measures the time from navigation until the browser draws the largest image, text block or video in the viewport. That paint is the main content someone is waiting on.",
    good: "2.5 s or less",
    source: { href: `${WEB_DEV}lcp`, name: "web.dev: LCP" },
  },
  {
    key: "tbt",
    short: "TBT",
    text: "From FCP until Time to Interactive, Lighthouse adds up the time each main-thread task spends beyond its first 50 ms. That work can delay input even on a page that paints quickly.",
    good: "under 200 ms on mobile",
    source: { href: `${WEB_DEV}tbt`, name: "web.dev: TBT" },
  },
  {
    key: "cls",
    short: "CLS",
    cwv: true,
    text: "CLS scores the worst burst of unexpected layout shifts, so it can be high even on a page that paints quickly.",
    good: "0.1 or less",
    source: { href: `${WEB_DEV}cls`, name: "web.dev: CLS" },
  },
  {
    key: "si",
    short: "SI",
    text: "Speed Index measures how quickly the visible page fills in. It can lag behind FCP when the first paint shows only a small part of the page.",
    good: "3.4 s or less on mobile",
    source: { href: `${LH}speed-index`, name: "Lighthouse: Speed Index" },
  },
  {
    key: "tti",
    short: "TTI",
    text: "TTI measures the time until the page can respond reliably to input. Lighthouse 10 removed TTI from the calculation for Perf, the performance score.",
    good: "under 5 s on mobile",
    source: { href: `${WEB_DEV}tti`, name: "web.dev: TTI" },
  },
  {
    key: "doc",
    short: "Doc",
    text: "We time the successful HTML request from the start of the request to the end of the download. When the server takes longer to send the HTML, the browser takes longer to find the URLs it contains.",
    good: "no set threshold (TTFB good is 0.8 s or less)",
    source: { href: `${WEB_DEV}ttfb`, name: "web.dev: TTFB" },
  },
];

const FIELD: Entry[] = [
  {
    key: "inp",
    short: "INP",
    cwv: true,
    text: "INP measures the time from the start of a click, tap or key press to the next paint. It drops one of the slowest interactions for every 50 and reports the slowest one left.",
    good: "200 ms or less",
    source: { href: `${WEB_DEV}inp`, name: "web.dev: INP" },
  },
  {
    key: "ttfb",
    short: "TTFB",
    text: "TTFB measures the time from the start of navigation until the first byte of HTML arrives. Until then, the browser can't read the document to find the resources it needs.",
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
