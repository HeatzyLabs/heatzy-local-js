import {EventEmitter} from 'events';

export type PiloteMode = 'cft' | 'eco' | 'fro' | 'stop' | 'cft1' | 'cft2';
export type PiloteProgramMode = 'cft' | 'eco' | 'fro' | 'stop';
export type PiloteProgramField = `p${1 | 2 | 3 | 4 | 5 | 6 | 7}_data${1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12}`;

export interface DiscoveryOptions {
    listenAddress?: string;
    broadcastAddresses?: string[];
    timeout?: number;
}

export interface DeviceOptions {
    ip?: string;
    port?: number;
    devicePasscode?: string | Buffer;
    autoReconnect?: boolean;
    reconnectDelay?: number;
    responseTimeout?: number;
    pingInterval?: number;
    /** Gizwits product key; selects its validated Heatzy codec. */
    productKey?: string;
}

export interface DiscoveredDevice {
    ip: string;
    id: string;
    data1: string;
    data2: string;
    data3: string;
    apiServer: string;
    version: string;
    data4: string;
    product: KnownProduct | null;
}

export interface KnownProduct {
    key: string;
    name: string;
    status: 'supported' | 'known';
}

export interface RawStateResponse {
    payload: Buffer;
}

export interface PiloteState {
    action: number | null;
    raw: Buffer;
    mode: PiloteMode | undefined;
    programs: PiloteProgramMode[][][];
    derogMode: number;
    derogTime: number;
    lock: boolean;
    timeWeek: number;
    timeHour: number;
    timeMinute: number;
    timer: boolean;
}

export interface PiloteProState {
    action: number | null;
    raw: Buffer;
    mode: PiloteMode | undefined;
    programs: PiloteProgramMode[][][];
    derogMode: number;
    derogTime: number;
    lock: boolean;
    timeWeek: number;
    timeHour: number;
    timeMinute: number;
    timer: boolean;
    boost: boolean;
    boostTime: number;
    data1: number;
    data2: number;
    calibration: number;
    windowDetection: boolean;
    comfortTemperature: number;
    temperatureStep: number;
    ecoTemperature: number;
    activeStatus: number;
    humidity: number;
    currentTemperature: number;
}

export type PiloteProCommand = {
    lock?: boolean;
    lock_switch?: boolean;
    derog_mode?: 0 | 1 | 2 | 3;
    derog_time?: number;
    mode?: PiloteMode;
    timer?: boolean;
    timer_switch?: boolean;
    /** Sensor calibration: 0 = -5 °C, 50 = neutral, 100 = +5 °C. */
    com_temp?: number;
    cft_temp?: number;
    eco_temp?: number;
} & Partial<Record<PiloteProgramField, number>>;

export type PiloteCommand = {
    mode?: PiloteMode;
    lock?: boolean;
    lock_switch?: boolean;
    timer?: boolean;
    timer_switch?: boolean;
    derog_mode?: 0 | 1 | 2;
    derog_time?: number;
    time_week?: number;
    time_hour?: number;
    time_min?: number;
} & Partial<Record<PiloteProgramField, number>>;

export interface SendCommandOptions {
    responseTimeout?: number;
}

export class GizwitsLanDevice extends EventEmitter {
    constructor(ip: string, options?: DeviceOptions);
    constructor(options: DeviceOptions & {ip: string});
    connect(): Promise<boolean>;
    isConnected(): boolean;
    close(reconnect?: boolean): Promise<boolean>;
    destroy(): Promise<boolean>;
    getPasscode(): Promise<Buffer>;
    login(passcode?: string | Buffer): Promise<boolean>;
    readState(): Promise<RawStateResponse>;
    retrieveData(): Promise<RawStateResponse>;
    sendP0Frame(frame: Buffer): Promise<boolean>;
    on(event: 'data', listener: (response: RawStateResponse) => void): this;
    on(event: 'connected' | 'disconnected', listener: () => void): this;
    on(event: 'error', listener: (error: Error) => void): this;
}

export class GizwitsLanDiscovery extends EventEmitter {
    constructor(options?: Pick<DiscoveryOptions, 'listenAddress'>);
    discover(): Promise<boolean>;
    stop(): Promise<boolean>;
    on(event: 'device', listener: (device: DiscoveredDevice) => void): this;
    on(event: 'error', listener: (error: Error) => void): this;
}

export class PiloteSocC3Codec {
    static decodeState(payload: Buffer): PiloteState;
    static encodeControl(update: PiloteCommand): Buffer;
    static createControlRequest(sequence: number, update: PiloteCommand): Buffer;
    static isControlApplied(state: PiloteState, update: PiloteCommand): boolean;
    static decodeProgramByte(value: number): PiloteProgramMode[];
    static encodeProgramByte(modes: PiloteProgramMode[]): number;
}

export class PiloteProCodec {
    static decodeState(payload: Buffer): PiloteProState;
    static encodeControl(update: PiloteProCommand): Buffer;
    static createControlRequest(sequence: number, update: PiloteProCommand): Buffer;
    static isControlApplied(state: PiloteProState, update: PiloteProCommand): boolean;
    static decodeProgramByte(value: number): PiloteProgramMode[];
}

export function discover(options?: DiscoveryOptions): Promise<DiscoveredDevice[]>;
export function connect(ip: string, options?: DeviceOptions): Promise<GizwitsLanDevice>;
export function connect(options: DeviceOptions & {ip: string}): Promise<GizwitsLanDevice>;
export function getState(device: GizwitsLanDevice): Promise<PiloteState | PiloteProState>;
export function sendCommand(device: GizwitsLanDevice, command: PiloteCommand, options?: SendCommandOptions): Promise<boolean>;
export function sendCommand(device: GizwitsLanDevice, command: PiloteProCommand, options?: SendCommandOptions): Promise<boolean>;
