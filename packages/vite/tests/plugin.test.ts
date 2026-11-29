import { describe, expect, it } from 'vitest';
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
});
