import type { Locale } from './i18n';

export type DocBlock =
  | { type: 'p'; text: string }
  | { type: 'list'; items: string[] }
  | { type: 'code'; language?: string; text: string };

export interface DocSection {
  id: string;
  title: string;
  summary: string;
  blocks: DocBlock[];
}

const en: DocSection[] = [
  {
    id: 'overview',
    title: 'Overview',
    summary: 'A domain-agnostic, config-driven tour and spotlight engine for the web.',
    blocks: [
      { type: 'p', text: 'Cueline explains product interfaces with declarative YAML or JSON. Content, targets, conditions, media, placement, and step order live in Git-friendly files; the runtime stays small and framework-independent.' },
      { type: 'p', text: 'Nothing in the engine assumes a game, dashboard, chat, industry, role set, or design system. Context keys and copy are defined by the application. English and Russian are built in for system labels.' },
      { type: 'list', items: [
        '`@cueline/schema` — Zod schemas, TypeScript types, and `schema.json` for editor completion.',
        '`@cueline/core` — tour, coach, and beacons engine, SVG mask, free-space placement, style presets, and Bridge.',
        '`@cueline/devtools` — Vue-DevTools-style visual Studio, Element Picker, CSS selector composer, and YAML/JSON sync.',
        '`@cueline/devtools-extension` — Chrome DevTools panel (`Cueline`) and `Elements` `$0` sidebar pane.',
        '`@cueline/vite` — build-time YAML/JSON compilation, unified `cueline.config.yaml` bundles, and DevTools disk-save RPC.',
        '`@cueline/react` — `CuelineProvider`, `CuelineTrigger`, `useCueline()`, and `useCuelineState()`.',
      ] },
      { type: 'p', text: 'Both in-page DevTools and the Chrome DevTools extension are built directly into this monorepo.' },
    ],
  },
  {
    id: 'install',
    title: 'Installation',
    summary: 'Install the runtime, the build plugin, and the schema package.',
    blocks: [
      { type: 'p', text: 'Requirements: Node.js 20.19 or newer and a Vite-based application for build-time YAML imports.' },
      { type: 'code', language: 'sh', text: 'pnpm add @cueline/core\npnpm add -D @cueline/vite @cueline/schema' },
      { type: 'p', text: 'Register the plugin in `vite.config.ts`.' },
      { type: 'code', language: 'ts', text: "import { cueline } from '@cueline/vite';\nimport { defineConfig } from 'vite';\n\nexport default defineConfig({ plugins: [cueline()] });" },
      { type: 'p', text: 'Import the stylesheet once in the application entry: `import \'@cueline/core/style.css\'`.' },
    ],
  },
  {
    id: 'config',
    title: 'Configuration',
    summary: 'Minimal steps, cascading defaults, targets, conditions, versions, and media.',
    blocks: [
      { type: 'code', language: 'yaml', text: "id: welcome\nversion: 1\nmode: tour\nsteps:\n  - id: board\n    target: \"[data-cueline='board']\"\n    title: Your project board\n    body: Press {{kbd:→}} to continue." },
      { type: 'p', text: 'Defaults cascade in this order: library defaults → engine options → tour defaults → step options. A step only needs `id` and either `target` or `targets`.' },
      { type: 'list', items: [
        '`target` highlights one element; `targets` highlights many and accepts `primary`, `padding`, and `radius` per target.',
        '`when` keys use AND semantics; arrays inside a key use OR semantics. `viewport` is calculated automatically.',
        '`since` marks a step introduced in a tour version for `onlyNew` updates.',
        '`media` supports images and video with a component-scoped aspect ratio.',
        '`missingTarget` selects `skip`, `center`, or `error`. `waitForTargetMs` waits for late elements.',
      ] },
      { type: 'p', text: 'The Vite plugin validates with Zod during the build and reports the YAML file, line, and column. Runtime validation is not shipped to the browser.' },
    ],
  },
  {
    id: 'placement',
    title: 'Placement and spotlight',
    summary: 'Automatic free-space search, explicit sides, scroll fitting, docking, and tight rings.',
    blocks: [
      { type: 'p', text: 'Anchor visibility has priority. Cueline first scrolls so the whole target group is on screen when it can fit. Only then does it try to fit the full card, and it never scrolls the anchor partially off screen to make room.' },
      { type: 'p', text: 'Automatic placement evaluates positions around every highlighted target. A candidate that intersects any target is heavily penalized, so the card does not cover the elements it explains when a clean position exists.' },
      { type: 'list', items: [
        '`placement: auto` searches all sides, free areas between targets, corners, and the center.',
        '`placement: top`, `bottom`, `left`, or `right` pins an explicit side when that side fits.',
        'If the full card cannot fit while the anchor stays fully visible, the card uses the default placement and may overlap the area instead of shrinking into an internal scrollbar.',
        '`overlap: allow` accepts overlap immediately; `overlap: avoid` is the default and tries every clean position first.',
        '`floating: true` pins the card to a viewport corner (`floatingPosition`: top-left, top-right, bottom-left, bottom-right, center) above the page flow.',
        '`draggable: true` lets the user drag the card anywhere inside the viewport; the chosen position persists for the current step.',
        'Spotlight padding defaults to 4 px, so multi-target rings stay tight and do not intersect neighbouring cards.',
      ] },
      { type: 'p', text: 'The mask and rings use the actual target geometry plus padding and the element border radius. Nested scroll containers and the window are handled before the mask is finalized.' },
    ],
  },
  {
    id: 'animations',
    title: 'Animations',
    summary: 'Strictly ordered transitions with no card present during scroll or mask work.',
    blocks: [
      { type: 'p', text: 'Step changes are sequenced, not swapped instantly:' },
      { type: 'list', items: [
        'The previous card fades out for 50 ms and is removed from the DOM.',
        'Only then do smooth scrolling and mask morphing start, running together.',
        'If the next card would not fit, a fitting scroll follows while the card is still absent.',
        'After every scroll and mask animation settles, the next card is created and fades in for 80 ms.',
      ] },
      { type: 'p', text: 'A typical step change completes in about 250–350 ms. `prefers-reduced-motion: reduce` and `animation: none` use instant scrolling and reveal the card immediately.' },
      { type: 'p', text: 'The mask morph follows moving targets each frame, so scrolling and morphing never produce a stale cutout.' },
    ],
  },
  {
    id: 'text-security',
    title: 'Text, tokens, and security',
    summary: 'Micro-Markdown, live UI samples, and a strict no-HTML renderer.',
    blocks: [
      { type: 'p', text: 'All text is tokenized into DOM nodes. Raw HTML is rendered as text; `innerHTML` is never used. Supported Markdown includes paragraphs, line breaks, bold, emphasis, inline code, and bullet lists.' },
      { type: 'list', items: [
        '`{{btn:Label}}` and `{{btn:Label|primary}}` — simulated buttons.',
        '`{{kbd:Ctrl+Enter}}`, `{{badge:NEW}}`, and `{{code:value}}` — keyboard keys, badges, and code.',
        '`{{link:Rules|#rules}}` and `{{link:Open|action:openRules}}` — safe links or registered actions.',
        '`{{icon:settings}}` — an icon from the application registry.',
        '`{{icon-of:selector}}` — a sanitized live SVG clone from the page.',
        '`{{el:selector}}` — a style sample of a live element with computed colours, radius, and text.',
      ] },
      { type: 'p', text: 'Links allow only HTTP(S), root-relative paths, anchors, and registered actions. Cloned SVGs are limited to safe graphical tags and attributes; scripts, event handlers, styles, external references, and embedded documents are removed.' },
    ],
  },
  {
    id: 'accessibility',
    title: 'Accessibility',
    summary: 'Dialog semantics, focus management, keyboard control, and localized announcements.',
    blocks: [
      { type: 'list', items: [
        'The card uses `role="dialog"`, `aria-labelledby`, `aria-describedby`, and `aria-modal` when interaction is blocked.',
        'Focus moves to the card and returns to the original element when the tour closes.',
        'Tab stays inside the card when `allowInteraction` is false.',
        'Arrow keys navigate; Escape skips. Typing fields and contenteditable elements are ignored.',
        'A hidden polite live region announces every step in English or Russian.',
        '`prefers-reduced-motion` disables transitions without changing functionality.',
      ] },
      { type: 'p', text: 'With `allowInteraction: true`, focus and pointer input may enter the spotlighted target. Clicks outside the spotlight and card stay blocked.' },
    ],
  },
  {
    id: 'i18n',
    title: 'Localization',
    summary: 'Two built-in locales and host-owned content translation.',
    blocks: [
      { type: 'p', text: 'The runtime ships English and Russian system labels, live-region announcements, and the dialog `lang` attribute. A tour may declare its own `locale`; engine options take precedence.' },
      { type: 'code', language: 'ts', text: "const cueline = createCueline({ locale: 'ru' });\ncueline.setLocale('en'); // updates an active tour without restarting it" },
      { type: 'p', text: 'Content stays in the application i18n layer. Prefix strings with `$t:` and pass `resolveText`. This resolver also applies to media alt text.' },
      { type: 'code', language: 'yaml', text: 'steps:\n  - id: board\n    title: "$t:tour.board.title"\n    body: "$t:tour.board.body"' },
    ],
  },
  {
    id: 'progress',
    title: 'Progress and versions',
    summary: 'Storage adapters, onlyNew updates, and ephemeral previews.',
    blocks: [
      { type: 'p', text: 'Progress is stored per tour as `{ completedVersion, dismissedAt?, seenStepIds }`. The default adapter is `localStorage`; any synchronous or asynchronous `StorageAdapter` can replace it.' },
      { type: 'code', language: 'ts', text: 'await cueline.start(\'welcome\', { onlyNew: true });' },
      { type: 'p', text: 'If a user completed version 1 and the tour becomes version 2, `onlyNew` shows only steps with `since: 2`. Completing the tour records the new version.' },
      { type: 'p', text: '`preview(config, stepIndex)` never reads or writes stored progress. This is the entry point used by the Studio through Bridge v1.' },
    ],
  },
  {
    id: 'bridge-react',
    title: 'Bridge and React',
    summary: 'Optional devtools bridge, runtime control, and framework adapters.',
    blocks: [
      { type: 'p', text: 'With `devtools: true`, the core publishes `window.__CUELINE_BRIDGE__` with protocol version 1, registered tours, host metadata, state, preview, step navigation, stop, and subscriptions. Production builds with `devtools: false` exclude the bridge.' },
      { type: 'code', language: 'tsx', text: "<CuelineProvider tours={tours} options={{ locale: 'ru', devtools: true }}>\n  <CuelineTrigger tour=\"welcome\">Start tour</CuelineTrigger>\n</CuelineProvider>" },
      { type: 'p', text: '`useCueline()` exposes `start`, `next`, `previous`, `goToStep`, `setContext`, `setLocale`, `notifyRouteChange`, and event subscriptions. The provider creates one engine, registers tours, and installs the bridge once, including under React StrictMode.' },
      { type: 'p', text: 'Server rendering is safe: importing the core or adapters does not touch `window`, `document`, or `localStorage`.' },
    ],
  },
  {
    id: 'playground',
    title: 'Playground',
    summary: 'The presentation page and its seven focused scenarios.',
    blocks: [
      { type: 'p', text: 'The main tour has six steps: board, activity and progress, three metric zones, media, an interactive field, and the state lab.' },
      { type: 'list', items: [
        'Multi-target — three zones collapsing into one primary target.',
        'Placement — automatic plus forced right, left, top, and bottom.',
        'Late target — `waitForTargetMs` and joining a second target.',
        'Fallback — skipped step, centered card, then a real target.',
        'Media — the same safe image at 16/9 and 1/1.',
        'Interactive — typing and clicking real controls inside the spotlight.',
        'Floating — a fixed, draggable card above the flow plus the overlap: allow fallback.',
      ] },
      { type: 'p', text: 'Every scenario launches its own complete tour and plays inside the state lab. Role conditions compare admin and member updates; the language switch re-resolves an active tour; reset progress replays versioned steps.' },
    ],
  },
  {
    id: 'devtools-studio',
    title: 'Standalone Extension (Side Panel & DevTools)',
    summary: 'Build configs without touching the host page: pick multiple blocks on screen, configure behavior, and save straight to YAML.',
    blocks: [
      { type: 'p', text: 'Cueline keeps your website completely clean (`@cueline/vite` does not inject DevTools UI into the page). Instead, the standalone Manifest V3 extension (`packages/devtools-extension/dist`) runs in Chrome\'s native **Side Panel** (click the toolbar icon) and in **Chrome DevTools** (`F12` -> `Cueline` panel + `Elements` `$0` sidebar).' },
      { type: 'list', items: [
        'Use **Pick Element** or **Pick Multiple** to click one or several elements directly on the page; selected blocks stay highlighted with numbered frames.',
        'Set placement (`top`, `bottom`, `left`, `right`, `auto`, `center`), disable page clicks (`allowInteraction: false`), disable page scroll while open (`lockScroll: true`), or auto-advance on click/input (`advanceOn`).',
        'Format copy with the Markdown toolbar and attach Images, GIFs, or Videos (`position: top | bottom`, `fit: cover | contain`, `maxHeight`, Pause/Replay `controls`, and click-to-zoom `expandable`).',
        'Click **Next Step** to chain steps effortlessly, and **Save to Config** to write validated YAML/JSON directly into `src/cueline.config.yaml` and `public/cueline/` via `@cueline/vite`.',
      ] },
      { type: 'code', language: 'sh', text: '# Load Cueline Studio Extension:\n# 1. Run pnpm build\n# 2. Open chrome://extensions -> Enable Developer Mode -> Load unpacked\n# 3. Select packages/devtools-extension/dist' },
    ],
  },
  {
    id: 'api-limitations',
    title: 'Modes, Custom Settings & API',
    summary: 'Guided tours, non-blocking coach hints, pulsing beacons, lockScroll, media controls, and runtime methods.',
    blocks: [
      { type: 'list', items: [
        '`mode: tour` — step-by-step guided spotlight tour (`advanceOn: { event: "click" }` auto-advances on interaction).',
        '`mode: coach` — non-blocking contextual hint card (`backdrop: false`, `ringPulse: true`, `showClose: true` by default).',
        '`mode: beacons` — pulsing interactive hotspot pins anchored to UI/board elements (`beaconPosition`).',
        '`lockScroll: true` — freezes document scroll (`overflow: hidden`, `wheel`/`touchmove`/scroll keys) while a step window is open.',
        '`media` — supports `image`, `gif`, and `video` with `position: top | bottom`, `fit: cover | contain`, `maxHeight`, `controls` (pause/replay), and `expandable` lightbox.',
        '`register(config)` — register a single `TourConfig`, an array, or a unified `cueline.config.yaml` bundle.',
        '`configure(options)` — update `style`, `theme`, `defaults`, `labels`, `locale`, or `context` live.',
        '`start(id, { onlyNew, stepIndex })`, `preview(config, stepIndex)`, `next()`, `previous()`, `goToStep(index)`, `skip()`, `stop()`.',
        '`getProgress(id)`, `resetProgress(id?)` — inspect or clear stored tour progress.',
      ] },
    ],
  },
];

const ru: DocSection[] = [
  {
    id: 'overview',
    title: 'Обзор',
    summary: 'Доменно-независимый конфигурируемый движок туров и спотлайта для веба.',
    blocks: [
      { type: 'p', text: 'Cueline объясняет продуктовые интерфейсы декларативным YAML или JSON. Контент, цели, условия, медиа, позиционирование и порядок шагов хранятся в Git-дружелюбных файлах, а рантайм остаётся компактным и независимым от фреймворка.' },
      { type: 'p', text: 'Движок не предполагает игру, дашборд, чат, индустрию, набор ролей или дизайн-систему. Ключи контекста и тексты определяет приложение. Для системных подписей встроены английский и русский.' },
      { type: 'list', items: [
        '`@cueline/schema` — Zod-схемы, TypeScript-типы и `schema.json` для автокомплита в редакторе.',
        '`@cueline/core` — движок `tour`, `coach` и `beacons`, SVG-маска, пресеты стилей (`tabletop`, `glass`) и Bridge.',
        '`@cueline/devtools` — визуальная студия в стиле Vue DevTools, пикер блоков, конструктор селекторов и запись конфига.',
        '`@cueline/devtools-extension` — расширение Chrome DevTools (вкладка `Cueline` + сайдбар `Cueline` в `Elements` с `$0`).',
        '`@cueline/vite` — сборка YAML/JSON, единый конфиг `cueline.config.yaml` и запись файлов на диск в dev-режиме.',
        '`@cueline/react` — `CuelineProvider`, `CuelineTrigger`, `useCueline()` и `useCuelineState()`.',
      ] },
      { type: 'p', text: 'Встроенная DevTools-студия и расширение для браузерного DevTools входят прямо в монорепозиторий.' },
    ],
  },
  {
    id: 'install',
    title: 'Установка',
    summary: 'Рантайм, плагин сборки и пакет схемы.',
    blocks: [
      { type: 'p', text: 'Требования: Node.js 20.19 или новее и Vite-приложение для импорта YAML на этапе сборки.' },
      { type: 'code', language: 'sh', text: 'pnpm add @cueline/core\npnpm add -D @cueline/vite @cueline/schema' },
      { type: 'p', text: 'Подключите плагин в `vite.config.ts`.' },
      { type: 'code', language: 'ts', text: "import { cueline } from '@cueline/vite';\nimport { defineConfig } from 'vite';\n\nexport default defineConfig({ plugins: [cueline()] });" },
      { type: 'p', text: 'Один раз импортируйте стили в точке входа: `import \'@cueline/core/style.css\'`.' },
    ],
  },
  {
    id: 'config',
    title: 'Конфигурация',
    summary: 'Минимальные шаги, каскад дефолтов, цели, условия, версии и медиа.',
    blocks: [
      { type: 'code', language: 'yaml', text: "id: welcome\nversion: 1\nmode: tour\nsteps:\n  - id: board\n    target: \"[data-cueline='board']\"\n    title: Ваша доска проекта\n    body: Нажмите {{kbd:→}}, чтобы продолжить." },
      { type: 'p', text: 'Дефолты каскадируются так: библиотека → опции движка → тур → шаг. Обязательны только `id` и один из `target` / `targets`.' },
      { type: 'list', items: [
        '`target` подсвечивает один элемент; `targets` — несколько, с `primary`, `padding` и `radius` у каждой цели.',
        'Ключи `when` объединяются через И; массивы внутри ключа — через ИЛИ. `viewport` вычисляется автоматически.',
        '`since` помечает шаг, добавленный в новой версии тура, для обновлений через `onlyNew`.',
        '`media` поддерживает изображения и видео с соотношением сторон из конфига.',
        '`missingTarget` выбирает `skip`, `center` или `error`. `waitForTargetMs` ждёт поздние элементы.',
      ] },
      { type: 'p', text: 'Vite-плагин валидирует конфиг через Zod во время сборки и показывает файл, строку и колонку. Валидатор не попадает в браузерный бандл.' },
    ],
  },
  {
    id: 'placement',
    title: 'Позиционирование и спотлайт',
    summary: 'Авто-поиск, явные стороны, доводка скроллом, dock и плотные обводки.',
    blocks: [
      { type: 'p', text: 'Приоритет — видимость якоря. Cueline сначала прокручивает страницу так, чтобы вся группа целей целиком помещалась в экран, если это возможно. Только потом он пытается уместить карточку и никогда не сдвигает якорь частично за экран ради места для подсказки.' },
      { type: 'p', text: 'Авто-позиционирование оценивает места вокруг всех подсвеченных целей. Кандидат, пересекающий цель, получает огромный штраф, поэтому карточка не накрывает элементы, которые объясняет, если есть чистое место.' },
      { type: 'list', items: [
        '`placement: auto` перебирает стороны, свободные области между целями, углы и центр.',
        '`placement: top`, `bottom`, `left` или `right` задаёт сторону явно, если она вмещает карточку.',
        'Если карточка не влезает целиком при полностью видимом якоре, она занимает дефолтное положение и может перекрыть область вместо внутреннего скролла.',
        '`overlap: allow` разрешает перекрытие сразу; `overlap: avoid` — дефолт, который сначала ищет чистое место.',
        '`floating: true` закрепляет карточку в углу viewport (`floatingPosition`: top-left, top-right, bottom-left, bottom-right, center) поверх потока.',
        '`draggable: true` позволяет перетаскивать карточку в любое место экрана; позиция сохраняется в пределах текущего шага.',
        'Внутренний отступ обводки по умолчанию 4 px: кольца мульти-спотлайта остаются плотными и не пересекаются.',
      ] },
      { type: 'p', text: 'Маска и рамки используют реальную геометрию целей, padding и border-radius элемента. Вложенные скролл-контейнеры и окно обрабатываются до финальной отрисовки маски.' },
    ],
  },
  {
    id: 'animations',
    title: 'Анимации',
    summary: 'Строгий порядок: во время скролла и маски карточки нет в DOM.',
    blocks: [
      { type: 'p', text: 'Смена шага выполняется последовательно, а не мгновенной заменой:' },
      { type: 'list', items: [
        'Старая карточка плавно исчезает за 50 ms и удаляется из DOM.',
        'Только затем стартуют smooth-скролл и морфинг маски — одновременно.',
        'Если новая карточка не влезает, выполняется доводочный скролл, пока карточка всё ещё скрыта.',
        'После завершения всех скроллов и маски создаётся новая карточка и проявляется за 80 ms.',
      ] },
      { type: 'p', text: 'Обычная смена шага занимает около 250–350 ms. `prefers-reduced-motion: reduce` и `animation: none` используют мгновенный скролл и сразу показывают карточку.' },
      { type: 'p', text: 'Морфинг маски каждый кадр следует за движущимися целями, поэтому скролл и анимация не дают устаревший вырез.' },
    ],
  },
  {
    id: 'text-security',
    title: 'Текст, токены и безопасность',
    summary: 'Микро-Markdown, живые UI-образцы и строгий рендер без HTML.',
    blocks: [
      { type: 'p', text: 'Весь текст превращается в DOM-узлы. Сырой HTML выводится как текст; `innerHTML` не используется. Поддерживаются абзацы, переносы, жирный, курсив, инлайн-код и маркированные списки.' },
      { type: 'list', items: [
        '`{{btn:Текст}}` и `{{btn:Текст|primary}}` — имитация кнопок.',
        '`{{kbd:Ctrl+Enter}}`, `{{badge:NEW}}` и `{{code:value}}` — клавиши, бейджи и код.',
        '`{{link:Правила|#rules}}` и `{{link:Открыть|action:openRules}}` — безопасные ссылки или зарегистрированные действия.',
        '`{{icon:settings}}` — иконка из реестра приложения.',
        '`{{icon-of:selector}}` — санитизированная копия живого SVG со страницы.',
        '`{{el:selector}}` — стилистический сэмпл элемента с цветами, радиусом и текстом.',
      ] },
      { type: 'p', text: 'Ссылки допускают только HTTP(S), корневые пути, якоря и зарегистрированные действия. Клонированные SVG ограничены безопасными тегами и атрибутами; скрипты, обработчики, стили, внешние ссылки и встроенные документы удаляются.' },
    ],
  },
  {
    id: 'accessibility',
    title: 'Доступность',
    summary: 'Семантика диалога, фокус, клавиатура и локализованные анонсы.',
    blocks: [
      { type: 'list', items: [
        'Карточка использует `role="dialog"`, `aria-labelledby`, `aria-describedby` и `aria-modal`, когда взаимодействие заблокировано.',
        'Фокус переходит на карточку и возвращается на исходный элемент после закрытия.',
        'Tab остаётся внутри карточки, когда `allowInteraction` выключен.',
        'Стрелки листают шаги, Escape пропускает тур. Поля ввода и contenteditable игнорируются.',
        'Скрытый polite live-region озвучивает каждый шаг по-английски или по-русски.',
        '`prefers-reduced-motion` отключает переходы, не меняя функциональность.',
      ] },
      { type: 'p', text: 'При `allowInteraction: true` фокус и указатель могут входить в подсвеченную цель. Клики вне спотлайта и карточки остаются заблокированными.' },
    ],
  },
  {
    id: 'i18n',
    title: 'Локализация',
    summary: 'Два встроенных языка и перевод контента силами приложения.',
    blocks: [
      { type: 'p', text: 'Рантайм содержит английские и русские системные подписи, анонсы live-region и атрибут `lang` диалога. Тур может задать свой `locale`; опции движка имеют приоритет.' },
      { type: 'code', language: 'ts', text: "const cueline = createCueline({ locale: 'ru' });\ncueline.setLocale('en'); // обновляет активный тур без перезапуска" },
      { type: 'p', text: 'Контент остаётся в i18n-слое приложения. Помечайте строки префиксом `$t:` и передавайте `resolveText`. Резолвер также применяется к alt медиа.' },
      { type: 'code', language: 'yaml', text: 'steps:\n  - id: board\n    title: "$t:tour.board.title"\n    body: "$t:tour.board.body"' },
    ],
  },
  {
    id: 'progress',
    title: 'Прогресс и версии',
    summary: 'Адаптеры хранения, обновления onlyNew и эфемерный preview.',
    blocks: [
      { type: 'p', text: 'Прогресс хранится по каждому туру как `{ completedVersion, dismissedAt?, seenStepIds }`. По умолчанию используется `localStorage`; адаптер можно заменить синхронным или асинхронным `StorageAdapter`.' },
      { type: 'code', language: 'ts', text: 'await cueline.start(\'welcome\', { onlyNew: true });' },
      { type: 'p', text: 'Если пользователь завершил версию 1, а тур стал версией 2, `onlyNew` покажет только шаги с `since: 2`. Завершение записывает новую версию.' },
      { type: 'p', text: '`preview(config, stepIndex)` никогда не читает и не пишет сохранённый прогресс. Это точка входа студии через Bridge v1.' },
    ],
  },
  {
    id: 'bridge-react',
    title: 'Bridge и React',
    summary: 'Опциональный devtools-мост, управление рантаймом и адаптеры.',
    blocks: [
      { type: 'p', text: 'При `devtools: true` ядро публикует `window.__CUELINE_BRIDGE__` с версией протокола 1, зарегистрированными турами, метаданными приложения, состоянием, preview, переходом к шагу, остановкой и подписками. В production с `devtools: false` мост исключается.' },
      { type: 'code', language: 'tsx', text: "<CuelineProvider tours={tours} options={{ locale: 'ru', devtools: true }}>\n  <CuelineTrigger tour=\"welcome\">Запустить тур</CuelineTrigger>\n</CuelineProvider>" },
      { type: 'p', text: '`useCueline()` даёт `start`, `next`, `previous`, `goToStep`, `setContext`, `setLocale`, `notifyRouteChange` и подписки на события. Provider создаёт один движок, регистрирует туры и один раз ставит мост, включая React StrictMode.' },
      { type: 'p', text: 'SSR безопасен: импорт ядра и адаптеров не обращается к `window`, `document` или `localStorage`.' },
    ],
  },
  {
    id: 'playground',
    title: 'Песочница',
    summary: 'Презентационная страница и семь сфокусированных сценариев.',
    blocks: [
      { type: 'p', text: 'Основной тур состоит из шести шагов: доска, активность и прогресс, три метрические зоны, медиа, интерактивное поле и лаборатория состояний.' },
      { type: 'list', items: [
        'Мульти-цель — три зоны сворачиваются в одну primary-цель.',
        'Позиционирование — auto и принудительные right, left, top, bottom.',
        'Поздняя цель — `waitForTargetMs` и присоединение второй цели.',
        'Фолбэк — пропущенный шаг, центрированная карточка, затем реальная цель.',
        'Медиа — одно безопасное изображение в 16/9 и 1/1.',
        'Интерактив — ввод и клик по реальным элементам внутри спотлайта.',
        'Фиксация — карточка над потоком, перетаскивание и фолбэк `overlap: allow`.',
      ] },
      { type: 'p', text: 'Каждый сценарий запускает собственный полный тур и играет внутри лаборатории. Условия ролей сравнивают обновления администратора и участника; переключатель языка перерисовывает активный тур; сброс прогресса повторяет версионные шаги.' },
    ],
  },
  {
    id: 'devtools-studio',
    title: 'Расширение Chrome (Side Panel и DevTools)',
    summary: 'Отдельный минималистичный инструмент без мусора на сайте: мульти-выбор блоков на экране, настройка поведения и запись YAML.',
    blocks: [
      { type: 'p', text: 'Сайт остаётся полностью чистым (`@cueline/vite` не встраивает интерфейс на страницу). Отдельное расширение Manifest V3 (`packages/devtools-extension/dist`) открывается либо через **боковую панель Chrome (Side Panel)** по клику на иконку в панели браузера, либо через **Chrome DevTools** (`F12` -> вкладка `Cueline` + сайдбар `Cueline` в `Elements` с `$0`).' },
      { type: 'list', items: [
        'Нажмите «Выбрать элемент» или «Выбрать несколько», кликните по одному или нескольким блокам прямо на странице — все выделенные блоки подсвечиваются с номерами.',
        'Настраивайте положение окна (`Сверху`, `Снизу`, `Слева`, `Справа`, `Авто`, `По центру`), отключайте клики на странице (`allowInteraction: false`), блокируйте скролл при активном окне (`lockScroll: true`) и включайте автопереход по клику/вводу.',
        'Оформляйте текст панелью Markdown и добавляйте картинки, GIF или видео (`Сверху`/`Снизу`, `Заполнить`/`Целиком`, макс. высота, кнопки паузы и повтора для GIF/видео, увеличение по клику).',
        'Нажимайте «Следующий шаг» для быстрого создания цепочки и «Сохранить в конфиг», чтобы записать YAML/JSON в `src/cueline.config.yaml` и загрузить медиа в `public/cueline/` через `@cueline/vite`.',
      ] },
      { type: 'code', language: 'sh', text: '# Подключение расширения Cueline Studio:\n# 1. Выполните pnpm build\n# 2. Откройте chrome://extensions -> Режим разработчика -> Загрузить распакованное\n# 3. Выберите папку packages/devtools-extension/dist' },
    ],
  },
  {
    id: 'api-limitations',
    title: 'Режимы, кастомные настройки и API',
    summary: 'Туры, контекстный подсказчик coach, пульсирующие маячки beacons, lockScroll, управление медиа и методы ядра.',
    blocks: [
      { type: 'list', items: [
        '`mode: tour` — пошаговый тур со спотлайтом (`advanceOn: { event: "click" }` автоматически переключает шаг при действии игрока).',
        '`mode: coach` — неблокирующая контекстная подсказка без затемнения экрана (`backdrop: false`, `ringPulse: true`, `showClose: true`).',
        '`mode: beacons` — пульсирующие интерактивные метки на элементах стола и интерфейса (`beaconPosition`).',
        '`lockScroll: true` — отключает скролл страницы (`overflow: hidden`, колесо мыши, тач и клавиши), пока активно окно подсказки.',
        '`media` — поддерживает `image`, `gif` и `video` с настройками `position: top | bottom`, `fit: cover | contain`, `maxHeight`, `controls` (пауза/повтор) и `expandable` (увеличение по клику).',
        '`register(config)` — принимает одиночный `TourConfig`, массив или единый общий конфиг `cueline.config.yaml`.',
        '`configure(options)` — обновляет `style`, `theme`, `defaults`, `labels`, `locale` и `context` на лету.',
        '`start(id, { onlyNew, stepIndex })`, `preview(config, stepIndex)`, `next()`, `previous()`, `goToStep(index)`, `skip()`, `stop()`.',
        '`getProgress(id)`, `resetProgress(id?)` — чтение и сброс прогресса туров.',
      ] },
    ],
  },
];

export const docsCopy: Record<Locale, DocSection[]> = { en, ru };
