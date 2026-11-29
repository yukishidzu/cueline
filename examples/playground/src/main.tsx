import { CuelineProvider, CuelineTrigger, useCueline } from '@cueline/react';
import { StrictMode, useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import '@cueline/core/style.css';
import './styles.css';
import hostTour from './host.cueline.yaml';
import { translateTour, uiCopy } from './i18n';
import type { Locale } from './i18n';
import welcomeTour from './welcome.cueline.yaml';

const tours = [welcomeTour, hostTour];

function LocaleControl({ value, onChange }: { value: Locale; onChange: (locale: Locale) => void }) {
  const cueline = useCueline();
  const copy = uiCopy[value];
  return (
    <label className="role-control">
      {copy.language}
      <select
        value={value}
        onChange={(event) => {
          const next = event.target.value as Locale;
          onChange(next);
          cueline.setLocale(next);
        }}
      >
        <option value="ru">Русский</option>
        <option value="en">English</option>
      </select>
    </label>
  );
}

function RoleControl({ locale }: { locale: Locale }) {
  const cueline = useCueline();
  const copy = uiCopy[locale];
  return (
    <label className="role-control">
      {copy.role}
      <select
        defaultValue="host"
        onChange={(event) => cueline.setContext({ role: event.target.value })}
      >
        <option value="host">{copy.roles.host}</option>
        <option value="operative">{copy.roles.operative}</option>
      </select>
    </label>
  );
}

function Playground() {
  const [locale, setLocale] = useState<Locale>('ru');
  const localeRef = useRef(locale);
  const copy = uiCopy[locale];

  useEffect(() => {
    document.documentElement.lang = locale;
    document.title = copy.pageTitle;
  }, [locale, copy.pageTitle]);

  const changeLocale = (next: Locale) => {
    localeRef.current = next;
    setLocale(next);
  };

  return (
    <CuelineProvider
      tours={tours}
      options={{
        locale,
        debug: true,
        devtools: true,
        context: { role: 'host' },
        contextSchema: [{ key: 'role', label: 'Role', values: ['host', 'operative'] }],
        resolveText: (value) => translateTour(value, localeRef.current),
      }}
    >
      <header className="topbar">
        <a className="brand" href="/" aria-label={copy.homeAria}>Cueline</a>
        <div className="topbar-controls">
          <LocaleControl value={locale} onChange={changeLocale} />
          <RoleControl locale={locale} />
        </div>
      </header>
      <main>
        <section className="hero">
          <p className="eyebrow">{copy.eyebrow}</p>
          <h1>{copy.headline[0]}<br />{copy.headline[1]}</h1>
          <p className="intro">{copy.intro}</p>
          <div className="actions">
            <CuelineTrigger className="primary-action" tour="welcome" data-cueline="new-tour">{copy.start}</CuelineTrigger>
            <CuelineTrigger className="secondary-action" tour="host-tools" onlyNew>{copy.previewHost}</CuelineTrigger>
          </div>
        </section>
        <section className="workspace" data-cueline="board">
          <div className="board-heading">
            <div>
              <p className="eyebrow">{copy.workspace}</p>
              <h2>{copy.boardTitle}</h2>
            </div>
            <span className="status" data-cueline="progress">{copy.ready}</span>
          </div>
          <div className="cards">
            {copy.cards.map((card, index) => (
              <article key={card.title}><span>{String(index + 1).padStart(2, '0')}</span><h3>{card.title}</h3><p>{card.text}</p></article>
            ))}
          </div>
          <div className="activity-panel" data-cueline="activity">
            <div className="panel-title">{copy.activityTitle}</div>
            <div className="scroll-area" tabIndex={0}>
              {copy.activities.map((entry, index) => (
                <div className="activity-row" key={entry}><span>{String(index + 1).padStart(2, '0')}</span>{entry}<span>{copy.activityStatus}</span></div>
              ))}
            </div>
          </div>
          <div className="composer" data-cueline="composer">
            <input aria-label={copy.composerPlaceholder} placeholder={copy.composerPlaceholder} />
            <button data-cueline="send">{copy.send}</button>
          </div>
        </section>
        <aside className="shortcuts" id="rules" data-cueline="shortcuts">
          <strong>{copy.shortcutsTitle}</strong>
          <span>{copy.shortcutsBody}</span>
        </aside>
      </main>
      <button className="chat-button" data-cueline="chat" aria-label={copy.chatAria}>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
          <path d="M21 11.5a8.4 8.4 0 0 1-9 8.4 9.7 9.7 0 0 1-4-.9L3 20l1.1-4.4A8.4 8.4 0 1 1 21 11.5Z" />
        </svg>
      </button>
    </CuelineProvider>
  );
}

createRoot(document.getElementById('root')!).render(<StrictMode><Playground /></StrictMode>);
