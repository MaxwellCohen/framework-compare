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

function mode(values: number[]): number {
  const counts = new Map<number, number>();
  for (const v of values) counts.set(v, (counts.get(v) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1] || b[0] - a[0])[0]?.[0] ?? 0;
}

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
        order: f?.order ?? 999,
        firstPartyCount: sum(o.firstParty),
        firstParty: o.firstParty,
        firstPartyChips: o.dependencies.filter((d) => d.category === "first-party").map(chipOf),
        core: o.core,
        app: o.app,
        baseDirect: { prod: b.app.prod, dev: b.app.dev },
        baseFirstPartyCount: sum(b.firstParty),
        baseApp: b.app,
        added: op.added.map(chipOf),
        removed: op.removed.map(chipOf),
        firstPartyAdded: op.firstPartyAdded,
        outsideAdded: op.outsideAdded,
        outsideInstalled: op.outsideInstalled,
        adjusted: op.adjusted,
        adjustedTotal: sum(op.adjusted),
        compiled: o.compiled,
        baselineCompiled: b.compiled,
        optimizedCommit: o.commit,
        baselineCommit: b.commit,
      };
    })
    .sort((a, b) => a.adjustedTotal - b.adjustedTotal || a.framework.name.localeCompare(b.framework.name));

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
    /** The most common count of packages a Vite release inlines, across the ports. */
    viteCompiled: mode(dependencies.ports.flatMap((p) => p.optimized.compiled.carriers.filter((c) => c.package.startsWith("vite@")).map((c) => c.count))),
  };
}

export function head({ data }: HeadArgs<typeof loader>) {
  const title = "Dependencies: what each Books port installs · Framework Compare";
  const description = `How many packages each framework's Books demo app depends on, in its default build and its optimized build, as of ${data.generatedAt}. Follows e18e's split into the framework core, first-party packages and the whole app, plus what the optimization adds.`;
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
  const byFirstParty = [...rows].sort((a, b) => a.firstPartyCount - b.firstPartyCount || a.framework.name.localeCompare(b.framework.name));
  const byName = (a: Row, b: Row) => a.framework.name.localeCompare(b.framework.name);
  const coreTotal = (r: Row) => (r.core!.prod ?? 0) + (r.core!.dev ?? 0) + r.core!.compiled;
  const coreRows = rows.filter((r) => r.core && r.core.prod != null).sort((a, b) => coreTotal(a) - coreTotal(b) || byName(a, b));
  const directGrowth = (r: Row) => sum(r.app) - sum(r.baseApp);
  const directRows = [...rows].sort((a, b) => directGrowth(a) - directGrowth(b) || sum(a.app) - sum(b.app) || byName(a, b));
  const installed = (r: Row) => r.app.transitive.all + r.compiled.all;
  const baseInstalled = (r: Row) => r.baseApp.transitive.all + r.baselineCompiled.all;
  const installedGrowth = (r: Row) => installed(r) - baseInstalled(r);
  const installedRows = [...rows].sort((a, b) => installedGrowth(a) - installedGrowth(b) || installed(a) - installed(b) || byName(a, b));
  const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : "±0");
  /** Two bars per framework: the default build, then the optimized build joined under it. */
  const pair = (r: Row, growth: number, base: Record<string, number>, opt: Record<string, number>) => [
    {
      key: `${r.framework.id}-base`,
      label: (
        <>
          <FrameworkName framework={r.framework} />
          <span class="ml-1.5 text-2xs text-ink-3">default</span>
        </>
      ),
      values: base,
    },
    {
      key: `${r.framework.id}-opt`,
      joined: true,
      label: (
        <span class="text-2xs text-ink-3">
          optimized <span class={`num ${growth > 0 ? "font-semibold text-ink" : ""}`}>{signed(growth)}</span>
        </span>
      ),
      values: opt,
    },
  ];
  const withAdds = rows.filter((r) => r.added.length || r.removed.length);
  const noAdds = rows.filter((r) => !r.added.length && !r.removed.length);
  const counted = (c: DepCategory) => c !== "first-party";

  return (
    <>
      <PageHeader
        eyebrow="Dependency tracker"
        title="Dependencies"
        lede={`How many packages the Books demo app installs in each framework, in its default build and in its optimized build. Counted from the lockfiles on ${data.generatedAt}.`}
      />

      <Section
        id="intro"
        title="What is counted"
        intro={
          <>
            The same Books app is built in each framework, once with default settings (the <Tag>main</Tag> branch) and once
            optimized. We count what each build declares and what its lockfile resolves. The split follows the{" "}
            <ExternalLink href={E18E}>e18e framework-performance tracker</ExternalLink>, applied to a real app instead of a
            starter: the <strong>core</strong> package of the framework, the <strong>first-party</strong> packages the app
            installs, and the <strong>whole app</strong>.
          </>
        }
      >
        <div class="grid max-w-[64rem] gap-3 text-ink-2">
          <p>
            Our own addition is the <strong>optimization add-ons</strong>: what the optimized build installs that the
            default build does not. A first-party package added for an optimization, such as an image package from the
            framework team, is the framework's own feature, so it is not counted against it. A third-party library or a host
            SDK, such as Fontsource or a Netlify package, is counted. The adjusted columns are the optimized build's direct
            dependencies minus the first-party packages it added.
          </p>
          <p>
            React, Vue, Preact and rxjs count as third-party, as they do in e18e. For how the builds were measured for speed,
            see the{" "}
            <NavLink to={{ route: "benchmark" }} class="link">
              benchmark
            </NavLink>
            .
          </p>
        </div>
      </Section>

      <Section
        id="compare"
        title="Default vs optimized"
        class="border-t border-rule"
        intro="The core package chart is one bar per framework. The other two charts give each framework two bars, its default build and, under it, its optimized build, with the change in packages next to the label. Frameworks are sorted by that change, smallest first. Hover a segment for its count."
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
                What the framework's main package declares, plus the packages bundled inside its published files. Next.js
                ships {data.nextCompiled} packages pre-built in <code>next/dist/compiled</code>. The same split as e18e.
                {data.noCoreDeps.length > 0 && <> Not shown: {data.noCoreDeps.join(", ")} (its core package's dependencies are not published on npm).</>}
              </>
            }
          />
          <StackedBarChart
            title="Direct dependencies"
            series={[
              { id: "framework", label: "Framework packages" },
              { id: "other", label: "Other packages" },
              { id: "addons", label: "Optimization add-ons" },
            ]}
            rows={directRows.flatMap((r) =>
              pair(
                r,
                directGrowth(r),
                { framework: r.baseFirstPartyCount, other: sum(r.baseApp) - r.baseFirstPartyCount, addons: 0 },
                {
                  framework: r.firstPartyCount,
                  other: sum(r.app) - r.firstPartyCount - sum(r.outsideAdded),
                  addons: sum(r.outsideAdded),
                },
              ),
            )}
            caption="Prod and dev dependencies in package.json. Optimization add-ons are the host SDKs and third-party libraries the optimized build added. Framework packages it added for an optimization (such as an image package) count as framework packages, not as add-ons. Nuxt's optimized branch is a larger app, so most of its growth is not optimization."
          />
          <StackedBarChart
            title="Installed packages"
            series={[
              { id: "prod", label: "Production" },
              { id: "dev", label: "Development only" },
              { id: "compiled", label: "Compiled / vendored" },
            ]}
            rows={installedRows.flatMap((r) =>
              pair(
                r,
                installedGrowth(r),
                {
                  prod: r.baseApp.transitive.prod,
                  dev: r.baseApp.transitive.all - r.baseApp.transitive.prod,
                  compiled: r.baselineCompiled.all,
                },
                {
                  prod: r.app.transitive.prod,
                  dev: r.app.transitive.all - r.app.transitive.prod,
                  compiled: r.compiled.all,
                },
              ),
            )}
            caption={`Everything the lockfile installs under the direct dependencies, plus packages bundled inside any installed package. Most compiled packages are the ${data.viteCompiled} or so that each Vite release inlines. Next.js does not use Vite; its ${data.nextCompiled} sit inside the next package itself.`}
          />
        </div>
      </Section>

      <Section
        id="first-party"
        title="Where the framework comes in"
        class="border-t border-rule"
        intro="The framework team's packages the optimized build installs directly. Solid chips are production dependencies, outlined chips are dev. Transitive is every package the lockfile resolves under them. Fewest packages first."
      >
        <ul class="grid max-w-[64rem] gap-0 border-t border-rule">
          {byFirstParty.map((r) => (
            <li key={r.framework.id} class="grid gap-x-6 gap-y-2 border-b border-rule py-3 sm:grid-cols-[12rem_minmax(0,1fr)_12rem]">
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
      </Section>

      <Section
        id="additions"
        title="What the optimized build adds"
        class="border-t border-rule"
        intro="Packages in the optimized build that the default build does not have. A solid chip is a first-party package, which is the framework's own feature and is not counted. A dashed chip is a host SDK or third-party library, which is counted. Dev packages are marked."
      >
        <div class="grid max-w-[64rem] gap-0 border-t border-rule">
          {withAdds.map((r) => (
            <div key={r.framework.id} class="grid gap-x-6 gap-y-2 border-b border-rule py-3 sm:grid-cols-[12rem_minmax(0,1fr)]">
              <div>
                <FrameworkName framework={r.framework} />
                <p class="num mt-1 text-xs text-ink-3">
                  free {sum(r.firstPartyAdded)} · counted {sum(r.outsideAdded)}
                </p>
              </div>
              <div class="grid content-start gap-2">
                {r.added.length > 0 && (
                  <ul class="flex flex-wrap items-start gap-1" aria-label={`Packages added by ${r.framework.name}'s optimized build`}>
                    {r.added.map((c) => (
                      <li
                        key={c.name}
                        class={chipClass(counted(c.category), c.scope === "dev")}
                        title={counted(c.category) ? `${c.category}, counted` : "first-party, framework feature, not counted"}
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
            No change in dependencies:{" "}
            {noAdds.map((r, i) => (
              <>
                {i > 0 && ", "}
                <FrameworkName framework={r.framework} />
              </>
            ))}
            .
          </p>
        )}
      </Section>

      <Section id="caveats" title="Caveats" class="border-t border-rule">
        <Callout kind="caveat" title="Read the numbers with these in mind">
          <ul class="list-disc pl-5">
            <li>
              Nuxt's optimized branch is a different, larger app than its default build, so its add-ons include unrelated
              packages ({data.nuxtAdded} added, {data.nuxtOutside} of them counted). Compare its default build instead.
            </li>
            <li>
              Fresh runs on Deno and lists no prod or dev split. We split it by a heuristic: vite, tailwind and type packages
              are dev. Its core package comes from jsr, so its own dependencies are unknown.
            </li>
            <li>
              React, Vue, Preact and rxjs count as third-party, as in e18e, even where the framework is built on them.
            </li>
            <li>
              The whole-graph compiled scan reads the published files of each installed package from jsDelivr. It looks for
              compiled or vendor folders that have their own package.json or licence, and for licence lists of bundled
              dependencies. jsDelivr would not list {data.unscanned.length} packages (native workerd binaries and one preview tarball), so those are not scanned.
            </li>
            <li>
              Counts come from <code>origin/main</code> and <code>origin/optimized</code> of each port repo, at the commits in
              the data. Data date: {data.generatedAt}. The full data is in{" "}
              <a class="link" href="/api/dependencies.json">
                /api/dependencies.json
              </a>
              .
            </li>
          </ul>
        </Callout>
      </Section>
    </>
  );
}
