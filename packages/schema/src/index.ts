import { z } from 'zod';

const safeMediaSource = (value: string) =>
  /^(https:\/\/|http:\/\/|\/(?!\/))/.test(value) && !/[\u0000-\u001f]/.test(value);

export const placementSchema = z.enum(['auto', 'top', 'bottom', 'left', 'right', 'center']);
export const modeSchema = z.enum(['tour', 'coach', 'beacons']);
export const animationSchema = z.enum(['morph', 'fade', 'none']);
export const missingTargetSchema = z.enum(['skip', 'center', 'error']);
export const radiusSchema = z.union([z.literal('auto'), z.number().nonnegative()]);
export const floatingPositionSchema = z.enum(['top-left', 'top-right', 'bottom-left', 'bottom-right', 'center']);

export const labelsSchema = z.object({
  next: z.string().optional(),
  prev: z.string().optional(),
  skip: z.string().optional(),
  done: z.string().optional(),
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
  backdropClick: z.enum(['ignore', 'close']).optional(),
  missingTarget: missingTargetSchema.optional(),
  waitForTargetMs: z.number().int().nonnegative().optional(),
  allowInteraction: z.boolean().optional(),
  overlap: z.enum(['avoid', 'allow']).optional(),
  draggable: z.boolean().optional(),
  floating: z.boolean().optional(),
  floatingPosition: floatingPositionSchema.optional(),
}).strict();

export const targetSchema = z.object({
  selector: z.string().min(1),
  primary: z.boolean().optional(),
  padding: z.number().nonnegative().optional(),
  radius: radiusSchema.optional(),
}).strict();

export const mediaSchema = z.object({
  type: z.enum(['image', 'video']),
  src: z.string().refine(safeMediaSource, 'Only HTTP(S) URLs and absolute paths are allowed'),
  alt: z.string().optional(),
  aspectRatio: z.string().regex(/^\d+(\.\d+)?\/\d+(\.\d+)?$/).optional(),
  controls: z.boolean().optional(),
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
  version: z.number().int().positive().default(1),
  mode: modeSchema.default('tour'),
  route: z.string().optional(),
  locale: z.enum(['en', 'ru']).optional(),
  defaults: stepDefaultsSchema.optional(),
  labels: labelsSchema.optional(),
  steps: z.array(stepSchema).min(1),
}).strict();

export type Placement = z.infer<typeof placementSchema>;
export type FloatingPosition = z.infer<typeof floatingPositionSchema>;
export type TourMode = z.infer<typeof modeSchema>;
export type StepDefaults = z.infer<typeof stepDefaultsSchema>;
export type TourTarget = z.infer<typeof targetSchema>;
export type TourMedia = z.infer<typeof mediaSchema>;
export type TourStep = z.infer<typeof stepSchema>;
export type TourLabels = z.infer<typeof labelsSchema>;
export type WhenCondition = z.infer<typeof whenSchema>;
export type TourConfig = z.infer<typeof tourConfigSchema>;
export type TourConfigInput = z.input<typeof tourConfigSchema>;

export const parseTourConfig = (input: unknown): TourConfig => tourConfigSchema.parse(input);
export const safeParseTourConfig = (input: unknown) => tourConfigSchema.safeParse(input);
