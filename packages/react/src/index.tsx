import { createCueline } from '@cueline/core';
import type {
  Cueline,
  CuelineBundleConfig,
  CuelineEvent,
  CuelineOptions,
  CuelineState,
  TourConfig,
} from '@cueline/core';
import {
  createContext,
  forwardRef,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import type { ButtonHTMLAttributes, MouseEvent, ReactNode } from 'react';

const CuelineContext = createContext<Cueline | null>(null);

export interface CuelineProviderProps {
  children?: ReactNode;
  options?: CuelineOptions;
  tours?: TourConfig[];
  config?: CuelineBundleConfig | TourConfig | TourConfig[];
}

export function CuelineProvider({ children, options = {}, tours = [], config }: CuelineProviderProps) {
  const [cueline] = useState(() => createCueline({ ...options, devtools: false }));
  const initialMount = useRef(true);

  useEffect(() => {
    const cleanups: Array<() => void> = [];
    if (config) cleanups.push(cueline.register(config));
    if (tours.length) cleanups.push(cueline.register(tours));
    return () => {
      for (const cleanup of cleanups) cleanup();
    };
  }, [cueline, tours, config]);

  useEffect(() => {
    if (initialMount.current) {
      initialMount.current = false;
      return;
    }
    const { devtools: _devtools, ...runtimeOptions } = options;
    cueline.configure(runtimeOptions);
  }, [cueline, options]);

  useEffect(() => {
    if (!options.devtools) return;
    let active = true;
    let cleanup: (() => void) | undefined;
    void import('@cueline/core/devtools').then(({ installCuelineBridge }) => {
      if (active) cleanup = installCuelineBridge(cueline);
    });
    return () => {
      active = false;
      cleanup?.();
    };
  }, [cueline, options.devtools]);

  useEffect(() => () => cueline.destroy(), [cueline]);
  return <CuelineContext.Provider value={cueline}>{children}</CuelineContext.Provider>;
}

export function useCueline(): Cueline {
  const cueline = useContext(CuelineContext);
  if (!cueline) throw new Error('useCueline must be used inside CuelineProvider.');
  return cueline;
}

export function useCuelineState(): CuelineState {
  const cueline = useCueline();
  const [state, setState] = useState<CuelineState>(() => cueline.getState());
  useEffect(() => {
    setState(cueline.getState());
    return cueline.on((_event: CuelineEvent) => {
      setState(cueline.getState());
    });
  }, [cueline]);
  return state;
}

export interface CuelineTriggerProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  tour: string;
  onlyNew?: boolean;
  stepIndex?: number;
}

export const CuelineTrigger = forwardRef<HTMLButtonElement, CuelineTriggerProps>(function CuelineTrigger(
  { tour, onlyNew = false, stepIndex, onClick, type = 'button', children, ...props },
  ref,
) {
  const cueline = useCueline();
  const start = (event: MouseEvent<HTMLButtonElement>) => {
    onClick?.(event);
    if (!event.defaultPrevented) {
      void cueline.start(tour, { onlyNew, ...(stepIndex !== undefined ? { stepIndex } : {}) });
    }
  };
  return <button {...props} ref={ref} type={type} onClick={start}>{children}</button>;
});
