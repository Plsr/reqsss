import path from 'node:path';
import os from 'node:os';
import { pathToFileURL } from 'node:url';
import fs from 'node:fs';

import { _electron as electron, expect, test } from '@playwright/test';

test('loads the main window', async () => {
  const mainPath = path.resolve(process.cwd(), '.webpack/main/index.js');
  const rendererPath = path.resolve(process.cwd(), '.webpack/renderer/main_window/index.js');
  const preloadPath = path.resolve(process.cwd(), '.webpack/renderer/main_window/preload.js');
  const tempHtmlPath = path.join(os.tmpdir(), `reqsss-e2e-${process.pid}-${Date.now()}.html`);
  expect(fs.existsSync(mainPath), `Missing Electron bundle at ${mainPath}`).toBeTruthy();
  expect(fs.existsSync(rendererPath), `Missing renderer bundle at ${rendererPath}`).toBeTruthy();
  expect(fs.existsSync(preloadPath), `Missing preload bundle at ${preloadPath}`).toBeTruthy();

  fs.writeFileSync(
    tempHtmlPath,
    `<!doctype html><html><body><div id="root"></div><script src="${pathToFileURL(rendererPath).toString()}"></script></body></html>`,
    'utf8',
  );

  const electronApp = await electron.launch({
    args: [mainPath],
    env: {
      ...process.env,
      E2E_RENDERER_URL: pathToFileURL(tempHtmlPath).toString(),
      E2E_PRELOAD_PATH: preloadPath,
      ELECTRON_DISABLE_SECURITY_WARNINGS: 'true',
    },
  });

  try {
    const window = await electronApp.firstWindow();
    await expect(window.getByRole('heading', { name: 'Electron + React + TypeScript' })).toBeVisible();
    const urlInput = window.getByLabel('URL');
    await urlInput.fill('https://jsonplaceholder.typicode.com/posts/1');
    await window.getByRole('button', { name: 'Send GET' }).click();
    await expect(window.getByTestId('response-output')).toContainText('"id": 1');
    await expect(window.getByTestId('response-output')).toContainText('"title"');
    await expect(window.getByTestId('response-output')).toContainText('"body"');
    await expect(window.getByTestId('response-output')).toContainText('"userId": 1');
  } finally {
    await electronApp.close();
    fs.rmSync(tempHtmlPath, { force: true });
  }
});
