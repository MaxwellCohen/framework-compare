<!--
Site-authored split of each feature's "Gotchas" list (from the source comparison).
`## <featureId>` replaces that feature's Gotchas section:
  `### general` bullets stay in the feature page's Gotchas section;
  `### <frameworkId>` bullets move onto that framework's card.
A feature with no section here keeps the source list unchanged.
-->

## css-inlining

### nuxt
- Nuxt turns `inlineStyles` off in dev so stylesheet HMR works; verify inlining in the production build.

### vinext
- vinext 1.4.7 accepts `experimental.inlineCss`, and the Node `vinext start` server inlines the CSS. Workers and Nitro (Vercel, Netlify) builds link the stylesheet instead, so the vinext-books port leaves the flag off.

### octane
- Octane inlines scoped `<style>` blocks. It does not inline global rules, so put them (`body`, resets, `@font-face`) in a linked `.css` file. Scoped CSS travels inside the compiled JavaScript, so PostCSS and `build.cssMinify` do not process it.

### general
- A `?inline` import puts the full stylesheet into every HTML response, so use it only for small stylesheets.

## font-optimization

### nuxt
- `@nuxt/fonts` reads Tailwind v4's `--font-*` theme variables. The family name must be a literal there (not `var(--font-geist-sans)`) before `@nuxt/fonts` can resolve, download and preload the font.

### angular
- The critical CSS inliner (Beasties) inlines and preloads `@font-face` for families written literally. Tailwind v4's `font-family: var(--font-sans)` hides the name, so put the font tokens in `@theme inline`.
- `optimization.fonts.inline` inlines the provider CSS. The font files load from the font host, and nothing is preloaded. Built-in self-hosting is an open request: [angular/angular-cli#27038](https://github.com/angular/angular-cli/issues/27038).

### qwik-city
- `qwikVite` preloads every font file in the build by default (every Fontsource subset, on every page). The qwik-books port turns that off with `disableFontPreload` and preloads one file.

### vike
- Vike preloads every font file the page CSS references (here, all 12 Geist subsets). vike-react doesn't expose `injectFilter`, so narrowing the set means writing your own `onRenderHtml`.

### general
- Importing Fontsource alone does not preload anything. Without a `<link rel="preload">` the browser finds the font after it parses the stylesheet.

## image-pipeline

### nuxt
- IPX does not run on Cloudflare Workers, so the nuxt-books port switches image optimization off there.

### sveltekit
- Sharp does not run on Cloudflare Workers, so the svelte-books port switches image optimization off there.
- `@sveltejs/enhanced-img` processes local image files at build time. Remote covers need a runtime optimizer.

### astro
- The Vercel image service requests `q=100` unless `quality` is set on `<Image>`.

### general
- Unpic builds URLs. A resizer has to serve the resized image: IPX, or a host CDN.

## caching

### tanstack-start-react
- The ISR guide sets `s-maxage` and `stale-while-revalidate` headers. Your CDN does the caching, so it has to honor them.

### tanstack-start-solid
- The ISR guide sets `s-maxage` and `stale-while-revalidate` headers. Your CDN does the caching, so it has to honor them.

### astro
- Vercel ISR in `@astrojs/vercel` ignores query strings (`allowQuery`), so pages driven by search params use the route cache with the adapter's CDN provider instead.

### solidstart
- Nitro's Netlify runtime reads a numeric `isr` value. The object form (needed on Vercel to pass the query string through) does not give the same cache on Netlify.

### qwik-city
- `cacheControl()` skips `maxAge: 0` and has no `must-revalidate` option; use `noCache` to revalidate on every request.

### pracht
- A route's own `headers()` Cache-Control overrides the adapter's ISG/CDN headers.

### react-router
- `headers` cannot see the response status; force `no-store` for 4xx/5xx in `entry.server` (`handleRequest` / `handleDataRequest`), or the CDN keeps error pages.

### void-react
- ISR (`revalidate`) and deploy-time prerendering run on the Cloudflare target. On `target: 'node'`, `bun` or `deno` they are ignored, so cache with `Cache-Control` from `routing.headers`.

### void-vue
- ISR (`revalidate`) and deploy-time prerendering run on the Cloudflare target. On `target: 'node'`, `bun` or `deno` they are ignored, so cache with `Cache-Control` from `routing.headers`.

### void-svelte
- ISR (`revalidate`) and deploy-time prerendering run on the Cloudflare target. On `target: 'node'`, `bun` or `deno` they are ignored, so cache with `Cache-Control` from `routing.headers`.

### void-solid
- ISR (`revalidate`) and deploy-time prerendering run on the Cloudflare target. On `target: 'node'`, `bun` or `deno` they are ignored, so cache with `Cache-Control` from `routing.headers`.

### vinext
- With no data-cache adapter, `'use cache'` entries live in memory per isolate. A page that reads `searchParams` is dynamic (`no-store`), as in Next.js, so a CDN cache adapter or `revalidate` on it never hits.

### octane
- `octane/data` caches reads in the store and does not cache rendered pages, so each server render runs its reads. The Vercel adapter's `isr` option caches every page with one expiration; elsewhere a shared cache needs hand-set `Cache-Control` or a cache in the read handler.

### mastro
- `asset()` reads the fingerprint map from `generatedAssets.json` on disk through the Node middleware. In Mastro 0.9.2, Workers and Vercel or Netlify functions never load it, so `asset()` returns unhashed `/_assets/…` URLs that 404. Import the JSON and set `globalThis._mastroAssets` in the serverless entry.
- Middleware added with `.use()` after `createFileRouterApp()` runs after `staticFiles`, so it never sees `/_assets/*`. To set asset headers, build `new Mastro({ routes })` and add the default middlewares yourself in the order you need.

### general
- Host cache layers differ (Vercel runtime cache, Netlify Blobs, Cloudflare KV), so a "cache" written for one host needs a storage driver for the others.

## route-prefetching

### tanstack-start-react
- Links do not preload until you set `defaultPreload`.
- `defaultPreloadStaleTime: 0` makes data loaded on hover stale at once, so the click loads it again. Use 0 only when an outside cache such as TanStack Query handles reuse.

### tanstack-start-solid
- Links do not preload until you set `defaultPreload`.

### waku
- Links do not preload until you pass a prop to them.

### sveltekit
- Links do not preload until a `data-sveltekit-preload-data` attribute is present. The starter template sets it on `<body>`.

### general
- Prefetching spends bandwidth on routes the user may never visit; `intent` (hover/focus) is the conservative setting.

## islands

### nuxt
- `nuxt-client` hydration and `Lazy*` hydration require SFCs. Slot content passed to `nuxt-client` components is not interactive.

### tanstack-start-react
- `<Hydrate>` is a newer API. Check the linked guide for its current behavior.

### tanstack-start-solid
- `<Hydrate>` is a newer API. Check the linked guide for its current behavior.

### pracht
- Server islands are a newer API. Check the linked guide for their current behavior.

### void-react
- Island pages have no client router, so links out of them are full page loads.

### void-vue
- Island pages have no client router, so links out of them are full page loads. In the local Vue build the island page's chunk, static component included, was in the main pages bundle. The island page never requested it.

### void-svelte
- Island pages have no client router, so links out of them are full page loads.

### void-solid
- Island pages have no client router, so links out of them are full page loads.

### vinext
- A dev-server issue separate from hydration: React `<ViewTransition>` inside a Suspense boundary breaks the vinext 1.4.7 dev server ("Element type is invalid"). Production builds work, so the vinext-books e2e tests run against `vite preview`.

### octane
- `<Hydrate>` is experimental. It defers server HTML in the initial document; a boundary first mounted later renders normally on the client. A `hydrate: 'islands'` route fails the build if its shell has client work.
- Island props must be serializable (`SignalSerializationError` otherwise). Islands do not inherit context from the shell. Each island renders inside a wrapper `<div>` that needs layout CSS (`display: contents` or flex).

### general
- `<ClientOnly>` and `clientOnly` skip server rendering; they are not deferred hydration.

## render-modes

### next
- With Cache Components on, the `dynamic`, `revalidate`, `fetchCache`, and `dynamicParams` exports are removed and `runtime` is unsupported, so `export const dynamic` stops working. Other segment config such as `maxDuration` and `ensureStatic` keeps working.

### tanstack-start-react
- `ssr: false` skips server rendering. `'data-only'` is the middle option.

### tanstack-start-solid
- `ssr: false` skips server rendering. `'data-only'` is the middle option.

### void-react
- With `output: 'static'` on `target: 'node'` (1.12.2), the prerendered HTML is written to `dist/client`, but the Node server renders those pages again on every request. To run locally, the Books ports needed middleware to serve the files.

### void-vue
- With `output: 'static'` on `target: 'node'` (1.12.2), the prerendered HTML is written to `dist/client`, but the Node server renders those pages again on every request. To run locally, the Books ports needed middleware to serve the files.

### void-svelte
- With `output: 'static'` on `target: 'node'` (1.12.2), the prerendered HTML is written to `dist/client`, but the Node server renders those pages again on every request. To run locally, the Books ports needed middleware to serve the files.

### void-solid
- With `output: 'static'` on `target: 'node'` (1.12.2), the prerendered HTML is written to `dist/client`, but the Node server renders those pages again on every request. To run locally, the Books ports needed middleware to serve the files.

### general
- Static modes need an adapter that can serve prerendered output on the host you deploy to.

## reactivity

### next
- The native Rust build of the React Compiler (`experimental.turbopackRustReactCompiler`) is experimental in Next 16.5; the stable path runs the Babel plugin.

### tanstack-start-react
- The React Compiler is opt-in: add its Babel preset to the React Vite plugin.

### react-router
- The React Compiler is opt-in: add its Babel preset to the React Vite plugin.

### angular
- Angular updates at component granularity rather than per DOM node. When a signal changes, the whole template of each component that reads it re-runs, but only changed bindings touch the DOM. Components that don't read the signal are not refreshed, and nothing is re-created. Finer-grained updates are proposed in [angular/angular#70333](https://github.com/angular/angular/issues/70333).

### general
- The React Compiler is opt-in for every React framework here: nothing changes until you add it to the build.
- This row says nothing about first paint; do not read it as a loading-speed feature.

## bundle-analysis

### astro
- Astro's recipe says a visualizer report can differ from what the client downloads. Compare the report to the built output.

### general
- Run the analyzer against a production build; development bundles are not representative.

## third-party-scripts

### next
- Next's `worker` strategy is experimental, needs `experimental.nextScriptWorkers`, and works in `pages/`, not the App Router.

### nuxt
- Nuxt's `partytown` option needs `@nuxtjs/partytown` installed and configured separately.

### general
- Without a strategy API, order and defer scripts by hand: set `async`/`defer` on the tag and decide where it goes in the document.

## multi-host-deployment

### next
- Next's verified adapters cover Vercel and Bun. Its deploying page says Cloudflare and Netlify are working on theirs; the next-books port uses OpenNext and `@netlify/plugin-nextjs` there.

### solidstart
- The Cloudflare and Netlify Vite plugins are maintained by the hosts.

### tanstack-start-react
- The Cloudflare and Netlify Vite plugins are maintained by the hosts.

### tanstack-start-solid
- The Cloudflare and Netlify Vite plugins are maintained by the hosts.

### waku
- Waku's Deno, Bun, and Lambda adapters are experimental.

### void-react
- On `target: 'node'` (1.12.2), a root dynamic page such as `pages/[id].tsx` catches files from `public/` (`/icon.svg` returns 404). Serve them from middleware that runs before routing.
- With `output: 'static'`, the prerender step runs in Node, so `target: 'bun'` fails with `Bun is not defined` unless you build with `bunx --bun vite build`. Deno fails the same way.
- On every target, void 1.12.2 stops the build if the project root has any dotenv file other than `.env`, such as `.env.example`.

### void-vue
- On `target: 'node'` (1.12.2), a root dynamic page such as `pages/[id].tsx` catches files from `public/` (`/icon.svg` returns 404). Serve them from middleware that runs before routing.
- With `output: 'static'`, the prerender step runs in Node, so `target: 'bun'` fails with `Bun is not defined` unless you build with `bunx --bun vite build`. Deno fails the same way.
- On every target, void 1.12.2 stops the build if the project root has any dotenv file other than `.env`, such as `.env.example`.

### void-svelte
- On `target: 'node'` (1.12.2), a root dynamic page such as `pages/[id].tsx` catches files from `public/` (`/icon.svg` returns 404). Serve them from middleware that runs before routing.
- With `output: 'static'`, the prerender step runs in Node, so `target: 'bun'` fails with `Bun is not defined` unless you build with `bunx --bun vite build`. Deno fails the same way.
- On every target, void 1.12.2 stops the build if the project root has any dotenv file other than `.env`, such as `.env.example`.

### void-solid
- On `target: 'node'` (1.12.2), a root dynamic page such as `pages/[id].tsx` catches files from `public/` (`/icon.svg` returns 404). Serve them from middleware that runs before routing.
- With `output: 'static'`, the prerender step runs in Node, so `target: 'bun'` fails with `Bun is not defined` unless you build with `bunx --bun vite build`. Deno fails the same way.
- On every target, void 1.12.2 stops the build if the project root has any dotenv file other than `.env`, such as `.env.example`.

### octane
- There is no Netlify adapter. On Cloudflare, leave `assets.not_found_handling` unset or `"none"`: the SPA and 404-page modes stop navigation misses from reaching Octane SSR.
- In octane 0.27.3, the web-worker server build (Cloudflare, and the hand-written Netlify wrapper) replaces a literal `process.env` with `{}`, so `process.env.POSTGRES_URL` is undefined there. Read `globalThis.process?.env` instead.
- `octane.config.ts` is bundled into the server and runs there. Pick the adapter at build time with a Vite `define`, not from an env flag read in the config.

### mastro
- There is no Vercel or Netlify adapter. Each host needs a small entry that exports `app.createHandler()`. The dynamic imports in the `.routes.ts` file that `mastro write-file-routes` writes may not be traced by those bundlers, so list the route modules with static imports.
- Mastro 0.9.2 treats only `localhost` as development. On `127.0.0.1` the server behaves as in production: it serves `generated/` and does not type-strip `*.client.ts`. So test a production build there, and run `mastro generate --only-pregenerate` first.

### general
- Presets and adapters change the build output; they don't set up data caching. Most ports here write their own host-specific cache code (see [data and HTML caching](#4-data-and-html-caching)).
