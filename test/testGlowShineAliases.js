const {expect} = require('chai');
const {applyAliases, toCommand} = require('../lib/products/glow-shine-aliases');

describe('Glow and Shine aliases', () => {
    it('decodes program and vacation modes without exposing a contradictory datapoint', () => {
        for (const [value, programSwitch, derogation] of [[0, false, 'none'], [1, true, 'none'], [2, false, 'vacation']]) {
            expect(applyAliases({LOCK_C: 1, derog_mode: value, derog_time: 10})).to.deep.equal({
                lock: true, programSwitch, derogation, derogationTime: 10
            });
        }
        expect(applyAliases({derog_mode: 3})).to.deep.equal({derog_mode: 3});
        expect(applyAliases({LOCK_C: 2})).to.deep.equal({LOCK_C: 2});
    });

    it('groups only complete valid program datapoints without changing values', () => {
        const state = {};
        for (let day = 1; day <= 7; day++) {
            for (let block = 1; block <= 12; block++) state[`p${day}_data${block}`] = day * 10 + block;
        }
        const result = applyAliases(state);
        expect(result.programs[0][0]).to.equal(11);
        expect(result.programs[6][11]).to.equal(82);
        expect(result).not.to.have.property('p1_data1');
        delete state.p7_data12;
        expect(applyAliases(state)).not.to.have.property('programs');
    });

    it('expands supported command aliases and rejects conflicting modes', () => {
        expect(toCommand({lock: true, programSwitch: true, derogationTime: 10})).to.deep.equal({
            LOCK_C: true, derog_mode: 1, derog_time: 10
        });
        expect(toCommand({derogation: 'vacation'})).to.deep.equal({derog_mode: 2});
        expect(toCommand({derogation: 'none', programSwitch: false})).to.deep.equal({derog_mode: 0});
        expect(() => toCommand({derogation: 'boost'})).to.throw('Unsupported');
        expect(() => toCommand({programSwitch: true, derogation: 'vacation'})).to.throw('Conflicting');
        expect(() => toCommand({derogation: 'vacation', derog_mode: 1})).to.throw('Conflicting');
        const programs = Array.from({length: 7}, () => Array(12).fill(85));
        expect(toCommand({programs})).to.have.property('p7_data12', 85);
    });
});
