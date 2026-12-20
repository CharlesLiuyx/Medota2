import { setImmediate } from "node:timers/promises";
import { withoutSourceLayout } from "@/importers/keyvalues/data";
import { UNIT_ADAPTER_VERSION } from "@/importers/dota-vpk/unit-adapter";
import type { readPinnedUnitSnapshot } from "@/importers/dota-vpk/unit-snapshot";
import type {
  EntityCoverage,
  EntityKind,
  EntityVersionSnapshot,
  EntityVersionState,
  SourceEvidence,
} from "@/domain/entity-version-diff";
import type { VerifiedReadSnapshot } from "./environment/contract";
import type { ActiveDatasetMeta } from "./repositories/heroes";

export const CATALOG_PROJECTION = "entity-projection-v3";
export type ProjectionMeta = Pick<
  ActiveDatasetMeta,
  | "datasetVersionId"
  | "assetDatasetVersionId"
  | "sourceCommit"
  | "clientVersion"
  | "sourceRepository"
  | "importerVersion"
  | "schemaVersion"
>;
type Row = Record<string, unknown>;
export const omit = (row: Row, keys: string[]) =>
  Object.fromEntries(
    Object.entries(row).filter(([key]) => !keys.includes(key)),
  );
export const group = (
  identityScheme: string,
  entities: EntityVersionState[],
  reason: string | null = null,
): EntityCoverage => ({
  identityScheme,
  entities,
  status: reason ? "partial" : "complete",
  reason,
});

/** Same endpoint projection for online comparison and offline release review.
 * The caller owns the verified read transaction. Map groups are added separately. */
export async function populateCatalogVersion(
  reader: VerifiedReadSnapshot,
  snapshot: EntityVersionSnapshot,
  meta: ProjectionMeta,
  units: Awaited<ReturnType<typeof readPinnedUnitSnapshot>>,
  yieldToRequests: () => Promise<void> = setImmediate,
) {
  snapshot.implementation.catalogImporter = meta.importerVersion;
  snapshot.implementation.catalogSchema = meta.schemaVersion;
  const specs: Array<{
    kind: EntityKind;
    table: string;
    identity: (r: Row) => string;
    omit?: string[];
    path?: string;
  }> = [
    {
      kind: "hero",
      table: "heroes",
      identity: (r) => String(r.internal_name),
      path: "scripts/npc/npc_heroes.txt",
    },
    {
      kind: "ability",
      table: "abilities",
      identity: (r) => String(r.internal_name),
      omit: ["raw_sha256", "resolved_sha256", "unknown_fields"],
    },
    {
      kind: "facet",
      table: "facets",
      identity: (r) => `${r.hero_id}:${r.facet_key}`,
    },
    {
      kind: "relation",
      table: "hero_ability_bindings",
      identity: (r) =>
        `hero-ability:${r.hero_id}:${r.relation_kind}:${r.relation_kind === "declared_in_hero_file" ? "declaration" : r.source_slot}:${r.ability_internal_name}`,
      // Binding ordinal is a slot number or a source line; source_slot carries the actual slot identity.
      omit: ["derivation_version", "ordinal"],
    },
    {
      kind: "relation",
      table: "facet_ability_bindings",
      identity: (r) =>
        `facet-ability:${r.hero_id}:${r.facet_key}:${r.ability_internal_name}`,
    },
    {
      kind: "relation",
      table: "ability_id_mappings",
      identity: (r) => `ability-id:${r.internal_name}:${r.ability_id}`,
      omit: ["id"],
    },
    {
      kind: "relation",
      table: "hero_roles",
      identity: (r) => `hero-role:${r.hero_id}:${r.role}`,
      path: "scripts/npc/npc_heroes.txt",
    },
    {
      kind: "localization",
      table: "hero_localizations",
      identity: (r) => `hero:${r.hero_id}:${r.locale}`,
    },
    {
      kind: "localization",
      table: "ability_localizations",
      identity: (r) => `ability:${r.ability_internal_name}:${r.locale}`,
    },
  ];
  // One verified read transaction per endpoint: do not fan a single page out
  // to 26 pool checkouts, each with its own session setup and attestation.
  const tables = [];
  for (const spec of specs) {
    tables.push(
      await reader.query<Row>(
        `SELECT * FROM ${spec.table} WHERE dataset_version_id=$1`,
        [meta.datasetVersionId],
      ),
    );
  }
  const [sourceRows, files, values, assets] = [
    await reader.query<Row>(
      `SELECT entity_type, entity_key, occurrence_ordinal, unknown_fields, raw_definition,
                    source_path, source_line
               FROM entity_source_records WHERE dataset_version_id=$1 ORDER BY occurrence_ordinal`,
      [meta.datasetVersionId],
    ),
    await reader.query<{ source_path: string; raw_sha256: string }>(
      "SELECT f.source_path,f.raw_sha256 FROM source_snapshot_files f JOIN hero_catalog_dataset_versions v ON v.source_snapshot_id=f.source_snapshot_id WHERE v.id=$1",
      [meta.datasetVersionId],
    ),
    await reader.query<Row>(
      "SELECT * FROM ability_values WHERE dataset_version_id=$1 ORDER BY ability_internal_name,ordinal",
      [meta.datasetVersionId],
    ),
    await reader.query<Row>(
      "SELECT b.*, o.logical_path, o.source_repository, o.source_commit, o.client_version, o.source_content_sha256, o.original_blob_sha256 FROM entity_asset_bindings b JOIN asset_objects o ON o.id=b.asset_object_id WHERE b.asset_dataset_version_id=$1",
      [meta.assetDatasetVersionId],
    ),
  ] as const;
  const filesByPath = new Map(
    files.rows.map((file) => [file.source_path, file.raw_sha256]),
  );
  const sourcesByEntity = new Map<string, Row[]>();
  for (const row of sourceRows.rows) {
    const key = `${row.entity_type}:${row.entity_key}`;
    const rows = sourcesByEntity.get(key) ?? [];
    rows.push(row);
    sourcesByEntity.set(key, rows);
  }
  const valuesByAbility = new Map<string, Row[]>();
  for (const row of values.rows) {
    const key = String(row.ability_internal_name);
    const rows = valuesByAbility.get(key) ?? [];
    rows.push(row);
    valuesByAbility.set(key, rows);
  }
  const evidence = (row: Row, path?: string): SourceEvidence => {
    const sourcePath =
      path ??
      String(
        row.source_path ??
          row.name_source_path ??
          "scripts/npc/npc_abilities.txt",
      );
    return {
      repository: meta.sourceRepository,
      commit: meta.sourceCommit,
      path: sourcePath,
      line: typeof row.source_line === "number" ? row.source_line : null,
      sha256: filesByPath.get(sourcePath) ?? null,
      clientVersion: meta.clientVersion,
    };
  };
  for (let i = 0; i < specs.length; i++) {
    await yieldToRequests();
    const spec = specs[i];
    const entities: EntityVersionState[] = [];
    for (const [index, row] of tables[i].rows.entries()) {
      if (index && index % 128 === 0) await yieldToRequests();
      const sources =
        spec.kind === "hero" || spec.kind === "ability"
          ? (sourcesByEntity.get(`${spec.kind}:${row.internal_name}`) ?? [])
          : [];
      entities.push({
        key: spec.identity(row),
        fields: withoutSourceLayout(
          omit(row, [
            "dataset_version_id",
            "source_path",
            "source_line",
            ...(spec.omit ?? []),
            ...(spec.table === "hero_ability_bindings" &&
            row.relation_kind === "declared_in_hero_file"
              ? ["source_slot", "ordinal"]
              : []),
          ]),
        ) as Row,
        sources: sources.length
          ? sources.map((s) => evidence(s))
          : [evidence(row, spec.path)],
      });
    }
    const old = snapshot.groups[spec.kind]?.entities ?? [];
    snapshot.groups[spec.kind] = group(`${spec.kind}-source-identity-v1`, [
      ...old,
      ...entities,
    ]);
  }
  const abilityGroup = snapshot.groups.ability!;
  for (const [index, entity] of abilityGroup.entities.entries()) {
    if (index % 128 === 0) await yieldToRequests();
    entity.fields.values = Object.fromEntries(
      (valuesByAbility.get(entity.key) ?? []).map((v) => [
        `${v.ordinal}:${v.value_key}`,
        withoutSourceLayout(
          omit(v, ["dataset_version_id", "ability_internal_name", "raw_value"]),
        ),
      ]),
    );
  }
  // Unknown raw structures are review records, never claims of a new engine mechanic.
  const occurrences: EntityVersionState[] = [];
  for (const [index, r] of sourceRows.rows.entries()) {
    if (index % 128 === 0) await yieldToRequests();
    occurrences.push({
      key: `${r.entity_type}:${r.entity_key}:${r.occurrence_ordinal}`,
      fields: {
        unknownFields: r.unknown_fields,
        raw: withoutSourceLayout(
          r.entity_type === "hero"
            ? omit(r.raw_definition as Row, ["sourcePath", "sourceLine"])
            : r.raw_definition,
        ),
      },
      sources: [evidence(r)],
      review: (r.unknown_fields as string[]).length
        ? "来源含未解释字段，需核对其游戏含义。"
        : undefined,
    });
  }
  snapshot.groups.source_structure = group(
    "catalog-occurrence-v1",
    occurrences,
    "原始结构范围随Catalog／地图覆盖变化；缺少一侧来源不能判作删除。",
  );
  snapshot.groups.mechanism = group(
    "ability-modifier-v1",
    values.rows
      .filter((v) => Array.isArray(v.modifiers) && v.modifiers.length > 0)
      .map((v) => ({
        key: `ability-modifier:${v.ability_internal_name}:${v.ordinal}:${v.value_key}`,
        fields: {
          ability: v.ability_internal_name,
          valueKey: v.value_key,
          modifiers: withoutSourceLayout(v.modifiers),
        },
        sources: (
          sourcesByEntity.get(`ability:${v.ability_internal_name}`) ?? []
        ).map((r) => evidence(r)),
      })),
    "仅覆盖已解析技能数值修饰条件；完整引擎／脚本机制未建模。",
  );
  snapshot.groups.asset_binding = group(
    "catalog-asset-binding-v1",
    assets.rows.map((r) => ({
      key: `${r.entity_type}:${r.entity_key}:${r.asset_kind}`,
      fields: omit(r, [
        "asset_dataset_version_id",
        "asset_object_id",
        "source_repository",
        "source_commit",
        "client_version",
      ]),
      sources: [
        {
          repository: String(r.source_repository ?? "unknown"),
          commit: r.source_commit as string | null,
          path: String(r.logical_path),
          line: null,
          sha256: (r.source_content_sha256 ?? r.original_blob_sha256) as string,
          clientVersion: r.client_version as string | null,
        },
      ],
    })),
    "图片绑定为独立资料变化；原始图片版本不代表游戏构建。",
  );
  if (units) {
    snapshot.implementation.unitAdapter = UNIT_ADAPTER_VERSION;
    const p = units.provenance as {
      files: Array<{ source_path: string; raw_sha256: string }>;
    };
    snapshot.groups.unit = group(
      "unit-internal-name-v1",
      units.units.map((u) => ({
        key: u.internalName,
        fields: { ...u },
        sources: p.files.map((f) => ({
          ...evidence({ source_path: f.source_path }),
          sha256: f.raw_sha256,
        })),
      })),
    );
    // Preserve the full KV document, including fields unsupported by the read model.
    snapshot.groups.source_structure.entities.push({
      key: "unit:raw-definitions",
      fields: { raw: units.raw },
      sources: p.files.map((f) => ({
        ...evidence({ source_path: f.source_path }),
        sha256: f.raw_sha256,
      })),
      review: "单位原始定义保留；未解析规则需要人工解释。",
    });
  } else
    snapshot.groups.unit = {
      status: "unavailable",
      reason: "该Catalog的固定单位来源未接入。",
      identityScheme: "unit-internal-name-v1",
      entities: [],
    };
}
