# Goldfish Review Report

**Target:** `docs/designs/antigravity-project-plugin.md` (`1-423`)

## Reviewer Status

| Reviewer | Status |
| --- | --- |
| `egm-zoom-out` | completed |

## Baseline Note

`docs/designs/antigravity-project-plugin.md` has not been modified since Stage 5 (`zoom_out_report.md`). None of the Stage 5 Zoom-Out findings have been mitigated, and `Detailed Implementation Plan` (`Lines 319-420`) extends the same YAGNI, reuse, collision, and altitude issues into the file-by-file plan.

## Prioritized Findings (Blockers -> Major -> Nits)

### 🔴 Blocker

#### 1. Unverified Antigravity Runtime Assumptions Gate the Core Architecture
* **Reviewer Lens:** `egm-zoom-out`
* **Affected Scope:** `Open Questions` (`Lines 40-44`), `Overview` (`Lines 11-13`), `Goals` (`Line 26`), `Technical Plan (Architecture)` (`Lines 71-235`), `Detailed Implementation Plan` (`Lines 319-403`)
* **Discrepancy Description**: The entire architecture—single stdio process, zero duplicate tools, no `internal/mcp` changes, and workspace `"agentsview"` shadowing global `"agentsview"`—is gated on unverified Antigravity runtime behavior in `Open Questions` 1 and 2 (whether colliding `"agentsview"` MCP server keys cleanly override `~/.gemini/config/mcp_config.json`, whether `plugin.json` accepts `"author"` object metadata, and whether `.agents/plugins.json` suppresses directory discovery).
* **Rationale & Recommendation**: If Question 1 fails, the documented fallback (`"agentsview-traces"` server key) invalidates the core CUJs and simplicity rationale (reintroducing dual stdio processes and duplicate memory tools). Empirically verify the ~18 lines of static JSON in Antigravity before committing to a new `internal/` package, 3-subcommand CLI, and JSON drift engine.

---

### 🟡 Major

#### 2. YAGNI Machinery Around Two Static, Parameter-Free JSON Files
* **Reviewer Lens:** `egm-zoom-out`
* **Affected Scope:** `CLI Surface & Subcommands` (`Lines 119-135`), `JSON Classification & Upgrade Semantics` (`Lines 185-202`), `Structured Output Schema` (`Lines 212-235`), `Detailed Implementation Plan` (`Lines 323-399`)
* **Discrepancy Description**: Wraps two static JSON files (`plugin.json` and `mcp_config.json`) in speculative machinery absent from comparable repo-scaffolding commands (`cmd/agentsview/skills.go`, `cmd/agentsview/git_trailer.go`, `claude mcp add --scope project`):
  1. Empty v1 upgrade tables (`StateStale`, `priorPluginManifests`, `priorMCPConfigs` at `Lines 191, 330, 341`).
  2. Dedicated `remove` subcommand with extra-file scanning (`Lines 132-135, 333, 342`), whereas `skills` and `git-hook` rely on deleting repo files directly.
  3. Bespoke 8-field JSON output envelope (`Lines 212-233`) across all 3 subcommands (`skills install` has no JSON output; `skills list` returns a flat row slice).
  4. New top-level `internal/antigravityplugin` package, `EGM.md` boundary, and exported `ConflictError`/`Classify*` APIs (`Lines 75-77, 323-353`) for a single caller (`cmd/agentsview/agent_antigravity.go`), while `agent_setup.go` and `doctor_memory.go` live directly in `cmd/agentsview`.
* **Rationale & Recommendation**: Remove speculative v1 upgrade tables and JSON status contracts, evaluate whether `remove` and a separate `internal/` package are needed for two static files, and follow `AGENTS.md` ("add only what the change uses now").

#### 3. Missed Codebase Reuse and Redundant Path Confinement
* **Reviewer Lens:** `egm-zoom-out`
* **Affected Scope:** `Architectural Boundaries & Component Layout` (`Line 105`), `Target Directory Resolution & Path Confinement` (`Lines 179-184`), `JSON Classification & Upgrade Semantics` (`Lines 185-195`), `Detailed Implementation Plan` (`Lines 329-333, 360`)
* **Discrepancy Description**: Reimplements utilities already present in the repo and `go.mod`:
  1. Hand-rolling `os.CreateTemp` + `os.Chmod(0o644)` + `os.Rename` (`Lines 105, 333`) instead of `go.kenn.io/kit/atomicfile` (`internal/config/config.go`) or `os.WriteFile(..., 0o644)` (`cmd/agentsview/skills.go`).
  2. Unmarshaling into `any` and comparing with `reflect.DeepEqual` (`Lines 189, 330`) instead of `internal/export.MarshalCanonical` / `jsontext.Value.Canonicalize` (`internal/export/canonical_json.go`) or typed struct equality.
  3. Proposing `gitRootDir(ctx)` alongside `skillsBaseDir` (`cmd/agentsview/skills.go`) while `currentGitRoot(ctx)` already exists in `cmd/agentsview/recall.go`.
  4. Combining `internal/pathutil.ResolveAbsolute` (which already resolves symlinks across missing leaves per `internal/pathutil/EGM.md`) with manual `os.Lstat` across five path components (`Lines 183, 331`).
* **Rationale & Recommendation**: Reuse `go.kenn.io/kit/atomicfile`, `jsontext.Value.Canonicalize` (or typed structs), `internal/pathutil.ResolveAbsolute`, and consolidate existing git-root helpers in `cmd/agentsview`.

#### 4. Sibling Collision vs. `--force` Contradiction
* **Reviewer Lens:** `egm-zoom-out`
* **Affected Scope:** `Architectural Boundaries & Component Layout` (`Lines 101-102`), `CLI Surface & Subcommands` (`Lines 126, 131`), `Detailed Implementation Plan` (`Lines 332-333`)
* **Discrepancy Description**: `install` scans `.agents/plugins/*/plugin.json` for a sibling directory declaring `"name": "agentsview-traces"` and refuses *"unless `--force`"* (`Lines 126, 333`), yet `--force` only overwrites `agentsview-traces/` and leaves the colliding sibling untouched—intentionally creating duplicate-named plugins.
* **Rationale & Recommendation**: Either drop sibling scanning (let Antigravity surface plugin-load conflicts) or disallow `--force` from bypassing a sibling collision.

#### 5. Preflight `PATH` Check Gives False Confidence for GUI Launches
* **Reviewer Lens:** `egm-zoom-out`
* **Affected Scope:** `The Problem` (`Line 21`), `CLI Surface & Subcommands` (`Line 131`), `Local Preflight Diagnostics` (`Lines 203-210`), `Detailed Implementation Plan` (`Line 361`)
* **Discrepancy Description**: Running `exec.LookPath("agentsview")` in an interactive shell where Homebrew or `~/.local/bin` is on `PATH` passes `sameFile` with zero warning—even though macOS GUI-launched Antigravity inherits a minimal `launchd` `PATH` that cannot resolve `agentsview`. Checks also only run on explicit CLI invocation (not after `git pull`) and still exit `0` when warnings fire (`Line 131`).
* **Rationale & Recommendation**: Inspect GUI-inheritable `PATH` (or warn outside system GUI paths) rather than relying solely on the caller shell's `exec.LookPath`.

#### 6. Altitude Drops Into Implementation Weeds
* **Reviewer Lens:** `egm-zoom-out`
* **Affected Scope:** `Technical Plan (Architecture)` (`Lines 71-235`), `Detailed Implementation Plan` (`Lines 319-399`)
* **Discrepancy Description**: Design and implementation sections specify unexported function signatures and DI parameters (`confinePluginPaths(projectRoot string)`, `findSiblingNameCollision`, `resolveAntigravityProjectRoot(ctx context.Context, dirFlag string)`, `collectAntigravityWarnings(...)`), low-level stdlib calls (`reflect.DeepEqual`, `os.Lstat`, `filepath.Rel`, `os.CreateTemp`, `os.Chmod(0o644)`, `os.Rename`, `jsontext.WithIndent("  ")`), unimplemented table names (`priorPluginManifests`, `priorMCPConfigs`), and test setup mechanics (`git init` in `t.TempDir()`).
* **Rationale & Recommendation**: Keep architecture sections at component boundaries, contracts, CLI flags, and invariants (`zoom-out-standard.md` Section 3).

---

### 🟢 Nit

#### 7. Help-Text Separation, `cli_search` Keywords, and `Report` Schema Alignment
* **Reviewer Lens:** `egm-zoom-out`
* **Affected Scope:** `CLI Surface & Subcommands` (`Lines 121, 123`), `Alternative F` (`Lines 268-272`), `Structured Output Schema` (`Lines 216-232`), `Detailed Implementation Plan` (`Lines 328, 375-383`)
* **Discrepancy Description**:
  1. `agentsview agent`'s help text and `docs/mcp.md` should clearly distinguish user-global memory setup (`agent setup`) from repo-local full-profile setup (`agent antigravity`).
  2. In `cmd/agentsview/cli_search.go`, `clisearch.SetKeywords` is used sparingly to disambiguate colliding command names; adding `"antigravity plugin trace review"` (`Line 383`) is redundant if command `Short`/`Long` descriptions already contain those terms.
  3. `Report` (`Line 328`) declares `CollisionDir` which is omitted from the JSON schema example (`Lines 216-232`), while `warnings` appears in the JSON schema example (`Lines 228-230`) outside the `Report` struct.
* **Rationale & Recommendation**: Align the `Report` struct and JSON schema fields, distinguish global vs. repo-local `agent` subcommands in help/docs, and trim redundant `cli_search` keywords if `Short`/`Long` cover them.
