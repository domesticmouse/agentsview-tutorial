# Teaching Antigravity to Read Its Own Traces with AgentsView and EGM

A practical, unfiltered walkthrough of adapting upstream [`kenn-io/agentsview`](https://github.com/kenn-io/agentsview) so Google Antigravity can inspect its own full execution traces—using the [**Elephant-Goldfish Model (EGM)**](https://egm.dev/) from initial bootstrap all the way to running `agentsview agent antigravity install`, querying the traces back out, and closing the loop by turning the plugin loose on `agentsview` itself.

If you are new to EGM, Dave Rensin's essay [Elephants, Goldfish and the New Golden Age of Software Engineering](https://drensin.medium.com/elephants-goldfish-and-the-new-golden-age-of-software-engineering-c33641a48874) and [egm.dev](https://egm.dev/) lay out the thinking behind pairing a context-rich Elephant with stateless Goldfish reviewers.

## What You'll Build

By the end of [the tutorial](https://domesticmouse.github.io/agentsview-tutorial/tutorial/), your fork of `agentsview` will pair an active EGM architectural map with a project-scoped Antigravity plugin CLI:

- **Active EGM Contracts & Context Loader**: 152 `EGM.md` Peanuts/Hay contracts (`2dbbf5733`), the `.agents/skills/agentsview-elephant/SKILL.md` context loader (`544743021`), and an `AGENTS.md` rule (`38ace58c1`) telling Antigravity to walk contracts before grepping source files.
- **Goldfish-Reviewed Design Spec**: `docs/designs/antigravity-project-plugin.md` (`6b44033a1`), complete with the five-stage `/egm-review` reports preserved in `notes/artifacts/`.
- **Project-Scoped Antigravity Plugin CLI (`ba5feb792`)**: `internal/antigravityplugin` and `agentsview agent antigravity <install|check|remove>` generating git-safe, config-only `.agents/plugins/agentsview-traces/` manifests (`plugin.json` and `mcp_config.json`) wired to the full-profile `agentsview mcp` server.
- **Release Binary & Live Trace Review**: A `make build-release` binary (`v0.50.0-69-gba5feb792`) installed atomically to `~/.local/bin/agentsview`, exposing all **23 full-profile tools** under `agentsview-traces_agentsview` so Antigravity can inspect subagent trees, usage costs (`US$132.98` across 503 sessions for the initial build run), and quality signals.
- **Self-Debugging Loop & Guardrails (`cc76bb54d` -> `9bafd387b`)**: Installing the workspace plugin inside `agentsview` itself (`cc76bb54d`), wiring [`prek`](https://github.com/j178/prek) Git hooks (`make install-hooks`) and `golangci-lint`, fixing Antigravity quote and multi-item user prompt parsing (`278cf8bcf`, `dataVersion` `212`) from a live conversation trace, resolving 3 pre-existing `pre-push` lint findings (`9bafd387b`), and shipping `v0.50.0-72-g9bafd387b`.

## Prerequisites

| Tool | Requirement | Purpose |
| :--- | :--- | :--- |
| `git` | Any modern version | Cloning upstream, managing `origin`/`upstream` remotes, and rebasing |
| `gh` | GitHub CLI (authenticated) | Creating your fork and reparenting remotes |
| Go | Go with CGO enabled (`clang`/`gcc`) | Building SQLite FTS5 backend (`-tags fts5`) and running Go tests |
| Node.js & `npm` | Node 20+ recommended | Building the Svelte frontend embedded into the `agentsview` binary |
| Google Antigravity | **Antigravity CLI (`agy`)**, **Antigravity Desktop App**, or **Antigravity for IDEs** | Driving `/agy-customizations`, `invoke_subagent` Goldfish reviews, and MCP hosting |
| [EGM Plugin](https://egm.dev/) | Install **Elephant-Goldfish Model** from Antigravity **Customizations -> Marketplace** (under **Build with Google**) | Running `/egm-bootstrap`, `/egm-brainstorm`, `/egm-draft`, `/egm-review`, and `/egm-drift-report` |

## Tutorial Quick Jump

| Step | Focus | Jump to Section |
| :--- | :--- | :--- |
| **Setup** | Required tools, EGM plugin, and generating starter traces | [Prerequisites](https://domesticmouse.github.io/agentsview-tutorial/tutorial/#prerequisites) |
| **Step 1** | Install upstream `agentsview` and inspect traces in the web UI | [Step 1: Install Upstream AgentsView and Inspect Your Traces](https://domesticmouse.github.io/agentsview-tutorial/tutorial/#step-1-install-upstream-agentsview-and-inspect-your-traces) |
| **Step 2** | Clone upstream, `/egm-bootstrap` (`152 EGM.md`), drift report, and commit | [Step 2: Clone Upstream and Bootstrap EGM Contracts](https://domesticmouse.github.io/agentsview-tutorial/tutorial/#step-2-clone-upstream-and-bootstrap-egm-contracts) |
| **Step 3** | Wire `agentsview-elephant`, rebase onto upstream, and fork via `gh` | [Step 3: Wire the Elephant Skill, Rebase, and Fork](https://domesticmouse.github.io/agentsview-tutorial/tutorial/#step-3-wire-the-elephant-skill-rebase-and-fork) |
| **Step 4** | `/agy-customizations` audit, abandoned vs. clean brainstorm, `/egm-draft` pivot | [Step 4: Audit, Brainstorm, and Draft the Plugin Spec](https://domesticmouse.github.io/agentsview-tutorial/tutorial/#step-4-audit-brainstorm-and-draft-the-plugin-spec) |
| **Step 5** | Five-stage `/egm-review` and Blocker #1 on MCP shadowing | [Step 5: Run the Five-Stage Goldfish Review](https://domesticmouse.github.io/agentsview-tutorial/tutorial/#step-5-run-the-five-stage-goldfish-review) |
| **Step 6** | Implement spec (`ba5feb792`), `make build-release`, atomic install | [Step 6: Implement, Build, and Install AgentsView](https://domesticmouse.github.io/agentsview-tutorial/tutorial/#step-6-implement-build-and-install-agentsview) |
| **Step 7** | Install plugin, hit API v54/v55 + `agentsview-traces_agentsview`, read traces | [Step 7: Install the Project Plugin, Hit the Live Gotchas, and Review the Traces](https://domesticmouse.github.io/agentsview-tutorial/tutorial/#step-7-install-the-project-plugin-hit-the-live-gotchas-and-review-the-traces) |
| **Step 8** | Install plugin inside `agentsview`, wire `prek` hooks, fix quote/multi-item parsing (`278cf8bcf`), resolve `pre-push` lint (`9bafd387b`) | [Step 8: Setting Up the AgentsView Plugin to Debug Itself](https://domesticmouse.github.io/agentsview-tutorial/tutorial/#step-8-setting-up-the-agentsview-plugin-to-debug-itself) |
| **Step 9** | Seven practical EGM lessons and troubleshooting table | [Step 9: Takeaways and Troubleshooting](https://domesticmouse.github.io/agentsview-tutorial/tutorial/#step-9-takeaways-and-troubleshooting) |

Start here: **[Read the Full Tutorial](https://domesticmouse.github.io/agentsview-tutorial/tutorial/)**.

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
