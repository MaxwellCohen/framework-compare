## css-inlining

Read the sheet in the build program and push it into `Head.more` as a `<style>` tag. The tag's `body` is written without escaping, so use it only for a stylesheet you control.

```blood
pub fn add_home(mut site: web.build.Site)
    needs { std.sys.Fs }
    fails { std.sys.IoError, std.Malformed }
{
    let css = std.sys.Fs.read_text("styles.css")?
    let head = web.Head {
        title: "Books",
        more: [web.Head.Tag { kind: "style", attrs: [], body: css }],
    }
    site.add_page("/", head) { v => v.h1 { v => v.text("Books") } }
}
```

Source: [Migrating a landing page](https://github.com/anomalyco/blood-web/blob/8c85c3e72a82c64792a0ede1a312526b9948f596/docs/migrating-a-landing-page.md)

## font-optimization

Copy the Fontsource `.woff2` into `public/fonts/` and write the `@font-face` rule in `public/fonts.css`. `preload_fonts` adds the preload tag, and `site.header` sets a long cache lifetime.

```blood
pub fn add_font_page(mut site: web.build.Site) {
    site.public_dir = "public"
    site.header("/fonts/*", "Cache-Control", "public, max-age=31536000, immutable")
    let head = web.Head {
        title: "Books",
        styles: ["/fonts.css"],
        preload_fonts: ["/fonts/geist-latin-wght-normal.woff2"],
    }
    site.add_page("/", head) { v => v.h1 { v => v.text("Books") } }
}
```

Source: [Migrating a landing page](https://github.com/anomalyco/blood-web/blob/8c85c3e72a82c64792a0ede1a312526b9948f596/docs/migrating-a-landing-page.md) · [Fontsource](https://fontsource.org)

## image-pipeline

This uses Cloudflare image transformations, which have to be turned on for the zone. `v.attr` writes the resized URLs into `src` and `srcset`.

```blood
pub fn cover(file: str, alt: str, mut v: web.View<()>) {
    v.el("img") { v =>
        v.attr("src", "/cdn-cgi/image/width=200,format=auto/${file}")
        v.attr("srcset", "/cdn-cgi/image/width=200,format=auto/${file} 1x, /cdn-cgi/image/width=400,format=auto/${file} 2x")
        v.attr("width", "200")
        v.attr("height", "300")
        v.attr("alt", alt)
    }
}
```

Source: [Views](https://github.com/anomalyco/blood-web/blob/8c85c3e72a82c64792a0ede1a312526b9948f596/examples/docs/content/views.md) · [Cloudflare: Transform via URL](https://developers.cloudflare.com/images/transform-images/transform-via-url/)

## caching

Set `Cache-Control` on the response so a CDN in front of the server can keep the page for a minute.

```blood
pub fn books_page() -> http.Response {
    web.http.page(web.Head { title: "Books" }, .Static) { v =>
        v.h1 { v => v.text("Books") }
    }.with_header("Cache-Control", "public, s-maxage=60, stale-while-revalidate=300")
}
```

Source: [Static sites & servers](https://github.com/anomalyco/blood-web/blob/8c85c3e72a82c64792a0ede1a312526b9948f596/examples/docs/content/deploy.md)

## route-prefetching

Turn on `prefetch` in the static builder. It always skips `/api/*`, `/auth/*` and `/logout*`, and `prefetch_exclude` adds your own patterns.

```blood
pub fn prefetched_site() -> web.build.Site {
    let site = web.build.Site.new("dist")
    site.prefetch = true
    site.prefetch_exclude = ["/cart/*"]
    site
}
```

Source: [build.blood](https://github.com/anomalyco/blood-web/blob/8c85c3e72a82c64792a0ede1a312526b9948f596/pkg/web/build/build.blood) · [prefetch.blood](https://github.com/anomalyco/blood-web/blob/8c85c3e72a82c64792a0ede1a312526b9948f596/pkg/web/http/prefetch.blood)

## streaming-ssr

Send the heading from `start_page` while the query runs, then call `finish_page` with the rows. Your server keeps the page open between the two calls with an `http.Exchange`.

```blood
pub fn start_page() -> web.PageStream {
    let page = web.PageStream.new(web.Head { title: "Books" })
    page.chunk { v => v.h1 { v => v.text("Books") } }
    page.open_tag("main")
    page
}

pub fn finish_page(mut page: web.PageStream, titles: [str]) {
    page.chunk { v =>
        v.ul { v =>
            for title in titles { v.li { v => v.text(title) } }
        }
    }
    page.finish()
}
```

Source: [Send the first part early](https://github.com/anomalyco/blood-web/blob/8c85c3e72a82c64792a0ede1a312526b9948f596/examples/docs/content/deploy.md#send-the-first-part-early) · [Stream tests, with a small server](https://github.com/anomalyco/blood-web/blob/8c85c3e72a82c64792a0ede1a312526b9948f596/pkg/web/http/stream_tests.blood)

## early-hints

Add a `Link` header rule for the page. The builder writes it to `_headers`, which Cloudflare and Netlify read.

```blood
pub fn add_preload_header(mut site: web.build.Site) needs { std.sys.Fs } fails { std.sys.IoError } {
    let css = site.add_asset("styles.css", "styles.css")?
    site.header("/", "Link", "<${css}>; rel=preload; as=style")
}
```

Source: [Static sites & servers](https://github.com/anomalyco/blood-web/blob/8c85c3e72a82c64792a0ede1a312526b9948f596/examples/docs/content/deploy.md)

## islands

Mount a component with `v.mount` and choose when its code loads. This one waits until it scrolls into view.

```blood
pub fn book_page(mut v: web.View<()>) {
    v.h1 { v => v.text("Dune") }
    v.p { v => v.text("Plain HTML with no script.") }
    v.mount(demo.app.app(), src: "/counter.wasm", boot: .Visible)
}
```

Source: [Islands](https://github.com/anomalyco/blood-web/blob/8c85c3e72a82c64792a0ede1a312526b9948f596/examples/docs/content/islands.md)

## render-modes

Share one view function between the build program and the server. Each program decides which routes it renders.

```blood
pub fn about_body(mut v: web.View<()>) {
    v.h1 { v => v.text("About") }
}

/// Static: the build program writes `dist/about/index.html`.
pub fn add_about(mut site: web.build.Site) {
    site.add_page("/about", web.Head { title: "About" }) { v => about_body(mut v) }
}

/// Per request: the server calls this from its route handler.
pub fn about_response() -> http.Response {
    web.http.page(web.Head { title: "About" }, .Static) { v => about_body(mut v) }
}
```

Source: [Static sites & servers](https://github.com/anomalyco/blood-web/blob/8c85c3e72a82c64792a0ede1a312526b9948f596/examples/docs/content/deploy.md)

## picture

Write the elements with `v.el` and prepare the AVIF and JPEG files before the build.

```blood
pub fn hero(mut v: web.View<()>) {
    v.el("picture") { v =>
        v.el("source") { v =>
            v.attr("type", "image/avif")
            v.attr("srcset", "/hero.avif")
        }
        v.el("img") { v =>
            v.attr("src", "/hero.jpg")
            v.attr("alt", "A shelf of books")
        }
    }
}
```

Source: [Views](https://github.com/anomalyco/blood-web/blob/8c85c3e72a82c64792a0ede1a312526b9948f596/examples/docs/content/views.md)

## reactivity

`v.memo` skips drawing and comparing a row while its `rev` stays the same. Raise `rev` whenever the row changes.

```blood
pub struct Book { pub id: u64, pub title: str, pub rev: u64 }

pub fn draw_row(book: Book, mut v: web.View<()>) {
    v.memo(book.id, book.rev) { v =>
        v.li { v => v.text(book.title) }
    }
}
```

Source: [Skipping unchanged parts](https://github.com/anomalyco/blood-web/blob/8c85c3e72a82c64792a0ede1a312526b9948f596/examples/docs/content/state.md#skipping-unchanged-parts)

## bundle-analysis

Print the report that `site.build()` returns. It lists the HTML, JavaScript and WebAssembly bytes of each page.

```blood
pub fn build_and_report(mut site: web.build.Site)
    needs { std.sys.Fs, std.sys.Stdio }
    fails { std.sys.IoError }
{
    let report = site.build()?
    std.sys.Stdio.write_out(report.format_table())?
}
```

Source: [Static sites](https://github.com/anomalyco/blood-web/blob/8c85c3e72a82c64792a0ede1a312526b9948f596/examples/docs/content/deploy.md#static-sites) · [report.blood](https://github.com/anomalyco/blood-web/blob/8c85c3e72a82c64792a0ede1a312526b9948f596/pkg/web/build/report.blood)

## third-party-scripts

Add the script tag to `Head.more` and set `async` yourself.

```blood
pub fn analytics_head() -> web.Head {
    web.Head {
        title: "Books",
        more: [web.Head.Tag.script("https://example.com/analytics.js", false).attr("async", "")],
    }
}
```

Source: [Migrating a landing page](https://github.com/anomalyco/blood-web/blob/8c85c3e72a82c64792a0ede1a312526b9948f596/docs/migrating-a-landing-page.md)

## multi-host-deployment

Build the static site and upload the folder to any host, or build the server as a native program and run it behind a proxy.

```sh
# Static files in target/site, for any host
blood run site.main

# A server: copy these two files to the machine
blood build tasks.bw_call -o target/tasks.wasm --emit cdylib \
  --target wasm32-unknown-unknown --opt z --lto full
blood build tasks.main -o target/tasks
```

Source: [Static sites & servers](https://github.com/anomalyco/blood-web/blob/8c85c3e72a82c64792a0ede1a312526b9948f596/examples/docs/content/deploy.md)

## service-worker

Write `src/sw.js` and a one-line `src/register-sw.js` that calls `navigator.serviceWorker.register("/sw.js")`. Copy the worker to the site root without a hash so its address stays the same.

```blood
pub fn add_worker(mut site: web.build.Site) needs { std.sys.Fs } fails { std.sys.IoError } {
    site.add_raw_file("sw.js", "src/sw.js")?
    let register = site.add_asset("register-sw.js", "src/register-sw.js")?
    let head = web.Head { title: "Books", more: [web.Head.Tag.script(register)] }
    site.add_page("/", head) { v => v.h1 { v => v.text("Books") } }
}
```

Source: [What's missing](https://github.com/anomalyco/blood-web/blob/8c85c3e72a82c64792a0ede1a312526b9948f596/examples/docs/content/limits.md) · [build.blood](https://github.com/anomalyco/blood-web/blob/8c85c3e72a82c64792a0ede1a312526b9948f596/pkg/web/build/build.blood)

## css-splitting

List a shared sheet and one sheet per page in `Head.styles`.

```blood
pub fn add_pages(mut site: web.build.Site) needs { std.sys.Fs } fails { std.sys.IoError } {
    let base = site.add_asset("base.css", "styles/base.css")?
    let list = site.add_asset("list.css", "styles/list.css")?
    let book = site.add_asset("book.css", "styles/book.css")?
    site.add_page("/", web.Head { title: "Books", styles: [base.clone(), list] }) { v =>
        v.h1 { v => v.text("Books") }
    }
    site.add_page("/dune", web.Head { title: "Dune", styles: [base, book] }) { v =>
        v.h1 { v => v.text("Dune") }
    }
}
```

Source: [Static sites & servers](https://github.com/anomalyco/blood-web/blob/8c85c3e72a82c64792a0ede1a312526b9948f596/examples/docs/content/deploy.md) · [Views](https://github.com/anomalyco/blood-web/blob/8c85c3e72a82c64792a0ede1a312526b9948f596/examples/docs/content/views.md)
