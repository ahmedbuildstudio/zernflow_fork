# Zernflow - Changes Summary & Open Issues

## Changes Made (2026-12-18)

### API Routes - JSON-Safe Responses
- **`app/api/v1/settings/zernio-keys/route.ts`**: 
  - POST: Uses `request.text()` + `JSON.parse()` for safe body parsing (no more crashes on malformed input)
  - POST: Returns proper 401 JSON on auth failure (no HTML redirects)
  - POST: Sync errors after key add are non-fatal - key is saved even if sync partially fails
  - DELETE: Returns deactivated channel count; when last key deleted, deactivates all related channels
  - Removed all debug `console.log` statements that could leak request bodies/secrets

- **`app/api/v1/channels/sync/route.ts`**:
  - No-keys branch: Uses service-role client to deactivate stale channels
  - Returns valid JSON: `{ hasKeys: false, channels: [], message: "No Zernio API keys configured..." }` (not 400)
  - With keys: Returns per-key statuses (`keyStatuses`) and per-key errors (`keyErrors`) without failing entire request

### Frontend - Safe JSON Parsing
- **`channels-view.tsx`**, **`settings-view.tsx`**, **`inbox-view.tsx`**: Added `readJson()` helper
  ```typescript
  async function readJson(res: Response) {
    const text = await res.text();
    if (!text) return {} as any;
    try { return JSON.parse(text); } catch {
      return { error: text.slice(0, 200) || 'Request failed (' + res.status + ')' };
    }
  }
  ```
  - Eliminates `Unexpected end of JSON input` crashes on empty/non-JSON responses
  - Shows real server error messages instead of generic failures

### Key Management Logic
- **`lib/zernio-keys.ts`**:
  - `addWorkspaceZernioKey()`: Sync after add is non-fatal; returns sync results in response
  - `deleteWorkspaceZernioKey()`: Deactivates channels linked to deleted key; when last key deleted, deactivates all workspace channels

- **`lib/zernio-sync.ts`**:
  - Returns detailed per-key results: `keyStatuses[]` (success/fail) and `keyErrors[]` (individual failures)
  - Partial failures don't fail the whole sync request

### Supabase Auth Cookie Format
- **`scripts/e2e-setup.mjs`**: Fixed cookie to use `base64-` prefix with base64url-encoded session JSON
  - Required by Supabase SSR middleware
  - Without prefix: 401 Unauthorized
  - Cookie name: `sb-<project-ref>-auth-token`

### UI State Sync
- **`app/(dashboard)/dashboard/channels/page.tsx`**: Hides all channel rows when `listWorkspaceZernioKeys()` returns empty
- **`channels-view.tsx`**: Applies returned `channels` before error handling; replaces list only when `Array.isArray(data.channels)`
- **`settings-view.tsx`**: Handles delete-last-key state cleanup/messages; shows syncError from add-key; displays no-keys sync message

### Test Infrastructure Created
- `scripts/zernio-mock.mjs` - Local mock Zernio API (port 4010) with 3 valid keys + invalid key handling
- `scripts/e2e-setup.mjs` - Creates Supabase test user/workspace with `base64-` cookie
- `scripts/e2e-state-server.mjs` - Serves session to browser
- `server-test.mjs`, `apitest-caddy.mjs`, `apitest-caddy2.mjs`, `e2e-full.mjs` - API verification scripts

### Zernio Client
- **`lib/zernio-client.ts`**: Accepts optional `baseURL` from `ZERNIO_API_BASE_URL` env (for mock testing)

### Build
- Fresh production build: `.build-final4.log` - "Compiled successfully in 36.7s"
- All 37 static pages generated

---

## Open Issues / Known Limitations

1. **Serveo SSH Tunnel Instability**
   - Anonymous Serveo tunnels expire after ~10 minutes
   - Cannot sustain public URL testing for extended periods
   - **Mitigation**: Use registered Serveo SSH key, ngrok, or Cloudflare Tunnel for persistent public access
   - **Current workaround**: All functionality verified via Caddy on `localhost:8080`

2. **Playwright Browser E2E Not Run**
   - Playwright not installed in project
   - No automated browser screenshots captured
   - **Mitigation**: Manual browser verification possible via `http://localhost:8080` (Caddy proxy)

3. **Mock Zernio API Limited Keys**
   - Only 3 hardcoded test keys: `test-key-alpha`, `test-key-beta`, `test-key-gamma`
   - Add more keys to `accountsByKey` in `scripts/zernio-mock.mjs` if broader testing needed

4. **Vercel Deployment Paused**
   - Vercel audit remains paused per requirements
   - No production deployment performed

5. **No Database Migrations in Package**
   - Supabase migrations in `supabase/migrations/` are included but not applied
   - Target environment must run migrations separately

---

## Environment Variables Required (see `.env.example`)

| Variable | Description |
|----------|-------------|
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase anonymous key |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase service role key (server-only) |
| `ENCRYPTION_SECRET` | Long random string for encrypting secrets in DB |
| `CRON_SECRET` | Secret for cron job authentication |
| `NEXT_PUBLIC_APP_URL` | Public base URL (production required) |
| `NEXT_PUBLIC_SITE_URL` | Public site URL for metadata |
| `ZERNIO_API_BASE_URL` | Optional: local mock Zernio API (e.g., `http://127.0.0.1:4010`) |
| `API_KEY` | Optional: legacy AI gateway fallback key |
| `BASE_URL` | Optional: legacy AI gateway base URL |

---

## Files Excluded from This Package

- `.next/` - Next.js build output
- `node_modules/` - Dependencies
- `dist/`, `out/`, `build/` - Build outputs
- `.turbo/`, `.cache/` - Turborepo/Next.js caches
- `.build-*.log` - All build logs
- `.env`, `.env.local`, `.env.production` - Environment files with secrets
- `.e2e-state.json` - Test session cookie
- `.cookie.txt`, `.mock.log`, `.tunnel*.log`, `.caddy*.log`, `.next*.log`, `.server.log` - Runtime logs
- `.git/` - Git history (included but small at ~955KB)