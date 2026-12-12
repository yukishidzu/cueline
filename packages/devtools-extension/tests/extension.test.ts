// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { createCueline } from '@cueline/core';
import { installCuelineBridge } from '@cueline/core/devtools';
import type { DevtoolsTransport } from '@cueline/devtools';
import { createExtensionTransport } from '../src/extension-transport';
import type { AgentBridge } from '../src/extension-transport';
import { installPageAgent } from '../src/page-agent';

beforeEach(() => {
  document.body.replaceChildren();
  delete window.__CUELINE_DEVTOOLS_AGENT__;
  Element.prototype.scrollIntoView = () => undefined;
});

describe('@cueline/devtools-extension', () => {
  it('syncs Chrome DevTools $0 selection, snapshots, and media uploads over AgentBridge', async () => {
    const dice = document.createElement('button');
    dice.id = 'dice-roller';
    dice.className = 'tabletop-action gold';
    dice.setAttribute('data-cueline', 'dice');
    dice.textContent = 'Roll 2d6';
    document.body.append(dice);

    const cueline = createCueline({ locale: 'ru' });
    cueline.register({
      id: 'tabletop-tour',
      version: 1,
      mode: 'tour',
      defaults: { animation: 'none' },
      steps: [{ id: 'roll-step', target: "[data-cueline='dice']", title: 'Бросок', body: '' }],
    });
    const cleanBridge = installCuelineBridge(cueline);
    const agent = installPageAgent();

    const listeners: Array<() => void> = [];
    const currentDollarZero: { el: Element | null } = { el: dice };

    const mockBridge: AgentBridge = {
      async ensureAgent() {
        return undefined;
      },
      async callAsync(method: keyof DevtoolsTransport, args: unknown[]) {
        return agent.callAsync(method, args);
      },
      async callSync(method: 'cancelPick', args: unknown[]) {
        agent.callSync(method, args);
      },
      async pollJob(jobId: string) {
        return agent.pollJob(jobId);
      },
      async drainState() {
        return agent.drainState();
      },
      async inspectDollarZero() {
        return agent.inspectNode(currentDollarZero.el);
      },
      onDollarZeroChanged(cb: () => void) {
        listeners.push(cb);
        return () => {
          const idx = listeners.indexOf(cb);
          if (idx >= 0) listeners.splice(idx, 1);
        };
      },
      onTabChanged() {
        return () => undefined;
      },
    };

    const transport = createExtensionTransport(mockBridge);
    const snap = await transport.getSnapshot();
    expect(snap.connected).toBe(true);
    expect(snap.tours[0]?.id).toBe('tabletop-tour');
    expect(cueline.isStudioActive()).toBe(true);
    expect(await cueline.start('tabletop-tour')).toBe(false);

    const inspected = await transport.inspectDollarZero();
    expect(inspected.info?.smartSelector).toBe("[data-cueline='dice']");
    expect(inspected.matchingTours).toEqual([{ tourId: 'tabletop-tour', stepId: 'roll-step' }]);

    const selectedEvents: string[] = [];
    transport.onElementSelected((info, source) => {
      selectedEvents.push(`${source}:${info.smartSelector}`);
    });
    for (const cb of listeners) cb();
    await new Promise((r) => setTimeout(r, 30));
    expect(selectedEvents).toContain("devtools-elements:[data-cueline='dice']");
    expect(cueline.getState().isRunning).toBe(false);

    const uploaded = await transport.uploadMedia({
      filename: 'dice.gif',
      dataUrl: 'data:image/gif;base64,R0lGODlhAQABAAAAACw=',
    });
    expect(uploaded.ok).toBe(true);
    expect(uploaded.src).toContain('data:image/gif;base64,');

    transport.destroy();
    await new Promise((r) => setTimeout(r, 20));
    expect(cueline.isStudioActive()).toBe(false);
    expect(await cueline.start('tabletop-tour')).toBe(true);
    cleanBridge();
    cueline.destroy();
  });
});
