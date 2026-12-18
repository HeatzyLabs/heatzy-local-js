const GizwitsLanDiscovery = require('./discovery');
const GizwitsLanDevice = require('./device');

const DEFAULT_DISCOVERY_TIMEOUT = 3000;

/**
 * Discover Gizwits LAN devices and collect their replies during a bounded
 * period. The UDP socket is always closed before the promise settles.
 *
 * @param {object} [options] Discovery options
 * @param {string} [options.listenAddress='0.0.0.0'] Network interface to use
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
        listenAddress: settings.listenAddress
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
                devices.set(device.id || device.ip, device);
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
    collectDevices,
    connectDevice
};
