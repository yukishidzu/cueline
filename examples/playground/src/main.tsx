import { CuelineProvider, CuelineTrigger, useCueline } from '@cueline/react';
import { StrictMode, useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import '@cueline/core/style.css';
import './styles.css';
import commonConfig from './cueline.config.yaml';
import { Documentation } from './Documentation';
import { translateTour, uiCopy } from './i18n';
import type { Locale } from './i18n';
import scenarioFallback from './scenario-fallback.cueline.yaml';
import scenarioFloating from './scenario-floating.cueline.yaml';
import scenarioInteractive from './scenario-interactive.cueline.yaml';
import scenarioLate from './scenario-late.cueline.yaml';
import scenarioMedia from './scenario-media.cueline.yaml';
import scenarioMulti from './scenario-multi.cueline.yaml';
import scenarioPlacement from './scenario-placement.cueline.yaml';
import { TabletopBoard } from './TabletopBoard';
import welcomeTour from './welcome.cueline.yaml';
import workspaceTour from './workspace.cueline.yaml';

const tours = [
  welcomeTour,
  workspaceTour,
  scenarioMulti,
  scenarioPlacement,
  scenarioLate,
  scenarioFallback,
  scenarioMedia,
  scenarioInteractive,
  scenarioFloating,
];
const zoneNames = ['zone-a', 'zone-b', 'zone-c'];
type View = 'playground' | 'docs';

function Navigation({ view, locale, onChange }: { view: View; locale: Locale; onChange: (view: View) => void }) {
  const cueline = useCueline();
  const copy = uiCopy[locale];
  const go = (next: View) => {
    if (next === view) return;
    cueline.stop();
    onChange(next);
  };
  return (
    <nav className="view-tabs" aria-label={copy.docsTitle}>
      <button type="button" className={view === 'playground' ? 'view-tab view-tab-active' : 'view-tab'} onClick={() => go('playground')}>
        {copy.tabPlayground}
      </button>
      <button type="button" className={view === 'docs' ? 'view-tab view-tab-active' : 'view-tab'} onClick={() => go('docs')}>
        {copy.tabDocs}
      </button>
    </nav>
  );
}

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
        defaultValue="admin"
        onChange={(event) => cueline.setContext({ role: event.target.value })}
      >
        <option value="admin">{copy.roles.admin}</option>
        <option value="member">{copy.roles.member}</option>
      </select>
    </label>
  );
}

function StateLab({ locale }: { locale: Locale }) {
  const cueline = useCueline();
  const copy = uiCopy[locale];
  const [lateVisible, setLateVisible] = useState(false);
  const [checked, setChecked] = useState(false);
  const [resetDone, setResetDone] = useState(false);

  const launchLate = () => {
    setLateVisible(true);
    void cueline.start('scenario-late');
  };
  const reset = () => {
    cueline.stop();
    void cueline.resetProgress();
    setLateVisible(false);
    setChecked(false);
    setResetDone(true);
    window.setTimeout(() => setResetDone(false), 1800);
  };
  const actions = [
    () => void cueline.start('scenario-multi'),
    () => void cueline.start('scenario-placement'),
    launchLate,
    () => void cueline.start('scenario-fallback'),
    () => void cueline.start('scenario-media'),
    () => void cueline.start('scenario-interactive'),
    () => void cueline.start('scenario-floating'),
  ];

  return (
    <section className="lab" data-cueline="lab">
      <div className="lab-heading">
        <div>
          <p className="eyebrow">{copy.labEyebrow}</p>
          <h2>{copy.labTitle}</h2>
          <p className="lab-intro">{copy.labIntro}</p>
        </div>
        <div className="lab-actions">
          <button className="lab-full" type="button" onClick={() => void cueline.start('welcome')}>
            {copy.fullTour}
          </button>
          <button className="lab-reset" type="button" onClick={reset}>
            {resetDone ? copy.resetDone : copy.reset}
          </button>
        </div>
      </div>
      <p className="lab-note">{copy.labNote}</p>
      <div className="lab-anchor" data-cueline="placement-target">
        <span className="lab-tag">{copy.scenarios[1]?.tag}</span>
        <strong>{copy.labPlacementTitle}</strong>
        <p>{copy.labPlacementText}</p>
      </div>
      <div className="lab-grid">
        {copy.scenarios.map((scenario, index) => (
          <article className="lab-card" key={scenario.title}>
            <div className="lab-card-top">
              <span className="lab-tag">{scenario.tag}</span>
              <span className="lab-meta">{scenario.meta}</span>
            </div>
            <h3>{scenario.title}</h3>
            <p>{scenario.text}</p>
            <button type="button" onClick={() => actions[index]?.()}>{copy.launch}</button>
          </article>
        ))}
      </div>
      <div className="lab-zones">
        {copy.zones.map((zone, index) => (
          <article className="lab-zone" key={zone.title} data-cueline={zoneNames[index]}>
            <span>{zone.title}</span>
            <strong>{zone.value}</strong>
            <p>{zone.text}</p>
          </article>
        ))}
      </div>
      <div className="lab-interactive">
        <div>
          <span className="lab-tag">{copy.scenarios[5]?.tag}</span>
          <h3>{copy.labInteractiveTitle}</h3>
          <p>{copy.labInteractiveText}</p>
        </div>
        <div className="lab-controls">
          <input data-cueline="lab-input" aria-label={copy.labInputPlaceholder} placeholder={copy.labInputPlaceholder} />
          <button type="button" data-cueline="lab-action" onClick={() => setChecked(true)}>
            {checked ? copy.labActionDone : copy.labAction}
          </button>
        </div>
      </div>
      {lateVisible && (
        <article className="lab-zone lab-late" data-cueline="late">
          <span>WAIT</span>
          <strong>{copy.lateTitle}</strong>
          <p>{copy.lateText}</p>
        </article>
      )}
    </section>
  );
}

function Playground() {
  const [locale, setLocale] = useState<Locale>('ru');
  const [view, setView] = useState<View>(() => window.location.hash === '#docs' ? 'docs' : 'playground');
  const localeRef = useRef(locale);
  const copy = uiCopy[locale];

  useEffect(() => {
    document.documentElement.lang = locale;
    document.title = view === 'docs' ? `${copy.docsTitle} · Cueline` : copy.pageTitle;
    const hash = view === 'docs' ? '#docs' : '#playground';
    if (window.location.hash !== hash) window.history.replaceState(null, '', hash);
  }, [locale, view, copy.pageTitle, copy.docsTitle]);

  const changeLocale = (next: Locale) => {
    localeRef.current = next;
    setLocale(next);
  };

  return (
    <CuelineProvider
      config={commonConfig}
      tours={tours}
      options={{
        locale,
        debug: true,
        devtools: true,
        context: { role: 'admin' },
        contextSchema: [{ key: 'role', label: 'Role', values: ['admin', 'member'] }],
        resolveText: (value) => translateTour(value, localeRef.current),
      }}
    >
      <header className="topbar">
        <div className="topbar-left">
          <a className="brand" href="/" aria-label={copy.homeAria}>Cueline</a>
          <Navigation view={view} locale={locale} onChange={setView} />
        </div>
        <div className="topbar-controls">
          <LocaleControl value={locale} onChange={changeLocale} />
          {view === 'playground' && <RoleControl locale={locale} />}
        </div>
      </header>
      {view === 'docs' ? <Documentation locale={locale} /> : <main>
        <section className="hero">
          <p className="eyebrow">{copy.eyebrow}</p>
          <h1>{copy.headline[0]}<br />{copy.headline[1]}</h1>
          <p className="intro">{copy.intro}</p>
          <div className="actions">
            <CuelineTrigger className="primary-action" tour="welcome" data-cueline="new-tour">{copy.start}</CuelineTrigger>
            <CuelineTrigger className="tabletop-trigger" tour="tabletop-tutorial">
              {locale === 'ru' ? 'Тур по настолке' : 'Tabletop Tutorial'}
            </CuelineTrigger>
            <CuelineTrigger className="secondary-action" tour="workspace-update" onlyNew>{copy.whatsNew}</CuelineTrigger>
            <CuelineTrigger className="ghost-action" tour="scenario-interactive">{copy.interactive}</CuelineTrigger>
          </div>
        </section>
        <TabletopBoard locale={locale} />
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
        <StateLab locale={locale} />
      </main>}
      {view === 'playground' && (
        <button className="support-button" data-cueline="support" aria-label={copy.supportAria}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
            <path d="M21 11.5a8.4 8.4 0 0 1-9 8.4 9.7 9.7 0 0 1-4-.9L3 20l1.1-4.4A8.4 8.4 0 1 1 21 11.5Z" />
          </svg>
        </button>
      )}
    </CuelineProvider>
  );
}

createRoot(document.getElementById('root')!).render(<StrictMode><Playground /></StrictMode>);
