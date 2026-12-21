import type { HeadArgs, RouteComponentProps } from "@pracht/core";
import { Callout, ExternalLink, FrameworkName, NavLink, PageHeader, Section, StackedBarChart, Tag } from "../components/index.ts";
import type { DepCategory, DepEntry } from "../data/types.ts";
import { markdownAlternate, pageLd } from "../agents.ts";

const E18E = "https://github.com/e18e/framework-performance";

const CHIP = "inline-block rounded-xs border px-1 leading-4 whitespace-nowrap";
const chipClass = (counted: boolean, dev = false) =>
  counted
    ? `${CHIP} border-dashed border-rule text-ink-3`
    : dev
      ? `${CHIP} border-rule-strong text-ink-2`
      : `${CHIP} border-ink font-semibold text-ink`;

interface Chip {
  name: string;
  scope: "prod" | "dev";
  category: DepCategory;
}

const chipOf = (d: DepEntry): Chip => ({ name: d.name, scope: d.scope, category: d.category });
const sum = (c: { prod: number; dev: number }) => c.prod + c.dev;
const packages = (n: number) => `${n} ${n === 1 ? "package" : "packages"}`;

/** Everything the page prints, already grouped and sorted. */
export async function loader() {
  const { dependencies, frameworks } = await import("../data/index.ts");
  const fwById = new Map(frameworks.map((f) => [f.id, f]));

  const rows = dependencies.ports
    .map((p) => {
      const f = fwById.get(p.frameworkId);
      const o = p.optimized;
      const b = p.baseline;
      const op = p.optimization;
      return {
        framework: { id: p.frameworkId, name: f?.name ?? p.frameworkId, shortName: f?.shortName ?? p.frameworkId },
        firstPartyCount: sum(o.firstParty),
        firstParty: o.firstParty,
        firstPartyChips: o.dependencies.filter((d) => d.category === "first-party").map(chipOf),
        core: o.core,
        app: o.app,
        baseApp: b.app,
        added: op.added.map(chipOf),
        removed: op.removed.map(chipOf),
        firstPartyAdded: op.firstPartyAdded,
        outsideAdded: op.outsideAdded,
        outsideInstalled: op.outsideInstalled,
        compiled: o.compiled,
        baselineCompiled: b.compiled,
      };
    });

  const nuxt = rows.find((r) => r.framework.id === "nuxt");
  const nuxtPort = nuxt ? dependencies.ports.find((p) => p.frameworkId === "nuxt") : undefined;
  return {
    generatedAt: dependencies.generatedAt,
    unscanned: dependencies.unscanned,
    rows,
    nuxtAdded: nuxtPort ? nuxtPort.optimization.added.length : 0,
    nuxtOutside: nuxt ? sum(nuxt.outsideAdded) : 0,
  };
}

export function head({ data }: HeadArgs<typeof loader>) {
  const title = "Base vs. optimized dependencies · Framework Compare";
  const description = "See how many packages each Books port installs before and after we optimized it, and which of the added packages come from the framework team.";
  return {
    title,
    meta: [{ name: "description", content: description }],
    link: [markdownAlternate("/dependencies")],
    script: [pageLd("WebPage", "/dependencies", title, description)],
  };
}

type Row = Awaited<ReturnType<typeof loader>>["rows"][number];

function Chips({ chips, label }: { chips: Chip[]; label: string }) {
  if (!chips.length) return <span class="text-ink-3">none</span>;
  return (
    <ul class="flex flex-wrap items-start gap-1" aria-label={label}>
      {chips.map((c) => (
        <li key={c.name + c.scope} class={chipClass(c.category !== "first-party", c.scope === "dev")}>
          {c.name}
          {c.scope === "dev" && <span class="ml-1 text-2xs text-ink-3">dev</span>}
        </li>
      ))}
    </ul>
  );
}

export function Component({ data }: RouteComponentProps<typeof loader>) {
  const rows = data.rows;
  const byName = (a: Row, b: Row) => a.framework.name.localeCompare(b.framework.name);
  const installed = (r: Row) => r.app.resolved.all + r.compiled.all;
  const installedRows = [...rows].sort((a, b) => installed(a) - installed(b) || byName(a, b));
  const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : "±0");
  const comparison = (r: Row, base: number, full: number) => (
    <>
      <FrameworkName framework={r.framework} />
      <span class="num block text-xs text-ink-2">
        <span class="sr-only">Base </span>{base} → <span class="sr-only">optimized </span>{full} ({signed(full - base)})
      </span>
    </>
  );
  const breakdown = (r: Row) => (
    <details class="col-span-full text-sm text-ink-2">
      <summary class="cursor-pointer text-xs text-ink-2">
        Direct packages {sum(r.baseApp)} → {sum(r.app)} · External additions {sum(r.outsideAdded)}
      </summary>
      <div class="grid gap-3 py-3">
        <p>
          Production {r.baseApp.prod} → {r.app.prod} · Development {r.baseApp.dev} → {r.app.dev}
        </p>
        <div>
          <strong>New external packages</strong>
          <Chips chips={r.added.filter((c) => c.category !== "first-party")} label="External additions" />
          {r.outsideInstalled > 0 && (
            <p class="mt-1">These add-ons bring in {packages(r.outsideInstalled)} that nothing else in the app needs, counting the add-ons themselves.</p>
          )}
        </div>
        {sum(r.firstPartyAdded) > 0 && (
          <div>
            <strong>New official packages</strong>
            <Chips chips={r.added.filter((c) => c.category === "first-party")} label="Official additions" />
          </div>
        )}
        {r.removed.length > 0 && (
          <div>
            <strong>Removed packages</strong>
            <Chips chips={r.removed} label="Removed packages" />
          </div>
        )}
        <div>
          <strong>Official packages in the optimized app</strong>
          <p>{r.firstPartyCount} direct · {r.firstParty.transitive} transitive</p>
          <Chips chips={r.firstPartyChips} label="Official packages" />
        </div>
        {r.core && r.core.prod != null && (
          <p>
            <strong>{r.core.package}</strong> lists {packages(r.core.prod)} as production dependencies and{" "}
            {r.core.dev ?? "an unknown number"} as development dependencies. It bundles {packages(r.core.compiled)}.
          </p>
        )}
      </div>
    </details>
  );

  return (
    <>
      <PageHeader
        eyebrow="Dependency tracker"
        title="Dependencies"
        lede={
          <>
            Making an app faster can mean installing more packages. We counted what each Books port installs before and after
            we optimized it. Expand a row to see what changed and which packages come from the framework team.{" "}
            <a class="link" href="#method">Method</a>
          </>
        }
      />

      <Section
        id="whole-app"
        title="Base vs. optimized"
        class="border-t border-rule"
        intro="Under each framework's name you'll see its base total, its optimized total and the difference. The bar breaks down the optimized total. Compiled packages are ones that another package ships inside its own files."
      >
        <div class="grid max-w-[64rem] gap-12">
          <StackedBarChart
            title="Full dependency tree and bundled packages"
            series={[
              { id: "prod", label: "Production" },
              { id: "dev", label: "Development only" },
              { id: "compiled", label: "Compiled / vendored" },
            ]}
            rows={installedRows.map((r) => ({
              key: r.framework.id,
              details: breakdown(r),
              label: comparison(r, r.baseApp.resolved.all + r.baselineCompiled.all, installed(r)),
              values: {
                prod: r.app.resolved.prod,
                dev: r.app.resolved.all - r.app.resolved.prod,
                compiled: r.compiled.all,
              },
            }))}
            caption="We follow the direct dependencies through the lockfile and count each package version once. A version that production and development share counts as production. Each bundled package name counts once. These are installed packages, so the totals don't tell you how much the browser downloads."
          />
        </div>
      </Section>

      <Section id="method" title="How it is counted" class="border-t border-rule">
        <div class="grid max-w-[64rem] gap-6 text-ink-2">
          <div class="grid gap-3">
            <p>
              On {data.generatedAt}, we compared each port's <Tag>main</Tag> and <Tag>optimized</Tag> branches.
              We sort packages into the same groups as the <ExternalLink href={E18E}>e18e framework tracker</ExternalLink>, and we also track
              add-ons from outside the framework.
            </p>
            <p>
              The JSON data has an adjusted count too. It takes the direct dependencies of the optimized app and leaves out
              the official packages we added. Version changes and removals can also move the totals. To see how much faster
              the optimized apps are, go to the <NavLink to={{ route: "benchmark" }} class="link">benchmark</NavLink> page.
            </p>
          </div>
          <Callout kind="caveat" title="Limits of the comparison">
            <ul class="list-disc pl-5">
              <li>
                We added {data.nuxtAdded} packages to the Nuxt port, and {data.nuxtOutside} of them come from outside Nuxt.
                The lockfiles can't tell us which of those the optimizations needed.
              </li>
              <li>
                For Fresh on Deno, we count Vite, Tailwind and type packages as development dependencies and
                the rest as production. Its core package comes from JSR, and we don't have a dependency breakdown for it.
              </li>
              <li>We classify React, Vue, Preact and RxJS as external libraries, even when a framework relies on them.</li>
              <li>
                We look for bundled code in the vendor directories and license notices of published packages.
                We couldn't inspect {data.unscanned.length} packages, so the bundled counts may be low.
              </li>
              <li>
                <a class="link" href="/api/dependencies.json">Download the counts, package lists and source commits (JSON)</a>
              </li>
            </ul>
          </Callout>
        </div>
      </Section>
    </>
  );
}
