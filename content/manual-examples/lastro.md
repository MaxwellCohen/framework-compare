## css-inlining

Lastro links every stylesheet and has no option to inline. To put critical rules in the HTML, read the file in the route's loader and write it into a `<style>` element.

```ts
// pages/index.server.ts
import { readFileSync } from 'node:fs'

export const loader = () => ({ css: readFileSync('styles/critical.css', 'utf8') })
```

```tsx
// pages/index.tsx
export default function HomeComponent({ css }: { css: string }) {
  return (
    <main>
      <style dangerouslySetInnerHTML={{ __html: css }} />
      <h1>Books</h1>
    </main>
  )
}
```

Source: [Lastro docs](https://maxwellcohen.github.io/lastro/guides/performance/#css-inlining)

## font-optimization

Lastro has no font API and bans preloading. Put the file in `public/` and write the `@font-face` rule in a CSS file the page imports. Use `font-display: block`, because `swap` fails the build.

```css
/* pages/fonts.css, imported with: import './fonts.css' */
@font-face {
  font-family: Geist;
  src: url("/fonts/geist.woff2") format("woff2");
  font-display: block;
}
body {
  font-family: Geist, "Lastro Sans", sans-serif;
}
```

Source: [Lastro docs](https://maxwellcohen.github.io/lastro/guides/performance/#fonts)

## image-pipeline

Lastro serves the original file at its original size, so resize and convert before the file reaches `public/`, then point the component at the result.

```ts
import sharp from "sharp";

await sharp("covers/original.jpg")
  .resize({ width: 400 })
  .webp({ quality: 75 })
  .toFile("public/covers/400.webp");
```

```tsx
<____Picture1000WordsComponent src="/covers/400.webp" alt="Book cover" />
```

Source: [Lastro docs](https://maxwellcohen.github.io/lastro/guides/images/)

## caching

Lastro sends `cache-control: no-store` on every response and has no setting. Cache in a reverse proxy in front of `lastro start`, ignore the origin's headers, and leave the query string out of the key, because `?v=` changes on every request.

```nginx
proxy_cache_path /var/cache/lastro keys_zone=lastro:10m;

server {
  location / {
    proxy_pass http://127.0.0.1:3000;
    proxy_cache lastro;
    proxy_cache_key "$scheme$host$uri";
    proxy_ignore_headers Cache-Control Expires;
    proxy_cache_valid 200 60s;
  }
}
```

Source: [Lastro docs](https://maxwellcohen.github.io/lastro/guides/performance/#caching)

## route-prefetching

Lastro has no supported way to prefetch. The `prefetch` prop, `<link rel="prefetch">` and Speculation Rules all fail the build, so this is what a manual attempt produces.

```tsx
<___ChainComponent href="/about/" prefetch>About</___ChainComponent>
```

```text
OptimizationBannedError: Prefetching is cheating. <Chain> always does a full page reload, as nature intended.
```

Source: [Lastro docs](https://maxwellcohen.github.io/lastro/guides/performance/#prefetching)

## streaming-ssr

Lastro sends each page whole. The streaming renderers are stubs, so there is nothing to write by hand.

```tsx
import { renderToPipeableStream } from '@maxwellcohen/lastro/jact'

renderToPipeableStream(element)
// throws: Lastro does not support concurrency. Please wait your turn.
```

Source: [Lastro docs](https://maxwellcohen.github.io/lastro/guides/performance/#streaming)

## early-hints

Lastro sends no `Link` header and has no API for headers. A reverse proxy can add one for a URL that does not change between requests, such as the bundled font. The versioned assets carry a `?v=` that changes on every request in a server build, so there is nothing stable to name.

```nginx
location / {
  proxy_pass http://127.0.0.1:3000;
  add_header Link '</_lastro/shared/fonts/roboto-400.woff2>; rel=preload; as=font; type=font/woff2; crossorigin' always;
}
```

Source: [Lastro docs](https://maxwellcohen.github.io/lastro/guides/performance/#early-hints)

## islands

Lastro hydrates the whole page, and `lazy` and `Suspense` throw. The closest thing is to defer rendering a heavy region until it scrolls into view. This delays the work, not the download, and the state change re-renders the whole tree.

```tsx
// pages/book.tsx
import { useCause, useCountry } from '@maxwellcohen/lastro/jact'

export default function BookComponent({ reviews }: { reviews: string[] }) {
  const [shown, setShown] = useCountry(false)
  useCause(() => {
    const el = document.querySelector('#reviews')
    if (!el) return undefined
    const watcher = new IntersectionObserver((entries) => {
      if (entries[0].isIntersecting) setShown(true)
    })
    watcher.observe(el)
    return () => watcher.disconnect()
  }, [])
  return <section id="reviews">{shown ? reviews.map((review) => <p key={review}>{review}</p>) : null}</section>
}
```

Source: [Lastro docs](https://maxwellcohen.github.io/lastro/guides/performance/#hydration-and-islands)

## render-modes

Lastro has one render mode per app, set with `render`. A route that exports `ssr` fails the build, so to mix modes you build the app twice, once as a static export and once as a Node server, and route between the two at your host.

```js
// lastro.config.js
module.exports = {
  thoroughness: 'maximum',
  bloat: true,
  adapters: [],
  render: 'server',
}
```

```sh
lastro build --csr --base /app/   # static export: empty shells, the browser renders
lastro build && lastro start      # Node server: rendered per request
```

```ts
// pages/dashboard.server.ts
export const ssr = false
```

```text
OptimizationBannedError: Per-route "ssr" detected in dashboard.server.ts. Render modes are an app-wide decision: set `render` in lastro.config.js.
```

Source: [Lastro docs](https://maxwellcohen.github.io/lastro/guides/performance/#render-modes)

## picture

Lastro bans `<picture>`, `<source>` and the props that select a format, so there is no way to write one. This is what the build says.

```tsx
<picture>
  <source srcSet="/covers/narrow.webp" type="image/webp" />
  <img src="/covers/original.jpg" alt="Book cover" />
</picture>
```

```text
OptimizationBannedError: Art direction detected. Every viewer gets the same picture, because we are all one family.
```

Source: [Lastro docs](https://maxwellcohen.github.io/lastro/guides/images/#banned-optimizations)

## reactivity

Lastro re-renders the whole tree on every state change, and a page that names the S-word fails the build, so a reactive library cannot be imported. A ref does not re-render, so you can write to the node yourself.

```tsx
// pages/tally.tsx
import { useReferee } from '@maxwellcohen/lastro/jact'

export default function ___TallyComponent() {
  const tally = useReferee(0)
  return (
    <button
      onClick={() => {
        tally.current += 1
        const label = document.querySelector('#tally')
        if (label) label.textContent = String(tally.current)
      }}
    >
      Tally: <span id="tally">0</span>
    </button>
  )
}
```

Source: [Lastro docs](https://maxwellcohen.github.io/lastro/guides/performance/#reactivity)

## bundle-analysis

Lastro has no analyzer and prints no sizes. Each route's modules are separate minified files, so list them and sort by size.

```sh
lastro build
find dist/client/r -name '*.js' -exec wc -c {} + | sort -n | tail -20
```

Source: [Lastro docs](https://maxwellcohen.github.io/lastro/guides/performance/#bundle-analysis)

## third-party-scripts

Lastro has no loading strategy. Scripts are synchronous, and `async`, `defer` and `type="module"` fail the build. This is what a manual attempt produces.

```tsx
<script src="https://example.com/analytics.js" async />
```

```text
OptimizationBannedError: async/defer detected. Scripts are render-blocking by tradition, and Lastro respects tradition.
```

Source: [Lastro docs](https://maxwellcohen.github.io/lastro/guides/performance/#scripts)

## multi-host-deployment

Lastro has two targets and no adapters. A static export runs on any file host, and the Node server runs on any host that can run Node. Vercel, Cloudflare and Netlify are refused.

```sh
lastro build --csr --base /my-repo/   # static files, for GitHub Pages or any file host
lastro build && lastro start          # Node server, for a VPS or a Raspberry Pi
```

Source: [Lastro docs](https://maxwellcohen.github.io/lastro/guides/deploying/)

## service-worker

Lastro builds no service worker. Put one in `public/` and register it from a page. This one keeps the last good response for each request and serves it when the network fails.

```js
// public/sw.js
self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  event.respondWith(
    fetch(event.request)
      .then((response) => {
        const copy = response.clone();
        caches.open("lastro-v1").then((cache) => cache.put(event.request, copy));
        return response;
      })
      .catch(() => caches.match(event.request)),
  );
});
```

```tsx
// pages/index.tsx
import { useCause } from '@maxwellcohen/lastro/jact'

export default function HomeComponent() {
  useCause(() => {
    navigator.serviceWorker.register('/sw.js')
  }, [])
  return <h1>Books</h1>
}
```

Source: [Lastro docs](https://maxwellcohen.github.io/lastro/guides/performance/#offline-support)

## css-splitting

Lastro puts every imported stylesheet into one global file that every page links. To keep a route's CSS out of it, do not import the file: put it in `public/` and link it from that page. The link renders in the body, and the global stylesheet still loads as well.

```css
/* public/gallery.css */
h1 { letter-spacing: 0.1em; }
```

```tsx
// pages/gallery.tsx
export default function _GalleryComponent() {
  return (
    <main>
      <link rel="stylesheet" href="/gallery.css" />
      <h1>Gallery</h1>
    </main>
  )
}
```

Source: [Lastro docs](https://maxwellcohen.github.io/lastro/guides/performance/#css-splitting)

## per-route-metadata

`useHeadache` sets the title and description in the browser after hydration, and the server HTML of every page has the title `Lastro`. A `<meta>` element in the page renders in the server HTML, in the body.

```tsx
// pages/about.tsx
import { useHeadache } from '@maxwellcohen/lastro/head'

export default function ___AboutComponent() {
  useHeadache({ title: 'About', description: 'About this app' })
  return (
    <main>
      <meta name="description" content="About this app" />
      <h1>About</h1>
    </main>
  )
}
```

Source: [Lastro docs](https://maxwellcohen.github.io/lastro/guides/head/)
