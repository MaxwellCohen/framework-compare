## picture

Write the `<picture>` in `hero-image.ts` with a square crop and AVIF/WebP fallbacks.

```ts
// src/app/home/hero-image.ts
import { ChangeDetectionStrategy, Component } from '@angular/core';

@Component({
  selector: 'app-hero-image',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <picture>
      <!-- art direction: a square crop on narrow screens -->
      <source media="(max-width: 640px)" type="image/avif"
              srcset="/media/hero-square-640.avif" width="640" height="640" />
      <!-- format fallback: AVIF, then WebP, then the <img> JPEG -->
      <source type="image/avif" sizes="100vw"
              srcset="/media/hero-1280.avif 1280w, /media/hero-1920.avif 1920w" />
      <source type="image/webp" sizes="100vw"
              srcset="/media/hero-1280.webp 1280w, /media/hero-1920.webp 1920w" />
      <img src="/media/hero-1280.jpg" alt="Shelves of books" width="1280" height="720"
           fetchpriority="high" decoding="async" />
    </picture>
  `,
})
export class HeroImage {}
```

Source: [Angular image optimization FAQ](https://angular.dev/guide/image-optimization)

## third-party-scripts

Use `async` in `src/index.html` for scripts you want early. If a script can wait until after the first browser render, inject its tag with `afterNextRender`.

```ts
// src/index.html: loads in parallel, runs as soon as it arrives
// <script async src="https://plausible.io/js/script.js" data-domain="books.example"></script>

// src/app/app.ts: load a chat widget only in the browser, after first render
import { Component, afterNextRender } from '@angular/core';

@Component({ selector: 'app-root', templateUrl: './app.html' })
export class App {
  constructor() {
    afterNextRender(() => {
      // Never runs during SSR; wait for idle so the widget doesn't compete with hydration.
      (window.requestIdleCallback ?? setTimeout)(() => {
        const s = document.createElement('script');
        s.src = 'https://widget.example.com/chat.js';
        s.async = true;
        document.body.append(s);
      });
    });
  }
}
```

Source: [afterNextRender](https://angular.dev/api/core/afterNextRender)

## multi-host-deployment

The angular-books port has one `AngularAppEngine` handler per host, each picked by a build configuration in `angular.json`. Vercel reuses the Node/Express build behind a function.

```ts
// angular-books/src/server.cloudflare.ts (Netlify's server.netlify.ts is the same shape)
import { AngularAppEngine, createRequestHandler } from '@angular/ssr';
// …
const angularAppEngine = new AngularAppEngine();

async function handle(request: Request): Promise<Response> {
  const result = await angularAppEngine.handle(request);
  return result || new Response('Not found', { status: 404 });
}

export const reqHandler = createRequestHandler(handle);
export default { fetch: (request: Request) => handle(request) };

// angular-books/angular.json, build.configurations: one SSR entry per host
// "node":       { "ssr": { "entry": "src/server.ts" } },
// "cloudflare": { "ssr": { "entry": "src/server.cloudflare.ts", "platform": "neutral" } },
// "netlify":    {}  // default "ssr.entry": "src/server.netlify.ts"

// angular-books/api/index.js: Vercel function wrapping the Express build
// handler ??= (await import('../dist/angular-books/server/server.mjs')).reqHandler;
```

Source: [Angular SSR](https://angular.dev/guide/ssr)

## css-inlining

Set `inlineCritical: true` under `optimization.styles` in the production build to put critical CSS in the HTML.

```json
// angular.json
{
  "projects": {
    "books": {
      "architect": {
        "build": {
          "builder": "@angular/build:application",
          "configurations": {
            "production": {
              "optimization": {
                "scripts": true,
                "styles": { "minify": true, "inlineCritical": true },
                "fonts": true
              }
            }
          }
        }
      }
    }
  }
}
```

Source: [Angular: Workspace configuration](https://angular.dev/reference/configs/workspace-config)

## font-optimization

Put the Google Fonts `<link>` in `index.html` and turn on `fonts.inline` in the production config to inline the provider's CSS.

```html
<!-- src/index.html -->
<head>
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;600&display=swap" rel="stylesheet" />
</head>
```

```json
// angular.json (production configuration; needs internet access at build time)
"optimization": {
  "fonts": { "inline": true }
}
```

Source: [Angular: Workspace configuration](https://angular.dev/reference/configs/workspace-config)

## image-pipeline

Set `provideImgixLoader` in the app config. The cover uses `ngSrcset` for the responsive variants, plus `priority` and `placeholder`.

```ts
// src/app/app.config.ts
import { provideImgixLoader } from '@angular/common';

export const appConfig: ApplicationConfig = {
  providers: [provideImgixLoader('https://books.imgix.net/')],
};

// src/app/book/book-cover.ts
import { NgOptimizedImage } from '@angular/common';

@Component({
  selector: 'app-book-cover',
  imports: [NgOptimizedImage],
  template: `
    <img [ngSrc]="src()" width="400" height="600" [alt]="title()"
         ngSrcset="200w, 400w, 800w" sizes="(max-width: 640px) 50vw, 200px"
         [priority]="priority()" placeholder />
  `,
})
export class BookCover { /* … */ }
```

Source: [Angular: Getting started with NgOptimizedImage](https://angular.dev/guide/image-optimization)

## caching

Build `/about` ahead of time with `RenderMode.Prerender` and set Cache-Control on the catch-all. Set `withHttpTransferCacheOptions` in the app config to control which server-side requests can be reused by the browser.

```ts
// src/app/app.routes.server.ts
export const serverRoutes: ServerRoute[] = [
  { path: 'about', renderMode: RenderMode.Prerender },
  { path: '**', renderMode: RenderMode.Server, headers: { 'Cache-Control': 'public, max-age=60' } },
];

// src/app/app.config.ts
import { provideClientHydration, withHttpTransferCacheOptions } from '@angular/platform-browser';

providers: [
  provideClientHydration(
    withHttpTransferCacheOptions({
      includeHeaders: ['ETag', 'Cache-Control'],
      filter: (req) => !req.url.includes('/api/profile'),
      includePostRequests: false,
    }),
  ),
],
```

Source: [Angular: Server and hybrid rendering](https://angular.dev/guide/ssr)

## route-prefetching

Set `withPreloading(PreloadAllModules)` in the router config to preload route modules. The separate `@defer` block fetches its reviews chunk when the browser is idle.

```ts
// src/app/app.config.ts
import { ApplicationConfig } from '@angular/core';
import { provideRouter, withPreloading, PreloadAllModules } from '@angular/router';
import { routes } from './app.routes';

export const appConfig: ApplicationConfig = {
  providers: [provideRouter(routes, withPreloading(PreloadAllModules))],
};
```

```html
<!-- any template: load the chunk on interaction, prefetch it when the browser is idle -->
@defer (on interaction; prefetch on idle) {
  <app-book-reviews />
} @placeholder {
  <button>Show reviews</button>
}
```

Source: [Angular: Customizing route behavior](https://angular.dev/guide/routing/customizing-route-behavior)

## islands

Enable `provideClientHydration()` and use `@defer` to pick a hydration trigger per block. Here one block hydrates when it comes into view, and the other never hydrates.

```ts
// src/app/app.config.ts
providers: [provideClientHydration()],
```

```html
<!-- src/app/pages/book.page.ts template -->
<app-book-detail [book]="book()" />

@defer (hydrate on viewport) {
  <app-related-books [bookId]="book().id" />
}

@defer (on viewport; hydrate never) {
  <app-static-footer />
}
```

Source: [Angular: Incremental hydration](https://angular.dev/guide/incremental-hydration)

## render-modes

Pick a render mode per route. The example below uses server rendering, prerendering and client rendering, and it prerenders the top ids for `book/:id` while the server renders the rest.

```ts
// src/app/app.routes.server.ts
import { inject } from '@angular/core';
import { RenderMode, PrerenderFallback, ServerRoute } from '@angular/ssr';

export const serverRoutes: ServerRoute[] = [
  { path: '', renderMode: RenderMode.Server },
  { path: 'about', renderMode: RenderMode.Prerender },
  { path: 'account', renderMode: RenderMode.Client },
  {
    path: 'book/:id',
    renderMode: RenderMode.Prerender,
    fallback: PrerenderFallback.Server,
    async getPrerenderParams() {
      const ids = await inject(BooksApi).topIds();
      return ids.map((id) => ({ id }));
    },
  },
  { path: '**', renderMode: RenderMode.Server, status: 404 },
];
```

Source: [Angular: Server and hybrid rendering](https://angular.dev/guide/ssr)

## reactivity

The cover component uses `computed()` to derive the image URL and decide whether to show the image or its fallback.

```ts
// src/app/book/book-cover.ts
import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';

@Component({
  selector: 'app-book-cover',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (showImage()) {
      <img [src]="readySrc()" [alt]="title()" (error)="failedSrc.set(readySrc())" />
    } @else {
      <div role="img">Cover unavailable</div>
    }
  `,
})
export class BookCover {
  readonly title = input.required<string>();
  readonly src = input.required<string | null>();
  protected readonly failedSrc = signal<string | null>(null);
  protected readonly readySrc = computed(() => getLargeBookImageUrl(this.src() ?? EMPTY_IMAGE_URL));
  protected readonly showImage = computed(() => this.readySrc() !== this.failedSrc());
}
```

Source: [Angular: Signals](https://angular.dev/guide/signals)

## bundle-analysis

`ng build --stats-json` writes `browser-stats.json` for the esbuild analyzer.

```sh
ng build --stats-json
# then open https://esbuild.github.io/analyze/ and load dist/books/browser-stats.json
```

```json
// angular.json, configurations.production
"budgets": [
  { "type": "initial", "maximumWarning": "500kB", "maximumError": "1MB" },
  { "type": "anyComponentStyle", "maximumWarning": "4kB", "maximumError": "8kB" }
]
```

Source: [Angular CLI: ng build](https://angular.dev/cli/build)

## early-hints

Set `headers` on the catch-all route to preconnect to the font host. If you need a URL for a hashed file, look it up in the build output.

```ts
// src/app/app.routes.server.ts
import { RenderMode, ServerRoute } from '@angular/ssr';

export const serverRoutes: ServerRoute[] = [
  {
    path: '**',
    renderMode: RenderMode.Server,
    headers: { Link: '<https://fonts.gstatic.com>; rel=preconnect; crossorigin' },
  },
];
```

Source: [Angular SSR: setting headers and status codes](https://angular.dev/guide/ssr)

## streaming-ssr

Flush a fixed `<head>` from the Express handler while Angular renders, then send the rest of Angular's HTML. The status code and head are fixed before rendering starts.

```ts
// src/server.ts
import { AngularNodeAppEngine } from '@angular/ssr/node';
import express from 'express';

const app = express();
const angularApp = new AngularNodeAppEngine();
// Copy the <head> of the built index.server.html, with its hashed CSS link.
const HEAD = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Books</title>
<link rel="stylesheet" href="/styles-HASH.css"></head>`;

app.use(async (req, res, next) => {
  if (!req.accepts('html')) return next();
  res.status(200).type('html').write(HEAD); // sent before Angular renders
  const response = await angularApp.handle(req);
  const html = response ? await response.text() : '<body></body>';
  res.end(html.slice(html.indexOf('</head>') + '</head>'.length)); // body only
});
```

Source: [Angular: Server-side rendering](https://angular.dev/guide/ssr)

## service-worker

Register the worker with `provideServiceWorker` in the app config. The sample `ngsw-config.json` sets what the worker caches.

```ts
// src/app/app.config.ts
import { ApplicationConfig, isDevMode } from '@angular/core';
import { provideServiceWorker } from '@angular/service-worker';

export const appConfig: ApplicationConfig = {
  providers: [
    provideServiceWorker('ngsw-worker.js', {
      enabled: !isDevMode(),
      registrationStrategy: 'registerWhenStable:30000',
    }),
  ],
};
```

```json
// ngsw-config.json
{
  "index": "/index.html",
  "assetGroups": [
    { "name": "app", "installMode": "prefetch",
      "resources": { "files": ["/favicon.ico", "/index.html", "/*.css", "/*.js"] } }
  ],
  "dataGroups": [
    { "name": "api", "urls": ["/api/**"],
      "cacheConfig": { "strategy": "performance", "maxSize": 100, "maxAge": "1d" } }
  ]
}
```

Source: [Angular: Getting started with service workers](https://angular.dev/ecosystem/service-workers/getting-started), [Angular: Service worker configuration](https://angular.dev/ecosystem/service-workers/config)

## css-splitting

Put the rules in the component's `styles` so they load with the lazy book route.

```ts
// src/app/book/book.component.ts
import { Component } from '@angular/core';

@Component({
  selector: 'app-book',
  template: `<article class="detail">…</article>`,
  styles: `.detail { max-width: 60ch; }`, // ships with this component
})
export class BookComponent {}

// src/app/app.routes.ts
export const routes = [
  { path: 'books/:id', loadComponent: () => import('./book/book.component').then((m) => m.BookComponent) },
];
```

Source: [Angular: styling components](https://angular.dev/guide/components/styling)
