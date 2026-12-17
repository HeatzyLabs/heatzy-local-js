/**
 * Example script to discover Gizwits LAN devices in your network via UDP packets
 *
 * Usage: node discovery.js
 *
 * To see debug output call like: DEBUG=heatzy-local* node discovery.js
 *
 * If you have a firewall, you may need to allow responses with:
 *   sudo ufw allow proto udp from 0.0.0.0/0 port 12414
 */

const { GizwitsLanDiscovery } = require('../index');

const discovery = new GizwitsLanDiscovery();

discovery.on('error', err => {
    console.log(`ERROR: ${err}`);
});

discovery.on('device', data => {
    console.log(`Gizwits LAN Device ${data.id} discovered on ${data.ip}`);
    console.log(JSON.stringify(data));
});

console.log('Discovering Gizwits LAN devices ... CTRL-C to quit');

discovery.discover();
