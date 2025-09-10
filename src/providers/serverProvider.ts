import * as vscode from 'vscode';
import { JBossServerManager, ServerStatus } from '../managers/serverManager';
import { LogViewer } from '../views/logViewer';

export class JBossServerProvider implements vscode.TreeDataProvider<ServerItem> {
    private _onDidChangeTreeData: vscode.EventEmitter<ServerItem | undefined | null | void> = new vscode.EventEmitter<ServerItem | undefined | null | void>();
    readonly onDidChangeTreeData: vscode.Event<ServerItem | undefined | null | void> = this._onDidChangeTreeData.event;

    constructor(
        private serverManager: JBossServerManager,
        private logViewer: LogViewer
    ) {
        // Listen for status changes
        this.serverManager.setStatusChangeCallback(() => {
            this.refresh();
        });

        // Listen for log output
        this.serverManager.setLogOutputCallback((output) => {
            this.logViewer.appendLog(output);
        });
    }

    refresh(): void {
        this._onDidChangeTreeData.fire();
    }

    getTreeItem(element: ServerItem): vscode.TreeItem {
        return element;
    }

    getChildren(element?: ServerItem): Thenable<ServerItem[]> {
        if (!element) {
            // Root level - show server status and configuration
            return Promise.resolve(this.getRootItems());
        }

        return Promise.resolve([]);
    }

    private getRootItems(): ServerItem[] {
        const items: ServerItem[] = [];
        const config = vscode.workspace.getConfiguration('jboss');
        const status = this.serverManager.getServerStatus();

        // Server Status Item
        const statusItem = new ServerItem(
            `Server Status: ${status}`,
            '',
            vscode.TreeItemCollapsibleState.None
        );

        switch (status) {
            case 'running':
                statusItem.iconPath = new vscode.ThemeIcon('server-environment', new vscode.ThemeColor('charts.green'));
                break;
            case 'starting':
                statusItem.iconPath = new vscode.ThemeIcon('sync~spin', new vscode.ThemeColor('charts.yellow'));
                break;
            case 'stopping':
                statusItem.iconPath = new vscode.ThemeIcon('sync~spin', new vscode.ThemeColor('charts.orange'));
                break;
            case 'stopped':
                statusItem.iconPath = new vscode.ThemeIcon('server-environment', new vscode.ThemeColor('charts.red'));
                break;
        }

        items.push(statusItem);

        // Configuration Items
        const jbossHome = config.get<string>('home');
        const jdkPath = config.get<string>('jdk');
        const configFile = config.get<string>('config') || 'standalone.xml';
        const port = config.get<number>('port') || 8080;
        const managementPort = config.get<number>('managementPort') || 9990;

        items.push(new ServerItem(
            'JBoss Home',
            jbossHome || 'Not configured',
            vscode.TreeItemCollapsibleState.None,
            jbossHome ? 'file' : 'warning',
            'jboss.configureHome'
        ));

        items.push(new ServerItem(
            'JDK Path',
            jdkPath || 'Not configured',
            vscode.TreeItemCollapsibleState.None,
            jdkPath ? 'tools' : 'warning',
            'jboss.configureJdk'
        ));

        items.push(new ServerItem(
            'Configuration',
            configFile,
            vscode.TreeItemCollapsibleState.None,
            'settings',
            'jboss.configureConfig'
        ));

        items.push(new ServerItem(
            'HTTP Port',
            port.toString(),
            vscode.TreeItemCollapsibleState.None,
            'radio-tower',
            'jboss.configurePort'
        ));

        items.push(new ServerItem(
            'Management Port',
            managementPort.toString(),
            vscode.TreeItemCollapsibleState.None,
            'settings',
            'jboss.configureManagementPort'
        ));

        // Server URL (if running)
        if (status === 'running') {
            items.push(new ServerItem(
                'Server URL',
                `http://localhost:${port}`,
                vscode.TreeItemCollapsibleState.None,
                'link-external'
            ));
        }

        return items;
    }
}

class ServerItem extends vscode.TreeItem {
    constructor(
        public override readonly label: string,
        public override readonly description: string,
        public override readonly collapsibleState: vscode.TreeItemCollapsibleState,
        iconName?: string,
        public readonly commandId?: string
    ) {
        super(label, collapsibleState);
        this.tooltip = `${label}: ${description}`;

        if (iconName) {
            if (iconName === 'file' || iconName === 'warning' || iconName === 'tools' || iconName === 'settings' || iconName === 'radio-tower' || iconName === 'link-external') {
                this.iconPath = new vscode.ThemeIcon(iconName);
            }
        }

        // Add command for clickable configuration items
        if (commandId) {
            this.command = {
                command: commandId,
                title: `Configure ${label}`,
                arguments: [this.label]
            };
        }
    }
}
