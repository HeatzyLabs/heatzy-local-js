# Gizwits GAgent LAN transport

This document describes the generic LAN transport currently implemented by
`@heatzy/local`. It deliberately does not define any Heatzy datapoint layout.
Those layouts are product- and firmware-specific and will be documented in
separate codecs after validation.

## Network endpoints

- UDP port `12414`: discovery request;
- UDP source port `2415`: commonly used by device discovery replies;
- TCP port `12416`: authenticated local session, state reads and control.

Network broadcast may be filtered by Wi-Fi client isolation, VLANs or Docker
networking. A direct IP connection remains possible where discovery is not.

## Frame format

Frames begin with `00 00 00 03`, followed by a variable-length integer
containing the number of bytes after the length, a flag byte (`00`) and a
two-byte command type.

```text
00 00 00 03 | length (varint) | 00 | command (2 bytes) | command payload
```

Implemented command flow:

1. UDP discovery request `0000000303000003`, response type `0004`;
2. TCP passcode request `0000000303000006`, response type `0007`;
3. TCP login with command type `0008`, response type `0009`;
4. P0 state-read request through command type `0090`, response type `0091`;
5. heartbeat `0015` / `0016`.

`0091` responses are exposed as `{ payload: Buffer }`. `0094` control
responses are exposed as `{ sequence, payload: Buffer }`. Decoding the P0
payload belongs to a Heatzy product codec, not to this transport package.

## Sources and scope

The framing and flow were originally documented in the upstream project
[`Apollon77/node-ph803w`](https://github.com/Apollon77/node-ph803w) and in
Gizwits GAgent reference material. They are a compatibility starting point,
not proof that every Heatzy model implements every command identically.
