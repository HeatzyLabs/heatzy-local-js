const {isValidAlias, expandCommandAliases, programsToDatapoints} = require('../aliases');

// The Pilote C3 exposes derogation values 0 to 2; presence is not supported.
const DEROGATION = Object.freeze({0: 'none', 1: 'vacation', 2: 'boost'});

const COMMAND_MAPPINGS = Object.freeze({
    lock: value => ({lock_switch: value}),
    timer_switch: value => ({timer_switch: value}),
    programs: programsToDatapoints,
    derogation: value => {
        const mode = Object.keys(DEROGATION).find(key => DEROGATION[key] === value);
        if (mode === undefined) {
            throw new RangeError(`Unsupported Pilote derogation: ${value}`);
        }
        return {derog_mode: Number(mode)};
    },
    derogationTime: value => ({derog_time: value}),
    dayOfWeek: value => ({time_week: value}),
    localTime: value => {
        const [hour, minute] = value.split(':').map(Number);
        return {time_hour: hour * 2 + Math.floor(minute / 30)};
    }
});

function localTime(value) {
    if (!Number.isInteger(value) || value < 0 || value > 47) {
        return undefined;
    }
    const hour = String(Math.floor(value / 2)).padStart(2, '0');
    const minute = value % 2 === 0 ? '00' : '30';
    return `${hour}:${minute}`;
}

const MAPPINGS = Object.freeze({
    lock_switch: {alias: 'lock_switch', convert: value => value === 0 ? false : value === 1 ? true : undefined},
    derog_mode: {alias: 'derogation', convert: value => Number.isInteger(value) ? DEROGATION[value] : undefined},
    derog_time: {alias: 'derogationTime', convert: value => value},
    time_hour: {alias: 'localTime', convert: localTime},
    time_week: {alias: 'dayOfWeek', convert: value => value},
    timer_switch: {alias: 'timer_switch', convert: value => value === 0 ? false : value === 1 ? true : undefined}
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

    if (!Object.hasOwn(result, 'programs')) {
        const fields = Array.from({length: 7}, (_day, day) =>
            Array.from({length: 12}, (_block, block) => `p${day + 1}_data${block + 1}`)
        );
        const complete = fields.every(day => day.every(field => Object.hasOwn(state, field)));
        const programs = fields.map(day => day.map(field => state[field]));
        if (complete && isValidAlias('programs', programs)) {
            result.programs = programs;
            fields.forEach(day => day.forEach(field => delete result[field]));
        }
    }
    return result;
}

function toCommand(command) {
    return expandCommandAliases(command, COMMAND_MAPPINGS);
}

module.exports = {applyAliases, toCommand};
