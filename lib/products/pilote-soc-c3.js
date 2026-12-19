const ATTRIBUTE_COUNT = 96;
const ATTRIBUTE_FLAG_BYTES = ATTRIBUTE_COUNT / 8;

const MODES = Object.freeze([
    'cft',
    'eco',
    'fro',
    'stop',
    'cft1',
    'cft2'
]);

const CONTROL_ATTRIBUTES = Object.freeze({
    derog_mode: {id: 85, min: 0, max: 2},
    derog_time: {id: 86, min: 0, max: 255},
    lock_switch: {id: 87, boolean: true},
    time_week: {id: 88, min: 1, max: 7},
    time_hour: {id: 89, min: 0, max: 47},
    time_min: {id: 90, min: 0, max: 255},
    timer_switch: {id: 91, boolean: true}
});

// p1_data1 to p7_data12 occupy the consecutive state IDs 1 to 84.
const PROGRAM_ATTRIBUTES = Object.freeze({
    days: 7,
    blocksPerDay: 12,
    firstId: 1,
    lastId: 84,
    maskBitOffset: 0
});

const CONTROL_ALIASES = Object.freeze({
    lock: 'lock_switch',
    timer: 'timer_switch'
});

/**
 * Codec for the Heatzy Pilote_Soc_C3 P0 payload.
 *
 * The product schema has 96 one-byte attributes. This module deliberately
 * contains no TCP, discovery or Gizwits authentication code: those concerns
 * remain in the generic LAN transport.
 */
class PiloteSocC3Codec {

    /**
     * Decode a Pilote state report.
     *
     * @param {Buffer} payload P0 payload, either 96 state bytes or an action byte followed by 96 state bytes
     * @returns {{action: number|null, raw: Buffer, mode: string|undefined, programs: string[][], derogMode: number, derogTime: number, lock: boolean, timeWeek: number, timeHour: number, timeMinute: number, timer: boolean}}
     */
    static decodeState(payload) {
        if (!Buffer.isBuffer(payload)) {
            throw new TypeError('Pilote state payload must be a Buffer');
        }

        let action = null;
        let state = payload;
        if (payload.length === ATTRIBUTE_COUNT + 1) {
            action = payload[0];
            state = payload.subarray(1);
        }
        if (state.length !== ATTRIBUTE_COUNT) {
            throw new RangeError(`Pilote state payload must contain ${ATTRIBUTE_COUNT} bytes, received ${state.length}`);
        }

        return {
            action,
            raw: Buffer.from(state),
            mode: MODES[state[0] & 0x07],
            programs: PiloteSocC3Codec._decodePrograms(state),
            derogMode: state[85],
            derogTime: state[86],
            lock: state[87] === 1,
            timeWeek: state[88],
            timeHour: state[89],
            timeMinute: state[90],
            timer: state[91] === 1
        };
    }

    /**
     * Create the P0 payload for a partial control update.
     *
     * The 96-bit update mask is ordered from attribute 95 to attribute 0:
     * attribute 0 is bit 0 of the final mask byte.
     *
     * Field names follow the Heatzy Pilote API documentation. The short
     * aliases `lock` and `timer` are also accepted.
     *
     * @param {object} update
     * @returns {Buffer} Action byte, 12-byte attribute mask and 96 attribute values
     */
    static encodeControl(update) {
        if (!update || typeof update !== 'object' || Object.keys(update).length === 0) {
            throw new TypeError('A Pilote control update is required');
        }
        const flags = Buffer.alloc(ATTRIBUTE_FLAG_BYTES);
        const values = Buffer.alloc(ATTRIBUTE_COUNT);
        Object.entries(update).forEach(([field, value]) => PiloteSocC3Codec._encodeAttribute(flags, values, field, value));

        return Buffer.concat([Buffer.from([0x01]), flags, values]);
    }

    /**
     * Create the LAN P0 frame for a Pilote mode update.
     *
     * The `mode` control path was validated on a Pilote_Soc_C3 with firmware
     * 04030L43. Other datapoints, including `lock`, require individual
     * validation.
     *
     * @param {number} sequence Unsigned 32-bit sequence number
     * @param {{mode?: 'cft'|'eco'|'fro'|'stop'|'cft1'|'cft2', lock?: boolean}} update
     * @returns {Buffer}
     */
    static createControlRequest(sequence, update) {
        return PiloteSocC3Codec._createP0Frame(sequence, PiloteSocC3Codec.encodeControl(update));
    }

    /**
     * Check that every datapoint requested by an update is present in a
     * subsequently decoded state.
     *
     * @param {{raw: Buffer}} state Decoded Pilote state
     * @param {object} update Requested control update
     * @returns {boolean} True when all requested datapoints match
     */
    static isControlApplied(state, update) {
        if (!state || !Buffer.isBuffer(state.raw) || state.raw.length !== ATTRIBUTE_COUNT) {
            throw new TypeError('A decoded Pilote state is required');
        }
        const control = PiloteSocC3Codec.encodeControl(update);
        for (let attributeId = 0; attributeId < ATTRIBUTE_COUNT; attributeId++) {
            const byteIndex = ATTRIBUTE_FLAG_BYTES - 1 - Math.floor(attributeId / 8);
            const bit = 1 << (attributeId % 8);
            if ((control[1 + byteIndex] & bit) !== 0 && state.raw[attributeId] !== control[1 + ATTRIBUTE_FLAG_BYTES + attributeId]) {
                return false;
            }
        }
        return true;
    }

    static _setAttributeFlag(flags, attributeId) {
        const byteIndex = ATTRIBUTE_FLAG_BYTES - 1 - Math.floor(attributeId / 8);
        flags[byteIndex] |= 1 << (attributeId % 8);
    }

    static _encodeAttribute(flags, values, field, value) {
        const canonicalField = CONTROL_ALIASES[field] || field;
        if (canonicalField === 'mode') {
            const mode = MODES.indexOf(value);
            if (mode === -1) {
                throw new RangeError(`Unsupported Pilote mode: ${value}`);
            }
            PiloteSocC3Codec._setAttributeFlag(flags, 0);
            values[0] = mode;
            return;
        }

        const programMatch = /^p(\d+)_data(\d+)$/.exec(canonicalField);
        if (programMatch) {
            const day = Number(programMatch[1]);
            const block = Number(programMatch[2]);
            if (day < 1 || day > PROGRAM_ATTRIBUTES.days || block < 1 || block > PROGRAM_ATTRIBUTES.blocksPerDay) {
                throw new TypeError(`Unsupported Pilote control field: ${field}`);
            }
            const id = PROGRAM_ATTRIBUTES.firstId + (day - 1) * PROGRAM_ATTRIBUTES.blocksPerDay + block - 1;
            PiloteSocC3Codec._setByteAttribute(flags, values, id, value, canonicalField);
            return;
        }

        const attribute = CONTROL_ATTRIBUTES[canonicalField];
        if (!attribute) {
            throw new TypeError(`Unsupported Pilote control field: ${field}`);
        }
        if (attribute.boolean) {
            if (typeof value !== 'boolean') {
                throw new TypeError(`Pilote ${canonicalField} must be a boolean`);
            }
            PiloteSocC3Codec._setByteAttribute(flags, values, attribute.id, value ? 1 : 0, canonicalField);
            return;
        }
        if (!Number.isInteger(value) || value < attribute.min || value > attribute.max) {
            throw new RangeError(`Pilote ${canonicalField} must be an integer between ${attribute.min} and ${attribute.max}`);
        }
        PiloteSocC3Codec._setByteAttribute(flags, values, attribute.id, value, canonicalField);
    }

    static _setByteAttribute(flags, values, attributeId, value, field) {
        if (!Number.isInteger(value) || value < 0 || value > 255) {
            throw new RangeError(`Pilote ${field} must be an integer between 0 and 255`);
        }
        PiloteSocC3Codec._setAttributeFlag(flags, attributeId);
        values[attributeId] = value;
    }

    static _decodePrograms(state) {
        return Array.from({length: PROGRAM_ATTRIBUTES.days}, (_day, dayIndex) =>
            Array.from({length: PROGRAM_ATTRIBUTES.blocksPerDay}, (_slot, slotIndex) =>
                PiloteSocC3Codec.decodeProgramByte(state[PROGRAM_ATTRIBUTES.firstId + dayIndex * PROGRAM_ATTRIBUTES.blocksPerDay + slotIndex])
            )
        );
    }

    /**
     * Decode the four half-hour modes packed in a Pilote program byte.
     * Values are stored least-significant pair first in chronological order.
     *
     * @param {number} value Program byte
     * @returns {string[]} Four modes, from the earliest to latest half-hour
     */
    static decodeProgramByte(value) {
        if (!Number.isInteger(value) || value < 0 || value > 255) {
            throw new RangeError('Pilote program byte must be an integer between 0 and 255');
        }
        return Array.from({length: 4}, (_slot, index) => MODES[(value >> (index * 2)) & 0x03]);
    }

    /**
     * Encode four half-hour modes into a Pilote program byte.
     * Only comfort, eco, frost and stop are valid in schedules.
     *
     * @param {string[]} modes Four modes, from the earliest to latest half-hour
     * @returns {number}
     */
    static encodeProgramByte(modes) {
        if (!Array.isArray(modes) || modes.length !== 4) {
            throw new TypeError('Pilote program byte requires exactly four modes');
        }
        return modes.reduce((value, mode, index) => {
            const modeValue = MODES.indexOf(mode);
            if (modeValue < 0 || modeValue > 3) {
                throw new RangeError(`Unsupported Pilote program mode: ${mode}`);
            }
            return value | (modeValue << (index * 2));
        }, 0);
    }

    static _createP0Frame(sequence, payload) {
        if (!Number.isInteger(sequence) || sequence < 0 || sequence > 0xffffffff) {
            throw new RangeError('Sequence must be an unsigned 32-bit integer');
        }
        const body = Buffer.alloc(7);
        body[0] = 0x00;
        body.writeUInt16BE(0x0093, 1);
        body.writeUInt32BE(sequence, 3);
        const length = body.length + payload.length;
        if (length > 0x7f) {
            throw new RangeError('P0 frame is too large for the currently supported one-byte length encoding');
        }

        return Buffer.concat([Buffer.from([0x00, 0x00, 0x00, 0x03, length]), body, payload]);
    }
}

module.exports = PiloteSocC3Codec;
