# Task Management

## Instructions for AI Coding Agents

When working on these tasks:
1. Focus on **ONE stage at a time**, completing all tasks in that stage before moving to the next.
2. Mark each task complete by replacing `[ ]` with `[X]` as you finish it.
3. Do **NOT** modify any other content in this file unless explicitly instructed by the user.
4. Tasks without an `[X]` are not finished yet.

## Stage 1: Shared contracts + IPC surface (typed)

- [ ] In `src/shared/contracts.ts` (new), add shared TypeScript types/interfaces for: `HttpMethod`, `HeaderKV`, `HttpRequest`, `HttpResponse`, `SavedRequest`, `SavedRequestsStoreFile` (include `version` and `savedRequests[]`).
- [ ] In `src/preload.ts` (existing preload entry), expose a typed `window.reqsssApi` via `contextBridge` implementing:
  - `httpRequest(req: HttpRequest): Promise<HttpResponse>`
  - `savedRequestsList(): Promise<SavedRequest[]>`
  - `savedRequestsUpsert(req: SavedRequest): Promise<SavedRequest>`
  - `savedRequestsDelete(id: string): Promise<void>`
  Ensure the exposed surface is **minimal**, **structured-clone friendly**, and does **not** leak Node APIs.
- [ ] In `src/renderer.d.ts` (new) or the existing renderer global typings location, add ambient typings for `window.reqsssApi` referencing the shared contracts to prevent type drift.

**Acceptance (Stage 1)**
- `npm run lint` passes (or `npm run typecheck` if present).
- Renderer compiles with no `any`-typed access to `window.reqsssApi`.

## Stage 2: Main process HTTP executor (single IPC endpoint)
- [ ] In `src/main/ipc/http.ts` (new) or existing main IPC module, implement `ipcMain.handle('http:request', ...)` that:
  - Validates `method` and `url` are present (return `HttpResponse` with `isNetworkError=true` + message for missing fields).
  - Normalizes headers by filtering out empty keys; represent headers in a `Record<string,string>` (or `HeadersInit`) deterministically.
  - Uses `fetch` in main to execute the request.
  - Sends body only when `bodyText` is non-empty/whitespace.
  - Returns `HttpResponse` with `status/statusText/bodyText` for HTTP responses.
  - Returns `HttpResponse` with `isNetworkError=true` and `errorMessage` for network/URL errors (no crash, no thrown error across IPC).
- [ ] In `src/main/index.ts` (or main entry), register the new handler and remove/leave deprecated `http:get` handler (ensure renderer uses only the new API).

**Acceptance (Stage 2)**
- Manual smoke: run app, use DevTools console in renderer to call `window.reqsssApi.httpRequest({method:'GET', url:'https://example.com', headers:[], bodyText:''})` and verify it resolves to `HttpResponse`.

## Stage 3: JSON persistence (atomic writes + CRUD via IPC)
- [ ] In `src/main/services/savedRequestsStore.ts` (new), implement JSON-file persistence in the app data directory (e.g., `app.getPath('userData')/savedRequests.json`) with:
  - `load(): Promise<SavedRequestsStoreFile>` (cache in memory)
  - `list(): Promise<SavedRequest[]>`
  - `upsert(req: SavedRequest): Promise<SavedRequest>` (generate `id` if missing)
  - `delete(id: string): Promise<void>`
  - **Atomic write**: write to temp file then rename (same directory) and serialize writes (simple in-module queue/lock).
  - **Corrupt JSON handling**: if parse fails, return empty store and surface a recoverable error message to renderer (see Stage 4 UI).
- [ ] In `src/main/ipc/savedRequests.ts` (new), add IPC handlers:
  - `savedRequests:list`
  - `savedRequests:upsert`
  - `savedRequests:delete`
  returning structured-clone friendly payloads (no Error objects).
- [ ] In `src/preload/index.ts`, wire the persistence IPC calls to `window.reqsssApi.*` methods declared in Stage 1.

**Acceptance (Stage 3)**
- Manual smoke: create a saved request via `window.reqsssApi.savedRequestsUpsert(...)`, restart app, call `savedRequestsList()` and verify persistence.
- Corruption smoke: edit the JSON file to invalid JSON; app must still start and `savedRequestsList()` must return `[]` plus a surfaced persistence error state (see Stage 4 UI).

## Stage 4: Renderer UI MVP (3-column layout)
- [ ] In `src/renderer/App.tsx` (or existing root), implement fixed **3-column layout** with components (new files allowed):
  - Left: `SavedRequestsList` (select, New, Delete)
  - Middle: `RequestConfigEditor` (method dropdown, URL, headers editor, Save)
  - Right: `BodyAndResponsePanel` (body textarea, Send, response status+body)
- [ ] In `src/renderer/state/useReqsssStore.ts` (new) or equivalent state module, implement renderer state model:
  - `savedRequests[]`, `selectedRequestId`, `draftRequest` (working copy)
  - `lastResponse`, `requestInFlight`
  - `persistenceError` (string | null) and `networkError` display derived from `HttpResponse`
  - Policy: switching selection overwrites `draftRequest` without unsaved-changes prompts (MVP).
- [ ] In `src/renderer/components/HeadersEditor.tsx` (new), implement header row add/remove UI; ignore empty-key rows on Save/Send.
- [ ] In `src/renderer/components/ResponseViewer.tsx` (new), render:
  - status line (`status` + `statusText`)
  - body: pretty-print JSON when parseable, else raw
  - network error panel when `isNetworkError===true`
- [ ] In `src/renderer/components/SavedRequestsList.tsx` (new), implement **row rendering** per finalized MVP UX defaults:
  - Always render a **METHOD pill/badge** first.
  - Then render `name` **if present**.
  - Then render the `url`.
  - If `name` is blank/missing, do **not** duplicate a derived label; show just METHOD + url.
- [ ] In `src/renderer/components/RequestConfigEditor.tsx`, enforce basic validation:
  - Disable **Send** and **Save** when method or URL is empty.
  - Inline error for empty URL (per spec).
- [ ] In `src/renderer/components/BodyAndResponsePanel.tsx` (new or existing), enforce **body editor UX defaults**:
  - Body editor is **enabled/visible only** for `POST | PUT | PATCH`.
  - For `GET | DELETE` (and any other verbs), body editor is hidden or disabled and must not accept input.
  - Ensure Send path passes `bodyText:''` (or `undefined`) when body editor is disabled.
- [ ] In `src/renderer/components/SavedRequestsList.tsx` and store actions, add **Delete confirmation** before calling `savedRequestsDelete(id)` (simple confirm dialog is fine).

**Acceptance (Stage 4)**
- Manual UX: user can create ad-hoc request, Send, see response.
- Manual UX: Save a request; it appears in list; select it loads editor; delete removes it (after confirmation).
- Manual UX: body editor appears only for POST/PUT/PATCH; GET/DELETE have body editor hidden/disabled.
- Manual UX: saved request row shows METHOD pill, then optional name, then URL.

## Stage 5: MVP hardening + smoke test checklist
- [ ] In `README.md`, add/update **MVP Smoke Test** section with step-by-step verification aligned to finalized MVP UX defaults:
  1) create request, 2) send, 3) save, 4) restart, 5) re-run, 6) delete (must confirm), 7) verify body editor only for POST/PUT/PATCH, 8) corrupt JSON recovery behavior.
- [ ] In `src/main/ipc/http.ts` and `src/main/services/savedRequestsStore.ts`, add minimal logging guards (no noisy logs) and ensure all IPC handlers return consistent shapes (never throw across IPC).
- [ ] In `src/renderer`, add a simple “empty state” UI for: no saved requests; no response yet.

**Acceptance (Stage 5)**
- `npm start` (or `npm run start`) works.
- Smoke test steps in `README.md` can be followed to validate MVP requirements end-to-end.
