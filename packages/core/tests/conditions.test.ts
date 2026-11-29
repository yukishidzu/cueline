import { describe, expect, it } from 'vitest';
import { isStepEligible, matchesRoute, matchesWhen } from '../src/conditions';

describe('conditions and routes', () => {
  it('combines keys with AND and arrays with OR', () => {
    const when = { role: ['host', 'captain'], viewport: 'desktop' };
    expect(matchesWhen(when, { role: 'host' }, 'desktop')).toBe(true);
    expect(matchesWhen(when, { role: 'operative' }, 'desktop')).toBe(false);
    expect(matchesWhen(when, { role: 'host' }, 'mobile')).toBe(false);
  });

  it('selects only steps introduced after the completed version', () => {
    expect(isStepEligible({ id: 'old', title: '', body: '' }, {}, 'desktop', 1)).toBe(false);
    expect(isStepEligible({ id: 'new', since: 2, title: '', body: '' }, {}, 'desktop', 1)).toBe(true);
  });

  it('matches SPA route wildcards without crossing into other routes', () => {
    expect(matchesRoute('/room/*', '/room/cueline')).toBe(true);
    expect(matchesRoute('/room/*', '/settings')).toBe(false);
    expect(matchesRoute(undefined, '/anything')).toBe(true);
  });
});
