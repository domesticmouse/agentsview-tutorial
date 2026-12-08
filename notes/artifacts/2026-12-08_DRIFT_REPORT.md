# EGM Drift Report — AgentsView (`2026-12-08`)

Audit of all **152** generated `EGM.md` contract files against the current `/Users/brett/Documents/GitHub/agentsview` codebase (`egm-drift-report`).

- **Total contracts audited**: 152
- **Contracts with verified drift**: 39
- **Contracts with no drift detected**: 113

> [!NOTE]
> All `EGM.md` files and this report were verified in read-only triage mode; no source code or `EGM.md` files were modified during drift reporting, and all 152 `EGM.md` files remain uncommitted local changes per `egm-bootstrap` VCS isolation.

---

## EGM.md

- `## Local Interface & Invariants` (`[docker-bake.hcl:oci]`): States `docker-bake.hcl` passes `VERSION`, `OCI_VERSION`, `COMMIT`, `REVISION`, and `BUILD_DATE` as build arguments to `Dockerfile`. In `docker-bake.hcl` (lines 27-43) and `Dockerfile` (lines 44-46), only `VERSION`, `COMMIT`, and `BUILD_DATE` are passed in `args`; `OCI_VERSION` and `REVISION` are only used in `labels` (`org.opencontainers.image.version` and `org.opencontainers.image.revision`).
- `## Global Invariants`: States `frontend/vite.config.ts` pins the exact SHA-256 hash of `hold-first-paint.js` alongside `internal/server` and `desktop/src-tauri/tauri.conf.json`. `frontend/vite.config.ts` (lines 223-237) inlines `src/hold-first-paint.js` verbatim without pinning or checking a hash; only `internal/server/server.go` (`holdFirstPaintScriptHash`) and `desktop/src-tauri/tauri.conf.json` (`app.security.csp`) pin the SHA-256 hash string.

## cmd/EGM.md

No drift detected.

## cmd/agentsview/EGM.md

- Missing coverage for non-trivial production source files in `cmd/agentsview/` (dismissing companion OS stubs `chrome_unix.go`, `managed_caddy_other.go`, `replica_watch_lifecycle_windows.go`, `serve_background_lock_other.go`, `serve_background_lock_windows.go`):
  - `agents.go` (`newAgentsCommand` for `source list` / legacy `agents`), `cli.go:newVersionCommand`, `cli.go:newOpenAPICommand`, and `pg.go` `hosted-provision` / `raw-reparse` subcommands are omitted from CLI command summaries.
  - `archive_write_backend.go` (`archiveWriteBackend`, `resolveArchiveWriteBackend`, `daemonArchiveWriteBackend`, `localArchiveWriteBackend`, `daemonPushProgress`, `archivePushWatchWatcherOptions`, `watchBatchIsAffirmativelyNonData`) is uncovered.
  - `pg_watch_loop.go` (`pushLoop`, `pushReason`, `newPushLoopWithLabel` coalescing/backoff loop driving `replica <backend> push --watch`) is uncovered.
  - `pg_service_manager.go` (`serviceKind`, `serviceManager`, `newServiceManager`, `buildServiceSpec`, `resolveServiceBinPath`, `homebrewStableBinPath`, `rejectEnvDependentServicePGURL`/`ClickHouseURL`, `validateServiceSpec`) is uncovered.
  - `replica_embed.go`, `replica_recipe.go`, `replica_serve_watch.go`, `replica_vector_search.go`, `vector_push_source.go`, `pg_hosted_embeddings.go`, and `archive_vectors.go` (`replicaEmbedder`, `adoptReplicaVectorConfig`, `decodeReplicaRecipe`, `attachReplicaServeWatch`, `loadReplicaServeWatch`, `wireReplicaVectorSearch`, `wireReplicaReadVectorSearch`, `blockHostedReplicaRead`, `vectorPushSource`, `prepareHostedEmbeddings`, `clearUsageOnlyVectors`) are uncovered.
  - `sync_profile.go` (`startSyncProfile`, `startSyncWorkerProfile`, `startHeapSnapshots`), `session_list_render.go`, `terminal_sanitize.go` (`sanitizeTerminal`), `machine_labels.go`, `runtime_warning.go`, `export_profile.go` (`bindExportProfile`), and `serve_background_lock.go` (`classifyBackgroundLaunchLockResult`) are uncovered.

## cmd/benchgate/EGM.md

No drift detected.

## cmd/perfsim/EGM.md

No drift detected.

## cmd/testfixture/EGM.md

No drift detected.

## desktop/EGM.md

- `## Overview`: States the `3000ms` first-paint hold inline script in `ui/index.html` has a SHA-256 that "must match `holdFirstPaintScriptHash` in `src-tauri/tauri.conf.json`". `desktop/src-tauri/tauri.conf.json` has no `holdFirstPaintScriptHash` key; the SHA-256 hash (`'sha256-Eym3PxQdYuGzQsfi2PA2bxFhXVJD9GuQ/Ig3m6m3of8='`) is pinned inline inside `app.security.csp` (`script-src`), whereas `holdFirstPaintScriptHash` is the Go constant in `internal/server/server.go`.

## desktop/scripts/EGM.md

- `## Invariants` (`[run-tauri.sh:has_explicit_target]`): States `run-tauri.sh` "Injects `--target` only for `build` subcommands when neither `--target`/`--target=*` nor target env overrides are set and host triple is `aarch64-pc-windows-msvc`." In `desktop/scripts/run-tauri.sh` (`resolve_build_target_arg`, lines 26-45 and 65-72), when `TAURI_ENV_TARGET_TRIPLE` or `CARGO_BUILD_TARGET` is set (and `--target` is not passed), `resolve_build_target_arg` still returns that env override and `run-tauri.sh` injects `--target "$target_triple"` regardless of host triple; checking `host = aarch64-pc-windows-msvc` is only the fallback when both env overrides are unset.
- `## Verification`: Lists `go test -tags fts5 . -run TestDesktop`, which only runs icon padding tests in `desktop_icon_test.go`; it does not execute `TestPrepareSidecar*` (`desktop_sidecar_test.go`) or the directory's shell test scripts (`test-prepare-sidecar.sh`, `test-repair-appimage-diricon.sh`).

## desktop/src-tauri/EGM.md

No drift detected.

## desktop/src-tauri/src/EGM.md

- `## Invariants` (`[lib.rs:validate_claude_fetch_path]`): States it enforces "lowercase UUIDs and ASCII digits". In `desktop/src-tauri/src/lib.rs` (lines 4628-4631), `valid_uuid` compares `uuid.hyphenated().to_string() == id.to_ascii_lowercase()`, so uppercase or mixed-case hyphenated UUIDs are also accepted.

## frontend/EGM.md

No drift detected.

## frontend/chrome-extension/EGM.md

No drift detected.

## frontend/scripts/EGM.md

No drift detected.

## frontend/src/EGM.md

No drift detected.

## frontend/src/lib/EGM.md

No drift detected.

## frontend/src/lib/api/EGM.md

- `## Invariants` (`[client.ts:syncBrowser]`): States `syncBrowser` "always aborts `controller` and awaits `host.close()` in `finally`". In `frontend/src/lib/api/client.ts` (lines 493-498), `finally` executes `void host.close().catch(() => {}).finally(release)` without `await`ing `host.close()`, so `syncBrowser` returns immediately while `browserSyncOwner` (`release`) gates the next `connectClaudeAI`/`syncBrowser` call on `host.close()` settling.
- `## Invariants` (`[liveHub.ts:LiveHub]`): States `LiveHub` "closes and emits `"permanent_failure"` after `errors >= 5`". In `frontend/src/lib/api/liveHub.ts` (line 221), when `errors >= 5`, it broadcasts `{ type: opened ? "closed" : "permanent_failure" }`, emitting `"closed"` when the stream had previously opened.

## frontend/src/lib/api/types/EGM.md

No drift detected.

## frontend/src/lib/components/EGM.md

- `## Subdirectories & Boundaries` (`quality`): Refers to "`SignalEvidence` drawer". In `frontend/src/lib/components/quality/`, `SignalEvidence` (`signalEvidence.svelte.ts`) is the reactive state class while `QualityEvidencePanel` (`QualityEvidencePanel.svelte`) is the drawer component (alongside `QualityPatternCard.svelte`).

## frontend/src/lib/components/activity/EGM.md

No drift detected.

## frontend/src/lib/components/analytics/EGM.md

- `## Invariants` (`[TopSkills.svelte:error]`, `[SkillTrend.svelte:skills]`): States "`TopSkills` and `SkillTrend` hide stale skills data while `analytics.requestedSkillsGranularity !== analytics.skillsGranularity`". Only `SkillTrend` hides stale `skills` data when the granularities differ (`SkillTrend.svelte:33-37`); `TopSkills` keeps rendering `analytics.skills?.by_skill ?? []` (`TopSkills.svelte:12`) and only suppresses `error` (`error = null` when `analytics.skills !== null && analytics.requestedSkillsGranularity !== analytics.skillsGranularity`, `TopSkills.svelte:16-21`).

## frontend/src/lib/components/command-palette/EGM.md

No drift detected.

## frontend/src/lib/components/content/EGM.md

- `## Invariants` (`DocbankMatches.svelte`): States "`SubagentInline`, `RecallPanel`, and `DocbankMatches` guard async reads with `LatestRead`". `DocbankMatches.svelte` performs no async reads and does not import or use `LatestRead`; it derives `occurrences` synchronously from `fileReferences.forMessage(...)` / `fileReferences.forTool(...)`.

## frontend/src/lib/components/data/EGM.md

No drift detected.

## frontend/src/lib/components/debug/EGM.md

No drift detected.

## frontend/src/lib/components/filters/EGM.md

No drift detected.

## frontend/src/lib/components/friction/EGM.md

No drift detected.

## frontend/src/lib/components/import/EGM.md

No drift detected.

## frontend/src/lib/components/layout/EGM.md

No drift detected.

## frontend/src/lib/components/modals/EGM.md

No drift detected.

## frontend/src/lib/components/pinned/EGM.md

No drift detected.

## frontend/src/lib/components/quality/EGM.md

No drift detected.

## frontend/src/lib/components/recall/EGM.md

No drift detected.

## frontend/src/lib/components/recentedits/EGM.md

No drift detected.

## frontend/src/lib/components/settings/EGM.md

No drift detected.

## frontend/src/lib/components/shared/EGM.md

No drift detected.

## frontend/src/lib/components/sidebar/EGM.md

No drift detected.

## frontend/src/lib/components/system/EGM.md

No drift detected.

## frontend/src/lib/components/trash/EGM.md

No drift detected.

## frontend/src/lib/components/usage/EGM.md

No drift detected.

## frontend/src/lib/i18n/EGM.md

- `## Interface` (`[index.ts:setLocale]`): Documents `(locale: string) => SupportedLocale`, whereas `frontend/src/lib/i18n/index.ts` defines `export function setLocale(value: SupportedLocale)` returning `void`.
- `## Interface` (`[index.ts:formatDateTime]`): Documents `(date: Date, options?: Intl.DateTimeFormatOptions) => string`, whereas `frontend/src/lib/i18n/index.ts` accepts `value: Date | number | string`.
- `## Interface` (`[index.ts:formatDayRange]`): Documents `(from: Date, to: Date, options?: { collapseSingleDay?: boolean }) => string`, whereas `frontend/src/lib/i18n/index.ts` defines `export function formatDayRange(from: string, to: string, collapseSingleDay = true): string`.
- `## Interface` (`[index.ts:initI18n]`): Documents `() => SupportedLocale`, whereas `frontend/src/lib/i18n/index.ts` defines `export function initI18n()` returning `void`.

## frontend/src/lib/search/EGM.md

No drift detected.

## frontend/src/lib/stores/EGM.md

- `## Invariants` (`[sessions.svelte.ts:SessionsStore.loadMachines]`): States per-machine toggles are disabled whenever a non-empty machine selector is not `"resolved"`. In `frontend/src/lib/stores/sessions.svelte.ts`, `machineRowsDisabled` only disables toggles for `"pending"`, `"unavailable"`, or selector mismatches; when `machineResolution.status === "invalid"`, `machineRowsDisabled` evaluates to `false` so toggles remain enabled.

## frontend/src/lib/utils/EGM.md

- `## Side Effects` (`Pure modules`): Lists `clipboard.ts` as having no external side effects, whereas `frontend/src/lib/utils/clipboard.ts` re-exports `copyToClipboard` from `@kenn-io/kit-ui/utils/clipboard` (which writes to `navigator.clipboard` / DOM).
- `## Side Effects` (`[csv-export.ts:downloadCSV]`): Attributes `"export_run"` telemetry reporting to `downloadCSV`, whereas `reportTelemetry("export_run", { format: "csv" })` is invoked by `exportAnalyticsCSV` in `frontend/src/lib/utils/csv-export.ts`.

## frontend/src/lib/virtual/EGM.md

No drift detected.

## internal/EGM.md

No drift detected. *(Note: `internal/e2e` contains only `artifact_sync_test.go` and is intentionally excluded under `egm-bootstrap` test-directory pruning.)*

## internal/activity/EGM.md

- `## Invariants` (`[streaming.go:buildIntervalArtifacts]`): States `buildIntervalArtifacts` "rejects non-decreasing `iv.start` regressions with an error", whereas `internal/activity/streaming.go` (`if !previousStart.IsZero() && iv.start.Before(previousStart)`) rejects *decreasing* `iv.start` regressions to enforce non-decreasing order.

## internal/apiclient/EGM.md

- `## Invariants` (`Generated client contract`): States generated `*WithResponse` methods return `nil` only on `200`, `202`, or `204` for `GetStartupProbeWithResponse`, whereas `internal/apiclient/client.gen.go` also returns `out, nil` on HTTP `204` for `PostAPIV1EmbeddingsGenerationsIDActivateWithResponse`, `PostAPIV1EmbeddingsGenerationsIDRetireWithResponse`, and `DeleteAPIV1FrictionPatternsFingerprintIssueWithResponse`.

## internal/archivepush/EGM.md

No drift detected.

## internal/archivesource/EGM.md

No drift detected.

## internal/artifact/EGM.md

No drift detected.

## internal/assets/EGM.md

No drift detected.

## internal/backendbench/EGM.md

No drift detected.

## internal/backendcontract/EGM.md

No drift detected.

## internal/capture/EGM.md

No drift detected.

## internal/chromehost/EGM.md

No drift detected.

## internal/clickhouse/EGM.md

- `## Invariants` (`[search.go:(*Store).Search]`, `[search.go:(*Store).SearchContent]`): States `Search` and `SearchContent` "clamp limits to `db.DefaultSearchLimit`/`db.MaxSearchLimit` and `db.DefaultContentSearchLimit`/`db.MaxContentSearchLimit`", whereas `internal/clickhouse/search.go` resets any `f.Limit <= 0 || f.Limit > db.Max*Limit` back to `db.DefaultSearchLimit` / `db.DefaultContentSearchLimit` rather than clamping `> Max*Limit` to `Max*Limit`.

## internal/clickhouse/chtest/EGM.md

No drift detected.

## internal/codexcloud/EGM.md

- Uncovered file: `selection.go` (`buildSelection`) is not referenced anywhere in `EGM.md`, leaving the pass thread-selection and retry-ordering invariant undocumented (`changed` -> active -> unfinished -> `check_again` -> due retries sorted last; skipping stalled, unchanged retired, and not-yet-due retry entries).

## internal/codexcloud/codexcloudtest/EGM.md

No drift detected.

## internal/codexcloud/mirror/EGM.md

No drift detected.

## internal/config/EGM.md

- Uncovered files: `paths.go` (`expandDataDir`, `expandLocalPaths` for `~` expansion across config fields), `worktree_mappings.go` (`normalizeWorktreeMappings` with home expansion, `worktree.Rule.Normalize()`, and duplicate `path_prefix` rejection), and `installation_read_other.go` / `installation_read_windows.go` (platform-specific `readInstallationIDFile` using `CreateFile` with `FILE_SHARE_DELETE` and `\\?\` long-path prefix on Windows) are not referenced in `EGM.md`.
- `## Invariants` (layering precedence): States `Precedence is Default() < env (loadEnv) < config file (config.toml or config.json) < deployment env (ScopeDeployment) < explicit CLI flags (fs.Visit)`. Although `loadConfigLayers` (`config.go`) invokes `loadEnv()` before `loadFile()`, `applyConfigTOML`, `loadFileWithMigration`, and target resolvers keep `env` above the config file for `AgentDirs`, `AuthToken`, `CursorAdmin*`, `RawSync.Hosted`, and `PG`/`ClickHouse` env overrides (matching `Load`'s doc comment `defaults < config file < env < flags`), while `DisableUpdateCheck` and defined `ArchiveContent` in `applyConfigTOML` overwrite `loadEnv()`.

## internal/ctxio/EGM.md

No drift detected.

## internal/cursorusage/EGM.md

No drift detected.

## internal/db/EGM.md

- Incorrect / non-existent symbol references:
  - `[messagescope.go:MessageScope]` (`## Interface`): `type MessageScope` is defined in `analytics_scope.go`, not `messagescope.go` (which defines `ScopeFilter`, `MessageInput`, `ScopedMessage`, `MessageStats`, `TimingMessage`).
  - `[db.go:cjkFTSSchemaSQL]` (`## Invariants`): does not exist; `db.go` defines `schemaCJKFTS` and `schemaCJKFTSTriggers`.
  - `[db.go:recallSearchSchemaSQL]` (`## Invariants`): does not exist; `db.go` defines `recallEntriesFTS` and `recallEvidenceFTS`.
  - `[cjk_fts_runtime.go:cjkFTSPendingSchemaSQL]` (`## Invariants`): does not exist; `cjk_fts_runtime.go` defines `schemaCJKFTSPendingSessions`.
  - `[usage_cache_source.go:writeExternalAccountsSpool]` (`## Invariants`): does not exist; the `accounts` spool table is created in `usageFillCoordinator.replaceExternalAccounts` (`usage_cache_source.go`).
- Uncovered files: 42 non-test Go files in `internal/db/` are not referenced in `EGM.md`, including `usage_memo_bytes.go` (`DailyUsageResult.Bytes`, `TopSessionBytes`), `usage_cache_source_pgtest.go` (`(*UsageCacheReader).SetWarmRetryDelayForTest`), and internal implementation/migration/diagnostic files (`activityreport_kept.go`, `activityreport_memo.go`, `activityreport_usage_cache.go`, `analytics_kept.go`, `bounded_lru.go`, `cjk_fts_search.go`, `compact_space_unix.go`, `compact_space_windows.go`, `conversation_usage.go`, `conversation_visible.go`, `devin_source_uuid_migration.go`, `message_usage_counters.go`, `read_diagnostics.go`, `recall_review_migration.go`, `reporting_cursor_ledger.go`, `reporting_identity.go`, `reporting_joint.go`, `reporting_machines.go`, `reporting_replies.go`, `reporting_source.go`, `search_content_terms_anchor.go`, `search_content_units.go`, `search_content_walk.go`, `search_content_words_sql.go`, `search_rank_walk.go`, `secret_scan.go`, `session_stats_buckets.go`, `session_stats_facts.go`, `system_prefix_version.go`, `usage_cache_candidates.go`, `usage_cache_statements.go`, `usage_cache_upgrade.go`, `usage_cost_allocation.go`, `usage_day_totals.go`, `usage_kept.go`, `usage_rollup_build.go`, `usage_rollup_pricing.go`, `usage_rollup_query.go`, `usage_top_sessions.go`, `wal_diagnostics.go`).

## internal/db/git/EGM.md

No drift detected.

## internal/dbtest/EGM.md

No drift detected.

## internal/export/EGM.md

No drift detected.

## internal/friction/EGM.md

- Uncovered files: `frustration.go`, `interruptions.go`, and `text_parts.go` are not referenced in `EGM.md` (`DetectFrustration` and `DetectInterruptions` are listed in `Interface` without citing `frustration.go` / `interruptions.go` or documenting `frustrationTextRunes = 200` truncation, and `text_parts.go`'s `textParts` helper for removing rendered tool blocks is omitted).

## internal/friction/filing/EGM.md

No drift detected.

## internal/friction/review/EGM.md

No drift detected.

## internal/fsevents/EGM.md

No drift detected.

## internal/gittrailer/EGM.md

- Uncovered file: `executable_windows.go` (Windows `executable` returning `true` unconditionally because Git for Windows runs hooks without an execute bit) is omitted from `EGM.md` (`Side Effects` cites only `[executable_unix.go:executable]`).

## internal/httputil/EGM.md

No drift detected.

## internal/imagetext/EGM.md

No drift detected.

## internal/importer/EGM.md

- Uncovered files: `chatgpt_sync.go`, `claude_ai_sync.go`, `gemini_apps_sync.go`, and `grok_web_sync.go` are not referenced in `EGM.md`, omitting platform-specific browser sync contracts (`chatGPTUpdateSkew = 5s`, `chatGPTDetailGap = 3s`, `geminiDetailGap = 3s`, `grokDetailGap = 3s`, Claude.ai `account_session_invalid` auth detection and `"selected-branch-counts"` freshness marker, Gemini `wrb.fr` batchexecute decoding, and Grok page-token loop detection).

## internal/ingest/EGM.md

- Uncovered file: `history_openclaw.go` (`reconcileOpenClawSQLiteArchive`, `openClawSQLiteArchiveLooksIncomplete`, and policy-aware blocked-category / tool-result-image comparison for preserving OpenClaw SQLite archives) is not referenced in `EGM.md`.

## internal/insight/EGM.md

No drift detected.

## internal/integrations/EGM.md

No drift detected.

## internal/integrations/docbank/EGM.md

No drift detected.

## internal/jsonutil/EGM.md

No drift detected.

## internal/kata/EGM.md

No drift detected.

## internal/kata/katatest/EGM.md

No drift detected.

## internal/kept/EGM.md

No drift detected.

## internal/lockctx/EGM.md

No drift detected.

## internal/mcp/EGM.md

- `## Invariants` (`search_content` active-session exclusion): States "`search_sessions` and `search_content` exclude sessions active within `10m` (`activeExclusionWindow`) unless `IncludeActive` or `SessionID` is set". In `internal/mcp/tools.go:1151-1155, 1196`, `searchContent` only sets `in.IncludeActive = true` when `SessionID` is provided without `Pattern` or `Concepts` (message-listing mode); searching with `SessionID` plus `Pattern` or `Concepts` still applies `activeExclusionWindow` unless `IncludeActive` or `CurrentSessionID` is set.
- Uncovered files: `friction_tools.go` (`frictionDigest`, `listFrictionPatterns`), `reports.go` (`toolUsage`, `qualitySignals`, `termTrends`, `activityReport`, `compareUsage`), and `session_usage.go` (`sessionUsage`) are unreferenced in `EGM.md`, leaving their pagination/sorting/formatting behavior (`breakdown_sort`/`breakdown_limit`/`breakdown_cursor`, `sessions_sort`/`sessions_limit`/`sessions_cursor`, `format` `"markdown"`/`"summary"`) undocumented at the file level.

## internal/mcpdiscovery/EGM.md

No drift detected.

## internal/money/EGM.md

No drift detected.

## internal/parser/EGM.md

- `## Interface` (`[types.go:Registry]`): Describes `Registry` as "Ordered 84-agent definition registry (`AgentClaude` through `AgentFreebuffDesktop`, plus `AgentFreebuff` sharing `AgentCodebuff` roots)". While the 84-entry count is accurate, `internal/parser/types.go:186-1325` orders `Registry` from `AgentClaude` (index 0) through `AgentMuse` (index 83), with `AgentFreebuffDesktop` at index 81 followed by `AgentCrush` and `AgentMuse`.
- Symbol misattribution & uncovered files (77 of 264 non-test `.go` files unreferenced):
  - `MusePersonalSessionFileShape` is attributed to `muse_personal_provider.go`, whereas it is defined in the unreferenced `muse_personal.go`.
  - `icodemate_s3.go` implements `S3Provider` (`S3Scanner`, `S3SessionID`, `S3TempRelPath`, `S3StatSession`, `S3PostFetchHydrate`) for `AgentIcodemate` (alongside `S3Discovery: CapabilitySupported` in `icodemate_provider.go`), which is omitted from the S3 and Icodemate descriptions.
  - 75 other agent parser/provider and shared/platform helper files (`commandcode*.go`, `cortex_provider.go`, `deepseek_tui*.go`, `evener_provider.go`, `factory*.go`, `fx*.go`, `gptme*.go`, `grok_compaction.go`, `grok_provider.go`, `grok_subagent.go`, `hermes_usage.go`, `icodemate_provider.go`, `iflow_provider.go`, `junie.go`, `kilo_legacy_provider.go`, `kimi_provider.go`, `kimi_work_provider.go`, `kiro_ide*.go`, `muse*.go`, `opencodereview*.go`, `openhands_provider.go`, `pi*.go`, `poolside*.go`, `posit_assistant_provider.go`, `qoder_paths.go`, `qoder_provider.go`, `qwen*.go`, `reasonix*.go`, `roocode_provider.go`, `tau*.go`, `vibe_provider.go`, `workbuddy*.go`, `zencoder_provider.go`, plus `claw_provider.go`, `codex_cloud_*.go`, `codex_hash_tee.go`, `codex_index_change_time_*.go`, `codex_rollout_open.go`, `codex_seed_sink.go`, `codex_thread_watch_other.go`, `crush_paths.go`, `cursor_shortpath_*.go`, `file_identity_*.go`, `generated_image.go`, `goose_paths.go`, `jsonraw.go`, `open_nofollow_windows.go`, `provider_capabilities.go`, `sibling_metadata_source_set.go`, `stat_digest.go`, `timestamp.go`, `tools.go`, `warp_paths.go`, `zed_paths.go`) are not referenced.

## internal/parsertest/EGM.md

No drift detected.

## internal/parsertest/hermesfixture/EGM.md

No drift detected.

## internal/pathutil/EGM.md

No drift detected.

## internal/poller/EGM.md

No drift detected.

## internal/postgres/EGM.md

- Uncovered files: 28 non-test `.go` files in `internal/postgres` are unreferenced in `EGM.md` (`activityreport_inputs.go`, `activityreport_kept.go`, `analytics_kept.go`, `analytics_scope.go`, `automated_audit.go`, `catalog.go`, `codex_scope.go`, `curation_retry.go`, `friction.go`, `fts_expression.go`, `hosted_legacy_curation.go`, `hosted_machine_filter.go`, `message_usage_counters.go`, `push_fingerprint.go`, `raw_parity_compare.go`, `raw_projection_content.go`, `raw_projection_pin_batch.go`, `raw_projection_signals.go`, `raw_upload_sync_unix.go`, `raw_upload_sync_windows.go`, `schema_cache.go`, `schema_columns.go`, `search_content_hybrid.go`, `search_content_semantic.go`, `search_refresh.go`, `session_aliases.go`, `unit_scan.go`, `usage_standby.go`). Notably, `usage_standby.go` (standby snapshot-retained usage caching via `kept.Reads`/`kept.Flights` under `LevelRepeatableRead`), `search_content_hybrid.go` / `search_content_semantic.go` (hybrid RRF and semantic content search on `Store`), and `automated_audit.go` (automation audit scanning) are omitted.

## internal/power/EGM.md

No drift detected.

## internal/pricing/EGM.md

No drift detected.

## internal/pricing/catalog/EGM.md

- `## Invariants` (`[openrouter.go:ParseOpenRouterPricing]` / `[openrouter.go:producesText]`): States it retains only models whose `architecture.modality` is empty or *ends in* `text` after `->`. In `internal/pricing/catalog/openrouter.go` (`producesText`), after splitting on `"->"`, it checks `strings.Contains(output, "text")` rather than `strings.HasSuffix`, so output modalities containing `text` anywhere after `->` are retained.

## internal/pricing/cmd/EGM.md

No drift detected.

## internal/pricing/cmd/genai-snapshot/EGM.md

No drift detected.

## internal/pricing/cmd/litellm-snapshot/EGM.md

No drift detected.

## internal/pricingrefresh/EGM.md

No drift detected.

## internal/rawarchive/EGM.md

- Uncovered files: `capture_aliases.go` (`recordRootAliases`) and `capture_preflight.go` (`captureCountQueries`, `capturePreflight`, `CapturePreflight.importError`, `CapturePreflight.readDeletions`) are omitted from `EGM.md`.
- `## Invariants` (`[recovery.go:Backup]`): Groups `Backup` with `Copy`, `Seed`, and `Restore` under "non-existent destinations (`atomicfile.RenameNoReplace`)". In `internal/rawarchive/recovery.go`, `Backup` uses `os.Lstat(destination)` and either initializes a new repository (`docbank.InitBackupRepository`) on `os.ErrNotExist` or opens an existing backup repository (`docbank.OpenBackupRepository`) when the destination already exists.

## internal/rawcapture/EGM.md

No drift detected.

## internal/rawcheckpoint/EGM.md

No drift detected.

## internal/rawclient/EGM.md

No drift detected.

## internal/rawderive/EGM.md

No drift detected.

## internal/rawpath/EGM.md

No drift detected.

## internal/rawsync/EGM.md

No drift detected.

## internal/rawtest/EGM.md

No drift detected.

## internal/rawupload/EGM.md

No drift detected.

## internal/rawwatch/EGM.md

No drift detected.

## internal/readbase/EGM.md

- Uncovered file: `trends_parts.go` (`trendPartsBackend`, `trendPartsSource`, `TrendWindowSessions`, `VisitTrendMessages`, `trendLocalTime`) is omitted from `EGM.md`.
- `## Invariants` (`[activityusage.go:PriceActivityUsageGroups]`): States `PriceActivityUsageGroups` "retries missing-rate reads at most 3 times". In `internal/readbase/activityusage.go`, the loop fails on `attempt == 2` (`attempt := 0`, `1`, `2`), which is 3 total attempts (at most 2 retries after the initial read).
- `## Invariants` (`GetMessagesWindow`, `ListSecretFindings`): States `GetMessagesWindow` "clamps `w.Limit` to `[1, db.MaxMessageLimit]` (defaulting to `db.DefaultMessageLimit`)" and `ListSecretFindings` "clamps `f.Limit` to `db.MaxContentSearchLimit`". In `internal/readbase/messages.go` and `internal/readbase/session_reads.go`, limits `<= 0` or above the max (`w.Limit > db.MaxMessageLimit`, `f.Limit > db.MaxContentSearchLimit`) are reset to the default (`db.DefaultMessageLimit` / `db.DefaultContentSearchLimit`) rather than clamped to the max.
- `## Invariants` (`[stubs.go:ReadOnlyStubs]`): States `ReadOnlyStubs`/`MirrorStubs` "fail write/recall mutations with `db.ErrReadOnly`". In `internal/readbase/stubs.go`, `ReadOnlyStubs` also fails recall read methods (`ListRecallEntries`, `GetRecallEntry`, `QueryRecallEntries`) with `db.ErrReadOnly`.

## internal/readbase/readbasetest/EGM.md

No drift detected.

## internal/recall/EGM.md

- `## Invariants` (`[rank.go:Rank]`): States `Rank` "requires positive match signal on non-empty queries". In `internal/recall/rank.go`, `scoreEntry` branches on `len(queryTokens) == 0` (`const emptyQueryBaseScore = 0.1`), so a non-empty query consisting solely of stopwords or non-tokenizable terms falls into the empty-query scoring path instead of requiring a positive match signal.

## internal/recall/extract/EGM.md

No drift detected.

## internal/remotesource/EGM.md

No drift detected.

## internal/remotesync/EGM.md

No drift detected.

## internal/requestsign/EGM.md

- `## Invariants` (`[keys.go:ReadSecret]`, `[keys.go:ReadPolicy]`): Claims secret and policy files must be non-symlink regular files, but `readPrivate` (`internal/requestsign/keys.go:15-24`, called by both `ReadSecret` and `ReadPolicy`) opens the path with `os.Open` and checks `f.Stat()` without calling `os.Lstat`, so symlinks to private regular files are followed rather than rejected (unlike `OpenReplay` in `internal/requestsign/replay.go:73-77`, which uses `os.Lstat`).

## internal/secrets/EGM.md

No drift detected.

## internal/serdejson/EGM.md

No drift detected.

## internal/server/EGM.md

- `## Invariants` (`[huma_routes_diagnostics.go:humaAppendDiagnostic]`): Lists `diagnostics` among local-only handlers asserting `s.db.(*db.DB)` and returning `501` in remote/mirror mode, whereas `humaAppendDiagnostic` (`internal/server/huma_routes_diagnostics.go:25-28`) returns `503` (`http.StatusServiceUnavailable`, `"diagnostic writes are unavailable"`) when `!ok || local.ReadOnly() || local.ArchiveContent().UsageOnly()`.

## internal/service/EGM.md

- `## Invariants` (`[friction_direct.go:FrictionService]`): Cites `[friction_direct.go:FrictionService]` (`FrictionService` is declared in `internal/service/friction.go:22-27`, not `friction_direct.go`), and attributes kind validation to `FrictionDigest`, whereas `FrictionDigest` only validates `YYYY-MM-DD` `date` while `kind` validation applies to `FrictionFindings` and `FrictionPatterns` via `validateFrictionFilter` (`internal/service/friction_direct.go:26-39`).

## internal/servicehttp/EGM.md

- `## Invariants` (`http.go`): States HTTP `501` maps to `db.ErrReadOnly` except for `Search`, `Messages`, and vector/hybrid `QueryRecallEntries`, omitting `SearchContent` (which maps `501` via `wrapSemanticUnavailable` to `service.ErrSemanticUnavailable` at `internal/servicehttp/http.go:1025-1064`), `MemoryStatus` (which maps `501` to `service.UnsupportedMemoryStatus` at `internal/servicehttp/http.go:209-212`), and the remaining methods that propagate `serviceResponseError` directly without mapping `501` to `db.ErrReadOnly`.
- `## Invariants` (`[http.go:encodeSessionIDs]`): States session IDs reject `\r`/`\n`, whereas `encodeSessionIDs` (`internal/servicehttp/http.go:528-533`) checks `strings.Contains(id, "\r\n")`, rejecting only the two-byte CRLF sequence rather than standalone `\r` or `\n`.

## internal/sessionmaterialize/EGM.md

- `## Invariants` & `## Side Effects`: Cite `[claude.go:Result]` and `[publish.go:Result]`; `Result` is defined in `internal/sessionmaterialize/source.go:46`, not in `claude.go` or `publish.go`.
- `## Invariants` (`[source.go:MaterializeWithDB]`): States `MaterializeWithDB` requires an existing absolute directory for `cwd`, whereas `MaterializeWithDB` (`internal/sessionmaterialize/source.go:87-93`) normalizes relative `cwd` inputs via `filepath.Abs(cwd)` before checking `os.Stat(cwd)` (unlike `CLAUDE_CONFIG_DIR` in `internal/sessionmaterialize/claude.go:26-28`, which explicitly rejects relative paths).

## internal/sessionwatch/EGM.md

No drift detected.

## internal/shellquote/EGM.md

No drift detected.

## internal/signals/EGM.md

No drift detected.

## internal/skills/EGM.md

No drift detected.

## internal/skills/cmd/EGM.md

No drift detected.

## internal/skills/cmd/render-memory-plugin/EGM.md

No drift detected.

## internal/sshremote/EGM.md

No drift detected.

## internal/storage/EGM.md

No drift detected.

## internal/stringutil/EGM.md

No drift detected.

## internal/sync/EGM.md

- `## Invariants` (`[engine.go:Engine.swapResyncDatabaseLocked]`): Attributes restoring snapshotted `skipCache`/`skipHashKeys`/`subagentLinkPending` on failed swaps to `swapResyncDatabaseLocked`. In `internal/sync/engine.go:3082-3120`, snapshotting and restoring those fields happens in `resyncAllWithOptionsLocked` when `!installed`, whereas `swapResyncDatabaseLocked` (`internal/sync/engine.go:3146-3245`, and thus `SwapResyncDatabase`) only removes temp artifacts and reopens `origDB`.

## internal/sync/failurecache/EGM.md

No drift detected.

## internal/telemetry/EGM.md

No drift detected.

## internal/testjsonl/EGM.md

No drift detected.

## internal/testutil/EGM.md

No drift detected.

## internal/timeutil/EGM.md

No drift detected.

## internal/update/EGM.md

No drift detected.

## internal/usagefacts/EGM.md

No drift detected.

## internal/vector/EGM.md

- Uncovered file: `internal/vector/eta.go` (`buildETAEstimator`, `buildETAEstimate`, `buildETASmoothing = 0.3`, `buildETAMinPositiveSamples = 2`, EWMA rate/remaining estimation, zero-delta non-advancement, and reset invariants) is omitted from `EGM.md`.

## internal/volumeid/EGM.md

No drift detected.

## internal/web/EGM.md

No drift detected.

## internal/worktree/EGM.md

No drift detected.

## internal/xaiusage/EGM.md

No drift detected.

## internal/zstdframe/EGM.md

- `## Invariants` (`[zstdframe.go:encoder]`): States `EncodeFrame` uses `WithEncoderWindowSize(MaxWindow)`, whereas `internal/zstdframe/zstdframe.go:193` passes `zstd.WithWindowSize(MaxWindow)`.

## plugins/EGM.md

No drift detected.

## plugins/agentsview-memory/EGM.md

No drift detected.

## plugins/agentsview-memory/scripts/EGM.md

No drift detected.

## scripts/EGM.md

- `## Verification`: Lists `go test -tags fts5 . -run TestBuildScript`, which matches zero tests in the root package (`build_script_test.go` defines `TestDevBackendBuild*`, `TestE2EServer*`, and `TestDesktopDevPowerShell*`).

## scripts/memory-e2e/EGM.md

No drift detected.

## scripts/qwenpaw-fixtures/EGM.md

- `## Verification`: Lists `go test -tags fts5 ./scripts/...`, which runs Go tests in `scripts/` and `scripts/memory-e2e/` only; `scripts/qwenpaw-fixtures/` contains no Go or Python tests and nothing under `./scripts/...` executes or references `gen.py`.
