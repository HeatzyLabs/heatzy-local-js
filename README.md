# @heatzy/local

![Status: alpha](https://img.shields.io/badge/status-alpha-orange)
![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)

Node.js library, used to control Heatzy devices and read their status, via the local WiFi network, without reporting to the cloud.

`heatzy/local` implements the Gizwits/GAgent LAN transport (discovery, local TCP session,
authentication, heartbeat and reconnection), taken from [Apollon77/node-ph803w](https://github.com/Apollon77/node-ph803w) ; and exposes a small product-level API: discover a device, connect to it, read its decoded state and send a
command.

The device must already have been provisioned on Wi-Fi. The library does not
configure Wi-Fi and does not provide remote access outside the local network.

> This project is still in alpha release

## Compatibility

Only a product marked **Compatible** below has a dedicated codec and commands
validated on a real device. A shared Gizwits transport does not, on its own,
make another Heatzy product compatible.

| Device                                    | Product key                        | Status                  |
| ----------------------------------------- | ---------------------------------- | ----------------------- |
| Pilote (4th generation / `Pilote_Soc_C3`) | `46409c7f29d4411c85a3a46e5ee3703e` | **Compatible** _tested_ |
| Elec'Pro (BLE)                            | `9dacde7ef459421eaf8dc4bea9385634` | **Compatible**          |
| Pilote Pro                                | `a77a929fcf0d4631bc4f669080376891` | **Compatible** _tested_ |
| Glow (BLE)                                | `cffa0df68a52449085c5d1e72c2f6bb0` | **To be added**         |
| Shine                                     | `2884feb88e0b4f30b75ea5572276a102` | **To be added**         |

## Install

> This package will get published as a npm package once it is tested and stable.

For the alpha version, install it from a local checkout:

```bash
# From the project that will use the library
npm install /path/to/local-API/node-api
```

## API

```js
const { discover, connect, getState, sendCommand } = require("@heatzy/local");
```

- `discover(options?)` discovers Gizwits devices on the local network and
  returns their IP address, identifier and known Heatzy product metadata.
- `connect(ip, options?)` opens and authenticates a local connection. Pass the
  `productKey` explicitly when using a Pilote Pro.
- `getState(device)` reads and decodes the product state.
- `sendCommand(device, command, options?)` sends a partial product command.
  It waits for an immediate response, then reads the state to confirm the
  requested change when necessary. It returns `true` when confirmed and
  `false` when the command could not be confirmed.

Always close a connected device with `await device.destroy()` when finished.

### Discover devices

```js
const { discover } = require("@heatzy/local");

const devices = await discover();
for (const device of devices) {
  console.log(device.ip, device.id, device.product);
}
```

Discovery uses UDP broadcast. If the network blocks broadcast traffic (VLAN,
Wi-Fi client isolation, Docker networking), use the known device IP address
with `connect()` instead.

### Read a state and send a command

```js
const { connect, getState, sendCommand } = require("@heatzy/local");

const device = await connect("192.168.1.42", {
  productKey: "a77a929fcf0d4631bc4f669080376891", // Pilote Pro
  autoReconnect: false,
});

try {
  console.log(await getState(device));

  const confirmed = await sendCommand(device, { mode: "eco" });
  console.log(confirmed ? "Mode confirmed." : "Command not confirmed.");
} finally {
  await device.destroy();
}
```

For a Pilote (4th generation), use its product key
`46409c7f29d4411c85a3a46e5ee3703e` or omit `productKey` for the current
backwards-compatible default.

## Commands

### Using data points

Commands use the same data point model as HTTP API.

Examples :

```js
{mode: "cft"}       // also: eco, fro, stop, cft1, cft2
{derog_mode: 0}
{derog_time: 30}
{p1_data1: 170}
```

> Some data points are ignored by the API, obsolete or unused data points are thus not supported.

### Using aliases

Some data points can receive aliases.

Examples :

```js
{lock: true}  // alias for lock_switch
{timer: true} // alias for timer_switch
```

## Command-line examples

The repository includes runnable examples:

```bash
node example/discovery.js
node example/get-device-state.js 192.168.1.42
node example/send-command.js 192.168.1.42 '{"mode":"eco"}'
node example/reconnect-monitor.js 192.168.1.42
```

The `get-device-state.js` and `send-command.js` examples currently use the
Pilote codec by default.

## Local-network requirements

- The computer running Node.js and the Heatzy device must be able to reach
  each other on the same local network.
- UDP port `12414` is used for discovery; TCP port `12416` is used for the
  authenticated local session, state reads and commands.
- Network isolation, guest Wi-Fi, VLAN rules and Docker networking may block
  discovery or the TCP connection.
- A local connection controls heating equipment. Restrict access to the LAN
  and do not expose the device TCP port directly to the Internet.

## Development

```bash
npm test
npm run test:types
npm audit --omit=dev
```

## License and provenance

This repository is derived from
[Apollon77/node-ph803w](https://github.com/Apollon77/node-ph803w), copyright
2021–2024 Ingo Fischer, and retains its MIT licence in [LICENSE](LICENSE).
Heatzy-specific additions are distributed under the same licence unless noted
otherwise.
