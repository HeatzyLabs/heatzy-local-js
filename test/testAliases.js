const {expect} = require('chai');
const {ALIAS_DEFINITIONS, isValidAlias} = require('../lib/aliases');

describe('Shared alias contract', () => {
    it('accepts only booleans for switches', () => {
        expect(isValidAlias('lock', true)).to.equal(true);
        expect(isValidAlias('programSwitch', false)).to.equal(true);
        expect(isValidAlias('lock', 1)).to.equal(false);
    });

    it('accepts the common derogation values and integer duration', () => {
        for (const value of ['none', 'boost', 'vacation', 'presence']) {
            expect(isValidAlias('derogation', value)).to.equal(true);
        }
        expect(isValidAlias('derogation', 'travel')).to.equal(false);
        expect(isValidAlias('derogationTime', 30)).to.equal(true);
        expect(isValidAlias('derogationTime', 0.5)).to.equal(false);
    });

    it('requires seven days of twelve integers for programs', () => {
        const programs = Array.from({length: 7}, () => Array(12).fill(85));
        expect(isValidAlias('programs', programs)).to.equal(true);
        expect(isValidAlias('programs', programs.slice(1))).to.equal(false);
        expect(isValidAlias('programs', Array(7))).to.equal(false);
        expect(isValidAlias('programs', [...programs.slice(1), Array(11).fill(85)])).to.equal(false);
        expect(isValidAlias('programs', [...programs.slice(1), Array(12)])).to.equal(false);
        programs[0][0] = 1.5;
        expect(isValidAlias('programs', programs)).to.equal(false);
    });

    it('rejects undefined aliases and keeps definitions immutable', () => {
        expect(isValidAlias('localTime', '12:00')).to.equal(false);
        expect(isValidAlias('toString', 'anything')).to.equal(false);
        expect(Object.isFrozen(ALIAS_DEFINITIONS)).to.equal(true);
        expect(Object.isFrozen(ALIAS_DEFINITIONS.derogation.values)).to.equal(true);
    });
});
