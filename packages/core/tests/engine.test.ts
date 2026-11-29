// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { TourConfig } from '@cueline/schema';
import { createCueline } from '../src';
import type { TourProgress } from '../src';

beforeEach(() => {
  document.body.replaceChildren();
  window.matchMedia = vi.fn().mockReturnValue({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() });
  Element.prototype.scrollIntoView = vi.fn();
});

const target = (id: string) => {
  const node = document.createElement('button');
  node.id = id;
  node.textContent = id;
  document.body.append(node);
  return node;
};

const tour = (overrides: Partial<TourConfig> = {}): TourConfig => ({
  id: 'welcome',
  version: 1,
  mode: 'tour',
  defaults: { animation: 'none' },
  steps: [
    { id: 'one', target: '#one', title: 'First', body: 'First body' },
    { id: 'two', target: '#two', title: 'Second', body: 'Second body' },
  ],
  ...overrides,
});

describe('Cueline engine', () => {
  it('runs, navigates, and completes an accessible tour', async () => {
    target('one');
    target('two');
    const storage = new Map<string, TourProgress>();
    const cueline = createCueline({
      storage: {
        get: (id) => storage.get(id) ?? null,
        set: (id, progress) => void storage.set(id, progress),
        remove: (id) => void storage.delete(id),
      },
    });
    cueline.register(tour());
    expect(await cueline.start('welcome')).toBe(true);
    expect(cueline.getState()).toMatchObject({ activeTourId: 'welcome', stepIndex: 0, isRunning: true });
    expect(document.querySelector('.cl-popover')?.getAttribute('role')).toBe('dialog');
    expect(document.querySelector('.cl-popover')?.getAttribute('aria-modal')).toBe('true');
    await cueline.next();
    expect(cueline.getState().stepIndex).toBe(1);
    await cueline.next();
    expect(cueline.getState().isRunning).toBe(false);
    expect(storage.get('welcome')?.completedVersion).toBe(1);
    expect(document.querySelector('.cl-root')).toBeNull();
    cueline.destroy();
  });

  it('shows only steps added since the completed version with onlyNew', async () => {
    target('one');
    target('two');
    const progress: TourProgress = { completedVersion: 1, seenStepIds: ['one'] };
    const cueline = createCueline({ storage: { get: () => progress, set: vi.fn(), remove: vi.fn() } });
    cueline.register(tour({
      version: 2,
      steps: [
        { id: 'one', since: 1, target: '#one', title: 'Old', body: '' },
        { id: 'two', since: 2, target: '#two', title: 'New', body: '' },
      ],
    }));
    await cueline.start('welcome', { onlyNew: true });
    expect(cueline.getState().stepIndex).toBe(1);
    expect(document.querySelector('.cl-title')?.textContent).toBe('New');
    cueline.destroy();
  });

  it('skips missing targets and evaluates application conditions', async () => {
    target('two');
    const cueline = createCueline({ context: { role: 'member' } });
    cueline.register(tour({
      steps: [
        { id: 'hidden', target: '#two', when: { role: 'admin' }, title: 'Hidden', body: '' },
        { id: 'missing', target: '#missing', title: 'Missing', body: '' },
        { id: 'two', target: '#two', title: 'Visible', body: '' },
      ],
    }));
    await cueline.start('welcome');
    expect(cueline.getState().stepIndex).toBe(2);
    expect(document.querySelector('.cl-title')?.textContent).toBe('Visible');
    cueline.destroy();
  });

  it('waits for a target that mounts after the step starts', async () => {
    const cueline = createCueline();
    cueline.register(tour({
      steps: [{ id: 'late', target: '#late', waitForTargetMs: 500, title: 'Late', body: '' }],
    }));
    const started = cueline.start('welcome');
    await new Promise((resolve) => setTimeout(resolve, 20));
    target('late');
    expect(await started).toBe(true);
    expect(cueline.getState()).toMatchObject({ isRunning: true, stepIndex: 0 });
    expect(document.querySelector('.cl-title')?.textContent).toBe('Late');
    cueline.destroy();
  });

  it('renders safe media with a resolved alt text', async () => {
    target('one');
    const cueline = createCueline({
      resolveText: (value) => value.startsWith('$t:') ? 'Preview alt' : value,
    });
    cueline.register(tour({
      steps: [{
        id: 'media',
        target: '#one',
        title: 'Media',
        body: '',
        media: { type: 'image', src: '/preview.svg', alt: '$t:preview.alt', aspectRatio: '16/9' },
      }],
    }));
    await cueline.start('welcome');
    const image = document.querySelector('.cl-media') as HTMLImageElement;
    expect(image.getAttribute('src')).toBe('/preview.svg');
    expect(image.alt).toBe('Preview alt');
    expect(image.style.aspectRatio).toBe('16 / 9');
    cueline.destroy();
  });

  it('renders a centered step when missingTarget is center', async () => {
    const cueline = createCueline();
    cueline.register(tour({
      steps: [{ id: 'missing', target: '#missing', missingTarget: 'center', title: 'Centered', body: '' }],
    }));
    await cueline.start('welcome');
    expect(cueline.getState().isRunning).toBe(true);
    expect(document.querySelector('.cl-popover')?.getAttribute('data-placement')).toBe('center');
    cueline.destroy();
  });

  it('previews a configuration without touching stored progress', async () => {
    target('one');
    target('two');
    const progress: TourProgress = { completedVersion: 1, seenStepIds: ['one'] };
    const set = vi.fn();
    const cueline = createCueline({ storage: { get: () => progress, set, remove: vi.fn() } });
    expect(await cueline.preview(tour())).toBe(true);
    await cueline.next();
    await cueline.next();
    expect(cueline.getState().isRunning).toBe(false);
    expect(set).not.toHaveBeenCalled();
    expect(progress).toEqual({ completedVersion: 1, seenStepIds: ['one'] });
    cueline.destroy();
  });

  it('limits interaction to spotlighted elements and the popover when allowInteraction is true', async () => {
    const one = target('one');
    const outside = document.createElement('button');
    document.body.append(outside);
    const insideClick = vi.fn();
    const outsideClick = vi.fn();
    one.addEventListener('click', insideClick);
    outside.addEventListener('click', outsideClick);
    const cueline = createCueline();
    cueline.register(tour({
      steps: [{ id: 'one', target: '#one', title: '', body: '', allowInteraction: true }],
    }));
    await cueline.start('welcome');
    outside.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    expect(outsideClick).not.toHaveBeenCalled();
    one.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    expect(insideClick).toHaveBeenCalled();
    expect(document.querySelector('.cl-popover')?.getAttribute('aria-modal')).toBe('false');
    cueline.destroy();
  });

  it('keeps the popover above a custom overlay z-index', async () => {
    target('one');
    const cueline = createCueline({ zIndex: 20000 });
    cueline.register(tour({ steps: [{ id: 'one', target: '#one', title: '', body: '' }] }));
    await cueline.start('welcome');
    expect((document.querySelector('.cl-popover') as HTMLElement).style.zIndex).toBe('20001');
    expect((document.querySelector('.cl-root') as HTMLElement).style.getPropertyValue('--cl-z-index')).toBe('20000');
    cueline.destroy();
  });

  it('keeps Tab inside the popover when interaction is blocked', async () => {
    target('one');
    const cueline = createCueline();
    cueline.register(tour({ steps: [{ id: 'one', target: '#one', title: '', body: '' }] }));
    await cueline.start('welcome');
    const popover = document.querySelector('.cl-popover') as HTMLElement;
    expect(document.activeElement).toBe(popover);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true }));
    expect(document.activeElement?.className).toBe('cl-skip');
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, bubbles: true, cancelable: true }));
    expect(document.activeElement?.className).toBe('cl-next');
    cueline.destroy();
  });

  it('switches built-in labels and announcements at runtime', async () => {
    target('one');
    target('two');
    const cueline = createCueline({ locale: 'en' });
    cueline.register(tour({
      steps: [
        { id: 'one', target: '#one', title: 'Поле', body: '' },
        { id: 'two', target: '#two', title: 'Второй', body: '' },
      ],
    }));
    await cueline.start('welcome');
    expect(document.querySelector('.cl-next')?.textContent).toBe('Next');
    expect(document.querySelector('.cl-popover')?.getAttribute('lang')).toBe('en');
    expect(document.querySelector('.cl-sr-only')?.textContent).toBe('Step 1 of 2: Поле');
    cueline.setLocale('ru');
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(document.querySelector('.cl-next')?.textContent).toBe('Далее');
    expect(document.querySelector('.cl-skip')?.textContent).toBe('Пропустить');
    expect(document.querySelector('.cl-popover')?.getAttribute('lang')).toBe('ru');
    expect(document.querySelector('.cl-sr-only')?.textContent).toBe('Шаг 1 из 2: Поле');
    cueline.destroy();
  });

  it('does not render the first popover until scroll and mask work finishes', async () => {
    target('one');
    const cueline = createCueline();
    cueline.register(tour({ defaults: { animation: 'morph' }, steps: [{ id: 'one', target: '#one', title: 'One', body: '' }] }));
    const starting = cueline.start('welcome');
    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(document.querySelector('.cl-popover')).toBeNull();
    expect(await starting).toBe(true);
    expect(document.querySelector('.cl-popover')).not.toBeNull();
    cueline.destroy();
  });

  it('hides the old popover before morphing and reveals the new one afterwards', async () => {
    target('one');
    target('two');
    const cueline = createCueline();
    cueline.register(tour({ defaults: { animation: 'morph' } }));
    await cueline.start('welcome');
    const previous = document.querySelector('.cl-popover') as HTMLElement;
    const advancing = cueline.next();
    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(previous.classList.contains('cl-leaving')).toBe(true);
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(document.querySelector('.cl-popover')).toBeNull();
    await advancing;
    const current = document.querySelector('.cl-popover') as HTMLElement;
    expect(current).not.toBe(previous);
    expect(current.classList.contains('cl-awaiting-reveal')).toBe(false);
    expect(cueline.getState().stepIndex).toBe(1);
    cueline.destroy();
  });

  it('announces step changes in the configured locale', async () => {
    target('one');
    const cueline = createCueline({ locale: 'ru' });
    cueline.register(tour({ steps: [{ id: 'one', target: '#one', title: 'Поле', body: '' }] }));
    await cueline.start('welcome');
    expect(document.querySelector('.cl-sr-only')?.textContent).toBe('Шаг 1 из 1: Поле');
    cueline.destroy();
  });

  it('uses the document background when the body background is transparent', async () => {
    target('one');
    const style = (element: Element) => ({
      backgroundColor: element === document.body ? 'rgba(0, 0, 0, 0)' : 'rgb(255, 255, 255)',
      colorScheme: 'normal',
      borderTopLeftRadius: '0px',
    }) as CSSStyleDeclaration;
    const spy = vi.spyOn(window, 'getComputedStyle').mockImplementation((element) => style(element as Element));
    const cueline = createCueline();
    cueline.register(tour({ steps: [{ id: 'one', target: '#one', title: '', body: '' }] }));
    await cueline.start('welcome');
    expect(document.querySelector('.cl-popover')?.getAttribute('data-theme')).toBe('light');
    spy.mockRestore();
    cueline.destroy();
  });
});
