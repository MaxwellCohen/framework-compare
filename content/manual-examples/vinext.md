## css-inlining

Set `experimental.inlineCss: true` in `next.config.ts` to inline CSS when the Node server serves the production build.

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

Load Geist in the root layout with `next/font/google` and apply its CSS variable on `<html>`.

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

Use `next/image` for `Cover`. On Workers, run the init command below to wire it up to Cloudflare Images.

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

Call `getImageProps()` once per crop and assemble the `<picture>` in the component.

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

Give the query `'use cache'` so vinext can reuse its result, then set the cache lifetime with `cacheLife('hours')`.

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

Vinext's `<Link>` prefetches a route when the link enters the viewport.

```tsx
// features/book/book-link.tsx
import Link from 'next/link'

export function BookLink({ id, title }: { id: string; title: string }) {
  return <Link href={`/${id}`} prefetch>{title}</Link>
}
```

Source: [vinext: module shims](https://github.com/cloudflare/vinext#module-shims)

## streaming-ssr

`Reviews` sits behind `<Suspense>` so the book details can flush first.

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

Mark a home page cover as `priority` so the response includes its preload in the `Link` header.

```tsx
// app/page.tsx: this cover is preloaded in the Link response header
import Image from 'next/image'

export default function Home() {
  return <Image src="/covers/first.jpg" alt="First book" width={320} height={480} priority />
}
```

Source: [vinext compatibility](https://vinext.dev/compatibility) · [Cloudflare: Early Hints](https://developers.cloudflare.com/cache/advanced-configuration/early-hints/)

## islands

`'use client'` at the top of `favorite-button.tsx` makes `FavoriteButton` a Client Component; the rest of the page stays a Server Component.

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

The dynamic route revalidates hourly. Use `generateStaticParams` to tell the build which popular ids to prerender.

```tsx
// app/[id]/page.tsx
export const revalidate = 3600

export async function generateStaticParams() {
  return (await getPopularBooks()).map((b) => ({ id: b.id }))
}
```

Source: [vinext: server features](https://github.com/cloudflare/vinext#server-features) · [vinext: differences from Next.js](https://vinext.dev/docs/reference/differences)

## reactivity

To use the React Compiler, install `oxc-transform-react` and enable the compiler on the vinext plugin in `vite.config.ts`.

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

Add the visualizer to the client Vite environment when `ANALYZE` is set.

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

Load analytics from the root layout with `strategy="lazyOnload"`.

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

Use Nitro when the build sets `VERCEL`, `NETLIFY` or `NITRO_PRESET`. The config picks the Cloudflare Vite plugin by default.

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

Mount the `RegisterServiceWorker` client component to register the worker, which tries the network before the cache.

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

Import `detail.css` from the book page so only that route links it.

```tsx
// app/[id]/page.tsx
import './detail.css' // linked only on book pages
```

Source: [vinext: server features](https://github.com/cloudflare/vinext#server-features)
