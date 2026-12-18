# Cohivra website backend

## Start locally

From the repository root, use Node.js 22.12 or newer, PHP 8.3 or newer with cURL, OpenSSL and mbstring,
Composer 2, and a stable Rust toolchain with Cargo and a working native linker.
PHP must allow Symfony Process to launch the Rust binary.
The launcher also recognizes a local Composer PHAR and Rust installation under
`.cohivra-tools/` on this workstation. These tools and compiled artifacts stay out of Git.

Run once after cloning or after backend dependencies change.

```powershell
npm install
npm run setup:backend
```

For daily use run `npm run dev` and open [Cohivra](http://localhost:3000).
Use `npm run dev -- --port 4000` for port 4000. Stop with Ctrl+C.
The launcher builds the Rust executable incrementally and starts Laravel on loopback alongside Vite.
The API uses port 8010 when available and otherwise uses a free port for that development session.
No system startup service is installed. After changing Rust code, restart the launcher.

Signed-in workspaces use the existing settings in `frontend/web/.env.local` as described in [Setup](SETUP.md).
The launcher passes the Supabase URL and publishable key to PHP and generates a temporary Laravel app key.
Personal mode keeps using local browser storage. Switching modes does not move records.

For a standalone API on port 8010 run `npm run api`. To verify the website proxy,
open [API health](http://localhost:3000/api/v1/health) on the running web server.
The flags indicate whether the Rust file and Supabase settings exist. A signed-in report also tests
authentication, database access and the Rust process.

## Data flow

- The browser signs in with Supabase Auth. The website sends database requests to `/api/v1` on its own origin.
  Vite forwards them to Laravel during development and preview. The production host must proxy that path.
  File transfers and live subscriptions continue through Supabase.
- Laravel fetches the current workspace and its records from the Supabase PostgreSQL Data API using
  the signed-in user's token and the project publishable key. The existing database policies remain in force.
  Laravel needs only the project publishable key and the signed-in user's token.
- For `GET /api/v1/workspaces/{uuid}/snapshot`, Laravel checks the account and membership, then pipes JSON
  to Rust over standard input. Rust checks the workspace on each row, formats member profiles and computes
  task, QA and meeting totals. Laravel returns the result without shared caching.
- `/api/v1/data/{table}` and `/api/v1/data/rpc/{function}` support the website's allowed operations.
  Updates and deletes require an exact record ID. Only invitation preview accepts a guest.
- The shared store and native app keep their existing interfaces.

## Website profiles

Apply `backend/supabase/migrations/20261219002000_web_profiles.sql` after the earlier migrations.
The website calls `save_web_profile` through Laravel. Members can update their own display name,
position and photo per workspace. Owners can set any member photo. Admins can set photos for members
and viewers. Either can change the workspace picture. The function leaves roles and Google accounts unchanged.

The browser crops photos to square JPEG thumbnails up to 192 pixels wide. Supabase stores only the
thumbnail on the membership or workspace row, with a 24 KiB limit on the encoded value.
The signed-in user's Google picture is a fallback in their browser. Personal mode saves changes in IndexedDB.

## Verify

```powershell
npm run test:backend
npm run test -w @cohivra/web
npm run test:db
npm run typecheck -w @cohivra/web
npm run lint
npm run build:web
```

Backend checks run Rust unit tests and Laravel requests with fake upstream responses and the compiled Rust binary.
Database policy tests run against a temporary PostgreSQL instance in PGlite. Neither suite writes to your hosted workspace.

## Deploy the API

Use a PHP host that can run the Rust executable. Build it for that host with
`cargo build --release --locked --manifest-path backend/engine/Cargo.toml` and install PHP packages with
`composer install --working-dir=backend/api --no-dev --optimize-autoloader`. Serve only `backend/api/public`,
route API requests to `index.php`, preserve the Authorization header and make Laravel's
`storage` and `bootstrap/cache` directories writable. Use a production PHP server with TLS.
Allow sufficient request size and memory for the largest supported document through every proxy.
Local PHP uses a 64 MB POST limit and 512 MB memory limit.

Use `backend/api/.env.example` as the server settings template. Set `APP_ENV=production`, `APP_DEBUG=false`,
a unique secret `APP_KEY`, `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` for the same Supabase project
as the website. If installed separately, set `COHIVRA_ENGINE` to the absolute executable path.
Keep the app key on the server. Use only a publishable Supabase key.

Configure the website host to proxy `/api/v1/*` to the same path on the trusted HTTPS API origin.
This destination receives users' bearer tokens. Apply the proxy rule before the fallback to `index.html`.
The launcher supplies `COHIVRA_API_ORIGIN` to Vite for local development and preview only.
Verify health and a signed-in report in a preview environment before releasing.
