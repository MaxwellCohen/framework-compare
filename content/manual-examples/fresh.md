## caching

Put a TTL cache around each query and back it with the host's store. Set Cache-Control for the HTML in app middleware.

```ts
// lib/catalog-cache.server.ts
export function withTtlCache<Args extends unknown[], Result>(
  name: string,
  fn: (...args: Args) => Promise<Result>,
): (...args: Args) => Promise<Result> {
  // in-memory Map → Workers KV / Vercel getCache / Netlify Blobs → fn()
  return (...args: Args) => cacheLifeHours(`${name}:${JSON.stringify(args)}`, () => fn(...args))
}

// features/book/book-queries.server.ts
export const getBooksPage = withTtlCache('getBooksPage', getBooksPageUncached)

// main.ts
app.use(async (ctx) => {
  const res = await ctx.next();
  if (!res.headers.get("content-type")?.includes("text/html")) return res;
  const headers = new Headers(res.headers);
  headers.set("Cache-Control", hostDocumentCacheControl());
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers });
});
```

Source: [Fresh data fetching](https://usefresh.dev/docs/concepts/data-fetching)

## picture

Write the `<picture>` markup in a Preact component, and put each pre-encoded format and crop in `static/`.

```tsx
// components/Hero.tsx
export function Hero() {
  return (
    <picture>
      <source media="(min-width: 1000px)" type="image/avif" srcset="/hero-wide.avif" />
      <source media="(min-width: 1000px)" srcset="/hero-wide.jpg" />
      <source type="image/avif" srcset="/hero-tall.avif" />
      <img
        src="/hero-tall.jpg"
        alt="Shelves of books"
        width={750}
        height={1334}
        fetchPriority="high"
        decoding="async"
      />
    </picture>
  );
}
```

Source: [Fresh static files](https://usefresh.dev/docs/concepts/static-files)

## css-inlining

Import the stylesheet with Vite's `?inline` suffix in `_app.tsx` and render it in a `<style>` tag. Drop the import from `client.ts` so Vite stops adding the `<link>`.

```tsx
// routes/_app.tsx
import globalCss from "../assets/global.css?inline";
import { define } from "../utils.ts";

export default define.page(function App({ Component }) {
  return (
    <html lang="en">
      <head>
        <meta charset="utf-8" />
        {/* _app.tsx is server-only, so the CSS string never reaches an island bundle */}
        <style dangerouslySetInnerHTML={{ __html: globalCss }} />
        {/* … */}
      </head>
      <body f-client-nav>{/* … */}</body>
    </html>
  );
});

// client.ts
// import "./assets/global.css";  ← removed, or the <link> comes back
```

Source: [Vite: disabling CSS injection](https://vite.dev/guide/features#disabling-css-injection-into-the-page)

## render-modes

Set CDN Cache-Control in app middleware so you can give different routes different cache policies.

```ts
// main.ts
const modes: Record<string, string> = {
  "/about": "public, s-maxage=31536000",                    // "static": cached until redeploy
  "/": "public, s-maxage=60, stale-while-revalidate=86400", // "ISR": revalidate each minute
};

app.use(async (ctx) => {
  const res = await ctx.next();
  if (!res.headers.get("content-type")?.includes("text/html")) return res;
  const headers = new Headers(res.headers);
  headers.set("Cache-Control", modes[ctx.url.pathname] ?? "private, no-store"); // SSR
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers });
});

app.fsRoutes();
```

Source: [Fresh data fetching (response headers)](https://usefresh.dev/docs/concepts/data-fetching)

## route-prefetching

Put Speculation Rules in `_app.tsx` so browsers that support them can prefetch same-origin pages on hover, while other browsers ignore the block. The rules apply to full-page navigations, so links that use Fresh partials (`f-client-nav`) skip them.

```tsx
// routes/_app.tsx
const speculationRules = JSON.stringify({
  prefetch: [{
    where: { and: [
      { href_matches: "/*" },
      { not: { selector_matches: "[rel~=nofollow]" } },
    ] },
    eagerness: "moderate",
  }],
});

// … inside <head>:
<script type="speculationrules" dangerouslySetInnerHTML={{ __html: speculationRules }} />
```

Source: [MDN: speculationrules](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/script/type/speculationrules)

## third-party-scripts

In `_app.tsx`, put early scripts in `<head>` with `async` or `defer`. To wait until the browser is idle, inject the tag with an inline script, as we do for the theme in fresh-books.

```tsx
// routes/_app.tsx
const loadChatWhenIdle = `(window.requestIdleCallback||setTimeout)(function(){
  var s=document.createElement("script");s.src="https://widget.example.com/chat.js";s.async=true;
  document.head.appendChild(s);});`;

export default define.page(function App({ Component }) {
  return (
    <html lang="en">
      <head>
        {/* … */}
        <script async src="https://analytics.example.com/script.js" />      {/* parallel, non-blocking */}
        <script dangerouslySetInnerHTML={{ __html: loadChatWhenIdle }} />   {/* after load, at idle */}
      </head>
      {/* <head> sits outside <Partial>, so f-client-nav does not re-run these */}
      <body f-client-nav>{/* … */}</body>
    </html>
  );
});
```

Source: [Fresh head](https://usefresh.dev/docs/advanced/head)

## multi-host-deployment

Wrap `_fresh/server.js` after the build so each host gets an entry it can run. In fresh-books that means an edge function for Netlify and a Node handler with Build Output API config for Vercel.

```js
// scripts/netlify-edge.mjs
import server from "../_fresh/server.js";
export default (request) => server.fetch(request);

// scripts/adapt.mjs (runs after `vite build`; host picked by NETLIFY=1 | VERCEL=1)
if (host === "vercel") {
  await build({ ...common, entryPoints: ["scripts/vercel-handler.mjs"],
    outfile: `${out}/functions/index.func/index.mjs`, platform: "node", target: "node24" });
  await Deno.writeTextFile(`${out}/functions/index.func/.vc-config.json`, JSON.stringify({
    runtime: "nodejs24.x", handler: "index.mjs", launcherType: "Nodejs", supportsResponseStreaming: true,
  }));
  // … copy _fresh/client to static/, write config.json routes
} else if (host === "netlify") {
  await build({ ...common, entryPoints: ["scripts/netlify-edge.mjs"],
    outfile: "netlify/edge-functions/fresh.js", platform: "neutral", external: ["node:*"] });
}
```

Source: [Fresh deployment](https://usefresh.dev/docs/deployment)

## font-optimization

Declare Geist from Fontsource in `deno.json` and import it in `assets/global.css`.

```jsonc
// deno.json
"imports": {
  "@fontsource-variable/geist": "npm:@fontsource-variable/geist@^5.3.0"
}
```

```css
/* assets/global.css (imported from client.ts) */
@import '@fontsource-variable/geist';
@import 'tailwindcss';

@theme {
  --font-sans: 'Geist Variable', ui-sans-serif, system-ui, sans-serif;
}
```

Source: [Fontsource: Install](https://fontsource.org/docs/getting-started/install)

## image-pipeline

Add `vite-imagetools` to the Vite config so the about page can import AVIF and a `srcset` string.

```ts
// vite.config.ts
import { defineConfig } from "vite";
import { fresh } from "@fresh/plugin-vite";
import { imagetools } from "vite-imagetools";

export default defineConfig({
  plugins: [fresh(), imagetools()],
});
```

```tsx
// routes/about.tsx
import heroAvif from "../static/hero.jpg?format=avif&w=800";
import heroSrcset from "../static/hero.jpg?w=400;800;1200&format=webp&as=srcset";

export default function About() {
  return <img src={heroAvif} srcset={heroSrcset} sizes="100vw" alt="Shelves of books" width={800} />;
}
```

Source: [Fresh: Static files](https://usefresh.dev/docs/concepts/static-files)

## islands

Keep the layout on the server. Put `BookSearch` and the mobile drawer under `islands/` so those pieces can run in the browser.

```tsx
// routes/_layout.tsx
import BookSearch from '@/islands/BookSearch.tsx';
import MobileSidebar from '@/islands/MobileSidebar.tsx';
import MobileSidebarTrigger from '@/islands/MobileSidebarTrigger.tsx';
import { define } from '../utils.ts';

export default define.layout(function Layout({ Component, url }) {
  const current = searchParamsFromUrl(url.searchParams);
  return (
    <>
      <MobileSidebar pathname={url.pathname}>
        {/* server-rendered children passed into an island */}
        <BookSidebar current={current} idPrefix="mobile" mobile />
      </MobileSidebar>
      <header>
        <MobileSidebarTrigger />
        <BookSearch current={current} />
      </header>
      <main><Component /></main>
    </>
  );
});
```

Source: [Fresh: Islands](https://usefresh.dev/docs/concepts/islands)

## reactivity

Keep `mobileSidebarOpen` at module scope so the trigger and drawer islands can read the same signal.

```ts
// lib/catalog-nav.ts
import { signal } from '@preact/signals';
export const mobileSidebarOpen = signal(false);
```

```tsx
// islands/MobileSidebarTrigger.tsx
import { mobileSidebarOpen } from '@/lib/catalog-nav.ts';

export default function MobileSidebarTrigger() {
  return <button aria-label="Open filters" onClick={() => (mobileSidebarOpen.value = true)}>Filters</button>;
}

// islands/MobileSidebar.tsx
export default function MobileSidebar({ children }: { children?: ComponentChildren }) {
  const isOpen = mobileSidebarOpen.value;
  return <aside hidden={!isOpen}>{children}</aside>;
}
```

Source: [Fresh: Signals](https://usefresh.dev/docs/concepts/signals)

## bundle-analysis

Use `vite-plugin-inspect` to see transforms in dev. On a build, `rollup-plugin-visualizer` writes `stats.html`.

```ts
// vite.config.ts
import { defineConfig } from "vite";
import { fresh } from "@fresh/plugin-vite";
import inspect from "vite-plugin-inspect";
import { visualizer } from "rollup-plugin-visualizer";

export default defineConfig({
  plugins: [
    fresh(),
    inspect(), // dev UI at /__inspect
    visualizer({ filename: "stats.html", gzipSize: true }),
  ],
});
```

Source: [Fresh: Vite](https://usefresh.dev/docs/advanced/vite)

## service-worker

Put the worker in `static/sw.js` and register it with an inline script in `_app.tsx`.

```js
// static/sw.js
const CACHE = 'books-v1'; // change the name on each deploy

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || new URL(request.url).origin !== location.origin) return;
  // Network first, so pages stay current. The cached copy answers when offline.
  event.respondWith(
    fetch(request)
      .then((response) => {
        const copy = response.clone();
        caches.open(CACHE).then((cache) => cache.put(request, copy));
        return response;
      })
      .catch(() => caches.match(request)),
  );
});
```

```tsx
// routes/_app.tsx
const swScript = `if('serviceWorker' in navigator)addEventListener('load',function(){navigator.serviceWorker.register('/sw.js')});`;
// … in <head>
        <script dangerouslySetInnerHTML={{ __html: swScript }} />
```

Source: [Using Service Workers (MDN)](https://developer.mozilla.org/en-US/docs/Web/API/Service_Worker_API/Using_Service_Workers) · [Fresh static files](https://usefresh.dev/docs/concepts/static-files)

## early-hints

Set the hint in app middleware so HTML responses can preconnect to the font host. For a built file, get the hashed URL from the Vite manifest.

```ts
// main.ts
const LINK = '<https://fonts.gstatic.com>; rel=preconnect; crossorigin';

app.use(async (ctx) => {
  const res = await ctx.next();
  if (res.headers.get('content-type')?.includes('text/html')) res.headers.append('Link', LINK);
  return res;
});
```

Source: [Fresh middleware](https://usefresh.dev/docs/concepts/middleware)

## streaming-ssr

Return a `ReadableStream` from the route handler so the shell and a placeholder can go out while the query runs. When the grid is ready, send its HTML and a small script to swap it in. This page bypasses Fresh's layouts and islands.

```tsx
// routes/books.tsx
import { define } from "@/utils.ts";
import { renderToString } from "preact-render-to-string";

export const handler = define.handlers({
  GET() {
    const enc = new TextEncoder();
    const body = new ReadableStream({
      async start(controller) {
        controller.enqueue(enc.encode(
          `<!doctype html><html><head><link rel="stylesheet" href="/styles.css"></head>` +
          `<body><main id="grid">Loading…</main>`,
        ));
        const books = await getBooks();
        controller.enqueue(enc.encode(
          `<template id="grid-html">${renderToString(<BookGrid books={books} />)}</template>` +
          `<script>document.getElementById("grid").replaceWith(document.getElementById("grid-html").content)</script></body></html>`,
        ));
        controller.close();
      },
    });
    return new Response(body, { headers: { "Content-Type": "text/html; charset=utf-8" } });
  },
});
```

Source: [Fresh: Common patterns](https://usefresh.dev/docs/examples/common-patterns)

## css-splitting

Import `./detail.css` from the route file so only that route's HTML links it.

```tsx
// routes/[id].tsx
import './detail.css'; // linked only on this route

export default function BookPage() {
  return <article class="detail">…</article>;
}
```

Source: [Fresh: Vite](https://usefresh.dev/docs/advanced/vite)
