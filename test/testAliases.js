const {expect} = require('chai');
const {ALIAS_DEFINITIONS, isValidAlias} = require('../lib/aliases');

describe('Shared alias contract', () => {
    it('accepts only booleans for switches', () => {
        expect(isValidAlias('lock_switch', true)).to.equal(true);
        expect(isValidAlias('timer_switch', false)).to.equal(true);
        expect(isValidAlias('lock_switch', 1)).to.equal(false);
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
        expect(isValidAlias('currentMode', 'eco')).to.equal(false);
        expect(isValidAlias('toString', 'anything')).to.equal(false);
        expect(Object.isFrozen(ALIAS_DEFINITIONS)).to.equal(true);
        expect(Object.isFrozen(ALIAS_DEFINITIONS.derogation.values)).to.equal(true);
        expect(ALIAS_DEFINITIONS.lock.writable).to.equal(true);
        expect(ALIAS_DEFINITIONS.timer_switch.writable).to.equal(true);
        expect(ALIAS_DEFINITIONS.localTime.writable).to.equal(true);
    });

    it('accepts local times in 24-hour HH:MM format', () => {
        for (const value of ['00:00', '18:30', '23:59']) {
            expect(isValidAlias('localTime', value)).to.equal(true);
        }
        for (const value of ['24:00', '12:60', '9:00', '12:00:00', 1200]) {
            expect(isValidAlias('localTime', value)).to.equal(false);
        }
    });

    it('accepts day numbers from 1 to 7', () => {
        for (let day = 1; day <= 7; day++) expect(isValidAlias('dayOfWeek', day)).to.equal(true);
        for (const day of [0, 8, 1.5, '1']) expect(isValidAlias('dayOfWeek', day)).to.equal(false);
    });

    it('validates temperature aliases in Celsius with one decimal place', () => {
        for (const [alias, min, max] of [
            ['comfortTemp', 15, 30],
            ['eco_temp', 10, 19],
            ['cur_temp', 0, 500],
            ['compensation', -5, 5]
        ]) {
            for (const value of [min, min + 0.1, max - 0.1, max]) {
                expect(isValidAlias(alias, value), `${alias}: ${value}`).to.equal(true);
            }
            for (const value of [min - 0.1, max + 0.1, min + 0.05, '15', NaN, Infinity]) {
                expect(isValidAlias(alias, value), `${alias}: ${value}`).to.equal(false);
            }
        }
        expect(ALIAS_DEFINITIONS.cur_temp.writable).to.equal(false);
        for (const alias of ['comfortTemp', 'eco_temp', 'compensation']) {
            expect(ALIAS_DEFINITIONS[alias].writable).to.equal(true);
        }
    });
});
