const {expect} = require('chai');
const {applyAliases} = require('../lib/products/pilote-soc-c3-aliases');

describe('Pilote_Soc_C3 aliases', () => {
    it('replaces recognised datapoints without mutating the original state', () => {
        const state = {mode: 'eco', lock_switch: 1, derog_mode: 2, timer_switch: 0, p1_data1: 85};
        expect(applyAliases(state)).to.deep.equal({
            mode: 'eco', lock: true, derogation: 'boost', programSwitch: false, p1_data1: 85
        });
        expect(state).to.deep.equal({mode: 'eco', lock_switch: 1, derog_mode: 2, timer_switch: 0, p1_data1: 85});
    });

    it('maps the Pilote derogation values', () => {
        expect(applyAliases({derog_mode: 0})).to.deep.equal({derogation: 'none'});
        expect(applyAliases({derog_mode: 1})).to.deep.equal({derogation: 'vacation'});
        expect(applyAliases({derog_mode: 2})).to.deep.equal({derogation: 'boost'});
        expect(applyAliases({derog_time: 7})).to.deep.equal({derogationTime: 7});
        expect(applyAliases({derog_time: 0})).to.deep.equal({derogationTime: 0});
        expect(applyAliases({derog_time: 1.5})).to.deep.equal({derog_time: 1.5});
    });

    it('maps both switch values and leaves absent fields absent', () => {
        expect(applyAliases({lock_switch: 0, timer_switch: 1})).to.deep.equal({lock: false, programSwitch: true});
        expect(applyAliases({mode: 'cft'})).to.deep.equal({mode: 'cft'});
    });

    it('maps half-hour slots to local time without losing unknown values', () => {
        for (const [value, expected] of [[0, '00:00'], [1, '00:30'], [36, '18:00'], [37, '18:30'], [47, '23:30']]) {
            expect(applyAliases({time_hour: value})).to.deep.equal({localTime: expected});
        }
        for (const value of [-1, 48, 1.5, '37']) {
            expect(applyAliases({time_hour: value})).to.deep.equal({time_hour: value});
        }
        expect(applyAliases({time_hour: 37, localTime: '12:00'})).to.deep.equal({time_hour: 37, localTime: '12:00'});
    });

    it('maps valid days and preserves unrecognised or conflicting values', () => {
        for (let day = 1; day <= 7; day++) {
            expect(applyAliases({time_week: day})).to.deep.equal({dayOfWeek: day});
        }
        for (const value of [0, 8, 1.5, '1']) {
            expect(applyAliases({time_week: value})).to.deep.equal({time_week: value});
        }
        expect(applyAliases({time_week: 4, dayOfWeek: 5})).to.deep.equal({time_week: 4, dayOfWeek: 5});
    });

    it('groups all 84 program values by day without changing them', () => {
        const state = {mode: 'eco'};
        for (let day = 1; day <= 7; day++) {
            for (let block = 1; block <= 12; block++) {
                state[`p${day}_data${block}`] = (day - 1) * 12 + block - 1;
            }
        }
        const result = applyAliases(state);
        expect(result.programs).to.have.length(7);
        for (let day = 1; day <= 7; day++) {
            expect(result.programs[day - 1]).to.have.length(12);
            for (let block = 1; block <= 12; block++) {
                expect(result.programs[day - 1][block - 1]).to.equal(state[`p${day}_data${block}`]);
                expect(result).not.to.have.property(`p${day}_data${block}`);
            }
        }
        expect(result.mode).to.equal('eco');
    });

    it('retains program datapoints when they are incomplete, invalid or collide with programs', () => {
        const state = {};
        for (let day = 1; day <= 7; day++) {
            for (let block = 1; block <= 12; block++) {
                state[`p${day}_data${block}`] = 85;
            }
        }
        const missing = {...state};
        delete missing.p7_data12;
        expect(applyAliases(missing)).to.deep.equal(missing);
        const invalid = {...state, p7_data12: 0.5};
        expect(applyAliases(invalid)).to.deep.equal(invalid);
        const collision = {...state, programs: 'existing'};
        expect(applyAliases(collision)).to.deep.equal(collision);
    });

    it('preserves unrecognised values and avoids overwriting existing aliases', () => {
        expect(applyAliases({lock_switch: 2, derog_mode: 3, timer_switch: '1'})).to.deep.equal({
            lock_switch: 2, derog_mode: 3, timer_switch: '1'
        });
        expect(applyAliases({lock_switch: 1, lock: false})).to.deep.equal({lock_switch: 1, lock: false});
    });
});
