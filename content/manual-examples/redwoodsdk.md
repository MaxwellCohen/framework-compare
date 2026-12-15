## picture

The RedwoodSDK docs leave the `<picture>` markup to you, so write the `<picture>` in a server component and serve both crops from `public/`, with the landscape crop for wide screens and the square one for narrow screens. Use React's `srcSet` spelling.

```tsx
// src/app/components/Hero.tsx
export function Hero() {
  return (
    <picture>
      {/* art direction: a square crop on narrow screens */}
      <source media="(max-width: 640px)" srcSet="/images/hero-square-640.webp"
              width={640} height={640} />
      <source media="(min-width: 641px)" srcSet="/images/hero-wide-1600.webp"
              width={1600} height={900} />
      <img src="/images/hero-wide-1600.jpg" alt="Shelves of books"
           width={1600} height={900} fetchPriority="high" decoding="async" />
    </picture>
  );
}
```

Source: [MDN: the picture element](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/picture) · [RedwoodSDK: Public Assets](https://docs.rwsdk.com/guides/frontend/public-assets)

## css-inlining

Use Vite's `?inline` query to get the stylesheet as text (`?url` would give you a URL), then write it into a `<style>` in the Document. The Document runs only on the server, so the CSS string stays out of the client bundle.

```tsx
// src/app/Document.tsx
import styles from "./styles.css?inline"; // was: import styles from "./styles.css?url";

export const Document: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <html lang="en">
    <head>
      <meta charSet="utf-8" />
      <title>RedwoodSDK App</title>
      {/* was: <link rel="stylesheet" href={styles} /> */}
      <style dangerouslySetInnerHTML={{ __html: styles }} />
      <link rel="modulepreload" href="/src/client.tsx" />
    </head>
    <body>
      {children}
      <script>import("/src/client.tsx")</script>
    </body>
  </html>
);
```

Source: [RedwoodSDK: Tailwind CSS](https://docs.rwsdk.com/guides/frontend/tailwind) · [Vite: disabling CSS injection](https://vite.dev/guide/features.html#disabling-css-injection-into-the-page)

## font-optimization

Import the Fontsource package at the top of the stylesheet to pick up its `@font-face` rules and local font files. Vite bundles them like any other CSS import.

```css
/* src/app/styles.css */
@import "@fontsource-variable/inter";
@import "tailwindcss";

@theme {
  --font-sans: "Inter Variable", ui-sans-serif, system-ui, sans-serif;
}
```

Source: [Fontsource: Installing fonts](https://fontsource.org/docs/getting-started/install)

## image-pipeline

Enable Cloudflare Images transformations for your zone, then build the `/cdn-cgi/image/<OPTIONS>/<SOURCE>` URLs by hand. The helper writes a `srcSet` with the widths you need and lets Cloudflare choose the best format the browser supports.

```tsx
// src/app/components/CfImage.tsx
const cf = (src: string, width: number) =>
  `/cdn-cgi/image/width=${width},quality=75,format=auto${src}`;

export function CfImage({ src, alt, width, height }: {
  src: string; alt: string; width: number; height: number;
}) {
  return (
    <img
      src={cf(src, width)}
      srcSet={[1, 2].map((d) => `${cf(src, width * d)} ${width * d}w`).join(", ")}
      sizes={`${width}px`}
      alt={alt} width={width} height={height} loading="lazy" decoding="async"
    />
  );
}
```

Source: [Cloudflare Images: Transform via URL](https://developers.cloudflare.com/images/transform-images/transform-via-url/)

## caching

Give the route a small handler before the page and set `Cache-Control` on `response.headers` so the browser and Cloudflare's edge can cache the HTML.

```tsx
// src/worker.tsx
import { defineApp } from "rwsdk/worker";
import { render, route } from "rwsdk/router";
import { Document } from "@/app/Document";
import { BookPage } from "@/app/pages/BookPage";

export default defineApp([
  render(Document, [
    route("/books/:id", [
      ({ response }) => {
        response.headers.set("Cache-Control", "public, max-age=60, s-maxage=300");
      },
      BookPage,
    ]),
  ]),
]);
```

Source: [RedwoodSDK: Request Handling, Routing & Responses](https://docs.rwsdk.com/core/routing)

## route-prefetching

Pass `onHydrated` from `initClientNavigation` into `initClient`. Then use `<link rel="x-prefetch">` to mark the routes a reader might visit next.

```tsx
// src/client.tsx
import { initClient, initClientNavigation } from "rwsdk/client";

const { handleResponse, onHydrated } = initClientNavigation();
initClient({ handleResponse, onHydrated });
```

```tsx
// src/app/pages/BlogListPage.tsx
import { link } from "@/shared/links";

export function BlogListPage({ posts }) {
  return posts.map((post) => {
    const href = link("/blog/:slug", { slug: post.slug });
    return (
      <article key={post.id}>
        <link rel="x-prefetch" href={href} />
        <a href={href}><h2>{post.title}</h2></a>
      </article>
    );
  });
}
```

Source: [RedwoodSDK: Client Side Navigation](https://docs.rwsdk.com/guides/frontend/client-side-nav)

## streaming-ssr

Wrap the async list in `<Suspense>` so the shell and fallback go out first.

```tsx
// src/app/pages/todos/TodoPage.tsx
import { Suspense } from "react";

export async function Todos({ ctx }) {
  const todos = await db.todo.findMany({ where: { userId: ctx.user.id } });
  return <ol>{todos.map((todo) => <li key={todo.id}>{todo.title}</li>)}</ol>;
}

export async function TodoPage({ ctx }) {
  return (
    <div>
      <h1>Todos</h1>
      <Suspense fallback={<div>Loading...</div>}>
        <Todos ctx={ctx} />
      </Suspense>
    </div>
  );
}
```

Source: [RedwoodSDK: React Server Components](https://docs.rwsdk.com/core/react-server-components)

## early-hints

Set a `Link` header in middleware if you want the hint on every response. This example preloads a font from `public/`, so it can use the same URL on every build. Cloudflare can send that `Link` preload as 103 Early Hints when Early Hints is on for the zone.

```ts
// src/app/headers.ts
import type { RouteMiddleware } from "rwsdk/worker";

export const preloadHeaders = (): RouteMiddleware => ({ response }) => {
  response.headers.append(
    "Link",
    "</fonts/brand-font.woff2>; rel=preload; as=font; type=font/woff2; crossorigin",
  );
};

// src/worker.tsx
export default defineApp([
  preloadHeaders(),
  render(Document, [route("/", HomePage)]),
]);
```

Source: [RedwoodSDK: Security](https://docs.rwsdk.com/core/security) · [Cloudflare: Early Hints](https://developers.cloudflare.com/cache/advanced-configuration/early-hints/)

## islands

Put `"use client"` on the interactive piece. The surrounding page stays a server component.

```tsx
// src/app/components/LikeButton.tsx
"use client";
import { useState } from "react";

export function LikeButton() {
  const [likes, setLikes] = useState(0);
  return <button onClick={() => setLikes(likes + 1)}>Like ({likes})</button>;
}

// src/app/pages/BookPage.tsx (server component, no client JS of its own)
import { LikeButton } from "@/app/components/LikeButton";

export async function BookPage({ params }) {
  const book = await getBook(params.id);
  return (
    <article>
      <h1>{book.title}</h1>
      <p>{book.description}</p>
      <LikeButton />
    </article>
  );
}
```

Source: [RedwoodSDK: React Server Components](https://docs.rwsdk.com/core/react-server-components)

## render-modes

Choose the render behavior for a route group in the third argument to `render()`. With `{ rscPayload: false }` and a Document without a client script, the `/docs` routes serve HTML without hydration. With `{ ssr: false }`, client components render only in the browser.

```tsx
// src/worker.tsx
import { defineApp } from "rwsdk/worker";
import { render, prefix } from "rwsdk/router";
import { ReactDocument, StaticDocument } from "@/app/Document";

export default defineApp([
  // Default: SSR with the RSC payload, so the page hydrates
  render(ReactDocument, [prefix("/app", appRoutes)]),
  // Static HTML, no hydration (StaticDocument has no client script)
  render(StaticDocument, [prefix("/docs", docsRoutes)], { rscPayload: false }),
  // Client components render only in the browser
  render(ReactDocument, [prefix("/spa", spaRoutes)], { ssr: false }),
]);
```

Source: [RedwoodSDK: sdk/router](https://docs.rwsdk.com/reference/sdk-router)

## reactivity

Enable the compiler on `@vitejs/plugin-react` in `vite.config.mts`, ahead of the other plugins.

```ts
// vite.config.mts
import { defineConfig } from "vite";
import { redwood } from "rwsdk/vite";
import { cloudflare } from "@cloudflare/vite-plugin";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [
    react({
      babel: {
        plugins: ["babel-plugin-react-compiler"],
      },
    }),
    cloudflare({ viteEnvironment: { name: "worker" } }),
    redwood(),
  ],
});
```

Source: [RedwoodSDK: React Compiler](https://docs.rwsdk.com/guides/optimize/react-compiler)

## bundle-analysis

Add `rollup-plugin-visualizer` to RedwoodSDK's Vite plugins. Open `stats.html` after the build to see what's in the bundles.

```ts
// vite.config.mts
import { defineConfig, type PluginOption } from "vite";
import { redwood } from "rwsdk/vite";
import { cloudflare } from "@cloudflare/vite-plugin";
import { visualizer } from "rollup-plugin-visualizer";

export default defineConfig({
  plugins: [
    cloudflare({ viteEnvironment: { name: "worker" } }),
    redwood(),
    visualizer({ filename: "stats.html", gzipSize: true }) as PluginOption,
  ],
});
```

Source: [rollup-plugin-visualizer: README](https://github.com/btd/rollup-plugin-visualizer)

## third-party-scripts

Put the tags in the Document. Give the external script `async` and allow its host in `script-src` in `src/app/headers.ts`. An inline snippet needs the request's `rw.nonce` to pass the CSP.

```tsx
// src/app/Document.tsx
export const Document = ({ rw, children }) => (
  <html lang="en">
    <head>
      {/* … */}
      <script async src="https://plausible.io/js/script.js" data-domain="books.example" />
    </head>
    <body>
      {children}
      <script nonce={rw.nonce}>
        {`window.plausible = window.plausible || function () { (plausible.q = plausible.q || []).push(arguments) };`}
      </script>
      <script>import("/src/client.tsx")</script>
    </body>
  </html>
);
```

Source: [RedwoodSDK: Security](https://docs.rwsdk.com/core/security) · [RedwoodSDK: Documents](https://docs.rwsdk.com/guides/frontend/documents)

## multi-host-deployment

The documented setup builds for Cloudflare Workers with `@cloudflare/vite-plugin` and deploys with `pnpm release`. Pick staging or production through Wrangler environments. For another host, you'd write your own adapter.

```ts
// vite.config.mts
import { defineConfig } from "vite";
import { redwood } from "rwsdk/vite";
import { cloudflare } from "@cloudflare/vite-plugin";

export default defineConfig({
  plugins: [cloudflare({ viteEnvironment: { name: "worker" } }), redwood()],
});
```

```bash
pnpm release                           # production Worker
CLOUDFLARE_ENV=staging pnpm release    # uses env.staging from wrangler.jsonc
```

Source: [RedwoodSDK: Hosting](https://docs.rwsdk.com/core/hosting)

## service-worker

Register `/sw.js` from a client component mounted on every page.

```js
// public/sw.js
const CACHE = "app-v1"; // change the name on each deploy

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET" || new URL(request.url).origin !== location.origin) return;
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
// src/app/components/RegisterServiceWorker.tsx
"use client";
import { useEffect } from "react";

export function RegisterServiceWorker() {
  useEffect(() => {
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js");
  }, []);
  return null;
}
```

Source: [Using Service Workers (MDN)](https://developer.mozilla.org/en-US/docs/Web/API/Service_Worker_API/Using_Service_Workers) · [RedwoodSDK: Public Assets](https://docs.rwsdk.com/guides/frontend/public-assets)

## css-splitting

Give each route group its own Document that links a different `?url` stylesheet. `HomePage` and `adminRoutes` stand for your own pages.

```tsx
// src/worker.tsx
import { render, route, prefix } from 'rwsdk/router';
import { defineApp } from 'rwsdk/worker';
import siteCss from './app/site.css?url';
import adminCss from './app/admin.css?url';

const Doc = (href: string) => ({ children }: { children: React.ReactNode }) => (
  <html lang="en">
    <head>
      <link rel="stylesheet" href={href} />
    </head>
    <body>{children}</body>
  </html>
);

export default defineApp([
  render(Doc(siteCss), [route('/', HomePage)]),
  render(Doc(adminCss), [prefix('/admin', adminRoutes)]),
]);
```

Source: [RedwoodSDK: Documents](https://docs.rwsdk.com/guides/frontend/documents) · [RedwoodSDK: Tailwind](https://docs.rwsdk.com/guides/frontend/tailwind)
