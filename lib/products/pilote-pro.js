const programDatapoints = require('./program-datapoints');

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
    mode: {id: 0, flagByte: 12, flagMask: 0x02, valueIndex: 0, enum: MODE_VALUES},
    derog_mode: {id: 85, flagByte: 2, flagMask: 0x80, valueIndex: 85, min: 0, max: 3},
    derog_time: {id: 86, flagByte: 1, flagMask: 0x01, valueIndex: 86, min: 0, max: 255},
    lock_switch: {id: 87, flagByte: 1, flagMask: 0x02, valueIndex: 87, boolean: true},
    time_week: {id: 88, flagByte: 1, flagMask: 0x04, valueIndex: 88, min: 1, max: 7},
    // time_hour remains readable, but writing is disabled: captured cloud
    // frames and device reports do not yet establish a reliable encoding.
    // time_hour: {id: 89, flagByte: 1, flagMask: 0x08, valueIndex: 89, min: 0, max: 47},
    timer_switch: {id: 91, flagByte: 1, flagMask: 0x20, valueIndex: 91, boolean: true},
    com_temp: {id: 96, flagByte: 0, flagMask: 0x04, valueIndex: 96, min: 0, max: 100},
    cft_temp: {id: 98, flagByte: 0, flagMask: 0x08, valueIndex: 97, bytes: 2, min: 150, max: 300},
    eco_temp: {id: 100, flagByte: 0, flagMask: 0x10, valueIndex: 99, bytes: 2, min: 100, max: 190}
});

// p1_data1 to p7_data12 occupy the consecutive state IDs 1 to 84.
const PROGRAM_ATTRIBUTES = Object.freeze({
    days: 7,
    blocksPerDay: 12,
    firstId: 1,
    lastId: 84,
    maskBitOffset: 2
});

/**
 * Codec for the Heatzy Pilote_Pro P0 state and control payloads.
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

        let state = payload;
        if (payload.length === ATTRIBUTE_COUNT + 1) {
            state = payload.subarray(1);
        }
        if (state.length !== ATTRIBUTE_COUNT) {
            throw new RangeError(`Pilote Pro state payload must contain ${ATTRIBUTE_COUNT} bytes, received ${state.length}`);
        }

        return {
            mode: MODES[state[0]],
            // During testing, the Pilote Pro firmware sometimes reported mode
            // as the currently programmed mode instead of the remembered manual
            // mode. This makes it difficult to distinguish mode from cur_mode.
            // The upper nibble of the packed status byte contains cur_mode.
            cur_mode: MODES[(state[101] >> 4) * 2],
            ...programDatapoints(state, PROGRAM_ATTRIBUTES),
            derog_mode: state[85],
            derog_time: state[86],
            lock_switch: state[87],
            time_week: state[88],
            time_hour: state[89],
            time_min: state[90],
            timer_switch: state[91],
            boost_switch: state[92],
            boost_time: state[93],
            data1: state[94],
            data2: state[95],
            com_temp: state[96],
            // The window_switch location is unverified: byte 97 is also the
            // presumed high byte of cft_temp. Keep the existing raw mapping
            // until a capture with window_switch enabled clarifies its layout.
            window_switch: state[97],
            cft_temp: state.readUInt16BE(97),
            eco_temp: state.readUInt16BE(99),
            cur_humi: state[102],
            cur_temp: state[104]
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
        if (!state || typeof state.lock_switch !== 'number') {
            throw new TypeError('A decoded Pilote Pro state is required');
        }
        PiloteProCodec.encodeControl(update);
        return Object.entries(update).every(([field, value]) =>
            state[field] === (typeof value === 'boolean' ? Number(value) : value)
        );
    }

    static _encodeAttribute(flags, values, field, value) {
        const canonicalField = field;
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
        if (attribute.bytes === 2) {
            values.writeUInt16BE(encodedValue, attribute.valueIndex);
        } else {
            values[attribute.valueIndex] = encodedValue;
        }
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
        const canonicalField = field;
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
