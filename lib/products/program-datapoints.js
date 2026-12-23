/** Return the 84 program bytes using their product datapoint names. */
module.exports = function programDatapoints(state, attributes) {
    const result = {};
    for (let day = 1; day <= attributes.days; day++) {
        for (let block = 1; block <= attributes.blocksPerDay; block++) {
            const index = attributes.firstId + (day - 1) * attributes.blocksPerDay + block - 1;
            result[`p${day}_data${block}`] = state[index];
        }
    }
    return result;
};
