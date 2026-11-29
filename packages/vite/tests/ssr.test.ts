import { describe, expect, it } from 'vitest';

describe('Vite plugin SSR', () => {
  it('imports in a Node environment without browser globals', async () => {
    const { cueline } = await import('../src');
    expect(cueline().name).toBe('cueline');
    expect(typeof window).toBe('undefined');
  });
});
