import * as vscode from 'vscode';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { PromptProvider, PromptItem } from './promptProvider';
import { addPrompt, updatePrompt, deletePrompt, generateId, loadPrompts } from './promptStorage';
import { Prompt } from './types';

interface PromptQuickPickItem extends vscode.QuickPickItem {
  prompt: Prompt;
}

// Tracks temp-file documents opened for multi-line prompt editing.
// Maps the stable file URI string → resolve callback.
const pendingEdits = new Map<string, (text: string | undefined) => void>();

export function activate(context: vscode.ExtensionContext) {
  const provider = new PromptProvider();

  const treeView = vscode.window.createTreeView('promptbook.promptsView', {
    treeDataProvider: provider,
    showCollapseAll: false,
  });
  context.subscriptions.push(treeView);

  // --- Add Prompt ---
  context.subscriptions.push(
    vscode.commands.registerCommand('promptbook.addPrompt', async () => {
      const name = await vscode.window.showInputBox({
        title: 'PromptBook: Add Prompt (1/2)',
        prompt: 'Enter a name for this prompt',
        placeHolder: 'e.g. Fix bug, Explain code…',
        validateInput: v => v.trim() ? undefined : 'Name cannot be empty',
      });
      if (!name) {
        return;
      }

      const text = await openMultiLineEditor('');
      if (text === undefined) {
        return;
      }
      if (!text.trim()) {
        vscode.window.showWarningMessage('PromptBook: Prompt text was empty, nothing saved.');
        return;
      }

      const prompt: Prompt = { id: generateId(), name: name.trim(), text: text.trim() };
      addPrompt(prompt);
      provider.refresh();
      vscode.window.showInformationMessage(`PromptBook: "${prompt.name}" saved.`);
    })
  );

  // --- Copy Prompt to Clipboard ---
  context.subscriptions.push(
    vscode.commands.registerCommand('promptbook.copyPrompt', async (item: PromptItem | undefined) => {
      const prompt = await resolvePrompt(item);
      if (!prompt) { return; }
      await vscode.env.clipboard.writeText(prompt.text);
      vscode.window.showInformationMessage(`PromptBook: "${prompt.name}" copied — paste into any chat with Cmd+V.`);
    })
  );

  // --- Use Prompt (open new chat + autofill) ---
  context.subscriptions.push(
    vscode.commands.registerCommand('promptbook.usePrompt', async (item: PromptItem | undefined) => {
      const prompt = await resolvePrompt(item);
      if (!prompt) { return; }
      await autofillNewChat(prompt.text);
    })
  );

  // --- Edit Prompt ---
  context.subscriptions.push(
    vscode.commands.registerCommand('promptbook.editPrompt', async (item: PromptItem) => {
      if (!item?.prompt) {
        return;
      }
      const { prompt } = item;

      const name = await vscode.window.showInputBox({
        title: `PromptBook: Edit "${prompt.name}" (1/2)`,
        prompt: 'Update the prompt name',
        value: prompt.name,
        validateInput: v => v.trim() ? undefined : 'Name cannot be empty',
      });
      if (!name) {
        return;
      }

      const text = await openMultiLineEditor(prompt.text);
      if (text === undefined) {
        return;
      }
      if (!text.trim()) {
        vscode.window.showWarningMessage('PromptBook: Prompt text was empty, changes not saved.');
        return;
      }

      updatePrompt({ id: prompt.id, name: name.trim(), text: text.trim() });
      provider.refresh();
      vscode.window.showInformationMessage(`PromptBook: "${name.trim()}" updated.`);
    })
  );

  // --- Delete Prompt ---
  context.subscriptions.push(
    vscode.commands.registerCommand('promptbook.deletePrompt', async (item: PromptItem) => {
      if (!item?.prompt) {
        return;
      }
      const { prompt } = item;
      const answer = await vscode.window.showWarningMessage(
        `Delete prompt "${prompt.name}"?`,
        { modal: true },
        'Delete'
      );
      if (answer !== 'Delete') {
        return;
      }
      deletePrompt(prompt.id);
      provider.refresh();
      vscode.window.showInformationMessage(`PromptBook: "${prompt.name}" deleted.`);
    })
  );

  // --- Refresh ---
  context.subscriptions.push(
    vscode.commands.registerCommand('promptbook.refreshPrompts', () => {
      provider.refresh();
    })
  );

  // When the user saves the temp file, capture the text (minus the header) and close the tab.
  context.subscriptions.push(
    vscode.workspace.onDidSaveTextDocument(doc => {
      const key = doc.uri.toString();
      const resolve = pendingEdits.get(key);
      if (resolve) {
        pendingEdits.delete(key);
        const text = stripHeader(doc.getText());
        // Close the editor tab, then delete the temp file.
        vscode.commands.executeCommand('workbench.action.closeActiveEditor').then(() => {
          try { fs.unlinkSync(doc.uri.fsPath); } catch { /* best-effort cleanup */ }
        });
        resolve(text);
      }
    })
  );

  // If the tab is closed without saving, cancel the pending edit.
  context.subscriptions.push(
    vscode.workspace.onDidCloseTextDocument(doc => {
      const key = doc.uri.toString();
      const resolve = pendingEdits.get(key);
      if (resolve) {
        pendingEdits.delete(key);
        try { fs.unlinkSync(doc.uri.fsPath); } catch { /* best-effort cleanup */ }
        resolve(undefined);
      }
    })
  );
}

const EDITOR_HEADER =
  `<!-- PromptBook: Write your prompt in this file.\n` +
  `     Save (Cmd+S on Mac, Ctrl+S on Windows/Linux) to confirm and store it.\n` +
  `     Close this tab WITHOUT saving to cancel.\n` +
  `     This comment block will be stripped automatically. -->\n\n`;

/**
 * Opens a real temp file for multi-line prompt authoring.
 * Using a real file (not untitled) means Cmd+S saves in place without
 * triggering a "Save As" dialog, so the URI stays stable and the save
 * listener fires correctly.
 *
 * Resolves with the file text (header stripped) on save, or undefined if closed.
 */
async function openMultiLineEditor(initialText: string): Promise<string | undefined> {
  const content = EDITOR_HEADER + initialText;
  const tmpPath = path.join(os.tmpdir(), `promptbook-${Date.now()}.md`);
  fs.writeFileSync(tmpPath, content, 'utf-8');

  const uri = vscode.Uri.file(tmpPath);
  const doc = await vscode.workspace.openTextDocument(uri);

  await vscode.window.showTextDocument(doc, {
    preview: false,
    viewColumn: vscode.ViewColumn.Active,
  });

  return new Promise<string | undefined>(resolve => {
    pendingEdits.set(uri.toString(), resolve);
  });
}

/** Strips the injected instruction header from saved content. */
function stripHeader(raw: string): string {
  // Remove the HTML comment block and any blank lines that follow it.
  return raw.replace(/^<!--[\s\S]*?-->\n*/, '').trimEnd();
}

/**
 * Resolves a Prompt from a tree item click or, if called from the command
 * palette, shows a picker so the user can choose one.
 */
async function resolvePrompt(item: PromptItem | undefined): Promise<Prompt | undefined> {
  if (item?.prompt) {
    return item.prompt;
  }
  const prompts = loadPrompts();
  if (prompts.length === 0) {
    vscode.window.showInformationMessage('PromptBook: No prompts saved yet. Add one first!');
    return undefined;
  }
  const items: PromptQuickPickItem[] = prompts.map(p => ({
    label: p.name,
    description: p.text.slice(0, 80),
    prompt: p,
  }));
  const picked = await vscode.window.showQuickPick(items, {
    title: 'PromptBook: Choose a prompt',
    matchOnDescription: true,
  });
  return picked?.prompt;
}

/**
 * Opens a new chat session and pre-fills it with the prompt text.
 *
 * Tries Cursor's native command first (`aichat.newchataction`), then falls
 * back to the VSCode/Copilot standard (`workbench.action.chat.newChat`).
 * Pre-fill is attempted separately so a new chat always opens even if the
 * pre-fill step isn't supported.
 */
async function autofillNewChat(promptText: string): Promise<void> {
  // Step 1: open a new chat — each editor uses a different command.
  let chatOpened = false;
  for (const cmd of ['aichat.newchataction', 'workbench.action.chat.newChat']) {
    try {
      await vscode.commands.executeCommand(cmd);
      chatOpened = true;
      break;
    } catch { /* try next */ }
  }

  // Step 2: pre-fill the input.
  if (chatOpened) {
    try {
      await vscode.commands.executeCommand('workbench.action.chat.open', {
        query: promptText,
        isPartialQuery: true,
      });
      return;
    } catch { /* pre-fill not supported; fall through to clipboard */ }
  }

  // Fallback: copy to clipboard with a context-aware message.
  await vscode.env.clipboard.writeText(promptText);
  vscode.window.showInformationMessage(
    chatOpened
      ? 'PromptBook: New chat opened — prompt copied to clipboard, paste with Cmd+V.'
      : 'PromptBook: Prompt copied to clipboard — paste into chat with Cmd+V.'
  );
}

export function deactivate() {}
