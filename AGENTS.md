# Repository Guidelines

## Project Structure & Module Organization
Core application code is in `src/`:
- `src/index.ts`: Electron main process (window lifecycle + IPC handlers).
- `src/preload.ts`: secure bridge between renderer and main.
- `src/renderer.tsx` and `src/App.tsx`: React renderer entry/UI.
- `src/index.html` and `src/index.css`: renderer shell and styles.

End-to-end tests live in `tests/e2e/` (Playwright). Build output is generated under `.webpack/` and should not be edited by hand.

## Build, Test, and Development Commands
- `npm run start`: run Electron app in development with Forge + Webpack.
- `npm run lint`: run ESLint on `.ts`/`.tsx` files.
- `npm run test:e2e`: run headless Playwright e2e tests.
- `npm run test:e2e:headed`: run e2e tests with a visible browser window.
- `npm run package`: create a packaged app for local validation.
- `npm run make`: build distributables (zip/deb/rpm/squirrel per Forge config).

Example workflow: `npm run lint && npm run test:e2e`.

## Coding Style & Naming Conventions
Use TypeScript for all app code. Follow ESLint rules from `.eslintrc.json` (`@typescript-eslint` + `import` plugins).
- Indentation: 2 spaces.
- Components: PascalCase (`App.tsx`).
- Functions/variables: camelCase (`sendGetRequest`).
- Keep IPC channel names explicit and scoped (example: `http:get`).

Prefer small, focused modules and explicit error handling for IPC and network paths.

## Testing Guidelines
Framework: `@playwright/test` with specs in `tests/e2e/*.spec.ts`.
- Name tests by behavior (example: `loads the main window`).
- Keep tests deterministic; avoid external timing assumptions.
- Validate both happy path and visible error states when changing request/UI flows.

Run tests before opening a PR: `npm run test:e2e`.

## Commit & Pull Request Guidelines
Current history uses short, imperative commit subjects (for example: `Add e2e tests`, `Add GET request POC`). Keep that style:
- Format: `<Verb> <what changed>`.
- Keep subject concise; add body when context/tradeoffs are needed.

PRs should include:
- Clear summary of user-visible and technical changes.
- Linked issue/task (if available).
- Test evidence (`npm run lint`, `npm run test:e2e`).
- Screenshots or recordings for renderer UI changes.
