import { safeParseTourConfig } from '@cueline/schema';
import type { Plugin } from 'vite';
import { LineCounter, parseDocument } from 'yaml';

const configFile = /\.cueline\.(yaml|yml|json)(?:$|\?)/;
const cleanId = (id: string) => id.split('?')[0]!;

export interface CuelineViteOptions {
  include?: RegExp;
}

export function cueline(options: CuelineViteOptions = {}): Plugin {
  const matcher = options.include ?? configFile;
  return {
    name: 'cueline',
    enforce: 'pre',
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
        const error = cause as { message?: string; linePos?: { line: number; col: number } | [{ line: number; col: number }, { line: number; col: number }] };
        const position = Array.isArray(error.linePos) ? error.linePos[0] : error.linePos;
        const location = position ? `:${position.line}:${position.col}` : '';
        this.error(`${file}${location}: ${error.message ?? 'Invalid configuration'}`);
      }
      const result = safeParseTourConfig(input);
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
