const {isValidAlias, expandCommandAliases, programsToDatapoints} = require('../aliases');

const DEROGATION = Object.freeze({0: 'none', 1: 'vacation', 2: 'boost', 3: 'presence'});

const COMMAND_MAPPINGS = Object.freeze({
    lock: value => ({lock_switch: value}),
    programSwitch: value => ({timer_switch: value}),
    programs: programsToDatapoints,
    derogation: value => {
        const mode = Object.keys(DEROGATION).find(key => DEROGATION[key] === value);
        return {derog_mode: Number(mode)};
    },
    derogationTime: value => ({derog_time: value}),
    dayOfWeek: value => ({time_week: value}),
    comfortTemp: value => ({cft_temp: Math.round(value * 10)}),
    ecoTemp: value => ({eco_temp: Math.round(value * 10)}),
    compensation: value => ({com_temp: Math.round(value * 10) + 50})
    // localTime has no mapping while time_hour writes are disabled for this product.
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
    lock_switch: {alias: 'lock', convert: value => value === 0 ? false : value === 1 ? true : undefined},
    derog_mode: {alias: 'derogation', convert: value => Number.isInteger(value) ? DEROGATION[value] : undefined},
    derog_time: {alias: 'derogationTime', convert: value => value},
    time_hour: {alias: 'localTime', convert: localTime},
    time_week: {alias: 'dayOfWeek', convert: value => value},
    timer_switch: {alias: 'programSwitch', convert: value => value === 0 ? false : value === 1 ? true : undefined},
    cft_temp: {alias: 'comfortTemp', convert: value => value / 10},
    eco_temp: {alias: 'ecoTemp', convert: value => value / 10},
    cur_temp: {alias: 'currentTemp', convert: value => value / 10},
    com_temp: {alias: 'compensation', convert: value => (value - 50) / 10}
});

/** Replace recognised Pilote Pro datapoints with valid common aliases. */
function applyAliases(state) {
    if (!state || typeof state !== 'object' || Array.isArray(state)) {
        throw new TypeError('A Pilote Pro state object is required');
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
