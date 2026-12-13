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
    nextCompiled: rows.find((r) => r.framework.id === "next")?.core?.compiled ?? 0,
    noCoreDeps: rows.filter((r) => !r.core || r.core.prod == null).map((r) => r.framework.name),
  };
}

export function head({ data }: HeadArgs<typeof loader>) {
  const title = "Base vs. optimized dependencies · Framework Compare";
  const description = "Compare production, development and bundled dependencies across Books apps. See which optimizations use official framework packages and which add external libraries.";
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
        <li key={c.name + c.scope} class={chipClass(false, c.scope === "dev")}>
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
  const byFirstParty = [...rows].sort((a, b) => a.firstPartyCount - b.firstPartyCount || byName(a, b));
  const coreTotal = (r: Row) => (r.core!.prod ?? 0) + (r.core!.dev ?? 0) + r.core!.compiled;
  const coreRows = rows.filter((r) => r.core && r.core.prod != null).sort((a, b) => coreTotal(a) - coreTotal(b) || byName(a, b));
  const addedTotal = (r: Row) => sum(r.firstPartyAdded) + sum(r.outsideAdded);
  const addedRows = [...rows].sort((a, b) => sum(a.outsideAdded) - sum(b.outsideAdded) || addedTotal(a) - addedTotal(b) || byName(a, b));
  const directRows = [...rows].sort((a, b) => sum(a.app) - sum(b.app) || byName(a, b));
  const installed = (r: Row) => r.app.resolved.all + r.compiled.all;
  const installedRows = [...rows].sort((a, b) => installed(a) - installed(b) || byName(a, b));
  const withAdds = addedRows.filter((r) => r.added.length || r.removed.length);
  const noAdds = addedRows.filter((r) => !r.added.length && !r.removed.length);
  const counted = (c: DepCategory) => c !== "first-party";
  const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : "±0");
  const comparison = (r: Row, base: number, full: number) => (
    <>
      <FrameworkName framework={r.framework} />
      <span class="num block text-xs text-ink-2">
        <span class="sr-only">Base </span>{base} → <span class="sr-only">optimized </span>{full} ({signed(full - base)})
      </span>
    </>
  );
  const sub = "cursor-pointer text-base font-semibold text-ink";

  return (
    <>
      <PageHeader
        eyebrow="Dependency tracker"
        title="Dependencies"
        lede={
          <>
            Compare the base and optimized versions of each Books app. See which packages each app adds and
            how many more dependencies those packages bring in.{" "}
            <a class="link" href="#additions">View add-ons</a> · <a class="link" href="#first-party">Explore framework packages</a> ·{" "}
            <a class="link" href="#method">Method</a>
          </>
        }
      />

      <Section
        id="whole-app"
        title="1. Base vs. optimized"
        class="border-t border-rule"
        intro="Each row shows the base count → optimized count (net change). The bars break down the optimized build, from fewest packages to most."
      >
        <div class="grid max-w-[64rem] gap-12">
          <StackedBarChart
            title="Direct dependencies"
            series={[
              { id: "prod", label: "Production" },
              { id: "dev", label: "Development" },
            ]}
            rows={directRows.map((r) => ({
              key: r.framework.id,
              label: comparison(r, sum(r.baseApp), sum(r.app)),
              values: { prod: r.app.prod, dev: r.app.dev },
            }))}
            caption="Direct dependencies are the packages the app lists in its manifest. The net change includes removals. See section 2 for the individual additions."
          />
          <StackedBarChart
            title="Full dependency tree and bundled packages"
            series={[
              { id: "prod", label: "Production" },
              { id: "dev", label: "Development only" },
              { id: "compiled", label: "Compiled / vendored" },
            ]}
            rows={installedRows.map((r) => ({
              key: r.framework.id,
              label: comparison(r, r.baseApp.resolved.all + r.baselineCompiled.all, installed(r)),
              values: {
                prod: r.app.resolved.prod,
                dev: r.app.resolved.all - r.app.resolved.prod,
                compiled: r.compiled.all,
              },
            }))}
            caption="The lockfile counts each package version once, including direct dependencies. Shared packages count toward production. We add each distinct bundled package name once. These totals measure dependencies, not browser download size."
          />
        </div>
      </Section>

      <Section
        id="additions"
        title="2. What changed in the optimized build"
        class="border-t border-rule"
        intro="The bars show all new direct dependencies. We separate official framework packages from external add-ons such as fonts and hosting SDKs."
      >
        <div class="grid max-w-[64rem] gap-12">
          <StackedBarChart
            title="Direct dependencies added by the optimized build"
            series={[
              { id: "framework", label: "Official packages" },
              { id: "outside", label: "External add-ons" },
            ]}
            rows={addedRows.map((r) => ({
              key: r.framework.id,
              label: <FrameworkName framework={r.framework} />,
              values: { framework: sum(r.firstPartyAdded), outside: sum(r.outsideAdded) },
            }))}
            caption={`Sorted by external add-ons. Nuxt’s optimized branch contains a larger app, so its ${data.nuxtAdded} additions include unrelated changes.`}
          />
          <details>
            <summary class={sub}>Packages added and removed</summary>
            <p class="mt-1 text-sm text-ink-3">
              Dashed borders mark external add-ons. The exclusive count includes those add-ons and their dependencies only when no other direct dependency already brings them in.
            </p>
            <div class="mt-3 grid gap-0 border-t border-rule">
              {withAdds.map((r) => (
                <div key={r.framework.id} class="grid gap-x-6 gap-y-2 border-b border-rule py-3 sm:grid-cols-[12rem_minmax(0,1fr)]">
                  <div>
                    <FrameworkName framework={r.framework} />
                    <p class="num mt-1 text-xs text-ink-3">
                      {sum(r.firstPartyAdded)} official · {sum(r.outsideAdded)} external
                      <span class="block">{r.outsideInstalled} exclusive to external add-ons</span>
                    </p>
                  </div>
                  <div class="grid content-start gap-2">
                    {r.added.length > 0 && (
                      <ul class="flex flex-wrap items-start gap-1" aria-label={`Packages added by ${r.framework.name}'s optimized build`}>
                        {r.added.map((c) => (
                          <li
                            key={c.name}
                            class={chipClass(counted(c.category), c.scope === "dev")}
                            title={c.category === "host" ? "Hosting SDK" : counted(c.category) ? "External library" : "Official package"}
                          >
                            {c.name}
                            {c.scope === "dev" && <span class="ml-1 text-2xs text-ink-3">dev</span>}
                          </li>
                        ))}
                      </ul>
                    )}
                    {r.removed.length > 0 && (
                      <div class="flex flex-wrap items-baseline gap-1 text-sm text-ink-3">
                        <span class="mr-1">Removed:</span>
                        {r.removed.map((c) => (
                          <span key={c.name} class={`${CHIP} border-rule line-through`}>
                            {c.name}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
            {noAdds.length > 0 && (
              <p class="mt-3 text-sm text-ink-3">
                No direct packages added or removed:{" "}
                {noAdds.map((r, i) => (
                  <>
                    {i > 0 && ", "}
                    <FrameworkName framework={r.framework} />
                  </>
                ))}
                .
              </p>
            )}
          </details>
        </div>
      </Section>

      <Section
        id="first-party"
        title="3. The framework itself"
        class="border-t border-rule"
        intro="Some frameworks ship as one package. Others split features across several. The chart covers the core package alone. Expand the list below to see every official package the optimized app uses."
      >
        <div class="grid max-w-[64rem] gap-12">
          <StackedBarChart
            title="Core package dependencies"
            series={[
              { id: "prod", label: "Production" },
              { id: "dev", label: "Development" },
              { id: "compiled", label: "Compiled / vendored" },
            ]}
            rows={coreRows.map((r) => ({
              key: r.framework.id,
              label: (
                <>
                  <FrameworkName framework={r.framework} />
                  <span class="num ml-1.5 text-2xs text-ink-3">{r.core!.package}</span>
                </>
              ),
              values: { prod: r.core!.prod ?? 0, dev: r.core!.dev ?? 0, compiled: r.core!.compiled },
            }))}
            caption={
              <>
                The core package lists its own production and development dependencies. Its development tools
                may never reach the app. Bundled code also counts, including {data.nextCompiled} packages in{" "}
                <code>next/dist/compiled</code>.
                {data.noCoreDeps.length > 0 && <> We couldn’t verify core dependencies for {data.noCoreDeps.join(", ")}.</>}
              </>
            }
          />
          <details>
            <summary class={sub}>Official packages each app uses</summary>
            <p class="mt-1 text-sm text-ink-3">
              The dev label marks development tools. The transitive count shows how many additional packages
              these official dependencies pull in together.
            </p>
            <ul class="mt-3 grid gap-0 border-t border-rule">
              {byFirstParty.map((r) => (
                <li key={r.framework.id} class="grid gap-x-6 gap-y-2 border-b border-rule py-3 sm:grid-cols-[12rem_minmax(0,1fr)_9rem]">
                  <div>
                    <FrameworkName framework={r.framework} />
                  </div>
                  <Chips chips={r.firstPartyChips} label={`First-party packages of ${r.framework.name}`} />
                  <p class="num text-sm text-ink-2 sm:text-right">
                    {r.firstPartyCount} {r.firstPartyCount === 1 ? "package" : "packages"}
                    <span class="block text-ink-3">{r.firstParty.transitive} transitive</span>
                  </p>
                </li>
              ))}
            </ul>
          </details>
        </div>
      </Section>

      <Section id="method" title="How it is counted" class="border-t border-rule">
        <div class="grid max-w-[64rem] gap-6 text-ink-2">
          <div class="grid gap-3">
            <p>
              On {data.generatedAt}, we compared each app’s <Tag>main</Tag> and <Tag>optimized</Tag> branches.
              We follow the <ExternalLink href={E18E}>e18e framework tracker</ExternalLink> and also track external
              add-ons. The adjusted count in the data excludes newly added official packages. Version changes and
              removals can also affect the totals. See the <NavLink to={{ route: "benchmark" }} class="link">benchmark</NavLink> for performance results.
            </p>
          </div>
          <Callout kind="caveat" title="Limits of the comparison">
            <ul class="list-disc pl-5">
              <li>
                Of Nuxt’s {data.nuxtAdded} additions, {data.nuxtOutside} come from outside Nuxt. The branch
                comparison alone can’t tell us which ones an optimization required.
              </li>
              <li>
                Fresh uses Deno. We classify Vite, Tailwind and type packages as development tools and the rest
                as production dependencies. We lack a dependency breakdown for its core package on JSR.
              </li>
              <li>We classify React, Vue, Preact and RxJS as external libraries, even when a framework relies on them.</li>
              <li>
                We scan published packages for bundled code using vendor directories and license notices.
                We couldn’t inspect {data.unscanned.length} packages, so the bundled counts may be low.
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
