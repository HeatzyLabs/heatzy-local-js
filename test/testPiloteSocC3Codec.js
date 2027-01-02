const chai = require('chai');
const expect = chai.expect;
const PiloteSocC3Codec = require('../lib/products/pilote-soc-c3');
const piloteSocC3 = require('./fixtures/pilote-soc-c3');

describe('Pilote_Soc_C3 codec', () => {
    it('decodes the captured automatic cft state report', () => {
        const state = PiloteSocC3Codec.decodeState(piloteSocC3.stateReport.subarray(8));

        expect(state.mode).to.equal('cft');
        expect(state.derog_time).to.equal(7);
        expect(state.time_week).to.equal(4);
        expect(state.time_hour).to.equal(36);
        expect(state.lock_switch).to.equal(0);
        expect(state).not.to.have.property('lock_switch');
        expect(state).not.to.have.property('time_min');
        for (let day = 1; day <= 7; day++) {
            for (let block = 1; block <= 12; block++) {
                const offset = 1 + (day - 1) * 12 + block - 1;
                expect(state[`p${day}_data${block}`]).to.equal(piloteSocC3.stateReport[9 + offset]);
            }
        }
    });

    it('decodes the captured frost state report', () => {
        const state = PiloteSocC3Codec.decodeState(piloteSocC3.frostStateReport.subarray(8));

        expect(state.mode).to.equal('fro');
        expect(state.time_hour).to.equal(37);
    });

    it('decodes the state read locally from the Pilote', () => {
        const state = PiloteSocC3Codec.decodeState(piloteSocC3.localFrostStateReport.subarray(8));

        expect(piloteSocC3.localReadRequest.toString('hex')).to.equal('000000030400009002');
        expect(state.mode).to.equal('fro');
        expect(state.time_hour).to.equal(37);
    });

    it('recreates the validated frost control request byte for byte', () => {
        expect(PiloteSocC3Codec.createControlRequest(1, {mode: 'fro'})).to.deep.equal(piloteSocC3.frostControlRequest);
    });

    it('encodes an eco and lock update with the two expected attribute flags', () => {
        const payload = PiloteSocC3Codec.encodeControl({mode: 'eco', lock_switch: true});

        expect(payload[0]).to.equal(0x01);
        expect(payload.subarray(1, 13).toString('hex')).to.equal('008000000000000000000001');
        expect(payload[13]).to.equal(1);
        expect(payload[13 + 87]).to.equal(1);
    });

    it('encodes documented timer, time and program datapoints', () => {
        const payload = PiloteSocC3Codec.encodeControl({
            derog_mode: 2,
            time_hour: 37,
            timer_switch: true,
            p7_data12: 0x55
        });

        expect(payload.subarray(1, 13).toString('hex')).to.equal('0a3000000000000000000000');
        expect(payload[13 + 85]).to.equal(2);
        expect(payload[13 + 89]).to.equal(37);
        expect(payload[13 + 91]).to.equal(1);
        expect(payload[13 + 84]).to.equal(0x55);
    });

    it('checks whether datapoint controls were applied', () => {
        const state = PiloteSocC3Codec.decodeState(piloteSocC3.frostStateReport.subarray(8));
        expect(PiloteSocC3Codec.isControlApplied(state, {mode: 'fro', lock_switch: false, p1_data4: 85})).to.equal(true);
        expect(PiloteSocC3Codec.isControlApplied(state, {lock_switch: true})).to.equal(false);
    });

    it('rejects an unknown mode and unsupported partial updates', () => {
        expect(() => PiloteSocC3Codec.encodeControl({mode: 'invalid'})).to.throw('Unsupported Pilote mode');
        expect(() => PiloteSocC3Codec.encodeControl({unknown: true})).to.throw('Unsupported Pilote control field');
        expect(() => PiloteSocC3Codec.encodeControl({time_min: 0})).to.throw('Unsupported Pilote control field');
        expect(() => PiloteSocC3Codec.encodeControl({lock: true})).to.throw('Unsupported Pilote control field');
        expect(() => PiloteSocC3Codec.encodeControl({timer: true})).to.throw('Unsupported Pilote control field');
    });
});
