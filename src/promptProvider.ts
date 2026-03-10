import * as vscode from 'vscode';
import { Prompt } from './types';
import { loadPrompts } from './promptStorage';

export class PromptItem extends vscode.TreeItem {
  constructor(public readonly prompt: Prompt) {
    super(prompt.name, vscode.TreeItemCollapsibleState.None);
    this.contextValue = 'prompt';
    this.tooltip = prompt.text.length > 120
      ? prompt.text.slice(0, 120) + '…'
      : prompt.text;
    this.description = prompt.text.split('\n')[0].slice(0, 60) +
      (prompt.text.length > 60 ? '…' : '');
    this.command = {
      command: 'promptbook.usePrompt',
      title: 'Use Prompt',
      arguments: [this],
    };
  }
}

export class PromptProvider implements vscode.TreeDataProvider<PromptItem> {
  private _onDidChangeTreeData = new vscode.EventEmitter<PromptItem | undefined | void>();
  readonly onDidChangeTreeData = this._onDidChangeTreeData.event;

  refresh(): void {
    this._onDidChangeTreeData.fire();
  }

  getTreeItem(element: PromptItem): vscode.TreeItem {
    return element;
  }

  getChildren(): PromptItem[] {
    const prompts = loadPrompts();
    if (prompts.length === 0) {
      return [];
    }
    return prompts.map(p => new PromptItem(p));
  }
}
