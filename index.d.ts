import {EventEmitter} from 'events';

export type PiloteMode = 'cft' | 'eco' | 'fro' | 'stop' | 'cft1' | 'cft2';
export type PiloteProgramField = `p${1 | 2 | 3 | 4 | 5 | 6 | 7}_data${1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12}`;

/** Values shared by supported products when an alias is available. */
export type Derogation = 'none' | 'boost' | 'vacation' | 'presence';
export type DayOfWeek = 1 | 2 | 3 | 4 | 5 | 6 | 7;
export type ProgramDay = [number, number, number, number, number, number, number, number, number, number, number, number];
export type WeeklyPrograms = [ProgramDay, ProgramDay, ProgramDay, ProgramDay, ProgramDay, ProgramDay, ProgramDay];
export interface StateAliases {
    lock?: boolean;
    timer_switch?: boolean;
    programs?: WeeklyPrograms;
    derogation?: Derogation;
    derogationTime?: number;
    /** Device-local time in 24-hour HH:MM format, without a date or timezone. */
    localTime?: string;
    /** Day number reported by the device, from 1 to 7. */
    dayOfWeek?: DayOfWeek;
    /** Temperatures in degrees Celsius, with 0.1 °C precision. */
    comfortTemp?: number;
    eco_temp?: number;
    /** Read-only room temperature in degrees Celsius. */
    cur_temp?: number;
    /** Signed sensor calibration offset in degrees Celsius. */
    compensation?: number;
}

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

export type PiloteState = Record<PiloteProgramField, number> & {
    mode: PiloteMode | undefined;
    derog_mode: number;
    derog_time: number;
    lock_switch: number;
    time_week: number;
    time_hour: number;
    timer_switch: number;
};

/** Glow state fields decoded so far; the other datapoints are not yet mapped. */
export interface GlowShineState extends Record<PiloteProgramField, number> {
    mode: 'cft' | 'eco' | 'fro' | 'stop';
    on_off: 0 | 1;
    cft_tempL: number;
    cft_tempH: number;
    eco_tempL: number;
    eco_tempH: number;
    cur_tempL: number;
    cur_tempH: number;
    cur_mode: number;
    LOCK_C: number;
    com_temp: number;
    derog_mode: number;
    derog_time: number;
}

export type GlowShineAliasedState = Omit<GlowShineState, 'LOCK_C' | 'derog_mode' | 'derog_time' | 'cft_tempL' | 'cft_tempH' | 'eco_tempL' | 'eco_tempH' | 'cur_tempL' | 'cur_tempH' | PiloteProgramField> &
    Partial<Pick<GlowShineState, 'LOCK_C' | 'derog_mode' | 'derog_time' | 'cft_tempL' | 'cft_tempH' | 'eco_tempL' | 'eco_tempH' | 'cur_tempL' | 'cur_tempH' | PiloteProgramField>> &
    Pick<StateAliases, 'lock_switch' | 'timer_switch' | 'programs' | 'derogation' | 'derogationTime' | 'comfortTemp' | 'eco_temp' | 'cur_temp'>;

export type PiloteProState = PiloteState & {
    cur_mode: PiloteMode | undefined;
    time_min: number;
    boost_switch: number;
    boost_time: number;
    data1: number;
    data2: number;
    com_temp: number;
    window_switch: number;
    cft_temp: number;
    eco_temp: number;
    cur_humi: number;
    cur_temp: number;
};

/** Aliases replace their datapoints only when their value is recognised. */
export type PiloteAliasedState = Omit<PiloteState, 'lock_switch' | 'derog_mode' | 'derog_time' | 'timer_switch' | 'time_hour' | 'time_week' | PiloteProgramField> &
    Partial<Pick<PiloteState, 'lock_switch' | 'derog_mode' | 'derog_time' | 'timer_switch' | 'time_hour' | 'time_week' | PiloteProgramField>> &
    Pick<StateAliases, 'lock_switch' | 'derogation' | 'derogationTime' | 'timer_switch' | 'programs' | 'localTime' | 'dayOfWeek'>;

export type PiloteProAliasedState = Omit<PiloteProState, 'lock_switch' | 'derog_mode' | 'derog_time' | 'timer_switch' | 'time_hour' | 'time_week' | 'cft_temp' | 'eco_temp' | 'cur_temp' | 'com_temp' | PiloteProgramField> &
    Partial<Pick<PiloteProState, 'lock_switch' | 'derog_mode' | 'derog_time' | 'timer_switch' | 'time_hour' | 'time_week' | 'cft_temp' | 'eco_temp' | 'cur_temp' | 'com_temp' | PiloteProgramField>> &
    Pick<StateAliases, 'lock_switch' | 'derogation' | 'derogationTime' | 'timer_switch' | 'programs' | 'localTime' | 'dayOfWeek' | 'comfortTemp' | 'eco_temp' | 'cur_temp' | 'compensation'>;

export interface GetStateOptions {
    /** Apply the aliases available for the product; defaults to false. */
    useAliases?: boolean;
}

export type PiloteProCommand = {
    lock_switch?: boolean;
    derog_mode?: 0 | 1 | 2 | 3;
    derog_time?: number;
    mode?: PiloteMode;
    timer_switch?: boolean;
    time_week?: number;
    // time_hour?: number; // Writing is disabled until the Pro encoding is verified.
    /** Sensor calibration: 0 = -5 °C, 50 = neutral, 100 = +5 °C. */
    com_temp?: number;
    cft_temp?: number;
    eco_temp?: number;
} & Partial<Record<PiloteProgramField, number>>;

export type PiloteCommand = {
    mode?: PiloteMode;
    lock_switch?: boolean;
    timer_switch?: boolean;
    derog_mode?: 0 | 1 | 2;
    derog_time?: number;
    time_week?: number;
    time_hour?: number;
} & Partial<Record<PiloteProgramField, number>>;

/** Datapoints currently supported for Glow and Shine commands. */
export type GlowShineCommand = Partial<Record<PiloteProgramField, number>> & {
    on_off?: 0 | 1 | boolean;
    LOCK_C?: 0 | 1 | boolean;
    mode?: 'cft' | 'eco' | 'fro' | 'stop';
    derog_mode?: number;
    derog_time?: number;
    cft_tempL?: number;
    cft_tempH?: number;
    eco_tempL?: number;
    eco_tempH?: number;
    com_temp?: number;
};

export type WritableCommandAliases = Pick<StateAliases, 'lock_switch' | 'timer_switch' | 'programs' | 'derogation' | 'derogationTime' | 'localTime' | 'dayOfWeek'>;
export type PiloteCommandAliases = PiloteCommand & WritableCommandAliases;
export type PiloteProCommandAliases = PiloteProCommand & Omit<WritableCommandAliases, 'localTime'> &
    Pick<StateAliases, 'comfortTemp' | 'eco_temp' | 'compensation'>;
export type GlowShineCommandAliases = GlowShineCommand & Pick<StateAliases, 'lock_switch' | 'timer_switch' | 'programs' | 'derogation' | 'derogationTime' | 'comfortTemp' | 'eco_temp'>;

export interface SendCommandOptions {
    responseTimeout?: number;
    useAliases?: boolean;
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
    on(event: 'stateReport', listener: (response: RawStateResponse) => void): this;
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
}

export class PiloteProCodec {
    static decodeState(payload: Buffer): PiloteProState;
    static encodeControl(update: PiloteProCommand): Buffer;
    static createControlRequest(sequence: number, update: PiloteProCommand): Buffer;
    static isControlApplied(state: PiloteProState, update: PiloteProCommand): boolean;
}

export function discover(options?: DiscoveryOptions): Promise<DiscoveredDevice[]>;
export function connect(ip: string, options?: DeviceOptions): Promise<GizwitsLanDevice>;
export function connect(options: DeviceOptions & {ip: string}): Promise<GizwitsLanDevice>;
export function getState(device: GizwitsLanDevice, options: {useAliases: true}): Promise<PiloteAliasedState | PiloteProAliasedState | GlowShineAliasedState>;
export function getState(device: GizwitsLanDevice, options?: {useAliases?: false}): Promise<PiloteState | PiloteProState | GlowShineState>;
export function getState(device: GizwitsLanDevice, options: GetStateOptions): Promise<PiloteState | PiloteProState | PiloteAliasedState | PiloteProAliasedState | GlowShineState | GlowShineAliasedState>;
/** Listen for spontaneous state reports. Returns an idempotent unsubscribe function. */
export function subscribe(device: GizwitsLanDevice, callback: (state: PiloteState | PiloteProState | GlowShineState) => void, options?: {useAliases?: false}): () => void;
export function subscribe(device: GizwitsLanDevice, callback: (state: PiloteAliasedState | PiloteProAliasedState | GlowShineAliasedState) => void, options: {useAliases: true}): () => void;
export function subscribe(device: GizwitsLanDevice, callback: (state: PiloteState | PiloteProState | PiloteAliasedState | PiloteProAliasedState | GlowShineState | GlowShineAliasedState) => void, options: GetStateOptions): () => void;
export function sendCommand(device: GizwitsLanDevice, command: PiloteCommand, options?: SendCommandOptions): Promise<boolean>;
export function sendCommand(device: GizwitsLanDevice, command: PiloteProCommand, options?: SendCommandOptions): Promise<boolean>;
export function sendCommand(device: GizwitsLanDevice, command: GlowShineCommand, options?: SendCommandOptions): Promise<boolean>;
export function sendCommand(device: GizwitsLanDevice, command: PiloteCommandAliases | PiloteProCommandAliases | GlowShineCommandAliases, options: SendCommandOptions & {useAliases: true}): Promise<boolean>;
