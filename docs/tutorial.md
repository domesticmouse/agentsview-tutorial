# Teaching Antigravity to Read Its Own Traces with AgentsView and EGM

The joy of pointing a local observability tool at your coding agent is watching all those hidden tool calls, token counts, and subagent fans light up in a clean web UI. The frustration is realising five minutes later that while *you* can inspect those traces in a browser, the agent itself is still flying blind—or, at best, peeking through a five-tool memory keyhole (`agentsview mcp --profile memory`) that cannot read tool calls, file edits, subagent trees, usage costs, or quality signals.

This tutorial walks through a real, unfiltered run-through of fixing that gap in [`kenn-io/agentsview`](https://github.com/kenn-io/agentsview) using Google Antigravity and the **Elephant-Goldfish Model (EGM)**—from bootstrapping 152 `EGM.md` architectural contracts, through an abandoned brainstorm, a mid-draft design reversal, a five-stage Goldfish review whose top blocker we cheerfully ignored, and an implementation that revealed an unexpected twist the moment we restarted the MCP server.

Every commit hash, token count, cost figure, screenshot, and artifact in this guide comes straight from the `2026-12-08` execution traces recorded by `agentsview` itself.

```mermaid
flowchart TD
  S1["Step 1: Install AgentsView<br/>(agentsview serve + inspect traces)"] --> S2["Step 2: /egm-bootstrap<br/>(152 EGM.md + 39 drift fixes)"]
  S2 --> S3["Step 3: Wire Elephant & Fork<br/>(SKILL.md + AGENTS.md + rebase + gh fork)"]
  S3 --> S4["Step 4: Interop Audit, Brainstorm & Draft<br/>(bc98d201 abandoned -> a53f98a1 spec)"]
  S4 --> S5["Step 5: Five-Stage Goldfish Review<br/>(/egm-review + Blocker #1 warning)"]
  S5 --> S6["Step 6: Implement & Install<br/>(ba5feb792 + make build-release)"]
  S6 --> S7["Step 7: Project Plugin & Trace Review<br/>(API v54/v55 + agentsview-traces_agentsview)"]
```

### Summary of the Journey

| Step | What Happened | Key Output / Commit | Trace Highlights |
| :--- | :--- | :--- | :--- |
| **1** | Installed upstream `agentsview`, launched `agentsview serve` | Local SQLite archive + web UI on `:8080` | Upstream MCP docs cover Claude Code and Codex, not Antigravity full traces |
| **2** | Cloned `kenn-io/agentsview` and ran `/egm-bootstrap` | 152 `EGM.md` files (`2dbbf5733`) | `efb79104`: 52 direct / 478 total subagents, 39 drifted contracts fixed to 0 (`US$103.67`) |
| **3** | Wired `agentsview-elephant`, pulled upstream, forked with `gh` | `SKILL.md` (`544743021`), `AGENTS.md` (`38ace58c1`) | `bb06ce7e`: Interactive `git pull --rebase origin` onto `890afb1c9` (`US$2.62`) |
| **4** | Audited Antigravity interop, brainstormed, drafted spec | `docs/designs/antigravity-project-plugin.md` (`6b44033a1`) | `bc98d201` abandoned (`US$1.67`); `a53f98a1` + `2530f2dd` miss (`US$13.43`) |
| **5** | Ran 5-stage interactive `/egm-review` | 5 Goldfish reports (3 Blockers across Stages 5–9) | `1e1d89c5`: 10 subagent reviews; Blocker #1 flagged unverified MCP shadowing (`US$6.09`) |
| **6** | Implemented spec, built release binary, installed atomically | `internal/antigravityplugin` + CLI (`ba5feb792`) | `b88e9a30`: 12 files (`+2110/-8`), `v0.50.0-69-gba5feb792` (`US$5.50`) |
| **7** | Installed workspace plugin, restarted MCP, queried traces | `.agents/plugins/agentsview-traces/` | Exposed `agentsview-traces_agentsview` (23 tools) alongside global `agentsview` (5 tools) |

---

## Prerequisites

Before you start, make sure these tools are installed and working on your machine:

- **`git`**: For cloning upstream, managing `origin` and `upstream` remotes, and rebasing cleanly.
- **GitHub CLI (`gh`)**: Authenticated (`gh auth status`) so Antigravity can create your fork and reparent your remotes.
- **Go toolchain with CGO**: A working Go install with `clang` or `gcc` so SQLite FTS5 (`-tags fts5`) compiles locally.
- **Node.js and `npm`**: Needed for building the embedded Svelte frontend (`make build-release` runs `npm ci && npm run build`).
- **Google Antigravity**: **Antigravity CLI (`agy`)**, **Antigravity Desktop App**, or **Antigravity for IDEs**. Note that Goldfish swarms rely on `invoke_subagent`, which runs in `agy`, Antigravity Desktop, and Antigravity for IDEs, but not in standalone Antigravity IDE.
- **EGM Plugin (`egm`)**: Install **Elephant-Goldfish Model** from the Antigravity **Customizations -> Marketplace** tab (under **Build with Google**). It installs as a full plugin bundle (skills, `agents/`, and `resources/`). If you are using `agy` CLI, prefix EGM slash commands with `/egm:` (for example, `/egm:egm-bootstrap`).

![The Elephant-Goldfish Model (EGM) plugin in the Antigravity Customizations Marketplace under Build with Google](../notes/screenshots/AGY-Customisations-EGM.png)

### Pre-work: Generate Some Traces First

AgentsView is a lot more interesting when it actually has transcripts to read. If you have never run Antigravity on this machine before, open a temporary directory and send it off to build a small throwaway project—for example:

```text
Build a Python backed website. Use HTMX for interactivity. Use SQLite for database.
```

Swap the language, stack, or task to whatever you fancy. The only rule is that Antigravity has done some real work on this machine before you fire up AgentsView.

---

## Step 1: Install Upstream AgentsView and Inspect Your Traces

Install [AgentsView](https://www.agentsview.io/) using the upstream [Quickstart](https://www.agentsview.io/docs/quickstart/), then launch the local server:

```bash
agentsview serve
```

![Starting agentsview serve from the terminal](../notes/screenshots/AgentsView-serve.png)

Click the localhost link in the output and you get a snappy local web UI showing your projects, sessions, token usage, and message timelines.

![The AgentsView web UI displaying local session traces](../notes/screenshots/AgentsView-UI.png)

Seeing your harness activity laid out like this is immediately useful—and it leads straight to the obvious follow-up question: *can Antigravity read this archive itself?*

Upstream already ships [MCP support for Claude Code and friends](https://www.agentsview.io/docs/mcp/), which configures `agentsview mcp --profile memory` (a focused five-tool memory profile). It does **not** ship a workflow for setting up full trace review inside a Google Antigravity workspace. Let's fix that.

---

## Step 2: Clone Upstream and Bootstrap EGM Contracts

Clone upstream [`kenn-io/agentsview`](https://github.com/kenn-io/agentsview) and open it as a project in Antigravity (by running `agy` inside the directory or adding the folder in the Antigravity Desktop App):

```bash
git clone https://github.com/kenn-io/agentsview.git
cd agentsview
```

Kick off the Elephant-Goldfish Model bootstrap in a fresh conversation:

```text
/egm-bootstrap
```

Antigravity asks three scoping questions one by one before fanning out across the codebase:

1. **Which directory path to map?** Choose the root of the repository (`.`).

![Choosing the repository root directory for EGM bootstrap](../notes/screenshots/EGM-Which-Directory.png)

2. **How deep to go?** Confirm full-tree bootstrapping (`Yes, proceed with full tree bootstrapping`). There are well over 90 directories across `cmd/`, `internal/`, `frontend/`, `desktop/`, `plugins/`, and `scripts/`.

![Confirming full-tree EGM bootstrapping across 90+ subdirectories](../notes/screenshots/EGM-Full-Bootstrap.png)

3. **Which filename to generate?** Choose **`EGM.md`** rather than `README.md`. `agentsview` already has a hefty human-maintained root `README.md` and embedded docs checks (`docs/embed_test.go`), so keeping contracts in `EGM.md` leaves upstream documentation untouched and avoids merge pain later. Note that this creates a downstream chore: Antigravity won't read `EGM.md` automatically unless we wire up a skill and rule in Step 3.

![Choosing EGM.md so existing human-maintained README.md files stay untouched](../notes/screenshots/EGM-Where-to-store-bootstrap-info.png)

From the UI, it looks like 16 parallel workers sweep the repository and wrap up.

![Antigravity running 16 parallel EGM subagents across the codebase](../notes/screenshots/EGM-16-Subagents.png)

Inspecting the actual trace (`efb79104`) afterwards reveals how much work happened under the hood:

- The coordinator initially launched 16 read-only `egm-bootstrap-orchestrator` subagents, hit the read-only tool constraint, and immediately relaunched **16 write-enabled `egm-worker` subagents**.
- Those workers generated **152 `EGM.md` contracts** (`+5,198` insertions) across the tree—Peanuts for leaf packages and Hay blueprints for parent directories—followed by **5 parallel read-only verifiers**.
- All told, the bootstrap session (`efb79104`) spawned **52 direct child sessions and 478 total subagent sessions**, burning **4.86M output tokens** at a computed cost of **US$103.67** (78% of the entire day's spend).

When the workers finish, EGM asks whether to run a **Drift Report** to check the newly minted contracts against the actual source files.

![Prompt asking whether to run the post-bootstrap EGM Drift Report](../notes/screenshots/EGM-Drift-Report.png)

Always say yes. The mechanical pre-scan and 8 parallel semantic drift reviewers flagged **39 contracts with verified drift** out of 152—missing symbols in `cmd/agentsview/EGM.md`, build-arg mismatches in root `EGM.md`, and the sort of subtle inaccuracies you never want sitting in architectural memory.

![EGM Drift Report results listing 39 contracts with verified drift](../notes/screenshots/EGM-Drift-Report-Results.png)

You can read the pre-fix [2026-12-08 Drift Report](../notes/artifacts/2026-12-08_DRIFT_REPORT.md) snapshot to see what the reviewers caught. Next, tell Antigravity to clean them up:

```text
Please fix
```

Seven parallel `egm-worker` drift fixers patched every flagged contract and re-verified the lot down to **0 remaining drift**. Finish Step 2 by asking Antigravity to commit the baseline:

```text
git commit
```

![Antigravity staging and committing all 152 EGM.md files](../notes/screenshots/EGM-git-commit.png)

That landed cleanly on `main` as `2dbbf5733` (`docs: bootstrap EGM.md contracts across repository`)—152 new `EGM.md` files and nothing else touched.

---

## Step 3: Wire the Elephant Skill, Rebase, and Fork

Open a **new conversation** (`/clear` in `agy`, or `+` in the Desktop App) so you start with zero context pressure.

Putting all our architectural notes in `EGM.md` kept `README.md` pristine, which is great for upstream hygiene—but Antigravity auto-loads `AGENTS.md` and `.agents/skills/`, not random `EGM.md` files. Time to wire the Elephant so future sessions actually read those contracts before grepping blindly:

```text
/agy-customizations /egm-bootstrap
Please add a skill to the project to make Antigravity load the AgentsView EGM architectural map,
subsystem contracts, and active design specs before exploring or modifying code.
```

Antigravity created `.agents/skills/agentsview-elephant/SKILL.md` (commit `651322a67`; here is the [initial SKILL.md snapshot](../notes/artifacts/SKILL.md)). A skill on its own is still optional unless `AGENTS.md` insists on it, so follow up in the same session:

```text
/agy-customizations
Make sure that this skill is referred to before searching files.
After modifying public symbols, flags, schemas, or invariants, update the corresponding `EGM.md` contracts and run this skill.
```

That updated `AGENTS.md` and tightened `SKILL.md` (`c9e82a195`) so every future session reads `EGM.md` before `grep`/`find` and updates contracts whenever public interfaces shift.

Before pushing, check whether upstream moved while you were bootstrapping:

```text
git pull origin
```

> [!WARNING]
> **Real-world rebase gotcha:** In `bb06ce7e`, `origin/main` had advanced by 5 upstream commits while we had 3 local EGM/skill commits, and `pull.rebase` was unset. `git pull origin` stopped and asked how to reconcile the diverged branches. Choosing **`git pull --rebase origin`** replayed the 3 local commits cleanly onto upstream `890afb1c9` (making `38ace58c1` the new `HEAD`) with zero conflicts because `EGM.md` never clashed with human-maintained files.

Now ask Antigravity to fork `kenn-io/agentsview` with `gh`, reparent `origin` to your fork and `upstream` to `kenn-io/agentsview`, and push:

```text
Please use `gh` to create a fork of this repo in github.com/<your-user>, reparent origin to my fork and upstream to kenn-io/agentsview, and push.
```

![Forking kenn-io/agentsview with gh, reparenting remotes, and pushing main](../notes/screenshots/Git-reparent.png)

---

## Step 4: Audit, Brainstorm, and Draft the Plugin Spec

Start a **new conversation** and ask Antigravity to inspect how `agentsview` interacts with Antigravity's customisation system before proposing changes.

> [!NOTE]
> **The false start (`bc98d201`):** In our first attempt at this step, we jumped into `/egm-brainstorm` asking for native plugins, skills, `agent setup`, and `doctor memory` support all at once. It immediately collided with `go.kenn.io/kit` (which owns `agent setup` plumbing and was out of scope) and Claude-specific files under `plugins/agentsview-memory/`. Rather than wrestling an over-scoped thread, we opened a fresh session (`a53f98a1`) and started tighter.

In the clean session (`a53f98a1`), start with a read-only audit:

```text
/agy-customizations please review this codebase for interoperability with Antigravity.
Make no changes.
```

Once the audit loads the relevant contracts (`EGM.md`, `plugins/EGM.md`, `cmd/agentsview/EGM.md`) and maps out what already works (`AGENTS.md`, `.agents/skills/`, `agentsview mcp`), start brainstorming:

```text
/egm-brainstorm Add Antigravity support to this codebase.
```

Over seven crisp, one-question-at-a-time turns, we narrowed the problem down to something genuinely sharp:

1. **Goal:** Configure Antigravity to review **full agent traces** (not the 5-tool `--profile memory` subset).
2. **Mechanism:** Configure a **project-scoped Antigravity plugin** using the `agentsview` CLI.
3. **VCS hygiene:** Keep the generated files **safe to commit to git** (no local binary paths, secrets, or `AGENTSVIEW_MEMORY_*` URLs).
4. **Scope:** Target single-machine use first, with **just the config** (`plugin.json` and `mcp_config.json`, no bundled skills, rules, or hooks), initially imagining a separate server name.

At the readiness gate, select **`Review with Goldfishes`**. In `a53f98a1`, `egm-synthesizer` did not have nested subagent-spawning tools, so the parent session dispatched all **7 parallel Goldfish reviewers** (`egm-design`, `egm-codebase-details`, `egm-zoom-out`, `egm-comprehension`, `egm-implementation-readiness`, `egm-structural`, and `egm-inventive-catalyst`) directly and compiled the [Concept Brief](../notes/artifacts/concepts_brief.md).

> [!IMPORTANT]
> **Stay in the same conversation for `/egm-draft`:** Between `concepts_brief.md` and drafting, we accidentally ran `/egm-draft` in a brand-new conversation (`2530f2dd`). It failed immediately because `concepts_brief.md` lives inside the brainstorm session's artifact directory, not in the git workspace. Switch back to the brainstorm thread (`a53f98a1`) and run `/egm-draft` there.

In that same session, launch `/egm-draft`:

```text
/egm-draft
```

![Confirming /egm-draft intake from concepts_brief.md](../notes/screenshots/EGM-draft-spec.png)

Step 2 drafts the Overview, Problem, Goals, Non-Goals, Open Questions, and Critical User Journeys into the initial [Design Draft](../notes/artifacts/design_draft.md) (a 76-line snapshot) for your sign-off.

![Approving the initial Design Draft (Overview & Goals)](../notes/screenshots/EGM-design-draft-approval.png)

Before drafting the Technical Plan in Step 3, Antigravity asks three architectural questions one at a time. This is where the design **pivoted away from `concepts_brief.md`**:

1. **MCP server coexistence:** Instead of registering a separate server key (`"agentsview-traces"`), we chose **Option C**—reusing `"agentsview"` in `.agents/plugins/agentsview-traces/mcp_config.json`, assuming workspace config would cleanly shadow the global `"agentsview"` (`--profile memory`) entry.
2. **CLI grammar:** **Option A**—`agentsview agent antigravity <install|check|remove>`.
3. **Trace-tool guidance:** **Option A**—leave `internal/mcp` unchanged in v1.

Approve the Technical Plan, Alternatives Considered, and Detailed Implementation Plan as Antigravity builds them out.

![Approving the Technical Plan during /egm-draft](../notes/screenshots/EGM-technical-plan-approval.png)

At Step 6.1 reconciliation, Antigravity caught the contradiction between `concepts_brief.md` (separate server key) and `design_draft.md` (Option C workspace shadowing), asked which one wins, and—on our confirmation to keep Option C—saved and committed the full 423-line specification: [antigravity-project-plugin.md](../notes/artifacts/antigravity-project-plugin.md) (`docs/designs/antigravity-project-plugin.md`, commit `6b44033a1`).

---

## Step 5: Run the Five-Stage Goldfish Review

Start a **new conversation** (`1e1d89c5`) so the Goldfish reviewers approach the spec cold, without any bias from the brainstorming thread:

```text
/egm-review @docs/designs/antigravity-project-plugin.md
```

When prompted for optional `GoldfishContext`, tell Antigravity to proceed as is (it automatically resolves in-workspace relative links inside the spec).

![Starting the Goldfish review of docs/designs/antigravity-project-plugin.md](../notes/screenshots/EGM-Goldfish-review.png)

Choose **Interactive review with all review rubrics** so you can watch each stage report back:

![Selecting interactive mode for the five-stage Goldfish review](../notes/screenshots/EGM-Goldfish-review-mode.png)

Across **10 subagent invocations**, the five stages came back with plenty of sharp warnings:

- **Stage 5 — Initial Zoom Out:** [zoom_out_report.md](../notes/artifacts/zoom_out_report.md) (**1 Blocker**, 7 Major, 2 Nit)
- **Stage 6 — Comprehension Test:** [comprehension_report.md](../notes/artifacts/comprehension_report.md) (0 Blocker, 5 Major, 3 Nit)
- **Stage 7 — Critic Review (lines 1–318):** [critic_report.md](../notes/artifacts/critic_report.md) (**1 Blocker**, 8 Major, 9 Nit)
- **Stage 8 — Intermediate Zoom Out:** [intermediate_zoom_out_report.md](../notes/artifacts/intermediate_zoom_out_report.md) (**1 Blocker**, 5 Major, 1 Nit)
- **Stage 9 — Implementation Readiness (lines 319–423):** [implementation_readiness_report.md](../notes/artifacts/implementation_readiness_report.md) (**2 Blocker**, 11 Major, 4 Nit)

In Stage 5, `egm-zoom-out` hit the nail squarely on the head with **Blocker #1**: the entire Option C architecture—single stdio process, zero duplicate tools, clean shadowing of global `"agentsview"`—depended on **unverified Antigravity runtime behaviour** listed in Open Questions 1 & 2. It explicitly urged testing those 18 lines of static JSON in Antigravity before writing a dedicated `internal/` package and three-subcommand CLI.

On a production feature, this is where you stop and run `/egm-resolve` (or test those 18 lines of JSON first). For the sake of seeing the full end-to-end tutorial run, we clicked straight through and decided to implement it as written anyway.

---

## Step 6: Implement, Build, and Install AgentsView

Start a **new conversation** (`b88e9a30`) and hand the spec to Antigravity:

```text
Implement @docs/designs/antigravity-project-plugin.md
```

Antigravity implemented the entire feature cleanly in a single pass, landing commit `ba5feb792` (`feat(cli): add project-scoped Antigravity plugin CLI`, **12 files changed, `+2110/-8`**):

- `internal/antigravityplugin/` (`plugin.go`, `plugin_test.go`, `EGM.md`) + `internal/EGM.md` routing
- `cmd/agentsview/agent_antigravity.go`, `agent_antigravity_test.go`, `agent_setup.go`, `cli_search.go`, shared `gitRootDir` in `skills.go`, and `cmd/agentsview/EGM.md`
- Documentation updates in `docs/mcp.md` and `docs/commands.md`

It built a temporary test binary in `/tmp`, smoke-tested `install --json`, `check --json`, and `remove --json` against a temporary git repo, ran `go test -tags fts5 -count=1 ./internal/antigravityplugin ./docs`, targeted `cmd/agentsview` tests, `go vet -tags fts5 ./...`, and `make lint-config-check lint-sql`, and cleaned up the temporary files.

![Verification summary after implementing the Antigravity project plugin CLI](../notes/screenshots/EGM-built-app.png)

Notice the verification caveats reported right in that output—and worth watching on your own machine:

- `golangci-lint`, `nilaway`, and `prek` were not installed in the environment.
- Running the entire `go test -tags fts5 ./... -short` suite inside the sandbox hit unrelated sandbox restrictions (loopback sockets, `~/.claude`, DNS).
- `bash scripts/check-docs.sh` passed Markdown source checks, while Zensical `--strict` choked on two relative `../../EGM.md` links inside `docs/designs/antigravity-project-plugin.md` because `docs/designs/` isn't excluded by `zensical-docs.sh`.
- Live Antigravity workspace reload verification had not happened yet.

Now tell Antigravity to compile the full release binary (Svelte frontend + CGO SQLite FTS5) and install it atomically into `~/.local/bin/agentsview`:

```text
Please install agentsview in $HOME/.local/bin/agentsview
```

![Building make build-release and installing atomically to ~/.local/bin/agentsview](../notes/screenshots/EGM-built-binary-install.png)

That ran `make build-release` (`npm ci && npm run build` -> `internal/web/dist` -> `CGO_ENABLED=1 go build -tags fts5 ...`), staged the binary via `mktemp` + `chmod 755` + `mv -f` to `~/.local/bin/agentsview` (`v0.50.0-69-gba5feb792`), and removed the intermediate binary from the repo root.

In a separate shell, start the updated daemon:

```console
$ agentsview serve
  Opening database...
  Opening database completed in 4ms
  Updating database schema and indexes...
  Updating database schema and indexes completed in 107ms
  Initializing full-text search...
  Initializing full-text search completed in 4ms
  Migrating database columns...
  Migrating database columns completed in 12ms
  Updating database indexes and triggers...
  Updating database indexes and triggers completed in 4ms
  Finalizing database setup...
  Finalizing database setup completed in 64ms
Port 8080 in use, using 8081
agentsview v0.50.0-69-gba5feb792 listening at http://127.0.0.1:8081 (started in 254ms)
Database: ~/.agentsview/sessions.db
Watching 21 directories for changes (12 shallow) (5ms)
```

---

## Step 7: Install the Project Plugin, Hit the Live Gotchas, and Review the Traces

In a separate workspace you want to inspect with Antigravity (for example, this tutorial repository), verify your newly built binary and install the **config-only** workspace plugin (no skills, rules, or hooks—just `.agents/plugins/agentsview-traces/plugin.json` and `mcp_config.json`):

```bash
$HOME/.local/bin/agentsview version
$HOME/.local/bin/agentsview agent antigravity --help
$HOME/.local/bin/agentsview agent antigravity install
```

Open that workspace in Antigravity and ask it to inspect your `agentsview` traces—and watch two real-world gotchas fire immediately.

### Gotcha 1: Restart the MCP Server After Upgrading the Binary

When we called `get_memory_status` and `search_content` in Antigravity right after installing `v0.50.0-69-gba5feb792`, every single MCP call failed with:

```text
daemon API version 55 is incompatible with client API version 54; restart the daemon after upgrading AgentsView
```

Because `agentsview serve` upgraded the background daemon to API v55 while Antigravity was still holding an older `agentsview mcp` child process on API v54 in memory, the two refused to talk. Until you restart/refresh the `agentsview` MCP server inside Antigravity (or run `agentsview daemon restart`), MCP tools stay wedged—even though the CLI (`agentsview session list`, `agentsview session messages`) works fine against the daemon directly.

### Gotcha 2: Goldfish Blocker #1 Settled Empirically

Once we restarted the MCP servers in Antigravity, the live environment settled **Open Question 1** from [antigravity-project-plugin.md](../notes/artifacts/antigravity-project-plugin.md) in a single glance.

Antigravity **did not** shadow global `"agentsview"` with the workspace plugin's `"agentsview"` key. Instead, it **namespaced the plugin server as `<plugin-name>_<server-key>`**, running both servers side by side in the same session:

- `agentsview` — the global `--profile memory` server (**5 tools**)
- `agentsview-traces_agentsview` — the workspace plugin's full-profile server (**23 tools**: `get_usage_summary`, `get_session_usage`, `get_child_sessions`, `get_quality_signals`, `get_recent_edits`, `get_friction_digest`, `get_session_overview`, and more—plus the 5 duplicated memory tools)

In hindsight, `egm-zoom-out` was completely right: Option C's single-server shadowing hypothesis did not hold up in Antigravity, and testing the 18 lines of JSON up front would have caught it before writing `internal/antigravityplugin`. At the same time, Antigravity's automatic `<plugin>_<server>` namespacing meant the plugin *did* avoid clobbering global `agentsview` and exposed all 23 full-profile trace tools right away.

### What the Full Traces Actually Showed

With `agentsview-traces_agentsview` live, querying `get_usage_summary`, `get_session_usage`, `get_child_sessions`, and `get_quality_signals` across the `2026-12-08` `agentsview` project sessions gave a crystal-clear accounting of the entire day:

- **Totals:** **503 sessions** (7 top-level + **496 subagents**), **US$132.98** computed cost, **85.5% cache hit rate** (saving **US$392.45** compared to uncached pricing), **42.1M** uncached input tokens, **247.6M** cache-read tokens, and **5.47M** output tokens across `gemini-4-hydrogen` and `gemini-4-neon`.
- **Where the cost actually went:** Bootstrapping `EGM.md` (`efb79104`) spawned **478 subagents** (52 direct) and accounted for **US$103.67 (78.0%)** of the day's spend. Implementing the entire 12-file CLI feature and building the release binary (`b88e9a30`) cost **US$5.50**—less than the five-stage Goldfish review (`1e1d89c5`, **US$6.09**) and less than half of brainstorming and drafting (`a53f98a1`, **US$13.26**).
- **Quality & health:** All 7 top-level sessions earned **Grade A** (average health score **98.3**), with **0** compactions, **0** edit churn, **0** frustration markers, and **0** runaway tool loops.

| Session | Stage | Subagents | Output Tokens | Peak Context | Computed Cost |
| :--- | :--- | -: | -: | -: | -: |
| `efb79104` | EGM Bootstrap + Drift Report + Fix | 478 (52 direct) | 4,858,031 | 513,313 | US$103.67 |
| `bb06ce7e` | `agentsview-elephant` Skill + `git pull` + Fork | 0 | 32,757 | 131,591 | US$2.62 |
| `bc98d201` | *(Abandoned)* Over-scoped Brainstorm #1 | 0 | 25,446 | 238,114 | US$1.67 |
| `a53f98a1` | Interop #2 + Brainstorm + `/egm-draft` + Spec | 8 | 238,374 | 374,338 | US$13.26 |
| `2530f2dd` | *(Failed)* Standalone `/egm-draft` in new chat | 0 | 1,480 | 37,807 | US$0.17 |
| `1e1d89c5` | Five-Stage Goldfish Review | 10 | 227,809 | 324,293 | US$6.09 |
| `b88e9a30` | Implement + `make build-release` + Install | 0 | 83,848 | 308,128 | US$5.50 |
| **Total** | **All `2026-12-08` `agentsview` traces** | **496** | **5,467,745** | — | **US$132.98** |

---

## Step 8: Takeaways and Troubleshooting

### Five Lessons from Running EGM End-to-End

1. **Test runtime assumptions before building CLI scaffolding.** If a spec hinges on how an external host loads 20 lines of JSON (like Option C MCP shadowing), run that 60-second empirical test before writing a new `internal/` package.
2. **Expect `/egm-bootstrap` to be your biggest one-time cost.** Mapping 152 directories with parallel subagents, verifiers, and drift fixers cost **US$103.67** (78% of the run), while implementing from the vetted spec cost **US$5.50**.
3. **Keep `/egm-brainstorm` and `/egm-draft` in the same thread; isolate `/egm-review` and Implementation.** `/egm-draft` expects `concepts_brief.md` in the current conversation's artifact directory, whereas `/egm-review` and implementation want clean context windows.
4. **Always wire `agentsview-elephant` right after bootstrapping.** Keeping contracts in `EGM.md` prevents merge conflicts with `README.md`, and adding `.agents/skills/<project>-elephant/SKILL.md` + an `AGENTS.md` rule ensures Antigravity actually reads them.
5. **Restart Antigravity's MCP servers whenever you replace the `agentsview` binary.** Daemon API bumps (like v54 -> v55) leave existing stdio MCP subprocesses stranded until refreshed.

### Troubleshooting

| Symptom | Likely Cause | Fix |
| :--- | :--- | :--- |
| `daemon API version 55 is incompatible with client API version 54` | Installed a newer `agentsview` binary while Antigravity is still running the old stdio MCP process | Restart/refresh the `agentsview` MCP server in Antigravity (or run `agentsview daemon restart`) |
| Workspace plugin shows up as `agentsview-traces_agentsview` alongside `agentsview` | Antigravity namespaces plugin MCP servers as `<plugin-name>_<server-key>` instead of shadowing global keys | Use `agentsview-traces_agentsview` for full trace review, or temporarily toggle off the global `agentsview` memory server if you want a single process |
| `/egm-draft` says `No concepts_brief.md or discussion_summary.md was found` | Opened a fresh conversation after `/egm-brainstorm` | Switch back to the `/egm-brainstorm` conversation where `concepts_brief.md` was created and run `/egm-draft` there |
| `git pull origin` stops on diverged branches after `/egm-bootstrap` | Local `EGM.md`/skill commits and new upstream commits on `origin/main` with `pull.rebase` unset | Run `git pull --rebase origin` to replay your local commits cleanly on top of upstream |
| `EGM.md` contracts exist, but Antigravity greps raw source anyway | No `.agents/skills/*-elephant/SKILL.md` or `AGENTS.md` pointer | Add the Elephant skill and an `AGENTS.md` rule requiring agents to load it before searching files |
| `agentsview agent antigravity install` fails outside a git repo | `resolveAntigravityProjectRoot` requires a git root unless `--dir` is passed | Run from inside your repository or pass `--dir /path/to/workspace` |
