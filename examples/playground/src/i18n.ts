export type Locale = 'en' | 'ru';

const en = {
  pageTitle: 'Cueline Playground',
  homeAria: 'Cueline playground home',
  language: 'Language',
  role: 'Current role',
  roles: {
    host: 'Host',
    operative: 'Operative',
  },
  eyebrow: 'CONFIG-DRIVEN UI TOURS',
  headline: ['Explain the interface.', 'Keep the implementation yours.'],
  intro: 'Two YAML tours, live UI tokens, multi-target spotlights, and no runtime schema validation.',
  start: 'Start tour',
  previewHost: 'Preview host update',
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
    'Host context applied',
    'Version checked',
    'Tour completed',
  ],
  activityStatus: 'Ready',
  composerPlaceholder: 'Write a project update…',
  send: 'Send update',
  shortcutsTitle: 'Keyboard friendly',
  shortcutsBody: 'Use arrow keys to navigate and Escape to dismiss.',
  chatAria: 'Open chat',
};

const ru: typeof en = {
  pageTitle: 'Песочница Cueline',
  homeAria: 'Главная страница песочницы Cueline',
  language: 'Язык',
  role: 'Текущая роль',
  roles: {
    host: 'Ведущий',
    operative: 'Оперативник',
  },
  eyebrow: 'ИНТЕРФЕЙСНЫЕ ТУРЫ ИЗ КОНФИГА',
  headline: ['Объясняйте интерфейс.', 'Реализация остаётся вашей.'],
  intro: 'Два YAML-тура, живые UI-токены, мульти-спотлайт и никакой валидации схемы в рантайме.',
  start: 'Запустить тур',
  previewHost: 'Показать обновление для хоста',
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
    'Контекст хоста применён',
    'Версия проверена',
    'Тур завершён',
  ],
  activityStatus: 'Готово',
  composerPlaceholder: 'Напишите обновление проекта…',
  send: 'Отправить',
  shortcutsTitle: 'Управление с клавиатуры',
  shortcutsBody: 'Стрелки — навигация, Escape — закрыть.',
  chatAria: 'Открыть чат',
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
  'tour.host.chat.title': 'Live UI samples',
  'tour.host.chat.body':
    "Open the conversation with {{icon-of:[data-cueline='chat']}}.\nThe {{el:[data-cueline='send']}} token samples the real button styles.",
  'tour.host.shortcuts.title': 'Host-only shortcuts',
  'tour.host.shortcuts.body':
    'Press {{kbd:Ctrl+Enter}} to send a message.\nAdd a {{badge:NEW}} badge or a {{link:safe anchor|#rules}} without writing HTML.',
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
  'tour.host.chat.title': 'Живые образцы UI',
  'tour.host.chat.body':
    "Откройте переписку кнопкой {{icon-of:[data-cueline='chat']}}.\nТокен {{el:[data-cueline='send']}} снимает стили реальной кнопки.",
  'tour.host.shortcuts.title': 'Горячие клавиши хоста',
  'tour.host.shortcuts.body':
    'Нажмите {{kbd:Ctrl+Enter}}, чтобы отправить сообщение.\nДобавьте {{badge:NEW}} или {{link:безопасный якорь|#rules}} без HTML.',
};

export const tourCopy: Record<Locale, Record<string, string>> = { en: tourEn, ru: tourRu };

export function translateTour(value: string, locale: Locale): string {
  if (!value.startsWith('$t:')) return value;
  return tourCopy[locale][value.slice(3)] ?? value;
}
