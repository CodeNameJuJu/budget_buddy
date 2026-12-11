# AGENTS.md

Bêre Bietjie: Go backend (chi + bun) at the repository root, React + Vite + Tailwind frontend in `frontend/`.
Most users are on phones, so check changes at phone width (390px) as well as desktop.

## Verify

```bash
cd frontend && npx tsc --noEmit -p . && npm test && npm run build
go build ./... && go vet ./...
```

`npm test` runs the Vitest unit tests (`frontend/src/lib/*.test.ts`), which cover the pure logic: statement
parsing, import matching, pay cycles, category rules and grouping. `go test` is only safe for packages whose tests
don't need the database, such as `./core/functions/transactions/`.

Each release bumps `frontend/package.json` (`npm version x.y.z --no-git-tag-version`) and adds an entry at the
top of `frontend/src/lib/releaseNotes.ts`.

## Running locally against a local database

`npm run dev` talks to the production API unless `VITE_API_BASE` is set, so never use it without that for testing.

1. `pg_ctl -D /opt/homebrew/var/postgresql@14 start` and `createdb budget_buddy`.
2. Apply `backend/migrations/0*.sql` in order with `psql -d budget_buddy -f`. `MIGRATE_ON_STARTUP=true` fails on
   a new database (the runner's `schema_migrations` table clashes with the one in `001_complete_schema.sql`), and
   no migration adds `users.is_admin`, so add it by hand:
   `alter table users add column if not exists is_admin boolean default false`.
3. Backend: `go run main.go` with `DB_HOST=localhost DB_PORT=5432 DB_NAME=budget_buddy DB_USERNAME=$USER
   DB_PASSWORD= DB_SSLMODE=disable PORT=8080 JWT_SECRET=<any long string> ALLOWED_ORIGINS=http://localhost:5173`.
4. Frontend: `VITE_API_BASE=http://localhost:8080/api npx vite --port 5173`.
5. Register a user with `POST /api/auth/register`, then `POST /api/onboarding` to skip the setup wizard.
   Transaction `tags` are a JSON array string, e.g. `'["weekend"]'`.

## Testing a production build locally

`frontend/src/lib/api.ts` always calls the production API in a built bundle (`import.meta.env.PROD` is true for
every `vite build`, whatever the mode), so `vite preview` talks to production. To test a build, intercept requests
to `budgetbuddy-production-b70f.up.railway.app` in the test browser and answer them from the local backend.

## Checking the UI headlessly

There is no Playwright here. Install `puppeteer-core` in a temp directory with `npm i --cache /tmp/npmcache
puppeteer-core` (the default npm cache has a permissions problem) and launch the system Chrome at
`/Applications/Google Chrome.app/Contents/MacOS/Google Chrome`. To sign in, get tokens from `POST /api/auth/login`
and put `access_token`, `refresh_token` and `token_expires_at` in localStorage before opening a page. For phone
checks use a 390×844 viewport with `isMobile` and `hasTouch`, so swipes and pull to refresh can be driven with
`page.touchscreen`.
