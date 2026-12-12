export interface TokenEnvironment {
  actions?: Record<string, () => void>;
  icons?: Record<string, SVGElement | (() => SVGElement)>;
  warn?: (message: string) => void;
}

export type InlineToken =
  | { type: 'text' | 'strong' | 'emphasis' | 'code'; value: string }
  | { type: 'button' | 'kbd' | 'badge' | 'icon' | 'icon-of' | 'element'; value: string; variant?: string }
  | { type: 'link'; value: string; href: string };

const tokenPattern = /\{\{(btn|kbd|badge|link|icon|icon-of|el):([^{}]*)\}\}|\*\*([^*\n]+)\*\*|\*([^*\n]+)\*|`([^`\n]+)`/g;

export function tokenizeInline(text: string): InlineToken[] {
  const tokens: InlineToken[] = [];
  let cursor = 0;
  for (const match of text.matchAll(tokenPattern)) {
    const index = match.index;
    if (index > cursor) tokens.push({ type: 'text', value: text.slice(cursor, index) });
    if (match[1]) {
      const kind = match[1] as 'btn' | 'kbd' | 'badge' | 'link' | 'icon' | 'icon-of' | 'el';
      const [value = '', variant = ''] = (match[2] ?? '').split('|');
      if (kind === 'link') tokens.push({ type: 'link', value, href: variant });
      else tokens.push({
        type: kind === 'btn' ? 'button' : kind === 'el' ? 'element' : kind,
        value,
        ...(variant ? { variant } : {}),
      });
    } else if (match[3]) tokens.push({ type: 'strong', value: match[3] });
    else if (match[4]) tokens.push({ type: 'emphasis', value: match[4] });
    else tokens.push({ type: 'code', value: match[5] ?? '' });
    cursor = index + match[0].length;
  }
  if (cursor < text.length) tokens.push({ type: 'text', value: text.slice(cursor) });
  return tokens;
}

export const isSafeLink = (href: string) =>
  /^(https:\/\/|http:\/\/|\/(?!\/)|#|action:[a-zA-Z0-9_.-]+$)/.test(href) && !/[\u0000-\u001f]/.test(href);

export const isSafeMedia = (src: string) =>
  (/^(https:\/\/|http:\/\/|\/(?!\/)|\.\/)/.test(src) ||
    /^data:image\/(png|jpeg|jpg|gif|webp|avif);base64,[a-zA-Z0-9+/=]+$/.test(src)) &&
  !/[\u0000-\u001f]/.test(src);

const svgTags = new Set(['svg', 'path', 'circle', 'rect', 'line', 'polyline', 'polygon', 'ellipse', 'g']);
const svgAttributes = new Set([
  'viewBox', 'd', 'cx', 'cy', 'r', 'x', 'y', 'width', 'height', 'rx', 'ry', 'x1', 'y1', 'x2', 'y2',
  'points', 'fill', 'stroke', 'stroke-width', 'stroke-linecap', 'stroke-linejoin', 'opacity',
  'fill-opacity', 'stroke-opacity', 'fill-rule', 'clip-rule', 'transform', 'vector-effect',
]);

export function sanitizeSvg(source: SVGElement): SVGElement | null {
  const cloneNode = (node: Element): SVGElement | null => {
    const name = node.tagName.toLowerCase() === 'svg' ? 'svg' : node.tagName;
    if (!svgTags.has(name)) return null;
    const clone = document.createElementNS('http://www.w3.org/2000/svg', name);
    for (const attribute of node.attributes) {
      if (svgAttributes.has(attribute.name) && !/^on/i.test(attribute.name)) {
        clone.setAttribute(attribute.name, attribute.value);
      }
    }
    for (const child of node.children) {
      const safeChild = cloneNode(child);
      if (safeChild) clone.append(safeChild);
    }
    return clone;
  };
  const result = cloneNode(source);
  if (!result) return null;
  if (!result.hasAttribute('viewBox')) result.setAttribute('viewBox', '0 0 24 24');
  result.setAttribute('width', '18');
  result.setAttribute('height', '18');
  result.setAttribute('aria-hidden', 'true');
  return result;
}

const element = <K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text?: string): HTMLElementTagNameMap[K] => {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
};

const fallbackButton = (label: string) => element('span', 'cl-btn', label || 'Unavailable');

function findLiveSvg(selector: string, warn?: (message: string) => void): SVGElement | null {
  try {
    const matched = document.querySelector(selector);
    const svg = matched?.tagName.toLowerCase() === 'svg'
      ? (matched as SVGElement)
      : matched?.querySelector('svg');
    if (!svg) {
      warn?.(`No SVG found for "${selector}"; using a text fallback.`);
      return null;
    }
    return sanitizeSvg(svg);
  } catch {
    warn?.(`Invalid selector "${selector}"; using a text fallback.`);
    return null;
  }
}

function liveElement(selector: string, environment: TokenEnvironment): HTMLElement {
  let source: Element | null = null;
  try {
    source = document.querySelector(selector);
  } catch {
    environment.warn?.(`Invalid selector "${selector}"; using a text fallback.`);
  }
  if (!source) {
    environment.warn?.(`Element "${selector}" was not found; using a text fallback.`);
    return fallbackButton(selector);
  }
  const style = getComputedStyle(source);
  const transparent = !style.backgroundColor || /rgba\([^)]*,\s*0\)|transparent/.test(style.backgroundColor);
  if (transparent) {
    environment.warn?.(`Element "${selector}" has a transparent background; using a text fallback.`);
    return fallbackButton(source.textContent?.trim() || selector);
  }
  const sample = element('span', 'cl-element', source.textContent?.trim() || selector);
  sample.style.backgroundColor = style.backgroundColor;
  sample.style.color = style.color;
  sample.style.borderColor = style.borderColor;
  sample.style.borderRadius = style.borderRadius;
  sample.style.fontWeight = style.fontWeight;
  const svg = source.tagName.toLowerCase() === 'svg' ? (source as SVGElement) : source.querySelector('svg');
  if (svg) {
    const safeSvg = sanitizeSvg(svg);
    if (safeSvg) sample.prepend(safeSvg);
  }
  return sample;
}

export function appendInline(container: HTMLElement, text: string, environment: TokenEnvironment = {}): void {
  const lines = text.split('\n');
  lines.forEach((line, lineIndex) => {
    if (lineIndex) container.append(document.createElement('br'));
    for (const token of tokenizeInline(line)) {
      if (token.type === 'text') {
        container.append(document.createTextNode(token.value));
      } else if (token.type === 'strong' || token.type === 'emphasis' || token.type === 'code') {
        const node = element(token.type === 'strong' ? 'strong' : token.type === 'emphasis' ? 'em' : 'code', `cl-${token.type}`, token.value);
        container.append(node);
      } else if (token.type === 'button' || token.type === 'kbd' || token.type === 'badge') {
        container.append(element('span', `cl-${token.type}${token.variant === 'primary' ? ' cl-primary' : ''}`, token.value));
      } else if (token.type === 'link') {
        if (!isSafeLink(token.href)) {
          environment.warn?.(`Blocked an unsafe link: ${token.href}`);
          container.append(document.createTextNode(token.value));
        } else if (token.href.startsWith('action:')) {
          const button = element('button', 'cl-link', token.value);
          button.type = 'button';
          button.addEventListener('click', () => environment.actions?.[token.href.slice(7)]?.());
          container.append(button);
        } else {
          const link = element('a', 'cl-link', token.value);
          link.href = token.href;
          if (/^https?:\/\//.test(token.href)) link.rel = 'noopener noreferrer';
          container.append(link);
        }
      } else if (token.type === 'icon-of') {
        const svg = findLiveSvg(token.value, environment.warn);
        container.append(svg ?? fallbackButton(token.value));
      } else if (token.type === 'icon') {
        const icon = environment.icons?.[token.value];
        const source = typeof icon === 'function' ? icon() : icon;
        container.append(source ? sanitizeSvg(source) ?? fallbackButton(token.value) : fallbackButton(token.value));
      } else {
        container.append(liveElement(token.value, environment));
      }
    }
  });
}

export function renderRichText(container: HTMLElement, text: string, environment: TokenEnvironment = {}): void {
  for (const block of text.trim().split(/\n\s*\n/)) {
    let paragraph: string[] = [];
    let list: string[] = [];
    const flushParagraph = () => {
      if (!paragraph.length) return;
      const node = element('p', 'cl-paragraph');
      appendInline(node, paragraph.join('\n'), environment);
      container.append(node);
      paragraph = [];
    };
    const flushList = () => {
      if (!list.length) return;
      const node = element('ul', 'cl-list');
      for (const item of list) {
        const entry = element('li', 'cl-list-item');
        appendInline(entry, item, environment);
        node.append(entry);
      }
      container.append(node);
      list = [];
    };
    for (const line of block.split('\n')) {
      if (/^\s*-\s+/.test(line)) {
        flushParagraph();
        list.push(line.replace(/^\s*-\s+/, ''));
      } else {
        flushList();
        paragraph.push(line);
      }
    }
    flushParagraph();
    flushList();
  }
}
