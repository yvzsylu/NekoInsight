import type { Row } from './csv.ts';

export interface ColumnDoc {
  name: string;
  description: string;
  sensitive?: boolean;
}

export interface TableOutput {
  name: string;
  description: string;
  columns: ColumnDoc[];
  rows: Row[];
}

export interface PlantedInsight {
  id: string;
  title: string;
  detail: string;
  /** A natural Turkish question that reveals the insight. */
  question: string;
}

export interface Dataset {
  /** Folder name under datasets/ */
  slug: string;
  title: string;
  description: string;
  period: { from: string; to: string };
  tables: TableOutput[];
  insights: PlantedInsight[];
}
