#!/usr/bin/env node
/**
 * Dependency tracker: what each Books port depends on, in its baseline (`main`)
 * and optimized build. Writes src/data/generated/dependencies.json.
 *
 *   node scripts/build-deps-data.mjs                 # ports in ../.. (books-demo)
 *   BENCH_SOURCE_DIR=/path node scripts/build-deps-data.mjs
 *   DEPS_OFFLINE=1 node scripts/build-deps-data.mjs  # use only content/compiled-deps.json
 *
 * The split follows e18e's framework-performance tracker
 * (github.com/e18e/framework-performance), applied to a real app instead of a
 * starter, plus one bucket e18e does not have:
 *
 * - app (e18e "starter"): every direct prod/dev dependency, the transitive
 *   packages the lockfile resolves under them, and names installed at more
 *   than one version (duplicates).
 * - core: the framework's main package (content/framework-packages.json):
 *   its own declared prod/dev dependencies, its transitive packages, and its
 *   compiled dependencies (packages vendored inside its published files, like
 *   Next.js's dist/compiled/*, Astro's vendor/ or Nuxt's inlinedDependencies).
 * - first-party: the framework team's packages the app uses. One package or
 *   five is the "where does the framework come in" question.
 * - optimization add-ons: what the optimized build adds over the baseline.
 *   A first-party package it adds is the framework's own feature and is not
 *   counted against it; a host SDK or third-party library is.
 *
 * Compiled dependencies are also counted across everything installed, since a
 * bundler pulled in transitively (Vite under Astro) vendors as much as a
 * direct one. Scans are cached per name@version in content/compiled-deps.json.
 */

import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const PROJECT = resolve(HERE, "..");
const SOURCE_DIR = process.env.BENCH_SOURCE_DIR ? resolve(process.env.BENCH_SOURCE_DIR) : resolve(HERE, "../..");
const OFFLINE = !!process.env.DEPS_OFFLINE;
const RULES = JSON.parse(readFileSync(resolve(PROJECT, "content/framework-packages.json"), "utf8"));
const CACHE_FILE = resolve(PROJECT, "content/compiled-deps.json");
const OUT_FILE = resolve(PROJECT, "src/data/generated/dependencies.json");

/** Port repo folder → framework id. Keep in step with APPS in build-data.mjs. */
const APPS = {
  "next-books": "next",
  "nuxt-books": "nuxt",
  "svelte-books": "sveltekit",
  "solid-books": "solidstart",
  "tanstack-books": "tanstack-start-react",
  "tanstack-solid-books": "tanstack-start-solid",
  "pracht-books": "pracht",
  "waku-books": "waku",
  "ember-books": "ember",
  "astro-books": "astro",
  "react-router-books": "react-router",
  "qwik-books": "qwik-city",
  "angular-books": "angular",
  "marko-books": "marko",
  "fresh-books": "fresh",
  "vike-books": "vike",
  "analog-books": "analog",
  "redwoodsdk-books": "redwoodsdk",
  "remix3-books": "remix",
  "mastro-books": "mastro",
};
const BRANCHES = ["main", "optimized"];

/** Deno ports have one import map; these imports are build tooling, not runtime. */
const DENO_DEV = ["vite", "tailwindcss", "@tailwindcss/vite", "@fresh/plugin-vite", "@types/*", "typescript"];

const problems = [];
const problem = (msg) => problems.push(msg);

// ---------------------------------------------------------------------------
// Classification
// ---------------------------------------------------------------------------

const matches = (name, patterns) => patterns.some((p) => (p.endsWith("*") ? name.startsWith(p.slice(0, -1)) : name === p));

for (const id of new Set(Object.values(APPS)))
  if (!RULES.frameworks[id]?.core) problem(`content/framework-packages.json: no core package for "${id}"`);

function category(name, fwId) {
  if (matches(name, RULES.frameworks[fwId]?.firstParty ?? [])) return "first-party";
  if (matches(name, RULES.host)) return "host";
  return "third-party";
}

// ---------------------------------------------------------------------------
// Git
// ---------------------------------------------------------------------------

function git(repo, args) {
  return execFileSync("git", ["-C", repo, ...args], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "ignore"],
    maxBuffer: 256 * 1024 * 1024,
  });
}

/** Prefer origin/<branch>: the deployed build is what was pushed. */
function gitShow(repo, branch, path) {
  for (const ref of [`origin/${branch}`, branch]) {
    try {
      return git(repo, ["show", `${ref}:${path}`]);
    } catch {}
  }
  return null;
}

function gitRev(repo, branch) {
  for (const ref of [`origin/${branch}`, branch]) {
    try {
      return git(repo, ["rev-parse", "--short", ref]).trim();
    } catch {}
  }
  return null;
}

// ---------------------------------------------------------------------------
// Lockfiles → a graph: { direct: Map<name, nodeId>, nodes: Map<nodeId, { key, deps: nodeId[] }> }
// `key` is name@version without peer suffixes; npm-only scans skip "jsr:" keys.
// ---------------------------------------------------------------------------

const unq = (s) => s.trim().replace(/^'(.*)'$/, "$1").replace(/^"(.*)"$/, "$1");
const stripPeers = (v) => v.replace(/\(.*$/, "");
/** pnpm writes "1.2.3(peer@…)" for a normal dep and "real-name@1.2.3" for an alias. */
const pnpmRef = (name, value) => (/^@?[^@/:()]+(?:\/[^@/:()]+)?@\d/.test(value) ? value : `${name}@${value}`);

/** Minimal reader for the parts of pnpm-lock.yaml v9 we need: importers['.'] and snapshots. */
function readPnpmLock(text) {
  const lines = text.split("\n");
  const direct = new Map();
  const nodes = new Map();
  let section = null;
  let kind = null;
  let current = null;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    let m;
    if (/^\S/.test(line)) {
      section = line.replace(/:.*$/, "");
      continue;
    }
    if (section === "importers" || section === "importer") {
      if ((m = line.match(/^  (\S.*):$/))) section = unq(m[1]) === "." ? "importer" : "importers";
      else if (section === "importer") {
        if ((m = line.match(/^    (\w+):$/))) kind = m[1];
        else if ((m = line.match(/^      (\S.*):$/))) current = unq(m[1]);
        else if ((m = line.match(/^        version: (.+)$/)) && !/^(link|file):/.test(unq(m[1])))
          direct.set(current, pnpmRef(current, unq(m[1])));
      }
      continue;
    }
    if (section === "snapshots" && (m = line.match(/^  (\S.*):(?: \{\})?$/))) {
      const id = unq(m[1]);
      const deps = [];
      for (i++; i < lines.length && lines[i].startsWith("    "); i++) {
        const d = lines[i].match(/^      (\S+?): (.+)$/);
        if (d && !/^(link|file):/.test(unq(d[2]))) deps.push(pnpmRef(unq(d[1]), unq(d[2])));
      }
      i--;
      nodes.set(id, { key: stripPeers(id), deps });
    }
  }
  return { direct, nodes };
}

/** package-lock.json v2/v3: resolve each dependency the way Node does, walking up node_modules folders. */
function readNpmLock(text) {
  const pkgs = JSON.parse(text).packages ?? {};
  const nodes = new Map();
  const direct = new Map();
  const resolveFrom = (path, dep) => {
    let base = path;
    for (;;) {
      const candidate = `${base ? `${base}/` : ""}node_modules/${dep}`;
      if (pkgs[candidate]) return pkgs[candidate].link ? pkgs[candidate].resolved : candidate;
      if (!base) return null;
      const at = base.lastIndexOf("/node_modules/");
      base = at < 0 ? "" : base.slice(0, at);
    }
  };
  for (const [path, info] of Object.entries(pkgs)) {
    if (!path || info.link) continue;
    const name = info.name ?? path.slice(path.lastIndexOf("node_modules/") + 13);
    const deps = Object.keys({ ...info.dependencies, ...info.optionalDependencies, ...info.peerDependencies })
      .map((d) => resolveFrom(path, d))
      .filter(Boolean);
    nodes.set(path, { key: `${name}@${info.version}`, deps });
  }
  const root = pkgs[""] ?? {};
  for (const d of Object.keys({ ...root.dependencies, ...root.devDependencies, ...root.optionalDependencies })) {
    const id = resolveFrom("", d);
    if (id) direct.set(d, id);
  }
  return { direct, nodes };
}

/** deno.lock v4/v5: npm entries list deps as "name" or "name@version"; jsr entries list specifiers. */
function readDenoLock(text, workspaceSpecs) {
  const lock = JSON.parse(text);
  const npm = lock.npm ?? {};
  const jsr = lock.jsr ?? {};
  const specs = lock.specifiers ?? {};
  const nodes = new Map();
  const direct = new Map();
  const npmId = (dep) => {
    if (npm[dep]) return `npm:${dep}`;
    const k = Object.keys(npm).find((k) => k.startsWith(`${dep}@`) && !k.slice(dep.length + 1).includes("@"));
    return k ? `npm:${k}` : null;
  };
  const specId = (spec) => {
    const m = spec.match(/^(npm|jsr):(@?[^@]+)@/);
    const v = specs[spec];
    return m && v ? `${m[1]}:${m[2]}@${v}` : null;
  };
  for (const [k, e] of Object.entries(npm))
    nodes.set(`npm:${k}`, {
      key: k.replace(/_.*$/, ""),
      deps: [...(e.dependencies ?? []), ...(e.optionalDependencies ?? [])].map(npmId).filter(Boolean),
    });
  for (const [k, e] of Object.entries(jsr)) nodes.set(`jsr:${k}`, { key: `jsr:${k}`, deps: (e.dependencies ?? []).map(specId).filter(Boolean) });
  for (const spec of workspaceSpecs) {
    const id = specId(spec);
    if (id) direct.set(spec.match(/^(?:npm|jsr):(@?[^@]+)/)[1], id);
  }
  return { direct, nodes };
}

/** Unique package keys reachable from the given node ids, roots included. */
function closure(lock, roots) {
  const seen = new Set();
  const stack = [...roots];
  while (stack.length) {
    const id = stack.pop();
    if (seen.has(id) || !lock.nodes.has(id)) continue;
    seen.add(id);
    stack.push(...lock.nodes.get(id).deps);
  }
  return new Set([...seen].map((id) => lock.nodes.get(id).key));
}

const keyName = (key) => key.slice(0, key.lastIndexOf("@"));
const keyVersion = (key) => key.slice(key.lastIndexOf("@") + 1);

function duplicates(keys) {
  const versions = new Map();
  for (const k of keys) versions.set(keyName(k), (versions.get(keyName(k)) ?? 0) + 1);
  return [...versions.values()].filter((n) => n > 1).length;
}

// ---------------------------------------------------------------------------
// Manifests → { prod: string[], dev: string[], lock, lockfile }
// ---------------------------------------------------------------------------

function readBuild(repo, branch) {
  const pkgText = gitShow(repo, branch, "package.json");
  if (pkgText) {
    const pkg = JSON.parse(pkgText);
    const prod = Object.keys({ ...pkg.dependencies, ...pkg.optionalDependencies }).sort();
    const dev = Object.keys(pkg.devDependencies ?? {})
      .filter((n) => !prod.includes(n))
      .sort();
    const pnpm = gitShow(repo, branch, "pnpm-lock.yaml");
    const npmLock = pnpm ? null : gitShow(repo, branch, "package-lock.json");
    const lock = pnpm ? readPnpmLock(pnpm) : npmLock ? readNpmLock(npmLock) : null;
    return { prod, dev, lock, lockfile: pnpm ? "pnpm-lock.yaml" : npmLock ? "package-lock.json" : null };
  }
  const denoText = gitShow(repo, branch, "deno.json");
  if (denoText) {
    const deno = JSON.parse(denoText);
    const nameOf = (spec) => spec.match(/^(?:npm|jsr):(@?[^@]+)/)[1];
    const names = Object.entries(deno.imports ?? {})
      .filter(([alias, spec]) => !alias.endsWith("/") && /^(npm|jsr):/.test(spec))
      .map(([, s]) => nameOf(s));
    const lockText = gitShow(repo, branch, "deno.lock");
    const lock = lockText ? readDenoLock(lockText, JSON.parse(lockText).workspace?.dependencies ?? []) : null;
    return {
      prod: names.filter((n) => !matches(n, DENO_DEV)).sort(),
      dev: names.filter((n) => matches(n, DENO_DEV)).sort(),
      lock,
      lockfile: lockText ? "deno.lock" : null,
    };
  }
  return null;
}

// ---------------------------------------------------------------------------
// Compiled (vendored) dependencies and core manifests, from published files on jsDelivr
// ---------------------------------------------------------------------------

const cache = existsSync(CACHE_FILE) ? JSON.parse(readFileSync(CACHE_FILE, "utf8")) : {};
delete cache._comment;

async function fetchText(url) {
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const res = await fetch(url);
      if (res.status === 404) return null;
      if (res.ok) return await res.text();
    } catch {}
    await new Promise((r) => setTimeout(r, 500 * (attempt + 1)));
  }
  throw new Error(`fetch failed: ${url}`);
}

/** "name@1.2.3" → ["name", "1.2.3"], or null for jsr, git and tarball entries. */
function splitKey(key) {
  const at = key.lastIndexOf("@");
  if (at <= 0 || key.startsWith("jsr:")) return null;
  const version = key.slice(at + 1);
  return /^\d/.test(version) ? [key.slice(0, at), version] : null;
}

/** name@version → { names, via }: packages vendored in its published files. */
async function scanCompiled(key) {
  if (cache[key]?.names) return cache[key];
  const nv = splitKey(key);
  if (!nv || OFFLINE) return null;
  const [name] = nv;
  const listing = await fetchText(`https://data.jsdelivr.com/v1/packages/npm/${key}?structure=flat`);
  const names = new Set();
  const via = new Set();
  if (listing) {
    const files = JSON.parse(listing).files.map((f) => f.name);
    // A vendored copy: a folder under compiled/ or vendor(ed)/ with its own package.json or licence.
    // Next.js keeps its own bundles there too as next-*; e18e skips those, so do we.
    for (const f of files) {
      const m = f.match(/\/(?:compiled|vendor|vendored)\/((?:@[^/]+\/)?[^/@]+)\/(?:package\.json|LICEN[SC]E[^/]*)$/i);
      if (m && m[1] !== name && !m[1].startsWith(`${name}-`)) {
        names.add(m[1]);
        via.add("compiled folder");
      }
    }
    // Bundlers (Vite, Rollup, …) list what they inline under "bundled dependencies" in the licence file.
    const licence = files.find((f) => /^\/LICEN[SC]E(\.md)?$/i.test(f));
    if (licence) {
      const text = (await fetchText(`https://cdn.jsdelivr.net/npm/${key}${licence}`)) ?? "";
      const at = text.search(/bundled dependencies/i);
      if (at >= 0) {
        for (const m of text.slice(at).matchAll(/^## (\S+)/gm)) if (m[1] !== name) names.add(m[1].replace(/,$/, ""));
        via.add("licence list");
      }
    }
  }
  cache[key] = { ...cache[key], names: [...names].sort(), via: [...via] };
  return cache[key];
}

/**
 * The core package as e18e reads it: declared deps from its package.json, and
 * compiled deps = every folder in its compiledDir (Next.js dist/compiled,
 * Astro dist/assets/utils/vendor; next-* bundles are Next's own) plus
 * Nuxt-style inlinedDependencies.
 */
async function coreManifest(key, compiledDir) {
  if (cache[key]?.manifest) return cache[key].manifest;
  const nv = splitKey(key);
  if (!nv || OFFLINE) return null;
  const text = await fetchText(`https://cdn.jsdelivr.net/npm/${key}/package.json`);
  if (!text) return null;
  const pkg = JSON.parse(text);
  const vendored = new Set();
  if (compiledDir) {
    const listing = await fetchText(`https://data.jsdelivr.com/v1/packages/npm/${key}?structure=flat`);
    const prefix = `/${compiledDir}/`;
    for (const f of listing ? JSON.parse(listing).files.map((f) => f.name) : []) {
      if (!f.startsWith(prefix)) continue;
      const m = f.slice(prefix.length).match(/^((?:@[^/]+\/)?[^/]+)\//);
      if (m && !m[1].startsWith(`${nv[0]}-`)) vendored.add(m[1]);
    }
  }
  const manifest = {
    prod: Object.keys(pkg.dependencies ?? {}).length,
    dev: Object.keys(pkg.devDependencies ?? {}).length,
    compiled: compiledDir || pkg.inlinedDependencies ? [...new Set([...vendored, ...Object.keys(pkg.inlinedDependencies ?? {})])].sort() : null,
  };
  cache[key] = { ...cache[key], manifest };
  return manifest;
}

async function pool(items, size, fn) {
  let next = 0;
  await Promise.all(
    Array.from({ length: size }, async () => {
      while (next < items.length) await fn(items[next++]);
    }),
  );
}

// ---------------------------------------------------------------------------
// Read every port
// ---------------------------------------------------------------------------

const ports = [];
for (const [app, fwId] of Object.entries(APPS)) {
  const repo = resolve(SOURCE_DIR, app);
  if (!existsSync(repo)) {
    console.warn(`warn: ${app} not found in ${SOURCE_DIR}, skipped`);
    continue;
  }
  const builds = {};
  for (const branch of BRANCHES) {
    const b = readBuild(repo, branch);
    if (!b) problem(`${app}@${branch}: no package.json or deno.json`);
    else if (!b.lock) problem(`${app}@${branch}: no lockfile`);
    else {
      const missing = [...b.lock.direct].filter(([, id]) => !b.lock.nodes.has(id)).map(([n]) => n);
      if (missing.length) console.warn(`warn: ${app}@${branch}: ${b.lockfile} has no entry for ${missing.join(", ")}`);
      builds[branch] = { ...b, commit: gitRev(repo, branch) };
    }
  }
  if (builds.main && builds.optimized) ports.push({ app, fwId, builds });
}

const toScan = new Set();
const cores = new Map();
for (const p of ports)
  for (const b of Object.values(p.builds)) {
    for (const k of closure(b.lock, b.lock.direct.values())) if (splitKey(k) && !cache[k]?.names) toScan.add(k);
    const coreId = b.lock.direct.get(RULES.frameworks[p.fwId].core);
    const coreKey = b.lock.nodes.get(coreId)?.key;
    if (coreKey) cores.set(coreKey, RULES.frameworks[p.fwId].compiledDir);
  }
console.log(`Scanning ${toScan.size} installed packages for compiled copies (${Object.keys(cache).length} cached)…`);
let failed = 0;
const tryScan = (fn) => async (k) => {
  try {
    await fn(k);
  } catch (e) {
    failed++;
    console.warn(`warn: ${e.message}`);
  }
};
// A listing jsDelivr will not serve (huge native binaries such as workerd) is recorded as unscanned, not retried every run.
await pool([...toScan], 12, async (k) => {
  try {
    await scanCompiled(k);
  } catch (e) {
    console.warn(`warn: ${e.message} (recorded as unscanned)`);
    cache[k] = { names: [], via: ["unscanned"] };
  }
});
await pool([...cores], 8, tryScan(async ([k, dir]) => (await scanCompiled(k), await coreManifest(k, dir))));
if (failed) console.warn(`warn: ${failed} fetches failed; rerun to fill them in`);

// ---------------------------------------------------------------------------
// Summaries
// ---------------------------------------------------------------------------

/** Compiled package names vendored by one package; for a core package, the wider e18e reading too. */
const compiledOf = (key) => [...new Set([...(cache[key]?.names ?? []), ...(cache[key]?.manifest?.compiled ?? [])])];

function summarize(fwId, b) {
  const { lock } = b;
  const idOf = (name) => lock.direct.get(name);
  const keyOf = (name) => lock.nodes.get(idOf(name))?.key ?? null;
  const deps = [
    ...b.prod.map((name) => ({ name, scope: "prod" })),
    ...b.dev.map((name) => ({ name, scope: "dev" })),
  ].map((d) => ({ ...d, version: keyOf(d.name) ? keyVersion(keyOf(d.name)) : null, category: category(d.name, fwId) }));
  const count = (list, scope) => list.filter((d) => d.scope === scope).length;
  /** Packages a set of direct deps pull in, the roots themselves excluded (as e18e counts "transitive"). */
  const transitiveOf = (names) => {
    const roots = names.map(idOf).filter((id) => id && lock.nodes.has(id));
    const rootKeys = new Set(roots.map((id) => lock.nodes.get(id).key));
    const all = closure(lock, roots);
    return { keys: all, count: [...all].filter((k) => !rootKeys.has(k)).length };
  };

  const prodNames = deps.filter((d) => d.scope === "prod").map((d) => d.name);
  const allNames = deps.map((d) => d.name);
  const appProd = transitiveOf(prodNames);
  const appAll = transitiveOf(allNames);

  const fp = deps.filter((d) => d.category === "first-party");
  const fpT = transitiveOf(fp.map((d) => d.name));

  const coreName = RULES.frameworks[fwId].core;
  const coreKey = keyOf(coreName);
  const coreT = coreKey ? transitiveOf([coreName]) : null;
  const manifest = coreKey ? cache[coreKey]?.manifest : null;
  const coreCompiled = coreKey ? (manifest?.compiled ?? cache[coreKey]?.names ?? []) : [];

  const vendored = (keys) => {
    const names = new Set();
    const carriers = [];
    for (const key of keys) {
      const list = compiledOf(key);
      if (!list.length) continue;
      list.forEach((n) => names.add(n));
      carriers.push({ package: key, count: list.length });
    }
    return { names, carriers: carriers.sort((a, b) => b.count - a.count) };
  };
  const vProd = vendored(appProd.keys);
  const vAll = vendored(appAll.keys);

  return {
    commit: b.commit,
    lockfile: b.lockfile,
    /** e18e "starter": the whole app. */
    app: {
      prod: count(deps, "prod"),
      dev: count(deps, "dev"),
      transitive: { prod: appProd.count, all: appAll.count },
      duplicates: duplicates(appAll.keys),
    },
    /** e18e "core": the framework's main package as published. */
    core: coreKey
      ? {
          package: coreName,
          version: keyVersion(coreKey),
          prod: manifest?.prod ?? null,
          dev: manifest?.dev ?? null,
          transitive: coreT.count,
          compiled: coreCompiled.length,
        }
      : null,
    /** e18e "first-party": the framework team's packages this app installs directly. */
    firstParty: {
      prod: count(fp, "prod"),
      dev: count(fp, "dev"),
      transitive: fpT.count,
      duplicates: duplicates(fpT.keys),
    },
    host: { prod: count(deps.filter((d) => d.category === "host"), "prod"), dev: count(deps.filter((d) => d.category === "host"), "dev") },
    thirdParty: {
      prod: count(deps.filter((d) => d.category === "third-party"), "prod"),
      dev: count(deps.filter((d) => d.category === "third-party"), "dev"),
    },
    /** Unique packages vendored inside anything installed (prod graph, and prod + dev). */
    compiled: { prod: vProd.names.size, all: vAll.names.size, carriers: vAll.carriers.slice(0, 10) },
    dependencies: deps,
    _keys: appAll.keys,
  };
}

const out = ports.map(({ app, fwId, builds }) => {
  const baseline = summarize(fwId, builds.main);
  const optimized = summarize(fwId, builds.optimized);
  const baseNames = new Set(baseline.dependencies.map((d) => d.name));
  const optNames = new Set(optimized.dependencies.map((d) => d.name));
  const added = optimized.dependencies.filter((d) => !baseNames.has(d.name));
  const removed = baseline.dependencies.filter((d) => !optNames.has(d.name));
  const outside = added.filter((d) => d.category !== "first-party");
  const count = (list, scope) => list.filter((d) => d.scope === scope).length;

  // Installed packages only the outside add-ons bring in: their closure minus everything else's.
  const lock = builds.optimized.lock;
  const outsideNames = new Set(outside.map((d) => d.name));
  const rest = optimized.dependencies.filter((d) => !outsideNames.has(d.name)).map((d) => lock.direct.get(d.name));
  const restKeys = closure(lock, rest.filter(Boolean));
  const outsideKeys = closure(lock, [...outsideNames].map((n) => lock.direct.get(n)).filter(Boolean));
  const outsideInstalled = [...outsideKeys].filter((k) => !restKeys.has(k)).length;

  const strip = (d) => ({ name: d.name, scope: d.scope, category: d.category });
  for (const b of [baseline, optimized]) delete b._keys;
  return {
    frameworkId: fwId,
    app,
    baseline,
    optimized,
    optimization: {
      added: added.map(strip),
      removed: removed.map(strip),
      firstPartyAdded: { prod: count(added, "prod") - count(outside, "prod"), dev: count(added, "dev") - count(outside, "dev") },
      outsideAdded: { prod: count(outside, "prod"), dev: count(outside, "dev") },
      /** Installed packages that only the outside add-ons pull in. */
      outsideInstalled,
      /**
       * Direct dependencies of the optimized build, not counting first-party
       * packages it added: the baseline plus what came from outside the framework.
       */
      adjusted: {
        prod: optimized.app.prod - (count(added, "prod") - count(outside, "prod")),
        dev: optimized.app.dev - (count(added, "dev") - count(outside, "dev")),
      },
    },
  };
});

if (problems.length) {
  for (const p of problems) console.error(`problem: ${p}`);
  process.exit(1);
}

// One line per package keeps the cache diffable.
const cacheLines = Object.entries(cache)
  .sort(([a], [b]) => a.localeCompare(b))
  .map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v)}`);
const cacheComment =
  "Cache for scripts/build-deps-data.mjs, per published name@version: names = packages vendored in its files (compiled/ or vendor/ folders with their own package.json or licence, and the 'bundled dependencies' list in the licence file); manifest = declared dependency counts and inlinedDependencies, fetched for core packages only. Safe to delete; the script refetches from jsDelivr.";
writeFileSync(CACHE_FILE, `{\n  "_comment": ${JSON.stringify(cacheComment)},\n${cacheLines.join(",\n")}\n}\n`);
const installedKeys = new Set(ports.flatMap((p) => Object.values(p.builds).flatMap((b) => [...closure(b.lock, b.lock.direct.values())])));
const unscanned = [...installedKeys].filter((k) => cache[k]?.via?.includes("unscanned")).sort();
writeFileSync(
  OUT_FILE,
  JSON.stringify({ generatedAt: new Date().toISOString().slice(0, 10), unscanned, ports: out }, null, 2) + "\n",
);
console.log(`Wrote ${out.length} ports to ${OUT_FILE.replace(PROJECT + "/", "")}`);
