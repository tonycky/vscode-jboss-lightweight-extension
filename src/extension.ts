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

    // Configuration commands
    context.subscriptions.push(
        vscode.commands.registerCommand('jboss.configureHome', async () => {
            const config = vscode.workspace.getConfiguration('jboss');
            const currentHome = config.get<string>('home');

            const folderUri = await vscode.window.showOpenDialog({
                canSelectFiles: false,
                canSelectFolders: true,
                canSelectMany: false,
                defaultUri: currentHome ? vscode.Uri.file(currentHome) : undefined,
                openLabel: 'Select JBoss Home Directory'
            });

            if (folderUri && folderUri[0]) {
                const selectedPath = folderUri[0].fsPath;
                await config.update('home', selectedPath, vscode.ConfigurationTarget.Workspace);
                vscode.window.showInformationMessage(`JBoss Home set to: ${selectedPath}`);
                serverProvider.refresh();
            }
        })
    );

    context.subscriptions.push(
        vscode.commands.registerCommand('jboss.configureJdk', async () => {
            const config = vscode.workspace.getConfiguration('jboss');
            const currentJdk = config.get<string>('jdk');

            const folderUri = await vscode.window.showOpenDialog({
                canSelectFiles: false,
                canSelectFolders: true,
                canSelectMany: false,
                defaultUri: currentJdk ? vscode.Uri.file(currentJdk) : undefined,
                openLabel: 'Select JDK Directory'
            });

            if (folderUri && folderUri[0]) {
                const selectedPath = folderUri[0].fsPath;
                await config.update('jdk', selectedPath, vscode.ConfigurationTarget.Workspace);
                vscode.window.showInformationMessage(`JDK Path set to: ${selectedPath}`);
                serverProvider.refresh();
            }
        })
    );

    context.subscriptions.push(
        vscode.commands.registerCommand('jboss.configureConfig', async () => {
            const config = vscode.workspace.getConfiguration('jboss');
            const jbossHome = config.get<string>('home');
            let defaultUri: vscode.Uri | undefined;

            if (jbossHome) {
                defaultUri = vscode.Uri.file(path.join(jbossHome, 'standalone', 'configuration'));
            }

            const fileUri = await vscode.window.showOpenDialog({
                canSelectFiles: true,
                canSelectFolders: false,
                canSelectMany: false,
                defaultUri: defaultUri,
                filters: {
                    'XML files': ['xml'],
                    'All files': ['*']
                },
                openLabel: 'Select JBoss Configuration File'
            });

            if (fileUri && fileUri[0]) {
                const selectedPath = fileUri[0].fsPath;
                const configFileName = path.basename(selectedPath);
                await config.update('config', configFileName, vscode.ConfigurationTarget.Workspace);
                vscode.window.showInformationMessage(`Configuration file set to: ${configFileName}`);
                serverProvider.refresh();
            }
        })
    );

    context.subscriptions.push(
        vscode.commands.registerCommand('jboss.configurePort', async () => {
            const config = vscode.workspace.getConfiguration('jboss');
            const currentPort = config.get<number>('port') || 8080;

            const portString = await vscode.window.showInputBox({
                prompt: 'Enter JBoss HTTP Port',
                value: currentPort.toString(),
                validateInput: (value) => {
                    const port = parseInt(value);
                    if (isNaN(port) || port < 1 || port > 65535) {
                        return 'Please enter a valid port number (1-65535)';
                    }
                    return null;
                }
            });

            if (portString) {
                const port = parseInt(portString);
                await config.update('port', port, vscode.ConfigurationTarget.Workspace);
                vscode.window.showInformationMessage(`HTTP Port set to: ${port}`);
                serverProvider.refresh();
            }
        })
    );

    context.subscriptions.push(
        vscode.commands.registerCommand('jboss.configureManagementPort', async () => {
            const config = vscode.workspace.getConfiguration('jboss');
            const currentPort = config.get<number>('managementPort') || 9990;

            const portString = await vscode.window.showInputBox({
                prompt: 'Enter JBoss Management Port',
                value: currentPort.toString(),
                validateInput: (value) => {
                    const port = parseInt(value);
                    if (isNaN(port) || port < 1 || port > 65535) {
                        return 'Please enter a valid port number (1-65535)';
                    }
                    return null;
                }
            });

            if (portString) {
                const port = parseInt(portString);
                await config.update('managementPort', port, vscode.ConfigurationTarget.Workspace);
                vscode.window.showInformationMessage(`Management Port set to: ${port}`);
                serverProvider.refresh();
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

