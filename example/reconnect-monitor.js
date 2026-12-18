#!/usr/bin/env node
const {connect} = require('..');

const ip = process.argv[2];
if (!ip) {
    console.error('Usage: node example/reconnect-monitor.js <device-ip>');
    process.exit(1);
}

let device;
let connectionCount = 0;
let loginInProgress = false;

function log(event, data) {
    console.log(JSON.stringify({at: new Date().toISOString(), event, ...data}));
}

async function authenticate() {
    if (loginInProgress) {
        return;
    }
    loginInProgress = true;
    try {
        await device.login();
        log('login_success', {connectionCount});
    } catch (error) {
        log('session_error', {connectionCount, error: String(error)});
    } finally {
        loginInProgress = false;
    }
}

async function main() {
    device = await connect({
        ip,
        autoReconnect: true,
        reconnectDelay: 2000,
        pingInterval: 4000,
        responseTimeout: 5000
    });

    connectionCount++;
    device.on('connected', () => {
        connectionCount++;
        log('connected', {connectionCount});
        authenticate();
    });
    device.on('disconnected', () => log('disconnected', {connectionCount}));
    device.on('error', error => log('socket_error', {error: String(error)}));

    log('connected', {connectionCount});
    log('login_success', {connectionCount});
}

process.on('SIGINT', async () => {
    if (device) {
        await device.destroy();
    }
    process.exit(0);
});

main().catch(error => {
    log('initial_connection_error', {error: String(error)});
    process.exitCode = 1;
});
