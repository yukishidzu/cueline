/// <reference types="vite/client" />

declare module '*.cueline.yaml' {
  import type { TourConfig } from '@cueline/core';
  const tour: TourConfig;
  export default tour;
}
