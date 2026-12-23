const EventEmitter = require('events');
const sinon = require('sinon');
const chai = require('chai');
const expect = chai.expect;
const {collectDevices, connectDevice, getCodec, getState, sendCommand} = require('../lib/public-api');
const piloteSocC3 = require('./fixtures/pilote-soc-c3');
const pilotePro = require('./fixtures/pilote-pro');
const PiloteSocC3Codec = require('../lib/products/pilote-soc-c3');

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
        expect(await getState(device, {useAliases: true})).to.deep.equal(state);
        expect(await getState(device, {useAliases: false})).to.deep.equal(state);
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

    it('confirms Pilote Pro aliases and datapoints by reading state', async () => {
        const device = new EventEmitter();
        device.options = {productKey: 'a77a929fcf0d4631bc4f669080376891'};
        device.sendP0Frame = () => Promise.resolve(true);
        device.readState = () => Promise.resolve({payload: pilotePro.ecoUnlockedStateReport.subarray(8)});

        expect(await sendCommand(device, {lock: false, com_temp: 50, p1_data4: 170}, {responseTimeout: 1})).to.equal(true);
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
