# PromptBook (Personal Tool)
 
A VSCode/Cursor extension for storing and reusing AI prompt templates, stored locally in a .vscode file in your project.
Reduces the need to copy and paste long prompts, instead being able to portably use prompt templates across projects with minimal friction.

## Features

- **Add prompts** — name your prompt, then write the full text in a dedicated editor tab (supports multi-line templates)
- **Sidebar list** — all saved prompts are shown in the PromptBook panel in the Activity Bar
- **One-click autofill** — clicking a prompt (or pressing the chat button) pre-fills the Cursor/Copilot chat input so you can review before sending
- **Edit & delete** — update or remove prompts at any time with the inline toolbar buttons, alongside importing existing prompt lists.

## Storage

Prompts are saved to `.vscode/promptbook.json` inside your workspace. Add this path to `.gitignore` to keep prompts local, or commit it to share templates with your team.

## Usage

| Action | How |
|---|---|
| Add a prompt | Click **+** in the PromptBook sidebar toolbar, or use `Cmd+Shift+Alt+A` |
| Use a prompt | Click a prompt in the list, or use `Cmd+Shift+Alt+U` to pick from a quick menu |
| Edit a prompt | Click the pencil icon on a prompt row |
| Delete a prompt | Click the trash icon on a prompt row |

## Autofill Behavior

When you use a prompt, PromptBook calls `workbench.action.chat.open` with `isPartialQuery: true` to pre-fill the chat input without auto-submitting. If your version of Cursor/VSCode does not support this command, the prompt is copied to your clipboard instead and you'll see a notification to paste it manually.

## Running/Debugging Locally

```bash
npm install
npm run compile
# Then press F5 in VSCode/Cursor to launch the Extension Development Host
```
