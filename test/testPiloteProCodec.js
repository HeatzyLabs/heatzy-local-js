const chai = require('chai');
const expect = chai.expect;
const PiloteProCodec = require('../lib/products/pilote-pro');
const pilotePro = require('./fixtures/pilote-pro');

describe('Pilote_Pro codec', () => {
    it('decodes the captured stopped state', () => {
        const state = PiloteProCodec.decodeState(pilotePro.stopStatePayload);

        expect(state.mode).to.equal('stop');
        expect(state.cur_mode).to.equal('stop');
        expect(state.lock_switch).to.equal(0);
        expect(state.time_week).to.equal(5);
        expect(state.com_temp).to.equal(50);
        expect(state.cft_temp).to.equal(210);
        expect(state.eco_temp).to.equal(140);
        expect(state.cur_temp).to.equal(122);
        expect(state.cur_humi).to.equal(85);
        expect(state).not.to.have.property('lock_switch');
        for (let day = 1; day <= 7; day++) {
            for (let block = 1; block <= 12; block++) {
                const offset = 1 + (day - 1) * 12 + block - 1;
                expect(state[`p${day}_data${block}`]).to.equal(pilotePro.stopStatePayload[1 + offset]);
            }
        }
    });

    it('decodes the captured unlocked eco notification', () => {
        const state = PiloteProCodec.decodeState(pilotePro.ecoUnlockedStateReport.subarray(8));

        expect(state.mode).to.equal('eco');
        expect(state.cur_mode).to.equal('eco');
        expect(state.lock_switch).to.equal(0);
        expect(state.eco_temp).to.equal(170);
    });

    it('decodes the actual mode independently from the configured mode', () => {
        const comfort = PiloteProCodec.decodeState(pilotePro.comfortStateReport.subarray(12));
        const frost = PiloteProCodec.decodeState(pilotePro.frostStateReport.subarray(8));
        const boost = PiloteProCodec.decodeState(pilotePro.boostAfterFrostStateReport.subarray(8));
        expect(comfort.cur_mode).to.equal('cft');
        expect(frost.cur_mode).to.equal('fro');
        expect(boost.mode).to.equal('cft');
        expect(boost.cur_mode).to.equal('fro');
    });

    it('uses the expected encoding for the remaining modes and unknown values', () => {
        const state = Buffer.from(pilotePro.stopStatePayload);
        for (const [value, expected] of [[0x41, 'cft1'], [0x51, 'cft2'], [0x61, undefined]]) {
            state[102] = value; // The fixture includes an action byte before the state.
            expect(PiloteProCodec.decodeState(state).cur_mode).to.equal(expected);
        }
    });

    it('checks whether datapoint controls were applied', () => {
        const state = PiloteProCodec.decodeState(pilotePro.ecoUnlockedStateReport.subarray(8));
        expect(PiloteProCodec.isControlApplied(state, {mode: 'eco', lock_switch: false, eco_temp: 170, com_temp: 50, p1_data4: 170})).to.equal(true);
        expect(PiloteProCodec.isControlApplied(state, {lock_switch: true})).to.equal(false);
    });

    it('recreates the captured lock and unlock control requests byte for byte', () => {
        expect(PiloteProCodec.createControlRequest(1, {lock_switch: false})).to.deep.equal(pilotePro.unlockControlRequest);
        expect(PiloteProCodec.createControlRequest(1, {lock_switch: true})).to.deep.equal(pilotePro.lockControlRequest);
    });

    it('recreates the captured clear-derogation-mode request byte for byte', () => {
        expect(PiloteProCodec.createControlRequest(4, {derog_mode: 0})).to.deep.equal(pilotePro.clearDerogationModeControlRequest);
    });

    it('recreates the captured derogation-time request byte for byte', () => {
        expect(PiloteProCodec.createControlRequest(4, {derog_time: 6})).to.deep.equal(pilotePro.derogationTimeControlRequest);
    });

    it('recreates captured mode, timer and temperature requests byte for byte', () => {
        expect(PiloteProCodec.createControlRequest(10, {mode: 'eco'})).to.deep.equal(pilotePro.ecoModeControlRequest);
        expect(PiloteProCodec.createControlRequest(1, {timer_switch: true})).to.deep.equal(pilotePro.timerOnControlRequest);
        expect(PiloteProCodec.createControlRequest(4, {com_temp: 70})).to.deep.equal(pilotePro.calibrationControlRequest);
        expect(PiloteProCodec.createControlRequest(9, {eco_temp: 160})).to.deep.equal(pilotePro.eco_temperatureControlRequest);
        expect(PiloteProCodec.createControlRequest(11, {cft_temp: 240})).to.deep.equal(pilotePro.comfortTemperatureControlRequest);
        expect(PiloteProCodec.createControlRequest(1, {derog_mode: 3})).to.deep.equal(pilotePro.presenceDerogationControlRequest);
    });

    it('encodes comfort and eco temperatures as two-byte big-endian values', () => {
        const request = PiloteProCodec.encodeControl({cft_temp: 300, eco_temp: 190});
        const values = request.subarray(14);
        expect(values.subarray(97, 101).toString('hex')).to.equal('012c00be');
        expect(request[1]).to.equal(0x18);
        expect(() => PiloteProCodec.encodeControl({cft_temp: 301})).to.throw(RangeError);
        expect(() => PiloteProCodec.encodeControl({eco_temp: 99})).to.throw(RangeError);
    });

    it('decodes a comfort temperature above 255 without changing the eco temperature', () => {
        const payload = Buffer.from(pilotePro.stopStatePayload);
        payload.writeUInt16BE(300, 1 + 97);
        const state = PiloteProCodec.decodeState(payload);
        expect(state.cft_temp).to.equal(300);
        expect(state.eco_temp).to.equal(140);
    });

    it('encodes the captured weekday control and rejects time_hour writes', () => {
        const cloud = Buffer.from('000000037600009001000400000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000003000000000000000000000000', 'hex');
        expect(PiloteProCodec.encodeControl({time_week: 3})).to.deep.equal(cloud.subarray(8));
        expect(() => PiloteProCodec.encodeControl({time_week: 0})).to.throw(RangeError);
        expect(() => PiloteProCodec.encodeControl({time_hour: 24})).to.throw('Unsupported Pilote Pro control field');
    });

    it('recreates captured program-table requests byte for byte', () => {
        expect(PiloteProCodec.createControlRequest(11, {p1_data1: 0})).to.deep.equal(pilotePro.mondayProgramControlRequest);
        expect(PiloteProCodec.createControlRequest(1, {p3_data1: 170})).to.deep.equal(pilotePro.wednesdayProgramControlRequest);
        expect(PiloteProCodec.createControlRequest(2, {p4_data1: 85})).to.deep.equal(pilotePro.thursdayProgramControlRequest);
    });

    it('rejects a payload with the C3 state length', () => {
        expect(() => PiloteProCodec.decodeState(Buffer.alloc(96))).to.throw('105 bytes');
    });

    it('rejects unknown Pilote Pro controls and invalid values', () => {
        expect(() => PiloteProCodec.encodeControl({window_switch: true})).to.throw('Unsupported Pilote Pro control field');
        expect(() => PiloteProCodec.encodeControl({lock: true})).to.throw('Unsupported Pilote Pro control field');
        expect(() => PiloteProCodec.encodeControl({timer: true})).to.throw('Unsupported Pilote Pro control field');
        expect(() => PiloteProCodec.encodeControl({mode: 'invalid'})).to.throw('Unsupported Pilote Pro mode');
        expect(() => PiloteProCodec.encodeControl({eco_temp: 200})).to.throw('between 100 and 190');
    });
});
