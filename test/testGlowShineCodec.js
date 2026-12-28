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

    it('recognizes the stop mode declared in the product schema', () => {
        expect(GlowShineCodec.decodeState(report(0x07, 1)).mode).to.equal('stop');
    });

    it('rejects state payloads of unexpected length', () => {
        expect(() => GlowShineCodec.decodeState(Buffer.alloc(96))).to.throw(RangeError);
    });
});
