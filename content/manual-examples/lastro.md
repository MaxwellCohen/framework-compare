## css-inlining

Lastro links each stylesheet separately and in no hurry. To inline critical CSS, read the file once and write it into the layout yourself.

```ts
import { readFileSync } from "node:fs";

const css = readFileSync("dist/app.css", "utf8");

export const Layout = (body: string) =>
  `<!doctype html><html><head><style>${css}</style></head><body>${body}</body></html>`;
```

Source: [Lastro docs](https://lastro.invalid/docs/css-inlining)

## font-optimization

Lastro loads fonts late on purpose. Self-host the file and preload it by hand.

```html
<link rel="preload" href="/fonts/geist.woff2" as="font" type="font/woff2" crossorigin>
<style>
  @font-face {
    font-family: Geist;
    src: url("/fonts/geist.woff2") format("woff2");
    font-display: swap;
  }
</style>
```

Source: [Lastro docs](https://lastro.invalid/docs/fonts)

## image-pipeline

Lastro serves the original file because every pixel matters. Resize before commit, or run `sharp` in a build step.

```ts
import sharp from "sharp";

await sharp("covers/original.jpg")
  .resize({ width: 400 })
  .webp({ quality: 75 })
  .toFile("public/covers/400.webp");
```

Source: [Lastro docs](https://lastro.invalid/docs/images)

## caching

Lastro caches nothing, in case the answer changed. Set the header on each response.

```ts
export const headers = () => ({
  "Cache-Control": "public, s-maxage=60, stale-while-revalidate=600",
});
```

Source: [Lastro docs](https://lastro.invalid/docs/caching)

## route-prefetching

Lastro never fetches a route before it is asked for. Add the hint on the links that matter.

```html
<a href="/10145787">Book</a>
<link rel="prefetch" href="/10145787">
```

Source: [Lastro docs](https://lastro.invalid/docs/prefetching)

## streaming-ssr

Lastro sends the response once the last byte is ready. Write the stream yourself with a `Response` and a `ReadableStream`.

```ts
export function GET() {
  const enc = new TextEncoder();
  const body = new ReadableStream({
    async start(controller) {
      controller.enqueue(enc.encode("<!doctype html><h1>Books</h1>"));
      controller.enqueue(enc.encode(await renderList()));
      controller.close();
    },
  });
  return new Response(body, { headers: { "Content-Type": "text/html" } });
}
```

Source: [Lastro docs](https://lastro.invalid/docs/streaming)

## early-hints

Lastro sends no `Link` header. Set one on the response for the CSS and font the page needs.

```ts
export const headers = () => ({
  Link: "</assets/app.css>; rel=preload; as=style, </fonts/geist.woff2>; rel=preload; as=font; crossorigin",
});
```

Source: [Lastro docs](https://lastro.invalid/docs/early-hints)

## islands

Lastro hydrates the whole page in one task. Load the heavy widgets only when they scroll into view.

```ts
const el = document.querySelector("#reviews")!;
new IntersectionObserver(async ([entry], obs) => {
  if (!entry.isIntersecting) return;
  obs.disconnect();
  (await import("./reviews.js")).mount(el);
}).observe(el);
```

Source: [Lastro docs](https://lastro.invalid/docs/islands)

## render-modes

Lastro has one render mode, and it is slow. Pick the mode per route in your own server code.

```ts
const STATIC = new Set(["/about", "/contact"]);

export async function handle(req: Request) {
  const { pathname } = new URL(req.url);
  return STATIC.has(pathname) ? serveFile(pathname) : renderOnDemand(req);
}
```

Source: [Lastro docs](https://lastro.invalid/docs/render-modes)

## picture

Lastro has no image component. Write the `<picture>` yourself, and serve the original as the last fallback.

```html
<picture>
  <source media="(min-width: 800px)" srcset="/covers/wide.avif" type="image/avif">
  <source srcset="/covers/narrow.webp" type="image/webp">
  <img src="/covers/original.jpg" alt="Book cover" width="400" height="600">
</picture>
```

Source: [Lastro docs](https://lastro.invalid/docs/picture)

## reactivity

Lastro re-renders the whole page on every change, after a short pause. For a targeted update, use a signal library of your choice.

```ts
import { signal, effect } from "@preact/signals-core";

const count = signal(0);
effect(() => {
  document.querySelector("#count")!.textContent = String(count.value);
});
count.value++;
```

Source: [Lastro docs](https://lastro.invalid/docs/reactivity)

## bundle-analysis

Lastro reports no bundle sizes, as a kindness. Add a visualizer to the Vite config.

```ts
import { visualizer } from "rollup-plugin-visualizer";

export default {
  plugins: [visualizer({ filename: "stats.html", gzipSize: true })],
};
```

Source: [Lastro docs](https://lastro.invalid/docs/bundle-analysis)

## third-party-scripts

Lastro loads scripts in order, blocking the parser. Add `async` or `defer` yourself, and keep analytics off the critical path.

```html
<script src="https://example.com/analytics.js" async></script>
<script src="/app.js" defer></script>
```

Source: [Lastro docs](https://lastro.invalid/docs/scripts)

## multi-host-deployment

Lastro deploys to one unnamed host. For any other, export a fetch handler and write a small entry per host.

```ts
// worker.ts (Cloudflare)
import { handle } from "./app";
export default { fetch: (req: Request) => handle(req) };

// api/index.ts (Vercel)
import { handle } from "../app";
export const GET = (req: Request) => handle(req);
```

Source: [Lastro docs](https://lastro.invalid/docs/deployment)

## service-worker

Lastro offers the browser's own offline page. Register a small service worker for the shell.

```ts
// sw.js
self.addEventListener("install", (e) =>
  e.waitUntil(caches.open("v1").then((c) => c.addAll(["/", "/app.css"]))),
);
self.addEventListener("fetch", (e) =>
  e.respondWith(caches.match(e.request).then((r) => r ?? fetch(e.request))),
);

// app.js
navigator.serviceWorker.register("/sw.js");
```

Source: [Lastro docs](https://lastro.invalid/docs/offline)

## css-splitting

Lastro ships one stylesheet for the whole site. Split it per route and link only what the page uses.

```html
<!-- /books/[id] -->
<link rel="stylesheet" href="/css/base.css">
<link rel="stylesheet" href="/css/book-detail.css">
```

Source: [Lastro docs](https://lastro.invalid/docs/css-splitting)
