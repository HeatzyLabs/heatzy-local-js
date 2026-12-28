const EventEmitter = require('events');
const sinon = require('sinon');
const chai = require('chai');
const expect = chai.expect;
const {collectDevices, connectDevice, getCodec, getState, subscribe, sendCommand} = require('../lib/public-api');
const piloteSocC3 = require('./fixtures/pilote-soc-c3');
const pilotePro = require('./fixtures/pilote-pro');
const PiloteSocC3Codec = require('../lib/products/pilote-soc-c3');
const GlowShineCodec = require('../lib/products/glow-shine');

class FakeDiscovery extends EventEmitter {
    constructor(replies) {
        super();
        this.replies = replies;
        this.stopped = false;
    }

    discover() {
        this.replies.forEach(reply => this.emit('device', reply));
        return Promise.resolve(true);
    }

    stop() {
        this.stopped = true;
        return Promise.resolve(true);
    }
}

class FakeDevice {
    constructor(ip, options) {
        this.ip = ip;
        this.options = options;
        this.connectCalled = false;
        this.loginCalled = false;
        this.destroyCalled = false;
    }

    connect() {
        this.connectCalled = true;
        return Promise.resolve(true);
    }

    login() {
        this.loginCalled = true;
        return Promise.resolve(true);
    }

    destroy() {
        this.destroyCalled = true;
        return Promise.resolve(true);
    }
}

describe('Public API', function() {
    it('collects unique discovered devices and closes discovery', async () => {
        const discovery = new FakeDiscovery([
            {id: 'first', ip: '192.168.1.10', data3: '46409c7f29d4411c85a3a46e5ee3703e'},
            {id: 'first', ip: '192.168.1.11', data3: '46409c7f29d4411c85a3a46e5ee3703e'},
            {id: 'second', ip: '192.168.1.12', data3: 'a77a929fcf0d4631bc4f669080376891'},
            {id: 'third', ip: '192.168.1.13', data3: '9dacde7ef459421eaf8dc4bea9385634'}
        ]);

        const devices = await collectDevices(discovery, 1);

        expect(devices).to.deep.equal([
            {
                id: 'first',
                ip: '192.168.1.11',
                data3: '46409c7f29d4411c85a3a46e5ee3703e',
                product: {
                    key: '46409c7f29d4411c85a3a46e5ee3703e',
                    name: 'Pilote_Soc_C3',
                    status: 'supported'
                }
            },
            {
                id: 'second',
                ip: '192.168.1.12',
                data3: 'a77a929fcf0d4631bc4f669080376891',
                product: {
                    key: 'a77a929fcf0d4631bc4f669080376891',
                    name: 'Pilote_Pro',
                    status: 'supported'
                }
            },
            {
                id: 'third',
                ip: '192.168.1.13',
                data3: '9dacde7ef459421eaf8dc4bea9385634',
                product: {
                    key: '9dacde7ef459421eaf8dc4bea9385634',
                    name: "Elec'Pro",
                    status: 'supported'
                }
            }
        ]);
        expect(discovery.stopped).to.equal(true);
    });

    it("selects the Pilote codec for Elec'Pro", () => {
        expect(getCodec({options: {productKey: '9dacde7ef459421eaf8dc4bea9385634'}})).to.equal(PiloteSocC3Codec);
    });

    it('recognizes Glow and Shine and does not decode them as a Pilote', async () => {
        const discovery = new FakeDiscovery([
            {id: 'glow', ip: '192.168.1.14', data3: 'cffa0df68a52449085c5d1e72c2f6bb0'},
            {id: 'shine', ip: '192.168.1.15', data3: '2884feb88e0b4f30b75ea5572276a102'}
        ]);
        const devices = await collectDevices(discovery, 1);
        expect(devices.map(device => device.product.name)).to.deep.equal(['Glow', 'Shine']);
        expect(devices.every(device => device.product.status === 'known')).to.equal(true);
        for (const productKey of devices.map(device => device.product.key)) {
            const device = {options: {productKey}, readState: async () => ({payload: Buffer.alloc(96)})};
            expect(getCodec(device)).to.equal(GlowShineCodec);
            try {
                await getState(device);
                throw new Error('Expected an unsupported decoding error');
            } catch (error) {
                expect(error.message).to.contain('Glow and Shine state payload must contain 103 bytes');
            }
        }
    });

    it('connects and authenticates a device', async () => {
        const device = await connectDevice(FakeDevice, '192.168.1.10', {port: 12416});

        expect(device.ip).to.equal('192.168.1.10');
        expect(device.options).to.deep.equal({port: 12416});
        expect(device.connectCalled).to.equal(true);
        expect(device.loginCalled).to.equal(true);
        expect(device.destroyCalled).to.equal(false);
    });

    it('closes a device when authentication fails', async () => {
        let failingDevice;
        class FailingDevice extends FakeDevice {
            constructor(...args) {
                super(...args);
                failingDevice = this;
            }

            login() {
                return Promise.reject(new Error('Login rejected'));
            }
        }

        let error;
        try {
            await connectDevice(FailingDevice, '192.168.1.10');
        } catch (caughtError) {
            error = caughtError;
        }

        expect(error.message).to.equal('Login rejected');
        expect(failingDevice.connectCalled).to.equal(true);
        expect(failingDevice.destroyCalled).to.equal(true);
    });

    it('reads and decodes the state of a Pilote_Soc_C3', async () => {
        const device = {
            readState: () => Promise.resolve({payload: piloteSocC3.stateReport.subarray(8)})
        };

        const state = await getState(device);

        expect(state.mode).to.equal('cft');
        expect(state.lock_switch).to.equal(0);
        expect(state.timer_switch).to.equal(0);
        expect(await getState(device, {useAliases: false})).to.deep.equal(state);
    });

    it('applies available Pilote aliases while preserving all other datapoints', async () => {
        const device = {
            options: {productKey: '46409c7f29d4411c85a3a46e5ee3703e'},
            readState: () => Promise.resolve({payload: piloteSocC3.stateReport.subarray(8)})
        };
        const original = await getState(device);
        const {lock_switch, derog_mode, derog_time, timer_switch, time_hour, time_week, ...unchanged} = original;
        const programs = Array.from({length: 7}, (_day, day) =>
            Array.from({length: 12}, (_block, block) => {
                const field = `p${day + 1}_data${block + 1}`;
                const value = unchanged[field];
                delete unchanged[field];
                return value;
            })
        );
        expect(await getState(device, {useAliases: true})).to.deep.equal({
            ...unchanged, lock: false, derogation: 'none', derogationTime: 7, programSwitch: false, localTime: '18:00', dayOfWeek: 4, programs
        });
        expect({lock_switch, derog_mode, derog_time, timer_switch, time_hour, time_week}).to.deep.equal({lock_switch: 0, derog_mode: 0, derog_time: 7, timer_switch: 0, time_hour: 36, time_week: 4});
        delete device.options;
        expect(await getState(device, {useAliases: true})).to.deep.equal({
            ...unchanged, lock: false, derogation: 'none', derogationTime: 7, programSwitch: false, localTime: '18:00', dayOfWeek: 4, programs
        });
    });

    it('applies Pilote Pro aliases and leaves products without alias modules unchanged', async () => {
        const pro = {
            options: {productKey: 'a77a929fcf0d4631bc4f669080376891'},
            readState: () => Promise.resolve({payload: pilotePro.stopStatePayload})
        };
        const rawPro = await getState(pro);
        const aliasedPro = await getState(pro, {useAliases: true});
        expect(aliasedPro).to.include({mode: 'stop', cur_mode: 'stop', lock: false,
            derogation: 'none', derogationTime: 0, programSwitch: false,
            localTime: '16:00', dayOfWeek: 5});
        expect(aliasedPro.programs).to.have.length(7);
        expect(aliasedPro).not.to.have.property('lock_switch');
        expect(rawPro).to.have.property('lock_switch', 0);
        const elecPro = {
            options: {productKey: '9dacde7ef459421eaf8dc4bea9385634'},
            readState: () => Promise.resolve({payload: piloteSocC3.stateReport.subarray(8)})
        };
        expect(await getState(elecPro, {useAliases: true})).to.deep.equal(await getState(elecPro));
    });

    it('keeps unrecognised Pilote datapoint values while applying other aliases', async () => {
        const payload = Buffer.from(piloteSocC3.stateReport.subarray(8));
        payload[1 + 85] = 3;
        const device = {readState: () => Promise.resolve({payload})};
        const state = await getState(device, {useAliases: true});
        expect(state.derog_mode).to.equal(3);
        expect(state).not.to.have.property('derogation');
        expect(state.lock).to.equal(false);
    });

    it('requires a connected device to read state', async () => {
        let error;
        try {
            await getState({});
        } catch (caughtError) {
            error = caughtError;
        }

        expect(error).to.be.instanceOf(TypeError);
    });

    it('subscribes to spontaneous states without affecting explicit reads or other listeners', () => {
        const device = new EventEmitter();
        device.options = {productKey: 'a77a929fcf0d4631bc4f669080376891'};
        const states = [];
        let rawReports = 0;
        device.on('stateReport', () => rawReports++);
        const unsubscribe = subscribe(device, state => states.push(state), {useAliases: true});

        device.emit('data', {payload: pilotePro.stopStatePayload});
        expect(states).to.have.length(0);
        device.emit('stateReport', {payload: pilotePro.stopStatePayload});
        expect(states).to.have.length(1);
        expect(states[0]).to.include({mode: 'stop', comfortTemp: 21, ecoTemp: 14,
            currentTemp: 12.2, compensation: 0});
        expect(states[0]).not.to.have.property('cft_temp');

        device.emit('disconnected');
        device.emit('connected');
        device.emit('stateReport', {payload: pilotePro.stopStatePayload});
        expect(states).to.have.length(2);

        unsubscribe();
        unsubscribe();
        device.emit('stateReport', {payload: pilotePro.stopStatePayload});
        expect(states).to.have.length(2);
        expect(rawReports).to.equal(3);
    });

    it('subscribes with raw datapoints by default and validates its arguments', () => {
        expect(require('..').subscribe).to.equal(subscribe);
        const device = new EventEmitter();
        const states = [];
        subscribe(device, state => states.push(state));
        device.emit('stateReport', {payload: piloteSocC3.stateReport.subarray(8)});
        expect(states[0]).to.include({mode: 'cft', lock_switch: 0});
        expect(states[0]).not.to.have.property('lock');
        expect(() => subscribe({}, () => {})).to.throw(TypeError);
        expect(() => subscribe(device, null)).to.throw(TypeError);
        expect(() => subscribe(device, () => {}, {useAliases: 'yes'})).to.throw(TypeError);
    });

    it('sends a command and resolves when the Pilote responds', async () => {
        let sentFrame;
        const device = new EventEmitter();
        device.sendP0Frame = frame => {
                sentFrame = frame;
                setImmediate(() => device.emit('data', {payload: piloteSocC3.frostStateReport.subarray(8)}));
                return Promise.resolve(true);
        };

        const acknowledged = await sendCommand(device, {mode: 'fro'});

        expect(sentFrame.subarray(0, 8).toString('hex')).to.equal('0000000374000093');
        expect(acknowledged).to.equal(true);
    });

    it('confirms a command by reading state when no device response arrives', async () => {
        const device = new EventEmitter();
        device.sendP0Frame = () => Promise.resolve(true);
        device.readState = () => Promise.resolve({payload: piloteSocC3.frostStateReport.subarray(8)});

        const acknowledged = await sendCommand(device, {mode: 'fro'}, {responseTimeout: 1});

        expect(acknowledged).to.equal(true);
    });

    it('confirms Pilote Pro datapoints by reading state', async () => {
        const device = new EventEmitter();
        device.options = {productKey: 'a77a929fcf0d4631bc4f669080376891'};
        device.sendP0Frame = () => Promise.resolve(true);
        device.readState = () => Promise.resolve({payload: pilotePro.ecoUnlockedStateReport.subarray(8)});

        expect(await sendCommand(device, {lock_switch: false, com_temp: 50, p1_data4: 170}, {responseTimeout: 1})).to.equal(true);
    });

    it('sends a Glow program command and confirms it by reading state', async () => {
        const device = new EventEmitter();
        device.options = {productKey: 'cffa0df68a52449085c5d1e72c2f6bb0'};
        let sentFrame;
        device.sendP0Frame = frame => {sentFrame = frame; return Promise.resolve(true);};
        const payload = Buffer.alloc(104);
        payload[0] = 4;
        payload[12] = 170;
        device.readState = () => Promise.resolve({payload});
        expect(await sendCommand(device, {p1_data1: 170}, {responseTimeout: 1})).to.equal(true);
        expect(sentFrame.subarray(0, 8).toString('hex')).to.equal('000000037c000093');
        expect(sentFrame[26 + 11]).to.equal(170);
    });

    it('applies Glow and Shine aliases to reads, subscriptions and commands', async () => {
        for (const productKey of ['cffa0df68a52449085c5d1e72c2f6bb0', '2884feb88e0b4f30b75ea5572276a102']) {
            const device = new EventEmitter();
            device.options = {productKey};
            const payload = Buffer.alloc(104);
            payload[0] = 4;
            payload[97] = 2;
            payload[101] = 1;
            payload[103] = 10;
            device.readState = async () => ({payload});
            device.sendP0Frame = async () => true;
            const state = await getState(device, {useAliases: true});
            expect(state).to.include({lock: true, programSwitch: false, derogation: 'vacation', derogationTime: 10});
            expect(state.programs).to.have.length(7);
            let emitted;
            const unsubscribe = subscribe(device, value => {emitted = value;}, {useAliases: true});
            device.emit('stateReport', {payload});
            expect(emitted).to.deep.equal(state);
            unsubscribe();
            expect(await sendCommand(device, {lock: true, derogation: 'vacation'},
                {useAliases: true, responseTimeout: 1})).to.equal(true);
        }
    });

    it('expands writable aliases before encoding and confirming a Pilote command', async () => {
        const device = new EventEmitter();
        let sentFrame;
        device.sendP0Frame = frame => {sentFrame = frame; return Promise.resolve(true);};
        device.readState = () => Promise.resolve({payload: piloteSocC3.stateReport.subarray(8)});

        expect(await sendCommand(device, {lock: false, programSwitch: false, mode: 'cft'},
            {useAliases: true, responseTimeout: 1})).to.equal(true);
        expect(sentFrame.subarray(13, 25)).to.deep.equal(PiloteSocC3Codec.encodeControl({lock_switch: false, timer_switch: false, mode: 'cft'}).subarray(1, 13));
    });

    it('expands writable aliases for Pilote Pro and rejects conflicting or read-only aliases', async () => {
        const device = new EventEmitter();
        device.options = {productKey: 'a77a929fcf0d4631bc4f669080376891'};
        let sentFrame;
        device.sendP0Frame = frame => {sentFrame = frame; return Promise.resolve(true);};
        device.readState = () => Promise.resolve({payload: pilotePro.stopStatePayload});

        expect(await sendCommand(device, {lock: false, programSwitch: false},
            {useAliases: true, responseTimeout: 1})).to.equal(true);
        expect(sentFrame.subarray(13, 26).toString('hex')).to.equal('00220000000000000000000000');
        try {
            await sendCommand(device, {lock: true, lock_switch: false}, {useAliases: true});
            throw new Error('Expected a conflict');
        } catch (error) {
            expect(error.message).to.contain('Conflicting values');
        }
        try {
            await sendCommand(device, {localTime: '18:30'}, {useAliases: true});
            throw new Error('Expected a read-only alias error');
        } catch (error) {
            expect(error.message).to.contain('not supported');
        }
    });

    it('warns but resolves when neither response nor state confirms a command', async () => {
        const device = new EventEmitter();
        device.sendP0Frame = () => Promise.resolve(true);
        device.readState = () => Promise.resolve({payload: piloteSocC3.stateReport.subarray(8)});
        const warning = sinon.stub(console, 'warn');

        const acknowledged = await sendCommand(device, {mode: 'fro'}, {responseTimeout: 1});

        expect(acknowledged).to.equal(false);
        expect(warning.calledOnce).to.equal(true);
        warning.restore();
    });
});
