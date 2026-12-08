# Run through notes

## Setup

![AGY Customisations](screenshots/AGY-Customisations-EGM.png)

- Install EGM in AGY, see above for where to find the EGM package
- Rest of the requirements from https://domesticmouse.github.io/agentsview-tutorial/tutorial/#prerequisites

## Pre-work

For AgentsView to make sense, you need some Agy traces for it to view.
If you haven't used Agy before, send it off to do some work.
Create a new project in a temporary directory, and ask it build something.

```text
Build a Python backed website. Use HTMX for interactivity. Use SQLite for database.
```

Please change this prompt as you see fit.
Change the language, the task, the technology.
The only requirement is that there has been AGY activity on this machine to review.

## Install AgentsView

Install [AgentsView](https://www.agentsview.io/).
Follow the [Quickstart](https://www.agentsview.io/docs/quickstart/).

Run the app:

```console
agentsview serve
```

![AgentsView Serve](screenshots/AgentsView-serve.png)

You will see a link to localhost, which when clicked will show a shiny UI.
This UI will enable you to review what your harness is doing.

![AgentsView UI](screenshots/AgentsView-UI.png)

This is great, but it would be better if AGY could use this information.
Unfortunately, AgentsView has
[MCP support for Claude Code and friends](https://www.agentsview.io/docs/mcp/)
but not Antigravity.

Let's fix that.

## Clone the upstream repo

```console
git clone https://github.com/kenn-io/agentsview.git
cd agentsview
```

- Open in Antigravity Desktop App or `agy` CLI App.
- Open in your `$EDITOR` for reviewing what Agy is up to.

## Setup `agentsview` as a project in Agy

Add an Agy project with `agentsview` as the working directory.
How depends on which app you use. For `agy`, just run the CLI app in the directory.
For the Agy Desktop app, create a project, and add the `agentsview` directory to the project.

## Start EGM flow

Bootstrap the Elephant Goldfish Model (`efb79104`):

```text
/egm-bootstrap
```

EGM will ask you which directory to map. Go with the root of the project (`.`).

![Which directory to EGM?](screenshots/EGM-Which-Directory.png)

EGM will ask you a question about how deep to go. Go all the way (`Yes, proceed with full tree bootstrapping`).

![Fully bootstrap EGM?](screenshots/EGM-Full-Bootstrap.png)

EGM will ask where to store the bootstrap notes.
Choose `EGM.md` so you don't pollute the human-maintained `README.md` files, though it will have downstream impacts that we will need to work around.

![Where to store EGM Bootstrap info?](screenshots/EGM-Where-to-store-bootstrap-info.png)

EGM will then kick off a bunch of subagents to work over the codebase.
While the UI highlights the 16 parallel workers, the trace shows it first launched 16 read-only `egm-bootstrap-orchestrator` subagents, hit the read-only constraint, and relaunched 16 write-enabled `egm-worker` subagents—followed by 5 verifiers, 8 drift reviewers, and 7 drift fixers (**52 direct child sessions / 478 subagent sessions** in total), generating **152 `EGM.md` files** (`+5,198` lines).

![EGM Bootstraps 16 subagents across the codebase](screenshots/EGM-16-Subagents.png)

Once the workers and verifiers complete their work, you will be asked if you want to run a Drift report.
The drift report is to find out if the subagents did their job correctly, or if things need to be fixed.

![Run the EGM Drift report?](screenshots/EGM-Drift-Report.png)

Yes. Always run the drift report. It found **39 contracts with verified drift** out of 152.

![EGM Drift Report results](screenshots/EGM-Drift-Report-Results.png)

Here is the pre-fix [Drift Report](artifacts/2026-12-08_DRIFT_REPORT.md) snapshot (capturing the 39 flagged contracts before fixes were applied).

Ask for the issues to be fixed.

```text
Please fix
```

Seven parallel drift-fixer subagents patched all 39 contracts down to **0 remaining drift**.

Ask Agy to commit these changes.

```text
git commit
```

Agy will stage all 152 `EGM.md` files and write an informative commit message (`2dbbf5733`, rebased later to `692dd66cb`).

![Agy staging files](screenshots/EGM-git-commit.png)

## Making sure AGY Uses the EGM Bootstrap info

Start a new conversation. For `agy` CLI, use the `/clear` command.
For Agy Desktop click the `+` button next to the project.
This is to reduce context pressure, and clarify the context before starting a new task.

Writing all of the information to `EGM.md` files means that the `README.md` files have not been clobbered.
Which is nice for being able to upstream fixes, or merge changes from upstream.

Unfortunately, AGY will not automatically use this information.
So we are going to encourage AGY to review these files before looking at code.

```text
/agy-customizations /egm-bootstrap
Please add a skill to the project to make Antigravity load the AgentsView EGM architectural map,
subsystem contracts, and active design specs before exploring or modifying code.
```

See [SKILL.md](artifacts/SKILL.md) for the initial `agentsview-elephant` skill snapshot (commit `651322a67`, before the follow-up prompt tightened both `AGENTS.md` and `SKILL.md`).

Now to enforce usage and maintenance of the `EGM.md` files.

```text
/agy-customizations
Make sure that this skill is referred to before searching files.
After modifying public symbols, flags, schemas, or invariants, update the corresponding `EGM.md` contracts and run this skill.
```

Agy updates `AGENTS.md` (`c9e82a195`) to refer to the skill and tightens `SKILL.md` to require running it before searching files.
To test the situation, let's deal with the fact that changes have probably landed upstream while you were busy doing all of this.

```text
git pull origin
```

Because local `main` had 3 EGM/skill commits and `origin/main` had advanced by 5 commits with `pull.rebase` unset, `git pull origin` stopped and asked how to reconcile them. Choosing **`git pull --rebase origin`** rebased the 3 local commits cleanly onto `890afb1c9` -> `38ace58c1`.

Now that you have a clean upstream state, time to fork.
Or moreover, have Agy fork and re-parent this repo.

```text
Please use `gh` to create a fork of this repo in github.com/<your-user>, reparent origin to my fork and upstream to kenn-io/agentsview, and push.
```

![Git repo reparenting](screenshots/Git-reparent.png)

## Brainstorming how to make AgentsView work nicely with Agy

We can use Agy's Skills, which are executable documentation, to make the AgentsView codebase work with Agy.
Start a new conversation. Use `/clear` or `+` as appropriate for your platform.

Note from the traces: the first attempt (`bc98d201`) started with a read-only `/agy-customizations` review followed by an ambitious `/egm-brainstorm` covering native plugins, skills, `agent setup`, and `doctor memory`. That ran straight into `go.kenn.io/kit` (out of scope) and `plugins/agentsview-memory/` collisions, so it was abandoned in favour of a cleaner restart in `a53f98a1`:

```text
/agy-customizations please review this codebase for interoperability with Antigravity.
Make no changes.
```

The purpose of this prompt is to load the context with information about changes that are required.
Think of this as the research step. Next, brainstorming:

```text
/egm-brainstorm Add Antigravity support to this codebase.
```

Brainstorm asks clarifying questions one at a time. Over seven turns, we narrowed the scope to: full trace review (not just `--profile memory`), configured via the `agentsview` CLI as a git-safe project plugin for single-machine use, registered under a separate name and containing just the config. Selecting **"Review with Goldfishes"** kicked off 7 parallel Goldfish reviewers directly (since `egm-synthesizer` lacked nested subagent tools) and generated the [Concept Brief](artifacts/concepts_brief.md) inside `/egm-brainstorm`.

> **Gotcha from the trace (`2530f2dd`):** Do **not** open a new conversation to run `/egm-draft`. An accidental fresh chat failed because `concepts_brief.md` lives in the brainstorm conversation's artifact directory, not in the workspace. Stay in the **same** conversation (`a53f98a1`) for `/egm-draft`.

Ask EGM to draft a spec from the Concept Brief by running `/egm-draft` in that same conversation:

```text
/egm-draft
```

![EGM Draft a Spec](screenshots/EGM-draft-spec.png)

Step 2 creates the initial [Design Draft](artifacts/design_draft.md) (the 76-line Overview & Goals snapshot) ready for review.

![Rubber stamping the Design Draft](screenshots/EGM-design-draft-approval.png)

At Step 3 (before drafting the Technical Plan), three design-decision questions **reversed** `concepts_brief.md`:
1. **Option C:** Reuse `"agentsview"` as the MCP server key to attempt workspace shadowing over global `--profile memory` (instead of a separate `"agentsview-traces"` key).
2. **Option A:** Place the CLI under `agentsview agent antigravity` (`install`, `check`, `remove`).
3. **Option A:** Leave `internal/mcp` unchanged.

After approving the Technical Plan, Alternatives Considered, and Detailed Implementation Plan, Step 6.1 reconciliation flagged the server-key contradiction against `concepts_brief.md`; we chose to keep Option C and commit the full 423-line [specification](artifacts/antigravity-project-plugin.md) (`docs/designs/antigravity-project-plugin.md`, commit `6b44033a1`).

![Approval of technical plan](screenshots/EGM-technical-plan-approval.png)

This is where, on a real project, you would socialise this document and get buy-in from your team that this design is appropriate.

## Goldfish Review of the Spec

Start a new conversation. For `agy` CLI, use the `/clear` command.
For Agy Desktop click the `+` button next to the project.

Starting a clean conversation is required to give the goldfish a clean context to work in.

```text
/egm-review @docs/designs/antigravity-project-plugin.md
```

The system will ask if you want to supply context for the goldfish review pass.
Tell it to proceed as is.

![EGM Goldfish review commencing](screenshots/EGM-Goldfish-review.png)

The Goldfish review will ask for the style of review you want. Choose interactive.

![EGM Goldfish review mode](screenshots/EGM-Goldfish-review-mode.png)

The Goldfish reviews proceed in stages across 10 subagent runs.
In a proper review, you would be advised to action the items they reveal (especially Blocker #1 warning that workspace shadowing of `"agentsview"` was unverified at runtime).
For the sake of the run-through, we kept moving forward, come what may.

- Stage 5 review generated [Zoom Out Report](artifacts/zoom_out_report.md) (1 Blocker, 7 Major, 2 Nit),
- Stage 6 review generated [Comprehension Report](artifacts/comprehension_report.md) (0 Blocker, 5 Major, 3 Nit),
- Stage 7 review generated [Critic Report](artifacts/critic_report.md) (1 Blocker, 8 Major, 9 Nit),
- Stage 8 review generated [Intermediate Zoom Out Report](artifacts/intermediate_zoom_out_report.md) (1 Blocker, 5 Major, 1 Nit), and
- Stage 9 review generated [Implementation Readiness Report](artifacts/implementation_readiness_report.md) (2 Blocker, 11 Major, 4 Nit).

Reading these, we should not proceed without making revisions to the plan. But no...

## Implementation

Start a new conversation. For `agy` CLI, use the `/clear` command.
For Agy Desktop click the `+` button next to the project.

Let's implement it anyway.

```text
Implement @docs/designs/antigravity-project-plugin.md
```

This implements and commits the 12-file feature (`ba5feb792`, `+2110/-8`), adds `internal/antigravityplugin` and `agentsview agent antigravity`, updates `EGM.md` and `docs/`, and runs a smoke test using a temporary `/tmp` binary (deleted afterward). Note the skipped/failed checks reported in the trace: `golangci-lint`/`nilaway`/`prek` were missing, sandboxed short tests failed in unrelated packages, Zensical `--strict` failed on relative `../../EGM.md` links inside `docs/designs/antigravity-project-plugin.md`, and live Antigravity reload was not tested yet.

![EGM builds the app](screenshots/EGM-built-app.png)

Next, ask AGY to build the release binary (`make build-release`) and atomically install it in an appropriate location (`$HOME/.local/bin/agentsview`).

```text
Please install agentsview in $HOME/.local/bin/agentsview
```

![EGM built binary install](screenshots/EGM-built-binary-install.png)

In a separate shell, you can run up the installed binary, and look at the resulting UI.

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

## Installing it for use in AGY

In a new directory, install the config-only Antigravity workspace plugin (`plugin.json` and `mcp_config.json`, no skills).
Add this new directory as a project in Agy.

```console
$HOME/.local/bin/agentsview version
$HOME/.local/bin/agentsview agent antigravity --help
$HOME/.local/bin/agentsview agent antigravity install
```

## Bonus: Setting up AgentsView Plugin to debug itself

The magic of AI development kicks in once the AI can verify it's own work.
In this step you will close this loop in Antigravity with agentsview to debug issue's in AgentsView's handling of Antigravity prompts.

Currently AgentsView uses a plain markdown renderer to render the prompts.
However, if you use Antigravity's Quote functionality to refer to part of a response in a new prompt, the AgentsView renderer breaks.
So, install the AgentsView agent support in the agentsview development environment, and have it debug itself.

Start a new conversation in the agentsview Antigravity project and, enter the following prompt:

```text
Please install the agentsview plugin in this project.
```

### Side quest: Prek

The AgentsView project is configured to use Prek for Git hooks. 
I asked Antigravity to research Prek when it asked for clearance to run the tool, which I knew was not installed.
Antigravity researched the tool, and I installed it in a console window using `brew`.

```console
$ brew install prek
==> Downloading bottle manifests
✔︎ Bottle Manifest prek (0.6.1)                                                                                                      Verified     15.1KB/ 15.1KB
==> Fetching downloads for: prek
✔︎ Bottle prek (0.6.1)                                                                                                               Downloaded    5.4MB/  5.4MB
==> Pouring prek--0.6.1.arm64_golden_gate.bottle.tar.gz
🍺  /opt/homebrew/Cellar/prek/0.6.1: 12 files, 11.3MB
==> Caveats
zsh completions have been installed to:
  /opt/homebrew/share/zsh/site-functions
```

### Back to the main adventure: Dealing with Quotes

Prompt Antigravity to debug itself.

```text
There is an issue with AgentsView when it renders prompts that contains quotes. Let me include a quote from your response to the previous prompt so you can debug by inspecting the trace for this conversation. 

Quote: [Quote](textBlock;label:Quote:Git%20status%3A%20Working%20tree%20is%20clean%3B%20no%20tracked%20files%20were%20modified%2C%20so%20no%20new%20commit%20was%20made.) 
```

As a result of this prompt, Antigravity inspects the code, looks at the current traces, and finds more issues.
Encourage Antigravity to fix all the issues.

Once the fix is complete, update the installed version:

```text
Please install at $HOME/.local/bin/agentsview
```

This will cause Antigravity to build and install an updated version of AgentsView, this time with working quotes in prompts.
Once it is installed, restart any running AgentsView processes, including the MCP server inside of Antigravity.
For me, this required restarting Antigravity to update the AgentsView MCP server and the AgentsView process I was running in a shell for the AgentsView Web UI.

## Side quest, part 2

Now that Prek is installed, attempting to push the updated repo fails on git pre-submit hooks. 
On the upside, asking Antigravity to push this update will force Antigravity to debug the debug hook issue.
The joy of having an LLM debug everything!

## Back to the main adventure, again

The pre-commit hooks raised issues. Have Agy fix the issues the pre-commit hooks found. 
This is prime example of adding guard rails to force an LLM to conform to a best practice.

### Live verification & empirical findings

1. **Restart the MCP server after upgrading the binary:** Already-running Antigravity sessions keep the old stdio MCP client alive and fail with `daemon API version 55 is incompatible with client API version 54` until you restart the `agentsview` MCP server in Antigravity (or run `agentsview daemon restart`).
2. **Goldfish Blocker #1 settled empirically:** Once restarted, Antigravity **did not** shadow the global `agentsview` MCP server. Instead, it namespaced the workspace plugin server as `agentsview-traces_agentsview` (**23 full-profile tools**) alongside global `agentsview` (**5 memory-profile tools**).

## Trace Summary (2026-12-08)

Using `agentsview-traces_agentsview` (`get_usage_summary`, `get_session_usage`, `get_child_sessions`, `get_quality_signals`) across the 2026-12-08 `agentsview` project traces:

- **Totals:** **503 sessions** (7 top-level + **496 subagents**), **US$132.98** computed cost, **85.5%** cache hit rate (saving **US$392.45** vs. uncached), **42.1M** uncached input tokens, **247.6M** cache-read tokens, **5.47M** output tokens.
- **Health:** All 7 top-level sessions scored Grade **A** (average **98.3**), 0 compactions, 0 edit churn, 0 runaway tool loops.

| Session | Stage | Subagents | Output Tokens | Peak Context | Computed Cost |
| :- | :- | -: | -: | -: | -: |
| `efb79104` | EGM Bootstrap + Drift Report + Fix | 478 (52 direct) | 4,858,031 | 513,313 | US$103.67 |
| `bb06ce7e` | `agentsview-elephant` Skill + `git pull` + Fork | 0 | 32,757 | 131,591 | US$2.62 |
| `bc98d201` | *(Omitted)* Abandoned Brainstorm #1 | 0 | 25,446 | 238,114 | US$1.67 |
| `a53f98a1` | Interop #2 + Brainstorm + `/egm-draft` + Spec | 8 | 238,374 | 374,338 | US$13.26 |
| `2530f2dd` | *(Omitted)* Failed standalone `/egm-draft` | 0 | 1,480 | 37,807 | US$0.17 |
| `1e1d89c5` | 5-Stage Goldfish Review | 10 | 227,809 | 324,293 | US$6.09 |
| `b88e9a30` | Implement + `make build-release` + Install | 0 | 83,848 | 308,128 | US$5.50 |
| **Total** | **All 2026-12-08 `agentsview` traces** | **496** | **5,467,745** | — | **US$132.98** |
