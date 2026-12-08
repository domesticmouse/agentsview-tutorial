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

You will see a a link to localhost, which when clicked will show a shiny UI.
This UI will enable you to review what your harness is doing.

![AgentsView UI](screenshots/AgentsView-UI.png)

This is great, but it would be better if AGY could use this information.
Unfortunately, AgentView has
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

Bootstrap the Elephant Goldfish Model

```text
[egm-bootstrap](slashCommand;egm-bootstrap) 
```

EGM will ask you which directory to map. Go with the root of the project.

![Which directory to EGM?](screenshots/EGM-Which-Directory.png)

EGM will ask you a question about how deep to go. Go all the way.

![Fully bootstrap EGM?](screenshots/EGM-Full-Bootstrap.png)

EGM will ask where to store the bootstrap notes.
I'd suggest not to pollute the README.md files, but it will have downstream impacts that we will need to work around.

![Where to store EGM Bootstrap info?](screenshots/EGM-Where-to-store-bootstrap-info.png)

EGM will then kick off a bunch of sub agents to work over the codebase.

![EGM Bootstraps 16 subagents across the codebase](screenshots/EGM-16-Subagents.png)

Once the 16 subagents complete their work, you will be asked if you want to run a Drift report.
The drift report is to find out if the subagents did their job correctly, or if things need to be fixed.

![Run the EGM Drift report?](screenshots/EGM-Drift-Report.png)

Yes. Always run the drift report. It will (probably) find things that need fixing. 

![EGM Drift Report results](screenshots/EGM-Drift-Report-Results.png)

Ask for the issues to be fixed. 

```text
Please fix
```

If you want to dive into the details, here is an example [Drift Report](artifacts/2026-12-08_DRIFT_REPORT.md).

Ask Agy to commit these changes.

```text
git commit
```

Agy will do the required work of adding files to the change set, and then writing an informative commit message.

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
[agy-customizations](slashCommand;agy-customizations) [egm-bootstrap](slashCommand;egm-bootstrap)
Please add a skill to the project to make Antigravity load the AgentsView EGM architectural map,
subsystem contracts, and active design specs before exploring or modifying code. 
```

See [SKILL.md](artifacts/SKILL.md) for an example of the generated skill file.

Now to enforce usage and maintenance of the `EGM.md` files.

```text
[agy-customizations](slashCommand;agy-customizations) Make sure that this skill is referred to before searching files.
After modifying public symbols, flags, schemas, or invariants, update the corresponding `EGM.md` contracts and run this skill.
```

Agy will update the `AGENTS.md` file to refer to the skill, and it may update the skill as well.
To test the situation, let's deal with the fact that changes have probably landed upsteam while you were busy doing all of this.

```text
git pull origin
```

Now that you have a clean upstream state, time to fork.
Or moreover, have Agy fork and re-parent this repo.

```
Please use `gh` to create a fork of this repo in github.com/<your-user>, reparent origin to my fork and upstream to kenn-io/agentsview, and push.
```

![Git repo reparenting](screenshots/Git-reparent.png)

## Brainstorming how to make AgentsView work nicely with Agy

We can use Agy's Skills, which are executable documentation, to make the AgentsView codebase work with Agy.
Start by starting a new conversation. Use `/clear` or `+` as appropriate for your platform.

```text
[agy-customizations](slashCommand;agy-customizations) please review this codebase for interoperability with Antigravity.
Make no changes.
```

The purpose of this prompt is to load the context with information about changes that are required.
Think of this as the research step. Next, planning.

```text
[egm-brainstorm](slashCommand;egm-brainstorm) Add Antigravity support to this codebase.
```

Brainstorm will ask you question to clarify changes. Answer as appropriate. No mistakes here.
Once you have finished brainstorming, draft a specification.
You will have to fight the goldfish on the way.

```text
[egm-brainstorm](slashCommand;egm-draft)
```

This will create a [Concept Brief](artifacts/concepts_brief.md) artifact.
There are issues in this brief that you should probably resolve before moving ahead, but in the interests of time we are going to steam roll.
Ask EGM to draft a spec from the Concepts Brief by running `/egm-draft`.

```text
[egm-draft](slashCommand;egm-draft)
```

![EGM Draft a Spec](screenshots/EGM-draft-spec.png)

This will create a [Design Draft](artifacts/design_draft.md) ready for you to review.

![Rubber stamping the Design Draft](screenshots/EGM-design-draft-approval.png)

After a bunch of increasingly detailed questions, you will have a technical plan.

![Approval of technical plan](screenshots/EGM-technical-plan-approval.png)

As an end result of this process, EGM generates a full [specification](artifacts/antigravity-project-plugin.md), ready for review.
This is where, on a real project, you would socialise this document and get buy in from your team that this design is appropriate.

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

The Goldfish reviews proceed in stages.
In a proper review, you would be advised to take the content of these reports and action the items they reveal.
For the sake of the project, I'm still just moving forward, come what may.

- Stage 5 review generated [Zoom Out Report](artifacts/zoom_out_report.md),
- Stage 6 review generated [Comprehension Report](artifacts/comprehension_report.md),
- Stage 7 review generated [Critic Report](artifacts/critic_report.md),
- Stage 8 review generated [Intermediate Zoom Out Report](artifacts/intermediate_zoom_out_report.md), and
- Stage 9 review generated [Implementation Readiness Report](artifacts/implementation_readiness_report.md).

Reading these, we should not proceed without making revisions to the plan. But no...

## Implementation

Start a new conversation. For `agy` CLI, use the `/clear` command.
For Agy Desktop click the `+` button next to the project.

Let's implement it anyway.

```text
Implement @docs/designs/antigravity-project-plugin.md
```

This will build the command line binary.

![EGM builds the app](screenshots/EGM-built-app.png)

Ask AGY to install the app in an appropriate location.
For me, the best place is `$HOME/.local/bin/agentsview`.
Ask Agy to walk you through the options for where to install it on your OS.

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
Database: /Users/brett/.agentsview/sessions.db
Watching 21 directories for changes (12 shallow) (5ms)
```

## Installing it for use in AGY

In a new directory, configure the Agent Skills for agentsview.
Add this new directory as a project in Agy.

```console
$HOME/.local/bin/agentsview version
$HOME/.local/bin/agentsview agent antigravity --help
$HOME/.local/bin/agentsview agent antigravity install
```

You can now ask Antigravity to inspect traces in conversations or Antigravity projects.

```text
Please review the traces in the project named agentsview.
```
