## picture

Write a `hero-image` tag and put each pre-encoded image file under `public/`.

```marko
// src/tags/hero-image.marko
export interface Input {
  alt: string;
  priority?: boolean;
}

<picture>
  <source media="(min-width: 1000px)" type="image/avif" srcset="/hero-wide.avif">
  <source media="(min-width: 1000px)" srcset="/hero-wide.jpg">
  <source type="image/avif" srcset="/hero-tall.avif">
  <img
    src="/hero-tall.jpg"
    alt=input.alt
    width=750
    height=1334
    decoding="async"
    fetchpriority=(input.priority ? "high" : undefined)
    loading=(input.priority ? "eager" : "lazy")
  >
</picture>
```

Source: [Marko native tags](https://markojs.com/docs/reference/native-tag)

## css-inlining

Import the layout CSS with Vite's `?inline` query so you can write the string out with `<html-style>`. In marko-books we use the same `$!{…}` form to write the theme script into `<html-script>`.

```marko
// src/routes/+layout.marko
import css from "../styles.css?inline"   // was: import "../styles.css"

<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    // emitted as a literal <style> in the streamed HTML; no stylesheet <link>
    <html-style>$!{css}</html-style>
    // …
  </head>
  <body>
    <${input.content}/>
  </body>
</html>
```

Source: [Vite: disabling CSS injection](https://vite.dev/guide/features#disabling-css-injection-into-the-page)

## render-modes

Set the mode in the route's `+meta.json` so the root middleware can set the CDN's Cache-Control header. We adapted the example from marko-books' `+middleware.ts`.

```ts
// src/routes/about/+meta.json   →  { "render": "static" }
// src/routes/+meta.json         →  { "render": "isr" }

// src/routes/+middleware.ts
const cacheControl: Record<string, string> = {
  static: "public, s-maxage=31536000",                // cached until redeploy
  isr: "public, s-maxage=60, stale-while-revalidate=86400",
};

export default Run.ALL(async (ctx, next) => {
  const res = await next();
  if (!res.headers.get("content-type")?.includes("text/html")) return res;
  const mode = (ctx.meta as { render?: string } | undefined)?.render;
  const headers = new Headers(res.headers);
  headers.set("Cache-Control", cacheControl[mode ?? ""] ?? "private, no-store"); // SSR
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers });
});
```

Source: [Marko Run file-based routing (+meta, +middleware)](https://markojs.com/docs/marko-run/file-based-routing)

## route-prefetching

Marko Run loads a full document on navigation, so put the Speculation Rules block in the layout. Browsers that support it can then prefetch same-origin links on hover, and other browsers ignore it.

```marko
// src/routes/+layout.marko
<head>
  // …
  <html-script type="speculationrules">
    {
      "prefetch": [{
        "where": { "and": [
          { "href_matches": "/*" },
          { "not": { "selector_matches": "[rel~=nofollow]" } }
        ]},
        "eagerness": "moderate"
      }]
    }
  </html-script>
</head>
```

Source: [MDN: speculationrules](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/script/type/speculationrules)

## third-party-scripts

Marko's `<script>` is a mount effect, so use `<html-script>` for a literal async tag. A `<script>` effect then loads the low-priority widget at browser idle.

```marko
// src/routes/+layout.marko
<head>
  // …
  // literal tag in the HTML: downloads in parallel, never blocks parsing
  <html-script async src="https://analytics.example.com/script.js"></html-script>
</head>
<body>
  <${input.content}/>
  // runs once in the browser after mount, then waits for idle
  <script>
    (window.requestIdleCallback || setTimeout)(() => {
      const s = document.createElement("script");
      s.src = "https://widget.example.com/chat.js";
      s.async = true;
      document.head.append(s);
    });
  </script>
</body>
```

Source: [Marko core tags](https://markojs.com/docs/reference/core-tag)

## font-optimization

Use Fontsource `@import` rules in `src/styles/global.css` to load Geist and Geist Mono.

```css
/* src/styles/global.css */
@import '@fontsource-variable/geist';
@import '@fontsource-variable/geist-mono';
@import 'tailwindcss';

@theme {
  --font-sans: 'Geist Variable', ui-sans-serif, system-ui, sans-serif;
  --font-mono: 'Geist Mono Variable', ui-monospace, monospace;
}
```

Source: [Fontsource: Install](https://fontsource.org/docs/getting-started/install)

## image-pipeline

Build the Netlify Image CDN URLs in the `book-cover` tag and allowlist the remote hosts in `netlify.toml`.

```marko
// src/tags/book-cover.marko
export interface Input { src: string; title: string; sizes: string; priority?: boolean }

static const WIDTHS = [160, 320, 640];
static function cdn(src: string, w: number) {
  return `/.netlify/images?url=${encodeURIComponent(src)}&w=${w}&q=75`;
}

<img
  src=cdn(input.src, 320)
  srcset=WIDTHS.map((w) => `${cdn(input.src, w)} ${w}w`).join(", ")
  sizes=input.sizes
  alt=input.title
  width=320 height=480
  loading=(input.priority ? "eager" : "lazy")
  fetchpriority=(input.priority ? "high" : undefined)
/>
```

```toml
# netlify.toml
[images]
  remote_images = ['https://images\.gr-assets\.com/.*']
```

Source: [Netlify: Image CDN overview](https://docs.netlify.com/build/image-cdn/overview/)

## caching

For a static build, give the adapter the exact `urls` to generate. In a server build, set `Cache-Control` in middleware.

```ts
// vite.config.ts (static build)
import { defineConfig } from "vite";
import marko from "@marko/run/vite";
import staticAdapter from "@marko/run-adapter-static";

export default defineConfig({
  plugins: [marko({ adapter: staticAdapter({ urls: ["/about", "/1"] }) })],
});
```

```ts
// src/routes/+middleware.ts (server build)
export default async (_ctx: unknown, next: () => Promise<Response>) => {
  const response = await next();
  if (!response.headers.get("content-type")?.includes("text/html")) return response;
  const headers = new Headers(response.headers);
  headers.set("Cache-Control", "public, max-age=0, must-revalidate");
  return new Response(response.body, { status: response.status, headers });
};
```

Source: [Marko Run: Adapters](https://markojs.com/docs/marko-run/adapters)

## islands

Set `load: "visible#reviews?rootMargin=200px"` on the reviews tag import to start loading it as the reviews section nears the viewport.

```marko
// src/routes/$id/+page.marko
import BookReviews from "<book-reviews>" with { load: "visible#reviews?rootMargin=200px" }

<book-detail book=$global.data.book/>

<section id="reviews">
  <BookReviews bookId=$global.data.book.id/>
</section>
```

Source: [Marko: Lazy loading](https://markojs.com/docs/reference/lazy-loading)

## reactivity

Keep the count in `<let>` and use `<const>` to derive the doubled value that the button displays.

```marko
// src/tags/counter.marko
<let/count=0>
<const/doubled=count * 2>

<button onClick() { count++ }>
  ${count} × 2 = ${doubled}
</button>
```

Source: [Marko: Why is Marko fast](https://markojs.com/docs/explanation/why-is-marko-fast)

## bundle-analysis

Put `rollup-plugin-visualizer` alongside the Marko plugin, then run `marko-run build` to produce `stats.html`.

```ts
// vite.config.ts
import { defineConfig } from "vite";
import marko from "@marko/run/vite";
import { visualizer } from "rollup-plugin-visualizer";

export default defineConfig({
  plugins: [
    marko(),
    visualizer({ filename: "stats.html", gzipSize: true, brotliSize: true }),
  ],
});
```

Source: [rollup-plugin-visualizer README](https://github.com/btd/rollup-plugin-visualizer)

## multi-host-deployment

Choose the adapter at build time by setting `CLOUDFLARE`, `NETLIFY` or `VERCEL`. If none is set, the config uses Node.

```ts
// vite.config.ts
import { defineConfig } from "vite";
import marko from "@marko/run/vite";

export default defineConfig(async () => {
  const adapter = process.env.CLOUDFLARE
    ? (await import("@marko/run-adapter-cloudflare")).default()
    : process.env.NETLIFY
      ? (await import("@marko/run-adapter-netlify")).default() // { edge: true } for Edge Functions
      : process.env.VERCEL
        ? (await import("@marko/run-adapter-vercel")).default()
        : (await import("@marko/run/adapter")).default();

  return { plugins: [marko({ adapter })] };
});
```

```sh
NETLIFY=1 marko-run build && netlify deploy --prod --no-build
```

Source: [Marko Run: Adapters](https://markojs.com/docs/marko-run/adapters)

## service-worker

Put a hand-written worker in `public/` and register it with an inline script in the root layout.

```js
// public/sw.js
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

```marko
// src/routes/+layout.marko
static const SW_SCRIPT = `if('serviceWorker' in navigator)addEventListener('load',function(){navigator.serviceWorker.register('/sw.js')});`;
// … in <head>
    <html-script>$!{SW_SCRIPT}</html-script>
```

Source: [Using Service Workers (MDN)](https://developer.mozilla.org/en-US/docs/Web/API/Service_Worker_API/Using_Service_Workers)

## early-hints

Set the preconnect for the font host in root middleware so it goes out with HTML responses. If the hint is for a hashed file, read the URL from the Vite manifest.

```ts
// src/routes/+middleware.ts
const LINK = '<https://fonts.gstatic.com>; rel=preconnect; crossorigin';

export default async (_ctx: unknown, next: () => Promise<Response>) => {
  const response = await next();
  if (response.headers.get('content-type')?.includes('text/html')) response.headers.append('Link', LINK);
  return response;
};
```

Source: [Marko Run: file-based routing](https://markojs.com/docs/marko-run/file-based-routing)

## streaming-ssr

Return the promises from the handler before they resolve. On the page, wrap each `<await>` in `<try>` with a placeholder.

```ts
// src/routes/+handler.ts
export const GET = Run.GET((ctx, next) => {
  const params = parseSearchParams(ctx.search ?? {});
  return next({
    books: loadBooksPage(params),   // not awaited
    count: loadBooksCount(params),  // not awaited
  });
});
```

```marko
// src/routes/+page.marko
<try>
  <await|books|=$global.data.books>
    <book-grid books=books/>
  </await>
  <@placeholder><book-grid-skeleton/></@placeholder>
  <@catch|err|><error-state title="Can't load books" body=err.message/></@catch>
</try>
```

Source: [Marko: Streaming](https://markojs.com/docs/explanation/streaming)

## css-splitting

Import `./detail.css` from the route page so only that route's HTML links it.

```marko
<!-- src/routes/$id/+page.marko -->
import "./detail.css"

<article class="detail">…</article>
```

Source: [Marko: styling](https://markojs.com/docs/guide/styling)
