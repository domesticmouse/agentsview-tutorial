# Goldfish Review Report

**Target:** `docs/designs/antigravity-project-plugin.md` (`319-423`)

## Reviewer Status

| Reviewer | Status |
| --- | --- |
| `egm-implementation-readiness` | completed |
| `egm-codebase-details` | completed |
| `egm-style` | completed |

## Prioritized Findings (Blockers -> Major -> Nits)

### 🔴 Blocker

#### 1. Target File Allowlist Contradicts Line 182 (`cmd/agentsview/skills.go` Omitted) (`implementation-readiness-1-1`, `codebase-details-1-2`)
* **Reviewer Lens:** `egm-implementation-readiness`, `egm-codebase-details`
* **Affected Scope:** `Target Files to Create/Modify` (`Lines 321-399`), `#### 5. cmd/agentsview/agent_antigravity.go` (`Line 360`), vs. `Target Directory Resolution & Path Confinement` (`Line 182`)
* **Discrepancy Description**: `Line 182` specifies extracting a shared `gitRootDir(ctx)` helper rather than duplicating `skillsBaseDir` (`cmd/agentsview/skills.go:427-448`). However, `cmd/agentsview/skills.go` is omitted from `Target Files to Create/Modify` (`Lines 321-399`), and `Line 360` instructs `resolveAntigravityProjectRoot` to call `gitrepo.Root` with a 5-second timeout directly.
* **Rationale & Recommendation**: An implementer enforcing the target file allowlist faces a direct contradiction. Either add `cmd/agentsview/skills.go` (`Modify`) to `Target Files to Create/Modify` with the exact `gitRootDir(ctx context.Context) (string, error)` signature/error contract and update `skillsBaseDir` to call it, or revise `Line 182` to remove the shared-helper claim.

#### 2. Missing Incremental Phasing, Per-Phase Checkpoints, and Phase 0 Gate (`implementation-readiness-1-2`, `codebase-details-1-1`)
* **Reviewer Lens:** `egm-implementation-readiness`, `egm-codebase-details`
* **Affected Scope:** `Detailed Implementation Plan` (`Lines 319-423`)
* **Discrepancy Description**: `Lines 321-399` list 11 files as a flat list followed by a single end-of-plan `Verification Plan` (`Lines 400-420`). Additionally, the `Pre-Implementation Empirical Antigravity Gate (Open Questions 1 & 2)` (`Lines 402-403`)—which locks whether the MCP server key stays `"agentsview"` or falls back to `"agentsview-traces"`—is placed inside the end-of-plan verification list instead of before code generation.
* **Rationale & Recommendation**: Partition `Lines 319-420` into incremental buildable/testable phases with per-phase checkpoints:
  1. **Phase 0 (Empirical Gate)**: Verify Open Questions 1 & 2 in Antigravity before writing code.
  2. **Phase 1 (Core Package)**: `internal/antigravityplugin/plugin.go`, `plugin_test.go`, `EGM.md`, `internal/EGM.md` -> `go test -tags fts5 ./internal/antigravityplugin`.
  3. **Phase 2 (CLI Adapter)**: `cmd/agentsview/agent_antigravity.go`, `agent_antigravity_test.go`, `agent_setup.go`, `cli_search.go`, `cmd/agentsview/EGM.md` (plus `skills.go` if extracting `gitRootDir`) -> `go test -tags fts5 ./cmd/agentsview -run 'TestAgentAntigravity|TestAgentSetup|TestCLISearch'`.
  4. **Phase 3 (Documentation & Final Gate)**: `docs/mcp.md`, `docs/commands.md` -> `make docs-check`, `make build`, `make test-short`, `make vet`, `make lint`, `prek run`, and the real-data E2E check.

---

### 🟡 Major

#### 3. Unspecified JSON Contract, `FileReport.Action` Values, Enum Types, and CLI Envelope (`implementation-readiness-1-3`, `codebase-details-1-4`)
* **Reviewer Lens:** `egm-implementation-readiness`, `codebase-details`
* **Affected Scope:** `#### 1. internal/antigravityplugin/plugin.go` (`Lines 328, 333`), `#### 5. cmd/agentsview/agent_antigravity.go` (`Lines 361-362`), vs. `Structured Output Schema` (`Lines 212-233`)
* **Discrepancy Description**:
  1. `FileReport.Action` (`Line 328`) only shows `"created"` (`Line 225`), leaving exact string values unspecified for `Check` (`""` with `omitempty`/`omitzero` vs. `"checked"`), `Install` on `StateCurrent` / `StateStale` / forced overwrite, and `Remove` (deleted vs. already absent).
  2. `FileState` and `PluginStatus` Go underlying types (`string` vs. `int` enum) are omitted (`Line 328`).
  3. `Report` (`Line 328`) includes `CollisionDir` (absent from `Lines 216-231`) and omits `Warnings` (collected in `agent_antigravity.go`, `Line 361`). `Line 362` does not define the CLI JSON wrapper struct combining `Report` with `warnings`, `collision_dir` JSON tags, or whether an empty `warnings` slice serializes as `[]` vs. omitted (note a `nil` slice in `encoding/json/v2` marshals as `null` unless initialized or tagged `omitzero`).
  4. Deterministic `Files` ordering (`[plugin.json, mcp_config.json]`) and `Remove` `Files` contents (`[]FileReport{}` vs. two `StateMissing` entries) are unstated.
* **Rationale & Recommendation**: Specify exact Go structs, JSON tags, `string` constants, `Files` ordering, and a complete `(operation, state) -> (status, file.action, changed)` table.

#### 4. Contradictory `--force` Behavior for Sibling Collisions and Underspecified `Remove` / Collision Edge Cases (`implementation-readiness-1-4`, `codebase-details-1-3`)
* **Reviewer Lens:** `egm-implementation-readiness`, `codebase-details`
* **Affected Scope:** `#### 1. internal/antigravityplugin/plugin.go` (`Lines 328, 332-333`), `#### 5. cmd/agentsview/agent_antigravity.go` (`Line 362`)
* **Discrepancy Description**:
  1. **Directory at target path vs. `--force` hint**: `Line 333` refuses a directory at a target file path even with `force`, while `Line 362` maps `ConflictError` via `withCLIHint` to the `--force` recovery command.
  2. **Sibling collision with `force: true`**: `Line 333` refuses a sibling `"name": "agentsview-traces"` collision unless `force` is true, yet `Install(..., true)` does not modify or remove the colliding sibling—leaving a duplicate-named plugin that immediately fails `check` (`Line 131`).
  3. **`Remove(..., force: true)` with unexpected entries**: `Line 333` refuses `Remove` without `force` if extra unexpected entries exist inside `agentsview-traces/`, yet states `Remove` "removes only `plugin.json`, `mcp_config.json`, and `agentsview-traces/`". Removing `agentsview-traces/` via `os.Remove` fails with `ENOTEMPTY` if extra files remain.
  4. **Missing sibling/remove error rules**: `Line 332` omits behavior when `.agents/plugins/` is missing (`os.ErrNotExist`), a sibling `plugin.json` is malformed or unreadable, or a sibling path is an escaping symlink. `Line 333` also omits whether `Remove` returns `ConflictError` and how it handles a non-directory `agentsview-traces` path.
* **Rationale & Recommendation**: Separate unforceable collisions/type errors from forceable `ConflictError` (e.g., `CollisionError` or `Forceable bool`), clarify that sibling collisions are not bypassed by `--force`, specify `os.RemoveAll(pluginDir)` for `Remove(..., force: true)`, and define `findSiblingNameCollision` skip/error behavior.

#### 5. Unspecified `check` Exit-1 Diagnostic Behavior (`cli_diagnostics.go`) and Test Harness (`implementation-readiness-1-4`, `codebase-details-1-5`)
* **Reviewer Lens:** `egm-implementation-readiness`, `codebase-details`
* **Affected Scope:** `#### 5. cmd/agentsview/agent_antigravity.go` (`Line 362`), `#### 6. cmd/agentsview/agent_antigravity_test.go` (`Line 369`)
* **Discrepancy Description**: `Line 362` requires `check` to exit `1` when `report.Status != StatusReady` or a sibling collision exists. In `cmd/agentsview`, returning a non-nil error from `RunE` triggers `contextualizeCLIError` and `writeCLIDiagnostic(stderr, err)`, writing `fatal: ...` or a second JSON diagnostic object (`{"error":"error",...}`) to `stderr` after `stdout` already emitted the report—unless wrapped with `withSilentExitCode(..., 1)` (`cmd/agentsview/cli.go:53`). Furthermore, `withCLIHint` on `ConflictError` does not specify whether `--dir <path>` is preserved in the hint or what `kind` is set, and `Line 369` tests only via `newRootCommand()`, bypassing `executeCLIWithLegacyFlagCompat` and `reportCLIError`.
* **Rationale & Recommendation**: Specify `withSilentExitCode(..., 1)` for `check` non-ready exits (after writing the stdout report), specify exact `--force` hint formatting (preserving `--dir`), and test exit codes and stderr diagnostics via `executeCLIWithLegacyFlagCompat` + `reportCLIError`.

#### 6. Ambiguous `Classify*` Signatures, `--dir ""` Validation, and `confinePluginPaths` Symlink Rules (`implementation-readiness-1-5`, `codebase-details-1-6`)
* **Reviewer Lens:** `egm-implementation-readiness`, `codebase-details`
* **Affected Scope:** `#### 1. internal/antigravityplugin/plugin.go` (`Lines 330-331`), `#### 5. cmd/agentsview/agent_antigravity.go` (`Line 360`)
* **Discrepancy Description**:
  1. `ClassifyPluginFile` and `ClassifyMCPConfigFile` (`Line 330`) omit parameter and return signatures (`[]byte` vs. `path string`), yet must classify directories/symlinks as `StateInvalid`.
  2. `resolveAntigravityProjectRoot` (`Line 360`) does not specify handling for explicit `--dir ""` (`cmd.Flags().Changed("dir")`) vs. omitted `--dir`, or whether `internal/pathutil.ExpandHome` applies.
  3. `confinePluginPaths` (`Line 331`) combines `internal/pathutil.ResolveAbsolute` (which already resolves symlinks across missing leaves) with `os.Lstat` and `filepath.Rel` on `.agents`, `.agents/plugins`, `.agents/plugins/agentsview-traces`, `plugin.json`, and `mcp_config.json`. It is ambiguous whether symlinks pointing *inside* `projectRoot` on parent directories are permitted while symlinks on target files (`plugin.json`, `mcp_config.json`) classify as `StateInvalid`, or whether all symlinks are rejected.
* **Rationale & Recommendation**: Document exact `Classify*` signatures, specify `cmd.Flags().Changed("dir")` validation (and `ExpandHome` choice), and clarify in-root symlink rules across parent directories vs. managed target files.

#### 7. Unspecified `Install(..., force: true)` Behavior on `StateCurrent` and Directory `umask` Handling (`implementation-readiness-1-6`)
* **Reviewer Lens:** `egm-implementation-readiness`
* **Affected Scope:** `#### 1. internal/antigravityplugin/plugin.go` (`Lines 333, 339`), vs. `Line 190`
* **Discrepancy Description**: `Line 190` states `StateCurrent` (including whitespace-only edits) is left untouched *"unless `--force`"*, whereas `Line 333` only mentions refusing `StateModified`/`StateInvalid` unless `force` is true. Additionally, `Line 333` specifies creating directories at `0o755` (`Line 339` tests `0o755`/`0o644` modes on disk), which fails under stricter process `umask` values (e.g., `0027`) unless explicitly `os.Chmod`-ed.
* **Rationale & Recommendation**: Explicitly state whether `Install(..., force: true)` rewrites `StateCurrent` files (normalizing formatting), and specify whether directory `0o755` uses `os.MkdirAll(..., 0o755)` (subject to `umask`) or explicit `os.Chmod(..., 0o755)`.

#### 8. Preflight Warning Scope on `remove`, Output Stream, and `collectAntigravityWarnings` Edge Cases (`implementation-readiness-1-7`, `style-1-4`)
* **Reviewer Lens:** `egm-implementation-readiness`, `egm-style`, `egm-codebase-details`
* **Affected Scope:** `#### 5. cmd/agentsview/agent_antigravity.go` (`Lines 361-362`), vs. `Line 205`
* **Discrepancy Description**:
  1. `Line 205` runs warnings on `install` and `check`, while `Line 214` shares one JSON schema containing `warnings` across all three subcommands; `Lines 361-362` do not state whether `remove` skips `collectAntigravityWarnings`.
  2. `Line 362` omits whether human-mode warnings print to `cmd.OutOrStdout()` or `cmd.ErrOrStderr()`.
  3. `Line 361` writes `lookPath, runningExe func() ...`, implying both parameters share the same `func() ...` signature (`lookPath` takes `(string)` while `runningExe` takes `()`). It also omits how `runningExe()` errors are handled when `lookPath` succeeds, whether `runningExe()` passes through `filepath.Abs`, whether `AGENTSVIEW_MEMORY_*` / `AGENTSVIEW_NO_DAEMON` trim whitespace, and whether `plugins.json` uses `os.Stat` vs. `os.Lstat`.
* **Rationale & Recommendation**: Specify `remove` warning behavior, the human-mode output stream, the exact distinct seam signatures (`lookPath func(string) (string, error), runningExe func() (string, error)`), and the remaining edge-case rules.

#### 9. Test Infrastructure (`IsolateGit`, `EvalSymlinks`) and Missing Test Cases (`codebase-details-1-7`, `implementation-readiness-1-8`)
* **Reviewer Lens:** `egm-codebase-details`, `egm-implementation-readiness`
* **Affected Scope:** `#### 2. internal/antigravityplugin/plugin_test.go` (`Lines 335-343`), `#### 6. cmd/agentsview/agent_antigravity_test.go` (`Lines 365-374`)
* **Discrepancy Description**:
  1. `Line 369` runs `git init` in `t.TempDir()` without `internal/testutil.IsolateGit(t)` (`internal/testutil/git.go:14`), leaving tests vulnerable to `GIT_DIR`/`GIT_WORK_TREE` exported by git hooks (`prek run`), and without `filepath.EvalSymlinks` for `/var` -> `/private/var` on macOS.
  2. `agent_antigravity_test.go` omits tests for: `agentsview cli search` matching `agent antigravity` commands (`TestCLISearch` is run at `Line 408`), `--help` disclosing cross-project archive access (`Line 363`), `--dir ""`, and exit `64`/`65` via `executeCLIWithLegacyFlagCompat` + `reportCLIError`.
  3. `plugin_test.go` omits tests for: partial install (`StateMissing` + `StateCurrent` -> `StatusOutdated`, `Line 201`), `Remove` symlink confinement, in-root vs. escaping symlink at `plugin.json`, and `Install(..., true)` when `mcp_config.json` is a directory.
* **Rationale & Recommendation**: Reuse `testutil.IsolateGit(t)` and `executeCLIWithLegacyFlagCompat`/`reportCLIError` in `agent_antigravity_test.go`, and add the missing edge cases to both test suites.

#### 10. Overstated Multi-File Atomicity (`style-1-2`)
* **Reviewer Lens:** `egm-style`
* **Affected Scope:** `Target Files to Create/Modify` -> Items 1, 2, and 3 (`Lines 325, 333, 341, 348`)
* **Discrepancy Description**: Describes `Install` and `Remove` as `"atomic plugin lifecycle operations"` (`Line 325`), preflight as `"atomic two-file preflight"` (`Lines 333, 348`), and refusal as `"atomic refusal"` (`Line 341`), even though `Install` writes each file individually (`os.CreateTemp` + `os.Chmod` + `os.Rename`) and `Remove` unlinks sequentially.
* **Rationale & Recommendation**: Calibrate to the actual mechanism: `"preflight-checked lifecycle operations with per-file temp-rename writes"`, `"all-or-nothing two-file preflight"`, and `"preflight refusal"`.

#### 11. Uncalibrated Tool-Count Claim in Verification Gate (`style-1-1`)
* **Reviewer Lens:** `egm-style`
* **Affected Scope:** `Verification Plan` -> `Pre-Implementation Empirical Antigravity Gate` (`Line 403`)
* **Discrepancy Description**: `"advertises all ~24 tools"` pairs an absolute quantifier (`"all"`) with an approximation (`"~24"`). Per `docs/mcp.md` (`Lines 89-134, 144`), 24 is the maximum catalog when optional Recall, Friction Log, and Docbank tools are active.
* **Rationale & Recommendation**: Replace with `"advertises the full-profile tool catalog (confirming full-profile tools such as get_tool_calls and get_session_usage are exposed and execute, rather than the 5-tool memory profile)"`.

#### 12. Misleading `group.Long` Update Instruction (`style-1-3`)
* **Reviewer Lens:** `egm-style`
* **Affected Scope:** `#### 7. cmd/agentsview/agent_setup.go` (`Line 378`)
* **Discrepancy Description**: Instructs `"broaden group.Long to mention Claude Code, Codex, and Antigravity"`. In `cmd/agentsview/agent_setup.go` (`Line 22`), `group.Long` currently reads `"Connect Claude Code and Codex to conversation memory by installing skills, a SessionStart hook, and the agentsview MCP server."` Adding `"Antigravity"` to that sentence would falsely imply `agent antigravity` installs skills, a `SessionStart` hook, and the memory server.
* **Rationale & Recommendation**: Specify rewriting `group.Long` to distinguish user-level memory setup (`setup` for Claude Code and Codex) from project-scoped full-profile MCP plugin setup (`antigravity` for Antigravity).

#### 13. Unclear `cli_search.go` Help-Only Group Exclusion (`style-1-5`, `codebase-details-1-8`)
* **Reviewer Lens:** `egm-style`, `egm-codebase-details`
* **Affected Scope:** `#### 8. cmd/agentsview/cli_search.go` (`Line 383`)
* **Discrepancy Description**: `docs/commands.md` (`Lines 91-94`) states `agentsview cli search` omits help-only groups, enforced via `skipCLISearchCommand` in `cmd/agentsview/cli_search.go` (`Lines 54-66`). Item 5 (`Line 359`) defines `newAgentAntigravityCommand()` as a help-only parent without `RunE`, yet Item 8 omits whether `skipCLISearchCommand` needs entries (note `codebase-details` observes `skipCLISearchCommand` may not need updates when `Run`/`RunE` are nil).
* **Rationale & Recommendation**: Explicitly state in Item 8 whether `"agentsview agent"` and `"agentsview agent antigravity"` require `skipCLISearchCommand` entries or are automatically excluded by having no `Run`/`RunE`, and document the 3-level `directCLICommand` chaining for leaf commands.

---

### 🟢 Nit

#### 14. `encoding/json/v2` Trailing Newline & Field Ordering (`codebase-details-1-7`)
* **Reviewer Lens:** `egm-codebase-details`
* **Affected Scope:** `#### 1. internal/antigravityplugin/plugin.go` (`Line 329`)
* **Discrepancy Description**: `json.Marshal(..., jsontext.WithIndent("  "))` omits a trailing `\n`.
* **Rationale & Recommendation**: Specify typed structs (avoiding randomized `map[string]any` key order) encoded via `jsontext.NewEncoder(&buf, jsontext.WithIndent("  "))` + `json.MarshalEncode` (matching `cmd/agentsview/projects.go:76`) with trailing `\n`.

#### 15. Exact Subsection Targets in `cmd/agentsview/EGM.md`, `docs/mcp.md`, and `docs/commands.md` (`style-1-8`, `style-1-9`, `codebase-details-1-9`, `codebase-details-1-10`, `implementation-readiness-1-9`)
* **Reviewer Lens:** `egm-style`, `egm-codebase-details`, `egm-implementation-readiness`
* **Affected Scope:** `#### 9. cmd/agentsview/EGM.md` (`Line 388`), `#### 10. docs/mcp.md` (`Line 393`), `#### 11. docs/commands.md` (`Line 398`)
* **Discrepancy Description**:
  1. `Line 388` cites `"the CLI interface section"` instead of `## Interface` -> `### Embeddings, Recall, Friction, Insights, Kata, MCP, Secrets, and Replicas` (`cmd/agentsview/EGM.md:58`).
  2. `Line 393` omits placement relative to the `agentsview doctor memory` paragraph (`docs/mcp.md:235-240`), uses `"concise"` and `"full profile"` (missing `"the"`), and duplicates `AGENTSVIEW_MEMORY_*` explanation already at `docs/mcp.md:226-227`.
  3. `Line 398` writes `### agentsview agent antigravity` without backticks (existing headings use ``### `agentsview agent setup` `` at `docs/commands.md:2641`) and uses `"directly beside"` instead of `"directly after"`.
* **Rationale & Recommendation**: Name the exact `cmd/agentsview/EGM.md` subsection, place the `docs/mcp.md` Antigravity subsection right before `agentsview doctor memory` (cross-referencing `Lines 226-227` and using `"the full profile"`), and wrap the `docs/commands.md` heading in backticks.

#### 16. Offline Asset Hydration Note for `make docs-check` (`codebase-details-1-11`)
* **Reviewer Lens:** `egm-codebase-details`
* **Affected Scope:** `Verification Plan` (`Line 415`)
* **Discrepancy Description**: `scripts/check-docs.sh:83` runs `docs/assets/hydrate-assets.sh`, which fetches `origin/docs-assets` unless `AGENTSVIEW_DOCS_USE_LOCAL_ASSET_BRANCHES=1` is set (`docs/README.md:136`).
* **Rationale & Recommendation**: Note `AGENTSVIEW_DOCS_USE_LOCAL_ASSET_BRANCHES=1` for offline `make docs-check` runs.

#### 17. Subjective Qualifiers and Redundant Wording in Implementation & Verification Bullets (`style-1-6`, `style-1-7`, `style-1-10`)
* **Reviewer Lens:** `egm-style`
* **Affected Scope:** `Target Files to Create/Modify` (`Lines 329, 333, 339, 341, 363, 369`), `Verification Plan` (`Lines 402-403, 419`)
* **Discrepancy Description**: Contains subjective `"cleanly"`/`"clean"`/`"cleanliness"` qualifiers (`Lines 341, 403, 419`), redundant phrasing (`"deterministic pure"`, `"extra unexpected"`, `"exact literal ... exact"`, `"Note explicitly"`, `"real temporary git repo"`, `"Pre-Implementation Empirical Antigravity Gate"`), `Render*` assertions mixed with on-disk `0o755`/`0o644` modes (`Line 339`), and vague `"live full-profile trace review"` (`Line 419`).
* **Rationale & Recommendation**: Replace subjective qualifiers with concrete pass criteria, tighten redundant phrases, separate `Render*` byte assertions from `Install` mode assertions, and specify exact verification actions (e.g., executing `get_tool_calls` and `get_session_usage` against a local session).
