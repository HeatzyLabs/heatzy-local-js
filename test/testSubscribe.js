const {expect} = require('chai');
const GizwitsLanDevice = require('../lib/device');
const piloteSocC3 = require('./fixtures/pilote-soc-c3');

describe('Spontaneous state reports', () => {
    it('emits stateReport only for 0x91 action 0x04, not reads or ACKs', () => {
        const device = new GizwitsLanDevice('127.0.0.1');
        const reports = [];
        const rawData = [];
        device.on('stateReport', report => reports.push(report));
        device.on('data', response => rawData.push(response));

        device._handleDataResponse(piloteSocC3.localFrostStateReport.subarray(8));
        device._handleDataExtendedResponse(Buffer.from('00000001', 'hex'));
        expect(reports).to.have.length(0);
        expect(rawData).to.have.length(2);

        device._handleDataResponse(piloteSocC3.frostStateReport.subarray(8));
        expect(reports).to.have.length(1);
        expect(reports[0]).to.equal(rawData[2]);
    });
});
