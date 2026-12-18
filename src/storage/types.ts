import type { AppData, Category, Execution, Settings, TaskDef } from '../domain/types.ts';

/** مجموعة تغييرات تُكتب دفعة واحدة */
export interface Changes {
  tasks?: TaskDef[];
  executions?: Execution[];
  deleteExecutions?: string[];
  categories?: Category[];
  settings?: Settings;
}

export interface Storage {
  /** null لو مفيش بيانات محفوظة قبل كده */
  load(): Promise<AppData | null>;
  apply(changes: Changes): Promise<void>;
  replaceAll(data: AppData): Promise<void>;
  clear(): Promise<void>;
}
