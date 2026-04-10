import type { GnssId, Position, Velocity, FixType, Satellite, FixInfo } from '../types/gnss';

// --- UBX Constants ---

const SYNC_1 = 0xb5;
const SYNC_2 = 0x62;

// Message classes
export const UBX_NAV = 0x01;
export const UBX_ACK = 0x05;
export const UBX_CFG = 0x06;
export const UBX_MON = 0x0a;

// NAV message IDs
export const NAV_POSLLH = 0x02;
export const NAV_STATUS = 0x03;
export const NAV_SOL = 0x06;
export const NAV_PVT = 0x07;
export const NAV_VELNED = 0x12;
export const NAV_SVINFO = 0x30;
export const NAV_SAT = 0x35;

// MON message IDs
export const MON_VER = 0x04;

// ACK message IDs
export const ACK_NAK = 0x00;
export const ACK_ACK = 0x01;

// CFG message IDs
export const CFG_PRT = 0x00;
export const CFG_MSG = 0x01;
export const CFG_RATE = 0x08;
export const CFG_CFG = 0x09;
export const CFG_GNSS = 0x3e;

// --- Checksum ---

function computeChecksum(data: Uint8Array): [number, number] {
  let a = 0;
  let b = 0;
  for (let i = 0; i < data.length; i++) {
    a = (a + data[i]) & 0xff;
    b = (b + a) & 0xff;
  }
  return [a, b];
}

// --- GNSS ID mapping ---

const gnssIdMap: Record<number, GnssId> = {
  0: 'GPS',
  1: 'SBAS',
  2: 'Galileo',
  3: 'BeiDou',
  4: 'IMES',
  5: 'QZSS',
  6: 'GLONASS',
};

function toGnssId(id: number): GnssId {
  return gnssIdMap[id] ?? 'Unknown';
}

// --- Parsed UBX messages ---

export interface UbxNavPvt {
  type: 'NAV-PVT';
  iTOW: number;
  year: number;
  month: number;
  day: number;
  hour: number;
  min: number;
  sec: number;
  valid: { date: boolean; time: boolean; fullyResolved: boolean };
  tAcc: number;
  fixType: FixType;
  flags: { gnssFixOk: boolean; diffSoln: boolean };
  numSV: number;
  lon: number;
  lat: number;
  height: number; // mm
  hMSL: number; // mm
  hAcc: number; // mm
  vAcc: number; // mm
  velN: number; // mm/s
  velE: number; // mm/s
  velD: number; // mm/s
  gSpeed: number; // mm/s
  headMot: number; // deg * 1e-5
  sAcc: number; // mm/s
  headAcc: number; // deg * 1e-5
  pDOP: number; // * 0.01
}

export interface UbxNavSat {
  type: 'NAV-SAT';
  iTOW: number;
  numSvs: number;
  satellites: Array<{
    gnssId: GnssId;
    svId: number;
    cno: number; // dB-Hz
    elev: number; // deg
    azim: number; // deg
    prRes: number; // m * 0.1
    qualityInd: number;
    svUsed: boolean;
    health: number;
    diffCorr: boolean;
    orbitSource: number;
  }>;
}

export interface UbxNavStatus {
  type: 'NAV-STATUS';
  iTOW: number;
  gpsFix: FixType;
  flags: { gpsFixOk: boolean; diffSoln: boolean; wknSet: boolean; towSet: boolean };
  ttff: number; // ms
  msss: number; // ms since startup
}

export interface UbxNavPosllh {
  type: 'NAV-POSLLH';
  iTOW: number;
  lon: number;
  lat: number;
  height: number; // mm
  hMSL: number; // mm
  hAcc: number; // mm
  vAcc: number; // mm
}

export interface UbxNavVelned {
  type: 'NAV-VELNED';
  iTOW: number;
  velN: number; // cm/s
  velE: number; // cm/s
  velD: number; // cm/s
  speed: number; // cm/s
  gSpeed: number; // cm/s
  heading: number; // deg * 1e-5
  sAcc: number; // cm/s
  cAcc: number; // deg * 1e-5
}

export interface UbxNavSol {
  type: 'NAV-SOL';
  iTOW: number;
  fTOW: number; // ns
  week: number;
  gpsFix: FixType;
  flags: { gpsFixOk: boolean; diffSoln: boolean; wknSet: boolean; towSet: boolean };
  ecefX: number; // cm
  ecefY: number; // cm
  ecefZ: number; // cm
  pAcc: number; // cm
  ecefVX: number; // cm/s
  ecefVY: number; // cm/s
  ecefVZ: number; // cm/s
  sAcc: number; // cm/s
  pDOP: number;
  numSV: number;
}

export interface UbxNavSvinfo {
  type: 'NAV-SVINFO';
  iTOW: number;
  numCh: number;
  satellites: Array<{
    chn: number;
    svId: number;
    flags: number;
    quality: number;
    cno: number; // dB-Hz
    elev: number; // deg
    azim: number; // deg
    prRes: number; // cm
    svUsed: boolean;
    gnssId: GnssId;
  }>;
}

export interface UbxMonVer {
  type: 'MON-VER';
  swVersion: string;
  hwVersion: string;
  extensions: string[];
}

export interface UbxAck {
  type: 'ACK-ACK' | 'ACK-NAK';
  clsId: number;
  msgId: number;
}

export interface UbxRawFrame {
  type: 'RAW';
  messageClass: number;
  messageId: number;
  payload: Uint8Array;
}

export type UbxMessage =
  | UbxNavPvt | UbxNavSat | UbxNavSvinfo | UbxNavSol | UbxNavStatus | UbxNavPosllh | UbxNavVelned
  | UbxMonVer | UbxAck
  | UbxRawFrame;

// --- Packet decoders ---

function readI32(payload: Uint8Array, offset: number): number {
  const view = new DataView(payload.buffer, payload.byteOffset, payload.byteLength);
  return view.getInt32(offset, true);
}

function readU32(payload: Uint8Array, offset: number): number {
  const view = new DataView(payload.buffer, payload.byteOffset, payload.byteLength);
  return view.getUint32(offset, true);
}

function readI16(payload: Uint8Array, offset: number): number {
  const view = new DataView(payload.buffer, payload.byteOffset, payload.byteLength);
  return view.getInt16(offset, true);
}

function readU16(payload: Uint8Array, offset: number): number {
  const view = new DataView(payload.buffer, payload.byteOffset, payload.byteLength);
  return view.getUint16(offset, true);
}

function readI8(payload: Uint8Array, offset: number): number {
  return (payload[offset] << 24) >> 24; // sign-extend
}

function bitToBool(byte: number, bit: number): boolean {
  return ((byte >> bit) & 1) === 1;
}

function decodeFixType(val: number): FixType {
  switch (val) {
    case 0: return 'none';
    case 1: return 'dr';
    case 2: return '2d';
    case 3: return '3d';
    case 4: return 'combined';
    case 5: return 'rtk-fixed'; // time-only fix, map to something reasonable
    default: return 'none';
  }
}

function decodeNavPvt(payload: Uint8Array): UbxNavPvt {
  const flags = payload[21];
  return {
    type: 'NAV-PVT',
    iTOW: readU32(payload, 0),
    year: readU16(payload, 4),
    month: payload[6],
    day: payload[7],
    hour: payload[8],
    min: payload[9],
    sec: payload[10],
    valid: {
      date: bitToBool(payload[11], 0),
      time: bitToBool(payload[11], 1),
      fullyResolved: bitToBool(payload[11], 2),
    },
    tAcc: readU32(payload, 12),
    fixType: decodeFixType(payload[20]),
    flags: {
      gnssFixOk: bitToBool(flags, 0),
      diffSoln: bitToBool(flags, 1),
    },
    numSV: payload[23],
    lon: readI32(payload, 24) * 1e-7,
    lat: readI32(payload, 28) * 1e-7,
    height: readI32(payload, 32),
    hMSL: readI32(payload, 36),
    hAcc: readU32(payload, 40),
    vAcc: readU32(payload, 44),
    velN: readI32(payload, 48),
    velE: readI32(payload, 52),
    velD: readI32(payload, 56),
    gSpeed: readI32(payload, 60),
    headMot: readI32(payload, 64) * 1e-5,
    sAcc: readU32(payload, 68),
    headAcc: readU32(payload, 72) * 1e-5,
    pDOP: readU16(payload, 76) * 0.01,
  };
}

function decodeNavSat(payload: Uint8Array): UbxNavSat {
  const numSvs = payload[5];
  const satellites: UbxNavSat['satellites'] = [];

  for (let i = 0; i < numSvs; i++) {
    const offset = 8 + i * 12;
    if (offset + 12 > payload.length) break;

    const flags = readU32(payload, offset + 8);

    satellites.push({
      gnssId: toGnssId(payload[offset]),
      svId: payload[offset + 1],
      cno: payload[offset + 2],
      elev: readI8(payload, offset + 3),
      azim: readI16(payload, offset + 4),
      prRes: readI16(payload, offset + 6) * 0.1,
      qualityInd: flags & 0x07,
      svUsed: bitToBool(flags, 3),
      health: (flags >> 4) & 0x03,
      diffCorr: bitToBool(flags, 6),
      orbitSource: (flags >> 8) & 0x07,
    });
  }

  return {
    type: 'NAV-SAT',
    iTOW: readU32(payload, 0),
    numSvs,
    satellites,
  };
}

function decodeNavStatus(payload: Uint8Array): UbxNavStatus {
  const flags = payload[5];
  return {
    type: 'NAV-STATUS',
    iTOW: readU32(payload, 0),
    gpsFix: decodeFixType(payload[4]),
    flags: {
      gpsFixOk: bitToBool(flags, 0),
      diffSoln: bitToBool(flags, 1),
      wknSet: bitToBool(flags, 2),
      towSet: bitToBool(flags, 3),
    },
    ttff: readU32(payload, 8),
    msss: readU32(payload, 12),
  };
}

function decodeNavPosllh(payload: Uint8Array): UbxNavPosllh {
  return {
    type: 'NAV-POSLLH',
    iTOW: readU32(payload, 0),
    lon: readI32(payload, 4) * 1e-7,
    lat: readI32(payload, 8) * 1e-7,
    height: readI32(payload, 12),
    hMSL: readI32(payload, 16),
    hAcc: readU32(payload, 20),
    vAcc: readU32(payload, 24),
  };
}

function decodeNavVelned(payload: Uint8Array): UbxNavVelned {
  return {
    type: 'NAV-VELNED',
    iTOW: readU32(payload, 0),
    velN: readI32(payload, 4),
    velE: readI32(payload, 8),
    velD: readI32(payload, 12),
    speed: readU32(payload, 16),
    gSpeed: readU32(payload, 20),
    heading: readI32(payload, 24) * 1e-5,
    sAcc: readU32(payload, 28),
    cAcc: readU32(payload, 32) * 1e-5,
  };
}

function decodeNavSol(payload: Uint8Array): UbxNavSol {
  const flags = payload[11];
  return {
    type: 'NAV-SOL',
    iTOW: readU32(payload, 0),
    fTOW: readI32(payload, 4),
    week: readI16(payload, 8),
    gpsFix: decodeFixType(payload[10]),
    flags: {
      gpsFixOk: bitToBool(flags, 0),
      diffSoln: bitToBool(flags, 1),
      wknSet: bitToBool(flags, 2),
      towSet: bitToBool(flags, 3),
    },
    ecefX: readI32(payload, 12),
    ecefY: readI32(payload, 16),
    ecefZ: readI32(payload, 20),
    pAcc: readU32(payload, 24),
    ecefVX: readI32(payload, 28),
    ecefVY: readI32(payload, 32),
    ecefVZ: readI32(payload, 36),
    sAcc: readU32(payload, 40),
    pDOP: readU16(payload, 44) * 0.01,
    numSV: payload[47],
  };
}

// NAV-SVINFO: u-blox 6/7 satellite info (replaced by NAV-SAT in u-blox 8+)
function svIdToGnss(svId: number): GnssId {
  if (svId >= 1 && svId <= 32) return 'GPS';
  if (svId >= 120 && svId <= 158) return 'SBAS';
  if (svId >= 211 && svId <= 246) return 'Galileo';
  if (svId >= 159 && svId <= 163) return 'BeiDou';
  if (svId >= 33 && svId <= 64) return 'BeiDou';
  if (svId >= 193 && svId <= 197) return 'QZSS';
  if ((svId >= 65 && svId <= 96) || svId === 255) return 'GLONASS';
  return 'Unknown';
}

function decodeNavSvinfo(payload: Uint8Array): UbxNavSvinfo {
  const numCh = payload[4];
  const satellites: UbxNavSvinfo['satellites'] = [];

  for (let i = 0; i < numCh; i++) {
    const offset = 8 + i * 12;
    if (offset + 12 > payload.length) break;

    const flags = payload[offset + 2];
    const svId = payload[offset + 1];

    satellites.push({
      chn: payload[offset],
      svId,
      flags,
      quality: payload[offset + 3],
      cno: payload[offset + 4],
      elev: readI8(payload, offset + 5),
      azim: readI16(payload, offset + 6),
      prRes: readI32(payload, offset + 8),
      svUsed: bitToBool(flags, 0),
      gnssId: svIdToGnss(svId),
    });
  }

  return {
    type: 'NAV-SVINFO',
    iTOW: readU32(payload, 0),
    numCh,
    satellites,
  };
}

function decodeMonVer(payload: Uint8Array): UbxMonVer {
  const decoder = new TextDecoder();
  const swVersion = decoder.decode(payload.slice(0, 30)).replace(/\0+$/, '');
  const hwVersion = decoder.decode(payload.slice(30, 40)).replace(/\0+$/, '');
  const extensions: string[] = [];
  for (let i = 40; i + 30 <= payload.length; i += 30) {
    const ext = decoder.decode(payload.slice(i, i + 30)).replace(/\0+$/, '');
    if (ext) extensions.push(ext);
  }
  return { type: 'MON-VER', swVersion, hwVersion, extensions };
}

function decodeAck(msgId: number, payload: Uint8Array): UbxAck {
  return {
    type: msgId === ACK_ACK ? 'ACK-ACK' : 'ACK-NAK',
    clsId: payload[0],
    msgId: payload[1],
  };
}

function decodePacket(msgClass: number, msgId: number, payload: Uint8Array): UbxMessage {
  if (msgClass === UBX_NAV) {
    switch (msgId) {
      case NAV_PVT: return decodeNavPvt(payload);
      case NAV_SOL: return decodeNavSol(payload);
      case NAV_SAT: return decodeNavSat(payload);
      case NAV_SVINFO: return decodeNavSvinfo(payload);
      case NAV_STATUS: return decodeNavStatus(payload);
      case NAV_POSLLH: return decodeNavPosllh(payload);
      case NAV_VELNED: return decodeNavVelned(payload);
    }
  }
  if (msgClass === UBX_MON && msgId === MON_VER) {
    return decodeMonVer(payload);
  }
  if (msgClass === UBX_ACK) {
    return decodeAck(msgId, payload);
  }
  return { type: 'RAW', messageClass: msgClass, messageId: msgId, payload };
}

// --- State machine frame parser ---

const S_SYNC_1 = 0;
const S_SYNC_2 = 1;
const S_CLASS = 2;
const S_ID = 3;
const S_LENGTH_LO = 4;
const S_LENGTH_HI = 5;
const S_PAYLOAD = 6;
const S_CHECKSUM_A = 7;
const S_CHECKSUM_B = 8;
type State = number;

export class UbxParser {
  private state: State = S_SYNC_1;
  private msgClass = 0;
  private msgId = 0;
  private payloadLength = 0;
  private payloadIndex = 0;
  private payload: Uint8Array = new Uint8Array(0);
  private ckA = 0;
  private ckB = 0;

  feed(data: Uint8Array): UbxMessage[] {
    const messages: UbxMessage[] = [];

    for (let i = 0; i < data.length; i++) {
      const byte = data[i];

      switch (this.state) {
        case S_SYNC_1:
          if (byte === SYNC_1) this.state = S_SYNC_2;
          break;

        case S_SYNC_2:
          if (byte === SYNC_2) {
            this.state = S_CLASS;
          } else {
            this.state = S_SYNC_1;
          }
          break;

        case S_CLASS:
          this.msgClass = byte;
          this.state = S_ID;
          break;

        case S_ID:
          this.msgId = byte;
          this.state = S_LENGTH_LO;
          break;

        case S_LENGTH_LO:
          this.payloadLength = byte;
          this.state = S_LENGTH_HI;
          break;

        case S_LENGTH_HI:
          this.payloadLength |= byte << 8;
          this.payloadIndex = 0;
          if (this.payloadLength > 0) {
            this.payload = new Uint8Array(this.payloadLength);
            this.state = S_PAYLOAD;
          } else {
            this.payload = new Uint8Array(0);
            this.state = S_CHECKSUM_A;
          }
          break;

        case S_PAYLOAD:
          this.payload[this.payloadIndex++] = byte;
          if (this.payloadIndex >= this.payloadLength) {
            this.state = S_CHECKSUM_A;
          }
          break;

        case S_CHECKSUM_A:
          this.ckA = byte;
          this.state = S_CHECKSUM_B;
          break;

        case S_CHECKSUM_B: {
          this.ckB = byte;
          // Build the data to checksum: class, id, length (LE), payload
          const checksumData = new Uint8Array(4 + this.payloadLength);
          checksumData[0] = this.msgClass;
          checksumData[1] = this.msgId;
          checksumData[2] = this.payloadLength & 0xff;
          checksumData[3] = (this.payloadLength >> 8) & 0xff;
          checksumData.set(this.payload, 4);

          const [expectedA, expectedB] = computeChecksum(checksumData);
          if (this.ckA === expectedA && this.ckB === expectedB) {
            messages.push(decodePacket(this.msgClass, this.msgId, this.payload));
          }
          this.state = S_SYNC_1;
          break;
        }
      }
    }

    return messages;
  }

  reset(): void {
    this.state = S_SYNC_1;
  }
}

// --- Helpers for converting UBX messages to GNSS state ---

export function pvtToPosition(pvt: UbxNavPvt): Position {
  return {
    lat: pvt.lat,
    lon: pvt.lon,
    altMSL: pvt.hMSL / 1000,
    altEllipsoid: pvt.height / 1000,
  };
}

export function pvtToVelocity(pvt: UbxNavPvt): Velocity {
  return {
    groundSpeed: pvt.gSpeed / 1000,
    course: pvt.headMot,
    verticalSpeed: -pvt.velD / 1000, // velD is down, we want up
  };
}

export function pvtToFix(pvt: UbxNavPvt): FixInfo {
  let fixType = pvt.fixType;
  if (pvt.flags.diffSoln && fixType === '3d') fixType = 'dgps';
  return {
    type: pvt.flags.gnssFixOk ? fixType : 'none',
    hdop: null, // PVT only has pDOP
    vdop: null,
    pdop: pvt.pDOP,
    numSatsUsed: pvt.numSV,
    accuracy: pvt.hAcc / 1000, // mm → m
  };
}

export function pvtToTime(pvt: UbxNavPvt): Date | null {
  if (!pvt.valid.date || !pvt.valid.time) return null;
  return new Date(Date.UTC(pvt.year, pvt.month - 1, pvt.day, pvt.hour, pvt.min, pvt.sec));
}

export function navSatToSatellites(msg: UbxNavSat): Satellite[] {
  return msg.satellites.map((s) => ({
    gnssId: s.gnssId,
    svId: s.svId,
    elevation: s.elev,
    azimuth: s.azim,
    snr: s.cno > 0 ? s.cno : null,
    used: s.svUsed,
  }));
}

export function navSvinfoToSatellites(msg: UbxNavSvinfo): Satellite[] {
  return msg.satellites.map((s) => ({
    gnssId: s.gnssId,
    svId: s.svId,
    elevation: s.elev,
    azimuth: s.azim,
    snr: s.cno > 0 ? s.cno : null,
    used: s.svUsed,
  }));
}

// --- Build UBX command frames ---

export function buildUbxMessage(msgClass: number, msgId: number, payload: Uint8Array = new Uint8Array(0)): Uint8Array {
  const frame = new Uint8Array(8 + payload.length);
  frame[0] = SYNC_1;
  frame[1] = SYNC_2;
  frame[2] = msgClass;
  frame[3] = msgId;
  frame[4] = payload.length & 0xff;
  frame[5] = (payload.length >> 8) & 0xff;
  frame.set(payload, 6);

  const checksumData = frame.slice(2, 6 + payload.length);
  const [ckA, ckB] = computeChecksum(checksumData);
  frame[6 + payload.length] = ckA;
  frame[7 + payload.length] = ckB;

  return frame;
}

/** Poll a message (send empty payload with class+id to request a response) */
export function buildUbxPoll(msgClass: number, msgId: number): Uint8Array {
  return buildUbxMessage(msgClass, msgId);
}

/** CFG-RATE: set measurement rate in ms (e.g. 1000 = 1Hz, 200 = 5Hz) */
export function buildCfgRate(measRateMs: number, navRate = 1, timeRef = 1): Uint8Array {
  const payload = new Uint8Array(6);
  const view = new DataView(payload.buffer);
  view.setUint16(0, measRateMs, true);
  view.setUint16(2, navRate, true);
  view.setUint16(4, timeRef, true); // 0=UTC, 1=GPS
  return buildUbxMessage(UBX_CFG, CFG_RATE, payload);
}

/**
 * CFG-PRT: configure UART1 port
 * protocolMask: bit0=UBX, bit1=NMEA
 */
export function buildCfgPrt(
  baudRate: number,
  inProtoMask = 0x03,  // UBX + NMEA
  outProtoMask = 0x03, // UBX + NMEA
): Uint8Array {
  const payload = new Uint8Array(20);
  const view = new DataView(payload.buffer);
  payload[0] = 1; // portId = UART1
  payload[1] = 0; // reserved
  view.setUint16(2, 0, true); // txReady
  view.setUint32(4, 0x000008d0, true); // mode: 8N1
  view.setUint32(8, baudRate, true);
  view.setUint16(12, inProtoMask, true);
  view.setUint16(14, outProtoMask, true);
  view.setUint16(16, 0, true); // flags
  view.setUint16(18, 0, true); // reserved
  return buildUbxMessage(UBX_CFG, CFG_PRT, payload);
}

/** CFG-MSG: enable/disable a message on UART1 (rate = messages per nav cycle, 0 = off) */
export function buildCfgMsg(msgClass: number, msgId: number, rateUart1: number): Uint8Array {
  const payload = new Uint8Array(8);
  payload[0] = msgClass;
  payload[1] = msgId;
  // payload[2]=I2C, [3]=UART1, [4]=UART2, [5]=USB, [6]=SPI, [7]=reserved
  payload[3] = rateUart1; // UART1
  payload[5] = rateUart1; // USB (also useful when connected via USB)
  return buildUbxMessage(UBX_CFG, CFG_MSG, payload);
}

/** CFG-CFG: save current config to flash/BBR */
export function buildCfgSave(): Uint8Array {
  const payload = new Uint8Array(13);
  const view = new DataView(payload.buffer);
  view.setUint32(0, 0, true);          // clearMask
  view.setUint32(4, 0x0000ffff, true);  // saveMask (all)
  view.setUint32(8, 0, true);          // loadMask
  payload[12] = 0x17;                   // deviceMask: BBR + Flash + EEPROM + SPI
  return buildUbxMessage(UBX_CFG, CFG_CFG, payload);
}
