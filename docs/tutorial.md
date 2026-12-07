# Adapting AgentsView for Google Antigravity

This tutorial walks through adapting [`kenn-io/agentsview`](https://github.com/kenn-io/agentsview) for Google Antigravity—by prompting Antigravity itself step-by-step—from cloning the upstream repository to running a working `agentsview` MCP server with full prompt rendering (inline quotes, `@` mentions, and `/` command chips).

Every prompt, file path, symbol name, verification command, and gotcha in this guide comes directly from the recorded adaptation sessions.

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
| **Memory Plugin** | `.claude-plugin/plugin.json`, `.codex-plugin/plugin.json`, `.mcp.json`, nested `hooks/hooks.json` | Native root `plugin.json`, `mcp_config.json`, flat root `hooks.json` |
| **Hook Contract** | Empty stdout on `SessionStart` | JSON `{}` stdout from `session-start.sh` and `memory session-start --hook` |
| **CLI Setup & Skills** | Supports only `claude` and `codex` | `HarnessAgy` (`~/.gemini/config/skills`), `agent setup --agent agy`, and `doctor memory` checks |
| **User Prompt Parsing** | `antigravityUserInputText` returns on the first non-empty text chunk, dropping quotes, `@` mentions, and trailing text | Full `items` reconstruction (`antigravityPromptBuilder`, `antigravityScopeItemText`), CLI metadata expansion, and `dataVersion` `209` → `210` upgrade |
| **Frontend Rendering** | Plain Markdown rendering without prompt token chips | `.prompt-chip--command`, `.prompt-chip--mention`, and user blockquote styling |

### End-to-End Workflow

```mermaid
flowchart TD
  A["Step 1: Clone kenn-io/agentsview<br/>Optional /egm-bootstrap + Drift Fix + Fork"] --> B["Step 2: Audit Interop<br/>Prompt: /agy-customizations review"]
  B --> C["Step 3: Implement Native Support<br/>Plugin manifests, HarnessAgy, agent setup, doctor"]
  C --> D["Step 4: Build & Wire MCP<br/>Frontend + fts5 binary + agent setup --agent agy"]
  D --> E["Step 5: Document Fork<br/>Update README.md for source builds"]
  E --> F["Step 6: Live-Debug Rendering<br/>Built-in browser repro + parser/dataVersion 210 + UI chips"]
  F --> G["Step 7: Rebuild & Refresh MCP<br/>Atomic install + respawn stdio MCP subprocess"]
```

### Summary of Steps

| Step | Key Prompt to Antigravity | Main Artifacts Changed | Verification Checkpoint |
| :--- | :--- | :--- | :--- |
| **1** | `/egm-bootstrap`, `please fix`, `gh` fork prompt | 152 `EGM.md` contracts, `origin`/`upstream` remotes | `go test -tags fts5 ./docs ./internal/skills/...` passes; clean rebase & push |
| **2** | `Please review this codebase for interoperability with /agy-customizations` | Read-only compatibility report | Staging trap, hook schema, and `~/.gemini/config/` gaps identified |
| **3** | `Please make this tool easily usable from Antigravity` | `plugins/agentsview-memory/`, `internal/skills/`, `cmd/agentsview/` (20 files) | `go vet` + focused `internal/skills` and `cmd/agentsview` tests pass |
| **4** | `I have an older version of this tool installed in ~/.local/bin/agentsview` | Embedded frontend + `~/.local/bin/agentsview` + `~/.gemini/config/` | `agentsview agent setup --agent agy --check` prints 3× `ok` |
| **5** | `Please update @README.md . Please note that this fork includes support for Google Antigravity` | `README.md` | `python3 docs/scripts/check_markdown_sources.py` passes |
| **6** | Debug prompts + built-in browser URL + `@README.md` | `antigravity.go`, `antigravity_cli.go`, `db.go`, `markdown.ts`, `MessageContent.svelte` | Targeted Go parser/db/sync tests + `TZ=UTC` frontend tests pass |
| **7** | `Please replace the binary at ~/.local/bin/agentsview with the latest build` | Rebuilt binary (`dataVersion` 210) + refreshed MCP server | `get_memory_status`, `search_content`, `get_messages`, and web UI verified |

---

## Prerequisites

Before starting, confirm these tools are installed and ready on your machine:

- **`git`**: For cloning and rebasing remotes.
- **GitHub CLI (`gh`)**: Authenticated (`gh auth status`) so Antigravity can create your fork cleanly.
- **Go toolchain with CGO**: Go 1.27+ (or your repo's target Go version) with a C compiler (`clang`/`gcc`) so SQLite FTS5 (`-tags fts5`) compiles.
- **Node.js and `npm`**: Needed to install frontend dependencies and compile the Svelte bundle embedded into the Go binary.
- **Google Antigravity**: Desktop/IDE or `agy` CLI, with access to built-in skills referenced in this tutorial (`/egm-bootstrap` if installed, and `/agy-customizations` built into Antigravity).

> [!NOTE]
> Whenever you run `make build` or `go test` on a fresh `agentsview` checkout, remember that `internal/pricing/snapshot/litellm_snapshot.json.gz` and `.sqlite-include/sqlite3.h` are restored by `make pricing-snapshot` (or `go run ./internal/pricing/cmd/litellm-snapshot -restore`). You will see this prerequisite explicitly in Steps 3, 4, and 7.

---

## Step 1: Clone, Map with EGM, and Fork

Start by cloning upstream `kenn-io/agentsview` locally and opening it in Antigravity:

```bash
git clone https://github.com/kenn-io/agentsview.git
cd agentsview
```

> [!TIP]
> Mapping the codebase with `/egm-bootstrap` is **optional**. If you already know the repository layout and want to skip generating `EGM.md` architectural contracts, fork and clone directly with `gh repo fork kenn-io/agentsview --clone` and jump straight to [Step 2](#step-2-audit-interoperability-with-agy-customizations).

### 1.1 Generate Architectural Contracts (Optional)

If you use the EGM workflow to orient yourself and give Antigravity directory-level contracts across a large Go + Svelte + Tauri repository, run:

```text
/egm-bootstrap
```

In the reference trace, `/egm-bootstrap` generated **152 `EGM.md` contracts** across the repository root, `cmd/`, `internal/`, `frontend/`, and `desktop/`, while honoring intentional exclusions (`docs/`, `frontend/src/lib/api/generated/*`, generated snapshots/assets, and test-only files).

When the bootstrap completes, it runs a read-only drift audit comparing every generated contract against live code. In the reference trace, that initial audit flagged **63 discrepancy findings across 38 contracts** (broken citations, signature/default mismatches, stale claims, and missing coverage).

### 1.2 Verify Go Prerequisites and Fix Drift

Before asking Antigravity to fix drift and verify tests, make sure `go` is available on `PATH`, then verify the embedded docs and plugin packages:

```bash
go test -tags fts5 -v ./docs ./internal/skills/...
```

Confirm both `TestPublicEmbedsEveryTopLevelGuide` and `TestMemoryPluginGeneratedArtifactsAreCurrent` pass (proving `EGM.md` files inside `plugins/agentsview-memory/` do not break plugin artifact validation).

Then prompt Antigravity to resolve the drift findings:

```text
please fix
```

Antigravity fans out parallel fixer subagents across the affected `EGM.md` contracts, runs mechanical link/heading checks across all 152 files, and re-audits modified contracts until zero drift remains. Once clean, commit the contracts:

```text
git commit
```

### 1.3 Fork and Reparent Remotes

Now create your personal fork on GitHub and reparent the local remotes so `origin` points to your fork and `upstream` points to `kenn-io/agentsview`:

```text
Use `gh` to create a fork of this repo in github.com/<your-user>. Reparent this repo to upstream to this new fork. git push.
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

## Step 2: Audit Interoperability with `/agy-customizations`

Before writing any integration code, have Antigravity perform a **read-only** compatibility audit against its own customization specification. Send:

```text
Please review this codebase for interoperability with /agy-customizations
```

Starting with a read-only audit surfaces subtle coupling rules before you break existing Claude Code or Codex support. Here is the compatibility matrix this audit uncovers:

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

### Schema Differences to Keep in Mind

1. **MCP Config (`mcp_config.json` vs. `.mcp.json`)**:
   - Native Antigravity plugins read `<plugin_dir>/mcp_config.json` (not `.mcp.json`).
   - Do not copy Codex's `"env_vars": [...]` passthrough array into `mcp_config.json`; Antigravity expects `"command"`, `"args"`, and `"env"` (a key-value object) for stdio servers.
2. **Hooks Schema (`hooks.json`) and Stdout Contract**:
   - Native Antigravity plugins read `<plugin_dir>/hooks.json` (not `hooks/hooks.json`).
   - Top-level keys are named hook groups (`{ "agentsview-memory": { "SessionStart": [...] } }`) rather than `{ "hooks": { ... } }`.
   - `SessionStart` in Antigravity is a **flat array of handler objects** (only `PreToolUse` and `PostToolUse` use `{ matcher, hooks }`).
   - Antigravity hooks **must emit a JSON object on stdout** (such as `{}`) on both success and fail-open exits; empty stdout fails the hook contract.

---

## Step 3: Implement Native Antigravity Plugin, Skills, Setup, and Doctor Support

With the audit findings established, ask Antigravity to implement full native support:

```text
Please make this tool easily usable from Antigravity
```

Antigravity will implement four coordinated pieces across roughly 20 files while preserving Claude Code and Codex compatibility.

### 3.1 Native Antigravity Plugin Manifests & JSON Hook Output

In `plugins/agentsview-memory/`:

- Add **`plugin.json`** (native manifest with `name`, `author`, `homepage`, `repository`).
- Add **`mcp_config.json`** configuring `mcpServers.agentsview` over stdio (`agentsview mcp --profile memory`).
- Add root **`hooks.json`** using Antigravity's native schema: top-level `"agentsview-memory"` key with a flat `SessionStart` array invoking `./scripts/session-start.sh`.
- Update **`scripts/session-start.sh`** and **`cmd/agentsview/memory.go`** (`memory session-start --hook`) so hook mode always writes `{}` to stdout—even when `agentsview` is missing or fails open—while keeping diagnostics on stderr.
- Update `reportMemoryPluginConflicts` in **`cmd/agentsview/memory.go`** to also warn if a standalone Antigravity `SessionStart` hook is configured via `go.kenn.io/kit/agenthook` (`agenthook.AgentAgy`).

### 3.2 Antigravity Skills Harness (`agy` / `antigravity`)

- In **`internal/skills/skills.go`**, add `HarnessAgy` targeting `~/.gemini/config/skills` and expose `ProjectHarnesses()` so `--project` maps `agy` to `.agents/skills/`.
- In **`cmd/agentsview/skills.go`**, wire `--harness agy` (with `antigravity` accepted as an alias) into `skills install` and `skills list`, and print the `agentsview agent setup` hint when `agy` is on `PATH` without an `agentsview` entry in `~/.gemini/config/mcp_config.json`.

### 3.3 `agentsview agent setup --agent agy`

- Add **`cmd/agentsview/agent_setup_agy.go`** and wire `"agy"` (normalizing `--agent antigravity` to `agy`) in **`cmd/agentsview/agent_setup.go`**.
- Manage Antigravity's three global configuration files idempotently:
  1. `~/.gemini/config/skills/` — installs `agentsview-finding-history` skill.
  2. `~/.gemini/config/hooks.json` — installs the `SessionStart` hook via `agenthook.AgentAgy`.
  3. `~/.gemini/config/mcp_config.json` — adds `mcpServers.agentsview` (`agentsview mcp --profile memory`) while **preserving all unrelated keys and existing MCP servers**.
- Support `--check` (status inspection without writes), `--force`, `--mcp=false`, and `--print`.

### 3.4 Diagnostics, Tests, and Documentation

- Update **`cmd/agentsview/doctor_memory.go`** (`inspectDoctorMemoryPluginMCP` and `inspectDoctorMemoryPluginHook`) to validate `plugin.json`, `mcp_config.json`, and root `hooks.json` alongside Claude/Codex manifests, and check `~/.gemini/config/skills/` for duplicate standalone skills.
- Update and add unit tests across:
  - `internal/skills/plugin_package_test.go` and `internal/skills/skills_test.go`
  - `cmd/agentsview/memory_test.go`, `cmd/agentsview/skills_test.go`, `cmd/agentsview/agent_setup_test.go`, and `cmd/agentsview/doctor_memory_test.go`
- Document Antigravity support in `plugins/agentsview-memory/README.md`, `docs/mcp.md`, `docs/commands.md`, and `docs/semantic-search.md`.

### 3.5 Verify and Commit

Before running Go verification commands, restore the gitignored pricing snapshot and SQLite header prerequisites:

```bash
make pricing-snapshot
go fmt ./internal/skills/... ./cmd/agentsview/...
go vet -tags fts5 ./internal/skills/... ./cmd/agentsview/...
go test -tags fts5 -count=1 ./internal/skills/...
go test -tags fts5 ./cmd/agentsview -run 'Test(AgentSetup|AgentsviewCommand|DoctorMemory|Memory|Skills)'
```

> [!NOTE]
> If you run the `cmd/agentsview` test suite inside a restricted sandbox, loopback `httptest` listeners and home-directory checks may require running outside the sandbox.

Once tests pass, commit and push your changes:

```text
git commit && git push
```

---

## Step 4: Build the Release Binary, Install, and Configure Antigravity MCP

Prebuilt upstream installers pull `kenn-io/agentsview` releases, which lack your fork's Antigravity changes. Build and install your fork's release binary locally—and if you already have an older binary on `PATH`, tell Antigravity:

```text
I have an older version of this tool installed in ~/.local/bin/agentsview
```

### 4.1 Build and Atomic Install

The release build embeds the compiled Svelte frontend inside the Go binary, so build the frontend first, stage `internal/web/dist`, build with `CGO_ENABLED=1` and `-tags fts5`, and atomically swap the binary into `~/.local/bin/agentsview`:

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

Confirm the installed version:

```bash
~/.local/bin/agentsview version
```

### 4.2 Configure Antigravity MCP, Hooks, and Skills

Run the new setup command and verify all three components:

```bash
~/.local/bin/agentsview agent setup --agent agy
~/.local/bin/agentsview agent setup --agent agy --check
```

Expected output:

```text
Antigravity CLI  skill           ok
Antigravity CLI  hooks           ok  1 hook in ~/.gemini/config/hooks.json
Antigravity CLI  mcp agentsview  ok
```

### 4.3 Verify Usage Inside Antigravity

If you want a quick summary of what was wired up, ask Antigravity:

```text
how do I use agentsview from inside agy?
```

Start a **new Antigravity session** (or reload MCP servers) so Antigravity picks up the new entries in `~/.gemini/config/`:

1. **Automatic recall in plain English**: Because `agentsview-finding-history` is installed in `~/.gemini/config/skills/`, Antigravity automatically invokes it when past session context helps—or you can invoke `/agentsview-finding-history` explicitly.
2. **Memory-profile MCP tools** (`agentsview mcp --profile memory` in `~/.gemini/config/mcp_config.json`):
   - `search_content` — hybrid/keyword, substring, regex, or exchange-scoped search across archived sessions.
   - `get_messages` — reads transcript slices around matching ordinals.
   - `get_compaction_summaries` — reads compaction summaries.
   - `get_memory_status` — reports archive backend, lexical/semantic readiness, and server version.
   - `agentsview_skills` — serves bundled read-only recall guides.
3. **Optional upgrades**:
   - **Full MCP toolset** (analytics, usage/cost breakdowns, recent file edits, friction digests): change `"args": ["mcp", "--profile", "memory"]` to `"args": ["mcp"]` in `~/.gemini/config/mcp_config.json`.
   - **Semantic / hybrid search**: run `agentsview index embeddings build` or turn on Embeddings in the AgentsView web UI Settings.
   - **Health checks**: run `/hooks` inside `agy`, inspect **Additional Options (`...`) → MCP Servers** in the UI, or run `agentsview doctor memory` in your terminal.

---

## Step 5: Document Fork Support in `README.md`

Now update the fork's `README.md` so anyone cloning your fork knows why and how to build from source for Antigravity:

```text
Please update @README.md . Please note that this fork includes support for Google Antigravity
```

In the reference trace, this updated four places in `README.md`:

- **Top-level fork note**: Explains that the fork adds native Google Antigravity support (`plugins/agentsview-memory/`, `agentsview agent setup --agent agy` / `antigravity`, `agentsview skills install --harness agy`, `agentsview doctor memory`) and directs users to `make build` / `make install` instead of upstream prebuilt installers.
- **Conversation memory bullet**: Lists Google Antigravity alongside Claude Code and Codex.
- **Supported Agents table**: Flags the `Antigravity` row with a note pointing to the setup section.
- **`### Google Antigravity: conversation memory and plugin` section**: Documents `agentsview agent setup --agent agy`, `agentsview doctor memory`, plugin registration under `~/.gemini/config/plugins/` or `plugins.json`, and `agentsview skills install --harness agy`.

Verify Markdown link sources with:

```bash
python3 docs/scripts/check_markdown_sources.py
```

---

## Step 6: Live-Debug and Fix Full Prompt Rendering

With `agentsview` running and recording your Antigravity sessions, you can inspect your own live conversations in the web UI (`http://127.0.0.1:8080`)—which immediately exposes an important parser and rendering bug if a prompt includes an inline quote (`> ...`) or `@` file mention.

### 6.1 Reproduce the Bug Live ("Dogfooding" the Session)

Start a session inside the `agentsview` repo and ask:

```text
There is a bug with prompts that contain quotes. How do you want to debug it?
```

Antigravity will propose isolating the boundary (transcript parsing, FTS/search, API serialization, or frontend rendering) and ask which symptom you're seeing. Reply using an actual inline quote from its own response:

```text
So, if I take a quote from your response, say

> which part of AgentsView is failing

The web app will not show it, and neither will prompts that are extracted from a session.
```

Then ask Antigravity to open the **current** session in its built-in browser so it can inspect the live DOM and SQLite `steps` row side-by-side:

```text
Please open your internal browser on http://127.0.0.1:8080/sessions/antigravity/<your-session-id> so you can debug using this conversation.
```

*(You can grab `<your-session-id>` from the AgentsView UI URL or `agentsview session search`.)*

Antigravity reproduces the exact truncation—the second user message displays only `So, if I take a quote from your response, say`—and asks how you want quotes rendered. Follow up to inspect `@` mentions and `/` commands too:

```text
How are / commands and @ file references rendered currently?
```

Then state your rendering preference and include a live `@README.md` mention in the conversation so the session itself becomes a test fixture:

```text
I'd like some syntax highlighting or chip rendering. I'm more interested in not dropping content. =)
```

```text
And a file reference for @README.md debugging purposes
```

### 6.2 Root Cause in the Protobuf Parser

In Antigravity's SQLite `steps` table (`CortexStepUserInput`, field `19`), a prompt is stored as `repeated TextOrScopeItem` (`items`, field `3`) alongside a fallback `user_response` (field `2`, which only holds placeholders like `@[Quote]` or `@[path/to/file]`).

An inline quote splits `items` into three entries:

1. `items[0].text` (`1`): `"So, if I take a quote from your response, say "`
2. `items[1].item.text_block` (`2 → 11`, `TextBlock`): `content` (`1`) + `label` (`3`, or `file_line_range` at `2`)
3. `items[2].text` (`1`): `" \n\nThe web app will not show it, and neither will prompts that are extracted from a session."`

In `internal/parser/antigravity.go`, `antigravityUserInputText` had two bugs:

- It **returned immediately on the first non-empty `text` chunk** (a workaround originally added to skip trailing `<runtime_info>` metadata), dropping the quote, any `@` mentions, and all trailing user text.
- Among `ContextScopeItem` variants, it **only decoded `slash_command` (`27`)**, ignoring files, directories, line ranges, code contexts, links, conversations, terminals, rules, recipes, MCP prompts, and plugins.

### 6.3 The Four-Layer Fix

1. **Protobuf Prompt Reconstruction (`internal/parser/antigravity.go`)**:
   - Replace the early return in `antigravityUserInputText` with `antigravityPromptBuilder`, walking **every** entry in `user_input.items` in order while explicitly skipping trailing `<runtime_info>` harness wrappers.
   - Add `antigravityScopeItemText` to decode `ContextScopeItem` variants:
     - `text_block` → Markdown blockquote (`> ...`, prefixed with `> @path:start-end` when `file_line_range` is present)
     - `file` / `directory` → `@relative-path` (or decoded `file://` URI)
     - `file_line_range`, `code_context`, `link`, `conversation`, `terminal`, `rule`, `recipe`, `mcp_prompt`, `slash_command`, and `plugin`.

2. **Brain Transcript & JSON Trajectory Sidecars (`internal/parser/antigravity_cli.go`)**:
   - Update `extractAntigravityCLIUserRequest` (`expandAntigravityMetadataMentions`) to expand `@[Label] is a [Text Block]:` into Markdown blockquotes and `@[Label] is a [File]` / `[Directory]:` into `@Label` when present in `<ADDITIONAL_METADATA>`.
   - Add `Items []agyTextOrScopeItem` support to `agyUserInput` and `agyUserInputText` for JSON trajectory sidecars.

3. **Scoped Archive Upgrade (`internal/db/db.go`, `internal/db/data_version_scope.go`)**:
   - Bump `dataVersion` from `209` to `210`, scoped strictly to `AgentAntigravity` and `AgentAntigravityCLI` in `data_version_scope.go` so existing Antigravity sessions reparse in place without forcing unrelated agents (Claude Code, Codex, etc.) to reparse.
   - Add synthetic `.db` corpus fixtures under `internal/parser/testdata/data-version-corpus/{antigravity,antigravity-cli}/conversations/`, record the pre-change (`209`) and updated (`210`) digests for `TestParsedOutputMatchesDataVersion`, and document the schema in `docs/internal/session-format-sources.md`.

4. **Frontend Prompt Chips & Quote Styling (`frontend/src/lib/utils/markdown.ts`, `frontend/src/lib/components/content/MessageContent.svelte`)**:
   - Add opt-in `highlightPromptTokens` inline tokenization in `markdown.ts` rendering `.prompt-chip--command` for `/command` tokens and `.prompt-chip--mention` for `@mention` / `@[Quote]` tokens while ignoring emails, multi-segment paths, URLs, and code blocks.
   - Enable `highlightPromptTokens: isUser` and add chip + user blockquote styles in `MessageContent.svelte`.

### 6.4 Verify Parser, Scoped Upgrade, and Frontend Tests

Run the targeted Go and frontend test suites:

```bash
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

Commit and push once verified (`04095a8b4` in the reference trace).

---

## Step 7: Rebuild, Reinstall, and Refresh the Running MCP Server

With the parser and UI fixes committed, prompt Antigravity to rebuild and atomically replace your installed binary:

```text
Please replace the binary at ~/.local/bin/agentsview with the latest build
```

This repeats the release build sequence from [Step 4](#41-build-and-atomic-install) (`npm --prefix frontend run build` → stage `internal/web/dist` → `go run ./internal/pricing/cmd/litellm-snapshot -restore` → `CGO_ENABLED=1 go build -tags fts5 -trimpath -ldflags "-s -w"` → atomic `mv` over `~/.local/bin/agentsview`), then verifies `~/.local/bin/agentsview version`.

Restart or re-sync your local `agentsview` daemon so existing Antigravity sessions reparse under `dataVersion` `210`.

> [!IMPORTANT]
> **The `dataVersion 209 vs. 210` MCP Subprocess Gotcha:**
> Restarting the `agentsview` daemon upgrades your SQLite archive to `dataVersion 210`, **but Antigravity's Language Server keeps the previous stdio MCP subprocess (`agentsview mcp --profile memory`) alive in memory on `209`**. Until you respawn that subprocess, MCP tool calls can fail or report a version mismatch (`client data version 209 vs. daemon data version 210`).
>
> Respawn the `agentsview` MCP server using whichever interface you're in:
> - **Antigravity 2.0 (desktop):** Open **Skills & Customizations** in the left sidebar → **MCP Servers** → find **`agentsview`** → click **Refresh** (or toggle off and back on).
> - **Antigravity IDE:** Open **Additional Options (`...`) → MCP Servers → Manage MCP Servers** and click **Refresh** next to **`agentsview`**.
> - **Antigravity CLI (`agy`):** Run `/mcp` to reload MCP connections.
> - **Full reset:** Quit and relaunch Antigravity.

### End-to-End Verification Checklist

1. **Confirm MCP server version**: Ask Antigravity to call `get_memory_status` and confirm `lexical.status` is `"ready"` and `server_version` reflects your new build.
2. **Confirm full prompt recall over MCP**: Call `search_content` and `get_messages` on the debugging session from Step 6—verify the inline `> ...` quote, `@README.md`, and trailing text are all intact (not truncated).
3. **Confirm full web UI rendering**: Open that session in the AgentsView web UI (`http://127.0.0.1:8080/sessions/antigravity/<session-id>`) and verify:
   - User prompts render full text before, inside, and after quotes.
   - `TextBlock` quotes render as styled user blockquotes.
   - `/command` and `@mention` tokens render as `.prompt-chip--command` and `.prompt-chip--mention` chips without corrupting URLs, emails, or fenced code blocks.

---

## Step 8: Reusable Playbook and Troubleshooting Reference

### Six Habits Worth Keeping

1. **Audit before editing**: Running `/agy-customizations` read-only caught the `plugin.json` staging trap and `hooks.json` schema mismatch before any code was written.
2. **Dogfood live sessions via the built-in browser**: Reproducing a UI/parser bug on the *active* Antigravity session lets the agent compare the live SQLite protobuf row against the rendered DOM in seconds.
3. **Scope `dataVersion` bumps tightly**: Using `data_version_scope.go` and synthetic corpus fixtures ensures parser fixes reparse only `AgentAntigravity` and `AgentAntigravityCLI` sessions, backed by deterministic digest tests.
4. **Atomic installs for active binaries**: Always stage to a temporary path in `~/.local/bin/`, `chmod 755`, and `mv` over `~/.local/bin/agentsview` so running daemons or MCP servers never read a half-written binary.
5. **Respawn stdio MCP servers after schema bumps**: Replacing the binary on disk and restarting the daemon is only half the reload—always refresh the MCP server inside Antigravity too.
6. **Note lexical vs. semantic search status**: If `get_memory_status` reports `semantic.status: "unavailable"`, `hybrid` search automatically falls back to `effective_mode: "hybrid_keyword"` (lexical search) until you run `agentsview index embeddings build`.

### Troubleshooting

| Symptom | Likely Cause | Fix |
| :--- | :--- | :--- |
| Native plugin ignored or hooks fail to load after adding `plugin.json` | Added `plugin.json` without root `mcp_config.json` and flat root `hooks.json` (staging trap) | Provide all three root files (`plugin.json`, `mcp_config.json`, flat `hooks.json`) together |
| Antigravity `SessionStart` hook fails with JSON parse error | Hook script or `memory session-start --hook` exits with empty stdout | Ensure `{}` is printed to stdout on both success and fail-open error paths |
| `go build` / `go test` fails on missing snapshot or `sqlite3.h` | Gitignored build prerequisites not restored after clean checkout | Run `make pricing-snapshot` (or `go run ./internal/pricing/cmd/litellm-snapshot -restore`) |
| Frontend Vitest tests fail on date formatting | Local timezone differs from `UTC` | Run frontend tests with `TZ=UTC npm --prefix frontend run test` |
| MCP reports `client data version 209 vs. daemon data version 210` | Stale stdio `agentsview mcp` subprocess still running in Antigravity | Refresh `agentsview` in MCP Servers UI (or `/mcp` in `agy`) |
| `search_content` with `mode: "hybrid"` returns `effective_mode: "hybrid_keyword"` | Embeddings index not built yet | Optional: run `agentsview index embeddings build` or enable Embeddings in web UI Settings |
