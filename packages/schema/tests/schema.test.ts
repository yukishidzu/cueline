import { describe, expect, it } from 'vitest';
import { isCuelineBundle, parseCuelineFile, parseTourConfig, safeParseCuelineFile, safeParseTourConfig } from '../src';

const minimalTour = {
  id: 'welcome',
  steps: [{ id: 'board', target: '[data-cueline="board"]', title: 'Board' }],
};

describe('tourConfigSchema', () => {
  it('applies defaults to a minimal tour', () => {
    const tour = parseTourConfig(minimalTour);
    expect(tour.version).toBe(1);
    expect(tour.mode).toBe('tour');
    expect(tour.steps[0]?.body).toBe('');
  });

  it('accepts multi-target steps and conditions', () => {
    const tour = parseTourConfig({
      ...minimalTour,
      steps: [{
        id: 'collaboration',
        targets: [
          { selector: '#activity', primary: true },
          { selector: '#team', padding: 8 },
        ],
        when: { role: ['admin', 'manager'], viewport: 'desktop' },
      }],
    });
    expect(tour.steps[0]?.targets).toHaveLength(2);
  });

  it('rejects multiple primary targets', () => {
    const result = safeParseTourConfig({
      ...minimalTour,
      steps: [{ id: 'bad', targets: [
        { selector: '#one', primary: true },
        { selector: '#two', primary: true },
      ] }],
    });
    expect(result.success).toBe(false);
  });

  it('accepts overlap, floating, draggable, custom settings, and advanceOn options', () => {
    const tour = parseTourConfig({
      ...minimalTour,
      mode: 'coach',
      style: {
        preset: 'tabletop',
        accentColor: '#d9a441',
        backdropOpacity: 0.45,
        borderRadius: 16,
      },
      defaults: {
        showProgress: 'both',
        showClose: true,
        ringPulse: true,
        scroll: 'none',
      },
      steps: [{
        id: 'floating',
        target: '#one',
        overlap: 'allow',
        floating: true,
        floatingPosition: 'bottom-left',
        draggable: true,
        backdrop: false,
        advanceOn: { event: 'click', selector: '#roll-dice' },
        beaconPosition: 'top-right',
      }],
    });
    expect(tour.mode).toBe('coach');
    expect(tour.style?.preset).toBe('tabletop');
    expect(tour.steps[0]).toMatchObject({
      overlap: 'allow',
      floating: true,
      floatingPosition: 'bottom-left',
      draggable: true,
      backdrop: false,
      advanceOn: { event: 'click', selector: '#roll-dice' },
      beaconPosition: 'top-right',
    });
  });

  it('supports unified multi-tour Cueline bundle files', () => {
    const bundle = parseCuelineFile({
      locale: 'ru',
      theme: 'dark',
      style: { preset: 'tabletop', accentColor: '#e2b354' },
      defaults: { animation: 'morph', showProgress: 'dots' },
      tours: [
        minimalTour,
        {
          id: 'board-beacons',
          mode: 'beacons',
          steps: [{ id: 'deck', target: '#deck', title: 'Deck', body: 'Draw cards here' }],
        },
      ],
    });
    expect(isCuelineBundle(bundle)).toBe(true);
    if (isCuelineBundle(bundle)) {
      expect(bundle.tours).toHaveLength(2);
      expect(bundle.tours[1]?.mode).toBe('beacons');
    }
  });

  it('rejects unsafe media sources, unsafe CSS injection, and unknown fields', () => {
    expect(safeParseTourConfig({
      ...minimalTour,
      steps: [{ id: 'bad', media: { type: 'image', src: 'javascript:alert(1)' } }],
    }).success).toBe(false);
    expect(safeParseTourConfig({
      ...minimalTour,
      style: { accentColor: 'red; background: url(javascript:1)' },
    }).success).toBe(false);
    expect(safeParseTourConfig({ ...minimalTour, unknown: true }).success).toBe(false);
    expect(safeParseCuelineFile({ tours: [{ ...minimalTour, badKey: 1 }] }).success).toBe(false);
  });

  it('accepts lockScroll and extended gif/image/video media controls while rejecting svg data URLs', () => {
    const tour = parseTourConfig({
      ...minimalTour,
      defaults: { lockScroll: true },
      steps: [
        {
          id: 'gif-step',
          target: '#board',
          lockScroll: true,
          media: {
            type: 'gif',
            src: 'data:image/gif;base64,R0lGODlhAQABAAAAACw=',
            position: 'top',
            fit: 'contain',
            maxHeight: 240,
            controls: true,
            expandable: true,
          },
        },
      ],
    });
    expect(tour.defaults?.lockScroll).toBe(true);
    expect(tour.steps[0]?.media).toMatchObject({
      type: 'gif',
      position: 'top',
      fit: 'contain',
      maxHeight: 240,
      controls: true,
      expandable: true,
    });
    expect(safeParseTourConfig({
      ...minimalTour,
      steps: [{ id: 'svg-xss', media: { type: 'image', src: 'data:image/svg+xml;base64,PHN2Zz4=' } }],
    }).success).toBe(false);
  });
});
