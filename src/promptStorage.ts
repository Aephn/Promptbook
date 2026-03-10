import * as vscode from 'vscode';
import * as fs from 'fs';
import * as path from 'path';
import { Prompt } from './types';

function getStoragePath(): string | undefined {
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
    const raw = fs.readFileSync(storagePath, 'utf-8');
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return [];
    }
    return parsed as Prompt[];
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
  const dir = path.dirname(storagePath);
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
