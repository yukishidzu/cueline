import { createCueline } from '@cueline/core';
import type { Cueline, CuelineOptions, TourConfig } from '@cueline/core';
import {
  createContext,
  forwardRef,
  useContext,
  useEffect,
  useState,
} from 'react';
import type { ButtonHTMLAttributes, MouseEvent, ReactNode } from 'react';

const CuelineContext = createContext<Cueline | null>(null);

export interface CuelineProviderProps {
  children?: ReactNode;
  options?: CuelineOptions;
  tours?: TourConfig[];
}

export function CuelineProvider({ children, options = {}, tours = [] }: CuelineProviderProps) {
  const [cueline] = useState(() => createCueline({ ...options, devtools: false }));
  useEffect(() => cueline.register(tours), [cueline, tours]);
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

export interface CuelineTriggerProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  tour: string;
  onlyNew?: boolean;
}

export const CuelineTrigger = forwardRef<HTMLButtonElement, CuelineTriggerProps>(function CuelineTrigger(
  { tour, onlyNew = false, onClick, type = 'button', children, ...props },
  ref,
) {
  const cueline = useCueline();
  const start = (event: MouseEvent<HTMLButtonElement>) => {
    onClick?.(event);
    if (!event.defaultPrevented) void cueline.start(tour, { onlyNew });
  };
  return <button {...props} ref={ref} type={type} onClick={start}>{children}</button>;
});
