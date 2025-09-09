# JBoss VS Code Extension

A VS Code extension for managing JBoss Application Server directly within the VS Code environment.

## Features

### 🚀 Server Lifecycle Management
- **Start JBoss**: Launch JBoss server with configured settings
- **Stop JBoss**: Gracefully shutdown running JBoss instance
- **Real-time Status**: Visual indicators for server state (running, stopped, starting, stopping)

### 📋 Live Log Viewer
- **Real-time Streaming**: Display JBoss server logs in real-time within VS Code
- **Output Channel**: Dedicated "JBoss Server Logs" output channel
- **Log Persistence**: Logs remain available during the session

### ⚙️ Configuration Management
- **JBoss Home Directory**: Configure JBoss installation path
- **JDK Path**: Set Java Development Kit location
- **Configuration File**: Choose which standalone.xml to use
- **Port Configuration**: Set HTTP and management ports
- **Tuned standalone.conf**: Get optimized configuration for your environment
- **Workspace Settings**: Project-specific configurations

### 🎛️ User Interface
- **Sidebar Panel**: Main control panel in VS Code Explorer
- **Status Bar**: Quick server status indicator
- **Command Palette**: Keyboard shortcuts for common operations
- **Context Menus**: Right-click options for quick actions
- **Optimized Configuration**: One-click access to performance-tuned standalone.conf

## How to Use

### Installation

1. **Clone or download** this repository
2. **Open in VS Code**:
   ```bash
   code .
   ```
3. **Install dependencies**:
   ```bash
   npm install
   ```
4. **Compile the extension**:
   ```bash
   npm run compile
   ```
5. **Package the extension** (optional):
   ```bash
   npx vsce package
   ```
6. **Install the .vsix file** in VS Code

### Configuration

1. **Open VS Code** in your project workspace
2. **Find the JBoss Server panel** in the Explorer sidebar
3. **Click the settings icon** or use Command Palette: `JBoss: Configure`
4. **Configure the following**:
   - **JBoss Home Directory**: Browse to your JBoss installation directory
   - **JDK Path**: Select your Java Development Kit installation
   - **Configuration File**: Choose your JBoss configuration file
   - **Ports**: Set HTTP and management ports

### Starting JBoss Server

1. **Method 1**: Click the ▶️ (play) button in the JBoss Server panel
2. **Method 2**: Use Command Palette: `Ctrl+Shift+P` → `JBoss: Start JBoss Server`
3. **Method 3**: Click the status bar item and select Start

### Viewing Logs

1. **Method 1**: Click the 📄 (output) button in the JBoss Server panel
2. **Method 2**: Use Command Palette: `JBoss: Show JBoss Logs`
3. **Method 3**: Click on "JBoss Server Logs" in the Output panel dropdown

### Stopping Server

- **Stop**: Click the ⏹️ (stop) button or use `JBoss: Stop JBoss Server`

### Optimized Configuration Generator

The extension includes a powerful **"Show Tuned standalone.conf"** feature that generates optimized JVM settings for your specific environment:

#### How to Use
1. **Click the 📄 button** in the JBoss Server panel
2. **Copy the optimized configuration** from the opened file
3. **Save as `standalone.conf`** in your JBoss `bin` directory
4. **Restart JBoss** to apply the optimizations

#### Optimization Features
- **Anti-lag JVM settings** for smooth development experience
- **Memory tuning** optimized for 16GB RAM systems
- **Z Garbage Collector** for ultra-low latency
- **Windows-specific optimizations** to reduce memory fragmentation
- **JBoss-specific performance boosts** for faster operations
- **Development-friendly settings** that work alongside IDEs and browsers

## Status Indicators

### Sidebar Panel
- 🟢 **Green**: Server is running
- 🔄 **Yellow spinning**: Server is starting
- 🟠 **Orange spinning**: Server is stopping
- 🔴 **Red**: Server is stopped

### Status Bar
- Shows current server status with appropriate icon
- Click to quickly access logs

