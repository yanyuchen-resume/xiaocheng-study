# Repository Guidelines

## Project Structure

Small City Study (小城 Study) is a local-first Vue 3 and TypeScript PWA. Start with `src/App.vue` for navigation. Keep scheduling, teaching rules, context selection, and model transport in `schedule.ts`, `harness.ts`, `context.ts`, and `gateway.ts` respectively. Update `src/providers.ts` for provider metadata. Persist changes through `src/store.ts` and validate data in `src/model.ts` and `src/backup.ts`.

Static assets live in `public/`. The Android wrapper lives in `android/`. Edit `worker.js` or `build-sw.mjs` for offline updates. Treat `dist/` as generated output.

## Development Commands

Use Node 24 and run `npm ci` to install locked dependencies.

- `npm run dev` starts Vite for local development.
- `npm run build` type-checks Vue files, bundles the app, and generates the service worker.
- `npm run preview` serves the latest build locally.
- `npm test` runs Vitest. Use `npm test -- tests/teach.test.ts` for focused feedback.
- `npx playwright install chromium` installs the test browser. Run `npm run e2e` after building with port 4173 free.

## Coding Style

Use two spaces, single quotes, semicolons, and the 105-column Prettier configuration. Format touched files with `npx prettier --write src/Tutor.vue`. Name Vue components in PascalCase and TypeScript functions in camelCase. Keep deterministic rules independent of model responses.

## Testing and Privacy

Place unit tests in `tests/*.test.ts` and browser flows in `e2e/*.spec.ts`. Cover regressions, failure paths, and existing data compatibility. Inspect screenshot changes at phone and desktop widths. Use synthetic materials and mocked endpoints. Never commit credentials, real learning records, or signing keys. Record device and live model checks separately.

## Commits and Pull Requests

Follow recent history with short imperative subjects such as “Protect study history during model switching”. Keep each change independently reviewable. Describe behavior, link relevant issues, summarize test results and limitations, and attach screenshots for visual changes. Update `PROJECT_STATUS.md` for milestone changes.
