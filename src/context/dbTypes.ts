export const DB_TYPES = ["BIGINT", "DOUBLE", "VARCHAR", "TEXT", "TIMESTAMP", "DATE", "BOOLEAN"] as const;
export type ColumnTypeOverrides = Record<string, Record<string, string>>;
