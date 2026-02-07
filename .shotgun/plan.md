# Implementation Plan — Reqsss (Electron REST GUI Client) MVP

## Purpose
Deliver an MVP desktop REST client aligned with the existing **Electron Forge + Webpack + React + TypeScript** stack, with **HTTP executed in main via IPC**, and **saved requests persisted to a local JSON file store**.

## Scope (MVP)

- **3-column layout**: Saved Requests | Request Config | Payload + Response
- **Saved requests CRUD** persisted across restarts (JSON file)
- **Request execution**: GET, POST, PUT, PATCH, DELETE via **single IPC entry point** (method-agnostic contract)
- **Request config**: method, url, headers (key/value rows)
- **Request body editor (UX default)**: shown/enabled **only for POST/PUT/PATCH**
- **Saved Requests list label (UX default)**: each row **always shows a METHOD pill** and includes **name (or fallback) + URL**
- **Delete (UX default)**: requires confirmation
- **Response viewer**: status + body, pretty-print JSON when parseable, network error display

## Explicit Non-Goals (MVP)
- Auth helpers / OAuth flows / credential storage
- Env vars / variable substitution
- History / “recent requests”
- Collections/folders/tags
- Advanced response metadata views (headers table, timings)

## Milestones (dependency-driven)

## Stage 1: Align architecture contracts (IPC + data models)
### Purpose
Lock down stable, typed boundaries between renderer/preload/main so UI and services can evolve independently.

### Prerequisites
- Specification approved (method-agnostic IPC, JSON store, 3-column UI)

### Key Deliverables
- **Shared types** for:
  - `HttpRequest` (method, url, headers, bodyText)
  - `HttpResponse` (status, statusText, bodyText, isNetworkError, errorMessage)
  - `SavedRequest` (id, method, url, name?, headers?, bodyText?)
- **IPC surface definition** (preload `reqsssApi` shape) covering:
  - `httpRequest(request): Promise<HttpResponse>`
  - `savedRequestsList(): Promise<SavedRequest[]>`
  - `savedRequestsUpsert(savedRequest): Promise<SavedRequest>`
  - `savedRequestsDelete(id): Promise<void>`
  - Optional: `savedRequestsGet(id): Promise<SavedRequest | null>` (can be omitted if list is cached in renderer)

### Key Decisions
- **One IPC channel** for HTTP: e.g., `http:request` (replaces/expands existing `http:get` pattern).
- **Structured-clone friendly** payloads only (plain objects/arrays/strings/numbers).
- Error contract: transport failures set `isNetworkError=true` with `errorMessage`; non-2xx is not treated as transport error.

### Success Criteria
- Renderer can invoke `http:request` for all verbs with a consistent response shape.
- Persistence IPC has enough operations to support list/select/save/delete flows.

### Risks
- Type drift between layers if types aren’t centralized.
- IPC error handling: thrown errors vs returned error objects must be consistent.

## Stage 2: Main-process HTTP execution (method-agnostic)
### Purpose
Provide a robust, secure request executor in main process with clear error semantics.

### Prerequisites
- Stage 1 IPC contract agreed

### Key Deliverables
- Main handler `ipcMain.handle('http:request', ...)` that:
  - Validates required fields (method/url present)
  - Normalizes headers (ignore empty keys; handle duplicates predictably)
  - Uses `fetch` in main to execute request
  - Returns `HttpResponse` with:
    - `status`, `statusText`, `bodyText` for HTTP responses
    - `isNetworkError`, `errorMessage` for network/URL errors
- Preload bridge exposing `window.reqsssApi.httpRequest(...)`

### Success Criteria
- All required verbs work using the same IPC handler.
- Non-2xx responses still return `status/bodyText` and displayable content.
- Invalid URL / DNS / connection failures return `isNetworkError=true` and a human-readable `errorMessage`.

### Risks
- Differences in `fetch` behavior with bodies on GET/DELETE across environments.
- Large response bodies could impact UI responsiveness (MVP accepts full text read).

## Stage 3: JSON file persistence for saved requests (main + IPC)
### Purpose
Enable stable saved-request CRUD with safe writes and recoverable failure behavior.

### Prerequisites
- Stage 1 persistence IPC contract agreed

### Key Deliverables
- JSON store located in a user-writable app data directory:
  - Load on startup (or first access) into an in-memory cache
  - Whole-file read/write (MVP scale)
- **Atomic write strategy**: write temp file then rename
- **Corrupt JSON handling**:
  - If parse fails, do not crash
  - Surface error via IPC (either error return or separate error channel)
  - Allow app to proceed with empty list (recovery mode)
- CRUD handlers:
  - list
  - upsert (create/update based on `id`)
  - delete

### Key Decisions
- ID generation strategy for new requests (UUID-like string vs simple counter).
- Storage schema: `{ version, savedRequests: SavedRequest[] }` recommended to allow evolution.

### Success Criteria
- Saved requests persist across restarts.
- Create/update/delete operations are reflected immediately in list UI.
- File corruption/permission issues are recoverable without app crash.

### Risks
- File permission issues on restricted environments.
- Concurrent writes (mitigate by serializing writes in main).

## Stage 4: Renderer UI MVP (3-column workflow)

### Purpose
Deliver the end-to-end UX for authoring, saving, selecting, sending requests, and viewing responses—aligned with the **finalized MVP UX defaults**.

### Prerequisites
- Stages 2–3 IPC APIs functioning

### Key Deliverables
- **Layout**: fixed 3-column structure
  - Left: Saved Requests list + New/Delete
  - Middle: Request config (method, url, headers editor) + Save
  - Right: Payload/Response area: body editor (conditional) + Send + response viewer

- **State model** in renderer:
  - `savedRequests[]`, `selectedRequestId`, and `draftRequest` (editable working copy)
  - `lastResponse` and `requestInFlight` loading state
  - `persistenceError` and `networkError` display states

- **Saved Requests UX (final defaults)**:
  - **List row label always includes a METHOD pill**, even when a request has a custom name.
    - Display format: **`[METHOD] {nameOrFallback} — {url}`**
    - If `name` is empty, `nameOrFallback` falls back to a derived label (implementation choice), but the UI still shows **METHOD + URL**.
  - Select populates editor
  - New creates a blank draft (not persisted until Save)
  - Save upserts current draft (URL + method required)
  - **Delete requires confirmation** (simple confirm dialog is sufficient for MVP)

- **Headers editor**:
  - Add/remove rows
  - Ignore rows with empty key on save/send

- **Body editor (final defaults)**:
  - **Only shown/enabled for POST/PUT/PATCH**
  - Raw text editor (JSON-oriented)
  - Empty/whitespace => no body sent
  - For GET/DELETE: body editor is hidden/disabled; sending does not include a body

- **Response viewer**:
  - Status line: `status` + `statusText` when available
  - Body panel with JSON pretty-print when parseable, else raw
  - Error panel when `isNetworkError=true`

### Success Criteria
- User can create an ad-hoc request and Send successfully.
- User can Save a request, restart the app, and see it in the list.
- Selecting a saved request loads it; Send executes it and renders response.
- Saved Requests list rows **always** render the METHOD pill and show **name (or fallback) + URL**.
- Delete action prompts for confirmation before removal.
- Body editor is visible only for **POST/PUT/PATCH** and is not available for **GET/DELETE**.

### Risks
- UI state complexity (selected vs draft vs persisted) causing accidental overwrites.
- Inconsistent behavior when switching selections with unsaved edits (MVP allows silent discard).
- Method-specific UI (body editor visibility) may cause confusion if users expect bodies on GET/DELETE; mitigate with subtle helper text/tooltips if needed.

## Stage 5: MVP hardening & acceptance verification
### Purpose
Ensure the MVP meets acceptance criteria and behaves predictably on errors.

### Prerequisites
- End-to-end workflow implemented (Stages 2–4)

### Key Deliverables
- Acceptance checks aligned to specification:
  - All verbs in UI work
  - Required fields enforced (disable Send/Save when missing method/url)
  - Non-2xx displayed as normal response
  - Network errors displayed without crashing
  - Persistence survives restart
- Basic UX polish:
  - Loading indicator during Send
  - Clear distinction between Save and Send
  - Minimal empty states (no saved requests; no response yet)

### Success Criteria
- Passes MVP acceptance criteria in `specification.md`.
- No crash on invalid URL, corrupt JSON, or permission-denied save.

### Risks
- Error propagation across IPC may be inconsistent between dev/prod builds.

## Cross-cutting decisions & risks (track explicitly)
### Decisions to confirm (from specification open questions)

- **Body editor visibility (final MVP default):** show/enable body editor **only for POST/PUT/PATCH**; hide/disable for GET/DELETE.
- **Saved Requests list label (final MVP default):** each row **always shows a METHOD pill**, and the text includes **name (or fallback) + URL**.
- **Response pretty-print:** automatically pretty-print JSON when parseable (recommended: yes).
- **Delete confirmation (final MVP default):** require a simple confirm dialog to prevent accidental loss.

### Security boundaries (MVP baseline)
- Keep **HTTP in main** only; renderer must not access Node APIs.
- Preload exposes only `reqsssApi` minimal surface.

### Known risks
- JSON file corruption or partial writes (mitigated by atomic rename).
- Large bodies/responses causing slow render (accepted in MVP).
- Header normalization (duplicates / casing) may differ from user expectations.

## Notes for task breakdown (for downstream task agent)
- Prefer building **IPC + main services first**, then UI, to avoid blocked UI work.
- Keep persistence logic isolated so SQLite can replace JSON store later with minimal UI changes.
