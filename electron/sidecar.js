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
const pendingRequests = new Map();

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

                    // 1. Handle Response to Request
                    if (msg.id !== undefined && pendingRequests.has(msg.id)) {
                        const { resolve, reject } = pendingRequests.get(msg.id);
                        if (msg.error) {
                            reject(msg.error);
                        } else {
                            resolve(msg.result);
                        }
                        pendingRequests.delete(msg.id);
                        return;
                    }

                    // 2. Handle Push Notifications (Legacy/Updates)
                    if (msg.result !== undefined && msg.id === null) {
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
    // Fire and forget (Notification)
    if (!sidecarProcess) return;

    const request = JSON.stringify({
        jsonrpc: '2.0',
        method,
        params,
        id: null
    });

    sidecarProcess.stdin.write(request + '\n');
}

function request(method, params = {}) {
    return new Promise((resolve, reject) => {
        if (!sidecarProcess) {
            return reject(new Error('Sidecar not running'));
        }

        const id = Date.now() + Math.random(); // Unique ID
        pendingRequests.set(id, { resolve, reject });

        const payload = JSON.stringify({
            jsonrpc: '2.0',
            method,
            params,
            id
        });

        try {
            sidecarProcess.stdin.write(payload + '\n');

            // Timeout safety
            setTimeout(() => {
                if (pendingRequests.has(id)) {
                    pendingRequests.delete(id);
                    reject(new Error(`Request timeout: ${method}`));
                }
            }, 10000); // 10s timeout
        } catch (e) {
            pendingRequests.delete(id);
            reject(e);
        }
    });
}

module.exports = { start, stop, send, request, onMessage: null };
