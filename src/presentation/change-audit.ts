import type { EntityVersionDiff } from "@/domain/entity-version-diff";

export interface AuditData {
  technical: EntityVersionDiff["changes"];
  unresolved: EntityVersionDiff["unresolved"];
}

export type AuditRecord = AuditData[keyof AuditData][number];
export const AUDIT_CHUNK_SIZE = 20;

export interface AuditDirectory {
  titles: string[];
  initial: AuditRecord[];
}

// Titles can repeat. The projection hash and ordinal together identify a record.
export function auditRecord(
  data: AuditData,
  index: number,
): AuditRecord | undefined {
  if (!Number.isSafeInteger(index) || index < 0) return;
  return index < data.unresolved.length
    ? data.unresolved[index]
    : data.technical[index - data.unresolved.length];
}

export function auditDirectory(data: AuditData): AuditDirectory {
  const { unresolved, technical } = data;
  const titles = [
    ...unresolved.map((value) => `${value.entityKey} · ${value.reason}`),
    ...technical.map((value) => `${value.entityKey} · ${value.path}`),
  ];
  const initial = [
    ...unresolved.slice(0, AUDIT_CHUNK_SIZE),
    ...technical.slice(0, Math.max(0, AUDIT_CHUNK_SIZE - unresolved.length)),
  ];
  return { titles, initial };
}
