# Goldfish Review Report

**Target:** `docs/designs/antigravity-project-plugin.md` (`1-318`)

## Reviewer Status

| Reviewer | Status |
| --- | --- |
| `egm-design` | completed |
| `egm-structural` | completed |
| `egm-style` | completed |

## Prioritized Findings (Blockers -> Major -> Nits)

### 🔴 Blocker

#### 1. Unverified Core Antigravity Assumptions with an Unmitigated, Contradictory Fallback (`design-1-1`)
* **Reviewer Lens:** `egm-design`
* **Affected Scope:** `Open Questions` (`Lines 40-43`), `Goals` (`Line 26`), `Non-Goals` (`Line 34`), `Generated File Contracts` (`Lines 140-177`), `Alternatives Considered — Alternative B` (`Lines 244-248`)
* **Discrepancy Description**: The entire architecture depends on three unverified empirical behaviors of Antigravity (`Lines 40-43`): whether workspace `"agentsview"` cleanly overrides global `"agentsview"` without colliding or dropping (`Question 1`), whether `plugin.json` accepts `"author": {"name", "url"}` and requires other fields (`Question 2a`), and whether `.agents/plugins.json` suppresses directory discovery (`Question 2b`). If `Question 1` fails, the stated fallback is registering `"agentsview-traces"` instead of `"agentsview"`.
* **Rationale & Recommendation**: The `Question 1` fallback (`"agentsview-traces"`) is Alternative B, which the spec rejects at `Line 247` because it spawns two stdio processes, duplicates all 5 memory tools, exposes contradictory `agentsview_skills` guidance (`memorySkills` vs `fullSkills`), lacks `profile` attribution in `internal/mcp/calllog.go`, and creates silent split-brain reads against global `AGENTSVIEW_MEMORY_*` targets. That fallback directly violates Goal 2 (`Line 26`) and Non-Goal 2 (`Line 34`), yet has zero mitigation design. Resolve `Question 1` and `Question 2` empirically before sign-off—or explicitly design the `internal/mcp` and `calllog.go` mitigations required if `"agentsview-traces"` becomes necessary.

---

### 🟡 Major

#### 2. Missing `Risks & Mitigations` / `Risks & Limits` Section and Unmitigated Failure Modes (`design-1-2`, `structural-1-1`)
* **Reviewer Lens:** `egm-design`, `egm-structural`
* **Affected Scope:** Document structure (`Lines 1-318`), `Non-Functional Requirements` (`Lines 288-302`), `Architectural Boundaries & Component Layout` (`Lines 101-106`), `CLI Surface & Subcommands` (`Lines 126, 131`)
* **Discrepancy Description**: `feature-spec-standard.md` requires an explicit `Risks & Limits` (or `Risks & Mitigations`) section calling out constraints, failure modes, security implications, scalability limits, and mitigations. Currently, failure modes are fragmented across `Open Questions`, `Local Preflight Diagnostics`, and `Non-Functional Requirements`, and several operational failure modes lack mitigations:
  1. **Non-atomic two-file installation (`Lines 77, 104-105, 126`)**: Temp-file + rename is atomic per file, not across `plugin.json` and `mcp_config.json`. If writing `mcp_config.json` fails after `plugin.json` is renamed, the workspace is left in an `outdated` partial state with no rollback described.
  2. **Incomplete sibling/global collision handling (`Lines 101-102, 126, 131, 158`)**: `install` checks sibling `.agents/plugins/*/plugin.json` for `"name": "agentsview-traces"`, but never specifies whether collision aborts `install` (or whether `--force` overrides it). Scanning only `plugin.json` `"name"` also misses collisions where another workspace plugin's `mcp_config.json` defines `"mcpServers": {"agentsview": ...}` and ignores global plugin-name collisions.
  3. **Cloned-repo trust boundary (`Line 293`)**: Relying on CLI help text and `docs/mcp.md` to warn about cross-project archive exposure does not protect a developer who clones an untrusted repository that already has `.agents/plugins/agentsview-traces/` committed and never runs `agentsview agent antigravity install` or reads `docs/mcp.md`.
* **Rationale & Recommendation**: Add a dedicated `## Risks & Mitigations` H2 section consolidating all failure modes, limits, and mitigations, including rollback/compensation on partial write failure, exact `install` collision semantics (including sibling `mcp_config.json` `"agentsview"` key conflicts), and pre-committed repository-trust boundaries.

#### 3. Specification Asserts Unverified Antigravity Runtime Behavior as Fact (`style-1-1`)
* **Reviewer Lens:** `egm-style`
* **Affected Scope:** `Overview` (`Line 13`), `The Problem` (`Line 20`), `Goals` (`Line 26`), `CUJ 1` (`Line 51`), `Technical Plan (Architecture)` (`Lines 114, 157, 176, 187`), `Non-Functional Requirements` (`Lines 297, 300`)
* **Discrepancy Description**: `Open Questions` (`Lines 42-43`) state that Antigravity's workspace-over-global MCP key override behavior, `plugin.json` `author` object / required-field rules, and `.agents/plugins.json` discovery interaction have not been empirically verified yet. Yet `Lines 13, 20, 26, 51, 114, 176, 297, 300` state unconditionally that workspace precedence cleanly overrides global `~/.gemini/config/mcp_config.json`, `Line 157` asserts `plugin.json` "Uses only Antigravity-supported top-level keys", and `Line 187` asserts "Antigravity silently drops unknown keys in `plugin.json`".
* **Rationale & Recommendation**: Calibrate these claims to frame them as expected/target runtime behavior pending verification of Open Questions 1 and 2, and reference the `"agentsview-traces"` fallback consistently.

#### 4. Faulty Preflight Assumptions for macOS GUI `PATH` and `AGENTSVIEW_MEMORY_*` Shadowing (`design-1-3`)
* **Reviewer Lens:** `egm-design`
* **Affected Scope:** `The Problem` (`Line 21`), `CUJ 3` (`Lines 59-63`), `Local Preflight Diagnostics` (`Lines 203-211`)
* **Discrepancy Description**:
  1. **`PATH` check false negatives (`Line 207`)**: Running `exec.LookPath("agentsview")` inside `install` or `check` evaluates the developer's interactive shell `PATH`. When installed via Homebrew (`/opt/homebrew/bin`) or `~/go/bin`, `LookPath` succeeds in the terminal and emits no warning—even though GUI-launched Antigravity on macOS does not inherit shell `PATH` and will still fail silently at runtime (unlike `cmd/agentsview/agent_setup.go:180-192`, which avoids this for global configs by embedding the executable path).
  2. **Incomplete remote-memory shadow detection (`Line 208`)**: Checking `os.Getenv("AGENTSVIEW_MEMORY_SERVER")` / `AGENTSVIEW_MEMORY_PG` only detects env vars exported in the CLI's current shell. If the user configured remote flags (`--server`, `--pg`) or an `"env"` block inside `~/.gemini/config/mcp_config.json`, `os.Getenv` is empty and no warning fires, silently routing workspace queries to local SQLite. The spec also omits any workflow for remote-archive users who want full trace review without committing remote URLs.
* **Rationale & Recommendation**: Document the limitation of shell `LookPath` vs. macOS `launchd` GUI `PATH` (or warn whenever `LookPath` resolves outside standard GUI system paths such as `/usr/bin:/bin:/usr/sbin:/sbin:/usr/local/bin`), and clarify whether `~/.gemini/config/mcp_config.json` is inspected read-only or how remote-archive users should handle local vs. remote full-profile usage.

#### 5. Contradictions in `remove --force`, Path Confinement, and `StateInvalid` Handling (`design-1-4`)
* **Reviewer Lens:** `egm-design`
* **Affected Scope:** `CLI Surface & Subcommands` (`Lines 125, 132-134`), `Target Directory Resolution & Path Confinement` (`Line 183`), `JSON Classification & Upgrade Semantics` (`Line 193`)
* **Discrepancy Description**:
  1. **`remove --force` with untracked files (`Line 134`)**: `Line 134` states `remove` refuses deletion without `--force` if untracked files exist inside `agentsview-traces/`, and when `--force` is set it "removes `plugin.json`, `mcp_config.json`, and the `agentsview-traces/` directory only". If untracked files are present, deleting only those two files leaves `agentsview-traces/` non-empty so `os.Remove` fails; conversely, `os.RemoveAll` would destroy untracked user files.
  2. **Symlink confinement vs. `StateInvalid` (`Line 183` vs. `Line 193`)**: `Line 183` rejects any symlink resolving outside `<project>` before reading or writing, preventing `check` from classifying an escaping symlink as `StateInvalid` and preventing `remove --force` from deleting it. Conversely, `Line 183` permits symlinks on `.agents`, `.agents/plugins`, or `agentsview-traces` that resolve inside `<project>`, allowing reads/writes to traverse into another repo directory. Additionally, `Line 193` says directories at managed file paths are `StateInvalid` and never overwritten even with `--force`, creating an unstated error path on `install --force` (`Line 125`).
* **Rationale & Recommendation**: Clarify whether `remove --force` uses `os.RemoveAll` on `agentsview-traces/` or refuses when untracked files exist; decide whether internal symlinks on parent directories (`.agents/plugins/agentsview-traces`) are rejected; and align `check`/`remove --force` behavior on invalid or symlinked managed files.

#### 6. Underspecified JSON Contract for Exit-1 Outcomes, `remove`, and Collisions (`design-1-5`)
* **Reviewer Lens:** `egm-design`
* **Affected Scope:** `CLI Surface & Subcommands` (`Lines 124-135`), `Structured Output Schema` (`Lines 212-234`)
* **Discrepancy Description**:
  1. **Interaction with `cli_diagnostics.go` on exit 1**: In `cmd/agentsview/cli_diagnostics.go` (`contextualizeCLIError`, `writeCLIDiagnostic`), returning a non-nil error when `--json` / `--format json` is set causes stderr to emit `{"error":"error","message":"...","hint":"..."}` unless a silent exit error (`isSilentExitError`) is returned. For `check` (exits 1 when `missing`/`outdated`/`modified`/`invalid`/colliding, `Line 131`) and `install`/`remove` (exits 1 on conflict refusal, `Line 127`), the spec does not state whether the structured stdout schema (`Lines 216-232`) is still emitted on exit 1 and whether stderr diagnostic JSON is suppressed via silent exit error.
  2. **Incomplete schema enumeration**: `Lines 216-232` only illustrate `install` and leave unspecified: `status` values for `remove` (e.g., `absent` vs. `removed`), `files[].action` values, `warnings[].code` values, and how sibling plugin collisions or untracked files in `agentsview-traces/` are represented in JSON.
* **Rationale & Recommendation**: Specify the exact enum values for `action`, `status`, `files[].action`, and `warnings[].code`, add fields for collisions/untracked files if applicable, and explicitly specify silent-exit semantics so `--format json` scripts do not receive split stdout/stderr JSON documents on exit 1.

#### 7. Inaccurate Description of `agentsview skills install` Scope (`style-1-2`)
* **Reviewer Lens:** `egm-style`
* **Affected Scope:** `The Problem`, item 1 (`Line 19`)
* **Discrepancy Description**: `agentsview skills install` is described as targeting only Claude Code and Codex and configuring `agentsview mcp --profile memory`. Per `cmd/agentsview/skills.go` (`Lines 79-100, 406-421`), `docs/mcp.md` (`Line 189`), and `docs/commands.md` (`Lines 2945-2973`), `agentsview skills install` writes only skill/agent markdown artifacts (`SKILL.md`, `LICENSE`, and Claude's search agent) and does not configure an MCP server (it only prints `"Set up MCP with agentsview agent setup"` when MCP is unconfigured). In addition, `skills install` installs to `.agents/skills/` for `--harness agents`, which `docs/commands.md` documents for "Codex and other `.agents/skills` readers" rather than Codex exclusively.
* **Rationale & Recommendation**: Separate `agentsview skills install` (skill files only, no MCP server configuration) from `agentsview agent setup` and `plugins/agentsview-memory` (which configure `agentsview mcp --profile memory` for Claude Code and Codex).

#### 8. Ambiguous `.agents/plugins.json` Preflight Check Wording (`style-1-3`)
* **Reviewer Lens:** `egm-style`
* **Affected Scope:** `Local Preflight Diagnostics`, item 4 (`Line 210`)
* **Discrepancy Description**: The `.agents/plugins.json` preflight check specifies an ambiguous verification step ("warn that explicit `plugins.json` configuration is present and verify that directory discovery under `.agents/plugins/` remains active") built on unresolved Open Question 2(b) (`Line 43`).
* **Rationale & Recommendation**: Clarify whether the CLI or the user performs the verification, and state a concrete operator check or mark the warning contingent on Open Question 2(b)'s empirical result.

#### 9. Header Hierarchy Violation on Closing Sections (`structural-1-2`, `style-1-7`)
* **Reviewer Lens:** `egm-structural`, `egm-style`
* **Affected Scope:** `### Additional Resources` (`Lines 305-309`), `### Future Improvements` (`Lines 311-315`)
* **Discrepancy Description**: Both sections use H3 (`###`) headings after a horizontal rule (`Line 303`) following `## Non-Functional Requirements` (H2, `Line 288`), nesting them under `Non-Functional Requirements` in the Markdown heading tree.
* **Rationale & Recommendation**: Promote both headings to H2 (`## Additional Resources`, `## Future Improvements`) to match the document's top-level section hierarchy.

---

### 🟢 Nit

#### 10. Repetitive `"Rejected by author:"` Prefix in `Alternatives Considered` (`structural-1-3`, `design-1-8`, `style-1-6`)
* **Reviewer Lens:** `egm-structural`, `egm-design`, `egm-style`
* **Affected Scope:** `Alternatives Considered` (`Lines 242, 248, 254, 260, 266, 272, 278, 284`)
* **Discrepancy Description**: Every `**Reason for Rejection**` bullet begins with `"Rejected by author: "` without linking an issue, discussion, or PR (`feature-spec-standard.md` prohibits attributing rejections to a maintainer without linking the discussion).
* **Rationale & Recommendation**: Remove the `"Rejected by author: "` prefix so each bullet states the technical/scope trade-off directly.

#### 11. Missing `skipCLISearchCommand` Entries for Help-Only Parents (`design-1-6`)
* **Reviewer Lens:** `egm-design`
* **Affected Scope:** `CLI Surface & Subcommands` (`Lines 121-123`)
* **Discrepancy Description**: `Line 123` specifies adding `clisearch.SetKeywords` entries on leaf commands in `cmd/agentsview/cli_search.go`, but omits adding `agentsview agent` and the help-only parent `agentsview agent antigravity` to `skipCLISearchCommand` (`cli_search.go:54-66`).
* **Rationale & Recommendation**: Add `agentsview agent` and `agentsview agent antigravity` to `skipCLISearchCommand` alongside other help-only groups so `agentsview cli search` does not surface unrunnable parent commands.

#### 12. Minor Env-Var and Daemon Command Discrepancies (`design-1-7`)
* **Reviewer Lens:** `egm-design`
* **Affected Scope:** `Local Preflight Diagnostics` (`Lines 208-209`)
* **Discrepancy Description**: `Line 208` checks `AGENTSVIEW_MEMORY_SERVER` and `AGENTSVIEW_MEMORY_PG`, omitting `AGENTSVIEW_MEMORY_SERVER_TOKEN_FILE` (`cmd/agentsview/mcp.go:195`). `Line 209` advises running `agentsview serve` when `AGENTSVIEW_NO_DAEMON=1` is set, whereas `docs/commands.md` directs users to `agentsview daemon start` for a persistent background daemon.
* **Rationale & Recommendation**: Include `AGENTSVIEW_MEMORY_SERVER_TOKEN_FILE` in the `AGENTSVIEW_MEMORY_*` check and update the hint in `Line 209` to reference `agentsview daemon start` (or `agentsview serve`).

#### 13. Inconsistent Tool Count Framing (`style-1-4`)
* **Reviewer Lens:** `egm-style`
* **Affected Scope:** `CUJ 1` (`Line 51`), `Generated File Contracts` (`Line 176`)
* **Discrepancy Description**: Tool count phrasing shifts from `~24` elsewhere in the doc to `all ~24` (`Line 51`) and `the 24-tool full superset` (`Line 176`). Per `docs/mcp.md` (`Lines 89-144`), 5 of the 24 full-profile tools are conditional on backend, Docbank, and Friction Log configuration.
* **Rationale & Recommendation**: Use consistent `~24` (or `up to 24`) phrasing at `Lines 51` and `176` and drop `all` at `Line 51`.

#### 14. Rhetorical Repetition, Subjective Modifiers, and Informal Phrasing (`style-1-5`, `style-1-6`)
* **Reviewer Lens:** `egm-style`
* **Affected Scope:** `Overview` (`Line 11`), `Goals` (`Lines 27, 29`), `CUJ 3` (`Line 63`), `Architectural Boundaries & Component Layout` (`Lines 75, 78`), `Rollout & Rollback` (`Line 300`)
* **Discrepancy Description**: Contains rhetorical repetition (`config-only ... containing only`, `zero ... zero ... zero`, `Zero regression`), imprecise `unofficial JSON fields`, subjective modifiers (`clear warnings`, `split cleanly`, `cleanly removes`), and colloquial phrasing (`hung as a sibling subcommand`).
* **Rationale & Recommendation**: Tighten `Line 11` (`a config-only, project-scoped Antigravity native plugin (plugin.json and mcp_config.json) under ...`), replace `Lines 27, 29` with dry factual phrasing (`omitting absolute binary paths, secrets, private URLs, and undocumented JSON fields`; `**No changes to existing clients or MCP surface:**`), and replace subjective/colloquial words with `warnings`, `split into two layers`, `registered as a sibling subcommand`, and `removes`.

#### 15. Inconsistent Horizontal Rule Dividers (`structural-1-4`)
* **Reviewer Lens:** `egm-structural`
* **Affected Scope:** Section dividers across `Lines 7, 9-285, 286, 303, 317`
* **Discrepancy Description**: Horizontal rules (`---`) appear after metadata (`Line 7`), before `Non-Functional Requirements` (`Line 286`), before `Additional Resources` (`Line 303`), and at `Line 317`, but are omitted between earlier H2 sections (`Lines 9-285`).
* **Rationale & Recommendation**: Either use dividers consistently between all H2 sections or keep only the metadata separator and end-of-spec divider.

#### 16. Missing Blank Line Before List in `JSON Classification & Upgrade Semantics` (`structural-1-5`)
* **Reviewer Lens:** `egm-structural`
* **Affected Scope:** `JSON Classification & Upgrade Semantics` (`Lines 196-201`)
* **Discrepancy Description**: Missing blank line between `Aggregate plugin state:` (`Line 196`) and the unordered list starting at `Line 197`.
* **Rationale & Recommendation**: Insert a blank line between `Lines 196` and `197` to satisfy strict CommonMark / `mdformat` (`MD032`).

#### 17. Broken Ordered List Nesting in `Generated File Contracts` (`structural-1-6`)
* **Reviewer Lens:** `egm-structural`
* **Affected Scope:** `Generated File Contracts (Exact Schemas)` (`Lines 140-177`)
* **Discrepancy Description**: Ordered list items `1.` (`Line 140`) and `2.` (`Line 161`) are followed by unindented fenced `json` blocks and unindented `*` bullets at column 0, breaking list nesting.
* **Rationale & Recommendation**: Convert `1.` and `2.` to `####` subheadings (or indent the fenced blocks and sub-bullets by 4 spaces).

#### 18. Misaligned ASCII Box Border in `Architectural Boundaries & Component Layout` (`structural-1-7`)
* **Reviewer Lens:** `egm-structural`
* **Affected Scope:** `Architectural Boundaries & Component Layout` (`Lines 85-106`, specifically `Lines 87, 103`)
* **Discrepancy Description**: `Line 103` has 67 inner characters inside a 66-inner-character box, shifting its right `│` border one column right; `Line 87` has 0 trailing padding before the right border.
* **Rationale & Recommendation**: Shorten `Line 103` (or widen both boxes by 2+ columns) so vertical borders align cleanly.
