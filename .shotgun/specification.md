# Specification: Reqsss (Electron REST GUI Client) — MVP

## TLDR

**Key Points:**
- Build a minimal **desktop REST client** using the existing **Electron Forge + Webpack + React + TypeScript** codebase.
- Use **main/preload/renderer separation** with **all HTTP executed in main** and invoked from the renderer via **IPC**.
- Persist saved requests in a **local JSON file store** (no embedded DB in MVP).

**Major Features:**
- 3-column UI: **Saved Requests** | **Request Config** | **Payload + Response**.
- Send HTTP requests for common verbs with headers + optional JSON body.
- Display response status and body.
- Create/update/delete saved requests; load them on app start.

**Key Concerns:**
- Persistence reliability (atomic writes, corrupt JSON handling) needs careful handling even in MVP.
- HTTP errors must be presented clearly without leaking privileged APIs into the renderer.

## 1. Goal & Scope

### 1.1 Product goal
Provide a lightweight desktop GUI to configure and execute HTTP requests against REST APIs, optimized for quick iteration and repeatable saved requests.

### 1.2 MVP scope (in)
**Core UI**
- Single-window Electron desktop application.
- Fixed **3-column layout**:
  - **Saved Requests list**
  - **Current Request configuration**
  - **Request payload + Response viewer**

**Request authoring**
- HTTP method selection supporting **GET, POST, PUT, PATCH, DELETE** (and “etc.” meaning the architecture should be method-agnostic even if the UI only lists the common verbs in MVP).
- URL input.
- Headers editor (key/value pairs).
- Optional request body intended for JSON.

**Request execution**
- All HTTP execution happens in the **main process**.
- Renderer invokes execution via **IPC** for **all verbs**.

**Response viewing**
- Display response **status** and **body**.

**Persistence**
- Save/load saved requests using a **local JSON file store**.
- Save request rules:
  - **URL + method are required**.
  - **Name is optional**.
  - Headers and body are optional.

### 1.3 Explicit non-goals (out)
- Authentication features (OAuth flows, token helpers, credential vaulting).
- Environment variables / variable substitution.
- Request history (including “recent requests”).
- Collections/folders/tags.
- Advanced response metadata views (response headers table, timing breakdowns).
- Explicit Electron security hardening flags beyond current repo baseline (deferred), while still maintaining main/preload/renderer separation.

## 2. Assumptions & Constraints

### 2.1 Technology constraints
- Must align with existing repo decisions:
  - **Electron Forge + Webpack** build.
  - **React + TypeScript** renderer.
  - Distinct **main**, **preload**, **renderer** layers.
- Continue the established IPC approach: `ipcMain.handle(...)` in main and `contextBridge` exposure in preload.
- Keep all network access in main for every HTTP verb.

### 2.2 Data constraints
- Persistence is via a **JSON file store** in a user-writable app data directory.
- Saved data volume in MVP is small (tens/hundreds of saved requests), allowing whole-file read/write.

## 3. Users & Primary Workflows

### 3.1 Personas
- Developer/QA: sends requests repeatedly while iterating on APIs.
- Operator: uses preconfigured requests to check system endpoints.

### 3.2 Core workflows
1. **Create and send an ad-hoc request**
   - Choose method, enter URL, add optional headers/body.
   - Click Send.
   - View response status and body.

2. **Save a request**
   - Configure a request.
   - Provide optional name (if blank, auto-name with fallback rules).
   - Save.
   - Request appears in Saved Requests list.

3. **Load and re-run a saved request**
   - Select a request from Saved Requests.
   - Request config populates.
   - Click Send.

4. **Edit and delete saved requests**
   - Modify config and Save (updates same request).
   - Delete removes it from disk.

## 4. Functional Requirements

### 4.1 Request builder

- Supported methods in the UI: **GET, POST, PUT, PATCH, DELETE**.
- The underlying request execution contract must be **method-agnostic** (so additional verbs can be added later without changing main/IPC shape).
- **Required fields to send**: method + URL.
- **URL validation (MVP):**
  - If URL is empty, disable Send and show an inline error.
  - If URL is syntactically invalid, allow Send but show a clear error returned from main.

**Headers editor**
- Editable list of header rows: `key`, `value`.
- User can add/remove rows.
- Header rows with an **empty key** are ignored on Send/Save.
- Duplicate header keys are allowed in the UI but, when sent, are normalized by main (implementation detail) into a representation compatible with the HTTP client.

**Body editor (JSON-oriented, optional)**
- **Enabled only for POST/PUT/PATCH.**
- For all other verbs (including **GET** and **DELETE** in MVP):
  - The body editor is **hidden/disabled**.
  - No request body is editable or sent.
- Body is treated as **raw text** with a JSON expectation.
- On Send (for POST/PUT/PATCH):
  - If body is empty/whitespace, no body is sent.
  - If body is non-empty, it is sent as-is; response viewer may attempt to pretty-print JSON.
- **No “JSON-only enforcement”** in MVP (i.e., do not block Send on invalid JSON).

### 4.2 Execute HTTP request (Main process)
- **All HTTP execution occurs in the main process** and is invoked from renderer via IPC.
- A **single IPC entry point** should handle all verbs (one channel, parameter includes method).
- Main must support:
  - method
  - url
  - headers (key/value pairs)
  - optional body text
- Main returns a response object that includes:
  - `status` (number)
  - `statusText` (string, if available)
  - `bodyText` (string)
  - `isNetworkError` (boolean) and `errorMessage` (string) for failures where no HTTP response exists

**Non-2xx behavior (MVP):**
- Non-2xx HTTP responses are treated as **successful executions** (i.e., returned and displayed like any other response), not thrown as transport errors.

### 4.3 Response viewer
- Must show:
  - Response status (e.g., `200 OK`, `404 Not Found`).
  - Response body.
- If `bodyText` parses as JSON, the UI should pretty-print it for display; otherwise show raw text.
- Errors:
  - Network/transport errors show a clear error panel/state with `errorMessage`.
  - The UI must not crash on unexpected response shapes.

### 4.4 Saved requests

**Data model (MVP)**
- Saved request has:
  - Stable `id`
  - `method` (required)
  - `url` (required)
  - `name` (optional)
  - `headers` (optional)
  - `bodyText` (optional)

**Operations (MVP)**
- List saved requests.
- Load a saved request into the editor.
- Create a new saved request.
- Update the currently selected saved request.
- Delete a saved request.
  - **Delete requires confirmation** before the record is removed from disk.
  - Confirmation UI must identify the target request using: **METHOD pill (always)** + **name (if present)** + **URL (always)**.

**Save rules**
- Persist **only what the user entered**; derived display labels (e.g., `METHOD url`) are not required to be persisted.
- If `name` is empty, list display falls back to a derived label.

**Saved requests list item rendering (MVP default)**
- List rows render: **METHOD pill (always)**, then **name (optional)**, then **URL (always)**.

## 5. UX / UI Requirements

### 5.1 Layout (3 columns)

- Left column: **Saved Requests**
  - Vertical list.
  - Ability to select one.
  - New / Delete actions.
- Middle column: **Request Config**
  - Method dropdown.
  - URL input.
  - Headers editor (table-like rows).
  - Save button.
- Right column: **Payload + Response**
  - **Request body editor defaults:**
    - Body editor is **enabled and visible only for POST/PUT/PATCH**.
    - For all other verbs (including **GET** and **DELETE** in the MVP UI), the body editor is **hidden/disabled** (no body is editable or sent).
  - Send button and loading indicator.
  - Response status + response body view.

### 5.2 Saved Requests list row presentation (MVP default)
- Each row must display, in order:
  1. **HTTP METHOD** as a compact **pill/badge** (**always visible**).
  2. **Name** (**optional**; only if provided by the user).
  3. **URL** (**always visible**).
- **Saved-request row labeling default:** the METHOD pill is **always rendered**, even when a name is present.
- If `name` is not provided, the row should visually read as **METHOD pill + URL**.

### 5.3 Body editor visibility rules (MVP default)

- **POST/PUT/PATCH:** show the body editor and allow editing `bodyText`.
- For all other verbs (including **GET** and **DELETE**): hide/disable the body editor; body is not editable and not sent.

### 5.4 Delete confirmation (MVP default)
- Deleting a saved request must require a **confirmation dialog**.
- Confirmation dialog must clearly state which request will be deleted, using the same label components as the saved-request row:
  - **METHOD pill (always)**
  - **name (if present)**
  - **URL (always)**
- The delete action must not remove the request from disk unless the user confirms.

### 5.5 Usability
- Keyboard-friendly basic interactions (tab order) where feasible.
- Clearly separate “Save” (persistence) from “Send” (execution).

## 6. Architecture Overview (MVP)

### 6.1 Process separation
- **Renderer (React UI)**: stateful UI; never performs HTTP directly.
- **Preload**: exposes a narrow `reqsssApi` surface via `contextBridge`.
- **Main**:
  - Implements IPC handlers.
  - Executes HTTP requests with `fetch`.
  - Reads/writes JSON persistence file.

### 6.2 IPC API principles
- Use request/response objects that are structured-clone friendly.
- Standardize on a single IPC entry point for HTTP (e.g., `http:request`) instead of one channel per verb.
- Standardize on a small set of persistence channels (e.g., `savedRequests:list`, `savedRequests:upsert`, `savedRequests:delete`).

### 6.3 Persistence
- JSON file store lives in app data directory.
- Reads on startup (or first access), caches in memory in main.
- Writes are atomic (write temp then rename) to reduce corruption risk.
- On JSON parse errors:
  - App should not crash; show a recoverable error and allow creating a new store file.

### 6.0 Architecture Diagram

```mermaid
flowchart LR
  U[User]
  R[Renderer UI]
  P[Preload bridge]
  M[Main process]
  H[HTTP fetch]
  S[JSON file store]

  U --> R
  R -->|IPC request| P
  P -->|ipcRenderer.invoke| M
  M --> H
  M --> S
  M -->|IPC response| P
  P --> R
```

## 7. Acceptance Criteria (MVP)

### 7.1 Must-have acceptance criteria

- User can build and send requests for GET/POST/PUT/PATCH/DELETE.
- User can set custom headers.
- User can include a request body **for POST/PUT/PATCH only**.
- For all other verbs (including **GET** and **DELETE**), the body editor is **not available** (hidden/disabled) and **no request body is sent**.
- Response status and body are displayed.
- Saved requests persist across app restarts using a JSON file.
- Selecting a saved request loads its configuration into the editor.
- Saved request list rows always display, in order: **METHOD pill (always)** → **name (optional)** → **URL (always)**.
- Deleting a saved request requires a confirmation dialog that identifies the target using **METHOD pill (always)** + **name (if present)** + **URL (always)**, and deletion only proceeds on confirm.

### 7.2 Out-of-scope validation
- No requirement to support auth flows, collections, history, or env vars.

## 8. MVP Edge Cases & Error Handling

### 8.1 Request execution edge cases
- **Invalid URL**: main returns a network/validation error message; UI displays it.
- **DNS/connection failure**: treated as network error; UI shows error message.
- **Timeouts**: not configurable in MVP; if underlying client times out, surface as network error.
- **Large responses**: MVP shows the body as text; no streaming.

### 8.2 Persistence edge cases
- **Concurrent writes**: single-window MVP assumes one writer (main). Ensure writes are serialized.
- **Corrupt JSON file**: surface a recoverable error and start with an empty list unless user chooses to manually fix the file (no in-app editor required).
- **File permission issues**: surface a recoverable error; saving disabled until resolved.

### 8.3 UX edge cases

- **Unsaved edits**: MVP does not require change tracking prompts. Users explicitly click Save to persist.
- **Delete confirmation**: required to prevent accidental loss; may be implemented as a simple confirm dialog.

## 9. Open Questions (to confirm before expansion)

MVP UX defaults are finalized:
- Body editor is shown **only** for **POST/PUT/PATCH**.
- Saved request rows always show **METHOD as a pill**, then **name (if present)**, then **URL (always)**.
- Deleting a saved request requires a **confirmation dialog**.

No open questions remain for the MVP UX defaults.
