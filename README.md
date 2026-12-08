# Teaching Antigravity to Read Its Own Traces with AgentsView and EGM

A practical, unfiltered walkthrough of adapting upstream [`kenn-io/agentsview`](https://github.com/kenn-io/agentsview) so Google Antigravity can inspect its own full execution traces—using the [**Elephant-Goldfish Model (EGM)**](https://egm.dev/) from initial bootstrap all the way to running `agentsview agent antigravity install` and querying the traces back out.

If you are new to EGM, Dave Rensin's essay [Elephants, Goldfish and the New Golden Age of Software Engineering](https://drensin.medium.com/elephants-goldfish-and-the-new-golden-age-of-software-engineering-c33641a48874) and [egm.dev](https://egm.dev/) lay out the thinking behind pairing a context-rich Elephant with stateless Goldfish reviewers.

## What You'll Build

By the end of [the tutorial](docs/tutorial.md), your fork of `agentsview` will pair an active EGM architectural map with a project-scoped Antigravity plugin CLI:

- **Active EGM Contracts & Context Loader**: 152 `EGM.md` Peanuts/Hay contracts (`2dbbf5733`), the `.agents/skills/agentsview-elephant/SKILL.md` context loader (`544743021`), and an `AGENTS.md` rule (`38ace58c1`) telling Antigravity to walk contracts before grepping source files.
- **Goldfish-Reviewed Design Spec**: `docs/designs/antigravity-project-plugin.md` (`6b44033a1`), complete with the five-stage `/egm-review` reports preserved in `notes/artifacts/`.
- **Project-Scoped Antigravity Plugin CLI (`ba5feb792`)**: `internal/antigravityplugin` and `agentsview agent antigravity <install|check|remove>` generating git-safe, config-only `.agents/plugins/agentsview-traces/` manifests (`plugin.json` and `mcp_config.json`) wired to the full-profile `agentsview mcp` server.
- **Release Binary & Live Trace Review**: A `make build-release` binary (`v0.50.0-69-gba5feb792`) installed atomically to `~/.local/bin/agentsview`, exposing all **23 full-profile tools** under `agentsview-traces_agentsview` so Antigravity can inspect subagent trees, usage costs (`US$132.98` across 503 sessions), and quality signals.

## Adaptation Journey

```mermaid
flowchart LR
  S1["1. AgentsView Serve<br/>(upstream UI check)"] --> S2["2. /egm-bootstrap<br/>(152 EGM.md + 39 fixes)"]
  S2 --> S3["3. Elephant + Fork<br/>(SKILL.md + rebase + gh)"]
  S3 --> S4["4. Audit & /egm-draft<br/>(brainstorm -> spec)"]
  S4 --> S5["5. Goldfish Review<br/>(5 stages + Blocker #1)"]
  S5 --> S6["6. Implement & Install<br/>(ba5feb792 + release bin)"]
  S6 --> S7["7. Plugin & Traces<br/>(MCP restart + 23 tools)"]
```

## Prerequisites

| Tool | Requirement | Purpose |
| :--- | :--- | :--- |
| `git` | Any modern version | Cloning upstream, managing `origin`/`upstream` remotes, and rebasing |
| `gh` | GitHub CLI (authenticated) | Creating your fork and reparenting remotes |
| Go | Go with CGO enabled (`clang`/`gcc`) | Building SQLite FTS5 backend (`-tags fts5`) and running Go tests |
| Node.js & `npm` | Node 20+ recommended | Building the Svelte frontend embedded into the `agentsview` binary |
| Google Antigravity | **Antigravity CLI (`agy`)**, **Antigravity Desktop App**, or **Antigravity for IDEs** | Driving `/agy-customizations`, `invoke_subagent` Goldfish reviews, and MCP hosting |
| [EGM Plugin](https://egm.dev/) | Complete `google/elephant-goldfish-model` bundle | Running `/egm-bootstrap`, `/egm-brainstorm`, `/egm-draft`, `/egm-review`, and `/egm-drift-report` |

## Tutorial Quick Jump

| Step | Focus | Jump to Section |
| :--- | :--- | :--- |
| **Setup** | Required tools, EGM plugin, and generating starter traces | [Prerequisites](docs/tutorial.md#prerequisites) |
| **Step 1** | Install upstream `agentsview` and inspect traces in the web UI | [Step 1: Install Upstream AgentsView and Inspect Your Traces](docs/tutorial.md#step-1-install-upstream-agentsview-and-inspect-your-traces) |
| **Step 2** | Clone upstream, `/egm-bootstrap` (`152 EGM.md`), drift report, and commit | [Step 2: Clone Upstream and Bootstrap EGM Contracts](docs/tutorial.md#step-2-clone-upstream-and-bootstrap-egm-contracts) |
| **Step 3** | Wire `agentsview-elephant`, rebase onto upstream, and fork via `gh` | [Step 3: Wire the Elephant Skill, Rebase, and Fork](docs/tutorial.md#step-3-wire-the-elephant-skill-rebase-and-fork) |
| **Step 4** | `/agy-customizations` audit, abandoned vs. clean brainstorm, `/egm-draft` pivot | [Step 4: Audit, Brainstorm, and Draft the Plugin Spec](docs/tutorial.md#step-4-audit-brainstorm-and-draft-the-plugin-spec) |
| **Step 5** | Five-stage `/egm-review` and Blocker #1 on MCP shadowing | [Step 5: Run the Five-Stage Goldfish Review](docs/tutorial.md#step-5-run-the-five-stage-goldfish-review) |
| **Step 6** | Implement spec (`ba5feb792`), `make build-release`, atomic install | [Step 6: Implement, Build, and Install AgentsView](docs/tutorial.md#step-6-implement-build-and-install-agentsview) |
| **Step 7** | Install plugin, hit API v54/v55 + `agentsview-traces_agentsview`, read traces | [Step 7: Install the Project Plugin, Hit the Live Gotchas, and Review the Traces](docs/tutorial.md#step-7-install-the-project-plugin-hit-the-live-gotchas-and-review-the-traces) |
| **Step 8** | Five practical EGM takeaways and troubleshooting table | [Step 8: Takeaways and Troubleshooting](docs/tutorial.md#step-8-takeaways-and-troubleshooting) |

Start here: **[Read the Full Tutorial](docs/tutorial.md)**.

## Building and Previewing the Static Site Locally

This repository compiles `README.md`, `docs/*.md`, `notes/artifacts/*.md`, and copies `notes/screenshots/*` into static HTML under `_site/` with zero third-party npm dependencies (and deploys automatically via `.github/workflows/pages.yml`):

```bash
npm run build:pages
```

Preview `_site/` locally with any static HTTP server:

```bash
python3 -m http.server --directory _site 4173
```

Then open `http://127.0.0.1:4173/` in your browser.
