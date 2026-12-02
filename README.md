# session-notes

A Claude Code plugin that keeps a short, always-current summary of each session in a side pane.

If you run several Claude sessions and jump between them, you know the feeling: you come back to one and have no idea what it was about, what was found, or what was decided. This plugin answers that at a glance.

## What you get

A pane beside the chat that shows, in simple words:

- **Now**: the goal of the session. The first goal stays visible as "Started as", and earlier goals are kept in a History list.
- **Next** and **Open**: what to do when you come back, and what is still unclear.
- **Found**, **Decided** and **Done**: what has happened so far.
- **Ticket and PR links** at the top: ticket keys like `AIP-123` (as a link when the conversation had its URL) and `#444` for pull requests opened with `gh pr create`.

Click any section title to collapse or expand it. The pane opens by itself when a session starts (in a wide enough terminal, see Requirements and limits), and `/notes` opens it again if you close it.

Notes are saved per session. Resume a session with `claude --resume` and the pane comes back with its last notes.

## Install

Inside Claude Code:

    /plugin marketplace add xtrimsystems/session-notes
    /plugin install session-notes@session-notes

Start a new session. The pane opens on its own, and the notes fill in after Claude's first reply.

To update later: `/plugin marketplace update session-notes`.

## How it works

You do not have to ask Claude to write the notes, and Claude does not have to remember to. After each finished reply, the plugin asks one short side question over the same conversation ("update the notes") and saves the answer. Asking the main Claude to maintain notes itself proved unreliable: it forgets when it is busy.

- The side question runs through your own Claude Code session and credentials, at low effort, over the already-cached conversation. It adds a few seconds after each reply (the status line shows "updating notes…") and a small cost. `/usage` shows how much of your total comes from plugins.
- Notes are stored locally by Claude Code, one entry per session id, in a JSON file in its plugin store: `~/.claude/plugins/store/` by default, or the `plugins/store/` folder inside your Claude config folder (`CLAUDE_CONFIG_DIR`) if you use one. Delete a session's entry there to clear its notes.
- Nothing is sent anywhere except through that side question.
- It works on Team and Enterprise plans. Their security defaults block plugins from adding text to Claude's instructions, and this plugin does not need to.

## Settings

Open the plugin's settings from `/plugin`:

| Setting | Values | Default |
| --- | --- | --- |
| `theme` | `nord`, or the name of your own theme | `nord` |
| `mode` | `dark` or `light` | `dark` |

Built-in themes are **Nord dark** and **Nord light**. Pick the mode that matches your terminal or app; the plugin cannot detect it.

### Your own theme

Create `~/.config/session-notes/themes/<name>.json`, then set `theme` to `<name>`. A file can hold a `dark` and a `light` palette. Any color you leave out falls back to Nord.

    {
        "dark": {
            "text": "#cdd6f4", "dim": "#7f849c", "goal": "#ffffff", "border": "#45475a",
            "found": "#89b4fa", "decided": "#cba6f7", "done": "#a6e3a1",
            "open": "#f9e2af", "next": "#94e2d5"
        },
        "light": {
            "text": "#4c4f69", "dim": "#8c8fa1", "goal": "#4c4f69", "border": "#bcc0cc",
            "found": "#1e66f5", "decided": "#8839ef", "done": "#40a02b",
            "open": "#df8e1d", "next": "#179299"
        }
    }

The pane background is transparent, so it uses your terminal's (or the app's) own background.

## Requirements and limits

- A Claude Code version that supports plugins with hooks modules ("mods"). Developed and tested on 2.1.x in the terminal. It also works in the Claude desktop app (Code tab), where you can choose where the pane sits (top, bottom, left or right) and expand it.
- In the terminal, the pane opens by itself at session start only when the window is at least 144 columns wide. In a narrower window it waits: type `/notes` and it opens at any width (docked beside the chat in fullscreen from 110 columns, above the prompt below that). Once you have opened it with `/notes`, it opens by itself from 110 columns, until you close it by hand.
- Notes update after each reply, so they can lag one reply behind while a long task is running.
- Ticket links only appear when the conversation contained the ticket's URL. Otherwise the key shows as plain text.
- Only pull requests created with `gh pr create` in the session are detected.
- Ticket and PR links show as just the number only in a terminal that Claude Code knows supports clickable links. In one it does not recognize (herdr, tmux), the URL is printed after the number. Set `FORCE_HYPERLINK=1` (in your shell, or under `env` in `settings.json`) and restart Claude Code to fix it.

## Development

The plugin is a single hooks module: `plugins/session-notes/hooks/register.tsx`, with the themes in `themes.ts`. To try changes without publishing, add the folder as a local marketplace:

    claude plugin marketplace add /path/to/session-notes
    claude plugin install session-notes@session-notes
    claude plugin validate plugins/session-notes

## License

MIT, see [LICENSE](LICENSE).
