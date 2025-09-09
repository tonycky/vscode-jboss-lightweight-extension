import * as vscode from 'vscode';
import * as fs from 'fs';
import * as path from 'path';
import { JBossServerProvider } from './providers/serverProvider';
import { JBossServerManager } from './managers/serverManager';
import { LogViewer } from './views/logViewer';

let serverProvider: JBossServerProvider;
let serverManager: JBossServerManager;
let logViewer: LogViewer;
let statusBarItem: vscode.StatusBarItem;

export function activate(context: vscode.ExtensionContext) {
    console.log('JBoss VS Code Extension is now active!');

    // Initialize components
    serverManager = new JBossServerManager();
    logViewer = new LogViewer();
    serverProvider = new JBossServerProvider(serverManager, logViewer);

    // Create status bar item
    statusBarItem = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, 100);
    statusBarItem.command = 'jboss.showLogs';
    context.subscriptions.push(statusBarItem);
    updateStatusBar();

    // Register tree data provider for the sidebar
    vscode.window.registerTreeDataProvider('jbossServerManager', serverProvider);
    context.subscriptions.push(
        vscode.window.onDidChangeActiveTextEditor(() => updateStatusBar())
    );

    // Register commands
    context.subscriptions.push(
        vscode.commands.registerCommand('jboss.start', async () => {
            await serverManager.startServer();
            serverProvider.refresh();
            updateStatusBar();
        })
    );

    context.subscriptions.push(
        vscode.commands.registerCommand('jboss.stop', async () => {
            await serverManager.stopServer();
            serverProvider.refresh();
            updateStatusBar();
        })
    );

    context.subscriptions.push(
        vscode.commands.registerCommand('jboss.showLogs', () => {
            logViewer.showLogs();
        })
    );

    context.subscriptions.push(
        vscode.commands.registerCommand('jboss.validate', async () => {
            const config = vscode.workspace.getConfiguration('jboss');
            const jbossHome = config.get<string>('home');
            const jdkPath = config.get<string>('jdk');
            const configFile = config.get<string>('config') || 'standalone.xml';

            let validationMessage = 'Configuration Validation Results:\n\n';

            // Check JBoss Home
            if (!jbossHome) {
                validationMessage += '❌ JBoss Home: Not configured\n';
            } else if (!fs.existsSync(jbossHome)) {
                validationMessage += `❌ JBoss Home: Directory does not exist - ${jbossHome}\n`;
            } else {
                const standaloneBat = path.join(jbossHome, 'bin', 'standalone.bat');
                if (!fs.existsSync(standaloneBat)) {
                    validationMessage += `❌ JBoss Home: standalone.bat not found in ${jbossHome}\\bin\n`;
                } else {
                    validationMessage += `✅ JBoss Home: Valid - ${jbossHome}\n`;
                }
            }

            // Check JDK
            if (!jdkPath) {
                validationMessage += '❌ JDK Path: Not configured\n';
            } else if (!fs.existsSync(jdkPath)) {
                validationMessage += `❌ JDK Path: Directory does not exist - ${jdkPath}\n`;
            } else {
                const javaExe = path.join(jdkPath, 'bin', 'java.exe');
                if (!fs.existsSync(javaExe)) {
                    validationMessage += `❌ JDK Path: java.exe not found in ${jdkPath}\\bin\n`;
                } else {
                    validationMessage += `✅ JDK Path: Valid - ${jdkPath}\n`;
                }
            }

            // Check Configuration File
            if (jbossHome) {
                const configPath = path.join(jbossHome, 'standalone', 'configuration', configFile);
                if (!fs.existsSync(configPath)) {
                    validationMessage += `❌ Configuration: ${configFile} not found in ${jbossHome}\\standalone\\configuration\n`;
                } else {
                    validationMessage += `✅ Configuration: ${configFile} found\n`;
                }
            }

            // Show results
            const outputChannel = vscode.window.createOutputChannel('JBoss Validation');
            outputChannel.clear();
            outputChannel.append(validationMessage);
            outputChannel.show();
        })
    );


    context.subscriptions.push(
        vscode.commands.registerCommand('jboss.showTunedStandaloneConf', async () => {
            const extensionPath = context.extensionPath;
            const confFilePath = path.join(extensionPath, 'out', 'views', 'optimized-standalone.conf');

            try {
                const confContent = await fs.promises.readFile(confFilePath, 'utf8');

                // Create or show a document with the configuration
                const doc = await vscode.workspace.openTextDocument({
                    content: confContent,
                    language: 'shellscript'
                });

                await vscode.window.showTextDocument(doc, {
                    preview: false,
                    viewColumn: vscode.ViewColumn.One
                });

                vscode.window.showInformationMessage('Opened optimized standalone.conf. Copy the content to your JBoss configuration directory.');
            } catch (error) {
                vscode.window.showErrorMessage(`Failed to load optimized standalone.conf: ${error}`);
            }
        })
    );


    // Watch for configuration changes
    context.subscriptions.push(
        vscode.workspace.onDidChangeConfiguration(e => {
            if (e.affectsConfiguration('jboss')) {
                serverProvider.refresh();
                updateStatusBar();
            }
        })
    );

    // Initial refresh
    serverProvider.refresh();
}

export function deactivate() {
    if (serverManager) {
        serverManager.stopServer();
    }
}

function updateStatusBar() {
    const status = serverManager.getServerStatus();
    let icon = '';
    let color = '';

    switch (status) {
        case 'running':
            icon = '$(server-environment)';
            color = 'green';
            break;
        case 'starting':
            icon = '$(sync~spin)';
            color = 'yellow';
            break;
        case 'stopping':
            icon = '$(sync~spin)';
            color = 'orange';
            break;
        case 'stopped':
            icon = '$(server-environment)';
            color = 'red';
            break;
        default:
            icon = '$(server-environment)';
            color = 'gray';
    }

    statusBarItem.text = `${icon} JBoss: ${status}`;
    statusBarItem.color = color;
    statusBarItem.show();
}

