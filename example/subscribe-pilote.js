#!/usr/bin/env node
/**
 * Display spontaneous Pilote C3 states with common aliases.
 *
 * Usage: node example/subscribe-pilote.js <device-ip>
 * Stop with Ctrl+C. The first state appears when the device next publishes it.
 */

const {connect, subscribe} = require('..');

const ip = process.argv[2];
if (!ip) {
    console.error('Usage: node example/subscribe-pilote.js <device-ip>');
    process.exit(1);
}

async function main() {
    const device = await connect(ip, {
        productKey: '46409c7f29d4411c85a3a46e5ee3703e'
    });
    const unsubscribe = subscribe(device, state => {
        console.log(JSON.stringify(state, null, 2));
    }, {useAliases: true});

    device.on('error', error => console.error(`Connection error: ${error.message}`));
    device.on('connected', () => {
        device.login().catch(error => console.error(`Reauthentication failed: ${error.message}`));
    });

    console.log('Listening for spontaneous Pilote states. Press Ctrl+C to stop.');
    process.once('SIGINT', async () => {
        unsubscribe();
        await device.destroy();
        process.exit(0);
    });
}

main().catch(error => {
    console.error(`Could not subscribe to Pilote states: ${error.message}`);
    process.exitCode = 1;
});
