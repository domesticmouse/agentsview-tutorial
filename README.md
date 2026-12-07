# Adapting AgentsView for Google Antigravity with EGM

A step-by-step, EGM-driven tutorial that takes you from checking out upstream [`kenn-io/agentsview`](https://github.com/kenn-io/agentsview) to running a native Antigravity plugin, a configured `agentsview` MCP server, and full transcript rendering with inline quotes, `@` mentions, and `/` command chips—while actually putting `EGM.md` architectural contracts to work.

## What You'll Build

By the end of [the tutorial](docs/tutorial.md), your fork of `agentsview` will combine an active EGM specification loop with end-to-end Google Antigravity support:

- **Active EGM Codebase & Spec Layer**: 152 `EGM.md` Peanuts/Hay contracts, a project Elephant skill (`.agents/skills/agentsview-elephant/SKILL.md`), an `AGENTS.md` contract pointer, `docs/designs/SITEMAP.md`, and Goldfish-reviewed specs (`docs/designs/antigravity-native-support.md` and `docs/designs/antigravity-prompt-rendering.md`).
- **Native Antigravity Memory Plugin (`plugins/agentsview-memory/`)**: Root `plugin.json`, `mcp_config.json`, and flat `hooks.json` plus `{}` JSON stdout from `session-start.sh` and `agentsview memory session-start --hook`.
- **First-Class CLI & Diagnostics**: `agentsview agent setup --agent agy` (with `antigravity` alias), `HarnessAgy` (`~/.gemini/config/skills` and `.agents/skills`), and `agentsview doctor memory` checks for Antigravity manifests and standalone hook conflicts.
- **Release Binary & Working MCP Server**: Embedded Svelte web UI + `CGO_ENABLED=1 -tags fts5` release binary installed atomically to `~/.local/bin/agentsview` and wired into `~/.gemini/config/mcp_config.json`.
- **Full Prompt Rendering**: Protobuf and CLI transcript decoding that preserves `TextBlock` quotes, `@` `ContextScopeItem` mentions, and `/` commands (scoped archive upgrade `dataVersion` `209` -> `210`), paired with `.prompt-chip--command`, `.prompt-chip--mention`, and user blockquote styling in the web UI.

## Adaptation Journey

```mermaid
flowchart LR
  S1["1. Bootstrap & Wire Elephant<br/>(/egm-bootstrap + skill + fork)"] --> S2["2. Audit & Brainstorm<br/>(/agy-customizations + /egm-brainstorm)"]
  S2 --> S3["3. Draft & Goldfish Review<br/>(/egm-draft + /egm-review)"]
  S3 --> S4["4. Implement, Install & Drift<br/>(plugin, agy setup, /egm-drift-report)"]
  S4 --> S5["5. Live-Debug & Triage<br/>(built-in browser + scope check)"]
  S5 --> S6["6. Cycle 2 EGM & 4-Layer Fix<br/>(spec -> review -> parser/UI -> drift)"]
  S6 --> S7["7. Rebuild & Refresh MCP<br/>(atomic install + 209 -> 210 reload)"]
```

## Prerequisites

| Tool | Requirement | Purpose |
| :--- | :--- | :--- |
| `git` | Any modern version | Cloning upstream, managing `origin`/`upstream` remotes, and rebasing |
| `gh` | GitHub CLI (authenticated) | Creating your fork and reparenting remotes |
| Go | Go with CGO enabled (`gcc`/`clang`) | Building SQLite FTS5 backend (`-tags fts5`) and running Go tests |
| Node.js & `npm` | Node 20+ recommended | Building the Svelte frontend embedded into the `agentsview` binary |
| Google Antigravity | **Antigravity CLI (`agy`)**, **Antigravity App**, or **Antigravity for IDEs** | Driving the workflow, running `/agy-customizations`, `invoke_subagent` Goldfish reviews, built-in browser debugging, and MCP hosting |
| EGM Plugin | Complete `google/elephant-goldfish-model` bundle | Running `/egm-bootstrap`, `/egm-brainstorm`, `/egm-draft`, `/egm-review`, `/egm-resolve`, and `/egm-drift-report` |

## Tutorial Quick Jump

| Phase | Focus | Jump to Section |
| :--- | :--- | :--- |
| **Overview** | How EGM activates `EGM.md` + upstream vs. fork gaps | [Introduction & Gap Overview](docs/tutorial.md#introduction-what-upstream-provides-vs-what-you-add) |
| **Step 1** | Clone, `/egm-bootstrap` (`EGM.md`), wire `agentsview-elephant`, and fork | [Step 1: Clone, Bootstrap `EGM.md` Contracts, Wire the Elephant, and Fork](docs/tutorial.md#step-1-clone-bootstrap-egmmd-contracts-wire-the-elephant-and-fork) |
| **Step 2** | Read-only `/agy-customizations` audit + Cycle 1 `/egm-brainstorm` | [Step 2: Interoperability Audit and EGM Brainstorming (Cycle 1 — Native Antigravity Support)](docs/tutorial.md#step-2-interoperability-audit-and-egm-brainstorming-cycle-1-native-antigravity-support) |
| **Step 3** | `/egm-draft` + 5-stage `/egm-review` + `/egm-resolve` with linked `EGM.md` | [Step 3: Draft and Goldfish-Review the Native Support Design (`docs/designs/antigravity-native-support.md`)](docs/tutorial.md#step-3-draft-and-goldfish-review-the-native-support-design-docsdesignsantigravity-native-supportmd) |
| **Step 4** | Implement spec, install binary & MCP, update `README.md`, `/egm-drift-report` | [Step 4: Implement Native Support, Install, Document Fork, and Close the Drift Loop](docs/tutorial.md#step-4-implement-native-support-install-document-fork-and-close-the-drift-loop) |
| **Step 5** | Reproduce truncation in the built-in browser and apply EGM threshold check | [Step 5: Live-Debug Prompt Truncation and Decide When to Trigger a Second EGM Cycle](docs/tutorial.md#step-5-live-debug-prompt-truncation-and-decide-when-to-trigger-a-second-egm-cycle) |
| **Step 6** | Cycle 2 EGM spec, 4-layer parser/`dataVersion` `210`/UI fix, and `/egm-drift-report` | [Step 6: Second EGM Cycle — Full Prompt Rendering (`docs/designs/antigravity-prompt-rendering.md`)](docs/tutorial.md#step-6-second-egm-cycle-full-prompt-rendering-docsdesignsantigravity-prompt-renderingmd) |
| **Step 7** | Rebuild, atomically replace binary, and refresh the stdio MCP server | [Step 7: Rebuild, Atomic Reinstall, and Refresh the Running MCP Server](docs/tutorial.md#step-7-rebuild-atomic-reinstall-and-refresh-the-running-mcp-server) |
| **Step 8** | Reusable EGM habits and troubleshooting table | [Step 8: Reusable EGM Playbook and Troubleshooting Reference](docs/tutorial.md#step-8-reusable-egm-playbook-and-troubleshooting-reference) |

Start here: **[Read the Full Tutorial](docs/tutorial.md)**.

## Building and Previewing the Static Site Locally

This repository compiles `README.md` and `docs/*.md` into static HTML under `_site/` with zero third-party npm dependencies (and deploys automatically via `.github/workflows/pages.yml`):

```bash
npm run build:pages
```

Preview `_site/` locally with any static HTTP server:

```bash
python3 -m http.server --directory _site 4173
```

Then open `http://127.0.0.1:4173/` in your browser.
