import { CuelineProvider, CuelineTrigger, useCueline } from '@cueline/react';
import { StrictMode, useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import '@cueline/core/style.css';
import './styles.css';
import interactiveTour from './interactive.cueline.yaml';
import { translateTour, uiCopy } from './i18n';
import type { Locale } from './i18n';
import stateLabTour from './state-lab.cueline.yaml';
import welcomeTour from './welcome.cueline.yaml';
import workspaceTour from './workspace.cueline.yaml';

const tours = [welcomeTour, workspaceTour, interactiveTour, stateLabTour];
const zoneNames = ['zone-a', 'zone-b', 'zone-c'];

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
  const [resetDone, setResetDone] = useState(false);

  const launchStep = (stepIndex: number) => void cueline.start('state-lab', { stepIndex });
  const launchLate = () => {
    setLateVisible(true);
    void cueline.start('state-lab', { stepIndex: 2 });
  };
  const reset = () => {
    cueline.stop();
    for (const id of ['welcome', 'workspace-update', 'interactive', 'state-lab']) {
      localStorage.removeItem(`cueline:${id}`);
    }
    setLateVisible(false);
    setResetDone(true);
    window.setTimeout(() => setResetDone(false), 1800);
  };
  const actions = [
    () => launchStep(0),
    () => launchStep(1),
    launchLate,
    () => launchStep(3),
    () => launchStep(4),
    () => void cueline.start('interactive'),
  ];

  return (
    <section className="lab" data-cueline="lab">
      <div className="lab-heading">
        <div>
          <p className="eyebrow">{copy.labEyebrow}</p>
          <h2>{copy.labTitle}</h2>
          <p className="lab-intro">{copy.labIntro}</p>
        </div>
        <button className="lab-reset" type="button" onClick={reset}>
          {resetDone ? copy.resetDone : copy.reset}
        </button>
      </div>
      <p className="lab-note">{copy.labNote}</p>
      <div className="lab-grid">
        {copy.scenarios.map((scenario, index) => (
          <article className="lab-card" key={scenario.title}>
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
        context: { role: 'admin' },
        contextSchema: [{ key: 'role', label: 'Role', values: ['admin', 'member'] }],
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
            <CuelineTrigger className="secondary-action" tour="workspace-update" onlyNew>{copy.whatsNew}</CuelineTrigger>
            <CuelineTrigger className="ghost-action" tour="interactive">{copy.interactive}</CuelineTrigger>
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
        <StateLab locale={locale} />
      </main>
      <button className="support-button" data-cueline="support" aria-label={copy.supportAria}>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
          <path d="M21 11.5a8.4 8.4 0 0 1-9 8.4 9.7 9.7 0 0 1-4-.9L3 20l1.1-4.4A8.4 8.4 0 1 1 21 11.5Z" />
        </svg>
      </button>
    </CuelineProvider>
  );
}

createRoot(document.getElementById('root')!).render(<StrictMode><Playground /></StrictMode>);
