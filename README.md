# Cueline

Cueline is an open-source, config-driven UI tour and spotlight engine for the web. Describe product guidance in YAML or JSON, validate it during the build, and run it with a small framework-independent core.

The engine is intentionally domain-agnostic. It makes no assumptions about your product, industry, roles, or design system; context keys and tour content are entirely application-defined, so the same runtime fits onboarding, enterprise admin consoles, dashboards, and internal tools.

The repository contains the Cueline runtime packages, the in-page visual DevTools Studio (`@cueline/devtools`), and the Chrome DevTools browser extension (`packages/devtools-extension`).

## Why Cueline

- **Declarative tours, coach hints & beacons:** content, targeting, `advanceOn` triggers, conditions, custom styles, and defaults live in single files or a unified `cueline.config.yaml` bundle.
- **Small runtime:** `@cueline/core` has zero heavy runtime dependencies and is checked against a 14 kB gzip budget.
- **Vue-DevTools-style Studio & Chrome Extension:** inspect any DOM block on the page (or `$0` in Chrome's `Elements` panel), compose `#id` / `.class` / `data-*` selectors, preview live, and save straight into your `.cueline.yaml` config file on disk via `@cueline/vite`.
- **Multi-spotlight:** highlight several independent elements, morph between steps, and position the popover in free space.
- **Safe rich text:** use micro-Markdown and inline UI tokens without raw HTML or `innerHTML`.
- **Framework friendly:** use Vanilla JavaScript or React, with server-side rendering safe imports.
- **Accessible by default:** keyboard navigation, focus management, screen-reader announcements, and reduced-motion support are built in.

## Packages

| Package | Purpose |
| --- | --- |
| `@cueline/schema` | Zod schemas, TypeScript types (`TourConfig`, `CuelineBundleConfig`, `StyleConfig`), and `schema.json` |
| `@cueline/core` | Tour, Coach, and Beacons runtime, SVG mask, style presets (`tabletop`, `glass`, `midnight`), `advanceOn`, and Bridge |
| `@cueline/devtools` | In-page Shadow-DOM DevTools dock, Element Picker, CSS selector composer, and config exporter |
| `@cueline/devtools-extension` | Chrome DevTools Manifest V3 extension (`Cueline` panel + `Elements` `$0` sidebar) |
| `@cueline/vite` | Build-time YAML/JSON compilation, unified `cueline.config.yaml` support, and DevTools disk-save RPC |
| `@cueline/react` | `CuelineProvider`, `CuelineTrigger`, `useCueline()`, and `useCuelineState()` |

## Quick start

Requirements: Node.js 20.19 or newer and a Vite-based application for build-time YAML imports.

1. Install the packages:

   ```sh
   pnpm add @cueline/core
   pnpm add -D @cueline/vite @cueline/schema
   ```

2. Register the Vite plugin:

   ```ts
   // vite.config.ts
   import { cueline } from '@cueline/vite';
   import { defineConfig } from 'vite';

   export default defineConfig({ plugins: [cueline()] });
   ```

3. Create `welcome.cueline.yaml`:

   ```yaml
   # yaml-language-server: $schema=./node_modules/@cueline/schema/schema.json
   id: welcome
   version: 1
   mode: tour
   defaults:
     placement: auto
     padding: 4
   steps:
     - id: board
       target: "[data-cueline='board']"
       title: Your project board
       body: |
         Select a card to begin. Press {{kbd:→}} for the next step.
     - id: create
       target: "[data-cueline='create']"
       title: Create an item
       body: Use {{btn:Create item|primary}} when you are ready.
   ```

4. Start the tour:

   ```ts
   import { createCueline } from '@cueline/core';
   import '@cueline/core/style.css';
   import welcome from './welcome.cueline.yaml';

   const cueline = createCueline({ locale: 'en' });
   cueline.register(welcome);

   document.querySelector('#start-tour')?.addEventListener('click', () => {
     void cueline.start('welcome');
   });
   ```

For JSON fetched from an API, parse the response as usual and pass the object to `register`. Build-time compilation keeps Zod and YAML out of the browser bundle.

## React

```tsx
import { CuelineProvider, CuelineTrigger } from '@cueline/react';
import '@cueline/core/style.css';
import welcome from './welcome.cueline.yaml';

export function App() {
  return (
    <CuelineProvider tours={[welcome]} options={{ locale: 'en' }}>
      <CuelineTrigger tour="welcome">Start tour</CuelineTrigger>
    </CuelineProvider>
  );
}
```

Inside the provider, `useCueline()` returns the engine instance. Call `start`, `next`, `previous`, `setContext`, or `notifyRouteChange` directly. Effects run only in the browser, so Next.js, Remix, and other server renderers can import the adapter safely.

## Configuration

Defaults cascade in this order: library defaults → engine options → tour defaults → step options.

```ts
const cueline = createCueline({
  locale: 'ru',
  labels: { skip: 'Не сейчас' },
  defaults: { animation: 'morph', missingTarget: 'skip' },
  resolveText: (value) => value.startsWith('$t:') ? i18n.t(value.slice(3)) : value,
});
```

Use `targets` instead of `target` for a multi-spotlight step. Set `primary: true` on the target used for scrolling and preferred popover placement.

Anchor visibility comes first: the engine scrolls so the whole target group is on screen when it fits, and it never scrolls the anchor partially off screen just to make room for the card. Automatic placement then evaluates the area around every target and prefers a position that does not intersect one. Use `placement: top`, `bottom`, `left`, or `right` to pin a side explicitly when that side fits.

If the full card cannot fit while the anchor remains visible, it uses the default placement and may overlap the area instead of shrinking into an internal scrollbar. `overlap: 'allow'` accepts overlap immediately; `overlap: 'avoid'` is the default. Optional `floating: true` with `floatingPosition` pins the card above the flow in a viewport corner, and `draggable: true` lets the user move it anywhere on screen. Spotlight padding defaults to 4 px for a tight ring and can be overridden per step or target.

```yaml
- id: collaboration
  targets:
    - selector: "[data-cueline='support']"
      primary: true
    - selector: "[data-cueline='team']"
      padding: 4
  when:
    role: [admin, manager]
    viewport: desktop
  title: Collaborate in real time
  body: Open {{icon-of:[data-cueline='support']}} and select {{el:[data-cueline='send']}}.
```

Different `when` keys use AND semantics; arrays within a key use OR semantics. Supply application values with `setContext({ role: 'admin' })`. Cueline calculates the built-in `viewport` value automatically.

### Localization

Cueline ships two built-in locales: `en` and `ru`. They translate the tour controls, the step counter announcement, and the dialog `lang` attribute. A tour can declare its own `locale`, while engine options take precedence.

```ts
const cueline = createCueline({ locale: 'ru' });
cueline.setLocale('en'); // switches labels immediately, including an active tour
```

Tour content stays in your application's i18n layer. Prefix strings with `$t:` and pass `resolveText`; the playground shows a complete English/Russian setup where the language selector re-resolves an active tour without restarting it.

```yaml
steps:
  - id: board
    title: "$t:tour.board.title"
    body: "$t:tour.board.body"
```

For single-page applications, call `notifyRouteChange(location.pathname)` from the router. `waitForTargetMs` waits for late targets, while `missingTarget` selects `skip`, `center`, or `error` behavior. Active tours are not persisted across full page reloads. With `allowInteraction: true`, pointer input stays limited to the spotlighted targets and the popover; everything else remains blocked by the backdrop.

## Inline text and security

Supported micro-Markdown: paragraphs, line breaks, `**bold**`, `*emphasis*`, `` `code` ``, and `- ` list items.

UI tokens:

- `{{btn:Label}}` and `{{btn:Label|primary}}`
- `{{kbd:Ctrl+Enter}}`
- `{{badge:NEW}}`
- `{{link:Rules|#rules}}` and `{{link:Open|action:openRules}}`
- `{{icon:settings}}` from the application icon registry
- `{{icon-of:selector}}` for a sanitized clone of a live SVG
- `{{el:selector}}` for a style sample of a live element

Raw HTML is rendered as text. Links and media accept only HTTP(S), root-relative paths, anchors, or registered actions where applicable. Cloned SVGs are limited to safe graphical elements and attributes; scripts, event handlers, external references, styles, and embedded documents are removed.

## Persistence and updates

By default, progress is stored in `localStorage`. Provide a synchronous or asynchronous `StorageAdapter` to use a backend instead.

When a tour changes from version 1 to version 2, mark added steps with `since: 2` and start it with:

```ts
await cueline.start('welcome', { onlyNew: true });
```

Returning users see only the new steps. Completing the tour records the new version.

Use `cueline.preview(config, stepIndex)` to try a configuration, including one that is not registered, without reading or writing stored progress. This is the entry point used by the Studio and browser extension through Bridge v1.

## Styling and headless rendering

Import `@cueline/core/style.css`. All classes use the `.cl-*` prefix, variables use `--cl-*`, and rules are scoped to `@layer cueline` so application styles and Tailwind utilities can override them. Set `theme: 'dark'`, `theme: 'light'`, or use the default automatic detection.

For a custom card, pass `renderPopover` in the engine options. Cueline still owns targeting, scrolling, the spotlight mask, geometry, and step state while your renderer owns the popover content.

Step transitions are strictly sequenced. The previous popover fades out completely for 50 ms; only then do smooth scrolling and the mask morph start, running together while no popover exists in the DOM. The next popover is created after both finish and fades in for 80 ms at its final position. A typical step change completes in about 250 ms. `prefers-reduced-motion: reduce` and `animation: 'none'` skip the sequence.

## Development

```sh
pnpm install
pnpm check
pnpm dev
```

`pnpm dev` rebuilds `@cueline/schema`, `@cueline/core`, `@cueline/vite`, and `@cueline/react` before starting Vite, so a pre-existing dev server can never validate configs against stale package code. `pnpm --filter @cueline/playground dev` does the same; use `dev:fast` only when the packages are already built and unchanged.

`pnpm check` runs TypeScript, Vitest, all builds, the core size limit, and dependency/DOM safety boundary checks. Tests cover free-space geometry, mobile docking, XSS payloads, SVG sanitization, SSR imports, and versioned `onlyNew` tours.

The playground runs one six-step product tour across the whole page plus seven self-contained lab scenarios:

- three-target spotlight collapsing to one;
- automatic placement plus explicit top, bottom, left, and right;
- a late target that mounts after the step starts;
- skip, centered fallback, and recovery from a missing target;
- 16/9 and 1/1 media;
- interactive input and a real host button;
- a fixed, draggable overlay card with the overlap fallback.

It also includes role-specific versioned updates, nested scrolling, live SVG cloning, element style sampling, English/Russian switching, and every animation mode.

The **Documentation** tab is a searchable wiki covering the full implementation: packages, installation, configuration, placement, animation order, text safety, accessibility, localization, progress, Bridge/React, the playground scenarios, and the API. Open it directly at `#docs`.

## Modes, Interactive Triggers, Scroll Lock & Media

Cueline supports three guidance modes and unified `cueline.config.yaml` bundles:

- **`mode: tour`** — guided step-by-step spotlight tours. Add `advanceOn: { event: 'click' }` (or `'input'`, `'change'`) to auto-advance when the user interacts with a highlighted game card, dice button, or form field.
- **`mode: coach`** — non-blocking contextual hints (`backdrop: false`, `ringPulse: true`, `showClose: true` by default) so gameplay or app interaction stays completely open.
- **`mode: beacons`** — pulsing interactive hotspot pins (`beaconPosition: 'top-right'`) anchored to board/UI elements that open rich popovers on click.
- **Scroll & Click Control**: set `lockScroll: true` to freeze page scrolling while a step window is open (`wheel`, `touchmove`, and scroll keys blocked outside the card); control clicks with `allowInteraction: false` (blocks all clicks even when `backdrop: false`) vs `allowInteraction: true`.
- **Rich Media (`image`, `gif`, `video`)**: configure `position: 'top' | 'bottom'`, `fit: 'cover' | 'contain'`, `aspectRatio`, `maxHeight`, `controls: true` (Pause/Play/Replay for GIFs and videos), and `expandable: true` (click-to-zoom lightbox).

Built-in `style.preset` themes include `default`, `tabletop` (parchment & gold accents ideal for board games), `glass`, `midnight`, and `high-contrast`, alongside fine-grained `accentColor`, `surfaceColor`, `ringColor`, `ringWidth`, `backdropOpacity`, `borderRadius`, `maxWidth`, and `showProgress: 'counter' | 'dots' | 'bar' | 'both' | 'none'`.

## Cueline Studio Browser Extension

Your host application stays completely clean (`@cueline/vite` does not inject DevTools UI into your site by default). Author tours from the standalone Manifest V3 extension (`packages/devtools-extension/dist`):

1. Run `pnpm build`, open `chrome://extensions`, enable **Developer mode**, click **Load unpacked**, and select `packages/devtools-extension/dist`.
2. **Side Panel**: click the **Cueline Studio** icon in Chrome's toolbar to open the minimalist Step Builder side-by-side with any page (works even on strict CSP pages via `chrome.scripting`).
3. **DevTools (`F12`)**: open the **Cueline** panel for the full Step Builder, or select any DOM node in Chrome's **Elements** tab to inspect `$0` in the **Cueline** sidebar pane.
4. **Multi-Element Picker & Vite Sync**: click **Pick Element** or **Pick Multiple** to click one or several blocks on screen (numbered live frames), compose `#id` / `.class` / `data-*` selectors, insert Markdown + Images/GIFs/Videos, click **Next Step**, and save directly to `src/cueline.config.yaml` via `@cueline/vite` (including uploading media files to `public/cueline/`).

## License

MIT
