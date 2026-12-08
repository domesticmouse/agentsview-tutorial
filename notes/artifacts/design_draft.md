# Project-Scoped Antigravity Plugin CLI for Full Trace Review

*   **Author:** Brett Morgan
*   **Status:** Draft
*   **Date:** 2026-12-08

--------------------------------------------------------------------------------

## Overview

AgentsView indexes transcripts from 84 coding agents (including `antigravity` and `antigravity-cli`) into a local SQLite archive and serves read-only inspection tools over MCP. This design adds an `agentsview` CLI command that generates and checks a config-only, project-scoped Antigravity native plugin under `<project>/.agents/plugins/<name>/` containing only `plugin.json` and `mcp_config.json`.

The plugin connects Antigravity inside that workspace to the full-profile stdio MCP server (`agentsview mcp`, ~24 tools) so an agent can review complete execution traces—tool-call inputs and results, file edits, subagent/child sessions, session overviews, token/cost breakdowns, quality signals, and friction findings—without hand-authoring plugin manifests or disturbing an existing global `agentsview` memory setup. Generated files stay portable and safe to commit to git. Initial scope targets a single-machine personal workflow.

## The Problem

Developers who run Antigravity alongside AgentsView currently have no `agentsview` CLI workflow to enable full trace review for a project:

1. **Wrong MCP profile in existing agent setup flows:** `agentsview agent setup`, `agentsview skills install`, and `plugins/agentsview-memory` target only Claude Code and Codex, and they configure `agentsview mcp --profile memory`. That 5-tool subset (`search_content`, `get_messages`, `get_compaction_summaries`, `get_memory_status`, `agentsview_skills`) cannot inspect tool-call inputs or results, file edits, child sessions, session overviews, usage/cost breakdowns, quality signals, or friction digests.
2. **Manual Antigravity plugin authoring is error-prone:** Native Antigravity workspace plugins require specific directory placement (`.agents/plugins/<name>/`), strict JSON manifests (`plugin.json` and `mcp_config.json`), and care around Antigravity's shared global namespace where workspace plugin and MCP server names outrank global `~/.gemini/config/` entries.
3. **Portability vs. local setup hazards:** Copying patterns from user-global setup (`agentsview agent setup`) risks leaking machine-local binary paths, private server URLs, token-file paths, or CLI `"dev"` build versions into git-tracked repository files. Conversely, bare `"command": "agentsview"` fails silently on GUI launches if `agentsview` is off `PATH`, and full-profile `agentsview mcp` ignores `AGENTSVIEW_MEMORY_*` environment variables, which can silently query a different archive than a user's global memory setup.

## Goals

*   **One-command project configuration:** Generate a valid, config-only native Antigravity plugin (`plugin.json` and `mcp_config.json`) in `<project>/.agents/plugins/<name>/` using the `agentsview` CLI.
*   **Full trace-review capability:** Configure the plugin's stdio MCP entry to launch `agentsview mcp` (full profile) so Antigravity can inspect tool calls and results, recent file edits, child sessions, session overviews, token/cost breakdowns, quality signals, and friction patterns.
*   **Safe coexistence with global memory config:** Avoid silently overwriting or clobbering an existing global `~/.gemini/config/mcp_config.json` `"agentsview"` (`--profile memory`) entry (exact server-naming / profile strategy to be locked in Technical Plan).
*   **Git-safe, deterministic output:** Emit deterministic JSON containing only `"command": "agentsview"` and `"args": ["mcp"]`—zero absolute binary paths, zero secrets or private URLs, zero unofficial JSON fields, and a pinned manifest version independent of the `agentsview` binary release string.
*   **Non-destructive updates and local preflight diagnostics:** Detect hand-edited or foreign JSON files and refuse to overwrite either file without `--force`, while warning when `agentsview` is missing from or shadowed on `PATH`, when `AGENTSVIEW_MEMORY_*` remote env vars are set, or when `AGENTSVIEW_NO_DAEMON=1` blocks daemon auto-start.
*   **Zero regression to existing clients:** Keep Claude Code and Codex `agent setup`, `skills`, `doctor memory`, and `plugins/agentsview-memory` behavior unchanged without modifying `go.kenn.io/kit`.

## Non-Goals

*   **No bundled skills, rules, hooks, or subagents:** The generated project plugin will not contain `skills/`, `rules/AGENTS.md`, `hooks.json` (`SessionStart`), or `agents/` subagent definitions.
*   **No global Antigravity setup or `kit/agentsetup` changes:** Managing `~/.gemini/config/` globally, extending `go.kenn.io/kit/agentsetup`, or adding Antigravity support to `plugins/agentsview-memory` is out of scope.
*   **No multi-teammate rollout gating or Marketplace publishing:** Shipping `"disabled": true` onboarding flows for teammates without `agentsview`, Windows hook scripts, or Antigravity Agent Marketplace packaging is out of scope for v1.
*   **No project-scoped archive isolation:** `agentsview mcp` serves the user's full local archive across repositories; adding per-repository archive ACLs is out of scope.
*   **No new top-level docs page or PostHog telemetry:** Documentation updates stay inside existing [mcp.md](file:///Users/brett/Documents/GitHub/agentsview/docs/mcp.md) and [commands.md](file:///Users/brett/Documents/GitHub/agentsview/docs/commands.md), and the CLI command emits no remote telemetry.

## Open Questions

*   **Question 1 (Dual-server coexistence vs. shadowing vs. disjoint profile):** Because `ProfileFull` is a strict superset of `ProfileMemory`, registering a separate full-profile MCP server alongside global `"agentsview"` spawns two stdio processes, duplicates 5 tools, exposes conflicting `agentsview_skills` guidance, and logs undifferentiated entries in `mcp/calls/*.jsonl`. Should v1 (a) keep a separate full-profile server name (with `profile` added to `calllog.go` and env warnings), (b) introduce a disjoint `--profile trace` profile exposing only the ~19 non-memory tools, or (c) intentionally reuse `"agentsview"` to shadow the global memory server inside that workspace?
*   **Question 2 (CLI command placement and lifecycle verbs):** Where should the command sit in `cmd/agentsview`'s command grammar (e.g., under `agentsview agent` vs. `agentsview mcp`), and which operations are included in v1 (generate/install only, plus `--check`/status, `remove`, `--dir`, `--force`, `--format`)?
*   **Question 3 (Canonical identifiers and configurability):** What are the exact default directory name, `plugin.json` `"name"`, `mcp_config.json` server key, and pinned manifest `"version"`—and should `--name` be customizable or fixed in v1?
*   **Question 4 (Trace-review tool discoverability):** Neither `routeInstructions` nor `fullSkills` currently documents the ~19 trace, usage, edit, quality, and friction tools. Should v1 leave `internal/mcp` instructions untouched, or expand server-served guidance and/or populate `plugin.json` `suggestedPrompts`?
*   **Question 5 (Empirical Antigravity runtime checks):** Before implementation, verify in Antigravity: (a) whether `InitializeResult.Instructions` (`routeInstructions`) is injected for lazy workspace MCP servers, (b) whether Antigravity keys servers strictly by `mcp_config.json` server key rather than MCP `serverInfo.name` (`"agentsview"`), (c) exact required fields and `author` type accepted in native `plugin.json`, and (d) whether `<project>/.agents/plugins.json` suppresses directory scanning of `<project>/.agents/plugins/<dir>/`.

## Critical User Journeys (CUJs)

### CUJ 1: Configure a Project for Full Trace Review

*   **Given**: A developer has `agentsview` on `PATH`, a local AgentsView archive (daemon running or auto-startable), an existing global Antigravity `"agentsview"` (`--profile memory`) MCP entry, and a git repository checked out on disk.
*   **When**: The developer runs the project-plugin setup command from inside the repository.
*   **Then**: `agentsview` creates `<git-root>/.agents/plugins/<name>/plugin.json` and `mcp_config.json` pointing at `["mcp"]` over stdio, leaves global `~/.gemini/config/` untouched, prints the written paths and next step to reload/enable in Antigravity, and opening the project in Antigravity exposes all ~24 full-profile trace-review tools.

### CUJ 2: Re-Run or Check an Existing Project Without Overwriting Manual Edits

*   **Given**: `<project>/.agents/plugins/<name>/` already exists, containing either unmodified generated files or a user-edited `plugin.json` / `mcp_config.json`.
*   **When**: The developer runs the read-only check/status mode or re-runs generation without `--force`.
*   **Then**: Unmodified current files report up to date and produce zero file changes; if either file has been manually edited or belongs to an unrecognized plugin, the command aborts before writing either file, names the conflicting file, and tells the developer to inspect it or rerun with `--force`.

### CUJ 3: Catch Local Runtime and Target Hazards Before Opening Antigravity

*   **Given**: On the developer's machine, `agentsview` is missing from `PATH` (or resolves to a different binary than the one running), `AGENTSVIEW_MEMORY_SERVER` / `AGENTSVIEW_MEMORY_PG` is set in the shell, or `AGENTSVIEW_NO_DAEMON=1` is set.
*   **When**: The developer runs the setup or check command.
*   **Then**: The generated JSON stays portable and secret-free (`"command": "agentsview"`), while the CLI emits clear warnings naming each local hazard (`PATH` mismatch, local-vs-memory archive target split, or disabled daemon auto-start) and how to resolve it.

### CUJ 4: Commit the Generated Plugin Cleanly to Git

*   **Given**: The developer has generated `<project>/.agents/plugins/<name>/` and upgrades their local `agentsview` binary to a newer version (or runs a `"dev"` build).
*   **When**: The developer inspects `git diff` and commits the plugin directory, then later re-runs the command with the newer binary.
*   **Then**: The committed files contain no absolute paths, private URLs, token paths, or `"dev"` strings, use standard `0o755`/`0o644` permissions, and re-running after a routine CLI release produces zero diff unless the plugin schema itself changed.

--------------------------------------------------------------------------------

*Drafted with EGM*
