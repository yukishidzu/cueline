export type Locale = 'en' | 'ru';

const en = {
  pageTitle: 'Cueline Playground',
  homeAria: 'Cueline playground home',
  language: 'Language',
  role: 'Current role',
  roles: {
    admin: 'Admin',
    member: 'Member',
  },
  eyebrow: 'CONFIG-DRIVEN UI TOURS',
  headline: ['Explain the interface.', 'Keep the implementation yours.'],
  intro: 'Four YAML tours, live UI tokens, multi-target spotlights, role conditions, and no runtime schema validation.',
  start: 'Start tour',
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
  labTitle: 'Explore every tour state',
  labIntro: 'Launch a scenario and compare placement, animation, fallbacks, media, and interaction rules.',
  labNote: 'Role and viewport conditions are evaluated live. Resize the window to see mobile docking.',
  launch: 'Launch',
  reset: 'Reset progress',
  resetDone: 'Progress cleared',
  lateTitle: 'Late target',
  lateText: 'Mounted after the step starts.',
  zones: [
    { title: 'Activation', value: '68%', text: 'New workspaces reaching first value.' },
    { title: 'Retention', value: '42%', text: 'Teams active after 30 days.' },
    { title: 'Expansion', value: '18%', text: 'Accounts adding a second team.' },
  ],
  scenarios: [
    { title: 'Three-zone spotlight', text: 'Highlight three metric cards at once and inspect primary-target placement.' },
    { title: 'Explicit placement', text: 'Force placement: right instead of automatic free-space search.' },
    { title: 'Late target', text: 'Mount the target after the step starts and watch waitForTargetMs.' },
    { title: 'Missing target', text: 'Fall back to a centered card without any spotlight.' },
    { title: 'Media card', text: 'Show an image with a fixed aspect ratio inside the tour card.' },
    { title: 'Interactive step', text: 'Allow typing and clicks only inside the spotlight; close on backdrop.' },
  ],
};

const ru: typeof en = {
  pageTitle: 'Песочница Cueline',
  homeAria: 'Главная страница песочницы Cueline',
  language: 'Язык',
  role: 'Текущая роль',
  roles: {
    admin: 'Администратор',
    member: 'Участник',
  },
  eyebrow: 'ИНТЕРФЕЙСНЫЕ ТУРЫ ИЗ КОНФИГА',
  headline: ['Объясняйте интерфейс.', 'Реализация остаётся вашей.'],
  intro: 'Четыре YAML-тура, живые UI-токены, мульти-спотлайт, условия ролей и никакой валидации схемы в рантайме.',
  start: 'Запустить тур',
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
  labTitle: 'Посмотрите все состояния туров',
  labIntro: 'Запускайте сценарии и сравнивайте позиционирование, анимации, фолбэки, медиа и правила интерактивности.',
  labNote: 'Условия роли и вьюпорта проверяются на лету. Измените размер окна, чтобы увидеть мобильный dock.',
  launch: 'Запустить',
  reset: 'Сбросить прогресс',
  resetDone: 'Прогресс сброшен',
  lateTitle: 'Поздняя цель',
  lateText: 'Смонтирована уже после старта шага.',
  zones: [
    { title: 'Активация', value: '68%', text: 'Новые пространства, дошедшие до первой ценности.' },
    { title: 'Удержание', value: '42%', text: 'Команды, активные через 30 дней.' },
    { title: 'Расширение', value: '18%', text: 'Аккаунты, добавившие вторую команду.' },
  ],
  scenarios: [
    { title: 'Мульти-спотлайт из трёх зон', text: 'Подсветите три метрики одновременно и проверьте логику primary-цели.' },
    { title: 'Позиция справа', text: 'Принудительно задайте placement: right вместо авто-поиска места.' },
    { title: 'Поздняя цель', text: 'Смонтируйте цель после старта шага и посмотрите на waitForTargetMs.' },
    { title: 'Пропавшая цель', text: 'Покажите центрированную карточку без спотлайта.' },
    { title: 'Медиа', text: 'Покажите изображение с фиксированным соотношением сторон внутри карточки.' },
    { title: 'Интерактивный шаг', text: 'Разрешите ввод и клики только внутри спотлайта; закрытие по фону.' },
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
  'tour.welcome.done.title': 'Ready to explore',
  'tour.welcome.done.body':
    'Press {{btn:Start tour|primary}} whenever you want to see this again.',
  'tour.workspace.support.title': 'Live UI samples',
  'tour.workspace.support.body':
    "Open support with {{icon-of:[data-cueline='support']}}.\nThe {{el:[data-cueline='send']}} token samples the real button styles.",
  'tour.workspace.admin.title': 'Admin release report',
  'tour.workspace.admin.body':
    'Open the status chip to review delivery metrics.\nThis step is shown only to **admins** and was added in version 2.',
  'tour.workspace.member.title': 'Member shortcuts',
  'tour.workspace.member.body':
    'Use {{kbd:Ctrl+Enter}} to send an update.\nThis step is shown only to **members** and was added in version 2.',
  'tour.interactive.title': 'Try the real interface',
  'tour.interactive.body':
    'Type in the composer and press {{btn:Send update|primary}}.\nClicks outside the highlighted area close the tour.',
  'tour.state.zones.title': 'Three independent regions',
  'tour.state.zones.body':
    'Cueline can highlight several targets at once.\n- Each region keeps its own padding\n- The primary region drives placement\n- The mask morphs between steps',
  'tour.state.right.title': 'Explicit placement',
  'tour.state.right.body':
    'This card opens on the **right** of the target.\nOn narrow screens it docks to the bottom instead.',
  'tour.state.late.title': 'Waiting for a late target',
  'tour.state.late.body':
    'This card did not exist when the step started.\n`waitForTargetMs` waited for it to mount.',
  'tour.state.missing.title': 'Missing target fallback',
  'tour.state.missing.body':
    'The selector does not exist, so `missingTarget: center` renders this card without a spotlight.',
  'tour.state.media.title': 'Media and aspect ratio',
  'tour.state.media.body':
    'Images and video use the same safe URL allowlist.\nThis preview keeps a **16/9** ratio.',
  'tour.state.media.alt': 'Cueline analytics preview',
};

const tourRu: typeof tourEn = {
  'tour.welcome.board.title': 'Ваша доска проекта',
  'tour.welcome.board.body':
    'Держите все движущиеся части в поле зрения. Используйте {{kbd:←}} и {{kbd:→}}, чтобы переходить по туру.\nЭтот текст поддерживает **жирный**, `код` и безопасные ссылки.',
  'tour.welcome.activity.title': 'Несколько целей — одна история',
  'tour.welcome.activity.body':
    'Подсвечивайте независимые области одновременно.\n- Следите за активностью\n- Объясняйте прогресс\n- Не перекрывайте карточку',
  'tour.welcome.done.title': 'Можно исследовать',
  'tour.welcome.done.body':
    'Нажмите {{btn:Запустить тур|primary}}, когда захотите увидеть это снова.',
  'tour.workspace.support.title': 'Живые образцы UI',
  'tour.workspace.support.body':
    "Откройте поддержку кнопкой {{icon-of:[data-cueline='support']}}.\nТокен {{el:[data-cueline='send']}} снимает стили реальной кнопки.",
  'tour.workspace.admin.title': 'Отчёт для администратора',
  'tour.workspace.admin.body':
    'Откройте статус, чтобы посмотреть метрики релиза.\nЭтот шаг показывается только **администраторам** и добавлен во второй версии.',
  'tour.workspace.member.title': 'Горячие клавиши участника',
  'tour.workspace.member.body':
    'Нажмите {{kbd:Ctrl+Enter}}, чтобы отправить обновление.\nЭтот шаг показывается только **участникам** и добавлен во второй версии.',
  'tour.interactive.title': 'Попробуйте настоящий интерфейс',
  'tour.interactive.body':
    'Введите текст в поле и нажмите {{btn:Отправить|primary}}.\nКлик вне подсвеченной области закрывает тур.',
  'tour.state.zones.title': 'Три независимые области',
  'tour.state.zones.body':
    'Cueline умеет подсвечивать несколько целей сразу.\n- У каждой области свой отступ\n- Primary-область задаёт позиционирование\n- Маска морфится между шагами',
  'tour.state.right.title': 'Явное позиционирование',
  'tour.state.right.body':
    'Эта карточка открывается **справа** от цели.\nНа узких экранах она пристыковывается снизу.',
  'tour.state.late.title': 'Ожидание поздней цели',
  'tour.state.late.body':
    'Этой карточки не было в момент старта шага.\n`waitForTargetMs` дождался её появления.',
  'tour.state.missing.title': 'Фолбэк при пропавшей цели',
  'tour.state.missing.body':
    'Селектор не существует, поэтому `missingTarget: center` показывает карточку без спотлайта.',
  'tour.state.media.title': 'Медиа и соотношение сторон',
  'tour.state.media.body':
    'Изображения и видео используют один безопасный allowlist URL.\nЭто превью сохраняет пропорцию **16/9**.',
  'tour.state.media.alt': 'Превью аналитики Cueline',
};

export const tourCopy: Record<Locale, Record<string, string>> = { en: tourEn, ru: tourRu };

export function translateTour(value: string, locale: Locale): string {
  if (!value.startsWith('$t:')) return value;
  return tourCopy[locale][value.slice(3)] ?? value;
}
