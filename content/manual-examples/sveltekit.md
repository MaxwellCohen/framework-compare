## bundle-analysis

Put `rollup-plugin-visualizer` after `sveltekit()` in the Vite config. After `vite build`, open `stats.html` to see the bundle.

```ts
// vite.config.ts
import { sveltekit } from '@sveltejs/kit/vite';
import tailwindcss from '@tailwindcss/vite';
import { visualizer } from 'rollup-plugin-visualizer';
import { defineConfig } from 'vite';

export default defineConfig({
	plugins: [
		tailwindcss(),
		sveltekit({ /* … */ }),
		visualizer({ filename: 'stats.html', gzipSize: true })
	]
});
```

Source: [SvelteKit: Performance](https://svelte.dev/docs/kit/performance)

## third-party-scripts

Add the Vite plugin and print the Partytown snippet in the root layout. Mark the scripts you want to run in the worker with `type="text/partytown"`.

```js
// vite.config.js
import { sveltekit } from '@sveltejs/kit/vite';
import { partytownVite } from '@qwik.dev/partytown/utils';

export default { plugins: [sveltekit(), partytownVite()] };
```

```svelte
<!-- src/routes/+layout.svelte -->
<script>
	import { partytownSnippet } from '@qwik.dev/partytown/integration';
</script>

<svelte:head>
	<script>
		// Forward the necessary functions to the web worker layer
		partytown = { forward: ['dataLayer.push'] };
	</script>
	{@html '<script>' + partytownSnippet() + '</script>'}
	<script type="text/partytown" src="https://www.googletagmanager.com/gtag/js?id=YOUR-ID-HERE"></script>
</svelte:head>
```

Source: [Partytown: SvelteKit](https://partytown.qwik.dev/sveltekit/)
