const {expect} = require('chai');
const {applyAliases, toCommand} = require('../lib/products/pilote-pro-aliases');

describe('Pilote_Pro aliases', () => {
    it('converts supported command aliases and rejects localTime writes', () => {
        expect(toCommand({derogation: 'presence', derogationTime: 30, dayOfWeek: 5,
            programSwitch: true, lock: false})).to.deep.equal({
            derog_mode: 3, derog_time: 30, time_week: 5,
            timer_switch: true, lock_switch: false
        });
        expect(() => toCommand({localTime: '18:30'})).to.throw('not supported');
    });
    it('replaces supported datapoints including time_week', () => {
        const state = {mode: 'eco', cur_mode: 'fro', lock_switch: 1, timer_switch: 0,
            derog_mode: 3, derog_time: 30, time_hour: 37, time_week: 4};
        expect(applyAliases(state)).to.deep.equal({mode: 'eco', cur_mode: 'fro', lock: true,
            programSwitch: false, derogation: 'presence', derogationTime: 30,
            localTime: '18:30', dayOfWeek: 4});
        expect(state).to.have.property('lock_switch', 1);
    });

    it('preserves an unrecognised time_hour and groups the weekly program', () => {
        const state = {time_hour: 48};
        for (let day = 1; day <= 7; day++) {
            for (let block = 1; block <= 12; block++) {
                state[`p${day}_data${block}`] = day * 10 + block;
            }
        }
        const result = applyAliases(state);
        expect(result.time_hour).to.equal(48);
        expect(result).not.to.have.property('localTime');
        expect(result.programs[6][11]).to.equal(82);
        expect(result).not.to.have.property('p7_data12');
    });

    it('preserves time_week when its value is outside the documented range', () => {
        expect(applyAliases({time_week: 8})).to.deep.equal({time_week: 8});
    });

    it('converts temperatures and calibration without changing the raw state', () => {
        const state = {cft_temp: 215, eco_temp: 170, cur_temp: 122, com_temp: 30};
        expect(applyAliases(state)).to.deep.equal({
            comfortTemp: 21.5, ecoTemp: 17, currentTemp: 12.2, compensation: -2
        });
        expect(state).to.deep.equal({cft_temp: 215, eco_temp: 170, cur_temp: 122, com_temp: 30});
        expect(applyAliases({com_temp: 0})).to.deep.equal({compensation: -5});
        expect(applyAliases({com_temp: 50})).to.deep.equal({compensation: 0});
        expect(applyAliases({com_temp: 100})).to.deep.equal({compensation: 5});
        expect(applyAliases({cur_temp: 'invalid'})).to.deep.equal({cur_temp: 'invalid'});
    });

    it('encodes writable temperature aliases and rejects currentTemp writes', () => {
        expect(toCommand({comfortTemp: 21.5, ecoTemp: 17, compensation: -2})).to.deep.equal({
            cft_temp: 215, eco_temp: 170, com_temp: 30
        });
        expect(toCommand({compensation: -5})).to.deep.equal({com_temp: 0});
        expect(toCommand({compensation: 0})).to.deep.equal({com_temp: 50});
        expect(toCommand({compensation: 5})).to.deep.equal({com_temp: 100});
        expect(() => toCommand({currentTemp: 20})).to.throw('not writable');
        expect(() => toCommand({comfortTemp: 21.55})).to.throw('Invalid value');
    });
});
