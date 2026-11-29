import { describe, expect, it } from 'vitest';

describe('server-side rendering', () => {
  it('imports public modules without browser globals', async () => {
    const core = await import('../src/index');
    const devtools = await import('../src/devtools');
    expect(core.createCueline).toBeTypeOf('function');
    expect(devtools.installCuelineBridge).toBeTypeOf('function');
    expect(typeof window).toBe('undefined');
    expect(typeof document).toBe('undefined');
  });

  it('can create and destroy an instance on the server', () => {
    return import('../src/index').then(({ createCueline }) => {
      const cueline = createCueline();
      expect(cueline.getState().isRunning).toBe(false);
      cueline.destroy();
    });
  });
});
