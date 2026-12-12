export type Locale = 'en' | 'ru';

const en = {
  pageTitle: 'Cueline Playground',
  homeAria: 'Cueline playground home',
  tabPlayground: 'Playground',
  tabDocs: 'Documentation',
  docsTitle: 'Cueline Wiki',
  docsSearch: 'Search documentation…',
  docsWiki: 'DOCUMENTATION',
  docsFooter: 'Cueline 0.1 alpha · MIT · Config-driven tours and spotlight',
  docsNoResults: 'No pages match this search.',
  language: 'Language',
  role: 'Current role',
  roles: {
    admin: 'Admin',
    member: 'Member',
  },
  eyebrow: 'CONFIG-DRIVEN UI TOURS',
  headline: ['Explain the interface.', 'Keep the implementation yours.'],
  intro: 'One six-step product tour, seven focused scenarios, live UI tokens, role conditions, and no runtime schema validation.',
  start: 'Start full tour',
  whatsNew: "What's new",
  interactive: 'Interactive tour',
  workspace: 'WORKSPACE',
  boardTitle: 'Release checklist',
  ready: '4 of 6 ready',
  cards: [
    { title: 'Describe', text: 'Store readable YAML next to the feature.' },
    { title: 'Validate', text: 'Catch missing fields before the build completes.' },
    { title: 'Guide', text: 'Render an accessible tour with the lightweight core.' },
  ],
  activityTitle: 'Nested scroll activity',
  activities: [
    'Schema compiled',
    'Spotlight measured',
    'Safe text rendered',
    'Context applied',
    'Version checked',
    'Tour completed',
  ],
  activityStatus: 'Ready',
  composerPlaceholder: 'Write a project update…',
  send: 'Send update',
  shortcutsTitle: 'Keyboard friendly',
  shortcutsBody: 'Use arrow keys to navigate and Escape to dismiss.',
  supportAria: 'Open support',
  labEyebrow: 'STATE LAB',
  labTitle: 'Seven focused scenarios',
  labIntro: 'Every card launches its own complete mini-tour and plays in this section, with the same core runtime as the full product tour.',
  labNote: 'Role and viewport conditions are evaluated live. Resize the window to see mobile docking; reset progress to replay versioned updates.',
  fullTour: 'Run full tour',
  launch: 'Launch scenario',
  reset: 'Reset progress',
  resetDone: 'Progress cleared',
  lateTitle: 'Late target',
  lateText: 'Mounted after the step starts.',
  labInteractiveTitle: 'Interactive zone',
  labInteractiveText: 'Type and click the real controls. Only the spotlight stays interactive.',
  labInputPlaceholder: 'Type a test note…',
  labAction: 'Run check',
  labActionDone: 'Checked',
  labPlacementTitle: 'Placement anchor',
  labPlacementText: 'The placement scenario pins the card to each side of this block.',
  zones: [
    { title: 'Activation', value: '68%', text: 'New workspaces reaching first value.' },
    { title: 'Retention', value: '42%', text: 'Teams active after 30 days.' },
    { title: 'Expansion', value: '18%', text: 'Accounts adding a second team.' },
  ],
  scenarios: [
    { tag: 'MULTI-TARGET', meta: '2 steps', title: 'Three regions, then one', text: 'Watch the mask morph from three cutouts to a single primary target.' },
    { tag: 'LAYOUT', meta: '5 steps', title: 'Auto and four sides', text: 'Compare automatic free space with explicit top, bottom, left, and right placement.' },
    { tag: 'ASYNC', meta: '2 steps', title: 'Late target', text: 'Mount the target after the step starts and wait for it with waitForTargetMs.' },
    { tag: 'FALLBACK', meta: '3 steps', title: 'Skip, center, recover', text: 'See a skipped step, a centered fallback, and a return to real targeting.' },
    { tag: 'MEDIA', meta: '2 steps', title: 'Aspect ratio', text: 'Switch the same safe image between 16/9 and 1/1 layouts.' },
    { tag: 'INPUT', meta: '2 steps', title: 'Interactive spotlight', text: 'Type into a field and click a real button while everything else stays blocked.' },
    { tag: 'FIXED', meta: '2 steps', title: 'Floating and draggable', text: 'Pin the card above the flow, drag it anywhere, and allow overlap as a fallback.' },
  ],
};

const ru: typeof en = {
  pageTitle: 'Песочница Cueline',
  homeAria: 'Главная страница песочницы Cueline',
  tabPlayground: 'Песочница',
  tabDocs: 'Документация',
  docsTitle: 'Вики Cueline',
  docsSearch: 'Поиск по документации…',
  docsWiki: 'ДОКУМЕНТАЦИЯ',
  docsFooter: 'Cueline 0.1 alpha · MIT · Туры и спотлайт из конфига',
  docsNoResults: 'По этому запросу страниц нет.',
  language: 'Язык',
  role: 'Текущая роль',
  roles: {
    admin: 'Администратор',
    member: 'Участник',
  },
  eyebrow: 'ИНТЕРФЕЙСНЫЕ ТУРЫ ИЗ КОНФИГА',
  headline: ['Объясняйте интерфейс.', 'Реализация остаётся вашей.'],
  intro: 'Один тур из шести шагов, семь сфокусированных сценариев, живые UI-токены, условия ролей и никакой валидации схемы в рантайме.',
  start: 'Запустить полный тур',
  whatsNew: 'Что нового',
  interactive: 'Интерактивный тур',
  workspace: 'РАБОЧЕЕ ПРОСТРАНСТВО',
  boardTitle: 'Чек-лист релиза',
  ready: '4 из 6 готово',
  cards: [
    { title: 'Опишите', text: 'Храните читаемый YAML рядом с фичей.' },
    { title: 'Проверьте', text: 'Ловите пропущенные поля до окончания сборки.' },
    { title: 'Проведите', text: 'Покажите доступный тур на лёгком ядре.' },
  ],
  activityTitle: 'Активность с вложенным скроллом',
  activities: [
    'Схема собрана',
    'Спотлайт измерен',
    'Безопасный текст отрисован',
    'Контекст применён',
    'Версия проверена',
    'Тур завершён',
  ],
  activityStatus: 'Готово',
  composerPlaceholder: 'Напишите обновление проекта…',
  send: 'Отправить',
  shortcutsTitle: 'Управление с клавиатуры',
  shortcutsBody: 'Стрелки — навигация, Escape — закрыть.',
  supportAria: 'Открыть поддержку',
  labEyebrow: 'ЛАБОРАТОРИЯ СОСТОЯНИЙ',
  labTitle: 'Семь сфокусированных сценариев',
  labIntro: 'Каждая карточка запускает собственный полный мини-тур и проигрывает его прямо в этом разделе на том же ядре, что и основной тур.',
  labNote: 'Условия роли и вьюпорта проверяются на лету. Измените размер окна, чтобы увидеть мобильный dock; сбросьте прогресс, чтобы повторить версионные обновления.',
  fullTour: 'Запустить полный тур',
  launch: 'Запустить сценарий',
  reset: 'Сбросить прогресс',
  resetDone: 'Прогресс сброшен',
  lateTitle: 'Поздняя цель',
  lateText: 'Смонтирована уже после старта шага.',
  labInteractiveTitle: 'Интерактивная зона',
  labInteractiveText: 'Вводите текст и нажимайте реальные кнопки. Интерактивен только спотлайт.',
  labInputPlaceholder: 'Введите тестовую заметку…',
  labAction: 'Проверить',
  labActionDone: 'Проверено',
  labPlacementTitle: 'Якорь позиционирования',
  labPlacementText: 'Сценарий позиционирования закрепляет карточку с каждой стороны этого блока.',
  zones: [
    { title: 'Активация', value: '68%', text: 'Новые пространства, дошедшие до первой ценности.' },
    { title: 'Удержание', value: '42%', text: 'Команды, активные через 30 дней.' },
    { title: 'Расширение', value: '18%', text: 'Аккаунты, добавившие вторую команду.' },
  ],
  scenarios: [
    { tag: 'МУЛЬТИ-ЦЕЛЬ', meta: '2 шага', title: 'Три области, затем одна', text: 'Посмотрите, как маска морфится из трёх вырезов в одну primary-цель.' },
    { tag: 'РАСКЛАДКА', meta: '5 шагов', title: 'Авто и четыре стороны', text: 'Сравните авто-поиск свободного места с явными top, bottom, left и right.' },
    { tag: 'АСИНХРОННОСТЬ', meta: '2 шага', title: 'Поздняя цель', text: 'Смонтируйте цель после старта шага и дождитесь её через waitForTargetMs.' },
    { tag: 'ФОЛБЭК', meta: '3 шага', title: 'Пропуск, центр, возврат', text: 'Увидьте пропущенный шаг, центрированный фолбэк и возврат к реальной цели.' },
    { tag: 'МЕДИА', meta: '2 шага', title: 'Соотношение сторон', text: 'Переключите одно безопасное изображение между 16/9 и 1/1.' },
    { tag: 'ВВОД', meta: '2 шага', title: 'Интерактивный спотлайт', text: 'Введите текст и нажмите реальную кнопку, пока остальная страница заблокирована.' },
    { tag: 'FIXED', meta: '2 шага', title: 'Фиксация и перетаскивание', text: 'Закрепите карточку над потоком, перетащите её в любое место и разрешите перекрытие как фолбэк.' },
  ],
};

export const uiCopy: Record<Locale, typeof en> = { en, ru };

const tourEn: Record<string, string> = {
  'tour.welcome.board.title': 'Your project board',
  'tour.welcome.board.body':
    'Keep every moving part in view. Use {{kbd:←}} and {{kbd:→}} to move through this tour.\nThis copy supports **bold text**, `inline code`, and safe links.',
  'tour.welcome.activity.title': 'Multiple targets, one story',
  'tour.welcome.activity.body':
    'Highlight independent regions at once.\n- Track activity\n- Explain progress\n- Keep the card out of the way',
  'tour.welcome.zones.title': 'Three metric zones',
  'tour.welcome.zones.body':
    'One step can highlight several independent regions.\nThe **Activation** card is primary, so it drives placement and scrolling.',
  'tour.welcome.media.title': 'Media inside the card',
  'tour.welcome.media.body':
    'Images and video share the safe URL allowlist.\nThis preview keeps a **16/9** ratio.',
  'tour.welcome.interactive.title': 'The real interface stays usable',
  'tour.welcome.interactive.body':
    'Type into this field or press the button.\nOnly the spotlight is interactive; the rest of the page stays blocked.',
  'tour.welcome.lab.title': 'Continue in the state lab',
  'tour.welcome.lab.body':
    'Every card below runs a complete mini-tour: late targets, fallbacks, media, placement, and interaction.\nUse **Reset progress** to replay versioned updates.',
  'tour.workspace.support.title': 'Live UI samples',
  'tour.workspace.support.body':
    "Open support with {{icon-of:[data-cueline='support']}}.\nThe {{el:[data-cueline='send']}} token samples the real button styles.",
  'tour.workspace.admin.title': 'Admin release report',
  'tour.workspace.admin.body':
    'Open the status chip to review delivery metrics.\nThis step is shown only to **admins** and was added in version 2.',
  'tour.workspace.member.title': 'Member shortcuts',
  'tour.workspace.member.body':
    'Use {{kbd:Ctrl+Enter}} to send an update.\nThis step is shown only to **members** and was added in version 2.',
  'tour.media.alt': 'Cueline analytics preview',
  'tour.scenario.multi.all.title': 'Start with three regions',
  'tour.scenario.multi.all.body':
    'The mask tracks all three metrics at once.\n- Activation is primary\n- Retention and Expansion keep their own padding\n- The popover searches free space around the group',
  'tour.scenario.multi.one.title': 'Collapse to one region',
  'tour.scenario.multi.one.body':
    'The same tour morphs from three cutouts to one without rebuilding the page.',
  'tour.scenario.placement.auto.title': 'Automatic placement',
  'tour.scenario.placement.auto.body':
    'Free-space search picks a clean side around the anchor.\nNo target is covered by the card.',
  'tour.scenario.placement.right.title': 'Forced right',
  'tour.scenario.placement.right.body':
    'The config demands `placement: right`.\nThe card stays outside the anchor rectangle.',
  'tour.scenario.placement.left.title': 'Forced left',
  'tour.scenario.placement.left.body':
    '`placement: left` pins the card to the other side of the same anchor.',
  'tour.scenario.placement.top.title': 'Forced top',
  'tour.scenario.placement.top.body':
    '`placement: top` uses the space above the anchor.\nThe spotlight stays fully visible.',
  'tour.scenario.placement.bottom.title': 'Forced bottom',
  'tour.scenario.placement.bottom.body':
    '`placement: bottom` uses the space below.\nIf that side has no room, the engine docks instead of covering the target.',
  'tour.scenario.late.wait.title': 'Waiting for a late target',
  'tour.scenario.late.wait.body':
    'The target mounts after the step starts.\n`waitForTargetMs` keeps the step pending until it appears, then the mask and card are revealed.',
  'tour.scenario.late.join.title': 'The late target joins the spotlight',
  'tour.scenario.late.join.body':
    'The late card and the Activation metric now share one step, with the late target as primary.',
  'tour.scenario.fallback.skip.title': 'Skipped silently',
  'tour.scenario.fallback.skip.body':
    'This step points at a selector that does not exist and uses `missingTarget: skip`.',
  'tour.scenario.fallback.center.title': 'Centered fallback',
  'tour.scenario.fallback.center.body':
    'The skipped step never showed a card.\nThis one uses `missingTarget: center`, so it appears without a spotlight.',
  'tour.scenario.fallback.recovery.title': 'Back to a real target',
  'tour.scenario.fallback.recovery.body':
    'Normal targeting resumes on the Expansion metric.',
  'tour.scenario.media.wide.title': '16/9 media',
  'tour.scenario.media.wide.body':
    'The image shares the safe URL allowlist and keeps a fixed aspect ratio.',
  'tour.scenario.media.square.title': '1/1 media',
  'tour.scenario.media.square.body':
    'Aspect ratio is configuration, not CSS inside the host application.',
  'tour.scenario.interactive.input.title': 'Type inside the spotlight',
  'tour.scenario.interactive.input.body':
    'Input is allowed here.\nClicks outside the highlighted field or this card close the tour.',
  'tour.scenario.interactive.action.title': 'Click the real button',
  'tour.scenario.interactive.action.body':
    'The actual button receives the click.\nOnly the spotlight remains interactive.',
  'tour.scenario.floating.pinned.title': 'Pinned above the flow',
  'tour.scenario.floating.pinned.body':
    'This card ignores target placement and sits in a fixed viewport corner.\nDrag it anywhere on screen. This is opt-in through `floating: true`, `floatingPosition`, and `draggable: true`.',
  'tour.scenario.floating.overlay.title': 'Overlap when nothing fits',
  'tour.scenario.floating.overlay.body':
    '`placement: center` with `overlap: allow` keeps the card over the area.\nEvery option can be set globally, per tour, or per step.',
  'tour.tabletop.arena.title': 'Welcome to the Tabletop Arena',
  'tour.tabletop.arena.body':
    'This interactive tutorial runs from `src/cueline.config.yaml` with the **tabletop** style preset, progress bar, and pulsing gold ring.',
  'tour.tabletop.dice.title': 'Roll the Dice Cup',
  'tour.tabletop.dice.body':
    'Click the highlighted **Roll 2d6** button right now!\nThanks to `advanceOn: { event: click }`, rolling the dice advances the tutorial automatically.',
  'tour.tabletop.hand.title': 'Play a Card Using Mana',
  'tour.tabletop.hand.body':
    'Multi-spotlight highlights your **Hand** and **Mana Crystals** together.\nClick any `.tabletop-card` in your hand to play it onto the battlefield.',
  'tour.tabletop.end.title': 'Finish Your Turn',
  'tour.tabletop.end.body':
    'Click **End Turn →** to complete the round and finish the onboarding!',
  'tour.tabletop.beacon.deck.title': 'Draw Deck',
  'tour.tabletop.beacon.deck.body':
    'Click the deck to draw up to 5 cards into your hand.',
  'tour.tabletop.beacon.mana.title': 'Mana Crystal Pool',
  'tour.tabletop.beacon.mana.body':
    'Refills to **3 💎** every round. Rolling **8+** on 2d6 grants +1 bonus mana!',
  'tour.tabletop.beacon.dice.title': '2d6 Fate Dice',
  'tour.tabletop.beacon.dice.body':
    'Roll at any time during your Action Phase to test your luck.',
  'tour.tabletop.beacon.hand.title': 'Player Hand',
  'tour.tabletop.beacon.hand.body':
    'Click any card to deploy creatures, shields, or spells onto the table.',
  'tour.tabletop.coach.title': 'Ready to pass the turn?',
  'tour.tabletop.coach.body':
    '`mode: coach` renders a non-blocking contextual hint without darkening the game board. You can keep playing freely!',
};

const tourRu: typeof tourEn = {
  'tour.welcome.board.title': 'Ваша доска проекта',
  'tour.welcome.board.body':
    'Держите все движущиеся части в поле зрения. Используйте {{kbd:←}} и {{kbd:→}}, чтобы переходить по туру.\nЭтот текст поддерживает **жирный**, `код` и безопасные ссылки.',
  'tour.welcome.activity.title': 'Несколько целей — одна история',
  'tour.welcome.activity.body':
    'Подсвечивайте независимые области одновременно.\n- Следите за активностью\n- Объясняйте прогресс\n- Не перекрывайте карточку',
  'tour.welcome.zones.title': 'Три метрические зоны',
  'tour.welcome.zones.body':
    'Один шаг может подсветить несколько независимых областей.\nКарточка **Активация** выбрана primary, поэтому она задаёт позиционирование и скролл.',
  'tour.welcome.media.title': 'Медиа внутри карточки',
  'tour.welcome.media.body':
    'Изображения и видео используют общий безопасный allowlist URL.\nЭто превью сохраняет пропорцию **16/9**.',
  'tour.welcome.interactive.title': 'Реальный интерфейс остаётся доступным',
  'tour.welcome.interactive.body':
    'Введите текст в это поле или нажмите кнопку.\nИнтерактивен только спотлайт; остальная страница остаётся заблокированной.',
  'tour.welcome.lab.title': 'Продолжите в лаборатории состояний',
  'tour.welcome.lab.body':
    'Каждая карточка ниже запускает полный мини-тур: поздние цели, фолбэки, медиа, позиционирование и интерактивность.\nНажмите **Сбросить прогресс**, чтобы повторить версионные обновления.',
  'tour.workspace.support.title': 'Живые образцы UI',
  'tour.workspace.support.body':
    "Откройте поддержку кнопкой {{icon-of:[data-cueline='support']}}.\nТокен {{el:[data-cueline='send']}} снимает стили реальной кнопки.",
  'tour.workspace.admin.title': 'Отчёт для администратора',
  'tour.workspace.admin.body':
    'Откройте статус, чтобы посмотреть метрики релиза.\nЭтот шаг показывается только **администраторам** и добавлен во второй версии.',
  'tour.workspace.member.title': 'Горячие клавиши участника',
  'tour.workspace.member.body':
    'Нажмите {{kbd:Ctrl+Enter}}, чтобы отправить обновление.\nЭтот шаг показывается только **участникам** и добавлен во второй версии.',
  'tour.media.alt': 'Превью аналитики Cueline',
  'tour.scenario.multi.all.title': 'Начните с трёх областей',
  'tour.scenario.multi.all.body':
    'Маска отслеживает все три метрики одновременно.\n- Активация выбрана primary\n- Удержание и Расширение сохраняют свои отступы\n- Поповер ищет свободное место вокруг группы',
  'tour.scenario.multi.one.title': 'Свернитесь до одной области',
  'tour.scenario.multi.one.body':
    'Тот же тур морфит из трёх вырезов в один, не перестраивая страницу.',
  'tour.scenario.placement.auto.title': 'Автоматическое позиционирование',
  'tour.scenario.placement.auto.body':
    'Поиск свободного места выбирает чистую сторону вокруг якоря.\nНи одна цель не перекрывается карточкой.',
  'tour.scenario.placement.right.title': 'Принудительно справа',
  'tour.scenario.placement.right.body':
    'Конфиг требует `placement: right`.\nКарточка остаётся снаружи прямоугольника якоря.',
  'tour.scenario.placement.left.title': 'Принудительно слева',
  'tour.scenario.placement.left.body':
    '`placement: left` закрепляет карточку с другой стороны того же якоря.',
  'tour.scenario.placement.top.title': 'Принудительно сверху',
  'tour.scenario.placement.top.body':
    '`placement: top` использует место над якорем.\nСпотлайт остаётся полностью видимым.',
  'tour.scenario.placement.bottom.title': 'Принудительно снизу',
  'tour.scenario.placement.bottom.body':
    '`placement: bottom` использует место под якорем.\nЕсли места нет, движок уходит в dock, а не перекрывает цель.',
  'tour.scenario.late.wait.title': 'Ожидание поздней цели',
  'tour.scenario.late.wait.body':
    'Цель монтируется после старта шага.\n`waitForTargetMs` держит шаг в ожидании, а затем показывает маску и карточку.',
  'tour.scenario.late.join.title': 'Поздняя цель входит в спотлайт',
  'tour.scenario.late.join.body':
    'Поздняя карточка и метрика Активации теперь в одном шаге, а поздняя цель выбрана primary.',
  'tour.scenario.fallback.skip.title': 'Пропуск без шума',
  'tour.scenario.fallback.skip.body':
    'Этот шаг указывает на несуществующий селектор и использует `missingTarget: skip`.',
  'tour.scenario.fallback.center.title': 'Центрированный фолбэк',
  'tour.scenario.fallback.center.body':
    'Пропущенный шаг не показал карточку.\nЭтот использует `missingTarget: center` и появляется без спотлайта.',
  'tour.scenario.fallback.recovery.title': 'Возврат к реальной цели',
  'tour.scenario.fallback.recovery.body':
    'Обычное наведение возвращается на метрику Расширения.',
  'tour.scenario.media.wide.title': 'Медиа 16/9',
  'tour.scenario.media.wide.body':
    'Изображение использует безопасный allowlist и сохраняет фиксированное соотношение сторон.',
  'tour.scenario.media.square.title': 'Медиа 1/1',
  'tour.scenario.media.square.body':
    'Соотношение сторон — это конфигурация, а не CSS внутри приложения.',
  'tour.scenario.interactive.input.title': 'Ввод внутри спотлайта',
  'tour.scenario.interactive.input.body':
    'Ввод здесь разрешён.\nКлик вне подсвеченного поля или карточки закрывает тур.',
  'tour.scenario.interactive.action.title': 'Нажмите реальную кнопку',
  'tour.scenario.interactive.action.body':
    'Клик получает настоящая кнопка.\nИнтерактивен только спотлайт.',
  'tour.scenario.floating.pinned.title': 'Закреплена над потоком',
  'tour.scenario.floating.pinned.body':
    'Карточка игнорирует позиционирование у цели и стоит в фиксированном углу viewport.\nПеретащите её в любое место. Это опция `floating: true`, `floatingPosition` и `draggable: true`.',
  'tour.scenario.floating.overlay.title': 'Перекрытие, когда ничего не влезает',
  'tour.scenario.floating.overlay.body':
    '`placement: center` и `overlap: allow` оставляют карточку поверх области.\nЛюбую опцию можно задать глобально, на тур или на шаг.',
  'tour.tabletop.arena.title': 'Добро пожаловать за игровой стол',
  'tour.tabletop.arena.body':
    'Это обучение загружено из единого `src/cueline.config.yaml` с пресетом **tabletop**, полосой прогресса и пульсирующей золотой рамкой.',
  'tour.tabletop.dice.title': 'Бросьте кубики судьбы',
  'tour.tabletop.dice.body':
    'Нажмите прямо на подсвеченную кнопку **Бросить 2d6**!\nБлагодаря `advanceOn: { event: click }` тур автоматически перейдёт к следующему шагу.',
  'tour.tabletop.hand.title': 'Разыграйте карту за ману',
  'tour.tabletop.hand.body':
    'Мульти-спотлайт подсвечивает **руку игрока** и **пул маны** одновременно.\nКликните по любой карте `.tabletop-card`, чтобы выложить её на стол.',
  'tour.tabletop.end.title': 'Передайте ход',
  'tour.tabletop.end.body':
    'Нажмите **Завершить ход →**, чтобы закрыть раунд и завершить обучение!',
  'tour.tabletop.beacon.deck.title': 'Колода добора',
  'tour.tabletop.beacon.deck.body':
    'Нажмите на колоду, чтобы добрать карты в руку (до 5 карт).',
  'tour.tabletop.beacon.mana.title': 'Кристаллы маны',
  'tour.tabletop.beacon.mana.body':
    'Восстанавливаются до **3 💎** в начале раунда. Выпадение **8+** на кубиках даёт +1 бонусную ману!',
  'tour.tabletop.beacon.dice.title': 'Кубики 2d6',
  'tour.tabletop.beacon.dice.body':
    'Бросайте кубики в фазу действий, чтобы получить усиление.',
  'tour.tabletop.beacon.hand.title': 'Карты в руке',
  'tour.tabletop.beacon.hand.body':
    'Кликните по любой карте, чтобы разыграть существо, щит или заклинание на поле.',
  'tour.tabletop.coach.title': 'Все действия выполнены?',
  'tour.tabletop.coach.body':
    'Режим `mode: coach` показывает ненавязчивую контекстную подсказку без затемнения стола — партия не блокируется!',
};

export const tourCopy: Record<Locale, Record<string, string>> = { en: tourEn, ru: tourRu };

export function translateTour(value: string, locale: Locale): string {
  if (!value.startsWith('$t:')) return value;
  return tourCopy[locale][value.slice(3)] ?? value;
}
