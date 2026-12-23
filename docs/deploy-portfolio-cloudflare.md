# Deploy the portfolio on Cloudflare

This portfolio uses Cloudflare Pages for static files, a Cloudflare Worker for
the API, D1 for SQLite content and sessions, and R2 for uploaded images. There
is no Render service, local disk dependency, or external database provider.

## Services

- **Pages** serves the static homepage, article view, and `/admin/` interface.
  Pages Functions forward `/api/*` and `/media/*` through the `CMS_API` service
  binding.
- **Workers** runs the CMS API with a hard 10 ms CPU limit per invocation.
- **D1** stores administrator credentials, sessions, and article content.
- **R2** stores uploaded thumbnails. The API streams each upload to R2 without
  buffering, decoding, resizing, or scanning the file.

The article body is plain text and is limited to 24 KB. The Worker stores it as
provided; document import extracts PDF and DOCX text in the administrator's
browser, without sending the original file to the Worker. Image uploads accept
JPEG, PNG, WebP, and GIF up to 8 MB.
Requests wait on D1 and R2 I/O, which Cloudflare excludes from CPU time. The
10 ms limit is configured for both the Pages Functions and the API Worker.
If any route exceeds its budget, Cloudflare terminates that request, so the
limit is a runtime cap rather than a latency guarantee.

## 1. Create D1 and R2

Install Node.js, then authenticate Wrangler with the Cloudflare account that
will host the site:

```powershell
npx wrangler login
npx wrangler d1 create toronto-portfolio
npx wrangler r2 bucket create toronto-portfolio-media
```

Copy the D1 `database_id` Wrangler returns into
[`cloudflare/worker/wrangler.toml`](../cloudflare/worker/wrangler.toml),
replacing `REPLACE_WITH_D1_DATABASE_ID`. Keep the database name and R2 bucket
name as `toronto-portfolio` and `toronto-portfolio-media`.

Apply the schema and deploy the API Worker:

```powershell
Push-Location cloudflare/worker
npx wrangler d1 migrations apply toronto-portfolio --remote
npx wrangler deploy
Pop-Location
```

The Worker has no public `workers.dev` endpoint. Pages calls it through a
service binding, so the API stays on the same site origin as the admin UI.

## 2. Create an administrator

From the repository root, run:

```powershell
.\cloudflare\scripts\create-admin.ps1 -Email "you@example.com"
```

The command generates a random 256-bit password, stores only its SHA-256 hash
in D1, and prints the password once after the D1 write succeeds. Save it in a
password manager. Running the command again for the same email replaces its
credential and signs out existing sessions.

The credential is generated randomly so it can be verified with a fast hash
within the 10 ms CPU budget. The CLI does not accept a human-selected password.
The admin session cookie is HTTP-only, same-site, secure on HTTPS, and lasts
30 days.

## 3. Deploy Pages

Create a Cloudflare Pages project named `toronto-portfolio` connected to this
repository. Use the repository root and `public` as the output directory. Leave
the build command empty. Keep the root [`wrangler.toml`](../wrangler.toml)
active so its `CMS_API` service binding points to the deployed
`toronto-portfolio-api` Worker. Pages Functions in `functions/` forward API
and media requests to that binding.

Deploy Pages from the Cloudflare dashboard or with Wrangler:

```powershell
npx wrangler pages deploy public --project-name toronto-portfolio --config wrangler.toml
```

Open `/admin/`, sign in with the email and one-time password, and create a
published article. Preview deployments need a matching Worker service binding
if you want the preview site to use the production API.

## Local development

Use a separate terminal for the API Worker and Pages:

```powershell
Push-Location cloudflare/worker
npx wrangler d1 migrations apply toronto-portfolio --local
npx wrangler dev
```

```powershell
npx wrangler pages dev public --config wrangler.toml --service CMS_API=toronto-portfolio-api
```

After the local migration finishes, create a local administrator with
`.\cloudflare\scripts\create-admin.ps1 -Email "you@example.com" -Local`.
Local D1 and R2 state are separate from production. The configured CPU limit
is enforced on Cloudflare's network, not by local Wrangler development.

## Project files

- [`wrangler.toml`](../wrangler.toml): Pages output, 10 ms CPU limit, and API
  service binding.
- [`cloudflare/worker/wrangler.toml`](../cloudflare/worker/wrangler.toml): API
  Worker, 10 ms CPU limit, D1, and R2 bindings.
- [`cloudflare/worker/migrations/0001_initial.sql`](../cloudflare/worker/migrations/0001_initial.sql):
  D1 schema.
- [`functions/`](../functions): Pages-to-Worker service binding routes.
- [`public/`](../public): static portfolio and admin frontend.

The separate `.fly/` directory remains the deployment example for the upstream
oCMS project and is not used by this portfolio.
