const {expect} = require('chai');
const {applyAliases, toCommand} = require('../lib/products/glow-shine-aliases');

describe('Glow and Shine aliases', () => {
    it('combines temperature bytes into aliases without changing the original state', () => {
        const state = {cft_tempL: 170, cft_tempH: 1, eco_tempL: 150, eco_tempH: 0,
            cur_tempL: 140, cur_tempH: 0, com_temp: 5};
        expect(applyAliases(state)).to.deep.equal({comfortTemp: 27, ecoTemp: 15, currentTemp: 14, com_temp: 5});
        expect(state).to.have.property('cft_tempL', 170);
        expect(applyAliases({cft_tempL: 44})).to.deep.equal({cft_tempL: 44});
        expect(applyAliases({cft_tempL: 255, cft_tempH: 255})).to.deep.equal({cft_tempL: 255, cft_tempH: 255});
    });

    it('converts temperature commands, including the captured 27 °C value', () => {
        expect(toCommand({comfortTemp: 25, ecoTemp: 11.5})).to.deep.equal({
            cft_tempL: 250, cft_tempH: 0, eco_tempL: 115, eco_tempH: 0
        });
        expect(toCommand({comfortTemp: 25.5})).to.deep.equal({cft_tempL: 255, cft_tempH: 0});
        expect(toCommand({comfortTemp: 27})).to.deep.equal({cft_tempL: 170, cft_tempH: 1});
        expect(toCommand({comfortTemp: 30})).to.deep.equal({cft_tempL: 200, cft_tempH: 1});
        expect(() => toCommand({currentTemp: 20})).to.throw('not writable');
    });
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
