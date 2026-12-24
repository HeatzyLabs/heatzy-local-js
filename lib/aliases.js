// Shared alias contract. A writable alias also needs a product-specific command mapping.
const DEROGATION_VALUES = Object.freeze(['none', 'boost', 'vacation', 'presence']);

const ALIAS_DEFINITIONS = Object.freeze({
    lock: Object.freeze({type: 'boolean', writable: true}),
    programSwitch: Object.freeze({type: 'boolean', writable: true}),
    programs: Object.freeze({type: 'integer[][]', days: 7, valuesPerDay: 12, writable: true}),
    derogation: Object.freeze({type: 'string', values: DEROGATION_VALUES, writable: true}),
    derogationTime: Object.freeze({type: 'integer', writable: true}),
    localTime: Object.freeze({type: 'local-time', writable: true}),
    dayOfWeek: Object.freeze({type: 'integer', min: 1, max: 7, writable: true}),
    comfortTemp: Object.freeze({type: 'number', min: 15, max: 30, step: 0.1, writable: true}),
    ecoTemp: Object.freeze({type: 'number', min: 10, max: 19, step: 0.1, writable: true}),
    currentTemp: Object.freeze({type: 'number', min: 0, max: 50, step: 0.1, writable: false}),
    compensation: Object.freeze({type: 'number', min: -5, max: 5, step: 0.1, writable: true})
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
        case 'number':
            return typeof value === 'number' && Number.isFinite(value) &&
                value >= definition.min && value <= definition.max &&
                Math.abs(value / definition.step - Math.round(value / definition.step)) < 1e-9;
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
        const convert = mappings[alias];
        if (!convert) {
            throw new TypeError(`Alias ${alias} is not supported for this product`);
        }
        const datapoints = convert(value);
        for (const [datapoint, convertedValue] of Object.entries(datapoints)) {
            if (Object.hasOwn(result, datapoint) && result[datapoint] !== convertedValue) {
                throw new TypeError(`Conflicting values for ${alias} and ${datapoint}`);
            }
            result[datapoint] = convertedValue;
        }
        delete result[alias];
    }
    return result;
}

function programsToDatapoints(programs) {
    const datapoints = {};
    for (let day = 1; day <= 7; day++) {
        for (let block = 1; block <= 12; block++) {
            datapoints[`p${day}_data${block}`] = programs[day - 1][block - 1];
        }
    }
    return datapoints;
}

module.exports = {ALIAS_DEFINITIONS, isValidAlias, expandCommandAliases, programsToDatapoints};
