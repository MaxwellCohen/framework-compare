## css-inlining

In the layout, read the stylesheet once when the module loads and write it into a `<style>`. `unsafeInnerHtml` skips escaping, which is safe because `routes/styles.css` is app code, not user input.

```ts
// components/Layout.ts
import { html, readTextFile, unsafeInnerHtml, type Html } from "@mastrojs/mastro";

const css = await readTextFile("routes/styles.css");

export const Layout = (props: { title: string; children: Html }) => html`
  <!doctype html>
  <html lang="en">
    <head>
      <title>${props.title}</title>
      <style>${unsafeInnerHtml(css)}</style>
    </head>
    <body>${props.children}</body>
  </html>
`;
```

Source: [Mastro: Routing, unprocessed static files](https://mastrojs.github.io/docs/routing/#unprocessed-static-files) · [Four ways to do component-scoped CSS](https://mastrojs.github.io/blog/2026-05-26-component-scoped-css-without-build-step/)

## font-optimization

Copy the Fontsource `.woff2` into `routes/_assets/` for fingerprinting, write the `@font-face`, and preload it with `asset()`.

```ts
// components/Layout.ts
import { asset, html } from "@mastrojs/mastro";

// routes/_assets/fonts/geist-latin-wght-normal.woff2 is copied from
// node_modules/@fontsource-variable/geist/files/
const geist = asset("fonts/geist-latin-wght-normal.woff2");

export const FontHead = () => html`
  <link rel="preload" href=${geist} as="font" type="font/woff2" crossorigin>
  <style>
    @font-face {
      font-family: "Geist Variable";
      font-weight: 100 900;
      font-display: swap;
      src: url(${geist}) format("woff2");
    }
  </style>
`;
```

Source: [Mastro guide: Bundling and pregenerating assets](https://mastrojs.github.io/guide/bundling-assets/) · [Fingerprinting assets](https://mastrojs.github.io/guide/caching-service-workers-streaming/#fingerprinting-assets-with-hash-based-file-names) · [Fontsource](https://fontsource.org)

## image-pipeline

The route registers `cover` and `cover2x` presets; the component builds the `srcset` by hand.

```ts
// routes/_images/[...slug].server.ts
import { createImagesRoute } from "@mastrojs/images";

export const { GET, getStaticPaths } = createImagesRoute({
  cover: { transform: (image) => image.resize(320, 480) },
  cover2x: { transform: (image) => image.resize(640, 960) },
});
export const pregenerate = true; // build them in `mastro generate --only-pregenerate`
```

```ts
// components/Cover.ts
import { html } from "@mastrojs/mastro";

export const Cover = (file: string, alt: string) => html`
  <img src=${`/_images/cover/${file}.webp`}
    srcset=${`/_images/cover2x/${file}.webp 2x`}
    width="320" height="480" alt=${alt} loading="lazy">
`;
```

Source: [Mastro guide: Transforming images](https://mastrojs.github.io/guide/bundling-assets/#transforming-images) · [@mastrojs/images](https://github.com/mastrojs/mastro/tree/main/libs/images)

## caching

Pass `Cache-Control` through `htmlToResponse`'s headers argument. A query cache that survives across isolates is hand-written per host.

```ts
// routes/[id].server.ts
import { htmlToResponse, type Handler } from "@mastrojs/mastro";
import { BookPage } from "../components/BookPage.ts";
import { getBookById } from "../lib/books.server.ts";

export const GET: Handler = async (req, ctx) => {
  const book = await getBookById(ctx.params.id!);
  return htmlToResponse(BookPage(book), book ? 200 : 404, {
    "Cache-Control": "public, max-age=0, s-maxage=300, stale-while-revalidate=86400",
  });
};
```

Source: [Mastro guide: HTTP caching](https://mastrojs.github.io/guide/caching-service-workers-streaming/#http-caching)

## route-prefetching

Add Speculation Rules to the layout so the browser prefetches same-origin links on hover or press.

```ts
// components/Layout.ts
import { html } from "@mastrojs/mastro";

export const SpeculationRules = () => html`
  <script type="speculationrules">
    { "prefetch": [{ "where": { "href_matches": "/*" }, "eagerness": "moderate" }] }
  </script>
`;
```

Source: [Mastro: Links to other pages](https://mastrojs.github.io/docs/routing/#links-to-other-pages) · [MDN: Speculation Rules API](https://developer.mozilla.org/en-US/docs/Web/API/Speculation_Rules_API)

## streaming-ssr

Leave the Promise in the template without `await`; the first chunk is everything above it.

```ts
// routes/index.server.ts
import { html, htmlToResponse, type Handler } from "@mastrojs/mastro";
import { Layout } from "../components/Layout.ts";
import { BookGrid } from "../components/BookGrid.ts";
import { getBooksPage } from "../lib/books.server.ts";

export const GET: Handler = (req) => {
  const books = getBooksPage(new URL(req.url).searchParams); // no await
  return htmlToResponse(Layout({
    title: "Books",
    children: html`
      <h1>Books</h1>
      ${books.then(BookGrid)}
    `,
  }));
};
```

Source: [Mastro: HTML streaming](https://mastrojs.github.io/docs/html-components/#html-streaming)

## early-hints

Add a preload `Link` header on the response; a CDN with Early Hints (Cloudflare) can turn it into a 103.

```ts
// routes/index.server.ts
import { asset, htmlToResponse, type Handler } from "@mastrojs/mastro";
import { HomePage } from "../components/HomePage.ts";

export const GET: Handler = (req) =>
  htmlToResponse(HomePage(req), 200, {
    Link: `<${asset("styles.css")}>; rel=preload; as=style`,
  });
```

Source: [Mastro guide: HTTP caching](https://mastrojs.github.io/guide/caching-service-workers-streaming/#http-caching) · [Cloudflare Early Hints](https://developers.cloudflare.com/cache/advanced-configuration/early-hints/)

## islands

The server markup mounts a custom element; the client module defines it with signals.

```ts
// components/ThemeToggle.ts (server)
import { html } from "@mastrojs/mastro";

export const ThemeToggle = () => html`
  <theme-toggle>
    <button data-onclick="toggle" data-bind="attributes.aria-pressed=dark">Dark mode</button>
  </theme-toggle>
  <script type="module" src="/theme-toggle.client.js"></script>
`;
```

```ts
// routes/theme-toggle.client.ts (browser; served as .client.js)
import { ReactiveElement, signal } from "@mastrojs/reactive";

customElements.define("theme-toggle", class extends ReactiveElement {
  dark = signal(document.documentElement.classList.contains("dark"));
  toggle() {
    this.dark.set((d) => !d);
    document.documentElement.classList.toggle("dark", this.dark());
  }
});
```

Source: [Reactive Mastro: Client-side rendering islands](https://mastrojs.github.io/reactive/usage/#client-side-rendering-islands) · [Reactive Mastro](https://mastrojs.github.io/reactive/)

## render-modes

`pregenerate` on a route builds that page when you run `mastro generate --only-pregenerate`.

```ts
// routes/about.server.ts — built by `mastro generate --only-pregenerate`
import { html, htmlToResponse } from "@mastrojs/mastro";

export const pregenerate = true;
export const GET = () => htmlToResponse(html`<h1>About</h1>`);
```

```json
// package.json
{ "scripts": { "build": "mastro generate --only-pregenerate", "start": "node server.ts" } }
```

Source: [Mastro: Static site generation vs server](https://mastrojs.github.io/docs/setup/#static-site-generation-vs-server) · [Mastro guide: Build step](https://mastrojs.github.io/guide/bundling-assets/#build-step)

## picture

Point each `<source>` at an `@mastrojs/images` preset for the crop or format.

```ts
// components/Hero.ts
import { html } from "@mastrojs/mastro";

export const Hero = () => html`
  <picture>
    <source media="(max-width: 640px)" srcset="/_images/hero-square/hero.jpg.webp">
    <source srcset="/_images/hero-wide/hero.jpg.webp" type="image/webp">
    <img src="/images/hero.jpg" width="1200" height="600" alt="Shelves of books">
  </picture>
`;
```

Source: [Mastro guide: Transforming images](https://mastrojs.github.io/guide/bundling-assets/#transforming-images)

## reactivity

The client module defines a custom element; the markup binds the signal with `data-bind`.

```ts
// routes/book-filters.client.ts
import { ReactiveElement, signal } from "@mastrojs/reactive";

customElements.define("rating-filter", class extends ReactiveElement {
  rating = signal(Number(this.querySelector("input")?.value ?? 0));
  update(e: Event) {
    this.rating.set(Number((e.target as HTMLInputElement).value));
  }
});
```

```html
<rating-filter>
  <input type="range" name="rating" min="0" max="5" step="0.5" value="3" data-oninput="update">
  <output data-bind="rating">3</output>
</rating-filter>
```

Source: [Reactive Mastro: usage](https://mastrojs.github.io/reactive/usage/) · [Reactive Mastro: reference](https://mastrojs.github.io/reactive/reference/)

## bundle-analysis

If you add esbuild as the bundling guide shows, ask it for a metafile and print its analysis.

```ts
// scripts/bundle.ts
import * as esbuild from "esbuild";

const result = await esbuild.build({
  entryPoints: ["client/app.ts"],
  bundle: true,
  minify: true,
  outdir: "routes/_assets",
  metafile: true,
});
console.log(await esbuild.analyzeMetafile(result.metafile));
```

Source: [Mastro guide: Bundling JavaScript](https://mastrojs.github.io/guide/bundling-assets/#bundling-javascript) · [esbuild: analyze](https://esbuild.github.io/api/#analyze)

## third-party-scripts

Load third-party scripts with `defer` or `async`, or inject the tag after the `load` event as below.

```ts
// components/Analytics.ts
import { html } from "@mastrojs/mastro";

export const Analytics = () => html`
  <script>
    addEventListener("load", () => {
      const s = document.createElement("script");
      s.src = "https://example-analytics.com/script.js";
      s.async = true;
      document.head.append(s);
    });
  </script>
`;
```

Source: [Mastro: Routing, unprocessed static files](https://mastrojs.github.io/docs/routing/#unprocessed-static-files)

## multi-host-deployment

The Node template wraps the handler with `srvx`; the Cloudflare template exports it as a Worker.

```ts
// server.ts (Node.js, from the basic-node template)
import { createFileRouterApp } from "@mastrojs/mastro/server";
import { FastResponse, serve } from "srvx";

export const app = createFileRouterApp();

if (import.meta.main) {
  globalThis.Response = FastResponse;
  serve({ fetch: app.createHandler() });
}
```

```ts
// server.ts (Cloudflare Workers, from the basic-cloudflare template)
import { Mastro } from "@mastrojs/mastro";
import { routes } from "./.routes.ts"; // written by `mastro write-file-routes`

export default { fetch: new Mastro({ routes }).createHandler() } satisfies ExportedHandler<Env>;
```

Source: [Mastro: Deploy to production](https://mastrojs.github.io/docs/deploy/) · [basic-cloudflare template](https://github.com/mastrojs/mastro/tree/main/examples/basic-cloudflare)

## service-worker

Write the worker in `routes/` so it precaches fingerprinted assets, and register it from the layout.

```ts
// routes/sw.client.ts (served as /sw.client.js)
const CACHE = "assets-v1";
const PRECACHE = ["/styles.css"];

self.addEventListener("install", (e: any) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(PRECACHE)));
});
self.addEventListener("fetch", (e: any) => {
  if (new URL(e.request.url).pathname.startsWith("/_assets/")) {
    e.respondWith(caches.match(e.request).then((r) => r ?? fetch(e.request)));
  }
});
```

```html
<script>navigator.serviceWorker?.register("/sw.client.js");</script>
```

Source: [Mastro guide: Service Workers](https://mastrojs.github.io/guide/caching-service-workers-streaming/#service-workers) · [Whatever happened to JS service workers?](https://mastrojs.github.io/blog/2026-03-09-whatever-happened-to-js-service-workers/)

## css-splitting

Give each component its own stylesheet and have the page link only the sheets of the components it renders.

```ts
// components/BookDetail.ts
import { html, type Html } from "@mastrojs/mastro";

export const BookDetailStyles = html`<link rel="stylesheet" href="/components/book-detail.css">`;

export const BookDetail = (book: { title: string; body: Html }) => html`
  <article class="book-detail"><h1>${book.title}</h1>${book.body}</article>
`;
```

```ts
// routes/[id].server.ts
import { htmlToResponse, type Handler } from "@mastrojs/mastro";
import { Layout } from "../components/Layout.ts";
import { BookDetail, BookDetailStyles } from "../components/BookDetail.ts";
import { getBookById } from "../lib/books.server.ts";

export const GET: Handler = async (req, ctx) => {
  const book = await getBookById(ctx.params.id!);
  return htmlToResponse(Layout({ title: book.title, head: BookDetailStyles, children: BookDetail(book) }));
};
```

Source: [Four ways to do component-scoped CSS without a complex build step](https://mastrojs.github.io/blog/2026-05-26-component-scoped-css-without-build-step/)
