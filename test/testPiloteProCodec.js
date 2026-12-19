const chai = require('chai');
const expect = chai.expect;
const PiloteProCodec = require('../lib/products/pilote-pro');
const pilotePro = require('./fixtures/pilote-pro');

describe('Pilote_Pro codec', () => {
    it('decodes the captured stopped state', () => {
        const state = PiloteProCodec.decodeState(pilotePro.stopStatePayload);

        expect(state.action).to.equal(0x03);
        expect(state.raw).to.have.length(105);
        expect(state.mode).to.equal('stop');
        expect(state.lock).to.equal(false);
        expect(state.timeWeek).to.equal(5);
        expect(state.comfortTemperature).to.equal(210);
        expect(state.ecoTemperature).to.equal(140);
        expect(state.currentTemperature).to.equal(122);
        expect(state.humidity).to.equal(85);
    });

    it('decodes the captured unlocked eco notification', () => {
        const state = PiloteProCodec.decodeState(pilotePro.ecoUnlockedStateReport.subarray(8));

        expect(state.action).to.equal(0x04);
        expect(state.mode).to.equal('eco');
        expect(state.lock).to.equal(false);
        expect(state.ecoTemperature).to.equal(170);
        expect(state.activeStatus).to.equal(19);
    });

    it('decodes the programmed four half-hour modes', () => {
        expect(PiloteProCodec.decodeProgramByte(0xaa)).to.deep.equal(['fro', 'fro', 'fro', 'fro']);
    });

    it('recreates the captured lock and unlock control requests byte for byte', () => {
        expect(PiloteProCodec.createControlRequest(1, {lock_switch: false})).to.deep.equal(pilotePro.unlockControlRequest);
        expect(PiloteProCodec.createControlRequest(1, {lock_switch: true})).to.deep.equal(pilotePro.lockControlRequest);
        expect(PiloteProCodec.createControlRequest(1, {lock: true})).to.deep.equal(pilotePro.lockControlRequest);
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
        expect(PiloteProCodec.createControlRequest(1, {timer: true})).to.deep.equal(pilotePro.timerOnControlRequest);
        expect(PiloteProCodec.createControlRequest(4, {com_temp: 70})).to.deep.equal(pilotePro.calibrationControlRequest);
        expect(PiloteProCodec.createControlRequest(9, {eco_temp: 160})).to.deep.equal(pilotePro.ecoTemperatureControlRequest);
        expect(PiloteProCodec.createControlRequest(11, {cft_temp: 240})).to.deep.equal(pilotePro.comfortTemperatureControlRequest);
        expect(PiloteProCodec.createControlRequest(1, {derog_mode: 3})).to.deep.equal(pilotePro.presenceDerogationControlRequest);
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
        expect(() => PiloteProCodec.encodeControl({mode: 'invalid'})).to.throw('Unsupported Pilote Pro mode');
        expect(() => PiloteProCodec.encodeControl({eco_temp: 200})).to.throw('between 100 and 190');
    });
});
