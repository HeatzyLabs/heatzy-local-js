// Shared contract for state aliases. Product-specific mappings are separate.
const DEROGATION_VALUES = Object.freeze(['none', 'boost', 'vacation', 'presence']);

const ALIAS_DEFINITIONS = Object.freeze({
    lock: Object.freeze({type: 'boolean', writable: true}),
    programSwitch: Object.freeze({type: 'boolean', writable: true}),
    programs: Object.freeze({type: 'integer[][]', days: 7, valuesPerDay: 12, writable: false}),
    derogation: Object.freeze({type: 'string', values: DEROGATION_VALUES, writable: false}),
    derogationTime: Object.freeze({type: 'integer', writable: false}),
    localTime: Object.freeze({type: 'local-time', writable: false}),
    dayOfWeek: Object.freeze({type: 'integer', min: 1, max: 7, writable: false})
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

/** Expand supported command aliases to the product's canonical datapoints. */
function expandCommandAliases(command, mappings) {
    if (!command || typeof command !== 'object' || Array.isArray(command)) {
        throw new TypeError('A command object is required');
    }
    const result = {...command};
    for (const [alias, value] of Object.entries(command)) {
        if (!Object.hasOwn(ALIAS_DEFINITIONS, alias)) {
            continue;
        }
        if (!ALIAS_DEFINITIONS[alias].writable) {
            throw new TypeError(`Alias ${alias} is not writable`);
        }
        if (!isValidAlias(alias, value)) {
            throw new TypeError(`Invalid value for alias ${alias}`);
        }
        const datapoint = mappings[alias];
        if (!datapoint) {
            throw new TypeError(`Alias ${alias} is not supported for this product`);
        }
        if (Object.hasOwn(result, datapoint) && result[datapoint] !== value) {
            throw new TypeError(`Conflicting values for ${alias} and ${datapoint}`);
        }
        result[datapoint] = value;
        delete result[alias];
    }
    return result;
}

module.exports = {ALIAS_DEFINITIONS, isValidAlias, expandCommandAliases};
