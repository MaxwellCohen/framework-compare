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
  const byName = (a: Row, b: Row) => a.framework.name.localeCompare(b.framework.name);
  const byFirstParty = [...rows].sort((a, b) => a.firstPartyCount - b.firstPartyCount || byName(a, b));
  const coreTotal = (r: Row) => (r.core!.prod ?? 0) + (r.core!.dev ?? 0) + r.core!.compiled;
  const coreRows = rows.filter((r) => r.core && r.core.prod != null).sort((a, b) => coreTotal(a) - coreTotal(b) || byName(a, b));
  const addedTotal = (r: Row) => sum(r.firstPartyAdded) + sum(r.outsideAdded);
  const addedRows = [...rows].sort((a, b) => sum(a.outsideAdded) - sum(b.outsideAdded) || addedTotal(a) - addedTotal(b) || byName(a, b));
  const directRows = [...rows].sort((a, b) => sum(a.app) - sum(b.app) || byName(a, b));
  const installed = (r: Row) => r.app.transitive.all + r.compiled.all;
  const installedGrowth = (r: Row) => installed(r) - (r.baseApp.transitive.all + r.baselineCompiled.all);
  const installedRows = [...rows].sort((a, b) => installed(a) - installed(b) || byName(a, b));
  const withAdds = addedRows.filter((r) => r.added.length || r.removed.length);
  const noAdds = addedRows.filter((r) => !r.added.length && !r.removed.length);
  const counted = (c: DepCategory) => c !== "first-party";
  const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : "±0");
  const sub = "text-base font-semibold text-ink";

  return (
    <>
      <PageHeader
        eyebrow="Dependency tracker"
        title="Dependencies"
        lede={
          <>
            How many packages the Books demo app installs in each framework, counted from the lockfiles on {data.generatedAt}.
            The page answers three questions in order: what the framework itself brings, what its optimized build adds, and
            what the whole app installs. The split follows the <ExternalLink href={E18E}>e18e framework-performance tracker</ExternalLink>.{" "}
            <a class="link" href="#method">How it is counted</a> is at the end.
          </>
        }
      />

      <Section
        id="first-party"
        title="1. The framework itself"
        class="border-t border-rule"
        intro="What the framework's main package depends on, and how many of the framework team's packages the app installs. One package is a different story from twenty."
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
                What the main package declares, plus the packages bundled inside its published files. Next.js ships{" "}
                {data.nextCompiled} packages pre-built in <code>next/dist/compiled</code>. The same split as e18e.
                {data.noCoreDeps.length > 0 && <> Not shown: {data.noCoreDeps.join(", ")} (its core package's dependencies are not published on npm).</>}
              </>
            }
          />
          <div>
            <h3 class={sub}>Framework packages the app installs</h3>
            <p class="mt-1 text-sm text-ink-3">
              Solid chips are production dependencies, outlined chips are dev. Transitive is every package the lockfile resolves
              under them. Fewest first.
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
          </div>
        </div>
      </Section>

      <Section
        id="additions"
        title="2. What optimizing adds"
        class="border-t border-rule"
        intro="Packages in the optimized build that the default build does not have. Framework packages are the framework's own features and are not counted against it. Host SDKs and third-party libraries, such as Fontsource, are counted."
      >
        <div class="grid max-w-[64rem] gap-12">
          <StackedBarChart
            title="Direct dependencies added by the optimized build"
            series={[
              { id: "framework", label: "Framework packages (not counted)" },
              { id: "outside", label: "Outside packages (counted)" },
            ]}
            rows={addedRows.map((r) => ({
              key: r.framework.id,
              label: <FrameworkName framework={r.framework} />,
              values: { framework: sum(r.firstPartyAdded), outside: sum(r.outsideAdded) },
            }))}
            caption={`Sorted by counted packages, fewest first. Nuxt's optimized branch is a larger app, so most of its ${data.nuxtAdded} additions are not optimizations.`}
          />
          <div>
            <h3 class={sub}>Which packages</h3>
            <p class="mt-1 text-sm text-ink-3">
              Solid chip: framework package, not counted. Dashed chip: outside package, counted. Dev packages are marked.
            </p>
            <div class="mt-3 grid gap-0 border-t border-rule">
              {withAdds.map((r) => (
                <div key={r.framework.id} class="grid gap-x-6 gap-y-2 border-b border-rule py-3 sm:grid-cols-[12rem_minmax(0,1fr)]">
                  <div>
                    <FrameworkName framework={r.framework} />
                    <p class="num mt-1 text-xs text-ink-3">
                      not counted {sum(r.firstPartyAdded)} · counted {sum(r.outsideAdded)}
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
          </div>
        </div>
      </Section>

      <Section
        id="whole-app"
        title="3. The whole app"
        class="border-t border-rule"
        intro="The optimized build of each app: what its package.json lists, and everything that list installs. Fewest first."
      >
        <div class="grid max-w-[64rem] gap-12">
          <StackedBarChart
            title="Direct dependencies"
            series={[
              { id: "framework", label: "Framework packages" },
              { id: "other", label: "Other packages" },
              { id: "addons", label: "Optimization add-ons" },
            ]}
            rows={directRows.map((r) => ({
              key: r.framework.id,
              label: <FrameworkName framework={r.framework} />,
              values: {
                framework: r.firstPartyCount,
                other: sum(r.app) - r.firstPartyCount - sum(r.outsideAdded),
                addons: sum(r.outsideAdded),
              },
            }))}
            caption="Prod and dev dependencies in package.json. Optimization add-ons are the counted packages from section 2."
          />
          <StackedBarChart
            title="Installed packages"
            series={[
              { id: "prod", label: "Production" },
              { id: "dev", label: "Development only" },
              { id: "compiled", label: "Compiled / vendored" },
            ]}
            rows={installedRows.map((r) => ({
              key: r.framework.id,
              label: (
                <>
                  <FrameworkName framework={r.framework} />
                  <span class="num ml-1.5 text-2xs text-ink-3">{signed(installedGrowth(r))} vs default</span>
                </>
              ),
              values: {
                prod: r.app.transitive.prod,
                dev: r.app.transitive.all - r.app.transitive.prod,
                compiled: r.compiled.all,
              },
            }))}
            caption={`Everything the lockfile installs, plus packages bundled inside any installed package. Most compiled packages are the ${data.viteCompiled} or so that each Vite release inlines; Next.js does not use Vite, and its ${data.nextCompiled} sit inside the next package.`}
          />
        </div>
      </Section>

      <Section id="method" title="How it is counted" class="border-t border-rule">
        <div class="grid max-w-[64rem] gap-6 text-ink-2">
          <div class="grid gap-3">
            <p>
              The same Books app is built in each framework, once with default settings (the <Tag>main</Tag> branch) and once
              optimized. We count what each build declares and what its lockfile resolves, split as e18e does: the{" "}
              <strong>core</strong> package, the <strong>first-party</strong> packages and the <strong>whole app</strong>. The{" "}
              <strong>optimization add-ons</strong> are our own addition. For how the builds were measured for speed, see the{" "}
              <NavLink to={{ route: "benchmark" }} class="link">
                benchmark
              </NavLink>
              .
            </p>
          </div>
          <Callout kind="caveat" title="Read the numbers with these in mind">
            <ul class="list-disc pl-5">
              <li>
                Nuxt's optimized branch is a different, larger app than its default build, so its additions include unrelated
                packages ({data.nuxtAdded} added, {data.nuxtOutside} of them counted).
              </li>
              <li>
                Fresh runs on Deno and lists no prod or dev split. We split it by a heuristic: vite, tailwind and type packages
                are dev. Its core package comes from jsr, so its own dependencies are unknown.
              </li>
              <li>React, Vue, Preact and rxjs count as third-party, as in e18e, even where the framework is built on them.</li>
              <li>
                The compiled scan reads the published files of each installed package from jsDelivr. It looks for compiled or
                vendor folders that have their own package.json or licence, and for licence lists of bundled dependencies.
                jsDelivr would not list {data.unscanned.length} packages (native workerd binaries and one preview tarball), so
                those are not scanned.
              </li>
              <li>
                Counts come from <code>origin/main</code> and <code>origin/optimized</code> of each port repo, at the commits in
                the data. The full data is in{" "}
                <a class="link" href="/api/dependencies.json">
                  /api/dependencies.json
                </a>
                .
              </li>
            </ul>
          </Callout>
        </div>
      </Section>
    </>
  );
}
