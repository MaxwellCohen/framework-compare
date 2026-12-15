## picture

Write the `<picture>` in the home page template. Its image URLs start at the site root because that's where Analog serves files from `public/`.

```ts
// src/app/pages/index.page.ts
import { Component } from '@angular/core';

@Component({
  selector: 'app-home',
  template: `
    <picture>
      <!-- art direction: a square crop on narrow screens -->
      <source media="(max-width: 640px)" type="image/avif"
              srcset="/media/hero-square-640.avif" width="640" height="640" />
      <source type="image/avif" sizes="100vw"
              srcset="/media/hero-1280.avif 1280w, /media/hero-1920.avif 1920w" />
      <img src="/media/hero-1280.jpg" alt="Shelves of books" width="1280" height="720"
           fetchpriority="high" decoding="async" />
    </picture>
  `,
})
export default class HomePage {}
```

Source: [Angular image optimization FAQ](https://angular.dev/guide/image-optimization)

## css-inlining

Put the rules the browser needs first in a `<style>` in `index.html`. Load the full sheet with `media="print"`, then switch it back with `onload` when it arrives.

```html
<!-- index.html -->
<head>
  <base href="/" />
  <!-- hand-picked rules for the header and first row of cards -->
  <style>
    body { margin: 0; font-family: system-ui, sans-serif; }
    .site-header { height: 56px; display: flex; align-items: center; }
  </style>
  <!-- the rest loads async: applied once it arrives -->
  <link rel="stylesheet" href="/src/styles.css" media="print" onload="this.media='all'" />
  <noscript><link rel="stylesheet" href="/src/styles.css" /></noscript>
</head>
```

Source: [Analog: Migrating an Angular app](https://analogjs.org/docs/guides/migrating)

## font-optimization

Import Fontsource from `src/styles.css` so Vite can hash the font files and serve them from your origin.

```css
/* src/styles.css (npm install @fontsource-variable/open-sans) */
@import '@fontsource-variable/open-sans';

body {
  font-family: 'Open Sans Variable', sans-serif;
}
```

Source: [Fontsource: Install](https://fontsource.org/docs/getting-started/install)

## image-pipeline

On the home page, give the images `ngSrc` and `ngSrcset`. The app config shows where to enable the Imgix loader, which is commented out here.

```ts
// src/app/pages/index.page.ts
import { Component } from '@angular/core';
import { NgOptimizedImage } from '@angular/common';

@Component({
  imports: [NgOptimizedImage],
  template: `
    <img ngSrc="covers/dune.jpg" width="400" height="600" priority />
    <img ngSrc="covers/emma.jpg" ngSrcset="200w, 400w" sizes="50vw" width="400" height="600" />
  `,
})
export default class HomePage {}

// src/app/app.config.ts
// providers: [provideImgixLoader('https://books.imgix.net/'), /* … */]
```

Source: [Angular: Image optimization](https://angular.dev/guide/image-optimization)

## caching

Use `prerender.routes` in the Vite config for the pages you can build ahead of time, including the page with `staticData`. Middleware sets Cache-Control for `/books/`.

```ts
// vite.config.ts
import analog from '@analogjs/platform';
import { defineConfig } from 'vite';

export default defineConfig(() => ({
  plugins: [
    analog({
      prerender: {
        routes: async () => ['/', '/about', { route: '/books', staticData: true }],
      },
    }),
  ],
}));
```

```ts
// src/server/middleware/cache.ts
import { defineEventHandler, setResponseHeader } from 'h3';

export default defineEventHandler((event) => {
  if (event.path.startsWith('/books/')) {
    setResponseHeader(event, 'Cache-Control', 'public, s-maxage=60, stale-while-revalidate=300');
  }
});
```

Source: [Analog: Static site generation](https://analogjs.org/docs/features/server/static-site-generation), [Analog: Middleware](https://analogjs.org/docs/features/routing/middleware)

## route-prefetching

Pass `withPreloading(PreloadAllModules)` to `provideFileRouter` so the router preloads lazy route modules.

```ts
// src/app/app.config.ts
import { ApplicationConfig } from '@angular/core';
import { provideFileRouter } from '@analogjs/router';
import { PreloadAllModules, withComponentInputBinding, withPreloading } from '@angular/router';

export const appConfig: ApplicationConfig = {
  providers: [
    provideFileRouter(withComponentInputBinding(), withPreloading(PreloadAllModules)),
    // …
  ],
};
```

Source: [Analog: Routing](https://analogjs.org/docs/features/routing/overview), [Angular: PreloadAllModules](https://angular.dev/api/router/PreloadAllModules)

## streaming-ssr

Turn on `experimental.streaming` in Vite, then export the renderer with `renderStream` from `main.server.ts`.

```ts
// vite.config.ts
import analog from '@analogjs/platform';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [analog({ experimental: { streaming: true } })],
});

// src/main.server.ts
import { renderStream } from '@analogjs/router/server';
import { config } from './app/app.config.server';
import { AppComponent } from './app/app.component';

export default renderStream(AppComponent, config);
```

Source: [Analog: Streaming SSR](https://analogjs.org/docs/features/server/streaming-ssr)

## early-hints

Drop the middleware into `src/server/middleware/` and Analog picks it up. This one tells the browser to connect to the font host early and preload an image.

```ts
// src/server/middleware/preload.ts
import { defineEventHandler, setResponseHeader } from 'h3';

export default defineEventHandler((event) => {
  if (event.path.startsWith('/api')) return;
  setResponseHeader(
    event,
    'Link',
    '<https://fonts.gstatic.com>; rel=preconnect; crossorigin, </media/hero-1280.avif>; rel=preload; as=image',
  );
});
```

Source: [Analog: Middleware](https://analogjs.org/docs/features/routing/middleware)

## islands

Enable `withIncrementalHydration()` in the app config. Wrap the reviews in `@defer (hydrate on viewport)` so they hydrate when they come into view.

```ts
// src/app/app.config.ts (Angular 21; on by default with provideClientHydration() from Angular 22)
import { provideClientHydration, withIncrementalHydration } from '@angular/platform-browser';
// providers: [provideClientHydration(withIncrementalHydration()), /* … */]

// src/app/pages/books/[id].page.ts
import { Component, signal } from '@angular/core';
import { Reviews } from '../../reviews/reviews';

@Component({
  imports: [Reviews],
  template: `
    <h1>{{ title() }}</h1>
    @defer (hydrate on viewport) {
      <app-reviews />
    } @placeholder {
      <div>Reviews</div>
    }
  `,
})
export default class BookPage {
  protected title = signal('Dune');
}
```

Source: [Angular: Incremental hydration](https://angular.dev/guide/incremental-hydration), [Analog: Streaming SSR](https://analogjs.org/docs/features/server/streaming-ssr)

## render-modes

List pages in `prerender.routes` to build their HTML ahead of time. To render `/admin/**` in the browser, set `ssr: false` in Nitro's `routeRules`.

```ts
// vite.config.ts
import analog from '@analogjs/platform';
import angular from '@analogjs/vite-plugin-angular';
import nitro from '@analogjs/vite-plugin-nitro';
import { defineConfig } from 'vite';

export default defineConfig(() => ({
  plugins: [
    analog({ prerender: { routes: ['/', '/about'] } }), // static HTML
    angular(),
    nitro({
      routeRules: {
        '/admin/**': { ssr: false }, // client-only
      },
    }),
  ],
}));
```

Source: [Analog: Server-side rendering](https://analogjs.org/docs/features/server/server-side-rendering)

## reactivity

The query signal holds the search text. When it changes, the page uses `injectServerFn(searchBooks)` to get the matching books.

```ts
// src/app/pages/search.page.ts
import { Component, computed, signal } from '@angular/core';
import { injectServerFn } from '@analogjs/router';
import { searchBooks } from '../server-fns/books.server';

@Component({
  template: `
    <input [value]="query()" (input)="query.set($any($event.target).value)" />
    <p>{{ count() }} results</p>
    @for (book of books.value() ?? []; track book.id) {
      <p>{{ book.title }}</p>
    }
  `,
})
export default class SearchPage {
  query = signal('');
  protected books = injectServerFn(searchBooks, () => ({ q: this.query() }));
  count = computed(() => this.books.value()?.length ?? 0);
}
```

Source: [Analog: Server functions](https://analogjs.org/docs/features/data-fetching/server-functions), [Angular: Signals](https://angular.dev/guide/signals)

## bundle-analysis

Add `rollup-plugin-visualizer` to the Vite plugins and open `stats.html` after the build.

```ts
// vite.config.ts (npm install -D rollup-plugin-visualizer)
import analog from '@analogjs/platform';
import { visualizer } from 'rollup-plugin-visualizer';
import { defineConfig } from 'vite';

export default defineConfig(() => ({
  plugins: [
    analog(),
    visualizer({ filename: 'stats.html', gzipSize: true, template: 'treemap' }),
  ],
}));
```

Source: [rollup-plugin-visualizer](https://github.com/btd/rollup-plugin-visualizer)

## third-party-scripts

For a script you want early, use `async` in `index.html`. To wait until after the first browser render, inject the tag with `afterNextRender`.

```ts
// index.html: loads in parallel, runs as soon as it arrives
// <script async src="https://plausible.io/js/script.js" data-domain="books.example"></script>

// src/app/app.component.ts: load a chat widget only in the browser
import { Component, afterNextRender } from '@angular/core';
import { RouterOutlet } from '@angular/router';

@Component({ selector: 'app-root', imports: [RouterOutlet], template: '<router-outlet />' })
export class AppComponent {
  constructor() {
    afterNextRender(() => {
      const s = document.createElement('script');
      s.src = 'https://widget.example.com/chat.js';
      s.async = true;
      document.body.append(s);
    });
  }
}
```

Source: [Angular: afterNextRender](https://angular.dev/api/core/afterNextRender)

## multi-host-deployment

For Vercel, set `nitro({ preset: 'vercel' })`. To build for Cloudflare Pages, set `BUILD_PRESET=cloudflare-pages` at build time.

```ts
// vite.config.ts
import analog from '@analogjs/platform';
import angular from '@analogjs/vite-plugin-angular';
import nitro from '@analogjs/vite-plugin-nitro';
import { defineConfig } from 'vite';

export default defineConfig(() => ({
  plugins: [analog(), angular(), nitro({ preset: 'vercel' })],
}));
```

```sh
# Node (default): node dist/analog/server/index.mjs
BUILD_PRESET=cloudflare-pages npm run build
npx wrangler pages dev ./dist/analog/public
```

Source: [Analog: Deployment providers](https://analogjs.org/docs/features/deployment/providers)

## service-worker

Put a hand-written worker in `public/` and register it with an inline script in `index.html`.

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

```html
<!-- index.html, before </head> -->
<script>
  if ('serviceWorker' in navigator) {
    addEventListener('load', () => navigator.serviceWorker.register('/sw.js'));
  }
</script>
```

Source: [Using Service Workers (MDN)](https://developer.mozilla.org/en-US/docs/Web/API/Service_Worker_API/Using_Service_Workers)

## css-splitting

Keep these rules in the page component's `styles` so Angular ships them with the page chunk and the server HTML.

```ts
// src/app/pages/[id].page.ts
import { Component } from '@angular/core';

@Component({
  template: `<article class="detail">…</article>`,
  styles: [`.detail { max-width: 60ch; }`], // ships with this page
})
export default class BookPage {}
```

Source: [Angular: styling components](https://angular.dev/guide/components/styling) · [Analog: style pipeline](https://analogjs.org/docs/guides/style-pipeline)
