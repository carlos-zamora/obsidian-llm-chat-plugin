# Spec: Link existing Claude chats into a note

Status: **Draft** (2026-12-15) · Phase 2 ([ROADMAP.md](../ROADMAP.md)) · Expands [ARCHITECTURE.md](../ARCHITECTURE.md) §5.3 and §11.4. A bare `§n` is a section of this spec; `ARCH §n` is a section of ARCHITECTURE.md.

Users already have useful conversations in Claude Code (terminal or desktop Code tab) and on claude.ai. This spec covers putting them in a note as a callout with a title and summary, and continuing Claude Code sessions from Obsidian.

**Decisions** (2026-12-15):
- Linked Claude Code sessions become **full chats that can be continued in the panel**.
- Their session files are **mirrored into the vault**, the same as plugin chats.
- **claude.ai URLs** are covered by the same command, as link-only chats.
- Entry points: **command + session picker**, **pasted session ID**, **button in the empty panel**, and **unlinked sessions listed in "Open existing chat…"**.

---

## 1. What the user can do

1. Run **Link existing Claude chat** in a note. A picker lists Claude Code sessions started in that note's folder, newest first.
2. Pick one, or paste a session ID, a `claude --resume <id>` line, or a claude.ai chat URL.
3. A chat callout appears at the cursor. Its title and summary fill in after a few seconds.
4. **Continue** (on the callout or in the panel) resumes the same Claude Code session in the panel. The note goes with the next message.
5. For a claude.ai URL, the callout links to claude.ai. The user types a title and can paste a summary.

## 2. Entry points

| Entry point | Behavior |
|---|---|
| Command `link-claude-chat`, "Link existing Claude chat" | `editorCheckCallback`; needs an active `.md` note. Opens the link picker (§3). The ID is new and becomes stable once released. |
| Empty chat panel | A second button, **Link existing chat**, next to "Start chat from this note" (`chat-view.ts` empty state). Uses the last active note, like `startChatFromActiveNote`. |
| Pasted ID or URL | In the link picker, a query that parses as a session ID, `claude --resume`/`-r <uuid>`, or `https://claude.ai/chat/<uuid>` shows one top row: **Link this session** or **Link this claude.ai chat**. |
| "Open existing chat…" picker | Lists unlinked Claude Code sessions from the active note's folder **after** the existing chats, with a *Claude Code · not linked* badge. Choosing one links it (§4) with the active note as home note and opens the panel. The existing "Embed this chat?" question then follows. Hidden when no note is active. |

## 3. Link picker

A `SuggestModal` (`src/ui/link-picker.ts`).

**Scope.** Three chips above the list: **This folder** (default), **Vault**, **All projects**.

| Scope | Call |
|---|---|
| This folder | `listSessions({ dir: <abs folder of note>, includeProgrammatic: false })` |
| Vault | `listSessions({ includeProgrammatic: false })`, keeping sessions whose `cwd` is inside the vault base path (case-insensitive on Windows) |
| All projects | `listSessions({ includeProgrammatic: false, limit: 200 })`, with a **Show more** row that pages with `offset`. Listing is fast (about 25 ms for 42 sessions in §9), so paging only matters for very large histories. |

- `includeProgrammatic: false` hides SDK sessions, which covers the plugin's own chats (§9). It also hides `claude -p` sessions, which are scripted runs and rarely worth linking. Pasting the ID of one still links it, because `getSessionInfo` finds every session.
- A session is listed under the folder it **started** in. Resuming it from Obsidian, or from a terminal somewhere else, doesn't move it (§9), so a linked session still appears under its original project as **Already linked**.
- Sessions whose `sessionId` already belongs to a chat record are also shown as **Already linked**. Choosing one embeds the existing chat; no second record is created.
- If the folder scope is empty, the picker opens on **Vault**, and then **All projects**, with an empty-state line saying so.
- `listSessions` runs only when a picker opens, never at startup (ARCH §6.5).

**Rows.**
- Title: `customTitle`, else `summary` (the SDK's display title).
- Second line: `firstPrompt`, cut to one line, when it differs from the title.
- Meta: project folder name (basename of `cwd`) · `gitBranch` · relative `lastModified` · file size.
- Badges: **Already linked**, **Archived**, and **Active now** when `lastModified` is under 5 minutes ago.

**Search** matches title, first prompt, project folder and branch (all terms must match, as in `ChatPicker`).

**Direct input.** `src/utils/link-input.ts` is pure and tested. It parses a bare UUID, `claude --resume <uuid>` / `claude -r <uuid>`, and claude.ai chat URLs. It returns `{ kind: 'session', id } | { kind: 'claude-ai', url, id } | null`. A session ID is checked with `getSessionInfo`. If nothing is found, the row says *No Claude Code session with this ID on this computer.*

## 4. Linking a Claude Code session

`ChatService.linkSession(info, file, editor | null)`:

1. **Dedupe.** If a record already has this `sessionId`, embed that chat and open it (`embedInNote`). Stop.
2. **First-link notice**, shown once and remembered in settings: *"Linking copies the whole session, including any code and tool output, into this vault's chat folder, where your sync service uploads it."*
3. **Record.** `store.newRecord(file.path)`, plus:
   - `sessionId = info.sessionId`; `sessionCwd = info.cwd ?? null`.
   - `title = info.customTitle ?? null` (null means a title is generated).
   - `noteHashesSent = {}`, so the next turn carries the host note.
   - New field `linkedFrom: { source: 'claude-code'; cwd: string | null; linkedAt: string }`.
4. Save the record. If an editor was given, insert the callout (`insertCallout`); the title shows as `info.summary` until a real one exists.
5. `transcripts.update(record)` sets the message count and aliases and writes the transcript.
6. Mirror the session file (`SessionMirror.mirror`) when **Mirror session files** is on. `locate` already searches every project folder.
7. `summarizeNow(record.id)` writes the title (when it has none) and the summary, then updates the embeds. The input is capped at about 40k characters of the newest turns.
8. While this runs, a notice says *Linking "<title>"…*. If the summary fails, the link still stands and the summary is marked stale. If step 5 fails because the session can't be read, the record is removed and the callout is not inserted.

The callout uses the normal `llm-chat` format. The panel header adds a line: *Linked from Claude Code · <project folder>*.

## 5. Continuing a linked chat in Obsidian

- **Runtime options are the plugin's own.** `resume: sessionId` with `baseOptions()`: vault MCP tools only, the notes system prompt, `settingSources: []`, connectors off, and `cwd` = the home note's folder. The session's earlier Bash or Edit calls stay in the history, but those tools are not available. Verified in §9: Claude still knows the earlier conversation and uses the vault tools. When asked for a tool it used before, it tries the tool, gets *No such tool available*, and says so. The panel's live tool activity shows that attempt as *Used Bash* (the `describeTool` default), which is misleading. During a live turn, a tool outside the vault tools should read *Tried Bash (not available here)*. In transcripts, *Used Bash* stays right for the calls the session made in Claude Code. Model and effort come from the settings default, because the original model isn't known.
- **First Obsidian turn.** Today `isFirstTurn = !record.sessionId`. That is false for a linked chat, so the host note would go as a bare `<note>` block with no chat index. Change `prepareTurn` to take `mode: 'first' | 'linked-first' | 'later'`:
  - `linked-first` applies when `record.linkedFrom` is set and `noteHashesSent` is empty.
  - It wraps the notes in `<obsidian-context>`, with the chat index, and adds one line first: *"This conversation started in Claude Code. The user has now linked it to a note in Obsidian; the note below is the context from here on. Claude Code's own tools (Bash, Read, Edit and the rest) are not available here; use the vault tools."* The last sentence heads off the tool attempts seen in §9.
  - `collapseContext` already shows the block as one line.
- **Two writers.** When the panel opens a linked chat whose session was modified less than 5 minutes ago (`getSessionInfo().lastModified`), the panel shows a banner: *"This session was active in Claude Code <n> min ago. Close it there before continuing here."* The first send asks for confirmation. Once the ARCH §11.5 `inClaudeCode` lock exists, use it instead.
- **Handoff** works as for any chat: `claude --resume <id>` in the home note's folder. Verified in §9: after turns from Obsidian, the CLI resumes the same session from another folder and remembers both the Claude Code and the Obsidian turns.
- **Session ID and cwd stay put.** Resuming keeps the same session ID, and new turns go to the original file under `~/.claude/projects/<encoded original cwd>/` (§9). `ChatService.send` changes `sessionCwd` only when the session ID changes, so the linked value (`info.cwd`) stays correct, and `SessionMirror.locate` checks that folder first.

## 6. Linking a claude.ai chat

- **Input:** a pasted `https://claude.ai/chat/<uuid>` URL, from the link picker or the command. A small modal (`ui/modals.ts`) asks for a **Title** (required) and an optional **Summary**.
- **Dedupe** by URL: an existing record is embedded instead.
- **Record:** `sessionId: null`, `external: { app: 'claude-ai', url }`, `titleEditedByUser: true`, `summary` = the pasted text, `messageCount: 0`.
- **Callout:** `serializeChatCallout` gains an optional `externalUrl`:
  ```markdown
  > [!llm-chat|c-01jf9q2a]- Meal plan brainstorm
  > <pasted summary, or *Linked claude.ai chat.*>
  >
  > [Open in Claude](https://claude.ai/chat/<uuid>)
  ```
  `findCallouts` and `embed-updater` handle it unchanged, because the header is the same.
- **Behavior:**
  - The post-processor shows only **Open in Claude** and **Copy link**: no Continue and no handoff.
  - Opening one from the "Open existing chat…" picker or the protocol handler opens the URL.
  - The panel is never bound to it.
  - Excluded from summaries, `ensureSession`, mirroring and `read_chat`.
  - Included in the chat index and in `list_chats` with its title and summary.
- The title and summary can be edited later with **Edit link** in the callout's actions menu, which uses the same modal.

## 7. Data model

`types.ts`, `ChatRecord`:
```ts
linkedFrom?: { source: 'claude-code'; cwd: string | null; linkedAt: string };
```
`external` already exists. Records without the new field load as before, so no migration is needed.

Settings: `linkNoticeShown: boolean`, default `false`.

## 8. Edge cases

| Case | Handling |
|---|---|
| Session already linked, from another note | Embed the existing chat; add the note to `hostNotes`. Its home note does not change. |
| Session later deleted by Claude Code's cleanup | Restored from the mirror (ARCH §6.4), as for plugin chats. |
| No mirror and session gone | The existing "missing on this computer" error. The callout shows *chat missing*. |
| Very large session | The picker shows its size. The transcript and mirror are written anyway, and the summary uses the newest turns only. On this machine the median listed session is 0.65 MB and the largest is 8.7 MB, so no size limit is needed for now. |
| Session started in a git worktree | `includeWorktrees` defaults to true for folder scope; no special handling. |
| No active note (command or panel button) | Notice: *Open a note first, then link a chat to it.* |
| claude.ai URL of a project or share link (not `/chat/<uuid>`) | Rejected with *Paste the link of a single claude.ai chat.* |
| Plugin sessions in "All projects" | Hidden by `includeProgrammatic: false` (verified for all 6 real plugin chats, §9), and by the already-linked check. |
| A `claude -p` session | Not listed; it can be linked by pasting its ID. |

## 9. Spike results (2026-12-15)

Claude Code 2.1.347, SDK 0.3.331, Haiku. The harness used the plugin's own `ClaudeRuntime`, `buildChatOptions` and `createVaultServer`, bundled with the plugin's `events` alias and timers `inject`, under a Chromium-like `AbortController` and number-returning timers. Details are in SPIKES.md.

| Question | Result |
|---|---|
| **1. Resume from another folder with the plugin's options** | ✅ A `claude -p` session in folder A that called Read and Bash was resumed from folder B with `tools: []`, the vault MCP server, the notes system prompt and `settingSources: []`. Claude recalled the earlier answer and called `read_note`, with no errors. Asked to run Bash again, it tried and got *No such tool available*, and the turn still ended `ok`. Afterwards, `claude -p --resume <id>` from B continued the same session with both histories. |
| **2. Where new turns are written** | ✅ Appended to the **original** file, `~/.claude/projects/<encoded A>/<id>.jsonl`. No file appears under B. `getSessionInfo().cwd` stays A, and `listSessions({ dir: B })` does not list the session. The session ID does not change. |
| **3. `includeProgrammatic: false`** | ✅ Hides sessions the plugin creates: the spike's own, and all 6 of the real plugin chats in this vault. ⚠️ It **also hides `claude -p` sessions** (`sdk-cli`). Interactive sessions are listed: all 15 in this repository's folder. 28 of the 29 listed sessions across all projects have `cwd`, and 24 have `customTitle`. |

Changes made to this spec from the results:
- The `linked-first` preface says Claude Code's tools are unavailable.
- The live tool activity labels tools that aren't available as tried, not used.
- §3 and §8 note that `claude -p` sessions are linked by pasting their ID, and that sessions are listed under the folder they started in.

---

## 10. Implementation outline

| Area | Files |
|---|---|
| Parsing (pure, tested) | new `src/utils/link-input.ts`, `tests/link-input.test.ts` |
| Session listing | new `src/runtime/claude/session-list.ts`: wraps `listSessions` and scope filtering behind `AgentRuntime.listExternalSessions` (ARCH §15) |
| Pickers | new `src/ui/link-picker.ts`; `src/ui/chat-picker.ts` (async unlinked rows) |
| Orchestration | `src/core/chat-service.ts` (`linkSession`, `linkExternal`, `findBySessionId`); `src/core/context-builder.ts` (`mode`) and its tests |
| Tool labels | `src/ui/chat-view.ts` or `src/tools/vault-mcp-server.ts` (`describeTool`): live label for tools that aren't available |
| Embeds | `src/embed/callout-format.ts` (`externalUrl`) and tests; `src/embed/embed-postprocessor.ts` (actions for external chats) |
| UI | `src/ui/chat-view.ts` (empty-state button, *Linked from* line, active-session banner); `src/ui/modals.ts` (claude.ai link modal) |
| Wiring | `src/commands/index.ts` (`link-claude-chat`); `src/types.ts`; `src/settings/settings.ts` |

Functions to reuse: `ChatService.embedInNote` / `insertCallout`, `planCalloutInsert`, `TranscriptWriter.update`, `SessionMirror.mirror` / `ensureLocal`, `summarizeNow`, `updateEmbeds`, `ChatPicker`'s term matching and `relativeTime`, `parentFolder` / `encodeProjectDir` in `utils/paths.ts`.

## 11. Verification

- `npm test` covers the link-input parsing, the `prepareTurn` modes and the external callout format.
- A manual check in Obsidian:
  - Link a session from each scope: this folder, the vault and all projects.
  - Paste a session ID, and paste a claude.ai URL.
  - Continue a linked chat, and check that the note arrives in an `<obsidian-context>` block.
  - Hand the chat off to the terminal.
  - Link the same session from a second note.
