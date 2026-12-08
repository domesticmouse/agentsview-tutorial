# Project-Scoped Antigravity Plugin CLI for Full Trace Review

* **Author:** Brett Morgan
* **Date:** 2026-12-08

## Overview

AgentsView parses transcripts from 84 coding agents (including `antigravity` and `antigravity-cli`) and exposes read-only inspection over MCP. Today, existing setup routes ([agent_setup.go](file:///Users/brett/Documents/GitHub/agentsview/cmd/agentsview/agent_setup.go), [skills.go](file:///Users/brett/Documents/GitHub/agentsview/cmd/agentsview/skills.go), and [plugins/agentsview-memory](file:///Users/brett/Documents/GitHub/agentsview/plugins/agentsview-memory/EGM.md)) target only Claude Code and Codex and install the 5-tool `--profile memory` server (`search_content`, `get_messages`, `get_compaction_summaries`, `get_memory_status`, `agentsview_skills`). That subset cannot inspect tool-call inputs or results, file edits, child sessions, session overviews, token/cost breakdowns, quality signals, or friction patterns—all of which live in the full MCP profile (`agentsview mcp`, ~24 tools).

This concept adds an `agentsview` CLI command that generates a config-only, project-scoped Antigravity native plugin under `<project>/.agents/plugins/<name>/` containing only `plugin.json` and `mcp_config.json`. The plugin registers the full-profile stdio MCP server (`agentsview mcp`) under a separate plugin and MCP server name so full trace review works inside an opted-in project alongside an existing global `agentsview` memory setup, while keeping the generated files portable and safe to commit to git. Initial scope targets a single-machine personal workflow before expanding to team rollout or Marketplace distribution.

## Analysis

Seven independent Goldfish reviews (`egm-design`, `egm-codebase-details`, `egm-zoom-out`, `egm-comprehension`, `egm-implementation-readiness`, `egm-structural`, and `egm-inventive-catalyst`) surfaced five core risk areas and four structural contradictions.

### 1. YAGNI & Permanent CLI Surface for ~14 Lines of Static JSON
* Because the bundle contains only `plugin.json` and `mcp_config.json` with bare `"command": "agentsview"` and `"args": ["mcp"]` (no skills, hooks, subagents, absolute paths, or remote URLs), the generated output is roughly 14 lines of static JSON.
* AgentsView did not add a Go generator for the equivalent Claude Code workflow in [mcp.md](file:///Users/brett/Documents/GitHub/agentsview/docs/mcp.md#L209-L227) (which documents a one-line `claude mcp add` recipe instead).
* `cmd/agentsview` already carries 45+ commands and had to hide 16 legacy spellings in [command_groups.go](file:///Users/brett/Documents/GitHub/agentsview/cmd/agentsview/command_groups.go#L21-L40). Adding an Antigravity-specific top-level noun or a broad "manages" lifecycle state machine invites per-client CLI sprawl across AgentsView's 84 agents.
* **Implication:** If a CLI command is built, it must justify itself through concrete operational checks (schema-clean output, collision detection, `PATH`/env preflight, tamper-safe refusal without `--force`) and stay small, nested under an existing `groupMeta` domain (`agentsview agent ...`) rather than adding a new top-level root command or fighting `go.kenn.io/kit/agentsetup`.

### 2. Dual-Server Coexistence, Tool Duplication, and Split-Brain Archive Reads
* `ProfileFull` ([server.go](file:///Users/brett/Documents/GitHub/agentsview/internal/mcp/server.go#L188-L396)) is a strict superset of `ProfileMemory`. Running a differently named full-profile workspace server alongside global `~/.gemini/config/mcp_config.json` (`"agentsview"`, `--profile memory`) spawns two `agentsview mcp` stdio processes per workspace and duplicates all 5 memory tools.
* **Conflicting server guidance:** `memorySkills` ([mcp.go](file:///Users/brett/Documents/GitHub/agentsview/internal/skills/mcp.go#L64-L66)) tells the model that tool inputs and results are unread in this profile, directly contradicting `fullSkills` on the workspace server. Both servers also advertise identical `mcp.Implementation{Name: "agentsview"}` ([server.go](file:///Users/brett/Documents/GitHub/agentsview/internal/mcp/server.go#L129-L131)).
* **Silent archive split-brain:** `applyMemoryTargetEnv` ([mcp.go](file:///Users/brett/Documents/GitHub/agentsview/cmd/agentsview/mcp.go#L181-L219)) applies `AGENTSVIEW_MEMORY_SERVER`, `AGENTSVIEW_MEMORY_SERVER_TOKEN_FILE`, and `AGENTSVIEW_MEMORY_PG` only when `--profile memory` is active. Full-profile `agentsview mcp` ignores those variables and reads the local daemon/SQLite archive, so the two servers can silently query different archives in the same conversation.
* **Observability blind spot:** Both stdio servers write to the same `<DataDir>/mcp/calls/<YYYY-MM-DD>.jsonl` without a `profile` field ([calllog.go](file:///Users/brett/Documents/GitHub/agentsview/internal/mcp/calllog.go#L21-L31)), and `agentsview mcp status` lists only HTTP listeners. An operator cannot tell from call logs which server handled overlapping tool calls.
* **Cross-project archive exposure:** `agentsview mcp` serves the entire local archive across all repositories, not just `<project>`. Enabling `get_tool_calls` and `get_recent_edits` in a workspace widens the blast radius of untrusted files inside that workspace to tool payloads from unrelated private repositories.

### 3. Trace-Review Discoverability Under Config-Only Bundles & Lazy MCP Loading
* Omitting bundled `skills/` and `rules/AGENTS.md` assumes `routeInstructions` ([server.go](file:///Users/brett/Documents/GitHub/agentsview/internal/mcp/server.go#L56-L65)) and `agentsview_skills` ([mcp.go](file:///Users/brett/Documents/GitHub/agentsview/internal/skills/mcp.go#L9-L62)) guide full trace review.
* In reality, `routeInstructions` mentions only 7 tools (`search_content`, `search_sessions`, `list_sessions`, `get_session_overview`, `get_tool_calls`, `get_messages`, `get_child_sessions`), and `fullSkills` covers only conversation-history search plus `get_tool_calls` follow-ups. Neither mentions `get_recent_edits`, `get_session_usage`, `get_activity_report`, `get_tool_usage`, `get_quality_signals`, `get_friction_digest`, or `list_friction_patterns`.
* Antigravity lazy-loads MCP tools, so it must be verified empirically whether Antigravity injects `InitializeResult.Instructions` (`routeInstructions`) into the prompt before a server's tools are called.

### 4. Git Portability, GUI `PATH` Fragility, and Comment-Free JSON Drift
* **macOS GUI `PATH` trap:** [agent_setup.go](file:///Users/brett/Documents/GitHub/agentsview/cmd/agentsview/agent_setup.go#L175-L192) resolves an absolute `os.Executable()` path when `agentsview` is off `PATH` because GUI apps launched via `launchd` often inherit a minimal `PATH`. Keeping bare `"command": "agentsview"` for git safety sacrifices that fallback, so the CLI must check `exec.LookPath("agentsview")` against `os.Executable()` (`sameFile`) and warn clearly if missing or shadowed.
* **Committed plugin vs. teammates:** Committing `<project>/.agents/plugins/<name>/` into a shared repository causes Antigravity to attempt spawning `agentsview mcp` for every collaborator without `agentsview` installed. For a personal single-machine workflow, `.git/info/exclude` or leaving the folder untracked may avoid imposing errors on collaborators.
* **No comment headers in JSON:** Unlike [skills.go](file:///Users/brett/Documents/GitHub/agentsview/internal/skills/skills.go#L87-L95) (which embeds `# generated-by: agentsview <ver> hash:<sha256>` in Markdown frontmatter), JSON forbids comments and Antigravity silently discards unknown top-level keys in `plugin.json`.
* **Version churn trap:** Stamping the CLI build `version` (which defaults to `"dev"` locally and changes every release) into committed `plugin.json` causes pointless git diffs and non-semver strings. Pin an independent semver constant (and avoid drifting duplicate constants as seen between `MemoryPluginVersion = "0.1.1"` and [doctor_memory.go](file:///Users/brett/Documents/GitHub/agentsview/cmd/agentsview/doctor_memory.go#L23)'s `"0.1.0"`).
* **Codebase hygiene & invariants:**
  * Reuse git-root lookup via `go.kenn.io/kit/git/repo.Root` (with explicit `--dir` override and clear error or printed path rather than silently writing into an unexpected subdirectory or `$HOME`).
  * Preflight both `plugin.json` and `mcp_config.json` atomically before writing either, enforce non-symlink path confinement, and write git-committable `0o755`/`0o644` permissions (not `0o700`/`0o600`).
  * Do not call `config.Load()` (which mutates `config.toml`); use `config.LoadReadOnlyFor` only if checking local state.
  * Reuse `registerFormatFlags`, `outputFormat`, `cliValidationError` (exit 65), `sanitizeTerminal`, `encoding/json/v2`, and register any help-only parent in `skipCLISearchCommand` ([cli_search.go](file:///Users/brett/Documents/GitHub/agentsview/cmd/agentsview/cli_search.go#L54-L66)).
  * Document in existing [mcp.md](file:///Users/brett/Documents/GitHub/agentsview/docs/mcp.md#L182-L228) and [commands.md](file:///Users/brett/Documents/GitHub/agentsview/docs/commands.md#L2641-L2678); do not add a new top-level `docs/*.md` file.
  * Note that `agentsview mcp` startup probes `SupportsRecallQueries`, `SupportsFriction`, and `SupportsFileReferences` once at process launch, and `AGENTSVIEW_NO_DAEMON=1` blocks lazy daemon auto-start. Also, Antigravity CLI `.pb` transcripts default to summary mode without `ANTIGRAVITY_KEY` ([doctor.go](file:///Users/brett/Documents/GitHub/agentsview/cmd/agentsview/doctor.go#L44-L46)).

### 5. Inventive Contradictions, Transforms, Secondary Trade-offs & Ideal Final Result
1. **Namespace isolation vs. duplicate tools and conflicting guides:**
   * *Transform A (Segmentation):* Add a disjoint `--profile trace` profile in `internal/mcp` exposing only the ~19 trace/analytics/friction tools missing from `memory`. *Secondary trade-off:* expands profile matrix and depends on the global `memory` server for `search_content`/`get_messages`, splitting `routeInstructions` across two servers.
   * *Transform B (Blessing in Disguise):* Intentionally reuse `"agentsview"` as the workspace MCP server key so Antigravity's workspace-outranks-global rule upgrades the workspace to the 24-tool superset with one process and zero duplicate tools. *Secondary trade-off:* overrides custom global remote args (`--server`/`--pg`) in that workspace unless verified safe.
2. **Comment-free JSON purity vs. tamper-safe managed upgrades:**
   * *Transform (Preliminary Action):* Match parsed canonical JSON of `plugin.json` and `mcp_config.json` against the current template and a small list of prior known templates (extending `ownMCPEntry` in [agent_setup.go](file:///Users/brett/Documents/GitHub/agentsview/cmd/agentsview/agent_setup.go#L221-L244)) to recover `missing`/`current`/`stale`/`modified`/`foreign` classification with zero sidecar files or unofficial JSON keys, refusing overwrites atomically unless `--force` is passed. *Secondary trade-off:* maintaining a small table of prior templates if defaults change.
3. **Git-portable bare `"agentsview"` vs. GUI `PATH` and remote backend fidelity:**
   * *Transform (Beforehand Cushioning):* Keep bare `"command": "agentsview"` in committed JSON, but run a `LookPath` + `sameFile` preflight and check `AGENTSVIEW_MEMORY_SERVER` / `AGENTSVIEW_MEMORY_PG` / `AGENTSVIEW_NO_DAEMON` during generation and `--check` to surface misconfigurations immediately. *Secondary trade-off:* shell `PATH` can still differ from macOS `launchd` GUI `PATH`.
4. **Config-only minimalism vs. trace-review workflow guidance:**
   * *Transform (Inversion / Extraction):* Keep the workspace plugin strictly two JSON files, and serve trace-review workflow guidance from the `agentsview` binary itself (adding a trace-review guide to `fullSkills` in [skills.go](file:///Users/brett/Documents/GitHub/agentsview/internal/mcp/skills.go#L22-L30) and expanding `routeInstructions`, plus optional `suggestedPrompts` in `plugin.json`). *Secondary trade-off:* couples guide updates to `agentsview` binary releases and affects all full-profile MCP clients.

* **Ideal Final Result (IFR):** Opening an opted-in Antigravity workspace exposes full AgentsView trace-review tools with zero manual JSON authoring, zero duplicate tool ambiguity or archive split-brain, zero machine-local paths or CLI-version churn in git, and immediate local diagnostics when `PATH` or daemon configuration is broken.

## Goals vs. Non-Goals

* **In-Scope Goals:**
  * Provide an `agentsview` CLI command that generates (and safely validates/checks) a native Antigravity project plugin under `<project>/.agents/plugins/<name>/` containing only `plugin.json` and `mcp_config.json`.
  * Wire `mcp_config.json` to the full-profile stdio MCP server (`"command": "agentsview"`, `"args": ["mcp"]`) for full agent trace review (`get_tool_calls`, `get_session_overview`, `get_recent_edits`, `get_child_sessions`, `get_session_usage`, `get_activity_report`, `get_tool_usage`, `get_quality_signals`, `get_friction_digest`, `list_friction_patterns`, etc.).
  * Register under a distinct plugin `name` and MCP server key (rejecting `"agentsview"` and `"agentsview-memory"`) so it coexists with an existing global `agentsview` memory setup—unless re-evaluated in Step 3.
  * Keep generated files deterministic, schema-clean, and safe to commit to git (no absolute binary paths, no private URLs, no token-file paths, no CLI `"dev"` version churn).
  * Preserve backward compatibility with existing Claude Code and Codex `agent setup`, `skills`, `doctor memory`, and `plugins/agentsview-memory` flows without modifying `go.kenn.io/kit`.
* **Out-of-Scope Non-Goals:**
  * Bundled `skills/`, `rules/AGENTS.md`, `hooks.json` (`SessionStart`), or `agents/` subagents inside the generated project plugin.
  * Multi-teammate rollout ergonomics (`"disabled": true` defaults), Windows hook scripts, or Antigravity Agent Marketplace packaging.
  * Modifying `plugins/agentsview-memory` (Claude Code / Codex memory package) or upstream `go.kenn.io/kit` packages.
  * Adding a new top-level `docs/*.md` guide or wiring PostHog telemetry into the CLI command.

## Alternatives Weighed

* **Port `plugins/agentsview-memory` (`--profile memory`) to Antigravity:** Rejected by author because `--profile memory` exposes only 5 recall tools and omits tool-call payloads, file edits, subagent sessions, usage breakdowns, quality signals, and friction digests required for full trace review.
* **Bundle trace-review `skills/`, `rules/AGENTS.md`, and `hooks.json` (`SessionStart`) into the project plugin:** Rejected by author to keep the generated plugin config-only (`plugin.json` + `mcp_config.json`), avoiding cross-platform hook scripts, `SessionStart` stdout JSON changes, always-on rules-budget consumption, and markdown template drift.
* **Reuse `"agentsview"` as the workspace MCP server name to shadow the global memory server:** Initially rejected by author in favor of registering under a separate name so global memory config is not overridden; flagged by multiple Goldfish lenses for re-evaluation because `ProfileFull` is a strict superset of `ProfileMemory` and dual servers create duplicate tools, contradictory `agentsview_skills` instructions, and two stdio processes.
* **Multi-teammate rollout (`"disabled": true` in `plugin.json`) and global Antigravity `agent setup`:** Rejected by author to reduce initial scope to a single-machine personal workflow first while still keeping committed files portable.
* **Docs-only recipe in `docs/mcp.md` (or static copyable template under `plugins/`) with zero new Go CLI code:** Raised by `egm-zoom-out` because ~14 lines of static JSON have low dynamic complexity and permanent CLI maintenance cost; currently rejected by author's preference to configure projects via the `agentsview` command, pending confirmation of whether validation/check/preflight scope justifies the CLI surface.

## Key Decisions & Staging for Next Steps

### Settled So Far
* Full MCP profile (`agentsview mcp`, stdio) is required for trace review.
* Config-only native Antigravity plugin (`plugin.json` + `mcp_config.json` only; no skills, rules, hooks, or subagents).
* Generated files must be portable and safe to commit to git (`"command": "agentsview"`, `"args": ["mcp"]`, no local paths or secrets, independent semver `version`).
* Single-machine personal scope first; no changes to `go.kenn.io/kit` or `plugins/agentsview-memory`.

### Open Decisions to Resolve Before `/egm-draft`
1. **CLI justification & minimal verb set:** Confirm whether the CLI command should be built (vs. a docs recipe) and lock its exact placement (e.g., `agentsview agent ...` vs. `agentsview mcp ...`) and minimal operations (`install`/generate, `--check`/status, `--force`, optional `remove`, `--dir`, `--format`).
2. **Separate server name vs. workspace override (or `--profile trace`):** Decide whether to keep a distinct MCP server key (accepting duplicate tools, or adding `profile` to `internal/mcp/calllog.go` for observability), intentionally shadow `"agentsview"` at workspace scope, or introduce a disjoint `--profile trace` profile.
3. **Canonical identifiers & schema details:** Freeze exact default directory slug, `plugin.json` `"name"`, `mcp_config.json` server key, and pinned manifest `"version"` (plus whether `--name` is configurable).
4. **Trace-review guidance gap:** Decide whether v1 leaves `internal/mcp`'s `routeInstructions` / `fullSkills` untouched or adds trace-review routing/guides (and/or `suggestedPrompts` in `plugin.json`) so Antigravity discovers the ~19 non-memory tools under lazy MCP loading.
5. **Empirical Antigravity checks needed before implementation:** Verify (a) whether Antigravity forwards MCP `InitializeResult.Instructions` for lazy workspace servers, (b) whether Antigravity keys servers strictly by `mcp_config.json` key rather than `mcp.Implementation.Name` (`"agentsview"`), (c) exact `plugin.json` validation rules (`author` object vs. string, required fields), and (d) interaction between `<project>/.agents/plugins/<dir>/` and `<project>/.agents/plugins.json`.
