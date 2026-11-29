import { describe, expect, it } from 'vitest';
import { parseTourConfig, safeParseTourConfig } from '../src';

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

  it('accepts overlap, floating, and draggable step options', () => {
    const tour = parseTourConfig({
      ...minimalTour,
      steps: [{
        id: 'floating',
        target: '#one',
        overlap: 'allow',
        floating: true,
        floatingPosition: 'bottom-left',
        draggable: true,
      }],
    });
    expect(tour.steps[0]).toMatchObject({
      overlap: 'allow',
      floating: true,
      floatingPosition: 'bottom-left',
      draggable: true,
    });
  });

  it('rejects unsafe media sources and unknown fields', () => {
    expect(safeParseTourConfig({
      ...minimalTour,
      steps: [{ id: 'bad', media: { type: 'image', src: 'javascript:alert(1)' } }],
    }).success).toBe(false);
    expect(safeParseTourConfig({ ...minimalTour, unknown: true }).success).toBe(false);
  });
});
