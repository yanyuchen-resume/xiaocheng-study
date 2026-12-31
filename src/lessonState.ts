import { z } from 'zod';

const time = z.int().positive();
export const foundations = ['想不起来了', '完全没学过', '大概知道', '可以直接做题'] as const;
export const sprintSchema = z.strictObject({
  start: time,
  date: z.iso.date().optional(),
  at: z.iso.time({ precision: -1 }).optional(),
  minutes: time.max(1440).optional(),
  background: z.enum(foundations).optional(),
  resumed: z.uuid().array().max(16).optional(),
  scopes: z.uuid().array().min(1).max(16),
  event: z.uuid().optional(),
});
export type Sprint = z.infer<typeof sprintSchema>;
export const actions = [
  'EXAMPLE',
  'CHANGE',
  'TRY',
  'HINT',
  'FORGOT',
  'ALONE',
  'SIMILAR',
  'WHY',
  'NEXT',
  'SKIP',
  'FINISH',
  'CHECK',
  'SHEET',
  'LAB',
  'RETELL',
] as const;
export type Action = (typeof actions)[number];
export const activity = z.strictObject({
  id: z.uuid(),
  session: z.uuid(),
  scope: z.uuid(),
  node: z.string(),
  time,
  stage: z.enum(['讲解', '练习', '反馈', '收尾']),
  type: z.enum(actions),
  record: z.uuid().optional(),
  pending: z.boolean(),
  check: z
    .strictObject({ index: z.int().min(0).max(1), choice: z.int().min(-1).max(2), right: z.boolean() })
    .optional(),
});
export type Activity = z.infer<typeof activity>;
const note = z.string().trim().min(1).max(240);
export const retellFeedback = z.strictObject({
  matches: note,
  missing: note,
  errors: note,
  explanation: note,
});
export const retelling = z.strictObject({
  node: z.string(),
  time,
  words: z.string().trim().min(1).max(900),
  feedback: retellFeedback.optional(),
  tokens: z.int().nonnegative().optional(),
});
export type Retelling = z.infer<typeof retelling>;
