## picture

Astro's recipe calls `getImage()` once per crop and writes the `<picture>` by hand.

```astro
---
// src/components/Hero.astro
import { getImage } from "astro:assets";
import wide from "../assets/hero-wide.jpg";
import square from "../assets/hero-square.jpg";

const desktop = await getImage({ src: wide, width: 1600, format: "avif" });
const mobile = await getImage({ src: square, width: 600, format: "webp" });
const fallback = await getImage({ src: square, width: 600 });
---
<picture>
  <source media="(min-width: 768px)" srcset={desktop.src} type="image/avif" />
  <source srcset={mobile.src} type="image/webp" />
  <img src={fallback.src} {...fallback.attributes} alt="Shelves of books" />
</picture>
```

Source: [Astro: build a custom image component](https://docs.astro.build/en/recipes/build-custom-img-component/)

## css-inlining

With `'always'` set in `astro.config.mjs`, Astro inlines every stylesheet.

```js
// astro.config.mjs
import { defineConfig } from 'astro/config';

export default defineConfig({
  build: {
    inlineStylesheets: 'always', // 'auto' (default) | 'never'
  },
});
```

Source: [Astro: configuration reference, build.inlineStylesheets](https://docs.astro.build/en/reference/configuration-reference/#buildinlinestylesheets)

## font-optimization

Register the font in the config first. Then render `<Font />` with `preload` in the layout head so the browser can start the font request early.

```js
// astro.config.mjs
import { defineConfig, fontProviders } from 'astro/config';

export default defineConfig({
  fonts: [{
    provider: fontProviders.fontsource(),
    name: 'Roboto',
    cssVariable: '--font-roboto',
  }],
});
```

```astro
---
// src/layouts/Layout.astro
import { Font } from 'astro:assets';
---
<html>
  <head>
    <Font cssVariable="--font-roboto" preload />
  </head>
  <body><slot /></body>
</html>
```

Source: [Astro: Using custom fonts](https://docs.astro.build/en/guides/fonts/)

## image-pipeline

Use `layout="constrained"` on the cover component and allow its remote host with `image.domains`.

```astro
---
// src/components/Cover.astro
import { Image } from 'astro:assets';
import cover from '../assets/cover.jpg';
---
<Image src={cover} alt="Book cover" layout="constrained" width={800} height={600} />
```

```js
// astro.config.mjs
import { defineConfig } from 'astro/config';

export default defineConfig({
  image: {
    domains: ['covers.example.com'],
  },
});
```

Source: [Astro: Images](https://docs.astro.build/en/guides/images/)

## caching

Set the provider and `routeRules` in the config. On a page that renders on demand, use `Astro.cache.set` to set its cache policy. The API route uses `invalidate` to clear entries by tag.

```js
// astro.config.mjs
import { defineConfig, memoryCache } from 'astro/config';

export default defineConfig({
  cache: { provider: memoryCache() },
  routeRules: {
    '/books/[...slug]': { maxAge: 3600, tags: ['books'] },
  },
});
```

```astro
---
// src/pages/index.astro
export const prerender = false;
Astro.cache.set({ maxAge: 120, swr: 60, tags: ['home'] });
---
```

```ts
// src/pages/api/revalidate.ts
import type { APIRoute } from 'astro';

export const POST: APIRoute = async (context) => {
  await context.cache.invalidate({ tags: ['books'] });
  return new Response(null, { status: 204 });
};
```

Source: [Astro: Route caching](https://docs.astro.build/en/guides/caching/)

## route-prefetching

Set `prefetchAll` and make `viewport` the default. Both anchors below override it for that link alone.

```js
// astro.config.mjs
import { defineConfig } from 'astro/config';

export default defineConfig({
  prefetch: {
    prefetchAll: true,
    defaultStrategy: 'viewport', // 'hover' (default) | 'tap' | 'viewport' | 'load'
  },
});
```

```astro
<!-- src/components/Nav.astro -->
<a href="/books" data-astro-prefetch="tap">Books</a>
<a href="/account" data-astro-prefetch="false">Account</a>
```

Source: [Astro: Prefetch](https://docs.astro.build/en/guides/prefetch/)

## islands

The counter hydrates when it enters the viewport with `client:visible`. The Avatar server island shows its fallback slot until its HTML arrives.

```astro
---
// src/pages/index.astro
import Counter from '../components/Counter.jsx';
import Avatar from '../components/Avatar.astro';
import GenericAvatar from '../components/GenericAvatar.astro';
---
<Counter client:visible />

<Avatar server:defer>
  <GenericAvatar slot="fallback" />
</Avatar>
```

Source: [Astro: Server islands](https://docs.astro.build/en/guides/server-islands/)

## render-modes

`export const prerender = false` in `[id].astro` renders each request on the server instead of at build time.

```astro
---
// src/pages/[id].astro
export const prerender = false; // render on each request (needs an adapter)

const { id } = Astro.params;
---
<h1>Book {id}</h1>
```

Source: [Astro: On-demand rendering](https://docs.astro.build/en/guides/on-demand-rendering/)

## reactivity

Use `client:load` to mount the Solid counter when the page loads. A signal holds its count.

```tsx
// src/components/Counter.tsx
import { createSignal } from 'solid-js';

export default function Counter() {
  const [count, setCount] = createSignal(0);
  return <button onClick={() => setCount(count() + 1)}>Clicked {count()}</button>;
}
```

```astro
---
// src/pages/index.astro
import Counter from '../components/Counter';
---
<Counter client:load />
```

Source: [Astro: @astrojs/solid-js](https://docs.astro.build/en/guides/integrations-guide/solid-js/)

## bundle-analysis

Add the plugin in the Vite config. Run `astro build` to get `stats.html` for the whole site.

```js
// astro.config.mjs
import { defineConfig } from 'astro/config';
import { visualizer } from 'rollup-plugin-visualizer';

export default defineConfig({
  vite: {
    plugins: [visualizer({ emitFile: true, filename: 'stats.html' })],
  },
});
```

Source: [Astro: Analyze bundle size](https://docs.astro.build/en/recipes/analyze-bundle-size/)

## third-party-scripts

Mark the scripts `type="text/partytown"` so Partytown runs them in the worker. Use `forward` to relay calls like `dataLayer.push()` from the page to the worker.

```js
// astro.config.mjs
import { defineConfig } from 'astro/config';
import partytown from '@astrojs/partytown';

export default defineConfig({
  integrations: [partytown({ config: { forward: ['dataLayer.push'] } })],
});
```

```astro
<!-- src/layouts/Layout.astro -->
<script type="text/partytown" src="https://example.com/analytics.js"></script>
```

Source: [Astro: @astrojs/partytown](https://docs.astro.build/en/guides/integrations-guide/partytown/)

## multi-host-deployment

The astro-books port picks the adapter from the build environment and falls back to Node.

```js
// astro.config.mjs
import node from '@astrojs/node';
import { defineConfig } from 'astro/config';

async function pickAdapter() {
  if (process.env.NETLIFY) return (await import('@astrojs/netlify')).default();
  if (process.env.CF_PAGES) return (await import('@astrojs/cloudflare')).default();
  if (process.env.VERCEL) return (await import('@astrojs/vercel')).default();
  return node({ mode: 'standalone' });
}

export default defineConfig({
  output: 'server',
  adapter: await pickAdapter(),
});
```

Source: [Astro: @astrojs/node](https://docs.astro.build/en/guides/integrations-guide/node/)

## early-hints

This middleware opens a connection to the font host early. To point a hint at a built file with a hashed name, get its URL from the Vite manifest.

```ts
// src/middleware.ts
import { defineMiddleware } from 'astro:middleware'

const LINK = '<https://fonts.gstatic.com>; rel=preconnect; crossorigin'

export const onRequest = defineMiddleware(async (_context, next) => {
  const response = await next()
  if (!response.headers.get('content-type')?.includes('text/html')) return response
  const headers = new Headers(response.headers)
  headers.set('Link', LINK)
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers })
})
```

Source: [Astro middleware](https://docs.astro.build/en/guides/middleware/)

## streaming-ssr

`BookDetail` renders first, and the HTML above `Reviews` goes out while `Reviews` waits for its own fetch.

```astro
---
// src/pages/books/[id].astro
export const prerender = false; // render on demand
import Layout from "../../layouts/Layout.astro";
import BookDetail from "../../components/BookDetail.astro";
import Reviews from "../../components/Reviews.astro";
---
<Layout title="Book">
  <BookDetail id={Astro.params.id} />
  <!-- head, header and BookDetail are already sent while Reviews awaits -->
  <Reviews id={Astro.params.id} />
</Layout>
```

```astro
---
// src/components/Reviews.astro
const res = await fetch(`https://api.example.com/books/${Astro.props.id}/reviews`);
const reviews = await res.json();
---
<ul>{reviews.map((r) => <li>{r.text}</li>)}</ul>
```

Source: [Astro: On-demand rendering, HTML streaming](https://docs.astro.build/en/guides/on-demand-rendering/#html-streaming), [Astro: Streaming for page performance](https://docs.astro.build/en/recipes/streaming-improve-page-performance/)

## service-worker

Add the integration to the config, then register the worker from the layout with `virtual:pwa-register`.

```js
// astro.config.mjs (npm install -D @vite-pwa/astro)
import { defineConfig } from "astro/config";
import AstroPWA from "@vite-pwa/astro";

export default defineConfig({
  integrations: [AstroPWA({ workbox: { navigateFallback: "/404" } })],
});
```

```astro
---
// src/layouts/Layout.astro
import { pwaInfo } from "virtual:pwa-info";
---
<head>
  <script src="/src/pwa.ts"></script>
  {pwaInfo && <Fragment set:html={pwaInfo.webManifest.linkTag} />}
</head>
```

```ts
// src/pwa.ts
import { registerSW } from "virtual:pwa-register";
registerSW({ immediate: true });
```

Source: [Vite PWA: Astro](https://vite-pwa-org.netlify.app/frameworks/astro)

## css-splitting

Both the CSS import and the scoped `<style>` block belong to this page, so Astro puts them in the same page chunk.

```astro
---
// src/pages/books/[id].astro
import '../../styles/detail.css'; // goes into this page's CSS chunk
---
<article class="detail">…</article>

<style>
  /* scoped to this component, in the same page chunk */
  .detail { max-width: 60ch; }
</style>
```

Source: [Astro: styling, bundle control](https://docs.astro.build/en/guides/styling/#bundle-control)
