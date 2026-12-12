import { z } from 'zod';

const safeMediaSource = (value: string) =>
  (/^(https:\/\/|http:\/\/|\/(?!\/)|\.\/)/.test(value) ||
    /^data:image\/(png|jpeg|jpg|gif|webp|avif);base64,[a-zA-Z0-9+/=]+$/.test(value)) &&
  !/[\u0000-\u001f]/.test(value);

const safeCssValue = (value: string) =>
  value.trim().length > 0 && !/[;{}<>\\\u0000-\u001f]/.test(value);

export const placementSchema = z.enum(['auto', 'top', 'bottom', 'left', 'right', 'center']);
export const modeSchema = z.enum(['tour', 'coach', 'beacons']);
export const animationSchema = z.enum(['morph', 'fade', 'none']);
export const missingTargetSchema = z.enum(['skip', 'center', 'error']);
export const radiusSchema = z.union([z.literal('auto'), z.number().nonnegative()]);
export const floatingPositionSchema = z.enum(['top-left', 'top-right', 'bottom-left', 'bottom-right', 'center']);
export const beaconPositionSchema = z.enum(['top-right', 'top-left', 'bottom-right', 'bottom-left', 'center']);
export const backdropClickSchema = z.enum(['ignore', 'close', 'next']);
export const scrollBehaviorSchema = z.enum(['smooth', 'auto', 'none']);
export const progressStyleSchema = z.enum(['counter', 'dots', 'bar', 'both', 'none']);
export const stylePresetSchema = z.enum(['default', 'glass', 'tabletop', 'midnight', 'high-contrast']);
export const themeModeSchema = z.enum(['auto', 'light', 'dark']);
export const viewportBucketSchema = z.enum(['mobile', 'tablet', 'desktop']);
export const advanceEventSchema = z.enum(['click', 'input', 'change', 'submit', 'mouseenter']);

export const labelsSchema = z.object({
  next: z.string().optional(),
  prev: z.string().optional(),
  skip: z.string().optional(),
  done: z.string().optional(),
  close: z.string().optional(),
}).strict();

export const styleConfigSchema = z.object({
  preset: stylePresetSchema.optional(),
  accentColor: z.string().refine(safeCssValue, 'Invalid CSS color value').optional(),
  accentTextColor: z.string().refine(safeCssValue, 'Invalid CSS color value').optional(),
  surfaceColor: z.string().refine(safeCssValue, 'Invalid CSS color value').optional(),
  textColor: z.string().refine(safeCssValue, 'Invalid CSS color value').optional(),
  mutedColor: z.string().refine(safeCssValue, 'Invalid CSS color value').optional(),
  borderColor: z.string().refine(safeCssValue, 'Invalid CSS color value').optional(),
  ringColor: z.string().refine(safeCssValue, 'Invalid CSS color value').optional(),
  ringWidth: z.number().nonnegative().max(16).optional(),
  backdropColor: z.string().refine(safeCssValue, 'Invalid CSS color value').optional(),
  backdropOpacity: z.number().min(0).max(1).optional(),
  borderRadius: z.number().nonnegative().max(48).optional(),
  maxWidth: z.number().int().min(200).max(900).optional(),
}).strict();

export const advanceOnSchema = z.object({
  selector: z.string().min(1).optional(),
  event: advanceEventSchema.default('click'),
}).strict();

export const whenSchema = z.record(
  z.union([
    z.string(),
    z.boolean(),
    z.array(z.union([z.string(), z.boolean()])).min(1),
  ]),
);

export const stepDefaultsSchema = z.object({
  placement: placementSchema.optional(),
  padding: z.number().nonnegative().optional(),
  radius: radiusSchema.optional(),
  animation: animationSchema.optional(),
  backdrop: z.boolean().optional(),
  backdropClick: backdropClickSchema.optional(),
  missingTarget: missingTargetSchema.optional(),
  waitForTargetMs: z.number().int().nonnegative().optional(),
  allowInteraction: z.boolean().optional(),
  overlap: z.enum(['avoid', 'allow']).optional(),
  draggable: z.boolean().optional(),
  floating: z.boolean().optional(),
  floatingPosition: floatingPositionSchema.optional(),
  scroll: scrollBehaviorSchema.optional(),
  lockScroll: z.boolean().optional(),
  showProgress: progressStyleSchema.optional(),
  showClose: z.boolean().optional(),
  showSkip: z.boolean().optional(),
  showPrev: z.boolean().optional(),
  ringPulse: z.boolean().optional(),
}).strict();

export const targetSchema = z.object({
  selector: z.string().min(1),
  primary: z.boolean().optional(),
  padding: z.number().nonnegative().optional(),
  radius: radiusSchema.optional(),
}).strict();

export const mediaSchema = z.object({
  type: z.enum(['image', 'gif', 'video']).default('image'),
  src: z.string().refine(safeMediaSource, 'Only HTTP(S), relative paths, or safe raster data URLs are allowed'),
  alt: z.string().optional(),
  aspectRatio: z.string().regex(/^\d+(\.\d+)?\/\d+(\.\d+)?$/).optional(),
  fit: z.enum(['cover', 'contain']).optional(),
  position: z.enum(['top', 'bottom']).optional(),
  maxHeight: z.number().int().min(40).max(800).optional(),
  controls: z.boolean().optional(),
  autoplay: z.boolean().optional(),
  loop: z.boolean().optional(),
  muted: z.boolean().optional(),
  expandable: z.boolean().optional(),
}).strict();

export const responsiveStepOverrideSchema = z.object({
  enabled: z.boolean().optional(),
  target: z.string().min(1).optional(),
  targets: z.array(targetSchema).min(1).optional(),
  title: z.string().optional(),
  body: z.string().optional(),
  ...stepDefaultsSchema.shape,
}).strict();

export const responsiveStepMapSchema = z.object({
  mobile: responsiveStepOverrideSchema.optional(),
  tablet: responsiveStepOverrideSchema.optional(),
  desktop: responsiveStepOverrideSchema.optional(),
}).strict();

export const responsiveTourOverrideSchema = z.object({
  enabled: z.boolean().optional(),
  ...stepDefaultsSchema.shape,
}).strict();

export const responsiveTourMapSchema = z.object({
  mobile: responsiveTourOverrideSchema.optional(),
  tablet: responsiveTourOverrideSchema.optional(),
  desktop: responsiveTourOverrideSchema.optional(),
}).strict();

export const stepSchema = z.object({
  id: z.string().min(1),
  since: z.number().int().positive().optional(),
  when: whenSchema.optional(),
  target: z.string().min(1).optional(),
  targets: z.array(targetSchema).min(1).optional(),
  title: z.string().default(''),
  body: z.string().default(''),
  media: mediaSchema.optional(),
  advanceOn: advanceOnSchema.optional(),
  beaconPosition: beaconPositionSchema.optional(),
  responsive: responsiveStepMapSchema.optional(),
  ...stepDefaultsSchema.shape,
}).strict().superRefine((step, context) => {
  if (step.target && step.targets) {
    context.addIssue({ code: z.ZodIssueCode.custom, message: 'Use either target or targets, not both' });
  }
  const primaryCount = step.targets?.filter((target) => target.primary).length ?? 0;
  if (primaryCount > 1) {
    context.addIssue({ code: z.ZodIssueCode.custom, message: 'Only one target can be primary' });
  }
});

export const tourConfigSchema = z.object({
  id: z.string().regex(/^[a-zA-Z0-9][a-zA-Z0-9._-]*$/),
  name: z.string().optional(),
  description: z.string().optional(),
  version: z.number().int().positive().default(1),
  mode: modeSchema.default('tour'),
  route: z.string().optional(),
  locale: z.enum(['en', 'ru']).optional(),
  theme: themeModeSchema.optional(),
  style: styleConfigSchema.optional(),
  defaults: stepDefaultsSchema.optional(),
  responsive: responsiveTourMapSchema.optional(),
  labels: labelsSchema.optional(),
  steps: z.array(stepSchema).min(1),
}).strict();

export const cuelineBundleSchema = z.object({
  version: z.number().int().positive().default(1),
  locale: z.enum(['en', 'ru']).optional(),
  theme: themeModeSchema.optional(),
  keyboard: z.boolean().optional(),
  closeOnEscape: z.boolean().optional(),
  style: styleConfigSchema.optional(),
  defaults: stepDefaultsSchema.optional(),
  responsive: responsiveTourMapSchema.optional(),
  labels: labelsSchema.optional(),
  tours: z.array(tourConfigSchema).min(1),
}).strict();

export const cuelineFileSchema = z.union([tourConfigSchema, cuelineBundleSchema]);

export type Placement = z.infer<typeof placementSchema>;
export type FloatingPosition = z.infer<typeof floatingPositionSchema>;
export type BeaconPosition = z.infer<typeof beaconPositionSchema>;
export type BackdropClick = z.infer<typeof backdropClickSchema>;
export type ScrollBehavior = z.infer<typeof scrollBehaviorSchema>;
export type ProgressStyle = z.infer<typeof progressStyleSchema>;
export type StylePreset = z.infer<typeof stylePresetSchema>;
export type ThemeMode = z.infer<typeof themeModeSchema>;
export type ViewportBucket = z.infer<typeof viewportBucketSchema>;
export type ResponsiveStepOverride = z.infer<typeof responsiveStepOverrideSchema>;
export type ResponsiveStepMap = z.infer<typeof responsiveStepMapSchema>;
export type ResponsiveTourOverride = z.infer<typeof responsiveTourOverrideSchema>;
export type ResponsiveTourMap = z.infer<typeof responsiveTourMapSchema>;
export type AdvanceEvent = z.infer<typeof advanceEventSchema>;
export type AdvanceOn = z.infer<typeof advanceOnSchema>;
export type StyleConfig = z.infer<typeof styleConfigSchema>;
export type TourMode = z.infer<typeof modeSchema>;
export type StepDefaults = z.infer<typeof stepDefaultsSchema>;
export type TourTarget = z.infer<typeof targetSchema>;
export type TourMedia = z.infer<typeof mediaSchema>;
export type TourStep = z.infer<typeof stepSchema>;
export type TourLabels = z.infer<typeof labelsSchema>;
export type WhenCondition = z.infer<typeof whenSchema>;
export type TourConfig = z.infer<typeof tourConfigSchema>;
export type TourConfigInput = z.input<typeof tourConfigSchema>;
export type CuelineBundleConfig = z.infer<typeof cuelineBundleSchema>;
export type CuelineBundleInput = z.input<typeof cuelineBundleSchema>;
export type CuelineFileConfig = TourConfig | CuelineBundleConfig;

export const isCuelineBundle = (input: unknown): input is CuelineBundleConfig =>
  Boolean(input && typeof input === 'object' && 'tours' in input && Array.isArray((input as { tours?: unknown }).tours));

export const parseTourConfig = (input: unknown): TourConfig => tourConfigSchema.parse(input);
export const safeParseTourConfig = (input: unknown) => tourConfigSchema.safeParse(input);

export const parseCuelineFile = (input: unknown): CuelineFileConfig =>
  input && typeof input === 'object' && 'tours' in input
    ? cuelineBundleSchema.parse(input)
    : tourConfigSchema.parse(input);

export const safeParseCuelineFile = (input: unknown) =>
  input && typeof input === 'object' && 'tours' in input
    ? cuelineBundleSchema.safeParse(input)
    : tourConfigSchema.safeParse(input);
