# Research Index

## Reqsss codebase review: Electron stack & MVP recommendations
**Question:** What existing repo patterns and Electron stack decisions should we follow for the reqsss MVP REST GUI client (3-column layout + request/response viewer), including persistence, IPC, and HTTP execution?

**Finding (TLDR):** The repo is already an **Electron Forge + Webpack + React (TSX)** scaffold with a minimal but correct **main/preload/renderer** separation. Network calls are currently executed in the **main process** via an `ipcMain.handle('http:get', ...)` handler and a `contextBridge` API (`window.reqsssApi.get`). There is **no persistence layer yet** (no SQLite/ORM deps; no storage modules). For the MVP, keep the Forge/Webpack/React stack, evolve IPC into a typed request-execution API (method, headers, body) and add a lightweight persistence choice (SQLite via a Node-native driver, or JSON-based store as a short-term option).

**Details:** See `.shotgun/research/codebase-review-electron-stack.md`
