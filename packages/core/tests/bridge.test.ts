// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { createCueline } from '../src';
import { installCuelineBridge } from '../src/devtools';

describe('Bridge v1', () => {
  it('exposes tours, metadata, state, and subscriptions', async () => {
    const cueline = createCueline({
      context: { role: 'admin' },
      contextSchema: [{ key: 'role', values: ['admin', 'member'] }],
      actions: { openRules: vi.fn() },
    });
    cueline.register({ id: 'welcome', version: 1, mode: 'tour', steps: [{ id: 'one', title: '', body: '' }] });
    const cleanup = installCuelineBridge(cueline);
    const bridge = window.__CUELINE_BRIDGE__!;
    expect(bridge.protocolVersion).toBe(1);
    expect(bridge.getRegisteredTours()[0]?.id).toBe('welcome');
    expect(bridge.getHostMetadata()).toMatchObject({
      currentContext: { role: 'admin' },
      registeredActions: ['openRules'],
    });
    const listener = vi.fn();
    const unsubscribe = bridge.subscribe(listener);
    await bridge.previewConfig({ id: 'preview', version: 1, mode: 'tour', steps: [{ id: 'one', title: '', body: '' }] });
    expect(bridge.getState().activeTourId).toBe('preview');
    expect(listener).toHaveBeenCalled();
    unsubscribe();
    bridge.stop();
    expect(bridge.getState().isRunning).toBe(false);
    bridge.setStudioActive?.(true);
    expect(bridge.isStudioActive?.()).toBe(true);
    expect(await bridge.startTour('welcome')).toBe(false);
    bridge.setStudioActive?.(false);
    expect(bridge.isStudioActive?.()).toBe(false);
    cleanup();
    expect(window.__CUELINE_BRIDGE__).toBeUndefined();
    cueline.destroy();
  });
});
