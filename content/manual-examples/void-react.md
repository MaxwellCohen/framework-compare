## css-inlining

Use Vite's `?inline` query to get the stylesheet as text and put it in a `<style href precedence>` tag, which React 19 hoists into `<head>`. Because the import is inline, Void has no stylesheet `<link>` to add.

```tsx
// pages/about.tsx
import criticalCss from './critical.css?inline'

export default function About() {
  return (
    <main>
      <style href="about-critical" precedence="default">{criticalCss}</style>
      <h1>About</h1>
    </main>
  )
}
```

Source: [Vite: Disabling CSS injection into the page](https://vite.dev/guide/features#disabling-css-injection-into-the-page) · [Void: Head](https://void.cloud/guide/pages-routing/head)

## font-optimization

Import a Fontsource package, then preload its `.woff2` from the page's `head` with a `?url` import.

```ts
// pages/index.server.ts
import '@fontsource-variable/geist' // @font-face with font-display: swap
import fontUrl from '@fontsource-variable/geist/files/geist-latin-wght-normal.woff2?url'
import { defineHead } from 'void'

export const head = defineHead(() => ({
  link: [{ rel: 'preload', href: fontUrl, as: 'font', type: 'font/woff2', crossorigin: 'anonymous' }],
}))
```

Source: [Fontsource: Install](https://fontsource.org/docs/getting-started/install) · [Void: Head](https://void.cloud/guide/pages-routing/head)

## image-pipeline

Local covers use `vite-imagetools` query imports for the `srcset`; set `width`, `height` and `loading` on the `<img>`.

```tsx
// components/Cover.tsx
import srcset from './cover.jpg?w=320;640;960&format=webp&as=srcset'
import fallback from './cover.jpg?w=640&format=webp'

export function Cover({ title }: { title: string }) {
  return (
    <img src={fallback} srcSet={srcset} sizes="320px" width={320} height={480} loading="lazy" decoding="async" alt={title} />
  )
}
```

Source: [vite-imagetools](https://github.com/JonasKruckenberg/imagetools) · [Unpic](https://unpic.pics/img/)

## picture

Each `?as=srcset` import feeds one `<source>`; the `<img>` is the fallback.

```tsx
// components/Cover.tsx
import avif from './cover.jpg?w=320;640;960&format=avif&as=srcset'
import webp from './cover.jpg?w=320;640;960&format=webp&as=srcset'
import fallback from './cover.jpg?w=640&format=webp'

export function Cover({ title }: { title: string }) {
  return (
    <picture>
      <source type="image/avif" srcSet={avif} sizes="320px" />
      <img src={fallback} srcSet={webp} sizes="320px" width={320} height={480} alt={title} />
    </picture>
  )
}
```

Source: [vite-imagetools: as=srcset](https://github.com/JonasKruckenberg/imagetools/blob/main/docs/directives.md) · [MDN: `<picture>`](https://developer.mozilla.org/en-US/docs/Web/HTML/Element/picture)

## caching

Export `revalidate = 120` for ISR on Cloudflare. On Node, Bun and Deno, set the `Cache-Control` header in the config.

```ts
// pages/index.server.ts
import { defineHandler } from 'void'

export const revalidate = 120 // seconds, Cloudflare target

export const loader = defineHandler(async () => ({ books: await listBooks() }))
```

```ts
// void.config.ts
import { defineConfig } from 'void/config'

export default defineConfig({
  routing: { headers: { '/': ['Cache-Control: public, s-maxage=120, stale-while-revalidate=600'] } },
})
```

Source: [Void: Revalidation](https://void.cloud/guide/edge/revalidation) · [Void: Headers](https://void.cloud/guide/edge/headers)

## route-prefetching

Void's `<Link>` prefetches the target on hover.

```tsx
// pages/index.tsx
import { Link } from '@void/react'

export function BookLink({ id, title }: { id: string; title: string }) {
  return <Link href={`/${id}`} prefetch="hover">{title}</Link>
}
```

Source: [Void: Prefetching](https://void.cloud/reference/api/pages#prefetching)

## streaming-ssr

Defer `reviews` in the loader. The page can render around the fallback until `use()` unwraps the promise under `<Suspense>`.

```ts
// pages/[id].server.ts
import { defer, defineHandler } from 'void'

export const loader = defineHandler(async (c) => ({
  book: await getBook(c.req.param('id')),
  reviews: defer(() => getReviews(c.req.param('id'))),
}))
```

```tsx
// pages/[id].tsx
import { Suspense, use } from 'react'

function ReviewList({ reviews }: { reviews: Promise<Review[]> }) {
  return <Reviews items={use(reviews)} />
}

export default function Book({ book, reviews }: Props) {
  return (
    <>
      <h1>{book.title}</h1>
      <Suspense fallback={<p>Loading reviews…</p>}><ReviewList reviews={reviews} /></Suspense>
    </>
  )
}
```

Source: [Void: Deferred props](https://void.cloud/guide/pages-routing/loaders#deferred-props) · [React: use](https://react.dev/reference/react/use)

## early-hints

Set the font preload in the config to send a `Link` header on every path.

```ts
// void.config.ts
import { defineConfig } from 'void/config'

export default defineConfig({
  routing: { headers: { '/*': ['Link: </fonts/geist.woff2>; rel=preload; as=font; crossorigin'] } },
})
```

Source: [Void: Headers](https://void.cloud/guide/edge/headers)

## islands

Mark `_counter` as an island with `visible` so it hydrates when it comes into view. `_static-note` ships as HTML only.

```tsx
// pages/about.island.tsx
import Counter from './_counter' with { island: 'visible' } // load | visible | idle | media:(query)
import StaticNote from './_static-note'

export default function About() {
  return (
    <main>
      <StaticNote />
      <Counter />
    </main>
  )
}
```

Source: [Void: Islands](https://void.cloud/guide/pages-routing/islands)

## render-modes

Use one companion file to turn SSR off, and the other to tell Void to prerender the page.

```ts
// pages/account.server.ts: rendered in the browser only; the loader still runs on the server
export const ssr = false
```

```ts
// pages/about.server.ts: built to HTML (deploy-time on Cloudflare, build-time with output: 'static')
export const prerender = true
```

Source: [Void: Pages routing](https://void.cloud/guide/pages-routing/overview) · [Void: Static sites](https://void.cloud/guide/ssg) · [Void: Prerendering](https://void.cloud/guide/edge/prerendering)

## reactivity

In `vite.config.ts`, pass the React Compiler Babel plugin through `voidReact({ react: ... })`.

```ts
// vite.config.ts
import { voidReact } from '@void/react/plugin'
import { defineConfig } from 'vite'
import { voidPlugin } from 'void'

export default defineConfig({
  plugins: [
    voidPlugin(),
    voidReact({ react: { babel: { plugins: ['babel-plugin-react-compiler'] } } }),
  ],
})
```

Source: [Void: Pages API](https://void.cloud/reference/api/pages) · [React Compiler](https://react.dev/learn/react-compiler)

## bundle-analysis

Wire `rollup-plugin-visualizer` into the client Vite environment when `ANALYZE` is set.

```ts
// vite.config.ts
import { voidReact } from '@void/react/plugin'
import { visualizer } from 'rollup-plugin-visualizer'
import { defineConfig } from 'vite'
import { voidPlugin } from 'void'

export default defineConfig({
  plugins: [
    voidPlugin(),
    voidReact(),
    process.env.ANALYZE && { ...visualizer({ filename: 'dist/stats.html' }), applyToEnvironment: (env) => env.name === 'client' },
  ],
})
```

Source: [rollup-plugin-visualizer](https://github.com/btd/rollup-plugin-visualizer) · [Void: CLI](https://void.cloud/reference/cli)

## third-party-scripts

Void's `head` entry loads the analytics script with `defer`.

```ts
// pages/layout.server.ts or any page's .server.ts
import { defineHead } from 'void'

export const head = defineHead(() => ({
  script: [{ src: 'https://example.com/analytics.js', defer: 'defer' }],
}))
```

Source: [Void: Head](https://void.cloud/guide/pages-routing/head)

## multi-host-deployment

Set `target: 'node'` to build the Hono server for Node, then use the command below to run it.

```ts
// void.config.ts
import { defineConfig } from 'void/config'

export default defineConfig({
  target: 'node', // 'cloudflare' | 'node' | 'bun' | 'deno'
})
```

```sh
npx vite build && node dist/ssr/index.js
```

Source: [Void: Config](https://void.cloud/reference/config) · [Void: Node.js, Bun and Deno](https://void.cloud/integrations/nodejs-bun-deno)

## service-worker

Import this module from a client component to register `/sw.js`.

```ts
// src/register-sw.ts, imported from a client component
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('/sw.js')
}
```

Source: [Void: Static assets](https://void.cloud/guide/edge/static-assets)

## css-splitting

Import `detail.css` from the page file so only that route links it.

```tsx
// pages/books/[id].tsx
import './detail.css' // linked only on this page

export default function BookPage() {
  return <article className="detail">…</article>
}
```

Source: [Void: SSR](https://void.cloud/guide/ssr)
