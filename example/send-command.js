#!/usr/bin/env node
/**
 * Send one Heatzy Pilote command on the local network.
 *
 * Usage: node example/send-command.js <device-ip> '<command-json>'
 * Example: node example/send-command.js 192.168.12.345 '{"mode":"eco"}'
 */

const {connect, sendCommand} = require('..');

const ip = process.argv[2];
const commandJson = process.argv[3];
if (!ip || !commandJson) {
    console.error("Usage: node example/send-command.js <device-ip> '<command-json>'");
    process.exit(1);
}

let command;
try {
    command = JSON.parse(commandJson);
} catch {
    console.error('Command must be valid JSON, for example: {"mode":"eco"}');
    process.exit(1);
}

async function main() {
    const device = await connect(ip);
    try {
        const confirmed = await sendCommand(device, command);
        console.log(confirmed ? 'Command confirmed.' : 'Command sent but not confirmed.');
    } finally {
        await device.destroy();
    }
}

main().catch(error => {
    console.error(`Could not send command: ${error.message}`);
    process.exitCode = 1;
});
