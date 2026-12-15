<!--
Site-authored split of each feature's "Gotchas" list (from the source comparison).
`## <featureId>` replaces that feature's Gotchas section:
  `### general` bullets stay in the feature page's Gotchas section;
  `### <frameworkId>` bullets move onto that framework's card.
A feature with no section here keeps the source list unchanged.
-->

## css-inlining

### nuxt
- Check inlining in a production build. Nuxt turns off `inlineStyles` in dev so stylesheet HMR can work.

### vinext
- In vinext 1.4.7, `experimental.inlineCss` inlines CSS on the Node `vinext start` server. Workers and Nitro (Vercel, Netlify) builds still link the stylesheet, so we leave the flag off in vinext-books.

### octane
- Keep global rules (`body`, resets, `@font-face`) in a linked `.css` file. Octane inlines scoped `<style>` blocks, and that scoped CSS travels inside the compiled JavaScript, where PostCSS and `build.cssMinify` never see it.

### general
- A `?inline` import puts the full stylesheet into every HTML response, so use it only for small stylesheets.

## font-optimization

### nuxt
- `@nuxt/fonts` reads Tailwind v4's `--font-*` theme variables, so put the family name there directly. With `var(--font-geist-sans)` in that spot, `@nuxt/fonts` can't resolve the font to download and preload it.

### angular
- The critical CSS inliner (Beasties) inlines and preloads `@font-face` for families written literally. Tailwind v4's `font-family: var(--font-sans)` hides the name, so put the font tokens in `@theme inline`.
- `optimization.fonts.inline` inlines the provider's CSS, but the font files still load from the font host with no preload. The request for built-in self-hosting is open in [angular/angular-cli#27038](https://github.com/angular/angular-cli/issues/27038).

### qwik-city
- By default, `qwikVite` preloads every font file in the build. That means every Fontsource subset on every page, so in qwik-books we set `disableFontPreload` and preload one file.

### vike
- In our vike-react port, Vike preloaded all 12 Geist subsets. If you need to filter those preloads, Vike shows how to use [`injectFilter`](https://vike.dev/preloading#injectfilter) in a custom `onRenderHtml` hook that replaces vike-react's own.

### general
- Importing Fontsource adds a stylesheet, and the browser finds the font when it parses that CSS. Add a `<link rel="preload">` if the font fetch needs to start sooner.

## image-pipeline

### nuxt
- IPX does not run on Cloudflare Workers, so the nuxt-books port switches image optimization off there.

### sveltekit
- Sharp does not run on Cloudflare Workers, so the svelte-books port switches image optimization off there.
- For local files, `@sveltejs/enhanced-img` does the work at build time. If your covers come from remote URLs, you'll need a runtime optimizer.

### astro
- The Vercel image service requests `q=100` unless `quality` is set on `<Image>`.

### general
- Unpic builds the URL, but something still has to resize and serve the image, so point that URL at IPX or a host CDN.

## caching

### tanstack-start-react
- The ISR guide's recipe keeps the cache at the CDN, so it works only if your CDN honors the `s-maxage` and `stale-while-revalidate` headers.

### tanstack-start-solid
- The ISR guide's recipe keeps the cache at the CDN, so it works only if your CDN honors the `s-maxage` and `stale-while-revalidate` headers.

### astro
- If the page depends on search params, use the route cache with the adapter's CDN provider. Vercel ISR in `@astrojs/vercel` ignores query strings (`allowQuery`).

### solidstart
- You'll need the object form of `isr` to pass the query string through on Vercel. Nitro's Netlify runtime reads a number, so that same object won't give you the same cache there.

### qwik-city
- To revalidate on every request, pass `noCache` to `cacheControl()`. It skips `maxAge: 0` and offers no `must-revalidate` option.

### pracht
- A route's own `headers()` Cache-Control overrides the adapter's ISG/CDN headers.

### react-router
- Set `no-store` for 4xx/5xx in `entry.server` (`handleRequest` / `handleDataRequest`) to keep error pages out of the CDN cache. That's where you can see the response status, which `headers` can't access.

### void-react
- Use the Cloudflare target for ISR (`revalidate`) or deploy-time prerendering. Both settings are ignored on `target: 'node'`, `bun` and `deno`. For caching there, set `Cache-Control` from `routing.headers`.

### void-vue
- Use the Cloudflare target for ISR (`revalidate`) or deploy-time prerendering. Both settings are ignored on `target: 'node'`, `bun` and `deno`. For caching there, set `Cache-Control` from `routing.headers`.

### void-svelte
- Use the Cloudflare target for ISR (`revalidate`) or deploy-time prerendering. Both settings are ignored on `target: 'node'`, `bun` and `deno`. For caching there, set `Cache-Control` from `routing.headers`.

### void-solid
- Use the Cloudflare target for ISR (`revalidate`) or deploy-time prerendering. Both settings are ignored on `target: 'node'`, `bun` and `deno`. For caching there, set `Cache-Control` from `routing.headers`.

### vinext
- Without a data-cache adapter, each isolate keeps its own `'use cache'` entries in memory. Like Next.js, vinext makes a page that reads `searchParams` dynamic (`no-store`), so you won't get a hit from a CDN cache adapter or `revalidate` on that page.

### octane
- `octane/data` caches reads in the store but doesn't cache rendered pages, so every server render runs its reads. The Vercel adapter's `isr` option caches whole pages, all with the same expiration. On other hosts, a shared cache means setting `Cache-Control` by hand or caching in the read handler.

### mastro
- `asset()` reads the fingerprint map from `generatedAssets.json` on disk through the Node middleware. In Mastro 0.9.2, Workers and Vercel or Netlify functions never load it, so `asset()` returns unhashed `/_assets/…` URLs that 404. Import the JSON and set `globalThis._mastroAssets` in the serverless entry.
- To set headers on `/_assets/*`, build `new Mastro({ routes })` and add the default middleware in the order you need. If you call `.use()` after `createFileRouterApp()`, that middleware runs after `staticFiles`, which has already answered `/_assets/*` requests.

### general
- If you move a cache between hosts, plan for a storage driver on each target, because the host cache layers differ (Vercel runtime cache, Netlify Blobs, Cloudflare KV).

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
- Prefetching spends bandwidth on routes the user may never visit, so we favor `intent` (hover/focus) as the conservative setting.

## islands

### nuxt
- Use SFCs for `nuxt-client` hydration and `Lazy*` hydration. If you pass content in a slot to a `nuxt-client` component, that content stays static.

### tanstack-start-react
- `<Hydrate>` is a newer API, so check the linked guide for its current behavior.

### tanstack-start-solid
- `<Hydrate>` is a newer API, so check the linked guide for its current behavior.

### pracht
- Server islands are a newer API, so check the linked guide for their current behavior.

### void-react
- A link out of an island page loads a full document because the page has no client router.

### void-vue
- A link out of an island page loads a full document because the page has no client router. In our local Vue build, the main pages bundle included the island page's chunk and its static component, even though the island page never requested that chunk.

### void-svelte
- A link out of an island page loads a full document because the page has no client router.

### void-solid
- A link out of an island page loads a full document because the page has no client router.

### vinext
- We run the vinext-books e2e tests against the production build with `vite preview`. On the vinext 1.4.7 dev server, a React `<ViewTransition>` inside a Suspense boundary throws "Element type is invalid". The failure is separate from hydration.

### octane
- The experimental `<Hydrate>` boundary defers hydration of server HTML in the initial document. If the boundary first mounts later, it renders normally on the client. Keep client work out of the shell when you use `hydrate: 'islands'`, or the build fails.
- Pass serializable props to an island to avoid `SignalSerializationError`. An island can't read context from the shell, and its wrapper `<div>` needs layout CSS (`display: contents` or flex).

### general
- `<ClientOnly>` and `clientOnly` skip server rendering, so there is no server HTML for them to hydrate later.

## render-modes

### next
- With Cache Components on, the `dynamic`, `revalidate`, `fetchCache`, and `dynamicParams` exports are removed and `runtime` is unsupported, so `export const dynamic` stops working. Other segment config such as `maxDuration` and `ensureStatic` keeps working.

### tanstack-start-react
- `ssr: false` skips server rendering, while `ssr: 'data-only'` runs the loader on the server and renders the component on the client.

### tanstack-start-solid
- `ssr: false` skips server rendering, while `ssr: 'data-only'` runs the loader on the server and renders the component on the client.

### void-react
- With `output: 'static'` on `target: 'node'` (1.12.2), the build writes prerendered HTML to `dist/client`. The Node server still renders those pages on every request, so we added middleware to serve the files when running the Books ports locally.

### void-vue
- With `output: 'static'` on `target: 'node'` (1.12.2), the build writes prerendered HTML to `dist/client`. The Node server still renders those pages on every request, so we added middleware to serve the files when running the Books ports locally.

### void-svelte
- With `output: 'static'` on `target: 'node'` (1.12.2), the build writes prerendered HTML to `dist/client`. The Node server still renders those pages on every request, so we added middleware to serve the files when running the Books ports locally.

### void-solid
- With `output: 'static'` on `target: 'node'` (1.12.2), the build writes prerendered HTML to `dist/client`. The Node server still renders those pages on every request, so we added middleware to serve the files when running the Books ports locally.

### general
- Static modes need an adapter that can serve prerendered output on the host you deploy to.

## reactivity

### next
- The stable React Compiler setup in Next 16.5 uses the Babel plugin. The native Rust build (`experimental.turbopackRustReactCompiler`) is experimental.

### tanstack-start-react
- To opt into the React Compiler, add its Babel preset to the React Vite plugin.

### react-router
- To opt into the React Compiler, add its Babel preset to the React Vite plugin.

### angular
- When a signal read by an Angular template changes, Angular rechecks that component's template. It applies changed bindings and updates conditional branches when their conditions change. Finer-grained updates are proposed in [angular/angular#70333](https://github.com/angular/angular/issues/70333).

### general
- The React Compiler is opt-in for every React framework here: nothing changes until you add it to the build.
- This row covers what happens when state changes, and the first-paint levers have their own rows.

## bundle-analysis

### astro
- Check the visualizer report against the built files. Astro's recipe points out that the report can differ from what the client downloads.

### general
- Run the analyzer against a production build so you're looking at the bundles you actually ship.

## third-party-scripts

### next
- To try Next's experimental `worker` strategy, enable `experimental.nextScriptWorkers` in a `pages/` app. The App Router doesn't support it.

### nuxt
- Nuxt's `partytown` option needs `@nuxtjs/partytown` installed and configured separately.

### general
- Without a strategy API, set `async`/`defer` yourself and choose where the tag goes in the document.

## multi-host-deployment

### next
- Next lists verified adapters for Vercel and Bun. Its deployment docs say Cloudflare and Netlify are working on theirs. In next-books, we use OpenNext on Cloudflare and `@netlify/plugin-nextjs` on Netlify.

### solidstart
- Cloudflare and Netlify maintain their own Vite plugins.

### tanstack-start-react
- Cloudflare and Netlify maintain their own Vite plugins.

### tanstack-start-solid
- Cloudflare and Netlify maintain their own Vite plugins.

### waku
- Waku's Deno, Bun, and Lambda adapters are experimental.

### void-react
- On `target: 'node'` (1.12.2), a root dynamic page such as `pages/[id].tsx` can catch requests for `public/` files, so a request for `/icon.svg` returns 404 in that setup. Serve the files from middleware that runs before routing.
- With `output: 'static'`, the prerender step runs in Node, so `target: 'bun'` fails with `Bun is not defined` unless you build with `bunx --bun vite build`. Deno fails the same way.
- On every target, void 1.12.2 stops the build if the project root has any dotenv file other than `.env`, such as `.env.example`.

### void-vue
- On `target: 'node'` (1.12.2), a root dynamic page such as `pages/[id].tsx` can catch requests for `public/` files, so a request for `/icon.svg` returns 404 in that setup. Serve the files from middleware that runs before routing.
- With `output: 'static'`, the prerender step runs in Node, so `target: 'bun'` fails with `Bun is not defined` unless you build with `bunx --bun vite build`. Deno fails the same way.
- On every target, void 1.12.2 stops the build if the project root has any dotenv file other than `.env`, such as `.env.example`.

### void-svelte
- On `target: 'node'` (1.12.2), a root dynamic page such as `pages/[id].tsx` can catch requests for `public/` files, so a request for `/icon.svg` returns 404 in that setup. Serve the files from middleware that runs before routing.
- With `output: 'static'`, the prerender step runs in Node, so `target: 'bun'` fails with `Bun is not defined` unless you build with `bunx --bun vite build`. Deno fails the same way.
- On every target, void 1.12.2 stops the build if the project root has any dotenv file other than `.env`, such as `.env.example`.

### void-solid
- On `target: 'node'` (1.12.2), a root dynamic page such as `pages/[id].tsx` can catch requests for `public/` files, so a request for `/icon.svg` returns 404 in that setup. Serve the files from middleware that runs before routing.
- With `output: 'static'`, the prerender step runs in Node, so `target: 'bun'` fails with `Bun is not defined` unless you build with `bunx --bun vite build`. Deno fails the same way.
- On every target, void 1.12.2 stops the build if the project root has any dotenv file other than `.env`, such as `.env.example`.

### octane
- Octane has no Netlify adapter. On Cloudflare, leave `assets.not_found_handling` unset or use `"none"` so navigation misses can reach Octane SSR, because the SPA and 404-page modes intercept them.
- In octane 0.27.3, the web-worker server build (Cloudflare, and the hand-written Netlify wrapper) replaces a literal `process.env` with `{}`, so `process.env.POSTGRES_URL` is undefined there. Read `globalThis.process?.env` instead.
- Pick the adapter at build time with a Vite `define`. The build bundles `octane.config.ts` into the server, where it runs, so reading an env flag in that config won't select the adapter at build time.

### mastro
- There is no Vercel or Netlify adapter, so each host needs a small entry that exports `app.createHandler()`. The dynamic imports in the `.routes.ts` file that `mastro write-file-routes` writes may not be traced by those bundlers, so list the route modules with static imports.
- Mastro 0.9.2 treats only `localhost` as development. On `127.0.0.1` the server behaves as in production: it serves `generated/` and does not type-strip `*.client.ts`. So test a production build there, and run `mastro generate --only-pregenerate` first.

### general
- A preset or adapter gives you a build for the host. If you need a data cache there too, most of our ports have host-specific code you can use as a reference (see [data and HTML caching](#4-data-and-html-caching)).
