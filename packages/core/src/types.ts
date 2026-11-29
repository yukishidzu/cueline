import type { StepDefaults, TourConfig, TourLabels, TourStep } from '@cueline/schema';

export type ContextValue = string | boolean;
export type CuelineContext = Record<string, ContextValue>;

export interface TourProgress {
  completedVersion: number;
  dismissedAt?: number;
  seenStepIds: string[];
}

export interface StorageAdapter {
  get(tourId: string): TourProgress | null | Promise<TourProgress | null>;
  set(tourId: string, progress: TourProgress): void | Promise<void>;
  remove(tourId: string): void | Promise<void>;
}

export interface PopoverRenderProps {
  step: TourStep;
  stepIndex: number;
  totalSteps: number;
  title: string;
  body: string;
  labels: Required<TourLabels>;
  next: () => void;
  previous: () => void;
  skip: () => void;
}

export interface ContextSchemaEntry {
  key: string;
  label?: string;
  values?: string[];
}

export interface CuelineOptions {
  locale?: 'en' | 'ru';
  labels?: TourLabels;
  defaults?: StepDefaults;
  storage?: StorageAdapter;
  resolveText?: (value: string) => string;
  actions?: Record<string, () => void>;
  icons?: Record<string, SVGElement | (() => SVGElement)>;
  context?: CuelineContext;
  contextSchema?: ContextSchemaEntry[];
  theme?: 'auto' | 'light' | 'dark';
  zIndex?: number;
  debug?: boolean;
  devtools?: boolean;
  onError?: (error: Error) => void;
  renderPopover?: (props: PopoverRenderProps) => HTMLElement | null | void;
}

export interface StartOptions {
  onlyNew?: boolean;
  stepIndex?: number;
}

export interface CuelineState {
  activeTourId: string | null;
  stepIndex: number;
  isRunning: boolean;
}

export type CuelineEvent =
  | { type: 'start'; tourId: string }
  | { type: 'step'; tourId: string; step: TourStep; stepIndex: number }
  | { type: 'complete' | 'skip' | 'stop'; tourId: string }
  | { type: 'error'; tourId: string | null; error: Error };

export interface Cueline {
  register(config: TourConfig | TourConfig[]): () => void;
  start(tourId: string, options?: StartOptions): Promise<boolean>;
  preview(config: TourConfig, stepIndex?: number): Promise<boolean>;
  next(): Promise<void>;
  previous(): Promise<void>;
  goToStep(stepIndex: number): Promise<void>;
  skip(): Promise<void>;
  stop(): void;
  setLocale(locale: 'en' | 'ru'): void;
  setContext(context: Partial<CuelineContext>): void;
  getContext(): CuelineContext;
  getState(): CuelineState;
  getRegisteredTours(): TourConfig[];
  notifyRouteChange(path: string): void;
  on(listener: (event: CuelineEvent) => void): () => void;
  destroy(): void;
  readonly options: CuelineOptions;
}
