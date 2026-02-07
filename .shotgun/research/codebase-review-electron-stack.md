# Reqsss codebase review: existing patterns + Electron stack decisions (for MVP REST GUI client)

## Scope
Inspect repo structure and tech stack (Electron main/renderer setup, UI framework, build tooling), persistence approach (embedded DB: likely SQLite), IPC patterns, HTTP request execution patterns, and any existing components that can be reused for a 3-column layout + request/response viewer.

## Repository structure (current)
Top-level highlights:
- `src/` – application source
- `tests/e2e/` – Playwright E2E tests
- `.webpack/` – build output (generated)
- `out/` – packaged outputs (generated)

`src/` files:
- `src/index.ts` – **Electron main**: window lifecycle + IPC handler(s)
- `src/preload.ts` – **preload**: `contextBridge` exposure of APIs to renderer
- `src/renderer.tsx` – **renderer entry** (React root)
- `src/App.tsx` – current UI (single-page POC)
- `src/index.html`, `src/index.css` – shell + styles

Supporting config:
- `forge.config.ts` – Electron Forge packaging and plugins
- `webpack.main.config.ts`, `webpack.renderer.config.ts` – Webpack configs for main/renderer
- `tsconfig.json`, `.eslintrc.json` – TS + linting

## Tech stack decisions already made
### Build / packaging
- **Electron Forge** with **Webpack plugin**.
  - Main entry: `./src/index.ts` → bundle output referenced as `.webpack/main` in `package.json` (`"main": ".webpack/main"`).
  - Renderer entrypoint: `./src/renderer.tsx` with `./src/index.html`.
  - Preload bundled from `./src/preload.ts`.
- Packaging: `asar: true`.
- Makers configured: Squirrel (Windows), ZIP (macOS), RPM/DEB (Linux).
- Forge **Fuses** configured to tighten security-related defaults:
  - `RunAsNode: false`
  - `EnableCookieEncryption: true`
  - Disables Node options env / CLI inspect, enables asar integrity validation, `OnlyLoadAppFromAsar: true`

**Implication for MVP:** stick with Forge + Webpack; it’s already wired and tested. If adding native modules (like SQLite drivers), keep an eye on native module packaging; Forge already includes `plugin-auto-unpack-natives`.

### UI framework
- **React 19 + ReactDOM 19** with TypeScript.
- No additional UI component library is present (no MUI/Chakra/Tailwind, etc.).
- Styling: plain CSS via `style-loader` + `css-loader`.

**Implication for MVP:** 3-column layout will likely be custom CSS + React components unless a UI library is introduced.

## Security / process model
- Preload uses `contextBridge.exposeInMainWorld`.
- Renderer calls `window.reqsssApi.get(...)`.
- Main uses `ipcMain.handle(...)` and returns strings.

**Notably absent (need to confirm/decide for MVP):**
- No explicit `contextIsolation`, `sandbox`, or `nodeIntegration` settings in `BrowserWindow.webPreferences`.
  - Electron defaults apply; for MVP it’s recommended to explicitly set these.

## IPC patterns (current)
### Existing IPC contract
- Channel: `http:get`
- Shape: `(url: string) => Promise<string>`
- Error handling:
  - Main throws on missing URL.
  - Main throws on non-2xx/ok with `Request failed with status ${status}`.
  - Renderer catches and displays `error.message`.

### Recommendations for MVP IPC evolution
For a REST client, the IPC API likely needs to expand beyond `GET` and support:
- Method: `GET | POST | PUT | PATCH | DELETE | HEAD | OPTIONS`
- URL (string)
- Headers (key/value)
- Body (string / JSON / form-data)
- Timeout, redirect policy, auth helpers
- Response metadata returned to renderer: `status`, `statusText`, `headers`, `timings` (optional), and `body`.

Recommended IPC design pattern (still consistent with current approach):
- Keep **HTTP execution in main** (Node side), expose a single method like:
  - `ipcMain.handle('http:request', (_e, req) => ...)`
  - `window.reqsssApi.request(req)`
- Use **structured cloning friendly** payloads (plain objects, arrays, strings), not class instances.
- Add **typed contracts** shared between main and renderer (e.g., `src/shared/ipcTypes.ts`).

## HTTP request execution (current)
- Uses `fetch(url)` in the **main process**.
- Returns body as plain text.
- Renderer tries `JSON.parse` and pretty prints JSON if possible.

### Recommendations for MVP HTTP execution
- Keep using main-process `fetch` for simplicity (already works in Electron main).
- Add support for:
  - request headers and non-GET methods
  - request body
  - returning response headers and status
  - binary bodies (optional; can be later)
- Consider handling:
  - `Content-Type` inference and pretty view (JSON/XML/text)
  - large responses (avoid UI freezes)
  - certificate / proxy settings (later scope)

## Persistence approach (current)
### What exists
- **No persistence layer found** in the repo at this time.
  - No obvious dependencies for SQLite (`sqlite3`, `better-sqlite3`), ORMs (Prisma/TypeORM/Knex), or key-value stores.
  - No `src/` modules for storage.

### Recommendations for MVP persistence
Given the product goal (REST client with collections, history, environments), persistence is required. Two pragmatic MVP paths:

1) **SQLite (recommended for durable MVP)**
- Pros: structured queries for history/collections; single-file DB; good for desktop.
- Cons: native module packaging considerations.

2) **JSON file store (fastest path for first usable MVP)**
- Pros: minimal dependencies; easy packaging.
- Cons: can get messy with concurrent writes; migrations harder; slower with large histories.

Decision suggestion:
- If MVP needs **history + collections + environments** fairly soon, choose **SQLite** early.
- If MVP is **single-window POC** with small data, start with JSON store and migrate later.

## Existing reusable UI/components for 3-column layout
### What exists
- `App.tsx` has:
  - URL input
  - “Send GET” button
  - `<pre>` response viewer
  - minimal loading/error handling

### Reuse opportunities
- Response viewer behavior (pretty-print JSON when possible) can be directly reused.
- E2E test pattern already covers:
  - launching Electron with custom `E2E_RENDERER_URL` and `E2E_PRELOAD_PATH`
  - driving UI by roles/labels/test IDs

### Gaps for 3-column layout
No existing layout components or state management architecture is present. The MVP will need:
- Left: collections/history tree/list
- Middle: request builder (method, URL, headers, body)
- Right: response viewer (status, headers, body)

Given no UI framework, recommend implementing with:
- CSS grid/flex
- React components per column
- Possibly a split-pane library later (not required initially)

## Testing (current)
- E2E test uses Playwright to verify:
  - window loads
  - sends GET to `jsonplaceholder.typicode.com`
  - response renders expected JSON fields

**Recommendation:** extend this test suite for the 3-column MVP:
- create a saved request in left column, select it, send, verify response displayed
- verify errors surfaced (invalid URL, non-2xx)

## Concrete MVP recommendations (aligned to current patterns)
1) **Keep Electron Forge + Webpack + React + TS** as-is.
2) **Expand IPC** from `http:get` to a generalized request API (`http:request`) returning structured response data.
3) **Define shared types** for IPC payloads and response shape.
4) **Decide persistence** now:
   - SQLite if MVP includes collections/history/environments
   - JSON store if MVP is a disposable POC
5) **Add explicit BrowserWindow security settings** (context isolation/sandbox/nodeIntegration) and keep all privileged operations in main.
6) **UI layout**: implement 3-column layout in React with CSS grid; reuse JSON pretty printing behavior.

## Evidence from code (pointers)
- Main process IPC and fetch: `src/index.ts` (`ipcMain.handle('http:get', ...)`)
- Preload bridge: `src/preload.ts` (`contextBridge.exposeInMainWorld('reqsssApi', ...)`)
- Renderer request and response rendering: `src/App.tsx`
- Build tooling: `forge.config.ts`, `webpack.*.config.ts`, `package.json`
- E2E launch harness: `tests/e2e/app.spec.ts`
