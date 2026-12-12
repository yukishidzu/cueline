import type {
  CuelineBundleConfig,
  CuelineFileConfig,
  StepDefaults,
  StyleConfig,
  TourConfig,
  TourStep,
} from '@cueline/schema';

const yamlKeyNeedsQuotes = (key: string) => !/^[a-zA-Z_][a-zA-Z0-9._-]*$/.test(key);

const formatScalar = (value: unknown): string => {
  if (typeof value === 'boolean' || typeof value === 'number') return String(value);
  const text = String(value ?? '');
  if (text === '') return '""';
  if (
    /^(true|false|null|yes|no|on|off|~|-?\d+(\.\d+)?)$/i.test(text) ||
    /[:#{}[\],&*!|>'"%@`?\t\r]/.test(text) ||
    /^[-?:]/.test(text) ||
    /^\s|\s$/.test(text) ||
    text.startsWith('$')
  ) {
    return JSON.stringify(text);
  }
  return text;
};

function cleanValue(input: unknown): unknown {
  if (Array.isArray(input)) {
    return input.map(cleanValue).filter((item) => item !== undefined);
  }
  if (input && typeof input === 'object') {
    const out: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(input)) {
      if (val === undefined) continue;
      const cleaned = cleanValue(val);
      if (cleaned !== undefined && !(typeof cleaned === 'object' && cleaned !== null && !Array.isArray(cleaned) && Object.keys(cleaned).length === 0)) {
        out[key] = cleaned;
      }
    }
    return out;
  }
  return input;
}

function serializeNode(value: unknown, indent: number): string[] {
  const pad = ' '.repeat(indent);
  if (Array.isArray(value)) {
    if (value.length === 0) return [`${pad}[]`];
    const allScalars = value.every((item) => typeof item !== 'object' || item === null);
    if (allScalars && value.length <= 5) {
      return [`${pad}[${value.map(formatScalar).join(', ')}]`];
    }
    const lines: string[] = [];
    for (const item of value) {
      if (item && typeof item === 'object' && !Array.isArray(item)) {
        const entries = Object.entries(item);
        if (!entries.length) {
          lines.push(`${pad}- {}`);
          continue;
        }
        const [firstKey, firstVal] = entries[0]!;
        const formattedFirstKey = yamlKeyNeedsQuotes(firstKey) ? JSON.stringify(firstKey) : firstKey;
        const firstPropLines = serializeProperty(formattedFirstKey, firstVal, indent + 2);
        lines.push(`${pad}- ${firstPropLines[0]!.trimStart()}`, ...firstPropLines.slice(1));
        for (const [restKey, restVal] of entries.slice(1)) {
          const formattedKey = yamlKeyNeedsQuotes(restKey) ? JSON.stringify(restKey) : restKey;
          lines.push(...serializeProperty(formattedKey, restVal, indent + 2));
        }
      } else {
        lines.push(`${pad}- ${formatScalar(item)}`);
      }
    }
    return lines;
  }

  if (value && typeof value === 'object') {
    const lines: string[] = [];
    for (const [key, val] of Object.entries(value)) {
      const formattedKey = yamlKeyNeedsQuotes(key) ? JSON.stringify(key) : key;
      lines.push(...serializeProperty(formattedKey, val, indent));
    }
    return lines;
  }

  return [`${pad}${formatScalar(value)}`];
}

function serializeProperty(key: string, value: unknown, indent: number): string[] {
  const pad = ' '.repeat(indent);
  if (typeof value === 'string' && value.includes('\n')) {
    const normalized = value.replace(/\r\n?/g, '\n');
    const trimmedEnd = normalized.replace(/\n+$/, '');
    const firstNonEmpty = trimmedEnd.split('\n').find((line) => line.length > 0);
    if (!firstNonEmpty || /^\s/.test(firstNonEmpty)) {
      return [`${pad}${key}: ${JSON.stringify(normalized)}`];
    }
    const blockLines = trimmedEnd.split('\n').map((line) => (line ? `${pad}  ${line}` : ''));
    const chomp = normalized.endsWith('\n') ? '|' : '|-';
    return [`${pad}${key}: ${chomp}`, ...blockLines];
  }
  if (Array.isArray(value)) {
    const allScalars = value.every((item) => typeof item !== 'object' || item === null);
    if (allScalars) {
      return [`${pad}${key}: [${value.map(formatScalar).join(', ')}]`];
    }
    return [`${pad}${key}:`, ...serializeNode(value, indent + 2)];
  }
  if (value && typeof value === 'object') {
    return [`${pad}${key}:`, ...serializeNode(value, indent + 2)];
  }
  return [`${pad}${key}: ${formatScalar(value)}`];
}

export function serializeCuelineYaml(
  config: CuelineFileConfig,
  schemaComment = '# yaml-language-server: $schema=./node_modules/@cueline/schema/schema.json',
): string {
  const cleaned = cleanValue(config) as TourConfig | CuelineBundleConfig;
  const lines = serializeNode(cleaned, 0);
  return schemaComment ? `${schemaComment}\n${lines.join('\n')}\n` : `${lines.join('\n')}\n`;
}

export function serializeCuelineJson(config: CuelineFileConfig): string {
  const cleaned = cleanValue(config);
  return `${JSON.stringify(cleaned, null, 2)}\n`;
}

function stripInlineComment(line: string): string {
  let inSingle = false;
  let inDouble = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]!;
    if (ch === "'" && !inDouble) inSingle = !inSingle;
    else if (ch === '"' && !inSingle && line[i - 1] !== '\\') inDouble = !inDouble;
    else if (ch === '#' && !inSingle && !inDouble && (i === 0 || /\s/.test(line[i - 1]!))) {
      return line.slice(0, i).trimEnd();
    }
  }
  return line;
}

function parseScalar(raw: string): unknown {
  const s = raw.trim();
  if (s === '' || s === 'null' || s === '~') return null;
  if (s === 'true') return true;
  if (s === 'false') return false;
  if (s === '[]') return [];
  if (s === '{}') return {};
  if (/^-?\d+(\.\d+)?$/.test(s)) return Number(s);
  if (s.startsWith('"') && s.endsWith('"')) {
    try {
      return JSON.parse(s);
    } catch {
      return s.slice(1, -1);
    }
  }
  if (s.startsWith("'") && s.endsWith("'")) {
    return s.slice(1, -1).replace(/''/g, "'");
  }
  if (s.startsWith('[') && s.endsWith(']')) {
    const inner = s.slice(1, -1).trim();
    if (!inner) return [];
    const items: unknown[] = [];
    let current = '';
    let inSingle = false;
    let inDouble = false;
    for (let i = 0; i < inner.length; i++) {
      const ch = inner[i]!;
      if (ch === "'" && !inDouble) inSingle = !inSingle;
      else if (ch === '"' && !inSingle && inner[i - 1] !== '\\') inDouble = !inDouble;
      if (ch === ',' && !inSingle && !inDouble) {
        items.push(parseScalar(current));
        current = '';
      } else {
        current += ch;
      }
    }
    if (current.trim()) items.push(parseScalar(current));
    return items;
  }
  return s;
}

function splitKeyValue(text: string): [string, string] | null {
  let inSingle = false;
  let inDouble = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!;
    if (ch === "'" && !inDouble) inSingle = !inSingle;
    else if (ch === '"' && !inSingle && text[i - 1] !== '\\') inDouble = !inDouble;
    else if (ch === ':' && !inSingle && !inDouble) {
      const next = text[i + 1];
      if (next === undefined || next === ' ' || next === '\t') {
        const rawKey = text.slice(0, i).trim();
        const key = String(parseScalar(rawKey));
        return [key, text.slice(i + 1).trim()];
      }
    }
  }
  return null;
}

export function parseCuelineYaml(source: string): unknown {
  const rawLines = source.replace(/\r\n?/g, '\n').split('\n');
  let cursor = 0;

  const peekLine = (): { indent: number; text: string; index: number } | null => {
    while (cursor < rawLines.length) {
      const cleaned = stripInlineComment(rawLines[cursor]!);
      if (cleaned.trim().length > 0) {
        const indent = cleaned.length - cleaned.trimStart().length;
        return { indent, text: cleaned.trim(), index: cursor };
      }
      cursor++;
    }
    return null;
  };

  const parseBlockScalar = (parentIndent: number, indicator: string): string => {
    const block: string[] = [];
    let baseIndent = -1;
    while (cursor < rawLines.length) {
      const raw = rawLines[cursor]!;
      if (raw.trim().length === 0) {
        block.push('');
        cursor++;
        continue;
      }
      const ind = raw.length - raw.trimStart().length;
      if (ind <= parentIndent) break;
      if (baseIndent === -1) baseIndent = ind;
      block.push(raw.slice(Math.min(baseIndent, raw.length)));
      cursor++;
    }
    while (block.length && block[block.length - 1] === '') block.pop();
    const joined = indicator.startsWith('>') ? block.join(' ') : block.join('\n');
    return indicator.endsWith('-') ? joined : `${joined}\n`;
  };

  const parseNode = (minIndent: number): unknown => {
    const first = peekLine();
    if (!first || first.indent < minIndent) return null;

    if (first.text === '-' || first.text.startsWith('- ')) {
      const arr: unknown[] = [];
      const listIndent = first.indent;
      while (true) {
        const line = peekLine();
        if (!line || line.indent !== listIndent) break;
        if (line.text !== '-' && !line.text.startsWith('- ')) break;
        cursor++;
        const afterDash = line.text.slice(1).trim();
        if (!afterDash) {
          arr.push(parseNode(listIndent + 1));
          continue;
        }
        const kv = splitKeyValue(afterDash);
        if (kv) {
          const obj: Record<string, unknown> = {};
          const [k, v] = kv;
          const itemIndent = listIndent + 2;
          if (v === '|' || v === '|-' || v === '>' || v === '>-') {
            obj[k] = parseBlockScalar(listIndent, v);
          } else if (v === '') {
            obj[k] = parseNode(itemIndent + 1);
          } else {
            obj[k] = parseScalar(v);
          }
          // Parse remaining keys belonging to this object item
          while (true) {
            const sub = peekLine();
            if (!sub || sub.indent < itemIndent) break;
            if (sub.indent === itemIndent && (sub.text === '-' || sub.text.startsWith('- '))) break;
            const subKv = splitKeyValue(sub.text);
            if (!subKv) break;
            cursor++;
            const [sk, sv] = subKv;
            if (sv === '|' || sv === '|-' || sv === '>' || sv === '>-') {
              obj[sk] = parseBlockScalar(sub.indent, sv);
            } else if (sv === '') {
              obj[sk] = parseNode(sub.indent + 1);
            } else {
              obj[sk] = parseScalar(sv);
            }
          }
          arr.push(obj);
        } else {
          arr.push(parseScalar(afterDash));
        }
      }
      return arr;
    }

    const obj: Record<string, unknown> = {};
    const mapIndent = first.indent;
    while (true) {
      const line = peekLine();
      if (!line || line.indent !== mapIndent) break;
      if (line.text === '-' || line.text.startsWith('- ')) break;
      const kv = splitKeyValue(line.text);
      if (!kv) break;
      cursor++;
      const [k, v] = kv;
      if (v === '|' || v === '|-' || v === '>' || v === '>-') {
        obj[k] = parseBlockScalar(mapIndent, v);
      } else if (v === '') {
        const next = peekLine();
        obj[k] = next && next.indent > mapIndent ? parseNode(next.indent) : null;
      } else {
        obj[k] = parseScalar(v);
      }
    }
    return obj;
  };

  return parseNode(0);
}

export interface ImportedCuelineResult {
  ok: boolean;
  tours: TourConfig[];
  style?: StyleConfig;
  defaults?: StepDefaults;
  locale?: 'en' | 'ru';
  error?: string;
}

function normalizeTour(raw: unknown): TourConfig | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  if (typeof obj.id !== 'string' || !obj.id.trim() || !Array.isArray(obj.steps) || !obj.steps.length) {
    return null;
  }
  const steps: TourStep[] = obj.steps
    .filter((s): s is Record<string, unknown> => Boolean(s && typeof s === 'object' && !Array.isArray(s)))
    .map((s, idx) => ({
      ...(s as unknown as TourStep),
      id: typeof s.id === 'string' && s.id.trim() ? s.id : `step-${idx + 1}`,
      title: typeof s.title === 'string' ? s.title : '',
      body: typeof s.body === 'string' ? s.body : '',
    }));
  if (!steps.length) return null;
  const mode = obj.mode === 'coach' || obj.mode === 'beacons' ? obj.mode : 'tour';
  return {
    ...(obj as unknown as TourConfig),
    id: obj.id.trim(),
    version: typeof obj.version === 'number' && obj.version > 0 ? Math.floor(obj.version) : 1,
    mode,
    steps,
  };
}

export function parseImportedCuelineConfig(rawText: string): ImportedCuelineResult {
  const trimmed = rawText.trim();
  if (!trimmed) return { ok: false, tours: [], error: 'Пустой конфиг' };
  let parsed: unknown;
  try {
    parsed = trimmed.startsWith('{') || trimmed.startsWith('[') ? JSON.parse(trimmed) : parseCuelineYaml(trimmed);
  } catch (err) {
    return { ok: false, tours: [], error: err instanceof Error ? err.message : 'Ошибка разбора файла' };
  }

  if (Array.isArray(parsed)) {
    const tours = parsed.map(normalizeTour).filter((t): t is TourConfig => t !== null);
    return tours.length
      ? { ok: true, tours }
      : { ok: false, tours: [], error: 'Не найдено ни одного валидного тура (нужны id и steps)' };
  }

  if (parsed && typeof parsed === 'object') {
    const rec = parsed as Record<string, unknown>;
    if (Array.isArray(rec.tours)) {
      const tours = rec.tours.map(normalizeTour).filter((t): t is TourConfig => t !== null);
      if (!tours.length) {
        return { ok: false, tours: [], error: 'В конфиге tours[] нет валидных туров' };
      }
      return {
        ok: true,
        tours,
        ...(rec.style && typeof rec.style === 'object' ? { style: rec.style as StyleConfig } : {}),
        ...(rec.defaults && typeof rec.defaults === 'object' ? { defaults: rec.defaults as StepDefaults } : {}),
        ...(rec.locale === 'ru' || rec.locale === 'en' ? { locale: rec.locale } : {}),
      };
    }
    const single = normalizeTour(rec);
    if (single) return { ok: true, tours: [single] };
  }

  return { ok: false, tours: [], error: 'Ожидается конфиг Cueline с полем tours или id + steps' };
}
