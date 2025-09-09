import * as vscode from 'vscode';
import * as child_process from 'child_process';
import * as fs from 'fs';
import * as path from 'path';

export type ServerStatus = 'stopped' | 'starting' | 'running' | 'stopping';

export class JBossServerManager {
    private serverProcess: child_process.ChildProcess | null = null;
    private status: ServerStatus = 'stopped';
    private logBuffer: string[] = [];
    private onStatusChange?: (status: ServerStatus) => void;
    private onLogOutput?: (output: string) => void;

    constructor() {
        // Set up periodic health check
        setInterval(() => {
            if (this.status === 'running') {
                this.checkServerHealth();
            }
        }, 5000);
    }

    public getServerStatus(): ServerStatus {
        return this.status;
    }

    public setStatusChangeCallback(callback: (status: ServerStatus) => void) {
        this.onStatusChange = callback;
    }

    public setLogOutputCallback(callback: (output: string) => void) {
        this.onLogOutput = callback;
    }

    public async startServer(): Promise<void> {
        if (this.status !== 'stopped') {
            vscode.window.showWarningMessage('JBoss server is already running or starting');
            return;
        }

        const config = this.validateConfiguration();
        if (!config) {
            return;
        }

        this.status = 'starting';
        this.onStatusChange?.(this.status);

        try {
            await this.launchServer(config);
        } catch (error) {
            this.status = 'stopped';
            this.onStatusChange?.(this.status);
            vscode.window.showErrorMessage(`Failed to start JBoss server: ${error}`);
        }
    }

    public async stopServer(): Promise<void> {
        if (this.status !== 'running') {
            vscode.window.showWarningMessage('JBoss server is not running');
            return;
        }

        this.status = 'stopping';
        this.onStatusChange?.(this.status);

        try {
            await this.shutdownServer();
        } catch (error) {
            this.status = 'stopped';
            this.onStatusChange?.(this.status);
            vscode.window.showErrorMessage(`Failed to stop JBoss server: ${error}`);
        }
    }

    public async restartServer(): Promise<void> {
        if (this.status === 'running') {
            await this.stopServer();
            // Wait a bit for server to fully stop
            await new Promise(resolve => setTimeout(resolve, 2000));
        }
        await this.startServer();
    }


    private validateConfiguration(): { jbossHome: string; jdkPath: string; configFile: string; port: number; managementPort: number } | null {
        const config = vscode.workspace.getConfiguration('jboss');

        const jbossHome = config.get<string>('home');
        const jdkPath = config.get<string>('jdk');
        const configFile = config.get<string>('config') || 'standalone.xml';
        const port = config.get<number>('port') || 8080;
        const managementPort = config.get<number>('managementPort') || 9990;

        if (!jbossHome || !fs.existsSync(jbossHome)) {
            vscode.window.showErrorMessage('JBoss home directory is not configured or does not exist');
            return null;
        }

        if (!fs.existsSync(path.join(jbossHome, 'bin', 'standalone.bat'))) {
            vscode.window.showErrorMessage('Invalid JBoss home directory - standalone.bat not found');
            return null;
        }

        if (!jdkPath || !fs.existsSync(jdkPath)) {
            vscode.window.showErrorMessage('JDK path is not configured or does not exist');
            return null;
        }

        if (!fs.existsSync(path.join(jdkPath, 'bin', 'java.exe'))) {
            vscode.window.showErrorMessage('Invalid JDK path - java.exe not found');
            return null;
        }

        const configPath = path.join(jbossHome, 'standalone', 'configuration', configFile);
        if (!fs.existsSync(configPath)) {
            vscode.window.showErrorMessage(`Configuration file ${configFile} not found in JBoss configuration directory`);
            return null;
        }

        return { jbossHome, jdkPath, configFile, port, managementPort };
    }

    private async launchServer(config: { jbossHome: string; jdkPath: string; configFile: string; port: number; managementPort: number }): Promise<void> {
        const startupTimeout = vscode.workspace.getConfiguration('jboss').get<number>('startupTimeout') || 120;

        return new Promise((resolve, reject) => {
            // Create environment with proper Windows paths
            const env = Object.assign({}, process.env);
            env.JAVA_HOME = config.jdkPath;
            env.Path = `${config.jdkPath}\\bin;${env.Path || env.PATH}`;

            const standaloneBat = path.join(config.jbossHome, 'bin', 'standalone.bat');

            const args = [
                '-c', config.configFile,
                '-Djboss.http.port=' + config.port,
                '-Djboss.management.http.port=' + config.managementPort
            ];

            this.logOutput(`Starting JBoss server...\n`);
            this.logOutput(`JBoss Home: ${config.jbossHome}\n`);
            this.logOutput(`JDK Path: ${config.jdkPath}\n`);
            this.logOutput(`Configuration: ${config.configFile}\n`);
            this.logOutput(`Command: "${standaloneBat}" ${args.join(' ')}\n`);
            this.logOutput(`Working Directory: ${config.jbossHome}\n`);
            this.logOutput(`JAVA_HOME: ${env.JAVA_HOME}\n`);

            // Verify paths exist before spawning
            if (!fs.existsSync(standaloneBat)) {
                reject(new Error(`JBoss executable not found: ${standaloneBat}`));
                return;
            }

            if (!fs.existsSync(config.jbossHome)) {
                reject(new Error(`JBoss home directory not found: ${config.jbossHome}`));
                return;
            }

            // Verify configuration file exists
            const configPath = path.join(config.jbossHome, 'standalone', 'configuration', config.configFile);
            if (!fs.existsSync(configPath)) {
                reject(new Error(`Configuration file not found: ${configPath}`));
                return;
            }

            this.logOutput(`Configuration file verified: ${configPath}\n`);

            let tempBatchFile: string | undefined;

            try {
                // Create a temporary batch file to avoid quoting issues
                const tempDir = require('os').tmpdir();
                tempBatchFile = path.join(tempDir, `jboss_start_${Date.now()}.bat`);


                // Create batch file content that properly sets environment and runs JBoss
                const batchContent = `@echo off
setlocal
set "JAVA_HOME=${config.jdkPath}"
set "PATH=${config.jdkPath}\\bin;%PATH%"
set "JBOSS_HOME=${config.jbossHome}"

echo Starting JBoss with temporary batch file...
echo JBOSS_HOME: %JBOSS_HOME%
echo JAVA_HOME: %JAVA_HOME%
echo Working Directory: ${config.jbossHome}
echo Command: "${standaloneBat}" ${args.join(' ')}

cd /d "${config.jbossHome}"
"${standaloneBat}" ${args.join(' ')}
`;

                // Write the temporary batch file
                require('fs').writeFileSync(tempBatchFile, batchContent, 'utf8');
                this.logOutput(`Created temporary batch file: ${tempBatchFile}\n`);
                this.logOutput(`Batch file content:\n${batchContent}\n`);

                // Execute the temporary batch file
                this.serverProcess = child_process.spawn('cmd.exe', ['/C', tempBatchFile], {
                    cwd: config.jbossHome,
                    env: env,
                    stdio: ['pipe', 'pipe', 'pipe'],
                    windowsHide: true
                });

            } catch (spawnError) {
                this.logOutput(`Failed to create/start JBoss process: ${spawnError}\n`);
                const errorMessage = spawnError instanceof Error ? spawnError.message : String(spawnError);
                reject(new Error(`Failed to spawn JBoss process: ${errorMessage}`));
                return;
            }

            let startupTimeoutId: NodeJS.Timeout;
            let hasResolved = false;

            const cleanup = () => {
                if (startupTimeoutId) {
                    clearTimeout(startupTimeoutId);
                }
            };

            // Handle process events
            this.serverProcess.stdout?.on('data', (data) => {
                const output = data.toString();
                this.logOutput(output);

                // Check for successful startup indicators
                if (output.includes('JBoss EAP') || output.includes('WildFly') ||
                    output.includes('started in') || output.includes('listening on') ||
                    output.includes('WFLYSRV0025') || output.includes('Admin console listening')) {
                    if (!hasResolved) {
                        hasResolved = true;
                        cleanup();
                        this.status = 'running';
                        this.onStatusChange?.(this.status);
                        this.logOutput('JBoss server started successfully!\n');
                        resolve();
                    }
                }
            });

            this.serverProcess.stderr?.on('data', (data) => {
                const output = data.toString();
                this.logOutput(`[STDERR] ${output}`);

                // Some JBoss versions output startup messages to stderr
                if (output.includes('started in') || output.includes('listening on')) {
                    if (!hasResolved) {
                        hasResolved = true;
                        cleanup();
                        this.status = 'running';
                        this.onStatusChange?.(this.status);
                        this.logOutput('JBoss server started successfully!\n');
                        resolve();
                    }
                }
            });

            this.serverProcess.on('close', (code, signal) => {
                this.logOutput(`\nJBoss server process exited with code ${code}, signal ${signal}\n`);
                const wasRunning = this.status === 'running';
                this.serverProcess = null;
                this.status = 'stopped';
                this.onStatusChange?.(this.status);

                if (wasRunning && code !== 0) {
                    this.logOutput(`JBoss server stopped unexpectedly (exit code: ${code})\n`);
                } else if (wasRunning) {
                    this.logOutput('JBoss server stopped successfully\n');
                }

                // Clean up temporary batch file if it exists
                if (tempBatchFile && require('fs').existsSync(tempBatchFile)) {
                    try {
                        require('fs').unlinkSync(tempBatchFile);
                        this.logOutput(`Cleaned up temporary batch file: ${tempBatchFile}\n`);
                    } catch (e) {
                        this.logOutput(`Warning: Failed to clean up temporary file: ${e}\n`);
                    }
                }

                if (!hasResolved) {
                    hasResolved = true;
                    cleanup();
                    if (code === 0) {
                        resolve(); // Normal shutdown
                    } else {
                        // Provide more specific error messages based on exit code
                        let errorMsg = `JBoss server exited with code ${code}`;
                        if (code === 1) {
                            errorMsg += ' (likely configuration or startup error)';
                        } else if (code === 9009) {
                            errorMsg += ' (command not found - check paths)';
                        }
                        reject(new Error(errorMsg));
                    }
                }
            });

            this.serverProcess.on('error', (error) => {
                this.logOutput(`Process error: ${error.message}\n`);
                this.logOutput(`Error code: ${error.name}\n`);
                this.serverProcess = null;
                this.status = 'stopped';
                this.onStatusChange?.(this.status);

                if (!hasResolved) {
                    hasResolved = true;
                    cleanup();
                    reject(new Error(`Failed to start JBoss server: ${error.message}`));
                }
            });

            // Set startup timeout
            startupTimeoutId = setTimeout(() => {
                if (!hasResolved) {
                    hasResolved = true;
                    this.logOutput('Startup timeout reached\n');
                    this.killServer();
                    reject(new Error(`JBoss server startup timeout after ${startupTimeout} seconds`));
                }
            }, startupTimeout * 1000);
        });
    }

    private async shutdownServer(): Promise<void> {
        if (!this.serverProcess) {
            this.status = 'stopped';
            this.onStatusChange?.(this.status);
            return;
        }

        this.logOutput('Attempting to shutdown JBoss server gracefully...\n');

        return new Promise((resolve) => {
            let shutdownAttempted = false;

            const timeout = setTimeout(() => {
                this.logOutput('Graceful shutdown timeout - forcing shutdown...\n');
                this.forceKillServer();
                resolve();
            }, 30000); // 30 second timeout for graceful shutdown

            // Try JBoss management API shutdown first (if management port is available)
            this.tryManagementShutdown().then(() => {
                shutdownAttempted = true;
                this.logOutput('JBoss management shutdown initiated\n');
            }).catch(() => {
                // If management shutdown fails, try process signal
                this.logOutput('Management shutdown failed, trying process signal...\n');
                if (this.serverProcess) {
                    try {
                        // For Windows, we need to use taskkill to kill the entire process tree
                        const { spawn } = require('child_process');
                        const taskkill = spawn('taskkill', ['/PID', this.serverProcess.pid.toString(), '/T', '/F'], {
                            stdio: 'pipe'
                        });

                        taskkill.on('close', (code: number) => {
                            this.logOutput(`Taskkill completed with code ${code}\n`);
                            this.serverProcess = null;
                            this.status = 'stopped';
                            this.onStatusChange?.(this.status);
                            clearTimeout(timeout);
                            resolve();
                        });

                        taskkill.on('error', (err: Error) => {
                            this.logOutput(`Taskkill error: ${err.message}\n`);
                            // Fallback to original method
                            this.serverProcess?.kill('SIGKILL');
                        });

                    } catch (error) {
                        this.logOutput(`Error during shutdown: ${error}\n`);
                        this.serverProcess?.kill('SIGKILL');
                    }
                }
            });

            // Fallback: Check if process is still running
            const checkProcess = setInterval(() => {
                if (!this.serverProcess || this.serverProcess.killed) {
                    clearTimeout(timeout);
                    clearInterval(checkProcess);
                    this.status = 'stopped';
                    this.onStatusChange?.(this.status);
                    this.logOutput('JBoss server stopped successfully\n');
                    resolve();
                }
            }, 2000);
        });
    }

    private async tryManagementShutdown(): Promise<void> {
        const config = vscode.workspace.getConfiguration('jboss');
        const managementPort = config.get<number>('managementPort') || 9990;
        const jbossHome = config.get<string>('home');

        if (!jbossHome) {
            throw new Error('JBoss home not configured');
        }

        return new Promise((resolve, reject) => {
            // Try to use JBoss CLI to shutdown gracefully
            const jbossCli = path.join(jbossHome, 'bin', 'jboss-cli.bat');
            const { spawn } = require('child_process');

            const cliProcess = spawn(jbossCli, ['--connect', `--controller=localhost:${managementPort}`, ':shutdown'], {
                cwd: jbossHome,
                stdio: 'pipe'
            });

            let timeout = setTimeout(() => {
                cliProcess.kill();
                reject(new Error('JBoss CLI shutdown timeout'));
            }, 10000);

            cliProcess.on('close', (code: number) => {
                clearTimeout(timeout);
                if (code === 0) {
                    resolve();
                } else {
                    reject(new Error(`JBoss CLI exited with code ${code}`));
                }
            });

            cliProcess.on('error', (err: Error) => {
                clearTimeout(timeout);
                reject(err);
            });
        });
    }

    private forceKillServer(): void {
        if (this.serverProcess) {
            try {
                // Use taskkill to kill the entire process tree
                const { spawn } = require('child_process');
                const taskkill = spawn('taskkill', ['/PID', this.serverProcess.pid.toString(), '/T', '/F'], {
                    stdio: 'pipe'
                });

                taskkill.on('close', () => {
                    this.serverProcess = null;
                    this.status = 'stopped';
                    this.onStatusChange?.(this.status);
                    this.logOutput('Force killed JBoss server process tree\n');
                });

                taskkill.on('error', (err: Error) => {
                    this.logOutput(`Taskkill error: ${err.message}\n`);
                    // Fallback to SIGKILL
                    if (this.serverProcess && !this.serverProcess.killed) {
                        this.serverProcess.kill('SIGKILL');
                    }
                });

            } catch (error) {
                this.logOutput(`Error during force kill: ${error}\n`);
                try {
                    if (this.serverProcess && !this.serverProcess.killed) {
                        this.serverProcess.kill('SIGKILL');
                    }
                } catch (killError) {
                    this.logOutput(`Failed to kill process: ${killError}\n`);
                }
            }
        }
        this.serverProcess = null;
        this.status = 'stopped';
        this.onStatusChange?.(this.status);
    }

    private killServer(): void {
        if (this.serverProcess) {
            try {
                process.kill(this.serverProcess.pid!, 'SIGKILL');
            } catch (error) {
                // Process might already be dead
            }
            this.serverProcess = null;
        }
        this.status = 'stopped';
        this.onStatusChange?.(this.status);
    }

    private checkServerHealth(): void {
        // Skip health check if server is not supposed to be running
        if (this.status !== 'running') {
            return;
        }

        const config = vscode.workspace.getConfiguration('jboss');
        const port = config.get<number>('port') || 8080;
        const managementPort = config.get<number>('managementPort') || 9990;

        // Check if the process is still alive first
        if (this.serverProcess && !this.serverProcess.killed) {
            // Process is still running, do HTTP health check
            this.checkHttpHealth(port);
        } else if (this.status === 'running') {
            // Process is dead but status says running - update status
            this.logOutput('JBoss process not found - server may have crashed\n');
            this.status = 'stopped';
            this.onStatusChange?.(this.status);
        }
    }

    private checkHttpHealth(port: number): void {
        const http = require('http');

        const options = {
            hostname: 'localhost',
            port: port,
            path: '/',
            method: 'GET',
            timeout: 5000
        };

        const req = http.request(options, (res: any) => {
            // If we get any response, server is likely running
            req.destroy();
        });

        req.on('error', (err: Error) => {
            // Connection failed - but this might be temporary
            // Only mark as stopped if we've had multiple failures
            if (this.status === 'running') {
                this.logOutput(`HTTP health check failed: ${err.message}\n`);
                // Don't immediately mark as stopped - JBoss might be slow to respond
            }
        });

        req.on('timeout', () => {
            req.destroy();
            if (this.status === 'running') {
                this.logOutput('HTTP health check timeout\n');
            }
        });

        req.end();
    }

    private logOutput(output: string): void {
        this.logBuffer.push(output);
        // Keep only last 1000 lines
        if (this.logBuffer.length > 1000) {
            this.logBuffer = this.logBuffer.slice(-1000);
        }
        this.onLogOutput?.(output);
    }

    public getLogs(): string {
        return this.logBuffer.join('');
    }

    public clearLogs(): void {
        this.logBuffer = [];
    }
}
