import type { StyleConfig } from '@cueline/schema';
import type { Rect } from './geometry';

const svgNamespace = 'http://www.w3.org/2000/svg';

export const animationDurations = {
  leave: 50,
  fade: 120,
  morph: 180,
  scrollMax: 700,
} as const;

let overlayId = 0;

export class SpotlightOverlay {
  readonly root: HTMLDivElement;
  private readonly _backdrop: SVGRectElement;
  private readonly _cutouts: SVGGElement;
  private readonly _rings: SVGGElement;
  private _rects: Rect[] = [];
  private _pulse = false;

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
    this._cutouts = document.createElementNS(svgNamespace, 'g');
    mask.append(background, this._cutouts);
    defs.append(mask);
    this._backdrop = document.createElementNS(svgNamespace, 'rect');
    this._backdrop.setAttribute('class', 'cl-backdrop');
    this._backdrop.setAttribute('width', '100%');
    this._backdrop.setAttribute('height', '100%');
    this._backdrop.setAttribute('mask', `url(#${maskId})`);
    this._rings = document.createElementNS(svgNamespace, 'g');
    svg.append(defs, this._backdrop, this._rings);
    this.root.append(svg);
    this.root.style.pointerEvents = allowInteraction ? 'none' : 'auto';
    this.root.addEventListener('click', (event) => {
      if (event.target === this._backdrop || event.target === svg || event.target === this.root) onBackdrop();
    });
    document.body.append(this.root);
  }

  configure(showBackdrop: boolean, allowInteraction: boolean, ringPulse: boolean, style?: StyleConfig): void {
    this._backdrop.style.display = showBackdrop ? '' : 'none';
    this.root.style.pointerEvents = allowInteraction ? 'none' : 'auto';
    this._pulse = ringPulse;
    const setVar = (name: string, value?: string | number) => {
      if (value === undefined) this.root.style.removeProperty(name);
      else this.root.style.setProperty(name, String(value));
    };
    setVar('--cl-ring', style?.ringColor);
    setVar('--cl-ring-width', style?.ringWidth);
    setVar('--cl-backdrop-color', style?.backdropColor);
    setVar('--cl-backdrop-opacity', style?.backdropOpacity);
    if (style?.preset) this.root.dataset.preset = style.preset;
    else delete this.root.dataset.preset;
  }

  getRects(): Rect[] {
    return this._rects;
  }

  render(rects: Rect[]): void {
    this._rects = rects;
    this._draw(rects);
  }

  fadeIn(): Promise<void> {
    if (typeof this.root.animate !== 'function') return Promise.resolve();
    const handle = this.root.animate([{ opacity: 0.65 }, { opacity: 1 }], { duration: animationDurations.fade });
    return handle.finished.then(() => undefined, () => undefined);
  }

  private _draw(rects: Rect[]): void {
    this._cutouts.replaceChildren();
    this._rings.replaceChildren();
    for (const rect of rects) {
      const cutout = document.createElementNS(svgNamespace, 'rect');
      cutout.setAttribute('x', String(rect.x));
      cutout.setAttribute('y', String(rect.y));
      cutout.setAttribute('width', String(Math.max(0, rect.width)));
      cutout.setAttribute('height', String(Math.max(0, rect.height)));
      cutout.setAttribute('rx', String(rect.radius ?? 0));
      cutout.setAttribute('fill', 'black');
      const ring = document.createElementNS(svgNamespace, 'rect');
      ring.setAttribute('class', this._pulse ? 'cl-highlight-ring cl-ring-pulse' : 'cl-highlight-ring');
      for (const attribute of ['x', 'y', 'width', 'height', 'rx']) {
        ring.setAttribute(attribute, cutout.getAttribute(attribute) ?? '0');
      }
      this._cutouts.append(cutout);
      this._rings.append(ring);
    }
  }

  destroy(): void {
    this.root.remove();
  }
}
