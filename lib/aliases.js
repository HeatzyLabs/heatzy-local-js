// Shared contract for state aliases. Product-specific mappings are separate.
const DEROGATION_VALUES = Object.freeze(['none', 'boost', 'vacation', 'presence']);

const ALIAS_DEFINITIONS = Object.freeze({
    lock: Object.freeze({type: 'boolean'}),
    programSwitch: Object.freeze({type: 'boolean'}),
    programs: Object.freeze({type: 'integer[][]', days: 7, valuesPerDay: 12}),
    derogation: Object.freeze({type: 'string', values: DEROGATION_VALUES}),
    derogationTime: Object.freeze({type: 'integer'}),
    localTime: Object.freeze({type: 'local-time'}),
    dayOfWeek: Object.freeze({type: 'integer', min: 1, max: 7})
});

/** Validate one alias against the shared contract. Unknown aliases are invalid. */
function isValidAlias(name, value) {
    const definition = ALIAS_DEFINITIONS[name];
    if (!Object.hasOwn(ALIAS_DEFINITIONS, name)) {
        return false;
    }
    switch (definition.type) {
        case 'boolean':
            return typeof value === 'boolean';
        case 'integer':
            return Number.isInteger(value) &&
                (definition.min === undefined || value >= definition.min) &&
                (definition.max === undefined || value <= definition.max);
        case 'string':
            return definition.values.includes(value);
        case 'local-time':
            return typeof value === 'string' && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value);
        case 'integer[][]':
            return Array.isArray(value) && value.length === definition.days &&
                Array.from(value).every(day => Array.isArray(day) && day.length === definition.valuesPerDay &&
                    Array.from(day).every(Number.isInteger));
        default:
            return false;
    }
}

module.exports = {ALIAS_DEFINITIONS, isValidAlias};
