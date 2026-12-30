import { plan } from './planning';
import { config } from './gateway';
import { profile, assessment } from './harness';
import { book } from './library';
import { term, course, event } from './schedule';
import { z } from 'zod';
export const id = z.uuid(),
  name = z.string().trim().min(1).max(250);
export const uuid = () => crypto.randomUUID();
export const subject = z.strictObject({
  id,
  name,
  category: name,
  cover: z.int().min(0).max(10),
  recent: z.int(),
});
export type Subject = z.infer<typeof subject>;
export const schema = z.strictObject({
  version: z.union([z.literal(1), z.literal(2)]).transform(() => 2 as const),
  rev: z.int().nonnegative(),
  theme: z.enum(['dark', 'light', 'system']),
  accent: z.enum(['ink-green', 'mist-blue', 'soft-lavender', 'warm-gray']),
  plans: plan.array().default([]),
  provider: config.optional(),
  savedProviders: config.array().optional(),
  profiles: profile.array().default([]),
  paper: assessment.optional(),
  books: book.array().default([]),
  term: term.optional(),
  courses: course.array(),
  events: event.array(),
  subjects: subject.array(),
});
export type State = z.infer<typeof schema>;
export const motifs = [
  '',
  's_acc',
  's_pe',
  's_emath',
  's_micro',
  's_macro',
  's_mgt',
  's_fin',
  's_fm',
  's_stat',
  's_eng',
];
export function initial(): State {
  return {
    plans: [],
    profiles: [],
    books: [],
    courses: [],
    events: [],
    version: 2,
    rev: 0,
    theme: 'dark',
    accent: 'ink-green',
    subjects:
      '会计学原理 政治经济学 经济数学 微观经济学 宏观经济学 管理学原理 金融学 财务管理 统计学 大学英语'
        .split(' ')
        .map((name, i) => ({
          id: uuid(),
          name,
          category: [
            '专业核心',
            '经济基础',
            '数学与统计',
            '经济基础',
            '经济基础',
            '专业核心',
            '专业核心',
            '专业核心',
            '数学与统计',
            '通识',
          ][i],
          cover: i + 1,
          recent: 0,
        })),
  };
}
