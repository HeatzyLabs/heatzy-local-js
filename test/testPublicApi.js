const EventEmitter = require('events');
const chai = require('chai');
const expect = chai.expect;
const {collectDevices} = require('../lib/public-api');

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

describe('Public API', function() {
    it('collects unique discovered devices and closes discovery', async () => {
        const discovery = new FakeDiscovery([
            {id: 'first', ip: '192.168.1.10'},
            {id: 'first', ip: '192.168.1.11'},
            {id: 'second', ip: '192.168.1.12'}
        ]);

        const devices = await collectDevices(discovery, 1);

        expect(devices).to.deep.equal([
            {id: 'first', ip: '192.168.1.11'},
            {id: 'second', ip: '192.168.1.12'}
        ]);
        expect(discovery.stopped).to.equal(true);
    });
});
