import type { Rect } from './geometry';

const svgNamespace = 'http://www.w3.org/2000/svg';

export const animationDurations = {
  leave: 90,
  fade: 180,
  morph: 300,
  reveal: 120,
  maxSettle: 900,
} as const;

let overlayId = 0;

export class SpotlightOverlay {
  readonly root: HTMLDivElement;
  private readonly cutouts: SVGGElement;
  private readonly rings: SVGGElement;
  private frame = 0;
  private rects: Rect[] = [];

  constructor(zIndex: number, allowInteraction: boolean, onBackdrop: () => void) {
    this.root = document.createElement('div');
    this.root.className = 'cl-root';
    this.root.style.setProperty('--cl-z-index', String(zIndex));
    const svg = document.createElementNS(svgNamespace, 'svg');
    svg.setAttribute('class', 'cl-overlay');
    svg.setAttribute('aria-hidden', 'true');
    const maskId = `cl-mask-${++overlayId}`;
    const defs = document.createElementNS(svgNamespace, 'defs');
    const mask = document.createElementNS(svgNamespace, 'mask');
    mask.id = maskId;
    const background = document.createElementNS(svgNamespace, 'rect');
    background.setAttribute('width', '100%');
    background.setAttribute('height', '100%');
    background.setAttribute('fill', 'white');
    this.cutouts = document.createElementNS(svgNamespace, 'g');
    mask.append(background, this.cutouts);
    defs.append(mask);
    const backdrop = document.createElementNS(svgNamespace, 'rect');
    backdrop.setAttribute('class', 'cl-backdrop');
    backdrop.setAttribute('width', '100%');
    backdrop.setAttribute('height', '100%');
    backdrop.setAttribute('mask', `url(#${maskId})`);
    this.rings = document.createElementNS(svgNamespace, 'g');
    svg.append(defs, backdrop, this.rings);
    this.root.append(svg);
    this.root.style.pointerEvents = allowInteraction ? 'none' : 'auto';
    this.root.addEventListener('click', (event) => {
      if (event.target === backdrop || event.target === svg || event.target === this.root) onBackdrop();
    });
    document.body.append(this.root);
  }

  update(rects: Rect[], animation: 'morph' | 'fade' | 'none'): void {
    const previous = this.rects;
    this.rects = rects;
    cancelAnimationFrame(this.frame);
    const reduced = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (animation === 'none' || reduced || !previous.length || !rects.length) {
      this.draw(rects);
      return;
    }
    if (animation === 'fade') {
      this.root.animate([{ opacity: 0.65 }, { opacity: 1 }], { duration: animationDurations.fade });
      this.draw(rects);
      return;
    }
    const from = rects.map((rect, index) => previous[index] ?? {
      x: rect.x + rect.width / 2,
      y: rect.y + rect.height / 2,
      width: 0,
      height: 0,
      radius: rect.radius,
    });
    const started = performance.now();
    const tick = (now: number) => {
      const progress = Math.min(1, (now - started) / animationDurations.morph);
      const eased = 1 - Math.pow(1 - progress, 3);
      this.draw(rects.map((rect, index) => {
        const start = from[index]!;
        return {
          x: start.x + (rect.x - start.x) * eased,
          y: start.y + (rect.y - start.y) * eased,
          width: start.width + (rect.width - start.width) * eased,
          height: start.height + (rect.height - start.height) * eased,
          radius: (start.radius ?? 0) + ((rect.radius ?? 0) - (start.radius ?? 0)) * eased,
        };
      }));
      if (progress < 1) this.frame = requestAnimationFrame(tick);
    };
    this.frame = requestAnimationFrame(tick);
  }

  private draw(rects: Rect[]): void {
    this.cutouts.replaceChildren();
    this.rings.replaceChildren();
    for (const rect of rects) {
      const cutout = document.createElementNS(svgNamespace, 'rect');
      cutout.setAttribute('x', String(rect.x));
      cutout.setAttribute('y', String(rect.y));
      cutout.setAttribute('width', String(Math.max(0, rect.width)));
      cutout.setAttribute('height', String(Math.max(0, rect.height)));
      cutout.setAttribute('rx', String(rect.radius ?? 0));
      cutout.setAttribute('fill', 'black');
      const ring = document.createElementNS(svgNamespace, 'rect');
      ring.setAttribute('class', 'cl-highlight-ring');
      for (const attribute of ['x', 'y', 'width', 'height', 'rx']) {
        ring.setAttribute(attribute, cutout.getAttribute(attribute) ?? '0');
      }
      this.cutouts.append(cutout);
      this.rings.append(ring);
    }
  }

  destroy(): void {
    cancelAnimationFrame(this.frame);
    this.root.remove();
  }
}
