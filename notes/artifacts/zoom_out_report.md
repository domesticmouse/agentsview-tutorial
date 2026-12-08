# Goldfish Review Report

**Target:** `docs/designs/antigravity-project-plugin.md` (`1-423`)

## Reviewer Status

| Reviewer | Status |
| --- | --- |
| `egm-zoom-out` | completed |
| `egm-inventive-catalyst` | completed |

## Prioritized Findings (Blockers -> Major -> Nits)

### 🔴 Blocker

#### 1. Unverified Antigravity Runtime Assumptions Gate the Core Architecture
* **Reviewer Lens:** `egm-zoom-out`
* **Affected Scope:** `Open Questions` (`Lines 40-44`), `Technical Plan (Architecture)` (`Lines 71-235`), `Detailed Implementation Plan` (`Lines 319-399`)
* **Discrepancy Description**: The core architecture—single stdio process, zero duplicate tools, no `internal/mcp` edits, and workspace shadowing of `"agentsview"`—depends on unverified Antigravity runtime behaviors listed in `Open Questions 1 & 2` (whether colliding `"agentsview"` server keys cleanly override global `~/.gemini/config/mcp_config.json`, whether `plugin.json` accepts `"author"` object metadata, and whether `.agents/plugins.json` suppresses directory discovery).
* **Rationale & Recommendation**: If Question 1 fails, the documented fallback to `"agentsview-traces"` invalidates the core architectural claims and CUJs. Test the ~18 lines of static JSON directly in Antigravity before committing to a dedicated `internal/` package, 3-subcommand CLI, and JSON drift engine.

---

### 🟡 Major

#### 2. YAGNI Complexity Around Two Static JSON Files
* **Reviewer Lens:** `egm-zoom-out`
* **Affected Scope:** `CLI Surface & Subcommands`, `JSON Classification & Upgrade Semantics`, `Structured Output Schema`, `Detailed Implementation Plan` (`Lines 119-235`, `Lines 319-399`)
* **Discrepancy Description**: The feature emits two static JSON files (`plugin.json` and `mcp_config.json`) with zero runtime or environment parameters, yet wraps them in machinery absent from comparable repo commands (compare `claude mcp add --scope project` in `docs/mcp.md`, `skills.go`, and `git_trailer.go`):
  1. Speculative upgrade tables (`StateStale`, `priorPluginManifests`, `priorMCPConfigs`) that are explicitly empty in v1.
  2. A dedicated `remove` subcommand with extra-file scanning, whereas `skills` and `git-hook` rely on deleting the files directly.
  3. An 8-field `--format json` / `--json` report schema across all three subcommands for an interactive repo-scaffolding tool (`skills install` and `git-hook install` have no JSON output contract).
  4. A new top-level `internal/antigravityplugin` package with its own `EGM.md` for a single caller (`cmd/agentsview/agent_antigravity.go`), while `agent_setup.go` and `doctor_memory.go` live directly in `cmd/agentsview`.
* **Rationale & Recommendation**: Cut speculative v1 upgrade tables and JSON status contracts, evaluate whether `remove` and a separate `internal/` package are warranted for two static files, and follow `AGENTS.md` ("add only what the change uses now").

#### 3. Missed Codebase Reuse for Atomic Writes, Canonical JSON, and Git Root Resolution
* **Reviewer Lens:** `egm-zoom-out`
* **Affected Scope:** `Target Directory Resolution & Path Confinement`, `JSON Classification & Upgrade Semantics`, `Detailed Implementation Plan` (`Lines 180-202`, `Lines 323-364`)
* **Discrepancy Description**: The design proposes bespoke or duplicate implementations instead of existing utilities:
  1. Hand-rolling `os.CreateTemp` + `os.Chmod(0o644)` + `os.Rename` instead of reusing `go.kenn.io/kit/atomicfile` (already in `go.mod` and `internal/config/config.go`) or plain `os.WriteFile(..., 0o644)` (used in `cmd/agentsview/skills.go`).
  2. Unmarshaling into `any` and comparing with `reflect.DeepEqual` instead of `jsontext.Value.Canonicalize` (`internal/export/canonical_json.go`) or typed struct equality.
  3. Extracting `gitRootDir(ctx)` alongside `skillsBaseDir` (`cmd/agentsview/skills.go`) while `currentGitRoot(ctx)` already exists in `cmd/agentsview/recall.go`.
* **Rationale & Recommendation**: Reuse `go.kenn.io/kit/atomicfile`, `jsontext.Value.Canonicalize` (or typed structs), and consolidate existing git-root helpers in `cmd/agentsview`.

#### 4. GUI `PATH` Blind Spot and Remote Memory Split-Brain Trade-Off
* **Reviewer Lens:** `egm-inventive-catalyst` & `egm-zoom-out`
* **Affected Scope:** `The Problem`, `Generated File Contracts`, `Local Preflight Diagnostics` (`Lines 15-21`, `Lines 161-178`, `Lines 203-210`, `Lines 361`)
* **Discrepancy Description**:
  * **False Compromise (`egm-inventive-catalyst`):** Accepts a binary trade-off between git-portable JSON (`"command": "agentsview", "args": ["mcp"]`) and runtime correctness (GUI `PATH` discovery and remote archive targeting). Because `agentsviewCommand()`'s absolute-path fallback cannot be committed to git and full-profile `agentsview mcp` ignores `AGENTSVIEW_MEMORY_*`, the design accepts silent GUI launch failures and silent split-brain reads against local SQLite instead of the configured remote memory archive. Install/check-time warnings only run when the user invokes the CLI (not after `git pull`), still exit `0` on `check`, and test the wrong `PATH`.
  * **Check Logic Gap (`egm-zoom-out`):** Checking `exec.LookPath("agentsview")` in an interactive terminal where Homebrew or `~/.local/bin` is on `PATH` passes `sameFile` with zero warning, even when macOS GUI-launched Antigravity inherits a minimal `launchd` `PATH` that cannot find `agentsview`.
* **Rationale & Recommendation**: **Extraction / Taking Out + Preliminary Action (`egm-inventive-catalyst`)**: Keep committed plugin manifests portable, extract machine-local archive routing into a user-local runtime layer (or surface an explicit runtime warning in MCP tool/status output when `AGENTSVIEW_MEMORY_*` diverges), and inspect GUI-inheritable `PATH` in `install`/`check` rather than only the interactive shell's `PATH`. *Secondary Liabilities*: Adds target-resolution precedence rules to full-profile `agentsview mcp`, introduces OS-specific `PATH` inspection logic, and requires documenting precedence in `docs/mcp.md`.

#### 5. Sibling Collision vs. `--force` Contradiction
* **Reviewer Lens:** `egm-zoom-out`
* **Affected Scope:** `Architectural Boundaries & Component Layout`, `CLI Surface & Subcommands`, `Detailed Implementation Plan` (`Lines 101-102`, `Line 126`, `Lines 332-333`)
* **Discrepancy Description**: `install` scans `.agents/plugins/*/plugin.json` for a colliding `"name": "agentsview-traces"` and refuses *"unless `--force`"*. Because `--force` only overwrites `agentsview-traces/` and does not remove the colliding sibling directory, passing `--force` would intentionally write a duplicate-named plugin.
* **Rationale & Recommendation**: Either drop sibling scanning (let Antigravity report plugin-load conflicts) or disallow `--force` from bypassing a sibling collision.

#### 6. Unmitigated Cross-Project Archive Blast Radius
* **Reviewer Lens:** `egm-inventive-catalyst`
* **Affected Scope:** `Non-Goals`, `Non-Functional Requirements` (`Lines 37`, `Lines 293`)
* **Discrepancy Description**: **False Compromise**: Treats global cross-repository archive exposure as an unavoidable law of workspace trace review (`agentsview mcp` serves the user's entire local archive across all repositories), relying only on `--help` and `docs/mcp.md` notices even though `.agents/plugins/agentsview-traces/` is designed to be committed to git repositories developers clone and open in Antigravity.
* **Rationale & Recommendation**: **Segmentation + Beforehand Cushioning**: Scope workspace-launched `agentsview mcp` to the active workspace's project by default (e.g., via a portable `--cwd-project` / project-scoping flag on `agentsview mcp` resolved from workspace `cwd` and existing project/worktree identity rules), with an explicit `--all-projects` opt-in for cross-repository recall. *Secondary Liabilities*: Disables cross-repository search by default in workspace sessions, depends on `cwd`-to-project identity resolution (including git worktrees and path aliases), and expands `agentsview mcp`'s flag/filter surface.

#### 7. False Compromise Between Repo-Committed Skills and the `tools/list` Schema Budget
* **Reviewer Lens:** `egm-inventive-catalyst`
* **Affected Scope:** `Non-Goals`, `Alternatives Considered` (`Alternative D` & `Alternative E`, `Lines 33-34`, `Lines 256-266`)
* **Discrepancy Description**: **False Compromise**: Frames guidance for the ~19 trace-review tools as a binary choice between committing `skills/`, `rules/AGENTS.md`, and `hooks.json` into every repo vs. shipping zero trace-review guidance while leaving `internal/mcp`'s `fullSkills` untouched due to `TestNewServer_CatalogFitsBudget`'s 98 KB cap on `tools/list` (already ~97 KB in `docs/mcp.md`). This conflates the `tools/list` schema budget with on-demand guide payloads.
* **Rationale & Recommendation**: **Extraction / Taking Out + Inversion**: Keep the project plugin strictly config-only (`plugin.json` and `mcp_config.json`), while delivering full-profile trace-review workflows on demand through existing `agentsview_skills` (`fullSkills` payload) and `search_docs` tools in `internal/mcp`, which do not consume the `tools/list` schema budget. *Secondary Liabilities*: Requires the agent to invoke `agentsview_skills` / `search_docs` on demand rather than preloading instructions via `rules/AGENTS.md`, and ties guide updates to `agentsview` binary releases.

#### 8. Altitude Drops Into Implementation Weeds
* **Reviewer Lens:** `egm-zoom-out`
* **Affected Scope:** `Technical Plan (Architecture)` (`Lines 71-235`), `Detailed Implementation Plan` (`Lines 319-399`)
* **Discrepancy Description**: Both high-level and plan sections specify exact unexported function signatures and parameter lists (`confinePluginPaths(projectRoot string)`, `findSiblingNameCollision`, `resolveAntigravityProjectRoot(ctx context.Context, dirFlag string)`, `collectAntigravityWarnings(projectRoot string, lookPath, runningExe func() ..., getenv func(string) string)`), low-level stdlib calls (`reflect.DeepEqual`, `os.Lstat`, `filepath.Rel`, `os.CreateTemp`, `os.Chmod`, `os.Rename`, `jsontext.WithIndent("  ")`), empty table names (`priorPluginManifests`, `priorMCPConfigs`), and test setup mechanics (`git init` in `t.TempDir()`).
* **Rationale & Recommendation**: Keep architectural sections at component boundaries, contracts, CLI flags, and invariants rather than internal helper signatures and stdlib mechanics.

---

### 🟢 Nit

#### 9. Forward-Compatible Schema Version Classification Treated as `StateModified`
* **Reviewer Lens:** `egm-inventive-catalyst`
* **Affected Scope:** `JSON Classification & Upgrade Semantics`, `Non-Functional Requirements` (`Lines 185-202`, `Line 301`)
* **Discrepancy Description**: **False Compromise**: Conflates forward-version schema evolution with manual tampering by classifying any valid committed manifest from a newer `agentsview` binary (`version > SchemaVersion`) as `StateModified`, causing `agentsview agent antigravity check` to exit `1` and report user modification in mixed-version developer environments.
* **Rationale & Recommendation**: **Beforehand Cushioning**: Inspect `plugin.json`'s `"name"` (`"agentsview-traces"`) and semver `"version"` relative to `SchemaVersion` so valid newer schemas report a distinct non-tamper `newer_schema` state (non-destructive skip on `install`, upgrade-CLI hint on `check`). *Secondary Liabilities*: Adds semver comparison logic and requires falling back to `StateModified` when `"version"` is malformed or non-semver.

#### 10. Help Text & Docs Distinction Between User-Global `agent setup` and Repo-Local `agent antigravity`
* **Reviewer Lens:** `egm-zoom-out`
* **Affected Scope:** `CLI Surface & Subcommands`, `Alternative F` (`Line 121`, `Lines 268-272`)
* **Discrepancy Description**: `agentsview agent setup` (`cmd/agentsview/agent_setup.go`) manages user-global Claude Code/Codex memory setup, whereas repo-local installs elsewhere live under `skills install --project` (`cmd/agentsview/skills.go`).
* **Rationale & Recommendation**: Ensure `agentsview agent`'s `Long` help text and `docs/mcp.md` explicitly distinguish user-global memory setup (`agent setup`) from repo-local full-profile plugin setup (`agent antigravity`).
