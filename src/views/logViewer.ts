import * as vscode from 'vscode';

export class LogViewer {
    private outputChannel: vscode.OutputChannel;
    private currentContent: string = '';

    constructor() {
        this.outputChannel = vscode.window.createOutputChannel('JBoss Server Logs');
    }

    public showLogs(): void {
        this.outputChannel.show();
    }

    public appendLog(output: string): void {
        this.currentContent += output;
        this.outputChannel.append(output);
    }

    public clearLogs(): void {
        this.currentContent = '';
        this.outputChannel.clear();
    }

    public getCurrentLogs(): string {
        return this.currentContent;
    }

    public dispose(): void {
        this.outputChannel.dispose();
    }
}
