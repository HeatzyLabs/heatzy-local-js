const GizwitsLanDiscovery = require('./discovery');
const GizwitsLanDevice = require('./device');
const PiloteSocC3Codec = require('./products/pilote-soc-c3');
const PiloteSocC3Aliases = require('./products/pilote-soc-c3-aliases');
const PiloteProCodec = require('./products/pilote-pro');
const PiloteProAliases = require('./products/pilote-pro-aliases');
const GlowShineCodec = require('./products/glow-shine');
const GlowShineAliases = require('./products/glow-shine-aliases');
const {getProduct} = require('./products/catalog');

const DEFAULT_DISCOVERY_TIMEOUT = 3000;
const DEFAULT_COMMAND_RESPONSE_TIMEOUT = 1000;
const PILOTE_SOC_C3_PRODUCT_KEYS = new Set([
    '46409c7f29d4411c85a3a46e5ee3703e',
    '9dacde7ef459421eaf8dc4bea9385634'
]);
const GLOW_SHINE_PRODUCT_KEYS = new Set([
    'cffa0df68a52449085c5d1e72c2f6bb0',
    '2884feb88e0b4f30b75ea5572276a102'
]);
let commandSequence = 0;

/**
 * Discover Gizwits LAN devices and collect their replies during a bounded
 * period. The UDP socket is always closed before the promise settles.
 *
 * @param {object} [options] Discovery options
 * @param {string} [options.listenAddress='0.0.0.0'] Network interface to use
 * @param {string[]} [options.broadcastAddresses] Broadcast addresses to probe
 * @param {number} [options.timeout=3000] Collection period in milliseconds
 * @returns {Promise<object[]>} Unique devices, keyed by Gizwits device id
 */
function discover(options) {
    const settings = options || {};
    const timeout = settings.timeout === undefined ? DEFAULT_DISCOVERY_TIMEOUT : settings.timeout;
    if (!Number.isFinite(timeout) || timeout < 0) {
        return Promise.reject(new RangeError('Discovery timeout must be a non-negative finite number'));
    }

    const discovery = new GizwitsLanDiscovery({
        listenAddress: settings.listenAddress,
        broadcastAddresses: settings.broadcastAddresses
    });
    return collectDevices(discovery, timeout);
}

/**
 * Establish and authenticate a local connection to a Gizwits device.
 *
 * @param {string|object} ip Device IP address, or device connection options
 * @param {object} [options] Device connection options
 * @returns {Promise<GizwitsLanDevice>} Authenticated device transport
 */
function connect(ip, options) {
    return connectDevice(GizwitsLanDevice, ip, options);
}

/**
 * Connect a device instance and clean it up when authentication fails.
 * Exported for unit testing only; consumers should call connect().
 *
 * @param {typeof GizwitsLanDevice} Device Device constructor
 * @param {string|object} ip Device IP address, or device connection options
 * @param {object} [options] Device connection options
 * @returns {Promise<GizwitsLanDevice>} Authenticated device transport
 * @private
 */
async function connectDevice(Device, ip, options) {
    const device = new Device(ip, options);
    try {
        await device.connect();
        await device.login();
        return device;
    } catch (error) {
        try {
            await device.destroy();
        } catch {
            // Preserve the connection or authentication error.
        }
        throw error;
    }
}

/**
 * Read and decode the current state of a configured Heatzy device.
 *
 * @param {GizwitsLanDevice} device Authenticated device connection
 * @param {{useAliases?: boolean}} [options] Replace supported datapoints with aliases
 * @returns {Promise<object>} Decoded product state
 */
async function getState(device, options = {}) {
    if (!device || typeof device.readState !== 'function') {
        throw new TypeError('getState requires a connected GizwitsLanDevice');
    }
    if (!options || typeof options !== 'object' || (options.useAliases !== undefined && typeof options.useAliases !== 'boolean')) {
        throw new TypeError('getState options must be an object with an optional boolean useAliases');
    }
    const response = await device.readState();
    return decodeState(device, response, options.useAliases);
}

/** Decode a P0 state report using the device's product codec and aliases. */
function decodeState(device, response, useAliases) {
    const state = getCodec(device).decodeState(response.payload);
    const productKey = device.options && device.options.productKey;
    if (useAliases && GLOW_SHINE_PRODUCT_KEYS.has(productKey)) {
        return GlowShineAliases.applyAliases(state);
    }
    if (useAliases && (!productKey || productKey === '46409c7f29d4411c85a3a46e5ee3703e')) {
        return PiloteSocC3Aliases.applyAliases(state);
    }
    if (useAliases && productKey === 'a77a929fcf0d4631bc4f669080376891') {
        return PiloteProAliases.applyAliases(state);
    }
    return state;
}

/**
 * Receive decoded spontaneous state reports (0x91, action 0x04).
 * Does not request an initial state; call getState() separately if needed.
 * The listener remains registered across transport reconnections.
 *
 * @param {GizwitsLanDevice} device Authenticated device connection
 * @param {(state: object) => void} callback Called for each valid state report
 * @param {{useAliases?: boolean}} [options] Replace supported datapoints with aliases
 * @returns {() => void} Remove this subscription; does not close the connection
 */
function subscribe(device, callback, options = {}) {
    if (!device || typeof device.on !== 'function' || typeof device.removeListener !== 'function') {
        throw new TypeError('subscribe requires a connected GizwitsLanDevice');
    }
    if (typeof callback !== 'function') {
        throw new TypeError('subscribe callback must be a function');
    }
    if (!options || typeof options !== 'object' || Array.isArray(options) ||
        (options.useAliases !== undefined && typeof options.useAliases !== 'boolean')) {
        throw new TypeError('subscribe options must be an object with an optional boolean useAliases');
    }
    const onReport = response => callback(decodeState(device, response, options.useAliases));
    device.on('stateReport', onReport);
    return () => device.removeListener('stateReport', onReport);
}

/**
 * Send a Heatzy product command and wait briefly for a device response.
 *
 * @param {GizwitsLanDevice} device Authenticated device connection
 * @param {object} command Pilote control update, for example `{mode: 'eco'}`
 * @param {object} [options] Command options
 * @param {number} [options.responseTimeout=1000] State-report wait time in milliseconds
 * @param {boolean} [options.useAliases=false] Accept supported command aliases
 * @returns {Promise<boolean>} True when acknowledged or confirmed by state read
 */
async function sendCommand(device, command, options) {
    if (!device || typeof device.sendP0Frame !== 'function' || typeof device.on !== 'function') {
        throw new TypeError('sendCommand requires a connected GizwitsLanDevice');
    }
    const settings = options || {};
    const responseTimeout = settings.responseTimeout === undefined ? DEFAULT_COMMAND_RESPONSE_TIMEOUT : settings.responseTimeout;
    if (!Number.isFinite(responseTimeout) || responseTimeout < 0) {
        throw new RangeError('Command response timeout must be a non-negative finite number');
    }
    if (settings.useAliases !== undefined && typeof settings.useAliases !== 'boolean') {
        throw new TypeError('useAliases must be a boolean');
    }
    const productKey = device.options && device.options.productKey;
    let aliasedCommand = command;
    if (settings.useAliases) {
        if (GLOW_SHINE_PRODUCT_KEYS.has(productKey)) {
            aliasedCommand = GlowShineAliases.toCommand(command);
        } else if (productKey === 'a77a929fcf0d4631bc4f669080376891') {
            aliasedCommand = PiloteProAliases.toCommand(command);
        } else {
            aliasedCommand = PiloteSocC3Aliases.toCommand(command);
        }
    }
    commandSequence = (commandSequence + 1) >>> 0;
    const codec = getCodec(device);
    const request = codec.createControlRequest(commandSequence, aliasedCommand);
    const response = waitForDeviceResponse(device, responseTimeout);
    try {
        await device.sendP0Frame(request);
    } catch (error) {
        response.cancel();
        throw error;
    }
    if (await response.promise) {
        return true;
    }

    try {
        const state = await getState(device);
        if (codec.isControlApplied(state, aliasedCommand)) {
            return true;
        }
        console.warn('Heatzy command was not confirmed by the current device state');
    } catch (error) {
        console.warn(`Heatzy command could not be confirmed by a state read: ${error.message}`);
    }
    return false;
}

/**
 * Select the product codec configured for a connected device. Existing
 * connections without a productKey retain the original Pilote_Soc_C3 default.
 *
 * @param {GizwitsLanDevice} device Connected device transport
 * @returns {typeof PiloteSocC3Codec|typeof PiloteProCodec|typeof GlowShineCodec}
 * @private
 */
function getCodec(device) {
    const productKey = device.options && device.options.productKey;
    if (GLOW_SHINE_PRODUCT_KEYS.has(productKey)) {
        return GlowShineCodec;
    }
    if (productKey === 'a77a929fcf0d4631bc4f669080376891') {
        return PiloteProCodec;
    }
    if (PILOTE_SOC_C3_PRODUCT_KEYS.has(productKey)) {
        return PiloteSocC3Codec;
    }
    return PiloteSocC3Codec;
}

/**
 * Wait for the next P0 response after a command. A missing response is a
 * warning, not a command failure: observed Pilote firmware does not always
 * send a formal 0x94 control acknowledgement.
 *
 * @param {GizwitsLanDevice} device Authenticated device connection
 * @param {number} timeout Response wait time in milliseconds
 * @returns {{promise: Promise<boolean>, cancel: () => void}}
 * @private
 */
function waitForDeviceResponse(device, timeout) {
    let timer;
    let done = false;
    let resolvePromise;
    const cleanup = () => {
        clearTimeout(timer);
        device.removeListener('data', onData);
    };
    const finish = received => {
        if (done) {
            return;
        }
        done = true;
        cleanup();
        resolvePromise(received);
    };
    const onData = () => finish(true);
    const promise = new Promise(resolve => {
        resolvePromise = resolve;
        timer = setTimeout(() => {
            finish(false);
        }, timeout);
    });

    device.on('data', onData);
    return {
        promise,
        cancel: () => finish(false)
    };
}

/**
 * Collect replies from a discovery instance. Exported for unit testing only;
 * consumers should call discover().
 *
 * @param {GizwitsLanDiscovery} discovery Active discovery transport
 * @param {number} timeout Collection period in milliseconds
 * @returns {Promise<object[]>} Unique devices
 * @private
 */
function collectDevices(discovery, timeout) {
    return new Promise((resolve, reject) => {
        const devices = new Map();
        let completed = false;

        const onDevice = device => {
            if (!completed) {
                const knownProduct = getProduct(device.product_key);
                devices.set(device.did || device.ip, {
                    ...device,
                    product: knownProduct
                });
            }
        };
        const onError = error => finish(error instanceof Error ? error : new Error(String(error)));
        const cleanup = () => {
            discovery.removeListener('device', onDevice);
            discovery.removeListener('error', onError);
        };
        const finish = error => {
            if (completed) {
                return;
            }
            completed = true;
            clearTimeout(timer);
            Promise.resolve(discovery.stop()).then(() => {
                cleanup();
                if (error) {
                    reject(error);
                    return;
                }
                resolve(Array.from(devices.values()));
            }).catch(stopError => {
                cleanup();
                reject(stopError);
            });
        };

        discovery.on('device', onDevice);
        discovery.on('error', onError);
        const timer = setTimeout(() => finish(), timeout);

        Promise.resolve().then(() => discovery.discover()).catch(finish);
    });
}

module.exports = {
    discover,
    connect,
    getState,
    subscribe,
    sendCommand,
    collectDevices,
    connectDevice,
    waitForDeviceResponse,
    getCodec
};
