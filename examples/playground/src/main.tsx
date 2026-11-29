import { CuelineProvider, CuelineTrigger, useCueline } from '@cueline/react';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@cueline/core/style.css';
import './styles.css';
import hostTour from './host.cueline.yaml';
import welcomeTour from './welcome.cueline.yaml';

const tours = [welcomeTour, hostTour];

function RoleControl() {
  const cueline = useCueline();
  return (
    <label className="role-control">
      Current role
      <select
        defaultValue="host"
        onChange={(event) => cueline.setContext({ role: event.target.value })}
      >
        <option value="host">Host</option>
        <option value="operative">Operative</option>
      </select>
    </label>
  );
}

function Playground() {
  return (
    <CuelineProvider
      tours={tours}
      options={{
        debug: true,
        devtools: true,
        context: { role: 'host' },
        contextSchema: [{ key: 'role', label: 'Role', values: ['host', 'operative'] }],
      }}
    >
      <header className="topbar">
        <a className="brand" href="/" aria-label="Cueline playground home">Cueline</a>
        <RoleControl />
      </header>
      <main>
        <section className="hero">
          <p className="eyebrow">CONFIG-DRIVEN UI TOURS</p>
          <h1>Explain the interface.<br />Keep the implementation yours.</h1>
          <p className="intro">Two YAML tours, live UI tokens, multi-target spotlights, and no runtime schema validation.</p>
          <div className="actions">
            <CuelineTrigger className="primary-action" tour="welcome" data-cueline="new-tour">Start tour</CuelineTrigger>
            <CuelineTrigger className="secondary-action" tour="host-tools" onlyNew>Preview host update</CuelineTrigger>
          </div>
        </section>
        <section className="workspace" data-cueline="board">
          <div className="board-heading">
            <div>
              <p className="eyebrow">WORKSPACE</p>
              <h2>Release checklist</h2>
            </div>
            <span className="status" data-cueline="progress">4 of 6 ready</span>
          </div>
          <div className="cards">
            <article><span>01</span><h3>Describe</h3><p>Store readable YAML next to the feature.</p></article>
            <article><span>02</span><h3>Validate</h3><p>Catch missing fields before the build completes.</p></article>
            <article><span>03</span><h3>Guide</h3><p>Render an accessible tour with the lightweight core.</p></article>
          </div>
          <div className="activity-panel" data-cueline="activity">
            <div className="panel-title">Nested scroll activity</div>
            <div className="scroll-area" tabIndex={0}>
              {['Schema compiled', 'Spotlight measured', 'Safe text rendered', 'Host context applied', 'Version checked', 'Tour completed'].map((entry, index) => (
                <div className="activity-row" key={entry}><span>{String(index + 1).padStart(2, '0')}</span>{entry}<span>Ready</span></div>
              ))}
            </div>
          </div>
          <div className="composer" data-cueline="composer">
            <input aria-label="Message" placeholder="Write a project update…" />
            <button data-cueline="send">Send update</button>
          </div>
        </section>
        <aside className="shortcuts" id="rules" data-cueline="shortcuts">
          <strong>Keyboard friendly</strong>
          <span>Use arrow keys to navigate and Escape to dismiss.</span>
        </aside>
      </main>
      <button className="chat-button" data-cueline="chat" aria-label="Open chat">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
          <path d="M21 11.5a8.4 8.4 0 0 1-9 8.4 9.7 9.7 0 0 1-4-.9L3 20l1.1-4.4A8.4 8.4 0 1 1 21 11.5Z" />
        </svg>
      </button>
    </CuelineProvider>
  );
}

createRoot(document.getElementById('root')!).render(<StrictMode><Playground /></StrictMode>);
