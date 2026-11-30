## css-inlining

Write a scoped `<style>` block beside the markup it styles. The compiler puts the CSS in the component's JavaScript, and the streaming server renderer sends each scoped `<style data-octane>` tag inline with the content that uses it. Page-wide rules stay in a linked `.css` file.

```tsx
// src/BookCard.tsrx
export function BookCard(props) @{
	<>
		<style>
			.card {
				padding: 1rem;
				border: 1px solid var(--line);
			}
			h2 {
				margin: 0 0 0.5rem;
			}
		</style>
		<article class="card">
			<h2>{props.title as string}</h2>
			<p>{props.author as string}</p>
		</article>
	</>
}
```

Source: [Octane: Styling](https://octanejs.dev/docs/styling) · [Octane: Build tools, Vite](https://octanejs.dev/docs/build-tools)

## font-optimization

Octane has no font module. Import a Fontsource package from the page's global stylesheet and preload the file you use above the fold with `preload()` from `octane`.

```tsx
// src/Layout.tsrx
import { preload } from 'octane';
import '@fontsource-variable/geist/index.css';
import geistUrl from '@fontsource-variable/geist/files/geist-latin-wght-normal.woff2?url';

export function Layout(props) @{
	preload(geistUrl, { as: 'font', type: 'font/woff2', crossOrigin: 'anonymous' });
	<div class="app">{props.children}</div>
}
```

Source: [Octane: Core APIs, roots, resources and library tools](https://octanejs.dev/docs/core-apis#api-index) · [Fontsource](https://fontsource.org)

## image-pipeline

There is no image component. Write the `<img>` with a CDN `srcset` yourself, or use a community package such as Unpic. On Vercel, `vercel({ images })` passes Vercel's image settings through to the build output.

```tsx
// src/Cover.tsrx
export function Cover(props) @{
	<img
		src={`${props.src}?w=320`}
		srcset={`${props.src}?w=320 320w, ${props.src}?w=640 640w`}
		sizes="(max-width: 640px) 50vw, 320px"
		width={320}
		height={480}
		alt={props.title}
		loading={props.priority ? 'eager' : 'lazy'}
		fetchpriority={props.priority ? 'high' : 'auto'}
	/>
}
```

Source: [Octane: Integrations and bindings](https://octanejs.dev/docs/bindings) · [Unpic](https://unpic.pics/)

## picture

Write the `<picture>` by hand: one `<source>` per format or crop, then the fallback `<img>`.

```tsx
// src/Hero.tsrx
export function Hero(props) @{
	<picture>
		<source media="(max-width: 640px)" srcset={props.mobileAvif} type="image/avif" />
		<source srcset={props.desktopAvif} type="image/avif" />
		<img src={props.desktopJpg} width={1200} height={600} alt={props.alt} />
	</picture>
}
```

Source: [Octane: Core APIs](https://octanejs.dev/docs/core-apis) · [MDN: picture](https://developer.mozilla.org/en-US/docs/Web/HTML/Element/picture)

## caching

`octane/data` caches reads: `fresh` says how long a value is served without asking the server, `keep` how long it stays after the last reader, and `tags` let writes mark it stale. A server render seeds the browser store, so hydration does not fetch again.

```ts
// src/data.ts
import { read } from 'octane/data';
import { z } from 'zod';

export const stats = read({
	name: 'books.stats',
	output: z.object({ total: z.number().int(), read: z.number().int() }),
	fresh: 30_000, // Show it for 30 seconds without reloading.
	keep: 600_000, // Keep it for 10 minutes after the last reader leaves.
	tags: ['shelf'], // Writes that change the shelf mark it stale.
});
```

Source: [Octane: Data, how long values last](https://octanejs.dev/docs/data#freshness) · [Octane: Data, server rendering and hydration](https://octanejs.dev/docs/data#ssr)

## route-prefetching

The built-in app router navigates with full page loads and has no `Link`. For client navigation with preloading, use a router binding such as `@octanejs/tanstack-router`, which keeps TanStack Router's API with an `octane` import.

```tsx
// src/router.tsx
import { createRouter } from '@octanejs/tanstack-router';
import { routeTree } from './routeTree.gen';

export const router = createRouter({
	routeTree,
	defaultPreload: 'intent',
});
```

Source: [Octane: Integrations and bindings, routing](https://octanejs.dev/docs/bindings) · [TanStack Router: preloading](https://tanstack.com/router/latest/docs/framework/react/guide/preloading)

## streaming-ssr

Streaming is the default for app routes: the shell flushes at the first await and each Suspense boundary streams in when its data resolves. Set `server.render: 'buffered'` only for hosts that break streamed responses.

```ts
// octane.config.ts
import { defineConfig, RenderRoute } from '@octanejs/vite-plugin';

export default defineConfig({
	server: { render: 'streaming' }, // the default
	router: {
		routes: [new RenderRoute({ path: '/', entry: '/src/Home.tsrx', layout: '/src/Layout.tsrx' })],
	},
});
```

Source: [Octane: Core APIs, server rendering](https://octanejs.dev/docs/core-apis#server-rendering) · [Octane: Build tools, full app configuration](https://octanejs.dev/docs/build-tools)

## early-hints

Octane sends no `Link` header or 103. The production handler already adds `<link rel="modulepreload">` and the route's stylesheets to the HTML head; for more, call `preload()` / `preinit()` during render, which also adds head tags.

```tsx
// src/Home.tsrx
import { preconnect, preload } from 'octane';

export function Home(props) @{
	preconnect('https://images.gr-assets.com');
	preload(props.books[0].cover, { as: 'image', fetchPriority: 'high' });
	<BookGrid books={props.books} />
}
```

Source: [Octane: Core APIs, roots, resources and library tools](https://octanejs.dev/docs/core-apis#api-index)

## islands

`<Hydrate>` keeps the server HTML visible and hydrates its children only when the trigger fires; the children get their own chunk. It is experimental. A route with `hydrate: 'islands'` ships no page JavaScript and activates only its `<Hydrate>` islands.

```tsx
// src/ProductPage.tsrx
import { Hydrate } from 'octane';
import { visible } from 'octane/hydration';

export function ProductPage() @{
	<main>
		<ProductHero />
		<Hydrate when={visible({ rootMargin: '400px' })}>
			<Reviews />
		</Hydrate>
	</main>
}
```

Source: [Octane: Core APIs, deferred hydration](https://octanejs.dev/docs/core-apis#deferred-hydration)

## render-modes

Every `RenderRoute` renders on the server per request. The per-route choice is hydration (`'full'` or `'islands'`); a static page needs `prerender` from `octane/static` in your own build script.

```ts
// octane.config.ts
import { defineConfig, RenderRoute } from '@octanejs/vite-plugin';

export default defineConfig({
	router: {
		routes: [
			new RenderRoute({ path: '/', entry: '/src/Home.tsrx' }),
			new RenderRoute({ path: '/about', entry: '/src/About.tsrx', hydrate: 'islands' }),
		],
	},
});
```

Source: [Octane: Build tools, full app configuration](https://octanejs.dev/docs/build-tools) · [Octane: Core APIs, server rendering](https://octanejs.dev/docs/core-apis#server-rendering)

## reactivity

The compiler already turns components into direct DOM writes. For shared state, `octane/signals` gives writable and derived handles that update only what reads them.

```ts
// src/cart.ts
import { derived$, signal$ } from 'octane/signals';

export const quantity$ = signal$(1);
export const total$ = derived$(() => quantity$.get() * 12);

quantity$.set(3);
console.log(total$.get()); // 36, immediately.
```

Source: [Octane: Signals](https://octanejs.dev/docs/signals)

## bundle-analysis

Octane has no bundle analyzer; `octane analyze` checks code, not sizes. On Vite, add rollup-plugin-visualizer next to the Octane plugin.

```ts
// vite.config.ts
import { defineConfig } from 'vite';
import { octane } from '@octanejs/vite-plugin';
import { visualizer } from 'rollup-plugin-visualizer';

export default defineConfig({
	plugins: [octane(), visualizer({ filename: 'stats.html', gzipSize: true })],
});
```

Source: [Octane: CLI](https://octanejs.dev/docs/cli) · [rollup-plugin-visualizer](https://github.com/btd/rollup-plugin-visualizer)

## third-party-scripts

There is no script component or loading strategy. `preinit()` loads a script early as an async `<script>`; anything later (after interaction, idle) is hand-written in an effect.

```tsx
// src/Analytics.tsrx
import { preinit, useEffect } from 'octane';

export function Analytics() @{
	useEffect(() => {
		const load = () => preinit('https://example.com/analytics.js', { as: 'script' });
		if ('requestIdleCallback' in window) requestIdleCallback(load);
		else setTimeout(load, 2000);
	}, []);
}
```

Source: [Octane: Core APIs, roots, resources and library tools](https://octanejs.dev/docs/core-apis#api-index)

## multi-host-deployment

The build runs a Node server by default. Add `@octanejs/adapter-cloudflare` for Workers or `@octanejs/adapter-vercel` for Vercel's Build Output API; there is no Netlify adapter.

```ts
// octane.config.ts
import { defineConfig } from '@octanejs/vite-plugin';
import { cloudflare } from '@octanejs/adapter-cloudflare';
// import { vercel } from '@octanejs/adapter-vercel';

export default defineConfig({
	adapter: cloudflare(), // or vercel()
	router: { routes: [/* … */] },
});
```

Source: [Octane: Build tools, production and preview](https://octanejs.dev/docs/build-tools) · [@octanejs/adapter-vercel](https://www.npmjs.com/package/@octanejs/adapter-vercel)

## service-worker

Octane has no service worker support. Write the worker yourself and register it from an effect; `octane/data` persistence keeps data in IndexedDB but does not cache pages or assets.

```tsx
// src/Layout.tsrx
import { useEffect } from 'octane';

export function Layout(props) @{
	useEffect(() => {
		if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js');
	}, []);
	<div class="app">{props.children}</div>
}
```

Source: [Octane: Data, persistence and offline](https://octanejs.dev/docs/data#persistence) · [MDN: Using service workers](https://developer.mozilla.org/en-US/docs/Web/API/Service_Worker_API/Using_Service_Workers)

## css-splitting

Nothing to enable. Scoped styles travel with each component, so a page sends only the sheets it rendered, and the production handler links each route's and layout's CSS files.

```tsx
// src/Reviews.tsrx: this CSS ships only on pages that render Reviews
export function Reviews(props) @{
	<>
		<style>
			.reviews {
				display: grid;
				gap: 1rem;
			}
		</style>
		<section class="reviews">{props.children}</section>
	</>
}
```

Source: [Octane: Styling](https://octanejs.dev/docs/styling)
