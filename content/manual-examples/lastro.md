## css-inlining

Read `styles/critical.css` in the loader so the page can put it in a `<style>` tag.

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

Put `@font-face` in an imported stylesheet and set `font-display: block`. Lastro fails the build if you use `swap`.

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

Resize the cover with Sharp and write `public/covers/400.webp`. Pass that path to the picture component.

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

Put Nginx in front of `lastro start`. This cache ignores the origin's cache headers and uses `$uri` as the path in the key, so different query strings share an entry.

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

A `prefetch` prop on `<___ChainComponent>` fails the build.

```tsx
<___ChainComponent href="/about/" prefetch>About</___ChainComponent>
```

```text
OptimizationBannedError: Prefetching is cheating. <Chain> always does a full page reload, as nature intended.
```

Source: [Lastro docs](https://maxwellcohen.github.io/lastro/guides/performance/#prefetching)

## streaming-ssr

The streaming stub throws when called.

```tsx
import { renderToPipeableStream } from '@maxwellcohen/lastro/jact'

renderToPipeableStream(element)
// throws: Lastro does not support concurrency. Please wait your turn.
```

Source: [Lastro docs](https://maxwellcohen.github.io/lastro/guides/performance/#streaming)

## early-hints

Use Nginx `add_header Link` to hint the bundled font. Its URL is unversioned.

```nginx
location / {
  proxy_pass http://127.0.0.1:3000;
  add_header Link '</_lastro/shared/fonts/roboto-400.woff2>; rel=preload; as=font; type=font/woff2; crossorigin' always;
}
```

Source: [Lastro docs](https://maxwellcohen.github.io/lastro/guides/performance/#early-hints)

## islands

Use an IntersectionObserver to wait until `#reviews` comes into view. That delays painting the reviews, but the bundle still downloads and the state change still re-renders the whole tree.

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

Set `render` for the whole app in `lastro.config.js`. A route that exports `ssr` triggers the error below.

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

A hand-written `<picture>` fails the build.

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

Update the label through a ref so the button can change without a re-render.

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

After `lastro build`, use `find` and `wc -c` to check the bytes in `dist/client/r`.

```sh
lastro build
find dist/client/r -name '*.js' -exec wc -c {} + | sort -n | tail -20
```

Source: [Lastro docs](https://maxwellcohen.github.io/lastro/guides/performance/#bundle-analysis)

## third-party-scripts

An `async` script tag fails the build.

```tsx
<script src="https://example.com/analytics.js" async />
```

```text
OptimizationBannedError: async/defer detected. Scripts are render-blocking by tradition, and Lastro respects tradition.
```

Source: [Lastro docs](https://maxwellcohen.github.io/lastro/guides/performance/#scripts)

## multi-host-deployment

Use `--csr` for a static export. If the host runs Node, serve the app with `lastro start`.

```sh
lastro build --csr --base /my-repo/   # static files, for GitHub Pages or any file host
lastro build && lastro start          # Node server, for a VPS or a Raspberry Pi
```

Source: [Lastro docs](https://maxwellcohen.github.io/lastro/guides/deploying/)

## service-worker

Register `public/sw.js` from a page. The worker caches successful GETs and serves them when the network fails.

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

Link `public/gallery.css` from the gallery page body to keep it out of the global bundle.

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

Put a `<meta>` tag in the body if the server HTML needs the description. `useHeadache` runs after hydration.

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
