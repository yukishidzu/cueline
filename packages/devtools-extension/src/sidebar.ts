import { composeSelector, devtoolsStyles } from '@cueline/devtools';
import type { InspectedElementInfo, SelectorComposerState } from '@cueline/devtools';
import type { TourConfig } from '@cueline/schema';
import { createExtensionTransport } from './extension-transport';

const root = document.getElementById('sidebar-app');

if (root) {
  const transport = createExtensionTransport();
  const style = document.createElement('style');
  style.textContent = devtoolsStyles;
  const container = document.createElement('div');
  container.className = 'cdt-theme-root';
  container.style.padding = '12px';
  container.style.minHeight = '100vh';
  container.style.background = 'var(--cdt-bg)';
  root.append(style, container);

  let currentInfo: InspectedElementInfo | null = null;
  let activeSelector = '';
  let composer: SelectorComposerState = {
    tagName: '',
    useTag: false,
    id: null,
    useId: false,
    selectedClasses: [],
    selectedData: [],
    selectedAria: [],
    parentPrefix: '',
  };
  let statusText = '';

  const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string) => {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined) node.textContent = text;
    return node;
  };

  const render = () => {
    container.replaceChildren();
    if (!currentInfo) {
      container.append(el('div', 'cdt-muted', 'Выберите элемент в дереве Elements.'));
      return;
    }

    const card = el('div', 'cdt-section');
    card.append(el('div', 'cdt-badge', activeSelector));

    const chipsWrap = el('div', 'cdt-chips');
    if (currentInfo.id && currentInfo.idSelector) {
      const idChip = el('button', 'cdt-chip', currentInfo.idSelector);
      idChip.type = 'button';
      idChip.dataset.selected = String(composer.useId);
      idChip.addEventListener('click', () => {
        composer.useId = !composer.useId;
        activeSelector = composeSelector(composer);
        render();
      });
      chipsWrap.append(idChip);
    }

    for (const d of currentInfo.dataAttributes) {
      const dChip = el('button', 'cdt-chip', d.selector);
      dChip.type = 'button';
      const sel = composer.selectedData.includes(d.selector);
      dChip.dataset.selected = String(sel);
      dChip.addEventListener('click', () => {
        composer.selectedData = sel
          ? composer.selectedData.filter((x) => x !== d.selector)
          : [...composer.selectedData, d.selector];
        activeSelector = composeSelector(composer);
        render();
      });
      chipsWrap.append(dChip);
    }

    for (const c of currentInfo.classes) {
      const cChip = el('button', 'cdt-chip', `.${c.name}`);
      cChip.type = 'button';
      const sel = composer.selectedClasses.includes(c.name);
      cChip.dataset.selected = String(sel);
      cChip.addEventListener('click', () => {
        composer.selectedClasses = sel
          ? composer.selectedClasses.filter((x) => x !== c.name)
          : [...composer.selectedClasses, c.name];
        activeSelector = composeSelector(composer);
        render();
      });
      chipsWrap.append(cChip);
    }
    if (chipsWrap.children.length) card.append(chipsWrap);

    const actions = el('div', 'cdt-row');
    const previewBtn = el('button', 'cdt-btn cdt-btn-sm', 'Подсветить');
    previewBtn.type = 'button';
    previewBtn.addEventListener('click', async () => {
      const previewTour: TourConfig = {
        id: 'devtools-dollar-zero',
        version: 1,
        mode: 'coach',
        steps: [
          {
            id: currentInfo!.suggestedId || 'step',
            target: activeSelector,
            title: activeSelector,
            body: '',
          },
        ],
      };
      await transport.previewTour(previewTour, 0);
      statusText = 'Подсвечено';
      render();
    });

    const attachBtn = el('button', 'cdt-btn cdt-btn-sm cdt-btn-primary', 'Добавить шаг');
    attachBtn.type = 'button';
    attachBtn.addEventListener('click', async () => {
      const snap = await transport.getSnapshot();
      const targetFile = snap.files.find((f) => f.isBundle)?.path ?? snap.files[0]?.path ?? 'src/cueline.config.yaml';
      const targetTourId = snap.tours[0]?.id ?? 'welcome';
      const stepId = currentInfo!.suggestedId || 'step';
      const res = await transport.attachToConfigFile({
        path: targetFile,
        tourId: targetTourId,
        action: 'new-step',
        step: {
          id: stepId,
          target: activeSelector,
          title: currentInfo!.textPreview.slice(0, 36) || stepId,
          body: '',
        },
        createAsBundle: targetFile.includes('cueline.config'),
      });
      statusText = res.ok ? `Сохранено в ${res.path ?? targetFile}` : 'Откройте панель Cueline для экспорта';
      render();
    });

    actions.append(previewBtn, attachBtn);
    card.append(actions);

    if (statusText) {
      card.append(el('div', 'cdt-badge cdt-badge-ok', statusText));
    }
    container.append(card);
  };

  const refreshDollarZero = async () => {
    try {
      const res = await transport.inspectDollarZero();
      currentInfo = res.info;
      statusText = '';
      if (res.info) {
        activeSelector = res.info.smartSelector;
        const uniqueData = res.info.dataAttributes.find((d) => d.matchCount === 1);
        composer = {
          tagName: res.info.tagName,
          useTag: false,
          id: res.info.id,
          useId: Boolean(res.info.id && res.info.idMatchCount === 1 && !uniqueData),
          selectedData: uniqueData ? [uniqueData.selector] : [],
          selectedClasses: [],
          selectedAria: [],
          parentPrefix: '',
        };
      }
      render();
    } catch {
      render();
    }
  };

  transport.onElementSelected(() => {
    void refreshDollarZero();
  });

  void refreshDollarZero();

  window.addEventListener('pagehide', () => {
    transport.destroy();
  });
}
