# Adapting AgentsView for Google Antigravity with EGM

This tutorial walks through adapting [`kenn-io/agentsview`](https://github.com/kenn-io/agentsview) for Google Antigravity—from cloning the upstream repository to running a working `agentsview` MCP server with full prompt rendering (inline quotes, `@` mentions, and `/` command chips)—using the full **Elephant-Goldfish Model (EGM)** workflow.

Every codebase path, symbol name, test command, and runtime gotcha in this guide comes from the real adaptation of `agentsview`. The workflow itself shows how to structure that work with EGM so architectural contracts (`EGM.md`) actually drive design, review, implementation, and maintenance instead of sitting unread on disk.

---

## Why Full EGM Utilization Matters (and How `EGM.md` Gets Used)

When you run `/egm-bootstrap` alone with `target_filename="EGM.md"`, the skill generates directory-level **Peanuts** (leaf package contracts) and **Hay** (parent/root blueprints). However, Antigravity does **not** automatically load `EGM.md` files into context—it auto-loads `AGENTS.md`, `GEMINI.md`, and `.agents/rules/`. Without wiring EGM's navigation and review loop into your workflow, subsequent sessions will ignore those contracts and grep raw source files from scratch.

Full EGM utilization closes that loop through three concrete mechanisms:

1. **Wire the Elephant context loader**: Create a project context skill (`.agents/skills/agentsview-elephant/SKILL.md`) paired with a concise workspace rule in `AGENTS.md` (or `.agents/rules/`) telling Antigravity to walk root `EGM.md` -> child `EGM.md` contracts -> `docs/designs/SITEMAP.md` before searching raw files.
2. **Link `EGM.md` contracts inside design specs for Goldfish review**: During `/egm-draft`, include relative Markdown links to the relevant `EGM.md` contracts in `docs/designs/<feature>.md`. When you run `/egm-review`, Step 1.3 automatically resolves every in-workspace relative link in the design doc and feeds those `EGM.md` files into `GoldfishContext` for Stages 5, 7, 8, and 9.
3. **Close each implementation cycle with `/egm-drift-report`**: After code lands, run `/egm-drift-report` against both `docs/designs/` and the modified directories' `EGM.md` contracts so contracts stay accurate for the next cycle.

> [!NOTE]
> **EGM pragmatism rule:** EGM is meant to catch architectural mistakes before you write multi-layer code—not slow down trivial edits. Use direct prompts for one-shot tasks (such as updating `README.md` or rebuilding a binary), and enter the full EGM design-and-review loop when a change spans multiple subsystems, schemas, or compatibility boundaries.

---

## Introduction: What Upstream Provides vs. What You Add

Upstream `kenn-io/agentsview` already ships a strong foundation:

- **Local SQLite + FTS5 archive** and background sync daemon.
- **Embedded Svelte web UI** served by the Go binary.
- **Initial Antigravity parser support** (protobuf decoding for Antigravity session `steps` and brain transcripts).
- **MCP server** (`agentsview mcp`) supporting both Stdio and Streamable HTTP (`mcp.NewStreamableHTTPHandler`).
- **First-party memory plugin** (`plugins/agentsview-memory/`) targeting Claude Code and Codex.

However, out of the box, upstream has several gaps when used inside Google Antigravity:

| Area | Upstream State | What You Add in This Tutorial |
| :--- | :--- | :--- |
| **EGM Contracts & Design Specs** | No EGM codebase map or design specs | 152 `EGM.md` Peanuts/Hay, `.agents/skills/agentsview-elephant/SKILL.md`, `AGENTS.md` pointer, `docs/designs/SITEMAP.md`, `antigravity-native-support.md`, `antigravity-prompt-rendering.md` |
| **Memory Plugin** | `.claude-plugin/plugin.json`, `.codex-plugin/plugin.json`, `.mcp.json`, nested `hooks/hooks.json` | Native root `plugin.json`, `mcp_config.json`, flat root `hooks.json` |
| **Hook Contract** | Empty stdout on `SessionStart` | JSON `{}` stdout from `session-start.sh` and `memory session-start --hook` |
| **CLI Setup & Skills** | Supports only `claude` and `codex` | `HarnessAgy` (`~/.gemini/config/skills` and `.agents/skills`), `agent setup --agent agy`, and `doctor memory` checks |
| **User Prompt Parsing** | `antigravityUserInputText` returns on the first non-empty text chunk, dropping quotes, `@` mentions, and trailing text | Full `items` reconstruction (`antigravityPromptBuilder`, `antigravityScopeItemText`), CLI metadata expansion, and `dataVersion` `209` -> `210` upgrade |
| **Frontend Rendering** | Plain Markdown rendering without prompt token chips | `.prompt-chip--command`, `.prompt-chip--mention`, and user blockquote styling |

### End-to-End Workflow

```mermaid
flowchart TD
  S1["Step 1: Clone, /egm-bootstrap (EGM.md)<br/>+ Wire Elephant Skill + Fork"] --> S2["Step 2: Cycle 1 Audit & Brainstorm<br/>(/agentsview-elephant + /agy-customizations + /egm-brainstorm)"]
  S2 --> S3["Step 3: Cycle 1 Spec & Goldfish Review<br/>(/egm-draft + /egm-review + /egm-resolve)"]
  S3 --> S4["Step 4: Implement Native Support, Install,<br/>Update README.md & /egm-drift-report"]
  S4 --> S5["Step 5: Live-Debug Prompt Truncation<br/>(Built-in Browser + Triage Multi-Layer Scope)"]
  S5 --> S6["Step 6: Cycle 2 EGM & 4-Layer Fix<br/>(/egm-brainstorm -> /egm-draft -> /egm-review -> Code & Drift)"]
  S6 --> S7["Step 7: Rebuild, Atomic Install<br/>& Refresh Stdio MCP Server (209 -> 210)"]
```

### Summary of Steps

| Step | Key Commands / Prompts | Main Artifacts Changed | Verification Checkpoint |
| :--- | :--- | :--- | :--- |
| **1** | `/egm-bootstrap` (`EGM.md`), wire `agentsview-elephant`, `gh` fork | 152 `EGM.md` contracts, `.agents/skills/agentsview-elephant/SKILL.md`, `AGENTS.md`, `docs/designs/SITEMAP.md` | `go test -tags fts5 ./docs ./internal/skills/...` passes; zero drift; clean rebase & push |
| **2** | `/agentsview-elephant`, `/agy-customizations` audit, `/egm-brainstorm` | Read-only interop report + `concepts_brief.md` | Staging trap, hook schema, and 7-lens Goldfish trade-offs captured |
| **3** | `/egm-draft`, `/egm-review docs/designs/antigravity-native-support.md`, `/egm-resolve` | `docs/designs/antigravity-native-support.md` + `SITEMAP.md` + review reports | Converged Goldfish review with linked `EGM.md` contracts in `GoldfishContext` |
| **4** | Implement spec, build/install, `README.md`, `/egm-drift-report` | `plugins/agentsview-memory/`, `internal/skills/`, `cmd/agentsview/` (20 files), `README.md`, updated `EGM.md` | `go vet`, unit tests, `agentsview agent setup --agent agy --check` (3x `ok`), `check_markdown_sources.py`, drift clean |
| **5** | Dogfood live session in built-in browser + inspect SQLite `steps` | Reproduction trace (`> quote`, `@README.md`) + root-cause diagnosis | Confirmed 4-layer blast radius requiring Cycle 2 EGM spec |
| **6** | `/egm-brainstorm`, `/egm-draft`, `/egm-review`, implement, `/egm-drift-report` | `docs/designs/antigravity-prompt-rendering.md`, `antigravity.go`, `antigravity_cli.go`, `db.go`, `markdown.ts`, `MessageContent.svelte`, updated `EGM.md` | Targeted Go parser/db/sync tests + `TZ=UTC` frontend tests + drift clean |
| **7** | Rebuild release binary + atomic `mv` + refresh `agentsview` MCP | Rebuilt `~/.local/bin/agentsview` (`dataVersion` `210`) + refreshed MCP | `get_memory_status`, `search_content`, `get_messages`, and web UI verified |

---

## Prerequisites

Before starting, confirm these tools and plugins are installed and ready on your machine:

- **`git`**: For cloning, managing `origin`/`upstream` remotes, and rebasing.
- **GitHub CLI (`gh`)**: Authenticated (`gh auth status`) so Antigravity can create your fork cleanly.
- **Go toolchain with CGO**: Go 1.27+ (or your repo's target Go version) with a C compiler (`clang`/`gcc`) so SQLite FTS5 (`-tags fts5`) compiles.
- **Node.js and `npm`**: Needed to install frontend dependencies and compile the Svelte bundle embedded into the Go binary.
- **Google Antigravity**: **Antigravity CLI (`agy`)**, **Antigravity App**, or **Antigravity for IDEs**, with access to the built-in `/agy-customizations` skill.
- **EGM Plugin (`egm`)**: Installed as a complete plugin bundle (not skills alone, because EGM skills read `agents/` and `resources/document_standards/` at runtime):
  - **Antigravity CLI**: `agy plugin install https://github.com/google/elephant-goldfish-model`
  - **Antigravity App / Antigravity for IDEs**: Run `/plugin` to install `https://github.com/google/elephant-goldfish-model`, or clone it and copy `plugin.json README.md LICENSE skills agents resources docs assets` into `~/.gemini/config/plugins/egm/`.

> [!IMPORTANT]
> **EGM harness and prefix rules in Antigravity:**
> - **Fresh-context subagents required:** Goldfish reviews (`/egm-brainstorm` and `/egm-review`) require `invoke_subagent`. This works in **Antigravity CLI**, **Antigravity App**, and **Antigravity for IDEs**, but is **not** supported in standalone Antigravity IDE.
> - **Command prefix in `agy` CLI:** Prefix EGM commands with `/egm:` in `agy` CLI (for example, `/egm:egm-bootstrap`, `/egm:egm-brainstorm`, `/egm:egm-draft`, `/egm:egm-review`, `/egm:egm-resolve`, `/egm:egm-drift-report`). Throughout this tutorial, short names like `/egm-brainstorm` refer to those commands.

> [!NOTE]
> Whenever you run `make build` or `go test` on a fresh `agentsview` checkout, remember that `internal/pricing/snapshot/litellm_snapshot.json.gz` and `.sqlite-include/sqlite3.h` are restored by `make pricing-snapshot` (or `go run ./internal/pricing/cmd/litellm-snapshot -restore`). You will see this prerequisite explicitly in Steps 4 and 6.

---

## Step 1: Clone, Bootstrap `EGM.md` Contracts, Wire the Elephant, and Fork

Start by cloning upstream `kenn-io/agentsview` locally and opening it in Antigravity:

```bash
git clone https://github.com/kenn-io/agentsview.git
cd agentsview
```

### 1.1 Generate `EGM.md` Contracts with `/egm-bootstrap`

Run `/egm-bootstrap` to build a bottom-up contract hierarchy across the Go backend, Svelte frontend, Tauri desktop wrapper, and `plugins/agentsview-memory/`:

```text
/egm-bootstrap
```

When prompted for `target_filename`, choose **`EGM.md`** so existing human-maintained `README.md` files stay untouched.

- **Peanuts (leaf component contracts)** document each code directory's `Overview`, `Interface`, `Invariants`, `Side Effects`, and `Verification`.
- **Hay (parent/root blueprints)** roll up child boundaries and system-wide invariants into intermediate and root `EGM.md` indexes.

In the reference trace, `/egm-bootstrap` generated **152 `EGM.md` contracts** across the root, `cmd/`, `internal/`, `frontend/`, `desktop/`, and `plugins/` while excluding `docs/`, `frontend/src/lib/api/generated/*`, generated assets, and test-only directories.

Verify the Go docs and plugin artifact tests first so you confirm `EGM.md` files inside `plugins/agentsview-memory/` do not break embedded asset checks:

```bash
make pricing-snapshot
go test -tags fts5 -v ./docs ./internal/skills/...
```

Confirm both `TestPublicEmbedsEveryTopLevelGuide` and `TestMemoryPluginGeneratedArtifactsAreCurrent` pass.

Next, run the post-bootstrap drift audit (which checks every generated contract against live source; in the reference trace it flagged **63 discrepancy findings across 38 contracts**), and instruct Antigravity to fix them:

```text
please fix
```

Wait until parallel fixers and re-audits reach zero drift across all 152 contracts.

### 1.2 Wire the Elephant so `EGM.md` Is Actually Read

This is the step that turns `EGM.md` files from passive documentation into active agent memory. Create two lightweight artifacts recommended by EGM's setup guide:

1. **Create a project context skill** at `.agents/skills/agentsview-elephant/SKILL.md`:

```markdown
---
name: agentsview-elephant
description: Load the AgentsView EGM architectural map, subsystem contracts, and active design specs before exploring or modifying code.
---

# AgentsView Elephant Context

1. Start at root [EGM.md](../../../EGM.md) to orient across Go (`cmd/`, `internal/`), Svelte (`frontend/`), Tauri (`desktop/`), and `plugins/agentsview-memory/`.
2. Before grepping raw source in any subsystem, read that directory's `EGM.md` contract for its `Interface`, `Invariants`, `Side Effects`, and `Verification` command.
3. Check [docs/designs/SITEMAP.md](../../../docs/designs/SITEMAP.md) for prior design decisions and active specs.
4. When implementing a design spec, link affected `EGM.md` files in the spec and reconcile them with `/egm-drift-report` before committing.
```

2. **Add a workspace rule pointer** in `AGENTS.md` (or `.agents/rules/egm-contracts.md`) so every new Antigravity session auto-loads the habit:

```markdown
## EGM Contract Navigation
- Read `/agentsview-elephant` (or start from `EGM.md` and the target directory's `EGM.md`) before searching raw source files.
- After modifying public symbols, flags, schemas, or invariants, update the corresponding `EGM.md` contracts and run `/egm-drift-report`.
```

3. **Initialize the design directory index** at `docs/designs/SITEMAP.md`:

```markdown
# AgentsView Design Sitemap

| Design | Date | Author | Components | Description |
| :--- | :--- | :--- | :--- | :--- |
```

### 1.3 Commit, Fork, and Reparent Remotes

Commit the clean `EGM.md` baseline, `.agents/skills/agentsview-elephant/SKILL.md`, `AGENTS.md` pointer, and `docs/designs/SITEMAP.md`, then fork upstream and reparent your git remotes:

```text
Commit these EGM contracts and Elephant setup files, then use `gh` to create a fork of this repo in github.com/<your-user>, reparent origin to my fork and upstream to kenn-io/agentsview, and push.
```

> [!WARNING]
> **Real-world rebase gotcha:** If `kenn-io/agentsview` received new commits between your initial `git clone` and the moment `gh` creates your fork, `git push -u origin main` will fail with a `non-fast-forward` error because your new `origin/main` already contains that newer upstream commit.
>
> Rebase cleanly onto `origin/main` before pushing:
> ```bash
> git rebase origin/main
> git push -u origin main
> ```
> Verify with `git remote -v` (`origin` -> your fork, `upstream` -> `https://github.com/kenn-io/agentsview.git`) and `git status -sb` (`## main...origin/main`).

---

## Step 2: Interoperability Audit and EGM Brainstorming (Cycle 1 — Native Antigravity Support)

With your Elephant context wired, tackle the first major goal—making `agentsview` natively installable and usable inside Antigravity—by auditing interoperability first and then brainstorming the architecture through Goldfish lenses.

### 2.1 Audit Interoperability via `/agentsview-elephant` and `/agy-customizations`

Start by explicitly loading your Elephant context skill alongside Antigravity's built-in customization spec so the audit reads the `EGM.md` contracts for the plugin, skills, and CLI layers (`EGM.md`, `plugins/agentsview-memory/EGM.md`, `plugins/agentsview-memory/scripts/EGM.md`, `internal/skills/EGM.md`, and `cmd/agentsview/EGM.md`):

```text
Use /agentsview-elephant to orient via the relevant EGM.md contracts, then perform a read-only review of this codebase for interoperability with /agy-customizations.
```

Running a read-only audit surfaces subtle coupling rules before you break existing Claude Code or Codex support:

| Area | Status | Key Findings |
| :--- | :--- | :--- |
| **Workspace Rules** (`AGENTS.md`, `frontend/AGENTS.md`) | Compatible | Both files are well under Antigravity's `24,000`-byte per-file limit (`CLAUDE.md` symlink deduplicated). Note: Antigravity walks **up** from CWD, so `frontend/AGENTS.md` is not auto-loaded from repo root unless linked. |
| **Workspace Skills** (`.agents/skills/`) | Compatible (minor caveats) | `testing-without-tautologies` and `localization-paraglide` load cleanly; `sync-harness-icons/SKILL.md` references a Claude-only slash command (`kenn:commit-push-pr`). |
| **MCP Server** (`agentsview mcp`, `internal/mcp/server.go`) | Compatible | `ServeStdio` and `ServeHTTP` (`mcp.NewStreamableHTTPHandler`) both match Antigravity's supported transports. **Stdio** is the cleanest choice because Antigravity's `mcp_config.json` does not document custom HTTP auth headers for remote `url` entries. |
| **Memory Plugin** (`plugins/agentsview-memory/`) | Incompatible natively | Uses `.claude-plugin/plugin.json`, `.codex-plugin/plugin.json`, `.mcp.json` (with Codex's `env_vars` array), and `hooks/hooks.json`—missing Antigravity's root `plugin.json`, `mcp_config.json`, and root `hooks.json`. |
| **Lifecycle Hooks** (`session-start.sh`, `memory session-start --hook`) | Incompatible | Uses Claude's nested `{ "hooks": { "SessionStart": [{ "matcher": ..., "hooks": [...] }] } }` schema and writes nothing to stdout. `cmd/agentsview/memory_parent.go` only parses Claude/Codex ancestry, though it fails open safely. |
| **CLI Setup & Doctor** (`agent setup`, `skills install`, `doctor memory`) | Partial / Missing AGY | Targets only Claude Code and Codex; misses `~/.gemini/config/skills/`, `~/.gemini/config/mcp_config.json`, and `~/.gemini/config/hooks.json`. |

> [!WARNING]
> **The `plugin.json` Staging Trap:** Without a root `plugin.json`, `agy plugin install` treats a directory as a Claude Code extension and runs staging (which converts `hooks/hooks.json` automatically). However, direct discovery (`~/.gemini/config/plugins/`, `.agents/plugins/`, or `plugins.json`) ignores it. Conversely, **adding a native root `plugin.json` disables extension staging**, meaning Antigravity strictly expects root `plugin.json`, root `mcp_config.json`, and flat root `hooks.json` to all exist together. Never add `plugin.json` without the other two!

Keep these Antigravity schema rules in mind as requirements for your brainstorm:

1. **MCP Config (`mcp_config.json` vs. `.mcp.json`)**:
   - Native Antigravity plugins read `<plugin_dir>/mcp_config.json` (not `.mcp.json`).
   - Do not copy Codex's `"env_vars": [...]` passthrough array into `mcp_config.json`; Antigravity expects `"command"`, `"args"`, and `"env"` (a key-value object) for stdio servers.
2. **Hooks Schema (`hooks.json`) and Stdout Contract**:
   - Native Antigravity plugins read `<plugin_dir>/hooks.json` (not `hooks/hooks.json`).
   - Top-level keys are named hook groups (`{ "agentsview-memory": { "SessionStart": [...] } }`) rather than `{ "hooks": { ... } }`.
   - `SessionStart` in Antigravity is a **flat array of handler objects** (only `PreToolUse` and `PostToolUse` use `{ matcher, hooks }`).
   - Antigravity hooks **must emit a JSON object on stdout** (such as `{}`) on both success and fail-open exits; empty stdout fails the hook contract.

### 2.2 Stress-Test the Integration Plan with `/egm-brainstorm`

Instead of immediately telling Antigravity "make this usable from Antigravity", enter EGM's ideation loop in the same Elephant session:

```text
/egm-brainstorm Add native Google Antigravity plugin, skills, agent setup, and doctor memory support to agentsview based on our /agy-customizations audit and EGM.md contracts, without breaking Claude Code or Codex.
```

How `/egm-brainstorm` executes:

1. **Multi-turn open-ended clarification**: Antigravity asks targeted plain-text questions one turn at a time (without rushing to subagents or multiple-choice gates) to lock down constraints—such as preserving `.claude-plugin/` and `.codex-plugin/` side-by-side, targeting `~/.gemini/config/`, and supporting `--agent agy` with `antigravity` as an alias.
2. **Readiness Checkpoint Gate**: Once the problem statement is sharp, Antigravity presents a 2–3 sentence working hypothesis and asks you to select **`Review with Goldfishes`** (or refine further in chat).
3. **Parallel 7-Lens Goldfish Swarm**: `egm-synthesizer` dispatches seven fresh-context reviewers (`egm-design`, `egm-codebase-details`, `egm-zoom-out`, `egm-comprehension`, `egm-implementation-readiness`, `egm-structural`, and `egm-inventive-catalyst`) and writes `concepts_brief.md` with `Overview`, `Analysis`, `Goals vs. Non-Goals`, `Alternatives Weighed`, and `Key Decisions & Staging for Next Steps`.

On `agentsview`, those Goldfish lenses catch critical constraints early:

- **Migration & Backward Compatibility**: Preserving Claude/Codex manifests and JSON hook behavior (avoiding `{}` stdout regressions for non-Antigravity callers if shared, or ensuring Claude/Codex hooks tolerate `{}`), and **preserving all unrelated keys and existing MCP servers** when editing `~/.gemini/config/mcp_config.json`.
- **Contrarian / YAGNI**: Using stdio MCP (`agentsview mcp --profile memory`) rather than adding HTTP header config machinery, and reusing `go.kenn.io/kit/agenthook` (`agenthook.AgentAgy`) rather than hand-rolling `~/.gemini/config/hooks.json` serialization.
- **UX & Developer Ergonomics**: Making `agentsview agent setup --agent agy` idempotent with `--check`, `--force`, `--mcp=false`, and `--print`, and teaching `agentsview doctor memory` to surface duplicate standalone skills and conflicting hooks.

Iterate on any Goldfish objections in `concepts_brief.md`, then at the Step 4 handoff gate choose **`Proceed to egm-draft`**.

---

## Step 3: Draft and Goldfish-Review the Native Support Design (`docs/designs/antigravity-native-support.md`)

### 3.1 Draft the Specification Section-by-Section with `/egm-draft`

Run `/egm-draft` (design-only mode—no production code is edited here):

```text
/egm-draft
```

`/egm-draft` ingests `concepts_brief.md` as its Priority 1 intake and drafts `design_draft.md` one section at a time, pausing for your single-select approval after each section:

1. **Overview, The Problem, Goals, Non-Goals, and Critical User Journeys (CUJs)**.
2. **Technical Plan (Architecture)**—explicitly covering the four coordinated layers (native plugin manifests & `{}` stdout, `HarnessAgy` skills target, `agent setup --agent agy`, and `doctor memory` checks).
3. **Alternatives Considered**—recording rejected options from `concepts_brief.md` (for example, Streamable HTTP MCP vs. Stdio MCP, or staging-only `.claude-plugin/` without root `plugin.json`).
4. **Detailed Implementation Plan**—enumerating every file to `Create` or `Modify` across `plugins/agentsview-memory/`, `internal/skills/`, `cmd/agentsview/`, tests, and docs, **with relative Markdown links back to the governing `EGM.md` contracts**:
   - `[plugins/agentsview-memory/EGM.md](../../plugins/agentsview-memory/EGM.md)`
   - `[plugins/agentsview-memory/scripts/EGM.md](../../plugins/agentsview-memory/scripts/EGM.md)`
   - `[internal/skills/EGM.md](../../internal/skills/EGM.md)`
   - `[cmd/agentsview/EGM.md](../../cmd/agentsview/EGM.md)`

At Step 6 of `/egm-draft`, Antigravity reconciles any contradictions or new architectural additions against `concepts_brief.md`, saves the spec to **`docs/designs/antigravity-native-support.md`**, and registers it in **`docs/designs/SITEMAP.md`**.

### 3.2 Run the 5-Stage Goldfish Review with `/egm-review`

Now feed the finalized spec through fresh, zero-context Goldfish reviewers:

```text
/egm-review docs/designs/antigravity-native-support.md
```

Why linking `EGM.md` inside your design doc pays off here: during `/egm-review` Step 1.3, Antigravity automatically resolves every relative in-workspace link in `TargetFile`—meaning **`plugins/agentsview-memory/EGM.md`, `plugins/agentsview-memory/scripts/EGM.md`, `internal/skills/EGM.md`, and `cmd/agentsview/EGM.md` are automatically loaded into `GoldfishContext`** (and you can also append root `EGM.md` when prompted for optional `GoldfishContext`).

`/egm-review` splits the document at `## Detailed Implementation Plan` (`FeatureRange` vs. `DetailedRange`) and executes five stages:

1. **Stage 5 — Initial Zoom Out (`egm-zoom-out` + `egm-inventive-catalyst`)** -> `zoom_out_report.md`: Checks high-altitude simplicity and reuse against `GoldfishContext`.
2. **Stage 6 — Comprehension Test (`egm-comprehension`, document alone)** -> `comprehension_report.md`: Reads the spec with zero codebase files to catch unstated assumptions (for example, explaining the `plugin.json` staging trap directly inside the spec so a fresh implementer understands why all three root manifests must ship together).
3. **Stage 7 — Critic Review (`egm-design`, `egm-structural`, `egm-style` + `GoldfishContext`)** -> `critic_report.md`: Audits architecture, NFRs, and `feature-spec-standard`.
4. **Stage 8 — Intermediate Zoom Out (`egm-zoom-out` + `GoldfishContext`)** -> `intermediate_zoom_out_report.md`: Confirms Stage 6/7 mitigations didn't introduce bloat.
5. **Stage 9 — Implementation Readiness Test (`egm-implementation-readiness`, `egm-codebase-details`, `egm-style` + `GoldfishContext`)** -> `implementation_readiness_report.md`: `egm-codebase-details` cross-checks every cited file, symbol, flag, and invariant against the linked `EGM.md` contracts and live Go/shell source.

At Stages 7 and 9, select **`Resolve findings with agent`** to invoke **`/egm-resolve`** in your Elephant session. `/egm-resolve` classifies every finding as `PROPOSE FIX`, `CONTEST` (citing checkable file/symbol evidence), `ESCALATE`, or `DECLINE`, writes `goldfish_review_report.md`, and applies approved fixes (`auto accept` or `interactive breakdown`) until the review converges.

---

## Step 4: Implement Native Support, Install, Document Fork, and Close the Drift Loop

### 4.1 Implement from the Approved Design Spec

Once `/egm-review` converges, instruct Antigravity to execute the approved plan:

```text
Implement docs/designs/antigravity-native-support.md. Keep all existing Claude Code and Codex behavior intact.
```

Because every file, symbol, and verification command was vetted in Stage 9, implementation proceeds cleanly across roughly 20 files in four coordinated layers:

1. **Native Antigravity Plugin Manifests & JSON Hook Output (`plugins/agentsview-memory/`)**:
   - Add **`plugin.json`** (native manifest with `name`, `author`, `homepage`, `repository`).
   - Add **`mcp_config.json`** configuring `mcpServers.agentsview` over stdio (`agentsview mcp --profile memory`).
   - Add root **`hooks.json`** using Antigravity's native schema: top-level `"agentsview-memory"` key with a flat `SessionStart` array invoking `./scripts/session-start.sh`.
   - Update **`scripts/session-start.sh`** and **`cmd/agentsview/memory.go`** (`memory session-start --hook`) so hook mode always writes `{}` to stdout—even when `agentsview` is missing or fails open—while keeping diagnostics on stderr.
   - Update `reportMemoryPluginConflicts` in **`cmd/agentsview/memory.go`** to warn if a standalone Antigravity `SessionStart` hook is configured via `go.kenn.io/kit/agenthook` (`agenthook.AgentAgy`).

2. **Antigravity Skills Harness (`internal/skills/skills.go`, `cmd/agentsview/skills.go`)**:
   - In **`internal/skills/skills.go`**, add `HarnessAgy` targeting `~/.gemini/config/skills` and expose `ProjectHarnesses()` so `--project` maps `agy` to `.agents/skills/`.
   - In **`cmd/agentsview/skills.go`**, wire `--harness agy` (with `antigravity` accepted as an alias) into `skills install` and `skills list`, and print the `agentsview agent setup` hint when `agy` is on `PATH` without an `agentsview` entry in `~/.gemini/config/mcp_config.json`.

3. **`agentsview agent setup --agent agy` (`cmd/agentsview/agent_setup_agy.go`, `cmd/agentsview/agent_setup.go`)**:
   - Add **`cmd/agentsview/agent_setup_agy.go`** and wire `"agy"` (normalizing `--agent antigravity` to `agy`) in **`cmd/agentsview/agent_setup.go`**.
   - Manage Antigravity's three global configuration files idempotently:
     1. `~/.gemini/config/skills/` — installs `agentsview-finding-history` skill.
     2. `~/.gemini/config/hooks.json` — installs the `SessionStart` hook via `agenthook.AgentAgy`.
     3. `~/.gemini/config/mcp_config.json` — adds `mcpServers.agentsview` (`agentsview mcp --profile memory`) while **preserving all unrelated keys and existing MCP servers**.
   - Support `--check` (status inspection without writes), `--force`, `--mcp=false`, and `--print`.

4. **Diagnostics, Tests, and Documentation**:
   - Update **`cmd/agentsview/doctor_memory.go`** (`inspectDoctorMemoryPluginMCP` and `inspectDoctorMemoryPluginHook`) to validate `plugin.json`, `mcp_config.json`, and root `hooks.json` alongside Claude/Codex manifests, and check `~/.gemini/config/skills/` for duplicate standalone skills.
   - Update and add unit tests across `internal/skills/plugin_package_test.go`, `internal/skills/skills_test.go`, `cmd/agentsview/memory_test.go`, `cmd/agentsview/skills_test.go`, `cmd/agentsview/agent_setup_test.go`, and `cmd/agentsview/doctor_memory_test.go`.
   - Document Antigravity support in `plugins/agentsview-memory/README.md`, `docs/mcp.md`, `docs/commands.md`, and `docs/semantic-search.md`.

### 4.2 Verify Go Packages and Tests

Restore the gitignored pricing snapshot and SQLite header prerequisites, then run `fmt`, `vet`, and focused tests:

```bash
make pricing-snapshot
go fmt ./internal/skills/... ./cmd/agentsview/...
go vet -tags fts5 ./internal/skills/... ./cmd/agentsview/...
go test -tags fts5 -count=1 ./internal/skills/...
go test -tags fts5 ./cmd/agentsview -run 'Test(AgentSetup|AgentsviewCommand|DoctorMemory|Memory|Skills)'
```

> [!NOTE]
> If you run the `cmd/agentsview` test suite inside a restricted sandbox, loopback `httptest` listeners and home-directory checks may require running outside the sandbox.

### 4.3 Build the Release Binary, Install, and Configure Antigravity MCP

Prebuilt upstream installers pull `kenn-io/agentsview` releases, which lack your fork's Antigravity changes. Build the embedded Svelte frontend + `CGO_ENABLED=1 -tags fts5` binary and swap it atomically into `~/.local/bin/agentsview` (especially if an older version is already running):

```bash
# 1. Install frontend deps and build the Svelte bundle
npm --prefix frontend ci
npm --prefix frontend run build

# 2. Stage frontend/dist into internal/web/dist (preserving .keep)
rm -rf internal/web/dist/*
cp -R frontend/dist/* internal/web/dist/
touch internal/web/dist/.keep

# 3. Restore pricing snapshot & SQLite header prerequisites
make pricing-snapshot

# 4. Build the release binary (matching the Makefile build-release target)
CGO_ENABLED=1 go build -tags fts5 -trimpath -ldflags "-s -w" -o ./agentsview ./cmd/agentsview

# 5. Atomically install to ~/.local/bin/agentsview
mkdir -p ~/.local/bin
cp ./agentsview ~/.local/bin/agentsview.tmp
chmod 755 ~/.local/bin/agentsview.tmp
mv ~/.local/bin/agentsview.tmp ~/.local/bin/agentsview
```

Confirm the installed version and wire Antigravity's global config:

```bash
~/.local/bin/agentsview version
~/.local/bin/agentsview agent setup --agent agy
~/.local/bin/agentsview agent setup --agent agy --check
```

Expected output:

```text
Antigravity CLI  skill           ok
Antigravity CLI  hooks           ok  1 hook in ~/.gemini/config/hooks.json
Antigravity CLI  mcp agentsview  ok
```

Start a **new Antigravity session** (or reload MCP servers) so Antigravity picks up `~/.gemini/config/`:

1. **Automatic recall in plain English**: Because `agentsview-finding-history` is installed in `~/.gemini/config/skills/`, Antigravity automatically invokes it when past session context helps—or you can invoke `/agentsview-finding-history` explicitly.
2. **Memory-profile MCP tools** (`agentsview mcp --profile memory`):
   - `search_content` — hybrid/keyword, substring, regex, or exchange-scoped search across archived sessions.
   - `get_messages` — reads transcript slices around matching ordinals.
   - `get_compaction_summaries` — reads compaction summaries.
   - `get_memory_status` — reports archive backend, lexical/semantic readiness, and server version.
   - `agentsview_skills` — serves bundled read-only recall guides.
3. **Optional upgrades**:
   - **Full MCP toolset** (analytics, usage/cost breakdowns, recent file edits, friction digests): change `"args": ["mcp", "--profile", "memory"]` to `"args": ["mcp"]` in `~/.gemini/config/mcp_config.json`.
   - **Semantic / hybrid search**: run `agentsview index embeddings build` or turn on Embeddings in the AgentsView web UI Settings.
   - **Health checks**: run `/hooks` inside `agy`, inspect **Additional Options (`...`) -> MCP Servers** in the UI, or run `agentsview doctor memory` in your terminal.

### 4.4 Document Fork Support in `README.md` (Lightweight Direct Edit)

Per EGM's pragmatism guidance, updating `README.md` does not need another design doc—prompt Antigravity directly:

```text
Please update @README.md . Please note that this fork includes support for Google Antigravity
```

Verify four places are updated in `README.md`: the top-level fork note (directing users to `make build` / `make install`), the conversation memory bullet, the Supported Agents table (`Antigravity` row), and the `### Google Antigravity: conversation memory and plugin` section. Check Markdown link sources with:

```bash
python3 docs/scripts/check_markdown_sources.py
```

### 4.5 Close the EGM Contract Loop with `/egm-drift-report`

Before committing Cycle 1, ensure both `docs/designs/antigravity-native-support.md` and the touched `EGM.md` contracts match the code you actually shipped:

```text
/egm-drift-report Check docs/designs/antigravity-native-support.md and the EGM.md contracts in root, plugins/agentsview-memory/, plugins/agentsview-memory/scripts/, internal/skills/, and cmd/agentsview/ against the live source code.
```

`/egm-drift-report` writes `{YYYY-MM-DD}_DRIFT_REPORT.md` listing only real divergences. Update the affected `EGM.md` contracts (adding `HarnessAgy`, `agent_setup_agy.go`, native manifest files, and `{}` hook stdout invariants) and record any implementation deviations in `docs/designs/antigravity-native-support.md`.

Now commit and push Cycle 1 (`d358623d0` + `c094702d4` + contract updates).

---

## Step 5: Live-Debug Prompt Truncation and Decide When to Trigger a Second EGM Cycle

With `agentsview` running and recording your Antigravity sessions, opening your own live conversations in the web UI (`http://127.0.0.1:8080`) exposes a prompt-truncation bug whenever a user prompt includes an inline quote (`> ...`) or `@` file mention.

### 5.1 Reproduce the Bug Live ("Dogfooding" the Session)

Start a session inside `agentsview` and send:

```text
There is a bug with prompts that contain quotes. How do you want to debug it?
```

When Antigravity asks which symptom you're seeing, reply with an inline quote from its own response:

```text
So, if I take a quote from your response, say

> which part of AgentsView is failing

The web app will not show it, and neither will prompts that are extracted from a session.
```

Then ask Antigravity to open the **current** session in its built-in browser alongside a live `@README.md` mention:

```text
Please open your internal browser on http://127.0.0.1:8080/sessions/antigravity/<your-session-id> so you can debug using this conversation.
```

Follow up with:

```text
How are / commands and @ file references rendered currently?
```

```text
I'd like some syntax highlighting or chip rendering. I'm more interested in not dropping content. =)
```

```text
And a file reference for @README.md debugging purposes
```

### 5.2 Root Cause via `agentsview-elephant` and Live SQLite Inspection

Because `AGENTS.md` points Antigravity to `/agentsview-elephant`, diagnosis starts from `internal/parser/EGM.md`, `internal/db/EGM.md`, `frontend/src/lib/utils/EGM.md`, and `frontend/src/lib/components/content/EGM.md` instead of blind repo-wide greps.

Inspecting Antigravity's SQLite `steps` table (`CortexStepUserInput`, field `19`) reveals that a prompt is stored as `repeated TextOrScopeItem` (`items`, field `3`) alongside a fallback `user_response` (field `2`, holding only placeholders like `@[Quote]` or `@[path/to/file]`).

An inline quote splits `items` into three entries:

1. `items[0].text` (`1`): `"So, if I take a quote from your response, say "`
2. `items[1].item.text_block` (`2 -> 11`, `TextBlock`): `content` (`1`) + `label` (`3`, or `file_line_range` at `2`)
3. `items[2].text` (`1`): `" \n\nThe web app will not show it, and neither will prompts that are extracted from a session."`

In `internal/parser/antigravity.go`, `antigravityUserInputText` had two bugs:

- It **returned immediately on the first non-empty `text` chunk** (a workaround originally added to skip trailing `<runtime_info>` metadata), dropping the quote, any `@` mentions, and all trailing user text.
- Among `ContextScopeItem` variants, it **only decoded `slash_command` (`27`)**, ignoring files, directories, line ranges, code contexts, links, conversations, terminals, rules, recipes, MCP prompts, and plugins.

### 5.3 The EGM Threshold Check

Why start Step 5 with normal debugging rather than `/egm-brainstorm`? Because a single-function bug fix doesn't need a design document.

However, once root-cause analysis shows the fix spans **four coupled layers**—protobuf decoding (`antigravity.go`), CLI `<ADDITIONAL_METADATA>` + JSON trajectory sidecars (`antigravity_cli.go`), a scoped SQLite `dataVersion` `209` -> `210` archive migration (`db.go`, `data_version_scope.go`, corpus digest fixtures), and inline Markdown tokenization in the Svelte frontend (`markdown.ts`, `MessageContent.svelte`)—you cross the EGM threshold. Stop before editing code and run a second EGM cycle.

---

## Step 6: Second EGM Cycle — Full Prompt Rendering (`docs/designs/antigravity-prompt-rendering.md`)

### 6.1 Brainstorm Edge Cases and Migration Risk (`/egm-brainstorm`)

Start `/egm-brainstorm` anchored on your Step 5 diagnosis:

```text
/egm-brainstorm Fix Antigravity prompt truncation across protobuf steps, CLI metadata, and JSON sidecars; upgrade cached Antigravity archives safely; and render /commands, @mentions, and quotes in the web UI.
```

In this cycle, the 7 Goldfish lenses pay for themselves immediately:

- **Migration & Backward Compatibility**:
  - Rejects bumping `dataVersion` globally (which would needlessly reparse every Claude Code, Codex, and Cursor session) in favor of scoping `209` -> `210` strictly to `AgentAntigravity` and `AgentAntigravityCLI` in `internal/db/data_version_scope.go`.
  - Identifies **version skew between the upgraded `agentsview` daemon and Antigravity's long-lived stdio MCP subprocess** (`client data version 209 vs. daemon data version 210`), putting the MCP refresh procedure directly into the rollout plan.
- **UX & Developer Ergonomics + Contrarian / YAGNI**:
  - Uses opt-in inline tokenization (`highlightPromptTokens`) inside existing `markdown.ts` rather than inventing a bespoke non-Markdown renderer—requiring explicit exclusion rules so emails (`user@example.com`), multi-segment paths (`/Users/alice/repo`), URLs, and fenced code blocks never turn into chips.
- **Codebase Details & SRE Debuggability**:
  - Requires synthetic `.db` corpus fixtures under `internal/parser/testdata/data-version-corpus/{antigravity,antigravity-cli}/conversations/` and digest verification (`TestParsedOutputMatchesDataVersion`).

### 6.2 Draft and Goldfish-Review `docs/designs/antigravity-prompt-rendering.md`

Run `/egm-draft`, linking the governing contracts in the Detailed Implementation Plan:

- `[internal/parser/EGM.md](../../internal/parser/EGM.md)`
- `[internal/db/EGM.md](../../internal/db/EGM.md)`
- `[frontend/src/lib/utils/EGM.md](../../frontend/src/lib/utils/EGM.md)`
- `[frontend/src/lib/components/content/EGM.md](../../frontend/src/lib/components/content/EGM.md)`

Save the finalized document to **`docs/designs/antigravity-prompt-rendering.md`** and register it in **`docs/designs/SITEMAP.md`**.

Then run:

```text
/egm-review docs/designs/antigravity-prompt-rendering.md
```

Because those four `EGM.md` contracts are linked in the spec, `/egm-review` automatically pulls them into `GoldfishContext`. In Stage 9, `egm-codebase-details` validates the exact `data_version_scope.go` invariants, `TestParsedOutputMatchesDataVersion` corpus digest expectations, and `markdown.ts` tokenizer boundaries before `/egm-resolve` finalizes the spec.

### 6.3 Implement the Four-Layer Fix from the Approved Spec

Instruct Antigravity to implement `docs/designs/antigravity-prompt-rendering.md`:

1. **Protobuf Prompt Reconstruction (`internal/parser/antigravity.go`)**:
   - Replace the early return in `antigravityUserInputText` with `antigravityPromptBuilder`, walking **every** entry in `user_input.items` in order while explicitly skipping trailing `<runtime_info>` harness wrappers.
   - Add `antigravityScopeItemText` to decode `ContextScopeItem` variants:
     - `text_block` -> Markdown blockquote (`> ...`, prefixed with `> @path:start-end` when `file_line_range` is present)
     - `file` / `directory` -> `@relative-path` (or decoded `file://` URI)
     - `file_line_range`, `code_context`, `link`, `conversation`, `terminal`, `rule`, `recipe`, `mcp_prompt`, `slash_command`, and `plugin`.

2. **Brain Transcript & JSON Trajectory Sidecars (`internal/parser/antigravity_cli.go`)**:
   - Update `extractAntigravityCLIUserRequest` (`expandAntigravityMetadataMentions`) to expand `@[Label] is a [Text Block]:` into Markdown blockquotes and `@[Label] is a [File]` / `[Directory]:` into `@Label` when present in `<ADDITIONAL_METADATA>`.
   - Add `Items []agyTextOrScopeItem` support to `agyUserInput` and `agyUserInputText` for JSON trajectory sidecars.

3. **Scoped Archive Upgrade (`internal/db/db.go`, `internal/db/data_version_scope.go`)**:
   - Bump `dataVersion` from `209` to `210`, scoped strictly to `AgentAntigravity` and `AgentAntigravityCLI` in `data_version_scope.go` so existing Antigravity sessions reparse in place without forcing unrelated agents to reparse.
   - Add synthetic `.db` corpus fixtures under `internal/parser/testdata/data-version-corpus/{antigravity,antigravity-cli}/conversations/`, record the pre-change (`209`) and updated (`210`) digests for `TestParsedOutputMatchesDataVersion`, and document the schema in `docs/internal/session-format-sources.md`.

4. **Frontend Prompt Chips & Quote Styling (`frontend/src/lib/utils/markdown.ts`, `frontend/src/lib/components/content/MessageContent.svelte`)**:
   - Add opt-in `highlightPromptTokens` inline tokenization in `markdown.ts` rendering `.prompt-chip--command` for `/command` tokens and `.prompt-chip--mention` for `@mention` / `@[Quote]` tokens while ignoring emails, multi-segment paths, URLs, and code blocks.
   - Enable `highlightPromptTokens: isUser` and add chip + user blockquote styles in `MessageContent.svelte`.

### 6.4 Verify Parser, Scoped Upgrade, and Frontend Tests

Run the targeted Go and frontend verification suites:

```bash
make pricing-snapshot
make vet
go test -count=1 -tags fts5 ./internal/parser -run 'TestDecodeAntigravity|TestAntigravity|TestParsedOutputMatchesDataVersion|TestDataVersionDigestGuidance'
go test -count=1 -tags fts5 ./internal/db -run 'TestValidateDataVersionScopes|TestDataVersion'
go test -count=1 -tags fts5 ./internal/sync -run 'TestAntigravity'

npm --prefix frontend run check
npm --prefix frontend run check:vp
TZ=UTC npm --prefix frontend run test -- src/lib/utils/markdown.test.ts src/lib/components/content/
```

> [!TIP]
> **Timezone gotcha in frontend tests:** Outside `UTC` (for example `+11:00`), date-boundary tests in `frontend` can fail locally. Prefix frontend Vitest runs with `TZ=UTC` so date-formatted assertions stay deterministic.

### 6.5 Close Cycle 2 with `/egm-drift-report` and Commit

Run `/egm-drift-report` against `docs/designs/antigravity-prompt-rendering.md` and the modified contracts (`internal/parser/EGM.md`, `internal/db/EGM.md`, `frontend/src/lib/utils/EGM.md`, `frontend/src/lib/components/content/EGM.md`):

```text
/egm-drift-report Check docs/designs/antigravity-prompt-rendering.md and the EGM.md contracts in internal/parser/, internal/db/, frontend/src/lib/utils/, and frontend/src/lib/components/content/ against the live source code.
```

Update those `EGM.md` contracts with the new prompt-builder symbols, `dataVersion` `210` scope, and `highlightPromptTokens` behavior, then commit and push (`04095a8b4` + updated contracts).

---

## Step 7: Rebuild, Atomic Reinstall, and Refresh the Running MCP Server

With Cycle 2 committed, prompt Antigravity to rebuild and atomically replace your installed binary:

```text
Please replace the binary at ~/.local/bin/agentsview with the latest build
```

This repeats the release build sequence from [Step 4.3](#43-build-the-release-binary-install-and-configure-antigravity-mcp) (`npm --prefix frontend run build` -> stage `internal/web/dist` -> `make pricing-snapshot` -> `CGO_ENABLED=1 go build -tags fts5 -trimpath -ldflags "-s -w"` -> atomic `mv` over `~/.local/bin/agentsview`), then verifies `~/.local/bin/agentsview version`.

Restart or re-sync your local `agentsview` daemon so existing Antigravity sessions reparse under `dataVersion` `210`.

> [!IMPORTANT]
> **The `dataVersion 209 vs. 210` MCP Subprocess Gotcha:**
> Restarting the `agentsview` daemon upgrades your SQLite archive to `dataVersion 210`, **but Antigravity's Language Server keeps the previous stdio MCP subprocess (`agentsview mcp --profile memory`) alive in memory on `209`**. Until you respawn that subprocess (a risk flagged during Cycle 2's Migration & Backward Compatibility review), MCP tool calls can fail or report a version mismatch (`client data version 209 vs. daemon data version 210`).
>
> Respawn the `agentsview` MCP server using whichever interface you're in:
> - **Antigravity 2.0 (desktop):** Open **Skills & Customizations** in the left sidebar -> **MCP Servers** -> find **`agentsview`** -> click **Refresh** (or toggle off and back on).
> - **Antigravity IDE:** Open **Additional Options (`...`) -> MCP Servers -> Manage MCP Servers** and click **Refresh** next to **`agentsview`**.
> - **Antigravity CLI (`agy`):** Run `/mcp` to reload MCP connections.
> - **Full reset:** Quit and relaunch Antigravity.

### End-to-End Verification Checklist

1. **Confirm MCP server version**: Ask Antigravity to call `get_memory_status` and confirm `lexical.status` is `"ready"` and `server_version` reflects your new build.
2. **Confirm full prompt recall over MCP**: Call `search_content` and `get_messages` on the debugging session from Step 5—verify the inline `> ...` quote, `@README.md`, and trailing text are all intact (not truncated).
3. **Confirm full web UI rendering**: Open that session in the AgentsView web UI (`http://127.0.0.1:8080/sessions/antigravity/<session-id>`) and verify:
   - User prompts render full text before, inside, and after quotes.
   - `TextBlock` quotes render as styled user blockquotes.
   - `/command` and `@mention` tokens render as `.prompt-chip--command` and `.prompt-chip--mention` chips without corrupting URLs, emails, or fenced code blocks.

---

## Step 8: Reusable EGM Playbook and Troubleshooting Reference

### Six Habits That Make EGM Pay Off

1. **Wire the Elephant immediately after `/egm-bootstrap`**: Generating `EGM.md` files is only half of Step 1—add `.agents/skills/<project>-elephant/SKILL.md` and an `AGENTS.md` pointer so every future Elephant session actually reads them.
2. **Link `EGM.md` contracts inside every design spec**: Relative workspace links in `docs/designs/*.md` automatically populate `GoldfishContext` during `/egm-review`, grounding zero-context reviewers in real module invariants and side effects.
3. **Match ceremony to blast radius**: Use direct edits for one-shot tasks (`README.md`, binary rebuilds), and trigger `/egm-brainstorm` -> `/egm-draft` -> `/egm-review` whenever a fix crosses multiple subsystems, persistent storage versions, or external contracts.
4. **Close every cycle with `/egm-drift-report`**: Reconciling code changes against both `docs/designs/*.md` and `EGM.md` contracts (plus a weekly drift check) prevents architectural maps from rotting.
5. **Dogfood live sessions via the built-in browser**: Reproducing a UI/parser bug on the *active* Antigravity session lets the agent compare the live SQLite protobuf row against the rendered DOM before writing the Cycle 2 spec.
6. **Atomic installs + stdio MCP respawns on schema bumps**: Always stage binary updates via a temp file + `mv`, and always refresh the stdio `agentsview` MCP subprocess in Antigravity after a `dataVersion` upgrade.

### Troubleshooting

| Symptom | Likely Cause | Fix |
| :--- | :--- | :--- |
| `EGM.md` files exist on disk, but Antigravity never reads them | No Elephant context skill or `AGENTS.md` rule pointing to `EGM.md`, and code work skipped `/egm-draft` -> `/egm-review` | Add `.agents/skills/<project>-elephant/SKILL.md`, add an `AGENTS.md` pointer, and link `EGM.md` contracts inside `docs/designs/*.md` |
| `/egm-brainstorm` or `/egm-review` refuses to run in standalone Antigravity IDE | Standalone Antigravity IDE does not expose `invoke_subagent` for fresh-context Goldfish reviews | Run EGM workflows in **Antigravity CLI (`agy`)**, **Antigravity App**, or **Antigravity for IDEs** |
| `/egm-brainstorm` or `/egm-draft` command not found in `agy` CLI | Unprefixed skill name used on CLI version requiring plugin namespace prefix | Use `/egm:egm-brainstorm`, `/egm:egm-draft`, `/egm:egm-review`, `/egm:egm-resolve`, `/egm:egm-bootstrap`, `/egm:egm-drift-report` |
| `EGM.md` contracts go stale after implementing a feature | Implementation modified symbols/flags without updating contracts | Run `/egm-drift-report` at the end of every cycle and update affected `EGM.md` files |
| Native plugin ignored or hooks fail to load after adding `plugin.json` | Added `plugin.json` without root `mcp_config.json` and flat root `hooks.json` (staging trap) | Provide all three root files (`plugin.json`, `mcp_config.json`, flat `hooks.json`) together |
| Antigravity `SessionStart` hook fails with JSON parse error | Hook script or `memory session-start --hook` exits with empty stdout | Ensure `{}` is printed to stdout on both success and fail-open error paths |
| `go build` / `go test` fails on missing snapshot or `sqlite3.h` | Gitignored build prerequisites not restored after clean checkout | Run `make pricing-snapshot` (or `go run ./internal/pricing/cmd/litellm-snapshot -restore`) |
| Frontend Vitest tests fail on date formatting | Local timezone differs from `UTC` | Run frontend tests with `TZ=UTC npm --prefix frontend run test` |
| MCP reports `client data version 209 vs. daemon data version 210` | Stale stdio `agentsview mcp` subprocess still running in Antigravity | Refresh `agentsview` in MCP Servers UI (or `/mcp` in `agy`) |
| `search_content` with `mode: "hybrid"` returns `effective_mode: "hybrid_keyword"` | Embeddings index not built yet | Optional: run `agentsview index embeddings build` or enable Embeddings in web UI Settings |
