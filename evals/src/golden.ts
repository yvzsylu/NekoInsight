import { z } from '../../supabase/functions/_shared/deps.ts';

export const GoldenQuestion = z.strictObject({
  id: z.string().regex(/^[a-z]{2}\d{2}$/),
  difficulty: z.enum(['easy', 'medium', 'hard']),
  tags: z.array(z.string()).min(1),
  question: z.string().min(5),
  sql: z.string().min(10),
  ordered: z.boolean().optional(),
  compareColumns: z.array(z.string()).min(1).optional(),
});
export type GoldenQuestion = z.infer<typeof GoldenQuestion>;

export const GoldenSet = z.strictObject({
  project: z.string(),
  projectId: z.uuid(),
  /** Fixed "today" so relative periods (geçen ay, bu yıl) have one right answer. */
  today: z.iso.date(),
  questions: z.array(GoldenQuestion).min(1),
});
export type GoldenSet = z.infer<typeof GoldenSet>;

export async function loadGolden(path: string | URL): Promise<GoldenSet> {
  const set = GoldenSet.parse(JSON.parse(await Deno.readTextFile(path)));
  const ids = new Set(set.questions.map((q) => q.id));
  if (ids.size !== set.questions.length) throw new Error(`${path}: duplicate question ids`);
  return set;
}
