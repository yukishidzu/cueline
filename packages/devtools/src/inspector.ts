export interface SelectorCandidate {
  label: string;
  value: string;
  selector: string;
  kind: 'id' | 'data' | 'class' | 'aria' | 'tag' | 'path';
  matchCount: number;
  unique: boolean;
}

export interface BreadcrumbEntry {
  label: string;
  tagName: string;
  id: string | null;
  classes: string[];
  selector: string;
  isCurrent: boolean;
}

export interface InspectedElementInfo {
  tagName: string;
  id: string | null;
  idSelector: string | null;
  idMatchCount: number;
  classes: Array<{ name: string; selector: string; matchCount: number }>;
  dataAttributes: Array<{ name: string; value: string; selector: string; matchCount: number }>;
  ariaAttributes: Array<{ name: string; value: string; selector: string; matchCount: number }>;
  smartSelector: string;
  structuralSelector: string;
  suggestedId: string;
  suggestedDataAttr: string;
  textPreview: string;
  rect: { x: number; y: number; width: number; height: number };
  breadcrumbs: BreadcrumbEntry[];
  children: Array<{ label: string; selector: string }>;
}

export interface SelectorComposerState {
  tagName: string;
  useTag: boolean;
  id: string | null;
  useId: boolean;
  selectedClasses: string[];
  selectedData: string[];
  selectedAria: string[];
  parentPrefix: string;
}

export function escapeCssIdentifier(value: string): string {
  if (typeof CSS !== 'undefined' && typeof CSS.escape === 'function') {
    return CSS.escape(value);
  }
  return value.replace(/([^a-zA-Z0-9_-])/g, '\\$1').replace(/^(\d)/, '\\3$1 ');
}

export function escapeAttrValue(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

export function countSelectorMatches(selector: string, root: ParentNode = document): number {
  if (!selector.trim()) return 0;
  try {
    return root.querySelectorAll(selector).length;
  } catch {
    return -1;
  }
}

export function testSelector(selector: string): {
  valid: boolean;
  count: number;
  rects: Array<{ x: number; y: number; width: number; height: number }>;
} {
  if (!selector.trim()) return { valid: false, count: 0, rects: [] };
  try {
    const nodes = Array.from(document.querySelectorAll(selector)).filter((node) => !isDevtoolsOrCuelineNode(node));
    return {
      valid: true,
      count: nodes.length,
      rects: nodes.slice(0, 24).map((node) => {
        const box = node.getBoundingClientRect();
        return { x: Math.round(box.x), y: Math.round(box.y), width: Math.round(box.width), height: Math.round(box.height) };
      }),
    };
  } catch {
    return { valid: false, count: 0, rects: [] };
  }
}

export function isDevtoolsOrCuelineNode(node: Node | null): boolean {
  if (!node) return false;
  let current: Node | null = node;
  while (current) {
    if (current instanceof Element) {
      const tag = current.tagName.toLowerCase();
      if (
        tag === 'cueline-devtools-host' ||
        current.hasAttribute('data-cueline-devtools-overlay') ||
        current.classList.contains('cl-root') ||
        current.classList.contains('cl-popover') ||
        current.classList.contains('cl-beacons') ||
        current.classList.contains('cl-sr-only')
      ) {
        return true;
      }
    }
    const root = current.getRootNode?.();
    if (root && 'host' in root && (root as ShadowRoot).host) {
      current = (root as ShadowRoot).host;
    } else {
      current = current.parentNode;
    }
  }
  return false;
}

export function buildStructuralSelector(element: Element): string {
  const parts: string[] = [];
  let current: Element | null = element;
  let depth = 0;
  while (current && current !== document.body && current !== document.documentElement && depth < 6) {
    const tag = current.tagName.toLowerCase();
    if (current.id) {
      const idSel = `#${escapeCssIdentifier(current.id)}`;
      parts.unshift(idSel);
      if (countSelectorMatches(parts.join(' > ')) === 1) return parts.join(' > ');
    } else {
      const cuelineAttr = current.getAttribute('data-cueline');
      if (cuelineAttr) {
        parts.unshift(`[data-cueline='${escapeAttrValue(cuelineAttr)}']`);
        if (countSelectorMatches(parts.join(' > ')) === 1) return parts.join(' > ');
      } else {
        const parentEl: Element | null = current.parentElement;
        let segment = tag;
        const cleanClasses = Array.from(current.classList).filter((c) => !c.startsWith('cl-') && c.length < 36);
        if (cleanClasses[0]) {
          segment += `.${escapeCssIdentifier(cleanClasses[0])}`;
        }
        if (parentEl) {
          const sameTagSiblings = Array.from(parentEl.children).filter((child: Element) => child.tagName === current!.tagName);
          if (sameTagSiblings.length > 1) {
            const nth = sameTagSiblings.indexOf(current) + 1;
            segment += `:nth-of-type(${nth})`;
          }
        }
        parts.unshift(segment);
      }
    }
    const candidate = parts.join(' > ');
    if (countSelectorMatches(candidate) === 1) return candidate;
    current = current.parentElement;
    depth++;
  }
  return parts.join(' > ') || element.tagName.toLowerCase();
}

function toKebabSlug(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[^a-z0-9а-яё]+/gi, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 28);
}

const cyrillicMap: Record<string, string> = {
  а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'e', ж: 'zh', з: 'z', и: 'i', й: 'y',
  к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f',
  х: 'h', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'sch', ъ: '', ы: 'y', ь: '', э: 'e', ю: 'yu', я: 'ya',
};

function transliterateSlug(raw: string): string {
  const mapped = Array.from(raw.toLowerCase()).map((ch) => cyrillicMap[ch] ?? ch).join('');
  return toKebabSlug(mapped).replace(/[^a-z0-9-]/g, '') || 'step';
}

export function composeSelector(state: SelectorComposerState): string {
  let core = '';
  if (state.useTag && state.tagName) core += state.tagName;
  if (state.useId && state.id) core += `#${escapeCssIdentifier(state.id)}`;
  for (const dataSel of state.selectedData) core += dataSel;
  for (const cls of state.selectedClasses) core += `.${escapeCssIdentifier(cls)}`;
  for (const ariaSel of state.selectedAria) core += ariaSel;
  if (!core && state.tagName) core = state.tagName;
  return state.parentPrefix ? `${state.parentPrefix} ${core}`.trim() : core;
}

export function analyzeElement(element: Element): InspectedElementInfo {
  const tagName = element.tagName.toLowerCase();
  const id = element.id ? element.id : null;
  const idSelector = id ? `#${escapeCssIdentifier(id)}` : null;
  const idMatchCount = idSelector ? countSelectorMatches(idSelector) : 0;

  const classes = Array.from(element.classList)
    .filter((cls) => !cls.startsWith('cl-'))
    .map((name) => {
      const selector = `.${escapeCssIdentifier(name)}`;
      return { name, selector, matchCount: countSelectorMatches(selector) };
    });

  const dataAttributes: InspectedElementInfo['dataAttributes'] = [];
  const ariaAttributes: InspectedElementInfo['ariaAttributes'] = [];

  for (const attr of Array.from(element.attributes)) {
    if (attr.name.startsWith('data-') && !attr.name.startsWith('data-cueline-devtools')) {
      const selector = attr.value
        ? `[${attr.name}='${escapeAttrValue(attr.value)}']`
        : `[${attr.name}]`;
      dataAttributes.push({
        name: attr.name,
        value: attr.value,
        selector,
        matchCount: countSelectorMatches(selector),
      });
    } else if (
      (attr.name === 'aria-label' || attr.name === 'role' || attr.name === 'name' || attr.name === 'type' || attr.name === 'placeholder') &&
      attr.value
    ) {
      const selector = `${tagName}[${attr.name}='${escapeAttrValue(attr.value)}']`;
      ariaAttributes.push({
        name: attr.name,
        value: attr.value,
        selector,
        matchCount: countSelectorMatches(selector),
      });
    }
  }

  dataAttributes.sort((a, b) => {
    const rank = (name: string) => (name === 'data-cueline' ? 0 : name === 'data-testid' || name === 'data-cy' ? 1 : 2);
    return rank(a.name) - rank(b.name);
  });

  const structuralSelector = buildStructuralSelector(element);

  // Pick smartest selector automatically
  const uniqueCueline = dataAttributes.find((attr) => attr.name === 'data-cueline' && attr.matchCount === 1);
  const uniqueData = dataAttributes.find((attr) => attr.matchCount === 1);
  const uniqueClass = classes.find((cls) => cls.matchCount === 1);
  const combinedClasses = classes.length > 1
    ? classes.slice(0, 3).map((cls) => cls.selector).join('')
    : '';
  const combinedMatchCount = combinedClasses ? countSelectorMatches(combinedClasses) : 0;
  const uniqueAria = ariaAttributes.find((attr) => attr.matchCount === 1);

  let smartSelector = structuralSelector;
  if (uniqueCueline) smartSelector = uniqueCueline.selector;
  else if (idSelector && idMatchCount === 1) smartSelector = idSelector;
  else if (uniqueData) smartSelector = uniqueData.selector;
  else if (uniqueClass) smartSelector = uniqueClass.selector;
  else if (combinedClasses && combinedMatchCount === 1) smartSelector = combinedClasses;
  else if (uniqueAria) smartSelector = uniqueAria.selector;

  const textPreview = (element.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 64);

  const rawSlugSource =
    element.getAttribute('data-cueline') ||
    id ||
    dataAttributes[0]?.value ||
    element.getAttribute('aria-label') ||
    classes[0]?.name ||
    textPreview.slice(0, 22) ||
    tagName;
  const suggestedId = transliterateSlug(rawSlugSource);
  const suggestedDataAttr = `data-cueline="${suggestedId}"`;

  const box = element.getBoundingClientRect();
  const rect = {
    x: Math.round(box.x),
    y: Math.round(box.y),
    width: Math.round(box.width),
    height: Math.round(box.height),
  };

  // Build ancestor breadcrumbs
  const chain: Element[] = [];
  let cursor: Element | null = element;
  while (cursor && cursor !== document.documentElement && chain.length < 7) {
    chain.unshift(cursor);
    if (cursor === document.body) break;
    cursor = cursor.parentElement;
  }

  const breadcrumbs: BreadcrumbEntry[] = chain.map((node) => {
    const nodeTag = node.tagName.toLowerCase();
    const nodeId = node.id || null;
    const nodeClasses = Array.from(node.classList).filter((c) => !c.startsWith('cl-')).slice(0, 2);
    const cuelineTag = node.getAttribute('data-cueline');
    const label = cuelineTag
      ? `${nodeTag}[${cuelineTag}]`
      : nodeId
        ? `${nodeTag}#${nodeId}`
        : nodeClasses[0]
          ? `${nodeTag}.${nodeClasses[0]}`
          : nodeTag;
    return {
      label,
      tagName: nodeTag,
      id: nodeId,
      classes: nodeClasses,
      selector: buildStructuralSelector(node),
      isCurrent: node === element,
    };
  });

  const children = Array.from(element.children)
    .filter((child) => !isDevtoolsOrCuelineNode(child))
    .slice(0, 8)
    .map((child) => {
      const cTag = child.tagName.toLowerCase();
      const cId = child.id;
      const cCls = Array.from(child.classList).filter((c) => !c.startsWith('cl-'))[0];
      const cData = child.getAttribute('data-cueline');
      const label = cData ? `${cTag}[${cData}]` : cId ? `${cTag}#${cId}` : cCls ? `${cTag}.${cCls}` : cTag;
      return {
        label,
        selector: buildStructuralSelector(child),
      };
    });

  return {
    tagName,
    id,
    idSelector,
    idMatchCount,
    classes,
    dataAttributes,
    ariaAttributes,
    smartSelector,
    structuralSelector,
    suggestedId,
    suggestedDataAttr,
    textPreview,
    rect,
    breadcrumbs,
    children,
  };
}

export interface PickSessionOptions {
  initialSelectors?: string[];
  multi?: boolean;
  onUpdate?: (items: InspectedElementInfo[]) => void;
}

export class ElementPickerOverlay {
  private _root: HTMLDivElement | null = null;
  private _hoverBox: HTMLDivElement | null = null;
  private _hud: HTMLDivElement | null = null;
  private _bar: HTMLDivElement | null = null;
  private _selectedLayer: HTMLDivElement | null = null;
  private _matchesLayer: HTMLDivElement | null = null;
  private _hovered: Element | null = null;
  private _picking = false;
  private _selectedElements: Element[] = [];
  private _sessionVersion = 0;
  private _resolveSession: ((items: InspectedElementInfo[] | null) => void) | null = null;
  private _cleanupPick: (() => void) | null = null;

  private _ensureRoot(): HTMLDivElement {
    if (this._root && this._root.isConnected) return this._root;
    const root = document.createElement('div');
    root.setAttribute('data-cueline-devtools-overlay', 'true');
    Object.assign(root.style, {
      position: 'fixed',
      inset: '0',
      zIndex: '2147483645',
      pointerEvents: 'none',
      fontFamily: 'Inter, ui-sans-serif, system-ui, sans-serif',
    });

    const matches = document.createElement('div');
    Object.assign(matches.style, { position: 'fixed', inset: '0', pointerEvents: 'none' });
    this._matchesLayer = matches;

    const selected = document.createElement('div');
    Object.assign(selected.style, { position: 'fixed', inset: '0', pointerEvents: 'none' });
    this._selectedLayer = selected;

    const box = document.createElement('div');
    Object.assign(box.style, {
      position: 'fixed',
      display: 'none',
      border: '1.5px solid #f4f4f5',
      borderRadius: '6px',
      background: 'rgba(99, 102, 241, 0.14)',
      boxShadow: '0 0 0 1px rgba(17, 17, 19, 0.7)',
      transition: 'left 40ms ease-out, top 40ms ease-out, width 40ms ease-out, height 40ms ease-out',
      pointerEvents: 'none',
    });
    this._hoverBox = box;

    const hud = document.createElement('div');
    Object.assign(hud.style, {
      position: 'fixed',
      display: 'none',
      alignItems: 'center',
      gap: '8px',
      maxWidth: '420px',
      padding: '5px 9px',
      borderRadius: '6px',
      background: '#111113',
      border: '1px solid #3d3d46',
      color: '#f4f4f5',
      fontSize: '11.5px',
      lineHeight: '1.35',
      boxShadow: '0 8px 24px rgba(0, 0, 0, 0.45)',
      pointerEvents: 'none',
      whiteSpace: 'nowrap',
      overflow: 'hidden',
      textOverflow: 'ellipsis',
    });
    this._hud = hud;

    const bar = document.createElement('div');
    Object.assign(bar.style, {
      position: 'fixed',
      top: '12px',
      left: '50%',
      transform: 'translateX(-50%)',
      display: 'none',
      alignItems: 'center',
      gap: '10px',
      padding: '7px 12px',
      borderRadius: '8px',
      background: '#111113',
      border: '1px solid #3d3d46',
      color: '#f4f4f5',
      fontSize: '12px',
      boxShadow: '0 12px 32px rgba(0, 0, 0, 0.55)',
      pointerEvents: 'auto',
    });
    this._bar = bar;

    root.append(matches, selected, box, hud, bar);
    document.body.append(root);
    this._root = root;
    return root;
  }

  isPicking(): boolean {
    return this._picking;
  }

  getSessionState(): { active: boolean; items: InspectedElementInfo[]; version: number } {
    return {
      active: this._picking,
      items: this._selectedElements.map((node) => analyzeElement(node)),
      version: this._sessionVersion,
    };
  }

  finishPick(): InspectedElementInfo[] | null {
    if (!this._picking) return null;
    const items = this._selectedElements.map((node) => analyzeElement(node));
    const resolve = this._resolveSession;
    this._cleanupPick?.();
    this._cleanupPick = null;
    this._resolveSession = null;
    resolve?.(items);
    return items;
  }

  async pick(): Promise<InspectedElementInfo | null> {
    const items = await this.startPickSession({ multi: false });
    return items?.[0] ?? null;
  }

  startPickSession(options: PickSessionOptions = {}): Promise<InspectedElementInfo[] | null> {
    this.cancelPick();
    this._ensureRoot();
    this._picking = true;
    const multi = Boolean(options.multi);
    this._selectedElements = [];
    this._sessionVersion++;
    for (const sel of options.initialSelectors ?? []) {
      if (!sel.trim()) continue;
      try {
        const found = Array.from(document.querySelectorAll(sel)).find((node) => !isDevtoolsOrCuelineNode(node));
        if (found && !this._selectedElements.includes(found)) {
          this._selectedElements.push(found);
        }
      } catch {
        // ignore invalid initial selector
      }
    }
    document.documentElement.style.cursor = 'crosshair';

    return new Promise((resolve) => {
      this._resolveSession = resolve;

      const renderSelectedOverlays = () => {
        if (!this._selectedLayer) return;
        this._selectedLayer.replaceChildren();
        this._selectedElements.forEach((node, idx) => {
          if (!node.isConnected) return;
          const rect = node.getBoundingClientRect();
          const frame = document.createElement('div');
          Object.assign(frame.style, {
            position: 'fixed',
            left: `${rect.left - 3}px`,
            top: `${rect.top - 3}px`,
            width: `${Math.max(6, rect.width + 6)}px`,
            height: `${Math.max(6, rect.height + 6)}px`,
            border: '2px solid #6366f1',
            borderRadius: '6px',
            background: 'rgba(99, 102, 241, 0.14)',
            pointerEvents: 'none',
          });
          const tag = document.createElement('span');
          tag.textContent = String(idx + 1);
          Object.assign(tag.style, {
            position: 'absolute',
            top: '-10px',
            left: '-2px',
            padding: '1px 6px',
            borderRadius: '4px',
            background: '#6366f1',
            color: '#ffffff',
            fontSize: '10.5px',
            fontWeight: '700',
            lineHeight: '1.3',
          });
          frame.append(tag);
          this._selectedLayer!.append(frame);
        });
      };

      const renderTopBar = () => {
        if (!this._bar) return;
        this._bar.replaceChildren();
        const hint = document.createElement('span');
        hint.style.color = '#f4f4f5';
        hint.style.fontWeight = '550';
        hint.textContent = 'Кликайте по блокам (↑ — родитель)';
        this._bar.append(hint);

        if (multi || this._selectedElements.length > 0) {
          const doneBtn = document.createElement('button');
          doneBtn.type = 'button';
          doneBtn.textContent = `Готово (${this._selectedElements.length})`;
          Object.assign(doneBtn.style, {
            padding: '4px 10px',
            border: '1px solid #f4f4f5',
            borderRadius: '5px',
            background: '#f4f4f5',
            color: '#111113',
            fontSize: '11.5px',
            fontWeight: '600',
            cursor: 'pointer',
          });
          doneBtn.addEventListener('click', (ev) => {
            ev.stopPropagation();
            this.finishPick();
          });
          this._bar.append(doneBtn);
        }

        const cancelBtn = document.createElement('button');
        cancelBtn.type = 'button';
        cancelBtn.textContent = 'Отмена';
        Object.assign(cancelBtn.style, {
          padding: '4px 9px',
          border: '1px solid #3d3d46',
          borderRadius: '5px',
          background: '#1c1c20',
          color: '#f4f4f5',
          fontSize: '11.5px',
          cursor: 'pointer',
        });
        cancelBtn.addEventListener('click', (ev) => {
          ev.stopPropagation();
          this.cancelPick();
        });
        this._bar.append(cancelBtn);
        this._bar.style.display = 'inline-flex';
      };

      const renderHovered = (el: Element | null) => {
        this._hovered = el;
        if (!this._hoverBox || !this._hud) return;
        if (!el) {
          this._hoverBox.style.display = 'none';
          this._hud.style.display = 'none';
          return;
        }
        const rect = el.getBoundingClientRect();
        Object.assign(this._hoverBox.style, {
          display: 'block',
          left: `${rect.left - 2}px`,
          top: `${rect.top - 2}px`,
          width: `${Math.max(4, rect.width + 4)}px`,
          height: `${Math.max(4, rect.height + 4)}px`,
        });

        this._hud.replaceChildren();
        const tagSpan = document.createElement('span');
        tagSpan.style.color = '#f4f4f5';
        tagSpan.style.fontWeight = '700';
        tagSpan.style.fontFamily = 'ui-monospace, monospace';
        tagSpan.textContent = el.tagName.toLowerCase();
        this._hud.append(tagSpan);

        const cue = el.getAttribute('data-cueline');
        const idText = el.id ? `#${el.id}` : '';
        const clsText = Array.from(el.classList)
          .filter((c) => !c.startsWith('cl-'))
          .slice(0, 2)
          .map((c) => `.${c}`)
          .join('');
        const descriptor = cue ? `[data-cueline="${cue}"]` : `${idText}${clsText}`;
        if (descriptor) {
          const descSpan = document.createElement('span');
          descSpan.style.color = '#a5b4fc';
          descSpan.style.fontFamily = 'ui-monospace, monospace';
          descSpan.textContent = descriptor;
          this._hud.append(descSpan);
        }

        const dimSpan = document.createElement('span');
        dimSpan.style.color = '#a1a1aa';
        dimSpan.style.fontSize = '11px';
        dimSpan.textContent = `${Math.round(rect.width)}x${Math.round(rect.height)}`;
        this._hud.append(dimSpan);

        this._hud.style.display = 'inline-flex';
        const hudTop = rect.top > 46 ? rect.top - 32 : Math.min(window.innerHeight - 36, rect.bottom + 8);
        const hudLeft = Math.max(8, Math.min(window.innerWidth - 360, rect.left));
        this._hud.style.top = `${hudTop}px`;
        this._hud.style.left = `${hudLeft}px`;
      };

      const normalizePickTarget = (node: Element): Element => {
        const tag = node.tagName.toLowerCase();
        if (node instanceof SVGElement && tag !== 'svg') {
          const svg = node.closest('svg');
          if (svg) {
            if (svg.id || svg.hasAttribute('data-cueline')) return svg;
            const interactive = svg.closest('button, a, [role="button"]');
            return interactive && !isDevtoolsOrCuelineNode(interactive) ? interactive : svg;
          }
        }
        return node;
      };

      const onMove = (event: PointerEvent) => {
        const hit = document.elementFromPoint(event.clientX, event.clientY);
        if (!hit || isDevtoolsOrCuelineNode(hit) || hit === document.documentElement || hit === document.body) {
          renderHovered(null);
          return;
        }
        renderHovered(normalizePickTarget(hit));
      };

      const onLeave = () => renderHovered(null);

      const onClick = (event: MouseEvent) => {
        if (isDevtoolsOrCuelineNode(event.target as Node)) return;
        event.preventDefault();
        event.stopPropagation();
        event.stopImmediatePropagation();
        const rawTarget = this._hovered ?? (event.target instanceof Element ? event.target : null);
        const target = rawTarget ? normalizePickTarget(rawTarget) : null;
        if (!target || isDevtoolsOrCuelineNode(target)) return;

        if (!multi && !event.shiftKey) {
          this._selectedElements = [target];
          this._sessionVersion++;
          this.finishPick();
          return;
        }

        const existingIndex = this._selectedElements.indexOf(target);
        if (existingIndex >= 0) {
          this._selectedElements.splice(existingIndex, 1);
        } else {
          this._selectedElements.push(target);
        }
        this._sessionVersion++;
        renderSelectedOverlays();
        renderTopBar();
        options.onUpdate?.(this._selectedElements.map((node) => analyzeElement(node)));
      };

      const onPointerDown = (event: PointerEvent) => {
        if (isDevtoolsOrCuelineNode(event.target as Node)) return;
        event.preventDefault();
        event.stopPropagation();
        event.stopImmediatePropagation();
      };

      const onKeyDown = (event: KeyboardEvent) => {
        if (event.key === 'Escape') {
          event.preventDefault();
          event.stopPropagation();
          this.cancelPick();
        } else if (event.key === 'Enter' && (multi || this._selectedElements.length > 0)) {
          event.preventDefault();
          event.stopPropagation();
          this.finishPick();
        } else if (event.key === 'ArrowUp' && this._hovered?.parentElement && this._hovered.parentElement !== document.body) {
          event.preventDefault();
          renderHovered(this._hovered.parentElement);
        }
      };

      const onScrollOrResize = () => renderSelectedOverlays();

      renderSelectedOverlays();
      renderTopBar();

      window.addEventListener('pointermove', onMove, true);
      window.addEventListener('pointerdown', onPointerDown, true);
      window.addEventListener('click', onClick, true);
      window.addEventListener('keydown', onKeyDown, true);
      window.addEventListener('scroll', onScrollOrResize, true);
      window.addEventListener('resize', onScrollOrResize, true);
      document.addEventListener('pointerleave', onLeave);
      window.addEventListener('blur', onLeave);

      this._cleanupPick = () => {
        this._picking = false;
        document.documentElement.style.cursor = '';
        window.removeEventListener('pointermove', onMove, true);
        window.removeEventListener('pointerdown', onPointerDown, true);
        window.removeEventListener('click', onClick, true);
        window.removeEventListener('keydown', onKeyDown, true);
        window.removeEventListener('scroll', onScrollOrResize, true);
        window.removeEventListener('resize', onScrollOrResize, true);
        document.removeEventListener('pointerleave', onLeave);
        window.removeEventListener('blur', onLeave);
        if (this._hoverBox) this._hoverBox.style.display = 'none';
        if (this._hud) this._hud.style.display = 'none';
        if (this._bar) this._bar.style.display = 'none';
        this._selectedLayer?.replaceChildren();
        this._hovered = null;
      };
    });
  }

  cancelPick(): void {
    const resolve = this._resolveSession;
    this._cleanupPick?.();
    this._cleanupPick = null;
    this._resolveSession = null;
    this._selectedElements = [];
    resolve?.(null);
  }

  highlightSelector(selector: string | null): void {
    this._ensureRoot();
    if (!this._matchesLayer) return;
    this._matchesLayer.replaceChildren();
    if (!selector || !selector.trim()) return;
    let elements: Element[] = [];
    try {
      elements = Array.from(document.querySelectorAll(selector)).filter((el) => !isDevtoolsOrCuelineNode(el));
    } catch {
      return;
    }
    for (const el of elements.slice(0, 20)) {
      const rect = el.getBoundingClientRect();
      if (rect.width === 0 && rect.height === 0) continue;
      const outline = document.createElement('div');
      Object.assign(outline.style, {
        position: 'fixed',
        left: `${rect.left - 3}px`,
        top: `${rect.top - 3}px`,
        width: `${rect.width + 6}px`,
        height: `${rect.height + 6}px`,
        border: '1.5px dashed #6366f1',
        borderRadius: '6px',
        background: 'rgba(99, 102, 241, 0.14)',
        pointerEvents: 'none',
      });
      this._matchesLayer.append(outline);
    }
  }

  destroy(): void {
    this.cancelPick();
    this._root?.remove();
    this._root = null;
  }
}
