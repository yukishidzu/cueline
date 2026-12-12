import { mkdir, readdir, readFile, stat, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { basename, dirname, extname, relative, resolve, sep } from 'node:path';
import { isCuelineBundle, safeParseCuelineFile } from '@cueline/schema';
import type { CuelineBundleConfig, CuelineFileConfig, TourConfig, TourStep } from '@cueline/schema';
import type { Plugin, ViteDevServer } from 'vite';
import { Document, LineCounter, parseDocument, stringify } from 'yaml';

interface HttpRequestLike {
  url?: string;
  method?: string;
  on(event: 'data', listener: (chunk: Uint8Array | string) => void): void;
  on(event: 'end', listener: () => void): void;
  on(event: 'error', listener: (err: unknown) => void): void;
}

interface HttpResponseLike {
  statusCode: number;
  setHeader(name: string, value: string): void;
  end(body?: string): void;
}

const defaultConfigMatcher = /(?:^|[/\\])(?:cueline\.config|.*\.cueline)\.(yaml|yml|json)(?:$|\?)/;
const cleanId = (id: string) => id.split('?')[0]!;
const VIRTUAL_DEVTOOLS_ID = 'virtual:cueline-devtools';
const RESOLVED_VIRTUAL_DEVTOOLS_ID = `\0${VIRTUAL_DEVTOOLS_ID}`;

export interface CuelineViteOptions {
  include?: RegExp;
  devtools?: boolean;
  injectClient?: boolean;
}

const ignoredDirs = new Set(['node_modules', '.git', 'dist', 'build', '.next', '.turbo', 'coverage']);

async function findConfigFiles(dir: string, matcher: RegExp, results: string[] = []): Promise<string[]> {
  let entries;
  try {
    entries = await readdir(dir, { withFileTypes: true });
  } catch {
    return results;
  }
  for (const entry of entries) {
    if (entry.isDirectory()) {
      if (!ignoredDirs.has(entry.name)) {
        await findConfigFiles(resolve(dir, entry.name), matcher, results);
      }
    } else if (entry.isFile()) {
      const fullPath = resolve(dir, entry.name);
      if (matcher.test(fullPath)) results.push(fullPath);
    }
  }
  return results;
}

function readJsonBody(req: HttpRequestLike): Promise<unknown> {
  return new Promise((resolveBody, rejectBody) => {
    const chunks: string[] = [];
    const decoder = new TextDecoder();
    req.on('data', (chunk) => {
      chunks.push(typeof chunk === 'string' ? chunk : decoder.decode(chunk, { stream: true }));
    });
    req.on('end', () => {
      try {
        chunks.push(decoder.decode());
        const raw = chunks.join('');
        resolveBody(raw ? JSON.parse(raw) : {});
      } catch (err) {
        rejectBody(err);
      }
    });
    req.on('error', rejectBody);
  });
}

function sendJson(res: HttpResponseLike, status: number, payload: unknown): void {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(payload));
}

function safeResolveInRoot(root: string, targetRelative: string): string | null {
  const normalizedRoot = resolve(root);
  const candidate = resolve(normalizedRoot, targetRelative);
  if (candidate !== normalizedRoot && !candidate.startsWith(`${normalizedRoot}${sep}`)) {
    return null;
  }
  return candidate;
}

function stripUndefined(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(stripUndefined);
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) {
      if (v !== undefined) out[k] = stripUndefined(v);
    }
    return out;
  }
  return value;
}

function formatConfigContent(
  config: CuelineFileConfig,
  format: 'yaml' | 'json',
  existingSource?: string,
): string {
  const cleaned = stripUndefined(config);
  if (format === 'json') {
    return `${JSON.stringify(cleaned, null, 2)}\n`;
  }
  const headerLine = existingSource
    ?.split('\n')
    .find((line) => line.trim().startsWith('# yaml-language-server:'))
    ?? '# yaml-language-server: $schema=./node_modules/@cueline/schema/schema.json';
  const doc = new Document(cleaned);
  return `${headerLine}\n${stringify(doc, { lineWidth: 100 })}`;
}

function invalidateConfigInVite(server: ViteDevServer, fullPath: string): void {
  const modules = server.moduleGraph.getModulesByFile(fullPath);
  if (modules) {
    for (const mod of modules) {
      server.moduleGraph.invalidateModule(mod);
    }
  }
  server.ws.send({ type: 'full-reload' });
}

export function cueline(options: CuelineViteOptions = {}): Plugin {
  const matcher = options.include ?? defaultConfigMatcher;
  const enableDevtools = options.devtools ?? true;
  const injectClient = options.injectClient ?? false;
  let isServe = false;
  let hasDevtoolsPkg = false;

  return {
    name: 'cueline',
    enforce: 'pre',

    configResolved(resolved) {
      isServe = resolved.command === 'serve';
      if (isServe && enableDevtools && injectClient) {
        try {
          const req = createRequire(resolve(resolved.root, 'package.json'));
          req.resolve('@cueline/devtools');
          hasDevtoolsPkg = true;
        } catch {
          try {
            const localReq = createRequire(import.meta.url);
            localReq.resolve('@cueline/devtools');
            hasDevtoolsPkg = true;
          } catch {
            hasDevtoolsPkg = false;
          }
        }
      }
    },

    resolveId(id) {
      if (id === VIRTUAL_DEVTOOLS_ID) return RESOLVED_VIRTUAL_DEVTOOLS_ID;
      return null;
    },

    load(id) {
      if (id === RESOLVED_VIRTUAL_DEVTOOLS_ID) {
        return `import { mountCuelineDevtools } from '@cueline/devtools';\nif (typeof window !== 'undefined') { mountCuelineDevtools(); }\n`;
      }
      return null;
    },

    transformIndexHtml() {
      if (!isServe || !enableDevtools || !injectClient || !hasDevtoolsPkg) return;
      return [
        {
          tag: 'script',
          attrs: { type: 'module', src: `/@id/__x00__${VIRTUAL_DEVTOOLS_ID}` },
          injectTo: 'body',
        },
      ];
    },

    configureServer(server) {
      if (!enableDevtools) return;

      server.middlewares.use(async (rawReq, rawRes, next) => {
        const req = rawReq as unknown as HttpRequestLike;
        const res = rawRes as unknown as HttpResponseLike;
        const url = req.url?.split('?')[0];
        if (!url?.startsWith('/__cueline/api/')) {
          next();
          return;
        }

        const root = server.config.root;

        if (req.method === 'GET' && url === '/__cueline/api/files') {
          try {
            const discovered = await findConfigFiles(root, matcher);
            const files = [];
            for (const fullPath of discovered) {
              try {
                const raw = await readFile(fullPath, 'utf8');
                const isJson = extname(fullPath).toLowerCase() === '.json';
                const parsedRaw = isJson ? JSON.parse(raw) : parseDocument(raw).toJS();
                const validated = safeParseCuelineFile(parsedRaw);
                if (validated.success) {
                  files.push({
                    path: relative(root, fullPath).split(sep).join('/'),
                    format: isJson ? 'json' : 'yaml',
                    isBundle: isCuelineBundle(validated.data),
                    config: validated.data,
                  });
                }
              } catch {
                // Skip invalid or unreadable draft files while listing
              }
            }
            sendJson(res, 200, { ok: true, files });
          } catch (err) {
            sendJson(res, 500, { ok: false, error: err instanceof Error ? err.message : 'Failed to list files' });
          }
          return;
        }

        if (req.method === 'POST' && url === '/__cueline/api/save') {
          try {
            const body = (await readJsonBody(req)) as {
              path?: string;
              format?: 'yaml' | 'json';
              config?: unknown;
            };
            if (!body.path || !body.config) {
              sendJson(res, 400, { ok: false, error: 'Missing path or config payload' });
              return;
            }
            const fullPath = safeResolveInRoot(root, body.path);
            if (!fullPath) {
              sendJson(res, 403, { ok: false, error: 'Target path must stay within project root' });
              return;
            }
            const validated = safeParseCuelineFile(body.config);
            if (!validated.success) {
              const issue = validated.error.issues[0];
              sendJson(res, 400, {
                ok: false,
                error: `${issue?.path.join('.') || 'config'}: ${issue?.message ?? 'Validation error'}`,
              });
              return;
            }
            let existingSource: string | undefined;
            try {
              existingSource = await readFile(fullPath, 'utf8');
            } catch {
              existingSource = undefined;
            }
            const fmt: 'yaml' | 'json' = body.format ?? (fullPath.endsWith('.json') ? 'json' : 'yaml');
            const content = formatConfigContent(validated.data, fmt, existingSource);
            await mkdir(dirname(fullPath), { recursive: true });
            await writeFile(fullPath, content, 'utf8');
            invalidateConfigInVite(server, fullPath);
            sendJson(res, 200, {
              ok: true,
              path: relative(root, fullPath).split(sep).join('/'),
              config: validated.data,
            });
          } catch (err) {
            sendJson(res, 500, { ok: false, error: err instanceof Error ? err.message : 'Failed to save config' });
          }
          return;
        }

        if (req.method === 'POST' && url === '/__cueline/api/attach') {
          try {
            const body = (await readJsonBody(req)) as {
              path?: string;
              tourId?: string;
              tourMode?: 'tour' | 'coach' | 'beacons';
              action?: 'new-step' | 'replace-target' | 'add-multi-target';
              stepIndex?: number;
              step?: TourStep;
              selector?: string;
              createAsBundle?: boolean;
            };
            if (!body.path || !body.tourId) {
              sendJson(res, 400, { ok: false, error: 'Missing path or tourId' });
              return;
            }
            const fullPath = safeResolveInRoot(root, body.path);
            if (!fullPath) {
              sendJson(res, 403, { ok: false, error: 'Target path must stay within project root' });
              return;
            }

            let existingSource: string | undefined;
            let fileExists = false;
            try {
              await stat(fullPath);
              existingSource = await readFile(fullPath, 'utf8');
              fileExists = true;
            } catch {
              fileExists = false;
            }

            const isJson = fullPath.endsWith('.json');
            let currentData: CuelineFileConfig;

            if (fileExists && existingSource) {
              const rawObj = isJson ? JSON.parse(existingSource) : parseDocument(existingSource).toJS();
              currentData = safeParseCuelineFile(rawObj).success
                ? safeParseCuelineFile(rawObj).data!
                : { id: body.tourId, version: 1, mode: body.tourMode ?? 'tour', steps: [] };
            } else if (body.createAsBundle) {
              currentData = {
                version: 1,
                tours: [{ id: body.tourId, version: 1, mode: body.tourMode ?? 'tour', steps: [] }],
              } satisfies CuelineBundleConfig;
            } else {
              currentData = {
                id: body.tourId,
                version: 1,
                mode: body.tourMode ?? 'tour',
                steps: [],
              } satisfies TourConfig;
            }

            const mutateTour = (tour: TourConfig) => {
              const sel = body.selector ?? 'body';
              const idx = body.stepIndex ?? 0;
              if (body.action === 'replace-target' && tour.steps[idx]) {
                delete tour.steps[idx]!.targets;
                tour.steps[idx]!.target = sel;
              } else if (body.action === 'add-multi-target' && tour.steps[idx]) {
                const st = tour.steps[idx]!;
                const list = st.targets
                  ? [...st.targets]
                  : st.target
                    ? [{ selector: st.target, primary: true }]
                    : [];
                delete st.target;
                if (!list.some((t) => t.selector === sel)) {
                  list.push({ selector: sel, ...(list.length === 0 ? { primary: true } : {}) });
                }
                st.targets = list;
              } else if (body.step) {
                tour.steps.push(body.step);
              }
            };

            if (isCuelineBundle(currentData)) {
              let tour = currentData.tours.find((t) => t.id === body.tourId);
              if (!tour) {
                tour = { id: body.tourId, version: 1, mode: body.tourMode ?? 'tour', steps: [] };
                currentData.tours.push(tour);
              }
              mutateTour(tour);
            } else if (currentData.id === body.tourId) {
              mutateTour(currentData);
            } else {
              // Promote single-tour file into a multi-tour bundle when attaching a second tour!
              const newTour: TourConfig = {
                id: body.tourId,
                version: 1,
                mode: body.tourMode ?? 'tour',
                steps: [],
              };
              mutateTour(newTour);
              currentData = {
                version: 1,
                tours: [currentData, newTour],
              };
            }

            const validated = safeParseCuelineFile(currentData);
            if (!validated.success) {
              const issue = validated.error.issues[0];
              sendJson(res, 400, {
                ok: false,
                error: `${issue?.path.join('.') || 'config'}: ${issue?.message ?? 'Validation error'}`,
              });
              return;
            }

            const content = formatConfigContent(validated.data, isJson ? 'json' : 'yaml', existingSource);
            await mkdir(dirname(fullPath), { recursive: true });
            await writeFile(fullPath, content, 'utf8');
            invalidateConfigInVite(server, fullPath);
            sendJson(res, 200, {
              ok: true,
              path: relative(root, fullPath).split(sep).join('/'),
              config: validated.data,
            });
          } catch (err) {
            sendJson(res, 500, { ok: false, error: err instanceof Error ? err.message : 'Failed to attach step' });
          }
          return;
        }

        if (req.method === 'POST' && url === '/__cueline/api/media') {
          try {
            const body = (await readJsonBody(req)) as { filename?: string; dataUrl?: string };
            if (!body.filename || !body.dataUrl) {
              sendJson(res, 400, { ok: false, error: 'Missing filename or dataUrl' });
              return;
            }
            const match = body.dataUrl.match(/^data:(image\/(?:png|jpeg|jpg|gif|webp|avif)|video\/(?:mp4|webm));base64,([a-zA-Z0-9+/=]+)$/);
            if (!match) {
              sendJson(res, 400, { ok: false, error: 'Unsupported or unsafe media data URL' });
              return;
            }
            const sanitizedName = basename(body.filename).replace(/[^a-zA-Z0-9._-]/g, '-').replace(/^\.+/, '') || 'media.png';
            const relPath = `public/cueline/${sanitizedName}`;
            const fullPath = safeResolveInRoot(root, relPath);
            if (!fullPath) {
              sendJson(res, 403, { ok: false, error: 'Target path must stay within project root' });
              return;
            }
            const binary = atob(match[2]!);
            const bytes = new Uint8Array(binary.length);
            for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
            await mkdir(dirname(fullPath), { recursive: true });
            await writeFile(fullPath, bytes);
            sendJson(res, 200, { ok: true, src: `/cueline/${sanitizedName}` });
          } catch (err) {
            sendJson(res, 500, { ok: false, error: err instanceof Error ? err.message : 'Failed to save media' });
          }
          return;
        }

        sendJson(res, 404, { ok: false, error: 'Unknown Cueline endpoint' });
      });
    },

    transform(source, id) {
      if (!matcher.test(id)) return null;
      const file = cleanId(id);
      const isJson = file.endsWith('.json');
      let input: unknown;
      let document: ReturnType<typeof parseDocument> | undefined;
      const lineCounter = new LineCounter();
      try {
        if (isJson) {
          input = JSON.parse(source);
        } else {
          document = parseDocument(source, { lineCounter, prettyErrors: false });
          if (document.errors.length) throw document.errors[0];
          input = document.toJS();
        }
      } catch (cause) {
        const error = cause as {
          message?: string;
          linePos?: { line: number; col: number } | [{ line: number; col: number }, { line: number; col: number }];
        };
        const position = Array.isArray(error.linePos) ? error.linePos[0] : error.linePos;
        const location = position ? `:${position.line}:${position.col}` : '';
        this.error(`${file}${location}: ${error.message ?? 'Invalid configuration'}`);
      }
      const result = safeParseCuelineFile(input);
      if (!result.success) {
        const issue = result.error.issues[0]!;
        const path = issue.code === 'unrecognized_keys' && issue.keys.length
          ? [...issue.path, issue.keys[0]!]
          : issue.path;
        let location = '';
        if (!isJson && document) {
          const node = document.getIn(path, true) as { range?: [number, number, number] } | undefined;
          if (node?.range) {
            const position = lineCounter.linePos(node.range[0]);
            location = `:${position.line}:${position.col}`;
          }
        }
        this.error(`${file}${location}: ${path.join('.') || 'tour'}: ${issue.message}`);
      }
      return {
        code: `export default ${JSON.stringify(result.data)};`,
        map: null,
      };
    },

    handleHotUpdate(context) {
      if (!matcher.test(context.file)) return;
      const modules = context.modules.length
        ? context.modules
        : [...(context.server.moduleGraph.getModulesByFile(context.file) ?? [])];
      for (const module of modules) context.server.moduleGraph.invalidateModule(module);
      return modules;
    },
  };
}

export default cueline;
