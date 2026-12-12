export const devtoolsStyles = `
:host, .cdt-theme-root {
  --cdt-bg: #111113;
  --cdt-panel: #161619;
  --cdt-card: #1c1c20;
  --cdt-card-hover: #242429;
  --cdt-border: #26262b;
  --cdt-border-strong: #3a3a42;
  --cdt-text: #f4f4f5;
  --cdt-muted: #a1a1aa;
  --cdt-subtle: #71717a;
  --cdt-active-bg: #f4f4f5;
  --cdt-active-fg: #111113;
  --cdt-accent: #6366f1;
  --cdt-accent-soft: rgba(99, 102, 241, 0.16);
  --cdt-ok: #4ade80;
  --cdt-ok-soft: rgba(74, 222, 128, 0.14);
  --cdt-danger: #f87171;
  --cdt-danger-soft: rgba(248, 113, 113, 0.14);
  --cdt-font: Inter, ui-sans-serif, system-ui, -apple-system, sans-serif;
  --cdt-mono: 'JetBrains Mono', ui-monospace, SFMono-Regular, Consolas, monospace;
  font-family: var(--cdt-font);
  font-size: 12.5px;
  line-height: 1.45;
  color: var(--cdt-text);
  box-sizing: border-box;
}

*, *::before, *::after {
  box-sizing: border-box;
}

/* Optional In-Page Pill */
.cdt-pill-wrap {
  position: fixed;
  bottom: 14px;
  left: 50%;
  transform: translateX(-50%);
  z-index: 2147483640;
  display: inline-flex;
  align-items: center;
  gap: 2px;
  padding: 4px;
  border-radius: 8px;
  background: var(--cdt-bg);
  border: 1px solid var(--cdt-border-strong);
  box-shadow: 0 10px 28px rgba(0, 0, 0, 0.45);
}

.cdt-pill-btn {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  height: 26px;
  padding: 0 10px;
  border: 0;
  border-radius: 5px;
  background: transparent;
  color: var(--cdt-text);
  font: 600 12px/1 var(--cdt-font);
  cursor: pointer;
}

.cdt-pill-btn:hover {
  background: var(--cdt-card);
}

.cdt-pill-logo {
  display: inline-grid;
  place-items: center;
  width: 16px;
  height: 16px;
  border-radius: 4px;
  background: var(--cdt-active-bg);
  color: var(--cdt-active-fg);
  font-weight: 700;
  font-size: 10.5px;
}

.cdt-pill-badge {
  padding: 2px 6px;
  border-radius: 4px;
  background: var(--cdt-card);
  color: var(--cdt-muted);
  font: 500 10.5px/1.2 var(--cdt-mono);
}

.cdt-pill-pick {
  display: inline-flex;
  align-items: center;
  height: 26px;
  padding: 0 9px;
  border: 0;
  border-radius: 5px;
  background: transparent;
  color: var(--cdt-muted);
  font: 550 11.5px/1 var(--cdt-font);
  cursor: pointer;
}

.cdt-pill-pick:hover,
.cdt-pill-pick[data-active="true"] {
  background: var(--cdt-accent-soft);
  color: var(--cdt-text);
}

.cdt-pill-divider {
  width: 1px;
  height: 14px;
  background: var(--cdt-border);
}

/* Dock Shell */
.cdt-dock {
  position: fixed;
  z-index: 2147483641;
  display: flex;
  flex-direction: column;
  background: var(--cdt-bg);
  border: 1px solid var(--cdt-border-strong);
  box-shadow: 0 16px 48px rgba(0, 0, 0, 0.6);
  overflow: hidden;
}

.cdt-dock[data-dock="bottom"] {
  left: 12px;
  right: 12px;
  bottom: 48px;
  height: min(520px, calc(100vh - 70px));
  border-radius: 10px;
}

.cdt-dock[data-dock="right"] {
  top: 12px;
  right: 12px;
  bottom: 48px;
  width: min(440px, calc(100vw - 24px));
  border-radius: 10px;
}

.cdt-dock[data-dock="full"] {
  position: static;
  width: 100%;
  height: 100vh;
  border: 0;
  border-radius: 0;
  box-shadow: none;
}

/* Main Shell */
.cdt-shell {
  display: flex;
  flex-direction: column;
  width: 100%;
  height: 100%;
  min-height: 0;
  background: var(--cdt-bg);
  color: var(--cdt-text);
}

.cdt-topbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 10px 14px;
  background: var(--cdt-panel);
  border-bottom: 1px solid var(--cdt-border);
  flex: none;
}

.cdt-body {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 14px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.cdt-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 10px 14px;
  background: var(--cdt-panel);
  border-top: 1px solid var(--cdt-border);
  flex: none;
}

/* Step Bar */
.cdt-step-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex: none;
}

.cdt-step-strip {
  display: flex;
  align-items: center;
  gap: 5px;
  overflow-x: auto;
  flex: 1;
}

.cdt-step-pill {
  display: inline-flex;
  align-items: center;
  height: 27px;
  padding: 0 10px;
  border: 1px solid var(--cdt-border);
  border-radius: 6px;
  background: var(--cdt-card);
  color: var(--cdt-muted);
  font: 550 12px/1 var(--cdt-font);
  cursor: pointer;
  white-space: nowrap;
}

.cdt-step-pill:hover {
  border-color: var(--cdt-border-strong);
  color: var(--cdt-text);
}

.cdt-step-pill[data-active="true"] {
  background: var(--cdt-active-bg);
  border-color: var(--cdt-active-bg);
  color: var(--cdt-active-fg);
  font-weight: 650;
}

/* Sections */
.cdt-section {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 12px 13px;
  border: 1px solid var(--cdt-border);
  border-radius: 8px;
  background: var(--cdt-panel);
}

.cdt-section-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.cdt-section-title {
  margin: 0;
  font-size: 11px;
  font-weight: 650;
  letter-spacing: 0.05em;
  text-transform: uppercase;
  color: var(--cdt-muted);
}

/* Clean Property Rows (Figma / macOS Inspector style) */
.cdt-prop-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.cdt-prop-label {
  min-width: 72px;
  font-size: 12px;
  color: var(--cdt-muted);
  flex: none;
}

.cdt-prop-row .cdt-seg {
  flex: 1;
}

/* Target Pills */
.cdt-target-pills {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.cdt-target-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  max-width: 100%;
  height: 26px;
  padding: 0 4px 0 9px;
  border: 1px solid var(--cdt-border-strong);
  border-radius: 6px;
  background: var(--cdt-card);
  color: var(--cdt-text);
  font: 500 11.5px/1 var(--cdt-mono);
}

.cdt-target-pill-btn {
  border: 0;
  padding: 0;
  background: transparent;
  color: inherit;
  font: inherit;
  cursor: pointer;
  max-width: 240px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.cdt-target-pill-btn:hover {
  color: #ffffff;
}

.cdt-target-pill[data-expanded="true"] {
  border-color: var(--cdt-accent);
  background: var(--cdt-accent-soft);
}

.cdt-target-pill-remove {
  display: inline-grid;
  place-items: center;
  width: 18px;
  height: 18px;
  border: 0;
  border-radius: 4px;
  background: transparent;
  color: var(--cdt-muted);
  font-size: 12px;
  line-height: 1;
  cursor: pointer;
}

.cdt-target-pill-remove:hover {
  background: var(--cdt-danger-soft);
  color: var(--cdt-danger);
}

/* Buttons & Segmented Controls */
.cdt-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  height: 30px;
  padding: 0 11px;
  border: 1px solid var(--cdt-border);
  border-radius: 6px;
  background: var(--cdt-card);
  color: var(--cdt-text);
  font: 550 12px/1 var(--cdt-font);
  cursor: pointer;
  white-space: nowrap;
}

.cdt-btn:hover:not(:disabled) {
  background: var(--cdt-card-hover);
  border-color: var(--cdt-border-strong);
}

.cdt-btn:disabled {
  opacity: 0.42;
  cursor: default;
}

.cdt-btn-primary {
  background: var(--cdt-active-bg);
  border-color: var(--cdt-active-bg);
  color: var(--cdt-active-fg);
  font-weight: 650;
}

.cdt-btn-primary:hover:not(:disabled) {
  background: #e4e4e7;
  border-color: #e4e4e7;
}

.cdt-btn-accent {
  background: var(--cdt-accent);
  border-color: var(--cdt-accent);
  color: #ffffff;
  font-weight: 600;
}

.cdt-btn-accent:hover:not(:disabled) {
  filter: brightness(1.08);
}

.cdt-btn-quiet {
  height: 24px;
  padding: 0 6px;
  border: 0;
  border-radius: 5px;
  background: transparent;
  color: var(--cdt-muted);
  font: 550 11.5px/1 var(--cdt-font);
  cursor: pointer;
}

.cdt-btn-quiet:hover {
  background: var(--cdt-card);
  color: var(--cdt-text);
}

.cdt-btn-quiet.cdt-danger:hover {
  background: var(--cdt-danger-soft);
  color: var(--cdt-danger);
}

.cdt-btn-sm {
  height: 25px;
  padding: 0 8px;
  font-size: 11.5px;
}

.cdt-seg {
  display: flex;
  gap: 2px;
  padding: 2px;
  border: 1px solid var(--cdt-border);
  border-radius: 6px;
  background: var(--cdt-bg);
}

.cdt-seg-btn {
  flex: 1 1 0;
  min-width: 0;
  height: 24px;
  padding: 0 6px;
  border: 0;
  border-radius: 4px;
  background: transparent;
  color: var(--cdt-muted);
  font: 550 11px/1 var(--cdt-font);
  cursor: pointer;
  white-space: nowrap;
  text-align: center;
  overflow: hidden;
  text-overflow: ellipsis;
}

.cdt-seg-btn:hover {
  color: var(--cdt-text);
}

.cdt-seg-btn[data-active="true"] {
  background: var(--cdt-active-bg);
  color: var(--cdt-active-fg);
  font-weight: 650;
}

/* Inputs & Fields */
.cdt-input,
.cdt-select,
.cdt-textarea {
  width: 100%;
  padding: 7px 9px;
  border: 1px solid var(--cdt-border);
  border-radius: 6px;
  background: var(--cdt-bg);
  color: var(--cdt-text);
  font: 12.5px/1.4 var(--cdt-font);
  outline: none;
}

.cdt-input:focus,
.cdt-select:focus,
.cdt-textarea:focus {
  border-color: var(--cdt-border-strong);
}

.cdt-tour-id-input {
  width: 128px;
  flex: none;
}

.cdt-mono {
  font-family: var(--cdt-mono);
  font-size: 11.5px;
}

.cdt-textarea {
  min-height: 74px;
  resize: vertical;
}

.cdt-toolbar {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 3px;
}

.cdt-tool-btn {
  height: 21px;
  padding: 0 7px;
  border: 1px solid var(--cdt-border);
  border-radius: 4px;
  background: var(--cdt-card);
  color: var(--cdt-muted);
  font: 550 10.5px/1 var(--cdt-font);
  cursor: pointer;
}

.cdt-tool-btn:hover {
  color: var(--cdt-text);
  border-color: var(--cdt-border-strong);
}

/* Disclosure */
.cdt-disclosure {
  display: flex;
  align-items: center;
  justify-content: space-between;
  width: 100%;
  padding: 9px 12px;
  border: 1px solid var(--cdt-border);
  border-radius: 8px;
  background: var(--cdt-panel);
  color: var(--cdt-muted);
  font: 550 12px/1.2 var(--cdt-font);
  cursor: pointer;
  text-align: left;
}

.cdt-disclosure:hover {
  color: var(--cdt-text);
  border-color: var(--cdt-border-strong);
}

/* Drawers & Chips */
.cdt-drawer {
  display: flex;
  flex-direction: column;
  gap: 7px;
  padding: 9px;
  border: 1px solid var(--cdt-border);
  border-radius: 6px;
  background: var(--cdt-bg);
}

.cdt-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}

.cdt-chip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 3px 7px;
  border: 1px solid var(--cdt-border);
  border-radius: 5px;
  background: var(--cdt-card);
  color: var(--cdt-muted);
  font: 500 11px/1.2 var(--cdt-mono);
  cursor: pointer;
}

.cdt-chip:hover {
  color: var(--cdt-text);
  border-color: var(--cdt-border-strong);
}

.cdt-chip[data-selected="true"] {
  border-color: var(--cdt-active-bg);
  background: var(--cdt-active-bg);
  color: var(--cdt-active-fg);
}

.cdt-breadcrumbs {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 2px;
}

.cdt-crumb {
  padding: 2px 5px;
  border: 0;
  border-radius: 4px;
  background: transparent;
  color: var(--cdt-muted);
  font: 500 10.5px/1.2 var(--cdt-mono);
  cursor: pointer;
}

.cdt-crumb:hover {
  background: var(--cdt-card);
  color: var(--cdt-text);
}

.cdt-crumb[data-current="true"] {
  background: var(--cdt-accent-soft);
  color: var(--cdt-text);
}

.cdt-row {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.cdt-grid-2 {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}

.cdt-check {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  color: var(--cdt-text);
  cursor: pointer;
  user-select: none;
}

.cdt-color-swatch {
  width: 26px;
  height: 26px;
  padding: 0;
  border: 1px solid var(--cdt-border);
  border-radius: 5px;
  background: transparent;
  cursor: pointer;
}

.cdt-code-box {
  width: 100%;
  min-height: 300px;
  margin: 0;
  padding: 12px;
  border: 1px solid var(--cdt-border);
  border-radius: 8px;
  background: #0b0b0d;
  color: #e4e4e7;
  font: 12px/1.55 var(--cdt-mono);
  white-space: pre;
  overflow: auto;
}

.cdt-toast {
  position: fixed;
  right: 16px;
  bottom: 58px;
  z-index: 2147483646;
  padding: 7px 12px;
  border-radius: 6px;
  background: var(--cdt-active-bg);
  color: var(--cdt-active-fg);
  font: 600 12px/1.3 var(--cdt-font);
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.45);
}

.cdt-muted {
  color: var(--cdt-muted);
  font-size: 11.5px;
}

.cdt-badge {
  display: inline-flex;
  align-items: center;
  padding: 2px 6px;
  border-radius: 4px;
  font: 550 10.5px/1.2 var(--cdt-mono);
  background: var(--cdt-card);
  color: var(--cdt-muted);
}

.cdt-badge-ok {
  background: var(--cdt-ok-soft);
  color: var(--cdt-ok);
}

.cdt-badge-danger {
  background: var(--cdt-danger-soft);
  color: var(--cdt-danger);
}

.cdt-media-thumb {
  width: 100%;
  max-height: 96px;
  object-fit: cover;
  border-radius: 6px;
  border: 1px solid var(--cdt-border);
  background: var(--cdt-bg);
}
`;
