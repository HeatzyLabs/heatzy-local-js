/**
 * Example script to get Data from a Gizwits LAN device
 *
 * Usage: node data.js <IP address>
 *
 * To see debug output call like: DEBUG=heatzy-local* node data.js <IP address>
 */

const { GizwitsLanDevice } = require('../index');

async function main() {
    const device = new GizwitsLanDevice(process.argv[2]);

    device.on('error', err => {
        console.log('Error: ' + err);
    });

    device.on('data', data => {
        console.log('Data: ' + JSON.stringify(data));
    });

    device.on('connected', async () => {
        await device.login();
        await device.readState();
    });

    await device.connect();
}

if (process.argv.length !== 3) {
    console.log('Usage: node data.js 111.222.333.444');
    process.exit();
}

main();
