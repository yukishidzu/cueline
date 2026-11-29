import type { Rect } from './geometry';

const svgNamespace = 'http://www.w3.org/2000/svg';

export const animationDurations = {
  leave: 50,
  fade: 120,
  morph: 180,
  reveal: 80,
  scrollMax: 700,
} as const;

let overlayId = 0;

export class SpotlightOverlay {
  readonly root: HTMLDivElement;
  private readonly cutouts: SVGGElement;
  private readonly rings: SVGGElement;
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

  getRects(): Rect[] {
    return this.rects;
  }

  render(rects: Rect[]): void {
    this.rects = rects;
    this.draw(rects);
  }

  fadeIn(): Promise<void> {
    if (typeof this.root.animate !== 'function') return Promise.resolve();
    const handle = this.root.animate([{ opacity: 0.65 }, { opacity: 1 }], { duration: animationDurations.fade });
    return handle.finished.then(() => undefined, () => undefined);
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
    this.root.remove();
  }
}
