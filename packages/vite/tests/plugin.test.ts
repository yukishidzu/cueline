import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { ViteDevServer } from 'vite';
import { describe, expect, it, vi } from 'vitest';
import { cueline } from '../src';

const compile = (source: string, id = '/welcome.cueline.yaml') => {
  const plugin = cueline();
  if (typeof plugin.transform !== 'function') throw new Error('Missing transform hook');
  const transform = plugin.transform as unknown as (
    this: { error: (message: string) => never },
    source: string,
    id: string,
  ) => { code: string; map: null } | null;
  return transform.call({ error: (message: string) => { throw new Error(message); } }, source, id);
};

describe('Cueline Vite plugin', () => {
  it('compiles YAML into a validated JavaScript object', () => {
    const result = compile('id: welcome\nsteps:\n  - id: intro\n    title: Welcome\n');
    expect(result).toMatchObject({ map: null });
    expect(result?.code).toContain('"version":1');
    expect(result?.code).toContain('"id":"welcome"');
  });

  it('compiles JSON without shipping YAML to the browser', () => {
    const result = compile('{"id":"welcome","steps":[{"id":"intro"}]}', '/welcome.cueline.json');
    expect(result?.code).toContain('export default');
  });

  it('reports schema errors with a YAML source line', () => {
    expect(() => compile('id: welcome\nsteps:\n  - id: intro\n    unknown: true\n')).toThrow(/welcome\.cueline\.yaml:4:\d+.*unknown.*Unrecognized key/);
  });

  it('rejects malformed JSON and unsafe media', () => {
    expect(() => compile('{', '/broken.cueline.json')).toThrow(/broken\.cueline\.json/);
    expect(() => compile('id: bad\nsteps:\n  - id: bad\n    media:\n      type: image\n      src: javascript:alert(1)\n')).toThrow(/Only HTTP\(S\)/);
  });

  it('ignores regular YAML files', () => {
    const plugin = cueline();
    if (typeof plugin.transform !== 'function') throw new Error('Missing transform hook');
    const transform = plugin.transform as unknown as (source: string, id: string) => unknown;
    expect(transform('key: value', '/regular.yaml')).toBeNull();
  });

  it('compiles unified cueline.config.yaml bundle files with global settings and multiple tours', () => {
    const result = compile(
      'locale: ru\nstyle:\n  preset: tabletop\ntours:\n  - id: board\n    mode: beacons\n    steps:\n      - id: deck\n        target: "#deck"\n        title: Deck\n',
      '/src/cueline.config.yaml',
    );
    expect(result?.code).toContain('"preset":"tabletop"');
    expect(result?.code).toContain('"mode":"beacons"');
  });

  it('lists and attaches steps to a unified cueline.config.yaml file on disk via DevTools middleware', async () => {
    const tempRoot = await mkdtemp('/tmp/cueline-vite-test-');
    try {
      await mkdir(join(tempRoot, 'src'), { recursive: true });
      await writeFile(
        join(tempRoot, 'src/cueline.config.yaml'),
        'version: 1\ntours:\n  - id: tabletop\n    mode: tour\n    steps:\n      - id: dice\n        target: "#dice"\n        title: Roll\n',
        'utf8',
      );

      let middleware: ((req: unknown, res: unknown, next: () => void) => Promise<void>) | undefined;
      const plugin = cueline({ devtools: true });
      const configure = plugin.configureServer as unknown as (server: ViteDevServer) => void;
      configure({
        config: { root: tempRoot },
        middlewares: {
          use: (fn: typeof middleware) => {
            middleware = fn;
          },
        },
        moduleGraph: { getModulesByFile: () => undefined, invalidateModule: vi.fn() },
        ws: { send: vi.fn() },
      } as unknown as ViteDevServer);

      const callApi = async (method: string, url: string, payload?: unknown) => {
        let status = 200;
        let body = '';
        const listeners: Record<string, Array<(arg?: unknown) => void>> = {};
        const req = {
          method,
          url,
          on(event: string, cb: (arg?: unknown) => void) {
            listeners[event] = listeners[event] ?? [];
            listeners[event]!.push(cb);
          },
        };
        const res = {
          set statusCode(code: number) { status = code; },
          get statusCode() { return status; },
          setHeader: vi.fn(),
          end(chunk?: string) { body = chunk ?? ''; },
        };
        const pending = middleware!(req, res, vi.fn());
        if (payload !== undefined) {
          for (const cb of listeners['data'] ?? []) cb(JSON.stringify(payload));
        }
        for (const cb of listeners['end'] ?? []) cb();
        await pending;
        return { status, json: JSON.parse(body) as Record<string, unknown> };
      };

      const listed = await callApi('GET', '/__cueline/api/files');
      expect(listed.status).toBe(200);
      expect((listed.json.files as unknown[]).length).toBe(1);

      const attached = await callApi('POST', '/__cueline/api/attach', {
        path: 'src/cueline.config.yaml',
        tourId: 'tabletop',
        action: 'new-step',
        step: {
          id: 'play-card',
          target: '.tabletop-card',
          title: 'Play a card',
          body: 'Click a card in hand',
          advanceOn: { event: 'click' },
        },
      });
      expect(attached.status).toBe(200);
      const savedDisk = await readFile(join(tempRoot, 'src/cueline.config.yaml'), 'utf8');
      expect(savedDisk).toContain('play-card');
      expect(savedDisk).toContain('.tabletop-card');

      // Ensure path traversal outside project root is blocked
      const blocked = await callApi('POST', '/__cueline/api/save', {
        path: '../outside.cueline.yaml',
        config: { id: 'x', steps: [{ id: 's1' }] },
      });
      expect(blocked.status).toBe(403);

      // Ensure media upload writes binary file to public/cueline/
      const mediaRes = await callApi('POST', '/__cueline/api/media', {
        filename: 'demo.gif',
        dataUrl: 'data:image/gif;base64,R0lGODlhAQABAAAAACw=',
      });
      expect(mediaRes.status).toBe(200);
      expect(mediaRes.json.src).toBe('/cueline/demo.gif');
      const writtenMedia = await readFile(join(tempRoot, 'public/cueline/demo.gif'), 'utf8');
      expect(writtenMedia.startsWith('GIF89a')).toBe(true);

      // Ensure injectClient defaults to false so no UI is injected into host pages
      const htmlHook = plugin.transformIndexHtml as unknown as () => unknown;
      expect(htmlHook()).toBeUndefined();
    } finally {
      await rm(tempRoot, { recursive: true, force: true });
    }
  });
});
