import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { CuelineProvider, CuelineTrigger } from '../src';

describe('React adapter SSR', () => {
  it('renders on a server without browser globals', () => {
    const html = renderToString(
      <CuelineProvider tours={[{ id: 'welcome', version: 1, mode: 'tour', steps: [{ id: 'intro', title: 'Hi', body: '' }] }]}>
        <CuelineTrigger tour="welcome">Start tour</CuelineTrigger>
      </CuelineProvider>,
    );
    expect(html).toContain('Start tour');
    expect(typeof window).toBe('undefined');
  });
});
