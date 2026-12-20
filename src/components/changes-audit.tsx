"use client";
import { useMemo, useState } from "react";
import { InfiniteList } from "./infinite-list";
import { DeferredResource } from "./deferred-resource";
import {
  AUDIT_CHUNK_SIZE,
  auditDirectory,
  auditRecord,
  type AuditData,
  type AuditDirectory,
  type AuditRecord,
} from "@/presentation/change-audit";
import { useTranslations } from "@/i18n/provider";

export function ChangesAudit(
  props: AuditData | { resource: string; count: number },
) {
  const t = useTranslations();
  const [opened, setOpened] = useState(false);
  const count =
    "resource" in props
      ? props.count
      : props.technical.length + props.unresolved.length;
  return (
    <details
      className="mt-2"
      onToggle={(event) => setOpened(event.currentTarget.open)}
    >
      <summary>
        {t("原始资料及尚未解释的变化（{value0}）", { value0: count })}
      </summary>
      {opened &&
        ("resource" in props ? (
          <DeferredResource<AuditDirectory>
            url={`${props.resource}&record=list`}
          >
            {(directory) => (
              <AuditRecords directory={directory} source={props.resource} />
            )}
          </DeferredResource>
        ) : (
          <AuditRecords directory={auditDirectory(props)} source={props} />
        ))}
    </details>
  );
}

function AuditRecords({
  directory,
  source,
}: {
  directory: AuditDirectory;
  source: string | AuditData;
}) {
  const records = useMemo(
    () => directory.titles.map((title, index) => ({ title, index })),
    [directory.titles],
  );
  return (
    <InfiniteList
      source={{
        kind: "local",
        items: records,
        chunkSize: AUDIT_CHUNK_SIZE,
        identity: typeof source === "string" ? source : undefined,
      }}
      getKey={(record) => record.index}
      showComplete={false}
      renderChunk={(items) =>
        items.map(({ title, index }) => (
          <AuditEntry
            key={index}
            title={title}
            value={
              typeof source === "string"
                ? (directory.initial[index] ?? `${source}&record=${index}`)
                : auditRecord(source, index)!
            }
          />
        ))
      }
    />
  );
}

function AuditEntry({
  title,
  value,
}: {
  title: string;
  value: string | AuditRecord;
}) {
  const [open, setOpen] = useState(false);
  return (
    <details
      className="mt-2 text-[10px] break-all"
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary>{title}</summary>
      {open &&
        (typeof value === "string" ? (
          <DeferredResource<AuditRecord> url={value}>
            {auditText}
          </DeferredResource>
        ) : (
          auditText(value)
        ))}
    </details>
  );
}

function auditText(value: AuditRecord) {
  return (
    <pre className="whitespace-pre-wrap break-all">
      {JSON.stringify(value, null, 2)}
    </pre>
  );
}
