/**
 * Shared Glow and Shine codec. The layout is based on Glow reports.
 */
const programDatapoints = require('./program-datapoints');
const MODES = Object.freeze(['cft', 'eco', 'fro', 'stop']);
const STATE_BYTES = 103;
const PROGRAM_ATTRIBUTES = Object.freeze({days: 7, blocksPerDay: 12, firstId: 11});
const CONTROL_MASK_BYTES = 13;
const TEMPERATURE_CONTROLS = Object.freeze({
    cft_tempL: {index: 1, mask: 0x04, max: 255},
    cft_tempH: {index: 2, mask: 0x08, max: 1},
    eco_tempL: {index: 3, mask: 0x10, max: 255},
    eco_tempH: {index: 4, mask: 0x20, max: 1}
});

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
            cft_tempL: state[1],
            cft_tempH: state[2],
            eco_tempL: state[3],
            eco_tempH: state[4],
            cur_tempL: state[6],
            cur_tempH: state[7],
            ...programDatapoints(state, PROGRAM_ATTRIBUTES),
            cur_mode: state[99],
            LOCK_C: state[100],
            com_temp: state[101],
            // On Glow, this datapoint also controls the programming mode.
            derog_mode: state[96],
            derog_time: state[102]
        };
    }

    static encodeControl(update) {
        if (!update || typeof update !== 'object' || Array.isArray(update) || Object.keys(update).length === 0) {
            throw new TypeError('A Glow and Shine control update is required');
        }
        const mask = Buffer.alloc(CONTROL_MASK_BYTES);
        const values = Buffer.alloc(STATE_BYTES);
        for (const [field, value] of Object.entries(update)) {
            if (Object.hasOwn(TEMPERATURE_CONTROLS, field)) {
                const attribute = TEMPERATURE_CONTROLS[field];
                if (!Number.isInteger(value) || value < 0 || value > attribute.max) {
                    throw new RangeError(`Glow and Shine ${field} must be an integer between 0 and ${attribute.max}`);
                }
                mask[12] |= attribute.mask;
                values[attribute.index] = value;
                continue;
            }
            if (field === 'com_temp') {
                if (!Number.isInteger(value) || value < 0 || value > 255) {
                    throw new RangeError('Glow and Shine com_temp must be an integer between 0 and 255');
                }
                mask[0] |= 0x40;
                values[101] = value;
                continue;
            }
            if (field === 'on_off' || field === 'LOCK_C') {
                if (value !== 0 && value !== 1 && typeof value !== 'boolean') {
                    throw new RangeError(`Glow and Shine ${field} must be 0, 1, false or true`);
                }
                if (field === 'on_off') {
                    mask[12] |= 0x01;
                    values[0] |= Number(value);
                } else {
                    mask[0] |= 0x20;
                    values[100] = Number(value);
                }
                continue;
            }
            if (field === 'mode') {
                const mode = MODES.indexOf(value);
                if (mode < 0) {
                    throw new RangeError(`Unsupported Glow and Shine mode: ${value}`);
                }
                mask[12] |= 0x02;
                values[0] |= mode << 1;
                continue;
            }
            if (field === 'derog_mode' || field === 'derog_time') {
                const max = field === 'derog_mode' ? 5 : 255;
                if (!Number.isInteger(value) || value < 0 || value > max) {
                    throw new RangeError(`Glow and Shine ${field} must be an integer between 0 and ${max}`);
                }
                const index = field === 'derog_mode' ? 96 : 102;
                mask[0] |= field === 'derog_mode' ? 0x02 : 0x80;
                values[index] = value;
                continue;
            }
            const match = /^p([1-7])_data([1-9]|1[0-2])$/.exec(field);
            if (!match) {
                throw new TypeError(`Unsupported Glow and Shine control field: ${field}`);
            }
            if (!Number.isInteger(value) || value < 0 || value > 255) {
                throw new RangeError(`Glow and Shine ${field} must be an integer between 0 and 255`);
            }
            const index = PROGRAM_ATTRIBUTES.firstId + (Number(match[1]) - 1) * 12 + Number(match[2]) - 1;
            const bit = index + 1;
            mask[CONTROL_MASK_BYTES - 1 - Math.floor(bit / 8)] |= 1 << (bit % 8);
            values[index] = value;
        }
        return Buffer.concat([Buffer.from([0x01]), mask, values]);
    }

    static createControlRequest(sequence, update) {
        if (!Number.isInteger(sequence) || sequence < 0 || sequence > 0xffffffff) {
            throw new RangeError('Sequence must be an unsigned 32-bit integer');
        }
        const payload = GlowShineCodec.encodeControl(update);
        const header = Buffer.from('000000037c00009300000000', 'hex');
        header.writeUInt32BE(sequence, 8);
        return Buffer.concat([header, payload]);
    }

    static isControlApplied(state, update) {
        GlowShineCodec.encodeControl(update);
        if (!state || typeof state !== 'object') {
            throw new TypeError('A decoded Glow and Shine state is required');
        }
        return Object.entries(update).every(([field, value]) =>
            state[field] === (typeof value === 'boolean' ? Number(value) : value)
        );
    }
}

module.exports = GlowShineCodec;
