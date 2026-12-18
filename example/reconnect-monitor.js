#!/usr/bin/env node
const {GizwitsLanDevice, PiloteSocC3Codec} = require('..');

const ip = process.argv[2];
if (!ip) {
    console.error('Usage: node example/reconnect-monitor.js <device-ip>');
    process.exit(1);
}

const device = new GizwitsLanDevice({
    ip,
    autoReconnect: true,
    reconnectDelay: 2000,
    pingInterval: 4000,
    responseTimeout: 5000
});
let connectionCount = 0;
let loginInProgress = false;

function log(event, data) {
    console.log(JSON.stringify({at: new Date().toISOString(), event, ...data}));
}

async function authenticateAndRead() {
    if (loginInProgress) {
        return;
    }
    loginInProgress = true;
    try {
        await device.login();
        log('login_success', {connectionCount});
        const state = PiloteSocC3Codec.decodeState((await device.readState()).payload);
        log('state_read', {
            connectionCount,
            mode: state.mode,
            lock: state.lock,
            timer: state.timer
        });
    } catch (error) {
        log('session_error', {connectionCount, error: String(error)});
    } finally {
        loginInProgress = false;
    }
}

device.on('connected', () => {
    connectionCount++;
    log('connected', {connectionCount});
    authenticateAndRead();
});
device.on('disconnected', () => log('disconnected', {connectionCount}));
device.on('error', error => log('socket_error', {error: String(error)}));

process.on('SIGINT', async () => {
    await device.destroy();
    process.exit(0);
});

device.connect().catch(error => {
    log('initial_connection_error', {error: String(error)});
    process.exitCode = 1;
});
