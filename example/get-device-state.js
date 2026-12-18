#!/usr/bin/env node
/**
 * Read the decoded state of one Heatzy device on the local network.
 *
 * Usage: node example/get-device-state.js <device-ip>
 */

const {connect, getState} = require('..');

const ip = process.argv[2];
if (!ip) {
    console.error('Usage: node example/get-device-state.js <device-ip>');
    process.exit(1);
}

async function main() {
    const device = await connect(ip);
    try {
        const state = await getState(device);
        console.log(JSON.stringify(state, null, 2));
    } finally {
        await device.destroy();
    }
}

main().catch(error => {
    console.error(`Could not read device state: ${error.message}`);
    process.exitCode = 1;
});
