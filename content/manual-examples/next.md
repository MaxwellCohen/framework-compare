## islands

Pages are Server Components by default, so give `LikeButton` the `'use client'` directive and it can be interactive while the rest of the page ships no component JS.

```tsx
// app/[id]/page.tsx (Server Component)
import LikeButton from '@/app/ui/like-button'
import { getPost } from '@/lib/data'

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const post = await getPost(id)
  return (
    <main>
      <h1>{post.title}</h1>
      <LikeButton likes={post.likes} />
    </main>
  )
}
```

```tsx
// app/ui/like-button.tsx
'use client'

import { useState } from 'react'

export default function LikeButton({ likes }: { likes: number }) {
  // …
}
```

Source: [Next.js: Server and Client Components](https://nextjs.org/docs/app/getting-started/server-and-client-components)

## render-modes

Export `ensureStatic = 'shell'` from the root layout to require a static shell. Use `'navigation'` if the whole route needs to be static.

```tsx
// app/layout.tsx
import { Suspense } from 'react'
// …
// Every route's App Shell (sidebar, header, Suspense fallbacks) must stay static;
// request-specific content streams in behind Suspense at prefetch/navigation time.
export const ensureStatic = 'shell'

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <Suspense fallback={<HomeLinkFallback />}>
          <HomeLink />
        </Suspense>
        {children}
      </body>
    </html>
  )
}
```

Source: [Next.js: ensureStatic](https://nextjs.org/docs/app/api-reference/file-conventions/route-segment-config/ensureStatic)
