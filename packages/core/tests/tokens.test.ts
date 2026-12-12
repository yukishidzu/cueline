// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { appendInline, isSafeLink, renderRichText, sanitizeSvg, tokenizeInline } from '../src/tokens';

describe('safe rich text', () => {
  it('renders micro-markdown and UI tokens as DOM nodes', () => {
    const host = document.createElement('div');
    renderRichText(host, 'Use **bold**, *emphasis*, `code`, {{kbd:Enter}} and {{badge:NEW}}.\n\n- One\n- Two');
    expect(host.querySelector('strong')?.textContent).toBe('bold');
    expect(host.querySelector('em')?.textContent).toBe('emphasis');
    expect(host.querySelector('code')?.textContent).toBe('code');
    expect(host.querySelectorAll('li')).toHaveLength(2);
    expect(host.querySelector('.cl-kbd')?.textContent).toBe('Enter');
  });

  it('renders a list that follows paragraph text in the same block', () => {
    const host = document.createElement('div');
    renderRichText(host, 'Intro line\n- One\n- Two');
    expect(host.querySelector('p')?.textContent).toBe('Intro line');
    expect([...host.querySelectorAll('li')].map((item) => item.textContent)).toEqual(['One', 'Two']);
  });

  it.each([
    '<img src=x onerror=alert(1)>',
    '<script>alert(1)</script>',
    '{{link:Click|javascript:alert(1)}}',
    '{{link:Click|data:text/html;base64,PHNjcmlwdD4=}}',
    '{{link:Click|vbscript:msgbox(1)}}',
  ])('does not create executable content from %s', (attack) => {
    const host = document.createElement('div');
    appendInline(host, attack, { warn: vi.fn() });
    expect(host.querySelector('script, img')).toBeNull();
    expect(host.querySelector('a')).toBeNull();
  });

  it('allows only safe link destinations', () => {
    expect(isSafeLink('https://example.com')).toBe(true);
    expect(isSafeLink('/rules')).toBe(true);
    expect(isSafeLink('#rules')).toBe(true);
    expect(isSafeLink('action:openRules')).toBe(true);
    expect(isSafeLink('//evil.example')).toBe(false);
    expect(isSafeLink('javascript:alert(1)')).toBe(false);
  });

  it('strips dangerous SVG nodes and attributes recursively', () => {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('onload', 'alert(1)');
    svg.setAttribute('viewBox', '0 0 24 24');
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', 'M0 0h24v24');
    path.setAttribute('style', 'fill:red');
    const script = document.createElementNS('http://www.w3.org/2000/svg', 'script');
    script.textContent = 'alert(1)';
    const foreign = document.createElementNS('http://www.w3.org/2000/svg', 'foreignObject');
    const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
    use.setAttribute('href', 'https://evil.example/x.svg#x');
    svg.append(path, script, foreign, use);
    const clean = sanitizeSvg(svg)!;
    expect(clean.querySelector('script, foreignObject, use')).toBeNull();
    expect(clean.querySelector('path')?.getAttribute('style')).toBeNull();
    expect(clean.getAttribute('onload')).toBeNull();
    expect(clean.querySelector('path')?.getAttribute('d')).toBe('M0 0h24v24');
  });

  it('parses icon and live element tokens', () => {
    expect(tokenizeInline('{{icon:settings}} {{icon-of:#settings}} {{el:#save}}').filter((token) => token.type !== 'text')).toMatchObject([
      { type: 'icon', value: 'settings' },
      { type: 'icon-of', value: '#settings' },
      { type: 'element', value: '#save' },
    ]);
  });

  it('clones an SVG when icon-of targets the <svg> element directly', () => {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.id = 'dice-svg';
    const circle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    circle.setAttribute('cx', '12');
    circle.setAttribute('cy', '12');
    circle.setAttribute('r', '8');
    svg.append(circle);
    document.body.append(svg);
    const host = document.createElement('div');
    appendInline(host, 'Roll {{icon-of:#dice-svg}}');
    expect(host.querySelector('svg circle')?.getAttribute('r')).toBe('8');
    svg.remove();
  });
});
