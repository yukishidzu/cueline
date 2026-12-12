import type { CuelineEvent } from '@cueline/core';
import {
  analyzeElement,
  createInPageTransport,
  isDevtoolsOrCuelineNode,
} from '@cueline/devtools';
import type { DevtoolsTransport, InspectedElementInfo } from '@cueline/devtools';

export interface PageAgentJob {
  status: 'pending' | 'done' | 'error';
  result?: unknown;
  error?: string;
}

export interface AgentPollBundle {
  installed?: boolean;
  events: CuelineEvent[];
  pickState: { active: boolean; items: InspectedElementInfo[]; version: number };
}

export interface CuelinePageAgent {
  readonly version: '0.3.0';
  callAsync(method: keyof DevtoolsTransport, args: unknown[]): string;
  callSync(method: 'cancelPick' | 'releaseStudio', args: unknown[]): unknown;
  pollJob(jobId: string): PageAgentJob;
  inspectNode(node: unknown): { info: InspectedElementInfo | null; matchingTours: Array<{ tourId: string; stepId: string }> };
  drainState(): AgentPollBundle;
}

declare global {
  interface Window {
    __CUELINE_DEVTOOLS_AGENT__?: CuelinePageAgent;
  }
}

export function installPageAgent(): CuelinePageAgent {
  if (typeof window !== 'undefined' && window.__CUELINE_DEVTOOLS_AGENT__) {
    return window.__CUELINE_DEVTOOLS_AGENT__;
  }

  const transport = createInPageTransport();
  const jobs = new Map<string, PageAgentJob>();
  const pendingEvents: CuelineEvent[] = [];
  let latestPickState: { active: boolean; items: InspectedElementInfo[]; version: number } = {
    active: false,
    items: [],
    version: 0,
  };
  let jobCounter = 0;
  let lastHeartbeat = 0;

  const markStudioHeartbeat = () => {
    lastHeartbeat = Date.now();
    window.__CUELINE_BRIDGE__?.setStudioActive?.(true);
  };

  const releaseStudioLock = () => {
    lastHeartbeat = 0;
    transport.cancelPick();
    latestPickState = { active: false, items: [], version: latestPickState.version + 1 };
    if (window.__CUELINE_BRIDGE__?.getState().isPreview) {
      window.__CUELINE_BRIDGE__.stop();
    }
    window.__CUELINE_BRIDGE__?.setStudioActive?.(false);
  };

  if (typeof window !== 'undefined') {
    window.addEventListener('cueline:bridge-ready', () => {
      if (lastHeartbeat > 0 && Date.now() - lastHeartbeat <= 2500) {
        window.__CUELINE_BRIDGE__?.setStudioActive?.(true);
      }
    });
    window.setInterval(() => {
      if (lastHeartbeat > 0 && Date.now() - lastHeartbeat > 2500) {
        releaseStudioLock();
      }
    }, 1000);
  }

  transport.onUpdate((event) => {
    if (event) {
      pendingEvents.push(event);
      if (pendingEvents.length > 60) pendingEvents.shift();
    }
  });

  transport.onMultiPickProgress?.((items) => {
    latestPickState = { active: true, items, version: latestPickState.version + 1 };
  });

  const agent: CuelinePageAgent = {
    version: '0.3.0',

    callAsync(method, args) {
      markStudioHeartbeat();
      const id = `job-${++jobCounter}`;
      jobs.set(id, { status: 'pending' });
      const fn = (transport as unknown as Record<string, (...a: unknown[]) => Promise<unknown>>)[method];
      if (typeof fn !== 'function') {
        jobs.set(id, { status: 'error', error: `Unknown transport method: ${String(method)}` });
        return id;
      }
      Promise.resolve(fn.apply(transport, args))
        .then((result) => {
          if (method === 'pickElements' || method === 'finishPick') {
            latestPickState = { active: false, items: latestPickState.items, version: latestPickState.version };
          }
          jobs.set(id, { status: 'done', result });
        })
        .catch((err) => {
          if (method === 'pickElements' || method === 'finishPick') {
            latestPickState = { active: false, items: latestPickState.items, version: latestPickState.version };
          }
          jobs.set(id, { status: 'error', error: err instanceof Error ? err.message : String(err) });
        });
      return id;
    },

    callSync(method) {
      if (method === 'cancelPick') {
        transport.cancelPick();
        latestPickState = { active: false, items: [], version: latestPickState.version + 1 };
      } else if (method === 'releaseStudio') {
        releaseStudioLock();
      }
      return true;
    },

    pollJob(jobId) {
      const entry = jobs.get(jobId);
      if (!entry) return { status: 'error', error: 'Job not found' };
      if (entry.status !== 'pending') {
        jobs.delete(jobId);
      }
      return entry;
    },

    inspectNode(node) {
      if (!(node instanceof Element) || isDevtoolsOrCuelineNode(node)) {
        return { info: null, matchingTours: [] };
      }
      const info = analyzeElement(node);
      const matchingTours: Array<{ tourId: string; stepId: string }> = [];
      const registered = window.__CUELINE_BRIDGE__?.getRegisteredTours() ?? [];
      for (const entry of registered) {
        for (const step of entry.config.steps) {
          const selectors = step.targets ? step.targets.map((t) => t.selector) : step.target ? [step.target] : [];
          for (const sel of selectors) {
            try {
              if (node.matches(sel)) {
                matchingTours.push({ tourId: entry.id, stepId: step.id });
              }
            } catch {
              // ignore invalid selector
            }
          }
        }
      }
      return { info, matchingTours };
    },

    drainState() {
      markStudioHeartbeat();
      return {
        installed: true,
        events: pendingEvents.splice(0, pendingEvents.length),
        pickState: latestPickState,
      };
    },
  };

  if (typeof window !== 'undefined') {
    window.__CUELINE_DEVTOOLS_AGENT__ = agent;
  }
  return agent;
}

if (typeof window !== 'undefined') {
  installPageAgent();
}
