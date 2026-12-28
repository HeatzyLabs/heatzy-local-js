const PRODUCTS = Object.freeze({
    '46409c7f29d4411c85a3a46e5ee3703e': Object.freeze({
        key: '46409c7f29d4411c85a3a46e5ee3703e',
        name: 'Pilote_Soc_C3',
        status: 'supported'
    }),
    '9dacde7ef459421eaf8dc4bea9385634': Object.freeze({
        key: '9dacde7ef459421eaf8dc4bea9385634',
        name: "Elec'Pro",
        status: 'supported'
    }),
    a77a929fcf0d4631bc4f669080376891: Object.freeze({
        key: 'a77a929fcf0d4631bc4f669080376891',
        name: 'Pilote_Pro',
        status: 'supported'
    }),
    cffa0df68a52449085c5d1e72c2f6bb0: Object.freeze({
        key: 'cffa0df68a52449085c5d1e72c2f6bb0',
        name: 'Glow',
        status: 'known'
    }),
    '2884feb88e0b4f30b75ea5572276a102': Object.freeze({
        key: '2884feb88e0b4f30b75ea5572276a102',
        name: 'Shine',
        status: 'known'
    })
});

/**
 * Return Heatzy metadata for a Gizwits product key, if known.
 *
 * @param {string} productKey Gizwits product key
 * @returns {{key: string, name: string, status: 'supported'|'known'}|null}
 */
function getProduct(productKey) {
    return PRODUCTS[productKey] || null;
}

module.exports = {
    PRODUCTS,
    getProduct
};
