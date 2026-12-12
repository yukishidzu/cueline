/// <reference types="vite/client" />

declare module '*.cueline.yaml' {
  import type { TourConfig } from '@cueline/core';
  const tour: TourConfig;
  export default tour;
}

declare module '*cueline.config.yaml' {
  import type { CuelineBundleConfig } from '@cueline/core';
  const bundle: CuelineBundleConfig;
  export default bundle;
}
