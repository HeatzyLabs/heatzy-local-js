module.exports = {
    discover: require('./lib/public-api').discover,
    connect: require('./lib/public-api').connect,
    getState: require('./lib/public-api').getState,
    subscribe: require('./lib/public-api').subscribe,
    sendCommand: require('./lib/public-api').sendCommand,
    GizwitsLanDevice: require('./lib/device'),
    GizwitsLanDiscovery: require('./lib/discovery'),
    PiloteSocC3Codec: require('./lib/products/pilote-soc-c3'),
    PiloteProCodec: require('./lib/products/pilote-pro')
};
