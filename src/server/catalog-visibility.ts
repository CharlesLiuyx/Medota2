import {
  publishesOnImport,
  type RuntimeEnvironment,
} from "@/domain/environment";

// Use only the verified connection's profile. The test fixture follows the
// production contract so an unpromoted import can never become its head.
export function visibleCatalogs(environment: RuntimeEnvironment) {
  const direct = publishesOnImport(environment);
  return `WITH eligible AS (
    SELECT v.*, s.client_version AS client, s.source_commit AS commit, s.imported_at,
           h.dataset_key IS NOT NULL AS published_head,
           COALESCE(v.promoted_at,r.finished_at) AS available_at
      FROM hero_catalog_dataset_versions v
      JOIN source_snapshots s ON s.id=v.source_snapshot_id
      JOIN import_runs r ON r.id=v.import_run_id
      JOIN asset_dataset_heads a ON a.catalog_dataset_version_id=v.id
      LEFT JOIN dataset_heads h ON h.dataset_key='hero_catalog' AND h.catalog_dataset_version_id=v.id
     WHERE v.gate_status IN ('green','yellow')
       AND ((v.promoted_at IS NOT NULL AND v.review_status IN ('not_required','approved'))
         ${
           direct
             ? `OR (v.status='candidate' AND v.promoted_at IS NULL
           AND v.review_status IN ('not_required','approved','pending')
           AND r.status='succeeded' AND r.finished_at IS NOT NULL AND r.result_catalog_version_id=v.id)`
             : ""
         })
  ), visible_catalogs AS (
    SELECT eligible.*, ${
      direct
        ? `row_number() OVER (ORDER BY
      CASE WHEN client ~ '^[0-9]{1,12}$' THEN client::bigint END DESC NULLS LAST,
      created_at DESC, id) = 1`
        : "published_head"
    } AS is_current
    FROM eligible
  )`;
}
