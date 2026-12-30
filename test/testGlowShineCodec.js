const {expect} = require('chai');
const GlowShineCodec = require('../lib/products/glow-shine');

describe('Glow and Shine state decoding', () => {
    function report(firstByte, currentMode, derogMode = 0, derogTime = 0) {
        return Buffer.concat([
            Buffer.from([0x04, firstByte, 0xc8, 0, 0x96, 0, 0, 0x80, 0, 1, 0, 0x2b]),
            Buffer.alloc(84, 0x55),
            Buffer.from([0, derogMode, 0, 0, currentMode, 0, 5, derogTime])
        ]);
    }

    it('decodes configured mode and current mode independently', () => {
        expect(GlowShineCodec.decodeState(report(0x05, 2))).to.include({mode: 'fro', on_off: 1, cur_mode: 2});
        expect(GlowShineCodec.decodeState(report(0x01, 0))).to.include({mode: 'cft', on_off: 1, cur_mode: 0});
        expect(GlowShineCodec.decodeState(report(0x01, 1))).to.include({mode: 'cft', on_off: 1, cur_mode: 1});
        expect(GlowShineCodec.decodeState(report(0x03, 1))).to.include({mode: 'eco', on_off: 1, cur_mode: 1});
    });

    it('reads on_off independently of eco mode', () => {
        expect(GlowShineCodec.decodeState(report(0x02, 1))).to.include({mode: 'eco', on_off: 0, cur_mode: 1});
        expect(GlowShineCodec.decodeState(report(0x03, 1))).to.include({mode: 'eco', on_off: 1, cur_mode: 1});
    });

    it('decodes temperature datapoints from a captured Glow state', () => {
        const frame = Buffer.from('000000036b0000910403c8009600008c00011137aaaaaaaaaaaaaaaaaaaaaaaa000000aaaaaaaaaaaa555555000000aaaaaaaaaaaa555555000000aaaaaaaaaaaa555555000000aaaaaaaaaaaa555555000000000000000000000000aaaaaaaaaaaaaaaaaaaaaaaa000100000201050a', 'hex');
        expect(GlowShineCodec.decodeState(frame.subarray(8))).to.include({
            cft_tempL: 200, cft_tempH: 0, eco_tempL: 150, eco_tempH: 0,
            cur_tempL: 140, cur_tempH: 0, com_temp: 5
        });
    });

    it('decodes lock states from the captured reports', () => {
        const frames = [
            ['000000036b0000910403c8009600008c00011137aaaaaaaaaaaaaaaaaaaaaaaa000000aaaaaaaaaaaa555555000000aaaaaaaaaaaa555555000000aaaaaaaaaaaa555555000000aaaaaaaaaaaa555555000000000000000000000000aaaaaaaaaaaaaaaaaaaaaaaa000100000201050a', 1],
            ['000000036b0000910403c8009600008c00011137aaaaaaaaaaaaaaaaaaaaaaaa000000aaaaaaaaaaaa555555000000aaaaaaaaaaaa555555000000aaaaaaaaaaaa555555000000aaaaaaaaaaaa555555000000000000000000000000aaaaaaaaaaaaaaaaaaaaaaaa000100000200050a', 0]
        ];
        for (const [hex, lock] of frames) {
            expect(hex.length).to.equal(224);
            const state = GlowShineCodec.decodeState(Buffer.from(hex, 'hex').subarray(8));
            expect(state).to.include({LOCK_C: lock, cur_mode: 2, derog_mode: 1, derog_time: 10});
            expect(GlowShineCodec.isControlApplied(state, {LOCK_C: Boolean(lock)})).to.equal(true);
        }
    });

    it('reproduces captured lock and unlock commands', () => {
        const frames = [
            [1, 1, '000000037c00009300000001012000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000010000'],
            [2, 0, '000000037c00009300000002012000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000']
        ];
        for (const [sequence, lock, hex] of frames) {
            expect(hex.length).to.equal(258);
            expect(GlowShineCodec.createControlRequest(sequence, {LOCK_C: lock})).to.deep.equal(Buffer.from(hex, 'hex'));
        }
        expect(() => GlowShineCodec.encodeControl({LOCK_C: 2})).to.throw(RangeError);
    });

    it('reproduces captured temperature and calibration commands', () => {
        const captures = [
            [5, {cft_tempH: 0, cft_tempL: 250}, '000000037c00009300000005010000000000000000000000000c00fa0000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000'],
            [6, {cft_tempH: 1, cft_tempL: 170}, '000000037c00009300000006010000000000000000000000000c00aa0100000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000'],
        ];
        for (const [sequence, command, hex] of captures) {
            expect(hex.length).to.equal(258);
            expect(GlowShineCodec.createControlRequest(sequence, command)).to.deep.equal(Buffer.from(hex, 'hex'));
        }
        expect(() => GlowShineCodec.encodeControl({cft_tempH: 2})).to.throw(RangeError);
        const eco = GlowShineCodec.createControlRequest(7, {eco_tempH: 0, eco_tempL: 115});
        expect(eco.subarray(13, 26).toString('hex')).to.equal('00000000000000000000000030');
        expect(eco.subarray(26, 31).toString('hex')).to.equal('0000007300');
        const compensation = GlowShineCodec.createControlRequest(7, {com_temp: 8});
        expect(compensation[13]).to.equal(0x40);
        expect(compensation[26 + 101]).to.equal(8);
    });

    it('reads the program or derogation mode and its duration', () => {
        expect(GlowShineCodec.decodeState(report(0x03, 1, 0, 0))).to.include({derog_mode: 0, derog_time: 0});
        expect(GlowShineCodec.decodeState(report(0x03, 1, 1, 0))).to.include({derog_mode: 1, derog_time: 0});
        expect(GlowShineCodec.decodeState(report(0x03, 1, 2, 10))).to.include({derog_mode: 2, derog_time: 10});
    });

    it('reads all program datapoints from captured Glow reports', () => {
        const reports = [
            {
                frame: '000000036f000094000000040303c800960000860001111f000000aaaaaaaaaaaa555555000000aaaaaaaaaaaa555555000000aaaaaaaaaaaa555555000000aaaaaaaaaaaa555555000000aaaaaaaaaaaa555555555555555555555555555555000000000000000000000000000200000100050a',
                offset: 12,
                days: [
                    [0, 0, 0, 170, 170, 170, 170, 170, 170, 85, 85, 85],
                    [0, 0, 0, 170, 170, 170, 170, 170, 170, 85, 85, 85],
                    [0, 0, 0, 170, 170, 170, 170, 170, 170, 85, 85, 85],
                    [0, 0, 0, 170, 170, 170, 170, 170, 170, 85, 85, 85],
                    [0, 0, 0, 170, 170, 170, 170, 170, 170, 85, 85, 85],
                    Array(12).fill(85), Array(12).fill(0)
                ]
            },
            {
                frame: '000000036b0000910403c8009600008c00011122aaaaaaaaaaaaaaaaaaaaaaaa000000aaaaaaaaaaaa555555000000aaaaaaaaaaaa555555000000aaaaaaaaaaaa555555000000aaaaaaaaaaaa555555000000000000000000000000aaaaaaaaaaaaaaaaaaaaaaaa000000000100050a',
                offset: 8,
                days: [
                    Array(12).fill(170),
                    [0, 0, 0, 170, 170, 170, 170, 170, 170, 85, 85, 85],
                    [0, 0, 0, 170, 170, 170, 170, 170, 170, 85, 85, 85],
                    [0, 0, 0, 170, 170, 170, 170, 170, 170, 85, 85, 85],
                    [0, 0, 0, 170, 170, 170, 170, 170, 170, 85, 85, 85],
                    Array(12).fill(0), Array(12).fill(170)
                ]
            }
        ];
        for (const {frame, offset, days} of reports) {
            const state = GlowShineCodec.decodeState(Buffer.from(frame, 'hex').subarray(offset));
            days.forEach((day, dayIndex) => day.forEach((value, blockIndex) => {
                expect(state[`p${dayIndex + 1}_data${blockIndex + 1}`]).to.equal(value);
            }));
        }
    });

    it('reproduces the captured partial day-one program command', () => {
        const expected = Buffer.from('000000037c000093000000020100000000000000000000e070000000000000000000000000aaaaaa000000000000aaaaaa0000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000', 'hex');
        const command = {p1_data1: 170, p1_data2: 170, p1_data3: 170,
            p1_data10: 170, p1_data11: 170, p1_data12: 170};
        expect(GlowShineCodec.createControlRequest(2, command)).to.deep.equal(expected);
    });

    it('reproduces the captured complete day-six program command', () => {
        const hex = '000000037c000093000000040100000fff00000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000';
        const command = Object.fromEntries(Array.from({length: 12}, (_, i) => [`p6_data${i + 1}`, 0]));
        expect(hex.length).to.equal(258);
        expect(GlowShineCodec.createControlRequest(4, command)).to.deep.equal(Buffer.from(hex, 'hex'));
    });

    it('reproduces captured derogation and on_off commands', () => {
        const captures = [
            [1, {derog_mode: 0}, '000000037c00009300000001010200000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000'],
            [1, {derog_mode: 1, on_off: 1}, '000000037c00009300000001010200000000000000000000000101000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000001000000000000']
        ];
        for (const [sequence, command, hex] of captures) {
            expect(hex.length).to.equal(258);
            expect(GlowShineCodec.createControlRequest(sequence, command)).to.deep.equal(Buffer.from(hex, 'hex'));
        }
        const timeFrame = GlowShineCodec.createControlRequest(3, {derog_time: 10});
        expect(timeFrame.subarray(0, 14).toString('hex')).to.equal('000000037c000093000000030180');
        expect(timeFrame[timeFrame.length - 1]).to.equal(10);
        const state = GlowShineCodec.decodeState(report(3, 1, 1, 10));
        expect(GlowShineCodec.isControlApplied(state, {on_off: true, derog_mode: 1, derog_time: 10})).to.equal(true);
        expect(GlowShineCodec.isControlApplied(state, {on_off: false})).to.equal(false);
    });

    it('sets the correct mask and values for full days six and seven', () => {
        for (const [day, value, expectedMask] of [
            [6, 0, '00000fff000000000000000000'],
            [7, 170, '00fff000000000000000000000']
        ]) {
            const command = Object.fromEntries(Array.from({length: 12}, (_, i) => [`p${day}_data${i + 1}`, value]));
            const frame = GlowShineCodec.createControlRequest(3, command);
            expect(frame.subarray(13, 26).toString('hex')).to.equal(expectedMask);
            expect(frame.subarray(26 + 11 + (day - 1) * 12, 26 + 11 + day * 12)).to.deep.equal(Buffer.alloc(12, value));
            const state = GlowShineCodec.decodeState(report(3, 1));
            Object.assign(state, command);
            expect(GlowShineCodec.isControlApplied(state, command)).to.equal(true);
            state[`p${day}_data1`] = value === 0 ? 1 : 0;
            expect(GlowShineCodec.isControlApplied(state, command)).to.equal(false);
        }
    });

    it('encodes captured mode and on_off combinations independently of field order', () => {
        for (const [mode, sequence, value] of [['cft', 1, 1], ['eco', 2, 3], ['fro', 3, 5]]) {
            const header = Buffer.from('000000037c000093000000000100000000000000000000000003', 'hex');
            header.writeUInt32BE(sequence, 8);
            const expected = Buffer.concat([header, Buffer.from([value]), Buffer.alloc(102)]);
            expect(GlowShineCodec.createControlRequest(sequence, {on_off: 1, mode})).to.deep.equal(expected);
            expect(GlowShineCodec.createControlRequest(sequence, {mode, on_off: 1})).to.deep.equal(expected);
            expect(GlowShineCodec.isControlApplied(GlowShineCodec.decodeState(report(value, 1)), {mode, on_off: 1})).to.equal(true);
        }
        const offHeader = Buffer.from('000000037c000093000000040100000000000000000000000001', 'hex');
        expect(GlowShineCodec.createControlRequest(4, {on_off: 0})).to.deep.equal(Buffer.concat([offHeader, Buffer.alloc(103)]));
    });

    it('rejects unsupported commands and invalid program values', () => {
        for (const command of [{p1_data1: 256}, {p1_data1: -1}, {p1_data1: 0.5},
            {p0_data1: 0}, {p1_data13: 0}, {mode: 'invalid'}, {}]) {
            expect(() => GlowShineCodec.encodeControl(command)).to.throw();
        }
    });

    it('recognizes the stop mode declared in the product schema', () => {
        expect(GlowShineCodec.decodeState(report(0x07, 1)).mode).to.equal('stop');
    });

    it('rejects state payloads of unexpected length', () => {
        expect(() => GlowShineCodec.decodeState(Buffer.alloc(96))).to.throw(RangeError);
    });
});
