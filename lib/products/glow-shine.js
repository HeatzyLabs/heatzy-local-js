/**
 * Shared Glow and Shine codec. The layout is based on Glow reports;
 * lock remains to be verified on the device.
 */
const programDatapoints = require('./program-datapoints');
const MODES = Object.freeze(['cft', 'eco', 'fro', 'stop']);
const STATE_BYTES = 103;
const PROGRAM_ATTRIBUTES = Object.freeze({days: 7, blocksPerDay: 12, firstId: 11});

class GlowShineCodec {
    static decodeState(payload) {
        if (!Buffer.isBuffer(payload)) {
            throw new TypeError('Glow and Shine state payload must be a Buffer');
        }
        const state = payload.length === STATE_BYTES + 1 ? payload.subarray(1) : payload;
        if (state.length !== STATE_BYTES) {
            throw new RangeError(`Glow and Shine state payload must contain ${STATE_BYTES} bytes, received ${state.length}`);
        }
        return {
            mode: MODES[(state[0] >> 1) & 0x03],
            on_off: state[0] & 0x01,
            ...programDatapoints(state, PROGRAM_ATTRIBUTES),
            cur_mode: state[99],
            // On Glow, this datapoint also controls the programming mode.
            derog_mode: state[96],
            derog_time: state[102]
        };
    }

    static createControlRequest() {
        throw new Error('Glow and Shine commands are not implemented yet');
    }
}

module.exports = GlowShineCodec;
