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

// Unlike Pilote_Soc_C3, Pilote Pro has 13 control-mask bytes for 101
// writable values. The mask location is therefore part of each attribute's
// definition, alongside its state ID and validation rules.
const CONTROL_ATTRIBUTES = Object.freeze({
    mode: {id: 0, flagByte: 12, flagMask: 0x02, valueIndex: 0, enum: MODE_VALUES, stateProperty: 'mode'},
    derog_mode: {id: 85, flagByte: 2, flagMask: 0x80, valueIndex: 85, min: 0, max: 3, stateProperty: 'derogMode'},
    derog_time: {id: 86, flagByte: 1, flagMask: 0x01, valueIndex: 86, min: 0, max: 255, stateProperty: 'derogTime'},
    lock_switch: {id: 87, flagByte: 1, flagMask: 0x02, valueIndex: 87, boolean: true, stateProperty: 'lock'},
    timer_switch: {id: 91, flagByte: 1, flagMask: 0x20, valueIndex: 91, boolean: true, stateProperty: 'timer'},
    com_temp: {id: 96, flagByte: 0, flagMask: 0x04, valueIndex: 96, min: 0, max: 100, stateProperty: 'compensation'},
    cft_temp: {id: 98, flagByte: 0, flagMask: 0x08, valueIndex: 98, min: 150, max: 300, stateProperty: 'comfortTemperature'},
    eco_temp: {id: 100, flagByte: 0, flagMask: 0x10, valueIndex: 100, min: 100, max: 190, stateProperty: 'ecoTemperature'}
});

// p1_data1 to p7_data12 occupy the consecutive state IDs 1 to 84.
const PROGRAM_ATTRIBUTES = Object.freeze({
    days: 7,
    blocksPerDay: 12,
    firstId: 1,
    lastId: 84,
    maskBitOffset: 2
});

const CONTROL_ALIASES = Object.freeze({
    lock: 'lock_switch',
    timer: 'timer_switch'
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
     * @param {object} update
     * @returns {Buffer} Action byte, 13-byte write mask and 101 write values
     */
    static encodeControl(update) {
        if (!update || typeof update !== 'object' || Object.keys(update).length === 0) {
            throw new TypeError('A validated Pilote Pro control update is required');
        }
        const flags = Buffer.alloc(CONTROL_FLAG_BYTES);
        const values = Buffer.alloc(CONTROL_VALUE_COUNT);
        Object.entries(update).forEach(([field, value]) => PiloteProCodec._encodeAttribute(flags, values, field, value));
        return Buffer.concat([Buffer.from([0x01]), flags, values]);
    }

    /**
     * Create the complete P0 frame for a validated Pilote Pro control update.
     * @param {number} sequence Unsigned 32-bit sequence number
     * @param {object} update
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
        return Object.entries(update).every(([field, value]) => {
            const attribute = PiloteProCodec._getControlAttribute(field);
            return attribute.stateProperty ? state[attribute.stateProperty] === value : state.raw[attribute.id] === value;
        });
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

    static _encodeAttribute(flags, values, field, value) {
        const canonicalField = CONTROL_ALIASES[field] || field;
        const attribute = PiloteProCodec._getControlAttribute(field);
        if (!attribute) {
            throw new TypeError(`Unsupported Pilote Pro control field: ${field}`);
        }

        let encodedValue = value;
        if (attribute.enum) {
            if (!Object.hasOwn(attribute.enum, value)) {
                throw new RangeError(`Unsupported Pilote Pro ${canonicalField}: ${value}`);
            }
            encodedValue = attribute.enum[value];
        } else if (attribute.boolean) {
            if (typeof value !== 'boolean') {
                throw new TypeError(`Pilote Pro ${canonicalField} must be a boolean`);
            }
            encodedValue = value ? 1 : 0;
        } else if (!Number.isInteger(value) || value < attribute.min || value > attribute.max) {
            throw new RangeError(`Pilote Pro ${canonicalField} must be an integer between ${attribute.min} and ${attribute.max}`);
        }

        flags[attribute.flagByte] |= attribute.flagMask;
        values[attribute.valueIndex] = encodedValue;
    }

    /**
     * Resolve a documented control field, including the program table defined
     * by PROGRAM_ATTRIBUTES. Its write-mask bits are shifted by two positions
     * by the Pilote Pro binary schema.
     *
     * @param {string} field
     * @returns {object|undefined}
     * @private
     */
    static _getControlAttribute(field) {
        const canonicalField = CONTROL_ALIASES[field] || field;
        if (CONTROL_ATTRIBUTES[canonicalField]) {
            return CONTROL_ATTRIBUTES[canonicalField];
        }

        const programMatch = /^p(\d+)_data(\d+)$/.exec(canonicalField);
        if (!programMatch) {
            return undefined;
        }
        const day = Number(programMatch[1]);
        const block = Number(programMatch[2]);
        if (day < 1 || day > PROGRAM_ATTRIBUTES.days || block < 1 || block > PROGRAM_ATTRIBUTES.blocksPerDay) {
            return undefined;
        }
        const id = PROGRAM_ATTRIBUTES.firstId + (day - 1) * PROGRAM_ATTRIBUTES.blocksPerDay + block - 1;
        const maskBit = id + PROGRAM_ATTRIBUTES.maskBitOffset;
        return {
            id,
            flagByte: CONTROL_FLAG_BYTES - 1 - Math.floor(maskBit / 8),
            flagMask: 1 << (maskBit % 8),
            valueIndex: id,
            min: 0,
            max: 255
        };
    }
}

module.exports = PiloteProCodec;
