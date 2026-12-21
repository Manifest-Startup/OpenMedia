# Agent plugin assets

Notes on the image files in `agent-plugin/`. They live here because the Claude directory refuses plugin text files that name image files.

- `agent-plugin/assets/icon.png` (512 px) and `agent-plugin/assets/logo.png` (256 px): square icons for Claude, Codex, Cursor and Antigravity. `logo.png` is a copy of `assets/brand/logo-light.png`.
- `agent-plugin/.claude-plugin/icon.png`: a copy of `icon.png`, where the Claude directory looks for it.
- `agent-plugin/assets/cline-400.png`: the 400 × 400 PNG the Cline MCP Marketplace asks for, resized from `icon.png`.

Do not add a README or any other text file to `agent-plugin/assets/`, and do not name image files in text files inside `agent-plugin/`: the Claude directory's validator refuses both.
