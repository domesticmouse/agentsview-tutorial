# Project-Scoped Antigravity Plugin CLI for Full Trace Review

*   **Author:** Brett Morgan
*   **Status:** Proposed
*   **Date:** 2026-12-08

--------------------------------------------------------------------------------

## Overview

AgentsView indexes transcripts from 84 coding agents (including `antigravity` and `antigravity-cli`) into a local SQLite archive and serves read-only inspection tools over MCP. This design adds an `agentsview agent antigravity` CLI command group that installs, checks, and removes a config-only, project-scoped Antigravity native plugin under `<project>/.agents/plugins/agentsview-traces/` containing only `plugin.json` and `mcp_config.json`.

The plugin connects Antigravity inside that workspace to the full-profile stdio MCP server (`agentsview mcp`, ~24 tools) under the MCP server key `"agentsview"`. Relying on Antigravity's workspace-outranks-global precedence, the workspace plugin upgrades `"agentsview"` from the 5-tool global `--profile memory` server to its ~24-tool full superset inside opted-in projects—giving agents access to tool-call inputs and results, file edits, subagent/child sessions, session overviews, token/cost breakdowns, quality signals, and friction findings with one stdio process and zero duplicate tools. Generated files remain portable and safe to commit to git. Initial scope targets a single-machine personal workflow.

## The Problem

Developers who run Antigravity alongside AgentsView currently have no `agentsview` CLI workflow to enable full trace review for a project:

1. **Wrong MCP profile in existing agent setup flows:** `agentsview agent setup`, `agentsview skills install`, and `plugins/agentsview-memory` target only Claude Code and Codex, and they configure `agentsview mcp --profile memory`. That 5-tool subset (`search_content`, `get_messages`, `get_compaction_summaries`, `get_memory_status`, `agentsview_skills`) cannot inspect tool-call inputs or results, file edits, child sessions, session overviews, usage/cost breakdowns, quality signals, or friction digests.
2. **Manual Antigravity plugin authoring is error-prone:** Native Antigravity workspace plugins require specific directory placement (`.agents/plugins/<dir>/`), strict JSON manifests (`plugin.json` and `mcp_config.json`), and care around Antigravity's shared global namespace where workspace plugin and MCP server names outrank global `~/.gemini/config/` entries.
3. **Portability vs. local setup hazards:** Copying patterns from user-global setup (`agentsview agent setup`) risks leaking machine-local binary paths, private server URLs, token-file paths, or CLI `"dev"` build versions into git-tracked repository files. Conversely, bare `"command": "agentsview"` fails silently on GUI launches if `agentsview` is off `PATH`, and full-profile `agentsview mcp` ignores `AGENTSVIEW_MEMORY_*` environment variables, which can silently query a different archive than a user's global memory setup.

## Goals

*   **One-command project configuration:** Install, inspect, and remove a valid, config-only native Antigravity plugin (`plugin.json` and `mcp_config.json`) in `<project>/.agents/plugins/agentsview-traces/` via `agentsview agent antigravity`.
*   **Full trace-review capability without duplicate tools:** Register `"agentsview"` in the workspace `mcp_config.json` launching `agentsview mcp` (full profile, strict superset of `memory`) so Antigravity exposes all ~24 tools inside opted-in workspaces through a single stdio server process without mutating global `~/.gemini/config/` files.
*   **Git-safe, deterministic output:** Emit deterministic JSON containing only `"command": "agentsview"` and `"args": ["mcp"]`—zero absolute binary paths, zero secrets or private URLs, zero unofficial JSON fields, and a pinned manifest version (`"0.1.0"`) independent of the `agentsview` binary release string.
*   **Non-destructive updates and local preflight diagnostics:** Classify existing JSON files without comments or custom metadata keys, refuse to overwrite or remove modified/foreign files without `--force`, and warn when `agentsview` is missing from or shadowed on `PATH`, when `AGENTSVIEW_MEMORY_*` remote env vars are set, when `AGENTSVIEW_NO_DAEMON=1` blocks daemon auto-start, or when `.agents/plugins.json` is present.
*   **Zero regression to existing clients and MCP surface:** Keep Claude Code and Codex `agent setup`, `skills`, `doctor memory`, `plugins/agentsview-memory`, `internal/mcp`, and `go.kenn.io/kit` behavior unchanged.

## Non-Goals

*   **No bundled skills, rules, hooks, or subagents:** The generated project plugin will not contain `skills/`, `rules/AGENTS.md`, `hooks.json` (`SessionStart`), or `agents/` subagent definitions.
*   **No changes to `internal/mcp` or `internal/skills`:** No new MCP profiles, no `calllog.go` schema edits, no changes to `routeInstructions` or `fullSkills`, and no `suggestedPrompts` in `plugin.json` for v1.
*   **No global Antigravity setup or `kit/agentsetup` changes:** Managing `~/.gemini/config/` globally, extending `go.kenn.io/kit/agentsetup`, or adding Antigravity support to `plugins/agentsview-memory` is out of scope.
*   **No multi-teammate rollout gating or Marketplace publishing:** Shipping `"disabled": true` onboarding flows for teammates without `agentsview`, Windows hook scripts, or Antigravity Agent Marketplace packaging is out of scope for v1.
*   **No project-scoped archive isolation:** `agentsview mcp` serves the user's full local archive across repositories; adding per-repository archive ACLs is out of scope.
*   **No new top-level docs page or PostHog telemetry:** Documentation updates stay inside existing [mcp.md](../mcp.md) and [commands.md](../commands.md), and the CLI command emits no remote telemetry.

## Open Questions

*   **Question 1 (Hard pre-implementation check — workspace MCP key shadowing):** Verify empirically in Antigravity that a workspace plugin's `mcp_config.json` defining `"mcpServers": {"agentsview": ...}` cleanly overrides global `~/.gemini/config/mcp_config.json`'s `"agentsview"` without raising a duplicate-server error or dropping the workspace server. *(If Antigravity rejects colliding server keys, fall back to registering the workspace server key as `"agentsview-traces"`.)*
*   **Question 2 (Empirical Antigravity runtime checks):** Verify in Antigravity before coding: (a) whether `plugin.json` accepts `"author": {"name": "...", "url": "..."}` as documented and whether any additional fields are required, and (b) whether `<project>/.agents/plugins.json` suppresses directory discovery of `<project>/.agents/plugins/agentsview-traces/`.

## Critical User Journeys (CUJs)

### CUJ 1: Configure a Project for Full Trace Review

*   **Given**: A developer has `agentsview` on `PATH`, a local AgentsView archive (daemon running or auto-startable), an existing global Antigravity `"agentsview"` (`--profile memory`) MCP entry in `~/.gemini/config/mcp_config.json`, and a git repository checked out on disk.
*   **When**: The developer runs `agentsview agent antigravity install` from inside the repository.
*   **Then**: `agentsview` creates `<git-root>/.agents/plugins/agentsview-traces/plugin.json` and `mcp_config.json` with server key `"agentsview"` launching `["mcp"]` over stdio, leaves global `~/.gemini/config/` files untouched, prints the written paths and next step to reload in Antigravity, and opening the project in Antigravity exposes all ~24 full-profile trace-review tools through one `"agentsview"` server.

### CUJ 2: Re-Run or Check an Existing Project Without Overwriting Manual Edits

*   **Given**: `<project>/.agents/plugins/agentsview-traces/` already exists, containing either unmodified generated files or a user-edited `plugin.json` / `mcp_config.json`.
*   **When**: The developer runs `agentsview agent antigravity check` or re-runs `agentsview agent antigravity install` without `--force`.
*   **Then**: Unmodified current files report ready/up-to-date and produce zero file changes; if either file has been manually edited or belongs to an unrecognized plugin, `install` aborts before writing either file, names the conflicting file, and tells the developer to inspect it or rerun with `--force`.

### CUJ 3: Catch Local Runtime and Target Hazards Before Opening Antigravity

*   **Given**: On the developer's machine, `agentsview` is missing from `PATH` (or resolves to a different binary than the one running), `AGENTSVIEW_MEMORY_SERVER` / `AGENTSVIEW_MEMORY_PG` is set in the shell, or `AGENTSVIEW_NO_DAEMON=1` is set.
*   **When**: The developer runs `agentsview agent antigravity install` or `check`.
*   **Then**: The generated JSON stays portable and secret-free (`"command": "agentsview"`), while the CLI emits clear warnings naming each local hazard (`PATH` mismatch, workspace full-profile shadowing global remote memory env targets, or disabled daemon auto-start) and how to resolve it.

### CUJ 4: Commit the Generated Plugin Cleanly to Git

*   **Given**: The developer has generated `<project>/.agents/plugins/agentsview-traces/` and upgrades their local `agentsview` binary to a newer version (or runs a `"dev"` build).
*   **When**: The developer inspects `git diff` and commits the plugin directory, then later re-runs `agentsview agent antigravity install` or `check` with the newer binary.
*   **Then**: The committed files contain no absolute paths, private URLs, token paths, or `"dev"` strings, use standard `0o755`/`0o644` permissions, and re-running after a routine CLI release produces zero diff unless the plugin schema itself changed.

## Technical Plan (Architecture)

### Architectural Boundaries & Component Layout

To avoid coupling project-scoped JSON plugin generation to `go.kenn.io/kit/agentsetup` (Claude/Codex global memory setup) or `internal/skills` (Markdown/frontmatter templates), the implementation is split cleanly into two layers:

1. **Core plugin package (`internal/antigravityplugin`):** Pure Go logic with zero Cobra, config-mutation, or daemon dependencies. Owns canonical JSON rendering (`plugin.json` and `mcp_config.json`), pinned manifest schema version (`SchemaVersion = "0.1.0"`), semantic JSON classification (`missing`, `current`, `stale`, `modified`, `invalid`), symlink-safe path confinement, atomic two-file preflight and writes, and safe removal.
2. **CLI wiring (`cmd/agentsview/agent_antigravity.go`):** Thin Cobra adapter hung as a sibling subcommand under `newAgentCommand()` (`groupMeta`) in `cmd/agentsview/agent_setup.go`. Owns project-root resolution (`--dir` or git root), local environment preflight warnings (`PATH`/`sameFile`, `AGENTSVIEW_MEMORY_*`, `AGENTSVIEW_NO_DAEMON`, `.agents/plugins.json`), human/JSON formatting (`registerFormatFlags`), terminal sanitization (`sanitizeTerminal`), and exit-code mapping (`cli_diagnostics.go`).

```text
  Developer runs:
  agentsview agent antigravity <install|check|remove> [--dir <path>] [--force] [--format human|json]
                                    │
                                    ▼
  ┌──────────────────────────────────────────────────────────────────┐
  │ cmd/agentsview/agent_antigravity.go                              │
  │  1. Resolve project root (--dir OR gitrepo.Root; no cwd fallback)│
  │  2. Run local preflight checks (read-only):                      │
  │     - exec.LookPath("agentsview") vs os.Executable() (sameFile)  │
  │     - AGENTSVIEW_MEMORY_SERVER / AGENTSVIEW_MEMORY_PG            │
  │     - AGENTSVIEW_NO_DAEMON=1                                     │
  │     - Presence of <project>/.agents/plugins.json                 │
  │  3. Delegate file plan/apply/check/remove to internal package    │
  │  4. Render human text (sanitized) or JSON report + exit code     │
  └────────────────────────────────┬─────────────────────────────────┘
                                   │
                                   ▼
  ┌──────────────────────────────────────────────────────────────────┐
  │ internal/antigravityplugin                                       │
  │  - Confinement check: reject symlinks escaping <project>         │
  │  - Sibling collision check: scan .agents/plugins/*/plugin.json   │
  │    for duplicate "name": "agentsview-traces"                     │
  │  - Canonical JSON classify: missing|current|stale|modified|invalid│
  │  - Atomic preflight: verify both files before writing/removing   │
  │  - Temp-file + rename writes (0755 dir, 0644 files)              │
  └────────────────────────────────┬─────────────────────────────────┘
                                   │ writes/reads
                                   ▼
  <project>/.agents/plugins/agentsview-traces/
  ├── plugin.json        (Antigravity native plugin manifest, v0.1.0)
  └── mcp_config.json    (mcpServers.agentsview -> ["mcp"], stdio)
                                   │
                                   ▼ (at Antigravity runtime)
  Antigravity workspace discovery outranks ~/.gemini/config/mcp_config.json
  ──► spawns single stdio process: `agentsview mcp` (full profile, ~24 tools)
  ──► connects to local AgentsView daemon (read-only archive queries)
```

### CLI Surface & Subcommands

Registered under `newAgentCommand()` (`groupMeta`) alongside `setup`, without touching `setupItems` or `go.kenn.io/kit/agentsetup`. Update `agentsview agent`'s `Long` description to reflect Claude Code, Codex, and Antigravity integrations.

*   **Parent command:** `agentsview agent antigravity` (help-only parent with no `RunE`, matching `newAgentCommand()`; add `clisearch.SetKeywords` entries for `"antigravity"`, `"plugin"`, `"trace"` on leaf commands in `cmd/agentsview/cli_search.go`).
*   **`agentsview agent antigravity install`**
    *   Flags: `--dir <path>` (optional target project root), `--force` (overwrite `modified`/`invalid` files), `--format human|json` / `--json` (`registerFormatFlags`).
    *   Behavior: Resolves project root, runs atomic preflight on both `plugin.json` and `mcp_config.json`, refuses with zero writes if either file is `modified` or `invalid` (unless `--force`), checks sibling `.agents/plugins/*/plugin.json` for colliding `"name": "agentsview-traces"`, writes both files via temp-file + rename, and runs read-only local preflight warnings. Prints written paths and next step (reload or reopen the project in Antigravity).
    *   Exit codes: `0` on success (created, updated, or already current); `1` on conflict refusal or I/O error; `64`/`65` on CLI usage/validation errors (`cliUsageError` / `cliValidationError`).
*   **`agentsview agent antigravity check`**
    *   Flags: `--dir <path>`, `--format human|json` / `--json`.
    *   Behavior: Strictly read-only. Never creates directories, never touches `config.toml`, never starts a daemon. Evaluates per-file state (`missing`, `current`, `stale`, `modified`, `invalid`), sibling plugin collisions, and all local preflight warnings.
    *   Exit codes: `0` when overall state is `ready` (both files `current`, no duplicate-name collision; warnings alone do not fail `check` so git-portable repos stay inspectable cleanly, while surfacing warnings prominently in both human and JSON output); `1` when `missing`, `outdated`, `modified`, `invalid`, or colliding; `64`/`65` on invalid flags or non-repo without `--dir`.
*   **`agentsview agent antigravity remove`**
    *   Flags: `--dir <path>`, `--force`, `--format human|json` / `--json`.
    *   Behavior: If `<project>/.agents/plugins/agentsview-traces/` does not exist, reports `already absent` and exits `0`. Otherwise inspects both managed files and checks for any unexpected extra files/subdirectories inside `agentsview-traces/`. Refuses deletion without `--force` if either managed file is `modified`/`invalid` or if untracked user files exist inside the plugin folder. When safe (or `--force` is set), removes `plugin.json`, `mcp_config.json`, and the `agentsview-traces/` directory only—never deleting `.agents/plugins/` or `.agents/`.

### Generated File Contracts (Exact Schemas)

Both files are rendered deterministically with Go's `encoding/json/v2` + `jsontext.WithIndent("  ")` and a trailing `\n`, mode `0o644` (directory `0o755`). Generation is pure and environment-independent: it never reads `os.Executable()`, `AGENTSVIEW_DATA_DIR`, `AGENTSVIEW_SKILLS_SERVER*`, `AGENTSVIEW_MEMORY_*`, or the CLI build `version`.

1. **`<project>/.agents/plugins/agentsview-traces/plugin.json`**

```json
{
  "name": "agentsview-traces",
  "displayName": "AgentsView Traces",
  "description": "Full-profile AgentsView MCP server for reviewing agent execution traces, tool calls, file edits, usage, quality signals, and friction findings.",
  "version": "0.1.0",
  "author": {
    "name": "Kenn Software LLC",
    "url": "https://agentsview.io"
  },
  "homepage": "https://agentsview.io/docs/mcp/",
  "repository": "https://github.com/kenn-io/agentsview"
}
```

*   Uses only Antigravity-supported top-level keys (`name`, `displayName`, `description`, `version`, `author`, `homepage`, `repository`).
*   Plugin `name` (`"agentsview-traces"`) is distinct from `"agentsview-memory"` and `"agentsview"` so it cannot collide with a future global `"agentsview-memory"` plugin in Antigravity's plugin namespace.
*   `version` is pinned to `antigravityplugin.SchemaVersion` (`"0.1.0"`), bumped only when the generated JSON schema/content changes.

2. **`<project>/.agents/plugins/agentsview-traces/mcp_config.json`**

```json
{
  "mcpServers": {
    "agentsview": {
      "command": "agentsview",
      "args": [
        "mcp"
      ]
    }
  }
}
```

*   Server key `"agentsview"` intentionally matches the global memory server key so Antigravity's workspace-outranks-global precedence upgrades the workspace to the 24-tool full superset with one stdio process.
*   Omits `"env"` when empty; never writes `"env_vars"` (Codex-only) or absolute executable paths.

### Target Directory Resolution & Path Confinement

1. **Explicit `--dir <path>`:** Resolve via `filepath.Abs`, verify it exists and is a directory (reject missing paths or files with `cliValidationError`, exit 65).
2. **Default (no `--dir`):** Resolve repository root via `go.kenn.io/kit/git/repo.Root` with a 5-second context timeout (extracting a shared `gitRootDir(ctx)` helper rather than duplicating `skillsBaseDir`). Unlike `skillsBaseDir`, **do not silently fall back to `cwd`** outside a git repository: return `cliValidationError` (exit 65) with hint `run inside a git repository or pass --dir <path>` so users cannot accidentally scaffold `.agents/plugins/` into `$HOME` or an unrelated subdirectory.
3. **Symlink confinement:** Resolve the canonical project root (`filepath.EvalSymlinks`). Before reading or writing `.agents`, `.agents/plugins`, `.agents/plugins/agentsview-traces`, `plugin.json`, or `mcp_config.json`, call `os.Lstat` on each existing path component and reject any symlink that resolves outside the canonical project root (matching root `EGM.md` non-symlink path confinement).

### JSON Classification & Upgrade Semantics

Because JSON forbids comment headers (unlike `internal/skills.Classify`) and Antigravity silently drops unknown keys in `plugin.json`, ownership and drift are classified by semantic canonical JSON matching:

*   Parse existing file bytes into a generic JSON value (`any`) and compare via canonical equality (`reflect.DeepEqual` on unmarshaled structures) against:
    1. **Current canonical render** -> `StateCurrent` (no write needed; even whitespace-only edits match semantically and are left untouched unless `--force`, avoiding noisy diffs).
    2. **Known prior canonical renders table** (`priorPluginManifests` / `priorMCPConfigs`, empty in v1 and append-only on future schema bumps) -> `StateStale` (safe to upgrade automatically on `install`).
    3. **Valid JSON not matching current or prior renders** -> `StateModified` (user-edited or foreign plugin; refuse overwrite/remove unless `--force`).
    4. **Malformed JSON or non-regular file (e.g., directory/symlink)** -> `StateInvalid` (refuse overwrite/remove unless `--force`, never overwriting a directory even with `--force`).
    5. **File absent (`os.ErrNotExist`)** -> `StateMissing`.

Aggregate plugin state:
*   Both `StateCurrent` -> `ready`
*   Both `StateMissing` -> `missing`
*   Any `StateInvalid` -> `invalid`
*   Any `StateModified` -> `modified`
*   Any `StateStale`, or one `StateMissing` and one `StateCurrent`/`StateStale` (partial install) -> `outdated`

### Local Preflight Diagnostics (Read-Only Warnings)

Both `install` (post-write) and `check` run four read-only local checks without modifying generated files, touching `config.toml`, or starting a daemon:

1. **`PATH` check:** Run `exec.LookPath("agentsview")` and compare with `os.Executable()` via `sameFile` (reused from `cmd/agentsview/agent_setup.go`). Warn if `agentsview` is not on `PATH` or resolves to a different binary, noting that GUI-launched Antigravity on macOS may inherit a minimal `PATH`.
2. **Global memory target shadow warning:** If `AGENTSVIEW_MEMORY_SERVER` or `AGENTSVIEW_MEMORY_PG` is non-empty in the environment, warn that the workspace full-profile `"agentsview"` server shadows the global memory server and reads the local daemon/SQLite archive instead of those remote env targets.
3. **Daemon auto-start warning:** If `AGENTSVIEW_NO_DAEMON=1` is set in the environment, warn that `agentsview mcp` requires a running daemon and will fail unless `agentsview serve` is started manually.
4. **Workspace `plugins.json` warning:** If `<project>/.agents/plugins.json` exists, warn that explicit `plugins.json` configuration is present and verify that directory discovery under `.agents/plugins/` remains active.

### Structured Output Schema (`--format json` / `--json`)

All three subcommands share a single JSON response shape (using `encoding/json/v2` and standard `registerFormatFlags`):

```json
{
  "action": "install",
  "status": "ready",
  "project_root": "/path/to/repo",
  "plugin_dir": "/path/to/repo/.agents/plugins/agentsview-traces",
  "schema_version": "0.1.0",
  "changed": true,
  "files": [
    { "name": "plugin.json", "state": "current", "action": "created" },
    { "name": "mcp_config.json", "state": "current", "action": "created" }
  ],
  "warnings": [
    { "code": "memory_env_shadowed", "message": "..." }
  ]
}
```

Human-mode output sanitizes all filesystem paths and external values through `sanitizeTerminal` before printing.

## Alternatives Considered

### Alternative A: Port `plugins/agentsview-memory` (`--profile memory`) to Antigravity

*   **Pros**: Reuses the existing installable plugin layout and keeps tool schemas to the 5-tool (~24 KB) memory subset.
*   **Cons**: Omits `get_tool_calls`, `get_session_overview`, `get_recent_edits`, `get_child_sessions`, `get_session_usage`, `get_activity_report`, `get_tool_usage`, `get_quality_signals`, `get_friction_digest`, and `list_friction_patterns`. Also requires adding root `hooks.json` in Antigravity schema, changing `agentsview memory session-start --hook` to emit `{}` on stdout, and replacing Claude-specific `model: haiku` and `mcp__...` tool names in `agents/agentsview-search-conversations.md`.
*   **Reason for Rejection**: Rejected by author: full agent trace review requires the ~24-tool full MCP profile rather than the 5-tool conversation-memory subset.

### Alternative B: Register the Workspace Full-Profile Server Under a Separate MCP Server Key

*   **Pros**: Never overrides global `~/.gemini/config/mcp_config.json` flags or `AGENTSVIEW_MEMORY_*` remote routing, and works standalone even when the global memory server is disabled.
*   **Cons**: Spawns two `agentsview mcp` stdio processes per workspace, duplicates all 5 memory tools under two server names, exposes contradictory `agentsview_skills` text (`memorySkills` states tool payloads are unread while `fullSkills` enables `get_tool_calls`), requires adding `profile` attribution to `internal/mcp/calllog.go`, and risks silent split-brain reads across remote and local archives.
*   **Reason for Rejection**: Rejected by author: workspace shadowing of `"agentsview"` exposes the ~24-tool superset through one stdio process with zero duplicate tools or conflicting instructions. Remains the documented fallback if empirical Antigravity testing shows colliding server keys fail.

### Alternative C: Add a Disjoint `--profile trace` MCP Profile Under a Separate Server Key

*   **Pros**: Eliminates the 5 duplicated tools and conflicting `agentsview_skills` guidance while keeping global `"agentsview"` untouched.
*   **Cons**: Expands `internal/mcp`'s profile matrix and tests, still spawns two stdio processes, splits `search_content`/`get_messages` from `get_tool_calls` across two server prefixes, and leaves the trace server incomplete when the global memory server is turned off.
*   **Reason for Rejection**: Rejected by author: workspace shadowing of `"agentsview"` avoids introducing a third MCP profile and keeps all trace tools under one server.

### Alternative D: Bundle `skills/`, `rules/AGENTS.md`, `hooks.json`, or Subagents into the Project Plugin

*   **Pros**: Adds discoverable trace-review workflows in Antigravity's skill picker and automatic session-start refresh hooks.
*   **Cons**: Requires cross-platform hook wrappers (`sh -c` on Unix vs. `cmd /c` on Windows), changing `agentsview memory session-start --hook` to output `{}` on stdout, always-on rules-budget usage (`rules/AGENTS.md`), and ongoing markdown template maintenance across repositories.
*   **Reason for Rejection**: Rejected by author: keeping the plugin strictly config-only (`plugin.json` and `mcp_config.json`) avoids hook portability bugs, rules-budget overhead, and markdown template drift.

### Alternative E: Expand `internal/mcp` Trace Guidance (`routeInstructions` / `fullSkills`) or Add `suggestedPrompts` in `plugin.json`

*   **Pros**: Gives agents explicit routing across the ~19 non-memory tools (or UI starter prompts) without committing markdown skills to repositories.
*   **Cons**: Editing `internal/mcp` affects all non-Antigravity MCP clients and draws from `TestNewServer_CatalogFitsBudget`'s 98 KB cap; `suggestedPrompts` only helps manual UI clicks and adds user-editable fields to `plugin.json`.
*   **Reason for Rejection**: Rejected by author: keep v1 scoped to minimal `plugin.json` and `mcp_config.json` generation without modifying `internal/mcp` or `internal/skills`.

### Alternative F: Place the Command Under `agentsview mcp antigravity`, `agentsview agent plugin --agent`, or `go.kenn.io/kit/agentsetup`

*   **Pros**: `agentsview mcp` sits beside the MCP server; `agent plugin --agent` leaves room for future project-plugin harnesses; `kit/agentsetup` centralizes setup across Kenn tools.
*   **Cons**: `agentsview mcp` belongs to `groupData` (server runtime/telemetry) rather than `groupMeta` (client setup); `agent plugin --agent antigravity` adds single-value flag indirection for one client; `kit/agentsetup` assumes user-global Claude/Codex memory setup and requires upstream `kit` changes.
*   **Reason for Rejection**: Rejected by author: `agentsview agent antigravity` fits `groupMeta` alongside `agent setup` without modifying `go.kenn.io/kit` or adding speculative multi-harness flags.

### Alternative G: Docs-Only Recipe in `docs/mcp.md` (or Static Copyable Template Under `plugins/`) With Zero Go CLI Code

*   **Pros**: Zero new Cobra commands, zero permanent CLI surface, and zero code maintenance for ~14 lines of static JSON.
*   **Cons**: Requires manual file creation and directory naming, provides no automated JSON drift, symlink, or duplicate-plugin checks, and provides no `PATH`, `AGENTSVIEW_MEMORY_*`, or `AGENTSVIEW_NO_DAEMON=1` preflight warnings.
*   **Reason for Rejection**: Rejected by author: configuring an Antigravity project directly via the `agentsview` CLI with automated checks and preflight warnings is a core requirement.

### Alternative H: Multi-Teammate Rollout (`"disabled": true` Default) and Global `~/.gemini/config/` Setup

*   **Pros**: Prevents failing MCP launches for teammates without `agentsview` installed and automates machine-wide Antigravity setup.
*   **Cons**: Adds an extra manual enable step per developer and expands scope beyond the single-machine project workflow.
*   **Reason for Rejection**: Rejected by author: initial scope focuses on a single-machine personal workflow while keeping generated project files portable and safe to commit to git.

--------------------------------------------------------------------------------

## Non-Functional Requirements

*   **Security & Privacy:**
    *   **No secret or local-path leakage:** Generated JSON is pure and constant; it never embeds `os.Executable()`, `$HOME`, user paths, `AGENTSVIEW_SERVER_TOKEN`, `AGENTSVIEW_MEMORY_SERVER`, or `AGENTSVIEW_SKILLS_SERVER*`.
    *   **Path confinement:** Symlinks escaping `<project>` are rejected before any read or write.
    *   **Cross-project archive blast radius:** `agentsview mcp` serves read-only queries across the user's entire local archive (all repositories), not just `<project>`. CLI help text and `docs/mcp.md` must state this explicitly so developers understand that opening untrusted repositories with the workspace plugin active grants read-only access to tool calls and file edits from other archived projects.
    *   **No accidental config mutation:** Never call `config.Load()`; all commands operate without mutating `config.toml`, SQLite, or daemon locks.
*   **Performance & Latency:**
    *   `install`, `check`, and `remove` perform only bounded local filesystem operations, a `LookPath` check, and (when `--dir` is omitted) a single `git rev-parse` with a 5-second timeout—completing in tens of milliseconds without spawning daemons or network calls.
    *   At Antigravity runtime, workspace shadowing of `"agentsview"` avoids spawning a second `agentsview mcp` stdio process and avoids duplicating the 5 memory tools' schemas.
*   **Rollout & Rollback:**
    *   **Backward compatibility:** Zero changes to `agentsview agent setup`, `agentsview skills`, `agentsview doctor memory`, `plugins/agentsview-memory`, `internal/mcp`, or `go.kenn.io/kit`.
    *   **Safe rollback:** `agentsview agent antigravity remove` cleanly removes `plugin.json`, `mcp_config.json`, and `agentsview-traces/` while leaving `.agents/plugins/`, `.agents/skills/`, and `~/.gemini/config/` untouched. If the plugin was committed to git, reverting the commit restores global memory behavior immediately upon reopening the workspace in Antigravity.
    *   **Cross-version safety:** Older `agentsview` binaries encountering a newer committed schema classify it as `modified` and refuse to downgrade it unless `--force` is passed.

--------------------------------------------------------------------------------

### Additional Resources

*   [EGM.md](../../EGM.md) and [cmd/agentsview/EGM.md](../../cmd/agentsview/EGM.md)
*   [cmd/agentsview/agent_setup.go](../../cmd/agentsview/agent_setup.go), [cmd/agentsview/skills.go](../../cmd/agentsview/skills.go), and [cmd/agentsview/cli_search.go](../../cmd/agentsview/cli_search.go)
*   [docs/mcp.md](../mcp.md) and [docs/commands.md](../commands.md)

### Future Improvements

*   **Team rollout mode (`--disabled`):** Add an optional flag that writes `"disabled": true` into `plugin.json` for shared repositories where only some teammates have `agentsview` installed.
*   **Server-served trace-review guide:** Add a dedicated trace-review guide in `internal/mcp`'s `fullSkills` catalog and expand `routeInstructions` once real Antigravity usage shows which tool sequences benefit most.
*   **Global Antigravity integration:** Add `~/.gemini/config/` setup and `agentsview doctor memory` / `go.kenn.io/kit/agentsetup` integration when global Antigravity memory onboarding is prioritized.

--------------------------------------------------------------------------------

## Detailed Implementation Plan

### Target Files to Create/Modify

#### 1. `internal/antigravityplugin/plugin.go` (Create)

*   **Type / Scope**: Core Go package (pure manifest rendering, canonical JSON classification, path confinement, and atomic plugin lifecycle operations).
*   **Proposed Changes**:
    *   Export constants: `PluginName = "agentsview-traces"`, `ServerName = "agentsview"`, `SchemaVersion = "0.1.0"`, `PluginFileName = "plugin.json"`, `MCPConfigFileName = "mcp_config.json"`.
    *   Export types: `FileState` (`StateMissing`, `StateCurrent`, `StateStale`, `StateModified`, `StateInvalid`), `PluginStatus` (`StatusReady`, `StatusMissing`, `StatusOutdated`, `StatusModified`, `StatusInvalid`), `FileReport` (`Name`, `State`, `Action`), `Report` (`Action`, `Status`, `ProjectRoot`, `PluginDir`, `SchemaVersion`, `Changed`, `Files`, `CollisionDir`), and typed `ConflictError` (carrying conflicting path/reason so the CLI attaches the `--force` hint).
    *   Implement deterministic pure renderers `RenderPluginJSON() ([]byte, error)` and `RenderMCPConfigJSON() ([]byte, error)` using `encoding/json/v2` with `jsontext.WithIndent("  ")` and trailing `\n`. Never read environment variables, `os.Executable()`, or the CLI build version.
    *   Implement semantic JSON classification (`ClassifyPluginFile`, `ClassifyMCPConfigFile`) comparing unmarshaled `any` values via `reflect.DeepEqual` against the current canonical render and append-only `priorPluginManifests` / `priorMCPConfigs` slices (empty in v1). Treat malformed JSON or non-regular files (directories/symlinks) as `StateInvalid`.
    *   Implement symlink confinement (`confinePluginPaths(projectRoot string)`) reusing `internal/pathutil.ResolveAbsolute` plus `os.Lstat` and `filepath.Rel` on `.agents`, `.agents/plugins`, `.agents/plugins/agentsview-traces`, `plugin.json`, and `mcp_config.json`, rejecting any symlink that resolves outside the canonical project root.
    *   Implement sibling collision scanning (`findSiblingNameCollision`) reading `<project>/.agents/plugins/*/plugin.json` (skipping `agentsview-traces`) and returning the colliding directory if another plugin declares `"name": "agentsview-traces"`.
    *   Implement `Check(projectRoot string) (Report, error)` (strictly read-only), `Install(projectRoot string, force bool) (Report, error)` (atomic two-file preflight refusing any `StateModified`/`StateInvalid` or sibling collision unless `force` is true, refusing a directory at a target file path even with `force`, creating directories at `0o755`, writing each file via `os.CreateTemp` + `os.Chmod(0o644)` + `os.Rename`), and `Remove(projectRoot string, force bool) (Report, error)` (no-op when absent; refuses deletion without `force` if either managed file is `StateModified`/`StateInvalid` or extra unexpected entries exist inside `agentsview-traces/`; removes only `plugin.json`, `mcp_config.json`, and `agentsview-traces/`, leaving `.agents/plugins/` and `.agents/` intact).

#### 2. `internal/antigravityplugin/plugin_test.go` (Create)

*   **Type / Scope**: Go unit tests (`package antigravityplugin`).
*   **Proposed Changes**:
    *   Assert exact literal byte output of `RenderPluginJSON` and `RenderMCPConfigJSON` (validating exact Antigravity keys, `"version": "0.1.0"`, `"command": "agentsview"`, `"args": ["mcp"]`, omitted `"env"`/`"env_vars"`, and `0o755`/`0o644` modes on disk).
    *   Cover full lifecycle in `t.TempDir()`: `Check` (`missing`) -> `Install` (`ready`, `changed: true`) -> `Check` (`ready`) -> idempotent re-`Install` (`ready`, `changed: false`) -> `Remove` (`missing`, `changed: true`) -> idempotent re-`Remove` (`changed: false`).
    *   Cover drift and tamper cases: whitespace-only edit classifies as `StateCurrent` with no write; simulated prior template entry classifies as `StateStale` and upgrades cleanly on `Install`; user-edited `plugin.json` or `mcp_config.json` classifies as `StateModified` and causes atomic refusal (zero files created or modified when the sibling file is missing) without `force`, while succeeding with `force: true`; malformed JSON classifies as `StateInvalid`; directory at `plugin.json` fails even with `force: true`.
    *   Cover `Remove` safety: refuses when either managed file is modified or an extra file exists inside `agentsview-traces/` without `force`; preserves sibling `.agents/plugins/other-plugin/` and `.agents/skills/` on removal.
    *   Cover sibling `"name": "agentsview-traces"` collision detection and symlink confinement rejecting symlinks escaping `projectRoot`.

#### 3. `internal/antigravityplugin/EGM.md` (Create)

*   **Type / Scope**: Subsystem EGM contract.
*   **Proposed Changes**: Document package overview, exported symbols/functions, invariants (pure rendering, pinned semver, canonical JSON classification, atomic two-file preflight, symlink confinement, `0o755`/`0o644` permissions, zero config/daemon mutation), filesystem side effects, and verification command (`go test -tags fts5 ./internal/antigravityplugin`).

#### 4. `internal/EGM.md` (Modify)

*   **Type / Scope**: Parent EGM blueprint.
*   **Proposed Changes**: Add `antigravityplugin` in alphabetical order under `## Subdirectories & Boundaries`, linking to `./antigravityplugin/EGM.md`.

#### 5. `cmd/agentsview/agent_antigravity.go` (Create)

*   **Type / Scope**: Cobra CLI adapter under `agentsview agent`.
*   **Proposed Changes**:
    *   Implement `newAgentAntigravityCommand() *cobra.Command` (help-only parent without `RunE`, matching `newAgentCommand()`) registering three leaf subcommands: `install`, `check`, and `remove`, each with `SilenceUsage: true`, `Args: cobra.NoArgs`, `--dir <path>`, `registerFormatFlags(cmd.Flags())`, and `--force` on `install` and `remove`.
    *   Implement `resolveAntigravityProjectRoot(ctx context.Context, dirFlag string) (string, error)`: validate explicit `--dir` exists and is a directory; otherwise call `gitrepo.Root` with a 5-second timeout and return `cliValidationError` (exit 65) with hint `run inside a git repository or pass --dir <path>` when outside a git repo (never silently falling back to `cwd`).
    *   Implement read-only preflight warning collector `collectAntigravityWarnings(projectRoot string, lookPath, runningExe func() ..., getenv func(string) string) []antigravityWarning` emitting structured warning codes: `path_missing` / `path_mismatch` (reusing `sameFile` from `cmd/agentsview/agent_setup.go`), `memory_env_shadowed` (`AGENTSVIEW_MEMORY_SERVER` / `AGENTSVIEW_MEMORY_PG`), `daemon_auto_start_disabled` (`AGENTSVIEW_NO_DAEMON=1`), and `plugins_json_present` (`<project>/.agents/plugins.json`).
    *   Render deterministic JSON (`encoding/json/v2`) when `outputFormat(cmd) == "json"` and sanitized human output (`sanitizeTerminal`) otherwise. Map `antigravityplugin.ConflictError` via `withCLIHint` to the exact `--force` recovery command; return exit `1` from `check` whenever `report.Status != antigravityplugin.StatusReady` (or a sibling collision exists).
    *   Note explicitly in command `Long` help that `agentsview mcp` provides read-only access to the user's full local archive across repositories (not scoped only to `<project>`).

#### 6. `cmd/agentsview/agent_antigravity_test.go` (Create)

*   **Type / Scope**: CLI unit tests (`package main`).
*   **Proposed Changes**:
    *   Exercise `install`, `check`, and `remove` via `newRootCommand()` in both human and `--format json` / `--json` modes against a real temporary git repo (`git init` in `t.TempDir()`), verifying nested subdirectories resolve to the git root.
    *   Verify exit `65` (`cliValidationError`) with zero filesystem writes when run outside a git repo without `--dir`, or when `--dir` is missing or a file.
    *   Verify conflict refusal (exit `1`) and `--force` override on `install` and `remove`.
    *   Inject `lookPath`, `runningExe`, and `getenv` seams to assert all four warning codes (`path_missing`/`path_mismatch`, `memory_env_shadowed`, `daemon_auto_start_disabled`, `plugins_json_present`).
    *   Verify with an isolated `AGENTSVIEW_DATA_DIR` that running `install`, `check`, and `remove` never creates `config.toml` or SQLite files.

#### 7. `cmd/agentsview/agent_setup.go` (Modify)

*   **Type / Scope**: CLI `agent` group registration (`groupMeta`).
*   **Proposed Changes**: Attach `group.AddCommand(newAgentAntigravityCommand())` inside `newAgentCommand()` alongside `setup`, and broaden `group.Long` to mention Claude Code, Codex, and Antigravity without altering `setup`, `setupItems`, or `go.kenn.io/kit/agentsetup`.

#### 8. `cmd/agentsview/cli_search.go` (Modify)

*   **Type / Scope**: Local CLI command search index.
*   **Proposed Changes**: Register `clisearch.SetKeywords` on `agentsview agent antigravity install`, `check`, and `remove` with `"antigravity plugin trace review"` so `agentsview cli search` matches Antigravity and trace-review queries.

#### 9. `cmd/agentsview/EGM.md` (Modify)

*   **Type / Scope**: Package EGM contract.
*   **Proposed Changes**: Add `[agent_antigravity.go:newAgentAntigravityCommand]` under the CLI interface section and document its invariants (no `config.toml` mutation, strict non-git error without `--dir`, `0o755`/`0o644` plugin output) and side effects.

#### 10. `docs/mcp.md` (Modify)

*   **Type / Scope**: Embedded product documentation (`docs/embed.go` corpus).
*   **Proposed Changes**: Add an `agentsview agent antigravity install` row to `### Choose an installation route` and add a concise Antigravity subsection under `### Memory everywhere, full tools in some projects` explaining workspace shadowing of `"agentsview"`, local-daemon targeting (noting `AGENTSVIEW_MEMORY_*` env vars do not apply to full profile), full cross-project archive visibility, and rollback via `agentsview agent antigravity remove`.

#### 11. `docs/commands.md` (Modify)

*   **Type / Scope**: Embedded CLI reference documentation.
*   **Proposed Changes**: Add `### agentsview agent antigravity` directly beside `### agentsview agent setup`, documenting `install`, `check`, and `remove`, all flags (`--dir`, `--force`, `--format`, `--json`), exit codes, generated paths, and preflight warnings.

### Verification Plan

*   **Pre-Implementation Empirical Antigravity Gate (Open Questions 1 & 2):**
    *   Create `<scratch-repo>/.agents/plugins/agentsview-traces/{plugin.json,mcp_config.json}` with the exact schemas above, open `<scratch-repo>` in Antigravity alongside global `~/.gemini/config/mcp_config.json` (`--profile memory`), and verify: (a) workspace `"agentsview"` cleanly overrides global `"agentsview"` and advertises all ~24 tools (confirming `get_tool_calls` and `get_session_usage` execute), (b) `"author"` object metadata loads cleanly, and (c) behavior when `.agents/plugins.json` is present.
*   **Compilation & Build:**
    *   `make build`
*   **Unit & CLI Tests:**
    *   `go test -tags fts5 ./internal/antigravityplugin`
    *   `go test -tags fts5 ./cmd/agentsview -run 'TestAgentAntigravity|TestAgentSetup|TestCLISearch'`
    *   `make test-short`
*   **Formatting, Static Analysis & Linting:**
    *   `go fmt ./...`
    *   `make vet` (`go vet -tags fts5 ./...`)
    *   `make lint` (`golangci-lint`, `kennlint`, `nilaway`)
*   **Docs, Hooks & EGM Contracts:**
    *   `make docs-check`
    *   `prek run`
    *   Re-check updated `internal/EGM.md`, `internal/antigravityplugin/EGM.md`, and `cmd/agentsview/EGM.md` with `agentsview-elephant`.
*   **Real-Data End-to-End Check:**
    *   Run the built `./agentsview agent antigravity install`, `check`, and `remove` against a real local git repository, verify `git status`/`git diff` cleanliness and permissions, open in Antigravity to verify live full-profile trace review, and confirm clean rollback via `remove`.

--------------------------------------------------------------------------------

*Drafted with EGM*
