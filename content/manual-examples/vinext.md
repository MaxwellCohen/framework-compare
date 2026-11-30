## css-inlining

Turn on Next's `experimental.inlineCss`. In vinext 1.4.7 only the Node server (`vinext start`) applies it; Workers and Nitro builds still link the stylesheet.

```ts
// next.config.ts
import type { NextConfig } from 'next'

const nextConfig: NextConfig = {
  experimental: { inlineCss: true },
}

export default nextConfig
```

Source: [vinext compatibility](https://vinext.dev/compatibility) · [Next.js: inlineCss](https://nextjs.org/docs/app/api-reference/config/next-config-js/inlineCss)

## font-optimization

Use `next/font/google` as in Next.js. vinext downloads the font at build time, serves it from your own origin with fallback metrics, and adds preload links.

```tsx
// app/layout.tsx
import { Geist } from 'next/font/google'

const geist = Geist({ subsets: ['latin'], variable: '--font-geist-sans' })

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={geist.variable}>
      <body>{children}</body>
    </html>
  )
}
```

Source: [vinext compatibility](https://vinext.dev/compatibility) · [vinext: module shims](https://github.com/cloudflare/vinext#module-shims)

## image-pipeline

Use `next/image`. On Workers, resizing needs the Cloudflare Images binding and `imagesOptimizer()` from `@vinext/cloudflare`; `vinext init --image-optimization=cloudflare-images` sets both up.

```tsx
// features/book/cover.tsx
import Image from 'next/image'

export function Cover({ src, title, priority }: { src: string; title: string; priority?: boolean }) {
  return <Image src={src} alt={title} width={320} height={480} sizes="(max-width: 640px) 50vw, 320px" priority={priority} />
}
```

```sh
npx vinext init --image-optimization=cloudflare-images
```

Source: [vinext: Cloudflare](https://vinext.dev/docs/deploying/cloudflare) · [vinext compatibility](https://vinext.dev/compatibility)

## picture

vinext shims `getImageProps()` from `next/image`, so the Next.js art-direction recipe works: call it once per crop and write the `<picture>` by hand.

```tsx
// app/hero.tsx
import { getImageProps } from 'next/image'

export function Hero() {
  const common = { alt: 'Library shelves', sizes: '100vw' }
  const { props: { srcSet: desktop } } = getImageProps({ ...common, width: 1440, height: 875, src: '/hero-desktop.jpg' })
  const { props: { srcSet: mobile, ...rest } } = getImageProps({ ...common, width: 750, height: 1334, src: '/hero-mobile.jpg' })

  return (
    <picture>
      <source media="(min-width: 1000px)" srcSet={desktop} />
      <source media="(min-width: 500px)" srcSet={mobile} />
      <img {...rest} style={{ width: '100%', height: 'auto' }} />
    </picture>
  )
}
```

Source: [Next.js: getImageProps](https://nextjs.org/docs/app/api-reference/components/image#getimageprops) · [vinext compatibility](https://vinext.dev/compatibility)

## caching

Mark a data function with `'use cache'` and set its lifetime with `cacheLife()`. The default store is in memory per isolate; `@vinext/cloudflare` has a Workers KV data adapter for a shared cache.

```ts
// features/book/book-queries.ts
import { cacheLife } from 'next/cache'

export async function getBookById(id: string) {
  'use cache'
  cacheLife('hours')
  return db.query.books.findFirst({ where: (b, { eq }) => eq(b.id, id) })
}
```

Source: [vinext: Caching](https://vinext.dev/docs/guides/caching)

## route-prefetching

`next/link` prefetches links as they scroll into view. `router.prefetch()` does it from code.

```tsx
// features/book/book-link.tsx
import Link from 'next/link'

export function BookLink({ id, title }: { id: string; title: string }) {
  return <Link href={`/${id}`} prefetch>{title}</Link>
}
```

Source: [vinext: module shims](https://github.com/cloudflare/vinext#module-shims)

## streaming-ssr

Nothing to enable. Put a slow server component under `<Suspense>`, or add a `loading.tsx`, and the shell is sent first.

```tsx
// app/[id]/page.tsx
import { Suspense } from 'react'

export default async function BookPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  return (
    <>
      <BookDetails id={id} />
      <Suspense fallback={<p>Loading reviews…</p>}>
        <Reviews id={id} />
      </Suspense>
    </>
  )
}
```

Source: [vinext: server features](https://github.com/cloudflare/vinext#server-features)

## early-hints

Nothing to enable. App Router responses carry a `Link` header from React's preload hints and the `next/font` preloads, so a `priority` image is in it. Cloudflare can send the header as 103 Early Hints when the zone setting is on.

```tsx
// app/page.tsx: this cover is preloaded in the Link response header
import Image from 'next/image'

export default function Home() {
  return <Image src="/covers/first.jpg" alt="First book" width={320} height={480} priority />
}
```

Source: [vinext compatibility](https://vinext.dev/compatibility) · [Cloudflare: Early Hints](https://developers.cloudflare.com/cache/advanced-configuration/early-hints/)

## islands

App Router components are server components. Only files marked `'use client'` ship JavaScript and hydrate.

```tsx
// features/book/favorite-button.tsx
'use client'
import { useState } from 'react'

export function FavoriteButton() {
  const [on, setOn] = useState(false)
  return <button onClick={() => setOn(!on)}>{on ? '★' : '☆'}</button>
}
```

Source: [vinext: server features](https://github.com/cloudflare/vinext#server-features)

## render-modes

Use Next's route segment config. `revalidate` makes a page ISR, `generateStaticParams` prerenders paths, and `dynamic = 'force-dynamic'` renders on each request.

```tsx
// app/[id]/page.tsx
export const revalidate = 3600

export async function generateStaticParams() {
  return (await getPopularBooks()).map((b) => ({ id: b.id }))
}
```

Source: [vinext: server features](https://github.com/cloudflare/vinext#server-features) · [vinext: differences from Next.js](https://vinext.dev/docs/reference/differences)

## reactivity

React re-renders the component that owns the state. Turn on the React Compiler in the vinext plugin to skip unchanged children; the `reactCompiler` key in `next.config` is ignored.

```ts
// vite.config.ts
import vinext from 'vinext'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [vinext({ react: { compiler: true } })], // needs oxc-transform-react
})
```

Source: [vinext: React Compiler](https://github.com/cloudflare/vinext#react-compiler)

## bundle-analysis

vinext has no analyze command. Add `rollup-plugin-visualizer` to `vite.config.ts` for the client build.

```ts
// vite.config.ts
import { visualizer } from 'rollup-plugin-visualizer'
import vinext from 'vinext'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [
    vinext(),
    process.env.ANALYZE && { ...visualizer({ filename: 'dist/stats.html' }), applyToEnvironment: (env) => env.name === 'client' },
  ],
})
```

Source: [rollup-plugin-visualizer](https://github.com/btd/rollup-plugin-visualizer) · [vinext: CLI reference](https://github.com/cloudflare/vinext#cli-reference)

## third-party-scripts

Use `next/script` with a `strategy`.

```tsx
// app/layout.tsx
import Script from 'next/script'

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        {children}
        <Script src="https://example.com/analytics.js" strategy="lazyOnload" />
      </body>
    </html>
  )
}
```

Source: [vinext: module shims](https://github.com/cloudflare/vinext#module-shims)

## multi-host-deployment

Cloudflare Workers is native. For Vercel, Netlify and other hosts, add the Nitro Vite plugin, which picks a preset from the CI environment. The port switches between the two.

```ts
// vite.config.ts
import { cloudflare } from '@cloudflare/vite-plugin'
import { nitro } from 'nitro/vite'
import vinext from 'vinext'
import { defineConfig } from 'vite'

const nitroHost = Boolean(process.env.VERCEL || process.env.NETLIFY || process.env.NITRO_PRESET)

export default defineConfig({
  plugins: [
    vinext(),
    nitroHost ? nitro() : cloudflare({ viteEnvironment: { name: 'rsc', childEnvironments: ['ssr'] } }),
  ],
})
```

Source: [vinext: other platforms](https://vinext.dev/docs/deploying/other-platforms) · [vinext: Cloudflare](https://vinext.dev/docs/deploying/cloudflare)

## service-worker

vinext has no service worker support, and `@serwist/next` hooks the Next.js build that vinext replaces. Put a hand-written worker in `public/` and register it from a client component in the root layout.

```js
// public/sw.js
const CACHE = 'app-v1' // change the name on each deploy

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET' || new URL(request.url).origin !== location.origin) return
  // Network first, so pages stay current. The cached copy answers when offline.
  event.respondWith(
    fetch(request)
      .then((response) => {
        const copy = response.clone()
        caches.open(CACHE).then((cache) => cache.put(request, copy))
        return response
      })
      .catch(() => caches.match(request)),
  )
})
```

```tsx
// app/register-sw.tsx
'use client'
import { useEffect } from 'react'

export function RegisterServiceWorker() {
  useEffect(() => {
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js')
  }, [])
  return null
}
```

Source: [Using Service Workers (MDN)](https://developer.mozilla.org/en-US/docs/Web/API/Service_Worker_API/Using_Service_Workers) · [vinext: differences from Next.js](https://vinext.dev/docs/reference/differences)

## css-splitting

Nothing to enable. Import a stylesheet from the page or layout that uses it; Vite builds it with that route's chunk and the App Router links it only there.

```tsx
// app/[id]/page.tsx
import './detail.css' // linked only on book pages
```

Source: [vinext: server features](https://github.com/cloudflare/vinext#server-features)
