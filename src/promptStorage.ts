import * as vscode from 'vscode';
import * as fs from 'fs';
import * as path from 'path';
import { Prompt } from './types';
import { MAX_NAME_LENGTH, MAX_STORAGE_FILE_BYTES, MAX_TEXT_LENGTH } from './constants';

/** Returns true if the path exists and is a symlink (i.e. unsafe to trust). */
function isSymlink(filePath: string): boolean {
  try {
    return fs.lstatSync(filePath).isSymbolicLink();
  } catch {
    return false;
  }
}

function isValidStoredPrompt(p: unknown): p is Prompt {
  return (
    typeof p === 'object' && p !== null &&
    typeof (p as Prompt).id === 'string' && (p as Prompt).id.length > 0 &&
    typeof (p as Prompt).name === 'string' && (p as Prompt).name.length > 0 && (p as Prompt).name.length <= MAX_NAME_LENGTH &&
    typeof (p as Prompt).text === 'string' && (p as Prompt).text.length <= MAX_TEXT_LENGTH
  );
}

function getStoragePath(): string | undefined {
  // prompts are stored in the .vscode folder of the workspace
  const folders = vscode.workspace.workspaceFolders;
  if (!folders || folders.length === 0) {
    return undefined;
  }
  return path.join(folders[0].uri.fsPath, '.vscode', 'promptbook.json');
}

export function loadPrompts(): Prompt[] {
  const storagePath = getStoragePath();
  if (!storagePath) {
    return [];
  }
  try {
    if (!fs.existsSync(storagePath)) {
      return [];
    }

    if (isSymlink(storagePath)) {
      return [];
    }

    const stat = fs.statSync(storagePath);
    if (stat.size > MAX_STORAGE_FILE_BYTES) {
      return [];
    }

    const raw = fs.readFileSync(storagePath, 'utf-8');
    const parsed = JSON.parse(raw);

    if (!Array.isArray(parsed)) {
      return [];
    }

    return parsed.filter(isValidStoredPrompt);
  } catch {
    return [];
  }
}

export function savePrompts(prompts: Prompt[]): void {
  const storagePath = getStoragePath();
  if (!storagePath) {
    vscode.window.showErrorMessage('PromptBook: No workspace folder open. Please open a folder to save prompts.');
    return;
  }

  if (isSymlink(storagePath)) {
    vscode.window.showErrorMessage('PromptBook: Storage path is a symlink; refusing to write.');
    return;
  }

  const dir = path.dirname(storagePath);

  if (isSymlink(dir)) {
    vscode.window.showErrorMessage('PromptBook: Storage directory is a symlink; refusing to write.');
    return;
  }

  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  fs.writeFileSync(storagePath, JSON.stringify(prompts, null, 2), 'utf-8');
}

export function addPrompt(prompt: Prompt): void {
  const prompts = loadPrompts();
  prompts.push(prompt);
  savePrompts(prompts);
}

export function updatePrompt(updated: Prompt): void {
  const prompts = loadPrompts();
  const index = prompts.findIndex(p => p.id === updated.id);
  if (index !== -1) {
    prompts[index] = updated;
    savePrompts(prompts);
  }
}

export function deletePrompt(id: string): void {
  const prompts = loadPrompts().filter(p => p.id !== id);
  savePrompts(prompts);
}

export function generateId(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}
