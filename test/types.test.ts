import {
    connect,
    discover,
    getState,
    PiloteCommand,
    PiloteMode,
    PiloteProCommand,
    StateAliases,
    subscribe,
    sendCommand
} from '..';

async function checkPublicTypes() {
    const aliases: StateAliases = {lock: true, timer_switch: false, derogation: 'vacation', derogationTime: 5, localTime: '18:30', dayOfWeek: 4};
    const devices = await discover({timeout: 1000});
    const firstDeviceIp: string | undefined = devices[0]?.ip;

    const device = await connect({
        ip: firstDeviceIp || '192.168.1.42',
        autoReconnect: true
    });
    device.on('disconnected', () => undefined);
    const unsubscribe = subscribe(device, state => {
        const mode: PiloteMode | undefined = state.mode;
        void mode;
    });
    const unsubscribeAliases = subscribe(device, state => {
        if ('lock_switch' in state) {
            const lock: boolean | undefined = state.lock;
            void lock;
        }
    }, {useAliases: true});
    unsubscribe();
    unsubscribeAliases();

    const mode: PiloteMode = 'eco';
    const command: PiloteCommand = {
        mode,
        lock_switch: true,
        p1_data1: 0x55
    };
    const confirmed: boolean = await sendCommand(device, command);
    const aliasesConfirmed: boolean = await sendCommand(device, {lock: true, timer_switch: false, localTime: '18:30'}, {useAliases: true});
    const state = await getState(device);
    const locked: number | undefined = 'lock_switch' in state ? state.lock_switch : undefined;
    const program: number | undefined = 'p1_data1' in state ? state.p1_data1 : undefined;
    const aliasState = await getState(device, {useAliases: true});
    if ('lock_switch' in aliasState) {
        const aliasedLock: boolean | undefined = aliasState.lock;
        void aliasedLock;
    }
    if ('programs' in aliasState && aliasState.programs) {
        const firstProgram: number = aliasState.programs[0][0];
        void firstProgram;
    }

    const pilotePro = await connect({
        ip: '192.168.1.43',
        productKey: 'a77a929fcf0d4631bc4f669080376891'
    });
    const piloteProCommand: PiloteProCommand = {
        mode: 'eco',
        timer_switch: true,
        eco_temp: 160,
        derog_mode: 2,
        derog_time: 30,
        p1_data1: 0x55
    };
    const piloteProConfirmed: boolean = await sendCommand(pilotePro, piloteProCommand);
    const proAliasesConfirmed: boolean = await sendCommand(pilotePro, {derogation: 'presence', dayOfWeek: 4}, {useAliases: true});
    await pilotePro.destroy();

    void confirmed;
    void aliasesConfirmed;
    void aliases;
    void locked;
    void program;
    void piloteProConfirmed;
    void proAliasesConfirmed;
    await device.destroy();
}

void checkPublicTypes;
