# LLM Sessions for Obsidian — Roadmap

The phases in which [ARCHITECTURE.md](ARCHITECTURE.md) is built. The `§` numbers refer to sections of ARCHITECTURE.md.

| Phase | Scope |
|---|---|
| **0. Spikes** | (a) Bundle the SDK with esbuild and run the user's `claude` on Windows and macOS from Obsidian. (b) Subscription probe and env stripping; what auth info the SDK exposes. (c) Streaming input mode and process lifecycle. (d) `sessionStore` viability. (e) `forkSession` + `persistSession: false` + `outputFormat` for summaries. (f) Resuming in the CLI a session that contains in-process MCP tool calls. (g) Callout `\|metadata` plus the post-processor in Live Preview. (h) Launching a terminal with `claude --resume` on Windows. (i) `vault.adapter` read/write/rename in `.chat-data/` folders; `obsidian://llm-chat` handler; Obsidian Sync behavior for hidden folders. (j) Whether the SDK exposes the account's available models for the picker. |
| **1. MVP** | Onboarding (subscription + API key), `new-chat`, chat panel with streaming, global and per-chat model, host-note context and note updates, vault MCP tools (`read_note`, `search_notes`, `get_links`), chat embeds with auto title and summary, per-folder `.chat-data/` with transcripts and mirroring, note rename/move handling, `open-chat` (continue, with restore). |
| **2. History and handoff** | `open-chat-panel`, `embed-response`, `link-claude-chat` (Claude Code sessions + claude.ai links; [spec](specs/link-existing-chats.md)), `handoff-to-claude` (resume in terminal; new chat via deep link), chat index, `list_chats` / `read_chat`, `chat-historian` subagent. |
| **3. Power features** | Note editing with approval, Branch from here, Send to Claude app, optional web tools, `sessionStore` migration if viable. |
| **4. More runtimes** | Messages-API runtime (mobile), then OpenAI and Gemini. |
