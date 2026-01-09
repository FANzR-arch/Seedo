/**
 * [INPUT]  : Electron Main Process Events
 * [OUTPUT] : Rust Sidecar Process & IPC Messages
 * [POS]    : Electron <-> Rust Bridge
 * [DECISION]: 使用 Node.js spawn 管理子进程，通过 Stdio 管道通信，避免引入复杂 HTTP/Socket 依赖。
 */
const { spawn } = require('child_process');
const path = require('path');
const { app } = require('electron');

let sidecarProcess = null;

function start() {
    // Determine binary path based on environment
    const isDev = process.env.NODE_ENV === 'development';
    const binaryName = 'seedo-core.exe';

    // In Dev: use target/release/seedo-core.exe
    // In Prod: use resources/seedo-core.exe
    const binaryPath = isDev
        ? path.join(__dirname, '../src-native/target/release', binaryName)
        : path.join(process.resourcesPath, binaryName);

    console.log(`[Sidecar] Launching: ${binaryPath}`);

    try {
        sidecarProcess = spawn(binaryPath);

        sidecarProcess.stdout.on('data', (data) => {
            const str = data.toString().trim();
            // Might receive multiple lines
            str.split('\n').forEach(line => {
                if (!line) return;
                try {
                    const msg = JSON.parse(line);
                    // Broadcast to renderer if it's a result
                    // For now, assume any result with `duration` in it is today-stats
                    // Better: check ID or map IDs.
                    // For MVP: blindly forward details to renderer.

                    if (msg.result && Array.isArray(msg.result)) {
                        // Assumption: this is the payload for 'today-stats'
                        // Need access to mainWindow to send.
                        // Refactor: allow registering callback or pass mainWindow to start

                        // Quick fix: emit global event or require main?
                        // Better: `sidecar.on('message', ...)` in main.js
                        if (module.exports.onMessage) {
                            module.exports.onMessage(msg);
                        }
                    }
                } catch (e) {
                    console.log(`[Sidecar Raw]: ${line}`);
                }
            });
        });

        sidecarProcess.stderr.on('data', (data) => {
            console.error(`[Sidecar Error]: ${data}`);
        });

        sidecarProcess.on('close', (code) => {
            console.log(`[Sidecar] Exited with code ${code}`);
            sidecarProcess = null;
        });

    } catch (e) {
        console.error(`[Sidecar] Failed to spawn: ${e.message}`);
    }
}

function stop() {
    if (sidecarProcess) {
        console.log('[Sidecar] Killing process...');
        sidecarProcess.kill();
        sidecarProcess = null;
    }
}

function send(method, params = {}) {
    if (!sidecarProcess) return;

    const request = JSON.stringify({
        jsonrpc: '2.0',
        method,
        params,
        id: Date.now()
    });

    sidecarProcess.stdin.write(request + '\n');
}

module.exports = { start, stop, send, onMessage: null };
