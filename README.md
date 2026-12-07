# Adapting AgentsView for Google Antigravity

A step-by-step, Antigravity-driven tutorial that takes you from checking out upstream [`kenn-io/agentsview`](https://github.com/kenn-io/agentsview) to running a native Antigravity plugin, a configured `agentsview` MCP server, and full transcript rendering with inline quotes, `@` mentions, and `/` command chips.

## What You'll Build

By the end of [the tutorial](docs/tutorial.md), your fork of `agentsview` will support Google Antigravity end-to-end:

- **Native Antigravity Memory Plugin (`plugins/agentsview-memory/`)**: Root `plugin.json`, `mcp_config.json`, and flat `hooks.json` plus `{}` JSON stdout from `session-start.sh` and `agentsview memory session-start --hook`.
- **First-Class CLI & Diagnostics**: `agentsview agent setup --agent agy` (with `antigravity` alias), `HarnessAgy` (`~/.gemini/config/skills` and `.agents/skills`), and `agentsview doctor memory` checks for Antigravity manifests and standalone hook conflicts.
- **Release Binary & Working MCP Server**: Embedded Svelte web UI + `CGO_ENABLED=1 -tags fts5` release binary installed atomically to `~/.local/bin/agentsview` and wired into `~/.gemini/config/mcp_config.json`.
- **Full Prompt Rendering**: Protobuf and CLI transcript decoding that preserves `TextBlock` quotes, `@` `ContextScopeItem` mentions, and `/` commands (scoped archive upgrade `dataVersion` `209` → `210`), paired with `.prompt-chip--command`, `.prompt-chip--mention`, and user blockquote styling in the web UI.

## Adaptation Journey

```mermaid
flowchart LR
  S1["1. Clone & Map<br/>(/egm-bootstrap + fork)"] --> S2["2. Audit Interop<br/>(/agy-customizations)"]
  S2 --> S3["3. Native Plugin & CLI<br/>(plugin.json, setup, doctor)"]
  S3 --> S4["4. Build & Setup MCP<br/>(frontend + fts5 + agy setup)"]
  S4 --> S5["5. Document Fork<br/>(README.md)"]
  S5 --> S6["6. Debug & Fix Rendering<br/>(quotes, @mentions, /cmds)"]
  S6 --> S7["7. Rebuild & Refresh MCP<br/>(atomic install + reload)"]
```

## Prerequisites

| Tool | Requirement | Purpose |
| :--- | :--- | :--- |
| `git` | Any modern version | Cloning upstream, managing `origin`/`upstream` remotes, and rebasing |
| `gh` | GitHub CLI (authenticated) | Creating your fork and reparenting remotes |
| Go | Go with CGO enabled (`gcc`/`clang`) | Building SQLite FTS5 backend (`-tags fts5`) and running Go tests |
| Node.js & `npm` | Node 20+ recommended | Building the Svelte frontend embedded into the `agentsview` binary |
| Google Antigravity | Desktop/IDE or `agy` CLI | Driving the workflow, running `/agy-customizations`, built-in browser debugging, and MCP hosting |

## Tutorial Quick Jump

| Phase | Focus | Jump to Section |
| :--- | :--- | :--- |
| **Overview** | What upstream provides vs. what you add | [Introduction & Gap Overview](docs/tutorial.md#introduction-what-upstream-provides-vs-what-you-add) |
| **Step 1** | Clone upstream, map with `/egm-bootstrap`, fix drift, and fork | [Step 1: Clone, Map with EGM, and Fork](docs/tutorial.md#step-1-clone-map-with-egm-and-fork) |
| **Step 2** | Read-only interoperability audit & the staging trap | [Step 2: Audit Interoperability with `/agy-customizations`](docs/tutorial.md#step-2-audit-interoperability-with-agy-customizations) |
| **Step 3** | Native plugin manifests, `HarnessAgy`, `agent setup`, and `doctor` | [Step 3: Implement Native Antigravity Plugin, Skills, Setup, and Doctor Support](docs/tutorial.md#step-3-implement-native-antigravity-plugin-skills-setup-and-doctor-support) |
| **Step 4** | Build embedded UI + binary, atomic install, and configure MCP | [Step 4: Build the Release Binary, Install, and Configure Antigravity MCP](docs/tutorial.md#step-4-build-the-release-binary-install-and-configure-antigravity-mcp) |
| **Step 5** | Update `README.md` for source-built Antigravity support | [Step 5: Document Fork Support in `README.md`](docs/tutorial.md#step-5-document-fork-support-in-readmemd) |
| **Step 6** | Reproduce truncation in the built-in browser and fix parser + UI | [Step 6: Live-Debug and Fix Full Prompt Rendering](docs/tutorial.md#step-6-live-debug-and-fix-full-prompt-rendering) |
| **Step 7** | Rebuild, atomically replace binary, and refresh the stdio MCP server | [Step 7: Rebuild, Reinstall, and Refresh the Running MCP Server](docs/tutorial.md#step-7-rebuild-reinstall-and-refresh-the-running-mcp-server) |
| **Step 8** | Reusable habits and real-world troubleshooting table | [Step 8: Reusable Playbook & Troubleshooting Reference](docs/tutorial.md#step-8-reusable-playbook-and-troubleshooting-reference) |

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
