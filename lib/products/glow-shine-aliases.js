const {isValidAlias, expandCommandAliases, programsToDatapoints} = require('../aliases');

const COMMAND_MAPPINGS = Object.freeze({
    lock: value => ({LOCK_C: value}),
    programSwitch: value => ({derog_mode: value ? 1 : 0}),
    programs: programsToDatapoints,
    derogation: value => {
        if (value === 'none') {
            return {derog_mode: 0};
        }
        if (value === 'vacation') {
            return {derog_mode: 2};
        }
        throw new RangeError(`Unsupported Glow and Shine derogation: ${value}`);
    },
    derogationTime: value => ({derog_time: value})
});

function applyAliases(state) {
    if (!state || typeof state !== 'object' || Array.isArray(state)) {
        throw new TypeError('A Glow and Shine state object is required');
    }
    const result = {...state};
    if ((state.LOCK_C === 0 || state.LOCK_C === 1) && !Object.hasOwn(result, 'lock')) {
        result.lock = state.LOCK_C === 1;
        delete result.LOCK_C;
    }
    if (Object.hasOwn(state, 'derog_time') && !Object.hasOwn(result, 'derogationTime') &&
        isValidAlias('derogationTime', state.derog_time)) {
        result.derogationTime = state.derog_time;
        delete result.derog_time;
    }
    // A single datapoint represents manual, program and vacation states.
    if ([0, 1, 2].includes(state.derog_mode) && !Object.hasOwn(result, 'programSwitch') &&
        !Object.hasOwn(result, 'derogation')) {
        result.programSwitch = state.derog_mode === 1;
        result.derogation = state.derog_mode === 2 ? 'vacation' : 'none';
        delete result.derog_mode;
    }
    if (!Object.hasOwn(result, 'programs')) {
        const fields = Array.from({length: 7}, (_, day) =>
            Array.from({length: 12}, (_, block) => `p${day + 1}_data${block + 1}`)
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
