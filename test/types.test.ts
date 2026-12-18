import {
    connect,
    discover,
    getState,
    PiloteCommand,
    PiloteMode,
    sendCommand
} from '..';

async function checkPublicTypes() {
    const devices = await discover({timeout: 1000});
    const firstDeviceIp: string | undefined = devices[0]?.ip;

    const device = await connect({
        ip: firstDeviceIp || '192.168.1.42',
        autoReconnect: true
    });
    device.on('disconnected', () => undefined);

    const mode: PiloteMode = 'eco';
    const command: PiloteCommand = {
        mode,
        lock: true,
        p1_data1: 0x55
    };
    const confirmed: boolean = await sendCommand(device, command);
    const state = await getState(device);
    const locked: boolean = state.lock;

    void confirmed;
    void locked;
    await device.destroy();
}

void checkPublicTypes;
