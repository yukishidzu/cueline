// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { createCueline } from '@cueline/core';
import { installCuelineBridge } from '@cueline/core/devtools';
import { parseCuelineFile } from '@cueline/schema';
import type { TourStep } from '@cueline/schema';
import {
  analyzeElement,
  applyMarkdownSnippet,
  composeSelector,
  getStepTargetsList,
  mountCuelineDevtools,
  parseImportedCuelineConfig,
  serializeCuelineYaml,
  setStepTargetsList,
} from '../src';
import { parseDocument } from 'yaml';

beforeEach(() => {
  document.body.replaceChildren();
});

describe('@cueline/devtools', () => {
  it('analyzes element ID, classes, data attributes, breadcrumbs, and composes multi-class selectors', () => {
    const board = document.createElement('section');
    board.id = 'tabletop-board';
    board.className = 'game-table felt-surface';
    const card = document.createElement('button');
    card.id = 'card-dragon';
    card.className = 'hand-card legendary active';
    card.setAttribute('data-card-type', 'creature');
    card.setAttribute('aria-label', 'Play Dragon Card');
    card.textContent = 'Fire Dragon';
    board.append(card);
    document.body.append(board);

    const info = analyzeElement(card);
    expect(info.tagName).toBe('button');
    expect(info.id).toBe('card-dragon');
    expect(info.idSelector).toBe('#card-dragon');
    expect(info.classes.map((c) => c.name)).toEqual(['hand-card', 'legendary', 'active']);
    expect(info.dataAttributes[0]).toMatchObject({
      name: 'data-card-type',
      value: 'creature',
      selector: "[data-card-type='creature']",
      matchCount: 1,
    });
    expect(info.breadcrumbs.map((b) => b.tagName)).toContain('section');
    expect(info.smartSelector).toBe('#card-dragon');

    const combined = composeSelector({
      tagName: 'button',
      useTag: true,
      id: 'card-dragon',
      useId: false,
      selectedClasses: ['hand-card', 'legendary'],
      selectedData: ["[data-card-type='creature']"],
      selectedAria: [],
      parentPrefix: '#tabletop-board',
    });
    expect(combined).toBe("#tabletop-board button[data-card-type='creature'].hand-card.legendary");
  });

  it('normalizes single and multi-target steps and applies Markdown snippets', () => {
    const step: TourStep = { id: 's1', title: 'Step', body: '' };
    setStepTargetsList(step, [{ selector: '#dice', primary: true }]);
    expect(step.target).toBe('#dice');
    expect(step.targets).toBeUndefined();

    setStepTargetsList(step, [
      { selector: '#dice', primary: true },
      { selector: '#mana' },
    ]);
    expect(step.target).toBeUndefined();
    expect(step.targets).toHaveLength(2);
    expect(getStepTargetsList(step).map((t) => t.selector)).toEqual(['#dice', '#mana']);

    const md = applyMarkdownSnippet('Click card', 6, 10, 'bold');
    expect(md.text).toBe('Click **card**');
  });

  it('serializes valid YAML for bundle configs with lockScroll and GIF media controls', () => {
    const yamlText = serializeCuelineYaml({
      version: 1,
      locale: 'ru',
      theme: 'dark',
      style: { preset: 'tabletop', accentColor: '#e2b354', backdropOpacity: 0.55 },
      defaults: { animation: 'morph', showProgress: 'both', showClose: true, lockScroll: true },
      tours: [
        {
          id: 'board-intro',
          version: 1,
          mode: 'tour',
          steps: [
            {
              id: 'dice',
              target: '#dice-cup',
              title: 'Бросьте кубики',
              body: 'Нажмите на стакан или клавишу {{kbd:Space}}.\nВторая строка текста.',
              lockScroll: true,
              media: {
                type: 'gif',
                src: '/cueline/roll.gif',
                position: 'top',
                fit: 'contain',
                maxHeight: 220,
                controls: true,
                expandable: true,
              },
              advanceOn: { event: 'click' },
            },
          ],
        },
      ],
    });
    const parsedJs = parseDocument(yamlText).toJS();
    const validated = parseCuelineFile(parsedJs);
    expect('tours' in validated && validated.tours[0]?.steps[0]?.lockScroll).toBe(true);
    expect('tours' in validated && validated.tours[0]?.steps[0]?.media?.type).toBe('gif');

    // Edge cases: YAML leading list dash, question mark, and leading-space multiline body
    const edgeYaml = serializeCuelineYaml({
      id: 'edge-cases',
      version: 1,
      mode: 'tour',
      steps: [
        {
          id: 's1',
          title: '- Список? Да',
          body: '  Отступ в начале\nВторая строка',
        },
      ],
    });
    const edgeParsed = parseCuelineFile(parseDocument(edgeYaml).toJS());
    expect(!('tours' in edgeParsed) && edgeParsed.steps[0]?.title).toBe('- Список? Да');
    expect(!('tours' in edgeParsed) && edgeParsed.steps[0]?.body).toBe('  Отступ в начале\nВторая строка');
  });

  it('mounts Shadow DOM dock connected to Cueline engine with minimalist builder', async () => {
    const btn = document.createElement('button');
    btn.id = 'roll';
    document.body.append(btn);

    const cueline = createCueline({ locale: 'ru' });
    cueline.register({
      id: 'demo',
      version: 1,
      mode: 'tour',
      steps: [{ id: 's1', target: '#roll', title: 'Roll', body: 'Click' }],
    });
    const cleanBridge = installCuelineBridge(cueline);

    const handle = mountCuelineDevtools({ cueline, defaultOpen: true, defaultTab: 'builder' });
    await new Promise((r) => setTimeout(r, 20));
    const host = document.querySelector('cueline-devtools-host');
    expect(host?.shadowRoot).not.toBeNull();
    expect(host?.shadowRoot?.textContent).toContain('demo');
    expect(host?.shadowRoot?.textContent).toContain('+ Шаг');
    expect(cueline.isStudioActive()).toBe(true);
    expect(await cueline.start('demo')).toBe(false);

    const select = host?.shadowRoot?.querySelector('select.cdt-select') as HTMLSelectElement;
    expect(select.value).toBe('new-tour');

    const titleInput = host?.shadowRoot?.querySelector('input[placeholder*="Заголовок"]') as HTMLInputElement;
    titleInput.value = 'Draft Step';
    titleInput.dispatchEvent(new Event('input'));
    expect(cueline.getState().isRunning).toBe(false);

    const previewBtn = Array.from(host?.shadowRoot?.querySelectorAll('button') ?? []).find(
      (b) => b.textContent === 'Превью',
    );
    expect(previewBtn).toBeDefined();
    previewBtn!.click();
    await new Promise((r) => setTimeout(r, 30));
    expect(cueline.getState().isRunning).toBe(true);
    expect(cueline.getState().isPreview).toBe(true);
    expect(cueline.getState().activeTourId).toBe('new-tour');

    handle.destroy();
    expect(cueline.isStudioActive()).toBe(false);
    cleanBridge();
    cueline.destroy();
  });

  it('picks multiple elements without launching a tour, preserves input focus, and inspects missing selectors', async () => {
    const btn1 = document.createElement('button');
    btn1.id = 'draw-card';
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    svg.append(path);
    btn1.append(svg);

    const btn2 = document.createElement('button');
    btn2.id = 'end-turn';
    btn2.textContent = 'End Turn';
    document.body.append(btn1, btn2);

    const cueline = createCueline({ locale: 'ru' });
    cueline.register({
      id: 'existing-tour',
      version: 1,
      mode: 'tour',
      defaults: { animation: 'none' },
      steps: [{ id: 's1', target: '#draw-card', title: 'Existing', body: 'Should stay suppressed' }],
    });
    const cleanBridge = installCuelineBridge(cueline);
    Element.prototype.scrollIntoView = () => undefined;

    const handle = mountCuelineDevtools({ cueline, defaultOpen: true, defaultTab: 'builder' });
    await new Promise((r) => setTimeout(r, 20));
    const shadow = document.querySelector('cueline-devtools-host')!.shadowRoot!;

    // Start picking elements
    const pickBtn = shadow.querySelector<HTMLButtonElement>('[data-pick-btn="true"]')!;
    pickBtn.click();
    await new Promise((r) => setTimeout(r, 15));

    // Simulate clicking the <path> inside #draw-card (lifts to button#draw-card) and then #end-turn
    path.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    btn2.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    await new Promise((r) => setTimeout(r, 20));

    // No tour popover should pop up during multi-pick!
    expect(document.querySelector('.cl-popover')).toBeNull();
    expect(cueline.getState().isRunning).toBe(false);
    expect(shadow.textContent).toContain('#draw-card');
    expect(shadow.textContent).toContain('#end-turn');

    // Clicking into Title input while picking finishes pick WITHOUT destroying the input node
    const titleInputBefore = shadow.querySelector<HTMLInputElement>('input[placeholder*="Заголовок"]')!;
    titleInputBefore.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    await new Promise((r) => setTimeout(r, 20));
    const titleInputAfter = shadow.querySelector<HTMLInputElement>('input[placeholder*="Заголовок"]')!;
    expect(titleInputAfter).toBe(titleInputBefore);
    expect(shadow.querySelector<HTMLButtonElement>('[data-pick-btn="true"]')?.textContent).toBe('Выбрать элементы');

    // Click pill to open selector drawer and test missing selector feedback
    const pillBtn = shadow.querySelector<HTMLButtonElement>('.cdt-target-pill-btn')!;
    pillBtn.click();
    await new Promise((r) => setTimeout(r, 20));
    expect(shadow.textContent).toContain('1 элемент');

    const manualIn = shadow.querySelector<HTMLInputElement>('.cdt-drawer input.cdt-input')!;
    manualIn.value = '#does-not-exist';
    manualIn.dispatchEvent(new Event('change'));
    await new Promise((r) => setTimeout(r, 20));
    expect(shadow.textContent).toContain('Не найден на странице');

    // Expanding accordion and clicking buttons must keep the same .cdt-body scroll container & scrollTop
    const bodyEl = shadow.querySelector<HTMLElement>('.cdt-body')!;
    bodyEl.scrollTop = 240;
    const disclosure = shadow.querySelector<HTMLButtonElement>('.cdt-disclosure')!;
    disclosure.click();
    expect(shadow.querySelector('.cdt-body')).toBe(bodyEl);
    expect(bodyEl.scrollTop).toBe(240);

    const tabletopBtn = Array.from(shadow.querySelectorAll<HTMLButtonElement>('.cdt-seg-btn')).find(
      (b) => b.textContent === 'Настолка',
    );
    expect(tabletopBtn).toBeDefined();
    tabletopBtn!.click();
    expect(shadow.querySelector('.cdt-body')).toBe(bodyEl);
    expect(bodyEl.scrollTop).toBe(240);

    handle.destroy();
    cleanBridge();
    cueline.destroy();
  });

  it('imports existing YAML/JSON configs with responsive overrides and edits them cleanly', async () => {
    const sampleYaml = serializeCuelineYaml({
      version: 1,
      locale: 'ru',
      style: { preset: 'tabletop' },
      tours: [
        {
          id: 'board-rules',
          version: 1,
          mode: 'tour',
          steps: [
            {
              id: 'turn-step',
              target: '#turn-btn',
              title: 'Фаза хода',
              body: 'Нажмите **Конец хода**\nи передайте очередь.',
              responsive: {
                mobile: {
                  placement: 'center',
                  lockScroll: false,
                  target: '#mobile-turn-btn',
                },
              },
            },
          ],
        },
      ],
    });

    const imported = parseImportedCuelineConfig(sampleYaml);
    expect(imported.ok).toBe(true);
    expect(imported.tours).toHaveLength(1);
    expect(imported.tours[0]?.id).toBe('board-rules');
    expect(imported.tours[0]?.steps[0]?.responsive?.mobile).toMatchObject({
      placement: 'center',
      lockScroll: false,
      target: '#mobile-turn-btn',
    });

    const cueline = createCueline({ locale: 'ru' });
    const cleanBridge = installCuelineBridge(cueline);
    const handle = mountCuelineDevtools({ cueline, defaultOpen: true, defaultTab: 'config' });
    await new Promise((r) => setTimeout(r, 20));
    const shadow = document.querySelector('cueline-devtools-host')!.shadowRoot!;

    const pasteBtn = Array.from(shadow.querySelectorAll<HTMLButtonElement>('button')).find(
      (b) => b.textContent === 'Вставить YAML / JSON',
    )!;
    pasteBtn.click();

    const pasteArea = shadow.querySelector<HTMLTextAreaElement>('.cdt-drawer textarea')!;
    pasteArea.value = sampleYaml;
    const applyBtn = Array.from(shadow.querySelectorAll<HTMLButtonElement>('button')).find(
      (b) => b.textContent === 'Загрузить в редактор',
    )!;
    applyBtn.click();

    // Should switch to builder with imported tour selected
    expect((shadow.querySelector('select.cdt-select') as HTMLSelectElement).value).toBe('board-rules');
    expect((shadow.querySelector('input[placeholder*="Заголовок"]') as HTMLInputElement).value).toBe('Фаза хода');

    // Open nested Advanced -> Adaptive disclosure and verify imported mobile override is visible
    shadow.querySelector<HTMLButtonElement>('.cdt-disclosure')!.click();
    const respBtn = Array.from(shadow.querySelectorAll<HTMLButtonElement>('.cdt-disclosure')).find(
      (b) => b.textContent?.includes('Адаптив'),
    )!;
    expect(respBtn.textContent).toContain('Адаптив (настроен)');
    respBtn.click();
    const mobileSel = shadow.querySelector<HTMLInputElement>('input[placeholder*="mobile-menu"]')!;
    expect(mobileSel.value).toBe('#mobile-turn-btn');

    handle.destroy();
    cleanBridge();
    cueline.destroy();
  });
});
