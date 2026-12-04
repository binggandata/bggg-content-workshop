# bggg-content-workshop

A local writing workbench for WeChat Official Account (公众号) content teams. One browser page manages several accounts; every page has a writing agent; each article moves through topic → research → draft → review → publish, with task assignment, review, one-click WeChat layout and draft upload.

- **Runs locally** on macOS or Windows. Articles are plain Markdown files in a folder you own.
- **Uses your own AI**: the writing agent drives the Claude Code, Codex or Antigravity CLI installed on your machine, with your own account and quota.
- **Built-in writing skills** (`skills/`): topic scoring, research, drafting, critique, editing, scoring, covers, layout, WeChat upload, repurposing.
- **Multi-account, multi-person**: each account has its own persona, style guide, rules and pre-submit checks.

The UI and the built-in skills are in Simplified Chinese.

## Requirements

1. Node.js 20+
2. At least one AI CLI, logged in: Claude Code (recommended), Codex CLI, or Antigravity CLI (`agy`)
3. Windows: Git for Windows (skills use bash commands)

## Let your AI agent install it

Paste this to Claude Code / Codex / Antigravity:

```text
Install bggg-content-workshop on this computer. Read https://raw.githubusercontent.com/binggandata/bggg-content-workshop/main/docs/agent-install.md and follow section 一 (install): ask me before installing system software, enable autostart, then open the web page.
```

To update later, ask it to follow section 二 (update) of the same file, or run `node scripts/update.mjs`. Troubleshoot with `node scripts/doctor.mjs`.

## Install and run

```bash
git clone https://github.com/binggandata/bggg-content-workshop.git
```

Double-click `start.command` (macOS) or `start.bat` (Windows). The first run installs dependencies and builds; then the browser opens `http://127.0.0.1:4870/` with a three-step setup: your name → detected AI CLIs → your first account.

The writing vault defaults to `~/Documents/内容工作台` and is created on first run. Use `node scripts/start.mjs --vault <folder>` to put it elsewhere.

Upgrade with `git pull`; your vault and settings are never touched. Optional autostart: `node scripts/autostart.mjs on`.

WeChat AppID / AppSecret are stored only in `~/.content-workbench/secrets/wechat.env`, never in the vault or git.

## License

[CC BY-NC-SA 4.0](LICENSE): free to use, modify and share with attribution; **no commercial use**; derivatives must be released under the same license. Contact the author for a commercial license. Third-party notices: [NOTICE](NOTICE).
