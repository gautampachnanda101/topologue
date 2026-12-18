# Browser checks

These Playwright tests open the real editor in Chromium and click through it. They catch what the scripted checks in `packages/*/src/test` cannot, such as a script that fails to start in a real browser.

```sh
npm ci --ignore-scripts
npm run build
npm install --no-save --ignore-scripts @playwright/test@1.65.2
npx --no-install playwright install chromium
npm run e2e
```

`npm install --no-save` leaves `package.json` and the lock file alone, so the browser tools are not a dependency of Topologue. CI does the same in `.github/workflows/ci.yml`.

The config starts three `topo serve` processes on ports 4411, 4412 and 4413. The third works on a copy of the examples in your temporary folder, so the tests never change the real files.
