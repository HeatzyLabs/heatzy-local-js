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
    });

    it('maps both switch values and leaves absent fields absent', () => {
        expect(applyAliases({lock_switch: 0, timer_switch: 1})).to.deep.equal({lock: false, programSwitch: true});
        expect(applyAliases({mode: 'cft'})).to.deep.equal({mode: 'cft'});
    });

    it('preserves unrecognised values and avoids overwriting existing aliases', () => {
        expect(applyAliases({lock_switch: 2, derog_mode: 3, timer_switch: '1'})).to.deep.equal({
            lock_switch: 2, derog_mode: 3, timer_switch: '1'
        });
        expect(applyAliases({lock_switch: 1, lock: false})).to.deep.equal({lock_switch: 1, lock: false});
    });
});
