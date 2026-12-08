import type { Dataset } from './types.ts';

export interface DatasetDictionary {
  slug: string;
  title: string;
  description: string;
  tables: Array<{
    name: string;
    description: string;
    columns: Array<{ name: string; description: string; sensitive: boolean }>;
  }>;
  /** Natural questions that reveal the planted insights (demo starter questions). */
  questions: string[];
}

/** Curated dictionary for a generated dataset: what a project admin would approve. */
export function toDictionary(dataset: Dataset): DatasetDictionary {
  return {
    slug: dataset.slug,
    title: dataset.title,
    description: dataset.description,
    tables: dataset.tables.map((table) => ({
      name: table.name,
      description: table.description,
      columns: table.columns.map((column) => ({
        name: column.name,
        description: column.description,
        sensitive: column.sensitive === true,
      })),
    })),
    questions: dataset.insights.map((insight) => insight.question),
  };
}
