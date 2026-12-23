# Toronto portfolio

This checkout's portfolio is a small Cloudflare-native publishing site.
Cloudflare Pages serves the frontend, a Worker provides the API, D1 stores
SQLite content and sessions, and R2 stores uploaded images. See the
[deployment guide](deploy-portfolio-cloudflare.md) for setup.

## Personalize the homepage

Edit [`public/index.html`](../public/index.html) to replace `[Your Name]` and
`[your role]`, set the LinkedIn and Instagram profile links, and update the
page title, description, canonical URL, and Open Graph text. The U of T link is
already set to the university website. The palette is defined in
[`public/assets/site.css`](../public/assets/site.css): `#f0e2a3`, `#454e9e`,
`#e2d58b`, and `#c1d37f`.

## Publish articles

Open `/admin/` and sign in with the one-time credential made by
`cloudflare/scripts/create-admin.ps1`. The editor supports drafts, published
articles, pinned articles, subtitles, local thumbnails, and page-number
pagination on the homepage. Published articles are sorted newest first.

Article bodies are stored as plain text in D1. Separate paragraphs with a blank
line. The body is returned as text and inserted with browser text APIs, so
article content is not interpreted as HTML. The Worker does no document
conversion or indexing.

To start an article from a document, sign in and choose **Import document**.
Select PDF or DOCX, choose a file (up to 10 MB), review the extracted text,
and continue to the article editor. The title starts from the filename. The
article remains unsaved until you save it in the editor, and starts as a draft.
The importer runs in the browser, so document bytes do not consume Worker CPU
time or leave your device until you save the extracted text. The current
administrator accounts have the same privileges; the importer checks that
session and returns HTTP 403 for visitors without one. The importer's source
and parsing libraries are public static assets, as is normal for browser code.
Text is limited to 24 KB, PDFs to 100 pages, and scanned PDFs require OCR
before import. Formatting, images, and complex PDF reading order may not be
preserved; review the result before publishing.

Images upload as raw request streams to R2. The Worker accepts JPEG, PNG, WebP,
and GIF files up to 8 MB and references them as `/media/<id>.<extension>`.

## Search previews

The homepage's title, description, canonical link, and Open Graph fields are
static in `public/index.html`. The article view updates the browser title and
description from the article after it loads. Those per-article tags are
client-rendered; crawlers that do not run JavaScript will see the generic
article metadata in `public/post/index.html`.

No third-party fonts, image hosts, or analytics are required. The importer
uses locally served PDF.js and Mammoth libraries; their licenses are in
`public/assets/vendor/`. The pinned package versions are in `package.json`.

## Testing

Run `npm run test:cloudflare` to check access to the document importer. For
the upstream Go suite, use Linux with Go, GCC, Make, and Node installed, run
`make assets`, then `go test ./...`. Git checks out text files with LF line
endings for the shell scripts, embedded templates, and golden files used by
these tests.
