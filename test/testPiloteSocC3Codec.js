const chai = require('chai');
const expect = chai.expect;
const PiloteSocC3Codec = require('../lib/products/pilote-soc-c3');
const piloteSocC3 = require('./fixtures/pilote-soc-c3');

describe('Pilote_Soc_C3 codec', () => {
    it('decodes the captured automatic cft state report', () => {
        const state = PiloteSocC3Codec.decodeState(piloteSocC3.stateReport.subarray(8));

        expect(state.action).to.equal(0x04);
        expect(state.mode).to.equal('cft');
        expect(state.derogTime).to.equal(7);
        expect(state.timeWeek).to.equal(4);
        expect(state.timeHour).to.equal(36);
        expect(state.raw).to.have.length(96);
    });

    it('decodes the captured frost state report', () => {
        const state = PiloteSocC3Codec.decodeState(piloteSocC3.frostStateReport.subarray(8));

        expect(state.action).to.equal(0x04);
        expect(state.mode).to.equal('fro');
        expect(state.timeHour).to.equal(37);
    });

    it('decodes the state read locally from the Pilote', () => {
        const state = PiloteSocC3Codec.decodeState(piloteSocC3.localFrostStateReport.subarray(8));

        expect(piloteSocC3.localReadRequest.toString('hex')).to.equal('000000030400009002');
        expect(state.action).to.equal(0x03);
        expect(state.mode).to.equal('fro');
        expect(state.timeHour).to.equal(37);
    });

    it('recreates the validated frost control request byte for byte', () => {
        expect(PiloteSocC3Codec.createControlRequest(1, {mode: 'fro'})).to.deep.equal(piloteSocC3.frostControlRequest);
    });

    it('encodes an eco and lock update with the two expected attribute flags', () => {
        const payload = PiloteSocC3Codec.encodeControl({mode: 'eco', lock: true});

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

    it('decodes and encodes the four half-hour modes in a program byte', () => {
        expect(PiloteSocC3Codec.decodeProgramByte(0x55)).to.deep.equal(['eco', 'eco', 'eco', 'eco']);
        expect(PiloteSocC3Codec.encodeProgramByte(['cft', 'cft', 'eco', 'eco'])).to.equal(0x50);
    });

    it('rejects an unknown mode and unsupported partial updates', () => {
        expect(() => PiloteSocC3Codec.encodeControl({mode: 'invalid'})).to.throw('Unsupported Pilote mode');
        expect(() => PiloteSocC3Codec.encodeControl({unknown: true})).to.throw('Unsupported Pilote control field');
    });
});
