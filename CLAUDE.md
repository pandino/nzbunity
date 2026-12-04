# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
npm run dev             # Start Chrome with extension hot-reloaded
npm run dev:firefox     # Same for Firefox
npm run build           # Production build (Chrome)
npm run build:firefox   # Production build (Firefox)
npm run build:all       # Both browsers
npm run zip:all         # Zip both builds for distribution
npm run check           # tsc over jsconfig.json (only `// @ts-check` files are type-checked)
npm run lint            # ESLint
npm run lint:firefox    # Firefox build + addons-linter (AMO validation)
npm run format          # Prettier write (format:check to verify)
npm run test            # Run tests once
npm run test:watch      # Watch mode

# Docker test helpers (SABnzbd on :7357, NZBGet on :7358)
npm run compose:sabnzbd
npm run compose:nzbget
npm run compose:clean   # Remove downloaded files from containers
```

`npm install` runs `wxt prepare` (postinstall), which generates `.wxt/` — `check` and `lint` need it.

Tests use `happy-dom` (not jsdom). Live downloader tests (`SABnzbd.test.js`, `NZBGetHost.test.js`) need the Docker containers running and `.env.test.local` with credentials — see `.env.test` for variable names. Without them they fail with `ECONNREFUSED`.

## Language

The source is **plain JavaScript (ES modules + JSX)**, not TypeScript. `src/__tests__/structure.test.js` fails if any `.ts`/`.tsx` file appears under `src/`. Types, where useful, are written as JSDoc (`@typedef`, `@param`, `@returns`); a file is type-checked only if it starts with `// @ts-check`. `jsconfig.json` extends the generated `.wxt/tsconfig.json` for path aliases and WXT ambient types.

## Architecture

This is a **Manifest V3 browser extension** built with [WXT](https://wxt.dev/) (config in `wxt.config.js`). The `~` path alias resolves to `src/`. WXT APIs like `defineContentScript` are imported from `#imports`.

### Data flow

```
Content script  →  browser.runtime.sendMessage  →  Background service worker
                                                         ↓
                                                      Client  →  Downloader (SABnzbd | NZBGet)
```

- **`src/store.js`** — All persisted state lives in `browser.storage.local`. `getOptions()`/`setOptions()` are the entry points; `getOptions()` runs init, migrations and `updateIndexers()` on every call. `watchOptions()` registers listeners that fire on any store change (the native `storage.onChanged` event is unreliable, so `setOptions` also manually notifies watchers). `DefaultIndexers` lists every 1-click site; an indexer can carry a per-site `ApiKey` for sites that hide it from pages.

- **`src/downloader/index.js`** — Abstract `Downloader` base class defining the API contract. `src/downloader/SABnzbd.js` and `src/downloader/NZBGet.js` are the two implementations. Each handles its own URL format, authentication, response parsing, and history lookup.

- **`src/Client.js`** — Singleton (`Client.getInstance()`) that wraps the active `Downloader`. Owns the refresh timer (polls queue at `RefreshRate` interval), tracks items leaving the queue and checks downloader history to fire completion notifications, applies category transformations via `transmogrifyCategory()`, and exposes proxy methods that refresh the queue after mutations. `ManualClient` (used by content scripts) disables polling.

- **`src/notifications.js`** — Browser notification helpers (`showCompletionNotification`, `showTestNotification`).

- **`src/entrypoints/background.js`** — MV3 service worker. Routes `browser.commands` (keyboard shortcuts), notification clicks, and `browser.runtime.onMessage` calls (`addUrl`, `addFile`, `log`/`getLog`/`clearLog`) to `Client`.

- **`src/Content.js`** — Base class for all 1-click site content scripts. Subclasses must implement `get id()`. The constructor calls `ready()` then `onReady()`, which dispatches to `initializeLinks`, `initializeListLinks`, or `initializeDetailLinks` depending on which is defined and what `isList`/`isDetail` return. Downloads go through `addUrl()` / `addFile()` / `addFileByRequest()`, which message the background script.

- **`src/entrypoints/*.content.js`** — One file per supported NZB site. Each exports a WXT `defineContentScript` whose `main()` instantiates a site-specific subclass of `Content`. The `newznab.content.js` entrypoint is injected dynamically via the `activate-newznab` keyboard command (Alt+Shift+Z) rather than matching on load.

- **`src/entrypoints/options/`, `src/entrypoints/popup/`** — React UIs (`.jsx`).

- **`src/service.js`** — React hooks (`useOptions`, `useLogger`) for popup/options UI components.

- **`src/assets.js`** — Barrel for static assets referenced in entrypoints.

### Adding a new 1-click site

1. Create `src/entrypoints/<sitename>.content.js` extending `Content` (see `omgwtfnzbs.content.js` or `dognzb.content.js` as reference).
2. Add the site to `DefaultIndexers` in `src/store.js`. The key must equal `<sitename>` (the filename) and should match the class's `id`; `structure.test.js` fails if an entrypoint and a `DefaultIndexers` key don't pair up.

### Formatter

Prettier is configured in `package.json`: single quotes, trailing commas, 90-char print width, 2-space indent.
