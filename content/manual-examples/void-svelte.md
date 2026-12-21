## css-inlining

Set `css="injected"` if you want the page's `<style>` block in the server-rendered HTML.

```svelte
<!-- pages/about.svelte -->
<svelte:options css="injected" />

<main>
  <h1>About</h1>
</main>

<style>
  h1 { font-size: 2rem; }
</style>
```

Source: [Svelte: svelte:options](https://svelte.dev/docs/svelte/svelte-options) · [Void: SSR](https://void.cloud/guide/ssr)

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

This cover uses `@unpic/svelte` with the `ipx` CDN; set `width`, `height` and `loading` on the component.

```svelte
<!-- components/Cover.svelte -->
<script lang="ts">
  import { Image } from '@unpic/svelte'
  let { src, title } = $props()
</script>

<Image {src} cdn="ipx" layout="fixed" width={320} height={480} loading="lazy" alt={title} />
```

Source: [Unpic](https://unpic.pics/img/svelte/) · [vite-imagetools](https://github.com/JonasKruckenberg/imagetools)

## picture

Each `?as=srcset` import feeds one `<source>`; the `<img>` is the fallback.

```svelte
<!-- components/Cover.svelte -->
<script lang="ts">
  import avif from './cover.jpg?w=320;640;960&format=avif&as=srcset'
  import webp from './cover.jpg?w=320;640;960&format=webp&as=srcset'
  import fallback from './cover.jpg?w=640&format=webp'
  let { title } = $props()
</script>

<picture>
  <source type="image/avif" srcset={avif} sizes="320px" />
  <img src={fallback} srcset={webp} sizes="320px" width="320" height="480" alt={title} />
</picture>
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

```svelte
<!-- components/BookLink.svelte -->
<script lang="ts">
  import { Link } from '@void/svelte'
  let { id, title } = $props()
</script>

<Link href={`/${id}`} prefetch="hover">{title}</Link>
```

Source: [Void: Prefetching](https://void.cloud/reference/api/pages#prefetching)

## streaming-ssr

Show a placeholder while `reviews.loading` is true, then render the deferred prop's `value`.

```ts
// pages/[id].server.ts
import { defer, defineHandler } from 'void'

export const loader = defineHandler(async (c) => ({
  book: await getBook(c.req.param('id')),
  reviews: defer(() => getReviews(c.req.param('id'))),
}))
```

```svelte
<!-- pages/[id].svelte -->
<script lang="ts">
  let { book, reviews } = $props()
</script>
<h1>{book.title}</h1>
{#if reviews.loading}<p>Loading reviews…</p>{:else}<Reviews items={reviews.value} />{/if}
```

Source: [Void: Deferred props](https://void.cloud/guide/pages-routing/loaders#deferred-props)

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

Mark `_Counter` as an island with `visible` so it hydrates when it comes into view. `_StaticNote` ships as HTML only.

```svelte
<!-- pages/about.island.svelte -->
<script lang="ts">
  import Counter from './_Counter.svelte' with { island: 'visible' } // load | visible | idle | media:(query)
  import StaticNote from './_StaticNote.svelte'
</script>

<main>
  <StaticNote />
  <Counter />
</main>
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

Hold the count in `$state` so the button's label updates on click.

```svelte
<!-- pages/counter.svelte -->
<script lang="ts">
  let count = $state(0)
</script>

<button onclick={() => count++}>Count: {count}</button>
```

Source: [Void: Pages API](https://void.cloud/reference/api/pages) · [Svelte: $state](https://svelte.dev/docs/svelte/$state)

## bundle-analysis

Wire `rollup-plugin-visualizer` into the client Vite environment when `ANALYZE` is set.

```ts
// vite.config.ts
import { voidSvelte } from '@void/svelte/plugin'
import { visualizer } from 'rollup-plugin-visualizer'
import { defineConfig } from 'vite'
import { voidPlugin } from 'void'

export default defineConfig({
  plugins: [
    voidPlugin(),
    voidSvelte(),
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

Styles in the page's `<style>` block ship with that page's chunk.

```svelte
<!-- pages/books/[id].svelte -->
<article class="detail">…</article>

<style>
  /* built into this page's stylesheet */
  .detail { max-width: 60ch; }
</style>
```

Source: [Void: SSR](https://void.cloud/guide/ssr)
