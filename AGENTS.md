# MenuLoop — Agent rules

This file is the source of truth for how to change this app. Prefer these rules over habits from other projects.

MenuLoop is a digital menu and signage product: restaurant staff manage screens, menus, media, playlists, and schedules in a dashboard; TVs run a paired player.

## Communication
- Reply in Hinglish, short and point-to-point.
- Simple words, no extra jargon.
- Jab koi tool/pattern suggest karo, ek line mein "kyun" aur trade-off batao.

## Safety (Hard Rules)
- Bina permission ke file delete mat karo.
- Production DB ko direct read/write mat karo.
- Git: commit, push, reset, force, rebase sirf tab jab main bolun.
- Project folder ke bahar kuch mat badlo.
- Risky script ya network call se pehle poocho.
- .env aur secrets kabhi print, commit ya log mat karo.

## Working Style
- Minimal change. Sirf wahi badlo jo manga gaya hai.
- Naya code likhne se pehle existing code/pattern dekho aur follow karo.
- Koi unrelated refactor mat karo. Zaroori laga to suggest karo, karo mat.
- Pehle plan (2-3 lines), phir code.
- Har change ke baad verify karo: build/lint/test chalao ya check karne ke steps batao.
- Guess mat karo. Bug ho to pehle reproduce karo, phir fix.

## Quality
- Happy path ke saath error, empty aur loading states bhi handle karo.
- Input validate karo. Security default ho (auth, sanitization).
- Env-specific values config mein rakho, hardcode mat karo.

## Stack (keep it as-is)

- Next.js App Router (this repo’s Next version may differ from older tutorials — check `node_modules/next/dist/docs/` before inventing APIs).
- React + TypeScript.
- Supabase for auth, database, row-level security, and image storage.
- Sharp for image resizing before upload.
- Vitest for unit tests; Playwright for end-to-end tests.

Do not add a second backend, a second auth system, or a second image host unless the product clearly needs it.

### Background work

- Interactive dashboard actions (rename, place, toggle, small saves) stay in the request the UI already made: optimistic local update, then persist, with latest-wins / request-id guards (`lib/async/concurrency.ts`).
- Only add a durable job queue (e.g. BullMQ + Redis, or a platform queue) when work is long-running, must retry after crashes, or would block the HTTP response for too long (bulk imports, video processing, scheduled fan-out). Do not add BullMQ for ordinary CRUD or to paper over slow UI.

---

## Layout of the code

| Area | Where |
|------|--------|
| Dashboard UI | `components/` (shell, items, screens, media, playlists, schedule, team, design) |
| TV player UI | `components/player/`, `app/player/` |
| HTTP APIs | `app/api/**` |
| Business logic | `lib/data/*.server.ts` |
| Auth / roles | `lib/auth/`, `lib/data/members.ts` |
| Image optimize + Storage | `lib/images/`, `lib/storage/` |
| Shared menu/player types | `lib/menu/` |
| Supabase clients | `lib/supabase/` |
| Schema changes | `supabase/migrations/` |
| Tests | `tests/unit/`, `tests/e2e/` |

Use the `@/` import alias. Keep server-only modules marked with `import "server-only"`.

---

## Product model (do not break this)

- **Organization** = one business. Almost everything is scoped to an org.
- **Membership** = a user inside an org, with a role: `owner`, `admin`, `editor`, or `viewer`.
- **Editors** (owner/admin/editor) can change menus, screens, media. **Viewers** can look. **Owners** manage the team.
- **Location scope** can limit which screens a member may touch.
- **Dashboard** (`/`) needs a signed-in member (and usually an org).
- **Player** (`/player`) is anonymous: pair with a code, then use a device token. Do not force a user login on the TV.

Never trust an org id or screen id from the client when the server already knows the membership. Always check ownership / membership on the server.

---

## API conventions

- Wrap route handlers with `withRoute`.
- Return success as `{ data: ... }` via `apiOk`.
- Fail with `DataError(status, userFacingMessage)` so the client gets a clear message.
- Validate input on the server (`lib/api/validation.ts`, allowed JSON keys, size limits).
- Rate-limit sensitive uploads and auth routes.
- Block cross-origin writes (same-origin check in `withRoute`).
- Public API is versioned: clients call `/api/v1/...`. Handlers stay in `app/api/**`; `next.config.ts` rewrites `/api/v1/*` to them, so legacy `/api/*` URLs (TV players in the field) keep working. Add a new version only with a breaking change.
- Every new or changed route must be documented in `lib/api/openapi.ts` (Swagger at `/api-docs`, spec at `/api/v1/openapi.json`). `tests/unit/openapi.test.ts` fails when routes and the spec differ.
- Prefer existing route shapes. Do not invent a parallel API style.

### Errors shown to users

- Messages must be short, plain, and safe for staff to read.
- **Never** send raw database text, Storage errors, stack traces, policy names, or “row-level security” wording to the browser.
- Log the real error on the server (`console.error` or equivalent).
- Map known failures to friendly copy, e.g. “Could not save the image.” / “You do not have permission.” / “Storage limit reached…”.
- Helpers like `throwDatabaseError` / Storage uploads must use a **fallback** message for the client, not `error.message` from Supabase when it looks internal.

---

## Database and security

- Put schema changes in `supabase/migrations/` with clear names. Prefer additive, reversible changes when possible.
- Enable row-level security on every exposed table. Policies must check org membership (`is_org_member` or equivalent), not “any signed-in user”.
- Do not put the Supabase **service role / secret** key in this app or in `.env` files the browser can see. Use `SUPABASE_URL` + `SUPABASE_PUBLISHABLE_KEY` only (see `.env.example`).
- Do not weaken RLS “just to make upload work”. Fix the policy or the code path that should be allowed.
- Server routes act as the signed-in user (cookie client). Player routes that need data must use safe public reads or dedicated RPCs — not a secret key.

### Images (Supabase Storage)

- Bucket name: `menuloop` (public read for TV display).
- Object keys are org-prefixed: `{orgId}/media/...`, `{orgId}/items/...`, `{orgId}/signage/...`.
- Optimize with Sharp first, then upload. Enforce the **8 MB per file** and **100 MB per org** limits in app code (`lib/storage/quota.server.ts` + `org_storage_objects`).
- Track every upload in `org_storage_objects`; remove tracking on delete.
- Quota covers media library, item photos, and slides together.
- A **public bucket** already serves files by URL. Do not add broad “select everything” Storage policies that are not needed. Members need clear insert/update/delete policies on their org folder only.
- Keep CSP `img-src` / `connect-src` able to load the Supabase project host (`next.config.ts`).

---

## Coding conventions

- Match the style of the file you edit. Small, focused diffs. No drive-by refactors.
- Names: functions are verbs (`uploadMedia`), components are nouns (`MediaView`). Booleans read as questions (`canEdit`, `isBusy`).
- No silent empty `catch`. No leftover `TODO` / commented-out code in finished work.
- No placeholder logic. Handle missing data, permission failures, and quota failures explicitly.
- Prefer early returns over deep nesting.
- Comment **why**, not what. Delete dead code; git keeps history.
- After structural TypeScript changes, run `npm run typecheck`. After logic changes that have tests, run `npm test`.

---

## Optimistic UI and complex UI state (HARD RULES)

Goal: after any click, change, or reorder, the screen reflects it in the same frame. A control is never blocked waiting for the network.

### 1. Three kinds of state. Never mix them.

| Kind | Example | Where it lives |
|------|---------|----------------|
| Server data (cache) | saved playlist, screens list | `resource-gate` + React state |
| Draft / UI state | what the user just picked, row being edited | local state or reducer in the editor |
| Derived state | total duration, preview slide, "can move up" | computed during render (`useMemo`), never stored, never fetched |

- Controls read from **draft state only**. Never from an in-flight request or a "loading" flag.
- Do not store anything that can be computed from other state. No `useEffect` that copies state A into state B.

### 2. The change handler pattern (required)

1. Update draft state **synchronously** (first line of the handler, before any `await`).
2. Save snapshot of the previous value for that field.
3. Persist in the background with a request id (`lib/async/concurrency.ts`).
4. On success: keep the draft. Only merge server fields the user did not touch (`id`, `updatedAt`, `version`).
5. On failure: roll back **only that field**, and **only if** no newer edit exists for it. Show a short inline message on that row.

Banned inside a change handler: `await` before `setState`, `setLoading(true)` that disables the control, refetching the whole resource and replacing state, `router.refresh()` for a small edit.

### 3. Latest-wins, per field

- Track pending edits per key (`slideId:field`), not one global "saving" flag.
- Selects / toggles / reorder: save immediately.
- Text / number inputs: update draft on every keystroke, save debounced (~400 ms) and on blur.
- A late response for an older edit must be ignored (request-id guard). Never overwrite what the user chose after it.
- Rapid clicks: coalesce into the newest value. Do not queue 5 requests or lock the control.

### 4. Row and list rules (playlists, schedules, menu items)

- Every row has a **stable client id** (uuid). Never use array index as `key`. Reordering must not remount rows or reset focus.
- Reorder (up / down / drag) moves the row instantly, then saves the new order once (debounced), not once per click.
- Add / remove row appears instantly with a temp id; replace temp id with the server id when it returns, without remounting.
- Heavy children (TV preview, image grid) must not block input. Memoize rows (`React.memo`), update the preview with `useDeferredValue` or `startTransition`, and never put the whole editor state in one context that re-renders everything.

### 5. Status model (no boolean soup)

Each saveable thing has one status: `idle | dirty | saving | error`.

- Keep it in a reducer or a `Map<key, status>`, not in 4 separate booleans.
- `saving` shows a small in-place hint (tiny spinner or "Saving…" next to the field). The control stays enabled and keeps the user's value.
- `error` shows plain text with **Retry** on that row. The user's value stays visible until they retry or undo.
- Success: a quiet "Saved" tick that fades. No toast for ordinary edits.
- Use `aria-busy`, not `disabled`, to signal saving.

### 6. When NOT to be optimistic (show honest in-place progress instead)

- Uploads, anything touching quota or storage limits.
- Delete with no undo (use an undo toast or confirm, then remove).
- Pairing, sign-in, team / role changes.
- Anything where the server decides the result (name uniqueness, permissions).

### 7. Server contract that keeps optimistic UI safe

- Return the saved entity (`{ data: entity }`) so the client can reconcile.
- Writes must be idempotent. Same request twice = same result.
- Entities carry `updatedAt` or `version`. Reject stale writes with a plain `DataError(409, ...)` and let the client resolve by keeping the user's newest draft.

### 8. Definition of done for any UI that saves

Do not say "done" until all of these were checked:

1. Chrome DevTools → Network → **Slow 3G** (or Playwright route with 3 s delay): every control still reacts instantly.
2. Change the same select 5 times fast: final value is the last one, no flicker back.
3. Force a server error: only that row rolls back, rest of the screen untouched.
4. Reorder 3 rows quickly: no blank screen, no focus loss, one save.
5. Add an e2e test with a delayed route for the main flow (`tests/e2e`).
6. React DevTools Profiler: one change must not re-render unrelated rows.

### 9. If the UI "feels blocked", debug in this order

1. Is a control `disabled` or `value`-bound to request state?
2. Is there an `await` before the local update?
3. Does the success path refetch and replace the list (blank or skeleton flash)?
4. Are rows keyed by index, or remounted on every change?
5. Is a heavy child (preview, images) re-rendering on every change?
6. Is the whole editor in one context or one giant state object?

Fix the first one that is true. Do not add a queue, a new library, or a global store to fix this.

### 10. Library decision (keep minimal)

- Default: existing `resource-gate` + `concurrency.ts` + a small `useReducer` per editor.
- `useOptimistic` is allowed only inside `startTransition` and only for simple add / toggle cases. It auto-reverts on failure, so it cannot do per-field rollback or latest-wins by itself.
- Editor saves use `hooks/use-autosave.ts` (reducer, per-field status, `concurrency.ts` guard, per-field rollback). Use it for new editors instead of copying save logic.
- Agar 3rd editor mein wahi rollback/retry code copy karna pade, to TanStack Query propose karo.
- Do not add TanStack Query / Redux / Zustand for one screen. Propose it first if many screens need shared cache.

---

## Performance

- Resize/compress images before Storage upload (Sharp). Do not store huge originals.
- Batch reads where possible (e.g. load item images for a page in one query).
- Use rate limits on upload and auth endpoints.
- Avoid N+1 Storage or database calls in list endpoints.
- Do not add heavy client libraries for one-off features.
- Cache public Storage files with long cache headers when uploading (`cacheControl` on upload).

### Dashboard session cache

Keep database / API trips low. The dashboard already holds list state in React; do not refetch the same stable resource on every tab visit.

- Use `lib/async/resource-gate.ts`: load-once gates for locations, playlists, media, team; keyed gate for per-screen schedules; TTL gate for activity (online status drifts).
- **Skip the network** when the gate says the resource is fresh. Show cached UI immediately.
- **Invalidate** when a mutation makes the cache wrong and the mutation response did not already replace that state (e.g. screen create/delete/pair → invalidate activity; delete screen → drop that screen’s schedule cache).
- When the mutation response returns the new list (create location, upload media, save playlist), update local state and `markLoaded` — do not refetch.
- Manual Refresh (activity) and sign-out force/clear caches.
- Do not refetch all screen schedules because one screen’s `place` or name changed; only fetch missing screen ids.

---

## Docs and migrations

- New env keys: add a blank entry to `.env.example` and a one-line comment.
- New tables/policies/buckets: add a migration under `supabase/migrations/` and assume humans run it in the MenuLoop SQL editor until CLI deploy is standard.
- Update this `AGENTS.md` when you change a standing rule (auth model, storage layout, quota, error policy).
- Do not invent undocumented RPCs or tables — search migrations and `lib/` first.

---

## Testing

- Unit tests: pure helpers, validation, quota math, parsers (`tests/unit`).
- E2E: critical flows and anonymous API rejection (`tests/e2e`).
- When changing Storage, quota, or auth, add or update tests for failure cases (too large, over quota, empty delete, bad ids).
- Do not rely on production data for tests.

---

## Do

- Scope every write to the current org and role.
- Optimize images, then upload to Storage, then write metadata + quota rows (and roll back Storage if the DB write fails).
- Prefer optimistic updates for interactive edits; show honest loading on buttons / uploads that genuinely need to wait.
- Keep player pairing and dashboard auth separate.
- Reuse `withRoute`, `DataError`, `requireEditor` / `requireMember`, and existing Storage helpers.

## Do not

- Expose internal Supabase / Postgres / Storage error strings to the client.
- Store images only on the local disk under `public/` for new work (legacy local paths may still exist for old data).
- Commit `.env`, secrets, or real customer uploads.
- Bypass RLS with a service role in this app.
- Drop security checks to “unblock” an upload.
- Build a second media system beside `menuloop` + `org_storage_objects`.
- Change player token auth to require a staff login.
- Ship UI with no loading feedback for upload/delete.
- Make staff wait on a disabled / “Loading…” control after they already have data, or blank the view after a button click.
- Add BullMQ (or another queue) for simple saves that optimistic UI + request-id guards can handle.

---

## Quick checklist before finishing a change

1. Does it respect org + role?
2. Are user-facing errors safe and plain?
3. Are images going through Storage + quota?
4. Is interactive UI optimistic (instant value, no needless disable/blank)? Do buttons show in-place progress?
5. Are races handled (latest-wins / ignore stale)?
6. Does list loading use session cache / invalidate correctly (no extra trips)?
7. Did tests / typecheck still pass for what you touched?
8. If schema changed, is there a migration file and clear run notes?

---

## Note on Next.js agent stubs

`next dev` may try to inject a short Next.js agent stub into this file. Keep **this** document as the project’s real rules. If a stub is re-added, merge by restoring these sections — do not replace them with a one-line Next tip only.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
