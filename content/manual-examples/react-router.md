## picture

The React Router docs leave the `<picture>` markup to you, so write the `<picture>` by hand in the route or component and serve the files from `public/`. React spells the attribute `srcSet`.

```tsx
// app/features/home/hero-image.tsx
export function HeroImage() {
  return (
    <picture>
      {/* art direction: a square crop on narrow screens */}
      <source media="(max-width: 640px)" type="image/avif"
              srcSet="/media/hero-square-640.avif" width={640} height={640} />
      {/* format fallback: AVIF, then WebP, then the <img> JPEG */}
      <source type="image/avif" sizes="100vw"
              srcSet="/media/hero-1280.avif 1280w, /media/hero-1920.avif 1920w" />
      <source type="image/webp" sizes="100vw"
              srcSet="/media/hero-1280.webp 1280w, /media/hero-1920.webp 1920w" />
      <img src="/media/hero-1280.jpg" alt="Shelves of books" width={1280} height={720}
           fetchPriority="high" decoding="async" />
    </picture>
  )
}
```

Source: [MDN: the picture element](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/picture)

## css-inlining

Import the sheet with Vite's `?inline` query so you get its contents, which you write into a `<style>` in the root `Layout` (an import with `?url` would give you the URL). Keep the sheet small, because the CSS string also goes into the client bundle.

```tsx
// app/root.tsx
import appCss from './styles/global.css?inline'
// …
export const links: Route.LinksFunction = () => [
  { rel: 'icon', href: '/icon.svg', type: 'image/svg+xml' },
  // no { rel: 'stylesheet' } entry: the CSS is inlined below
]

export function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <Meta />
        <Links />
        <style dangerouslySetInnerHTML={{ __html: appCss }} />
      </head>
      {/* … */}
    </html>
  )
}
```

Source: [Vite: disabling CSS injection](https://vite.dev/guide/features.html#disabling-css-injection-into-the-page)

## third-party-scripts

`<Scripts />` loads the app runtime. Add third-party tags to `Layout` yourself with `async` for early scripts, or use a `useEffect` to inject them after hydration.

```tsx
// app/root.tsx
import { useEffect } from 'react'
// …
export function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        {/* … */}
        {/* React 19 hoists and de-duplicates <script async src> */}
        <script async src="https://plausible.io/js/script.js" data-domain="books.example" />
      </head>
      {/* … */}
    </html>
  )
}

export default function App() {
  useEffect(() => {
    // Client only, after hydration: load the chat widget when the browser is idle.
    ;(window.requestIdleCallback ?? setTimeout)(() => {
      const s = document.createElement('script')
      s.src = 'https://widget.example.com/chat.js'
      s.async = true
      document.body.append(s)
    })
  }, [])
  // …
}
```

Source: [React: the script component](https://react.dev/reference/react-dom/components/script)

## font-optimization

In react-router-books, we import Fontsource's variable Geist packages at the top of the global stylesheet. Fontsource provides the `@font-face` rules and local font files, and Vite bundles them like any other CSS import.

```css
/* app/styles/global.css */
@import '@fontsource-variable/geist';
@import '@fontsource-variable/geist-mono';
@import 'tailwindcss';

@theme {
  /* … */
  --font-geist-sans: 'Geist Variable', 'Geist', ui-sans-serif, system-ui, sans-serif;
  --font-geist-mono: 'Geist Mono Variable', 'Geist Mono', ui-monospace, monospace;
  --font-sans: var(--font-geist-sans);
  --font-mono: var(--font-geist-mono);
}
```

Source: [Fontsource: Installing fonts](https://fontsource.org/docs/getting-started/install)

## image-pipeline

Use `@unpic/react` to replace the plain `<img>` with an `<Image>`. If it recognizes the CDN in the URL, it writes a responsive `srcset` that asks that CDN for each width. It also adds `sizes`, dimensions and lazy loading.

```tsx
// app/features/book/components/book-cover.tsx
import { Image } from '@unpic/react'

export function BookCover({ src, title }: { src: string; title: string }) {
  return (
    <Image
      src={src}
      layout="constrained"
      width={300}
      height={450}
      alt={title}
    />
  )
}
```

Source: [Unpic: @unpic/react](https://unpic.pics/img/react/)

## caching

Export `headers` from a route module to set `Cache-Control` on that route's document response. A child route can read `parentHeaders` and overwrite one value.

```tsx
// app/routes/book.tsx
import type { Route } from './+types/book'

export function headers({ parentHeaders }: Route.HeadersArgs) {
  parentHeaders.set(
    'Cache-Control',
    'max-age=3600, s-maxage=86400',
  )
  return parentHeaders
}
```

Source: [React Router: HTTP Headers](https://reactrouter.com/how-to/headers)

## route-prefetching

The react-router-books port wraps `<Link>` in `FastLink`, which defaults `prefetch` to `"intent"`.

```tsx
// app/components/ui/fast-link.tsx
import { Link } from 'react-router'
// …
export function FastLink({ href, prefetch = 'intent', ...rest }: Props) {
  return (
    <Link
      prefetch={prefetch === false ? 'none' : prefetch === true ? 'intent' : prefetch}
      to={href}
      {...rest}
    />
  )
}
```

Source: [React Router: Link](https://reactrouter.com/api/components/Link)

## islands

Replace `reactRouter()` with the unstable RSC plugin, then add `@vitejs/plugin-rsc` after it. The route modules render as React Server Components. Use `'use client'` to mark the entry points for the code that ships to the browser.

```ts
// vite.config.ts
import { defineConfig } from 'vite'
import { unstable_reactRouterRSC as reactRouterRSC } from '@react-router/dev/vite'
import rsc from '@vitejs/plugin-rsc'

export default defineConfig({
  plugins: [reactRouterRSC(), rsc()],
})
```

Source: [React Router: React Server Components](https://reactrouter.com/how-to/react-server-components)

## render-modes

Keep `ssr` set to `true` and list the URLs you can prerender. The build writes static HTML for those paths, and everything else renders on request.

```ts
// react-router.config.ts
import type { Config } from '@react-router/dev/config'

export default {
  // Can be omitted - defaults to true
  ssr: true,
  prerender: ['/', '/blog', '/blog/popular-post'],
} satisfies Config
```

Source: [React Router: Pre-Rendering](https://reactrouter.com/how-to/pre-rendering)

## reactivity

Add the React Compiler's Babel plugin next to `reactRouter()`. The compiler memoizes components and hooks at build time, so fewer components re-render when state changes.

```ts
// vite.config.ts
import { defineConfig } from 'vite'
import babel from 'vite-plugin-babel'
import { reactRouter } from '@react-router/dev/vite'

export default defineConfig({
  plugins: [
    reactRouter(),
    babel({
      filter: /\.[jt]sx?$/,
      babelConfig: {
        presets: ['@babel/preset-typescript'],
        plugins: [['babel-plugin-react-compiler', {}]],
      },
    }),
  ],
})
```

Source: [React: React Compiler installation](https://react.dev/learn/react-compiler/installation)

## bundle-analysis

Add `rollup-plugin-visualizer` to the Vite config. `react-router build` then writes a treemap of the client bundle to `stats.html`.

```ts
// vite.config.ts
import { reactRouter } from '@react-router/dev/vite'
import tailwindcss from '@tailwindcss/vite'
import { visualizer } from 'rollup-plugin-visualizer'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [
    tailwindcss(),
    reactRouter(),
    visualizer({ filename: 'stats.html', gzipSize: true }),
  ],
})
```

Source: [rollup-plugin-visualizer: README](https://github.com/btd/rollup-plugin-visualizer)

## multi-host-deployment

We choose the host at build time from environment variables in react-router-books. Cloudflare uses `@cloudflare/vite-plugin` and Netlify uses its own React Router plugin. For Vercel, use `vercelPreset()` in `react-router.config.ts`.

```ts
// vite.config.ts
import { reactRouter } from '@react-router/dev/vite'
import { cloudflare } from '@cloudflare/vite-plugin'
import netlifyReactRouter from '@netlify/vite-plugin-react-router'
import { defineConfig, type PluginOption } from 'vite'

const env = process.env
const isCloudflare = !!(env.CLOUDFLARE || env.WORKERS_CI || env.CF_PAGES)
const isNetlify = !!env.NETLIFY && !isCloudflare

const hostPlugins: PluginOption[] = isCloudflare
  ? [cloudflare({ viteEnvironment: { name: 'ssr' } })]
  : isNetlify
    ? [netlifyReactRouter()]
    : []

export default defineConfig({
  plugins: [...hostPlugins, reactRouter()],
})
```

Source: [React Router: Deploying](https://reactrouter.com/start/framework/deploying)

## service-worker

Put a hand-written worker in `public/` and register it with an inline script in the root route.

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

```tsx
// app/root.tsx
const swScript = `if('serviceWorker' in navigator)addEventListener('load',function(){navigator.serviceWorker.register('/sw.js')});`;
// … in <head>
        <script dangerouslySetInnerHTML={{ __html: swScript }} />
```

Source: [Using Service Workers (MDN)](https://developer.mozilla.org/en-US/docs/Web/API/Service_Worker_API/Using_Service_Workers)

## early-hints

Export `headers` from a route module and return a `Link` header that preconnects to the font host. To preload a built file with a hashed name, read its URL from the Vite manifest.

```tsx
// app/routes/home.tsx
export function headers() {
  return { Link: '<https://fonts.gstatic.com>; rel=preconnect; crossorigin' };
}
```

Source: [React Router: HTTP headers](https://reactrouter.com/how-to/headers)

## streaming-ssr

Leave `reviews` unawaited in the loader so the page can start without them. Resolve the promise with `<Await>` in the page.

```tsx
// app/routes/book.tsx
import { Suspense } from 'react'
import { Await } from 'react-router'
import type { Route } from './+types/book'

export async function loader({ params }: Route.LoaderArgs) {
  const reviews = getReviews(params.id) // NOT awaited
  const book = await getBook(params.id)
  return { book, reviews }
}

export default function Book({ loaderData }: Route.ComponentProps) {
  return (
    <>
      <h1>{loaderData.book.title}</h1>
      <Suspense fallback={<p>Loading reviews…</p>}>
        <Await resolve={loaderData.reviews}>
          {(reviews) => <ul>{reviews.map((r) => <li key={r.id}>{r.text}</li>)}</ul>}
        </Await>
      </Suspense>
    </>
  )
}
```

Source: [React Router: Streaming with Suspense](https://reactrouter.com/how-to/suspense)

## css-splitting

Import the sheet from the route module. In our scratch build, `<Links />` emitted it only when that route matched, though the styling page doesn't document that behavior.

```tsx
// app/routes/book.tsx
import './detail.css'; // linked only when this route matches

export default function Book() {
  return <article className="detail">…</article>;
}
```

Source: [React Router: styling](https://reactrouter.com/explanation/styling)
