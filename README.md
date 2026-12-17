# @heatzy/local

Local LAN transport library for Heatzy Wi-Fi products that expose the Gizwits GAgent protocol. It provides UDP discovery, TCP connection management, LAN authentication, heartbeat handling and raw P0 payload exchange.

This package does **not** yet decode Heatzy product datapoints. Product codecs will be added only after their read and write behaviour has been verified on real equipment.

## Status

Early transport-layer extraction from [Apollon77/node-ph803w](https://github.com/Apollon77/node-ph803w). Do not use it to control heating equipment until the relevant Heatzy product codec is released and tested.

## Install

```bash
npm install @heatzy/local
```

## Usage

```js
const { GizwitsLanDevice, GizwitsLanDiscovery } = require("@heatzy/local");

const discovery = new GizwitsLanDiscovery();
discovery.on("device", (device) =>
  console.log(device.ip, device.id, device.data3),
);
await discovery.discover();

const device = new GizwitsLanDevice("192.168.1.42");
await device.connect();
await device.login();

const { payload } = await device.readState();
console.log(payload.toString("hex"));
```

`payload` is the product-specific P0 state payload. Do not interpret it as a
Heatzy state until a matching codec exists.

## Debugging

```bash
DEBUG=heatzy-local* node example/discovery.js
DEBUG=heatzy-local* node example/data.js 192.168.1.42
```

## Protocol

See [PROTOCOL.md](PROTOCOL.md) for the generic Gizwits LAN framing and the
current boundary between transport and product codecs.

## License and provenance

This repository is derived from
[Apollon77/node-ph803w](https://github.com/Apollon77/node-ph803w), copyright
2021–2024 Ingo Fischer, and retains its MIT licence in [LICENSE](LICENSE).
Heatzy-specific additions are distributed under the same licence unless noted
otherwise.
