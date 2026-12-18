const ATTRIBUTE_COUNT = 105;
const CONTROL_VALUE_COUNT = 101;
const CONTROL_FLAG_BYTES = 13;

// The observed LAN values are the Gizwits enum value shifted by one bit.
// cft, eco and stop have respectively been observed as 0, 2 and 6.
const MODES = Object.freeze({
    0: 'cft',
    2: 'eco',
    4: 'fro',
    6: 'stop',
    8: 'cft1',
    10: 'cft2'
});

const MODE_VALUES = Object.freeze({
    cft: 0,
    eco: 2,
    fro: 4,
    stop: 6,
    cft1: 8,
    cft2: 10
});

/**
 * Decoder for the Heatzy Pilote_Pro P0 state payload.
 *
 * This product has 105 state bytes, unlike the 96 bytes of Pilote_Soc_C3.
 * It intentionally decodes state only: its write mask layout still needs
 * additional captured controls before commands can be safely encoded.
 */
class PiloteProCodec {
    /**
     * @param {Buffer} payload 105 state bytes, optionally preceded by its P0 action byte
     * @returns {object} Decoded Pilote Pro state
     */
    static decodeState(payload) {
        if (!Buffer.isBuffer(payload)) {
            throw new TypeError('Pilote Pro state payload must be a Buffer');
        }

        let action = null;
        let state = payload;
        if (payload.length === ATTRIBUTE_COUNT + 1) {
            action = payload[0];
            state = payload.subarray(1);
        }
        if (state.length !== ATTRIBUTE_COUNT) {
            throw new RangeError(`Pilote Pro state payload must contain ${ATTRIBUTE_COUNT} bytes, received ${state.length}`);
        }

        return {
            action,
            raw: Buffer.from(state),
            mode: MODES[state[0]],
            programs: PiloteProCodec._decodePrograms(state),
            derogMode: state[85],
            derogTime: state[86],
            lock: state[87] === 1,
            timeWeek: state[88],
            timeHour: state[89],
            timeMinute: state[90],
            timer: state[91] === 1,
            boost: state[92] === 1,
            boostTime: state[93],
            data1: state[94],
            data2: state[95],
            calibration: state[96],
            windowDetection: state[97] === 1,
            comfortTemperature: state[98],
            temperatureStep: state[99],
            ecoTemperature: state[100],
            activeStatus: state[101],
            humidity: state[102],
            currentTemperature: state[104]
        };
    }

    /**
     * Encode a validated partial Pilote Pro control update.
     *
     * All fields below are derived from isolated Gizwits control captures.
     *
     * @param {{mode?: string, timer_switch?: boolean, lock_switch?: boolean, derog_mode?: number, derog_time?: number, cft_temp?: number, eco_temp?: number}} update
     * @returns {Buffer} Action byte, 13-byte write mask and 101 write values
     */
    static encodeControl(update) {
        if (!update || typeof update !== 'object' || Object.keys(update).length === 0) {
            throw new TypeError('A validated Pilote Pro control update is required');
        }
        const allowedFields = new Set(['mode', 'timer_switch', 'lock_switch', 'derog_mode', 'derog_time', 'cft_temp', 'eco_temp']);
        if (Object.keys(update).some(field => !allowedFields.has(field))) {
            throw new TypeError('Unsupported Pilote Pro control field');
        }
        const hasDerogMode = Object.hasOwn(update, 'derog_mode');
        const hasDerogTime = Object.hasOwn(update, 'derog_time');
        PiloteProCodec._validateMode(update);
        PiloteProCodec._validateBoolean(update, 'timer_switch');
        PiloteProCodec._validateBoolean(update, 'lock_switch');
        if (hasDerogMode && (!Number.isInteger(update.derog_mode) || update.derog_mode < 0 || update.derog_mode > 3)) {
            throw new RangeError('Pilote Pro derog_mode must be an integer between 0 and 3');
        }
        if (hasDerogTime && (!Number.isInteger(update.derog_time) || update.derog_time < 0 || update.derog_time > 255)) {
            throw new RangeError('Pilote Pro derog_time must be an integer between 0 and 255');
        }

        const flags = Buffer.alloc(CONTROL_FLAG_BYTES);
        const values = Buffer.alloc(CONTROL_VALUE_COUNT);
        if (Object.hasOwn(update, 'mode')) {
            flags[12] |= 0x02;
            values[0] = MODE_VALUES[update.mode];
        }
        if (Object.hasOwn(update, 'timer_switch')) {
            flags[1] |= 0x20;
            values[91] = update.timer_switch ? 1 : 0;
        }
        if (Object.hasOwn(update, 'lock_switch')) {
            flags[1] |= 0x02;
            values[87] = update.lock_switch ? 1 : 0;
        }
        if (hasDerogMode) {
            flags[2] |= 0x80;
            values[85] = update.derog_mode;
        }
        if (hasDerogTime) {
            flags[1] |= 0x01;
            values[86] = update.derog_time;
        }
        if (Object.hasOwn(update, 'cft_temp')) {
            PiloteProCodec._setTemperature(flags, values, 'cft_temp', update.cft_temp, 0x08, 98, 150, 300);
        }
        if (Object.hasOwn(update, 'eco_temp')) {
            PiloteProCodec._setTemperature(flags, values, 'eco_temp', update.eco_temp, 0x10, 100, 100, 190);
        }
        return Buffer.concat([Buffer.from([0x01]), flags, values]);
    }

    /**
     * Create the complete P0 frame for a validated Pilote Pro control update.
     * @param {number} sequence Unsigned 32-bit sequence number
     * @param {{mode?: string, timer_switch?: boolean, lock_switch?: boolean, derog_mode?: number, derog_time?: number, cft_temp?: number, eco_temp?: number}} update
     * @returns {Buffer}
     */
    static createControlRequest(sequence, update) {
        if (!Number.isInteger(sequence) || sequence < 0 || sequence > 0xffffffff) {
            throw new RangeError('Sequence must be an unsigned 32-bit integer');
        }
        const payload = PiloteProCodec.encodeControl(update);
        const body = Buffer.alloc(7);
        body[0] = 0x00;
        body.writeUInt16BE(0x0093, 1);
        body.writeUInt32BE(sequence, 3);
        return Buffer.concat([Buffer.from([0x00, 0x00, 0x00, 0x03, body.length + payload.length]), body, payload]);
    }

    /**
     * @param {object} state Decoded Pilote Pro state
     * @param {object} update Requested control update
     * @returns {boolean} Whether the requested control matches the state
     */
    static isControlApplied(state, update) {
        if (!state || typeof state.lock !== 'boolean') {
            throw new TypeError('A decoded Pilote Pro state is required');
        }
        PiloteProCodec.encodeControl(update);
        return (!Object.hasOwn(update, 'mode') || state.mode === update.mode) &&
            (!Object.hasOwn(update, 'timer_switch') || state.timer === update.timer_switch) &&
            (!Object.hasOwn(update, 'lock_switch') || state.lock === update.lock_switch) &&
            (!Object.hasOwn(update, 'derog_mode') || state.derogMode === update.derog_mode) &&
            (!Object.hasOwn(update, 'derog_time') || state.derogTime === update.derog_time) &&
            (!Object.hasOwn(update, 'cft_temp') || state.comfortTemperature === update.cft_temp) &&
            (!Object.hasOwn(update, 'eco_temp') || state.ecoTemperature === update.eco_temp);
    }

    static _decodePrograms(state) {
        return Array.from({length: 7}, (_day, dayIndex) =>
            Array.from({length: 12}, (_slot, slotIndex) =>
                PiloteProCodec.decodeProgramByte(state[1 + dayIndex * 12 + slotIndex])
            )
        );
    }

    /**
     * Decode four half-hour modes packed in a program byte.
     * @param {number} value Program byte
     * @returns {string[]} Four modes, earliest first
     */
    static decodeProgramByte(value) {
        if (!Number.isInteger(value) || value < 0 || value > 255) {
            throw new RangeError('Pilote Pro program byte must be an integer between 0 and 255');
        }
        const programModes = ['cft', 'eco', 'fro', 'stop'];
        return Array.from({length: 4}, (_slot, index) => programModes[(value >> (index * 2)) & 0x03]);
    }

    static _validateMode(update) {
        if (Object.hasOwn(update, 'mode') && !Object.hasOwn(MODE_VALUES, update.mode)) {
            throw new RangeError(`Unsupported Pilote Pro mode: ${update.mode}`);
        }
    }

    static _validateBoolean(update, field) {
        if (Object.hasOwn(update, field) && typeof update[field] !== 'boolean') {
            throw new TypeError(`Pilote Pro ${field} must be a boolean`);
        }
    }

    static _setTemperature(flags, values, field, value, flag, index, min, max) {
        if (!Number.isInteger(value) || value < min || value > max) {
            throw new RangeError(`Pilote Pro ${field} must be an integer between ${min} and ${max}`);
        }
        flags[0] |= flag;
        values[index] = value;
    }
}

module.exports = PiloteProCodec;
