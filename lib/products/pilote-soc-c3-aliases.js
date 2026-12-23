const {isValidAlias} = require('../aliases');

// The Pilote C3 exposes derogation values 0 to 2; presence is not supported.
const DEROGATION = Object.freeze({0: 'none', 1: 'vacation', 2: 'boost'});

const MAPPINGS = Object.freeze({
    lock_switch: {alias: 'lock', convert: value => value === 0 ? false : value === 1 ? true : undefined},
    derog_mode: {alias: 'derogation', convert: value => Number.isInteger(value) ? DEROGATION[value] : undefined},
    timer_switch: {alias: 'programSwitch', convert: value => value === 0 ? false : value === 1 ? true : undefined}
});

/** Replace recognised Pilote datapoints with valid common aliases. */
function applyAliases(state) {
    if (!state || typeof state !== 'object' || Array.isArray(state)) {
        throw new TypeError('A Pilote state object is required');
    }
    const result = {...state};
    for (const [datapoint, mapping] of Object.entries(MAPPINGS)) {
        if (!Object.hasOwn(state, datapoint) || Object.hasOwn(result, mapping.alias)) {
            continue;
        }
        const value = mapping.convert(state[datapoint]);
        if (isValidAlias(mapping.alias, value)) {
            result[mapping.alias] = value;
            delete result[datapoint];
        }
    }
    return result;
}

module.exports = {applyAliases};
