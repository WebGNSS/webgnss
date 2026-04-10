import type { GnssId, Position, Satellite, FixType } from '../types/gnss';

// --- Talker ID to constellation mapping ---

const talkerToGnss: Record<string, GnssId> = {
  GP: 'GPS',
  GL: 'GLONASS',
  GA: 'Galileo',
  GB: 'BeiDou',
  BD: 'BeiDou',
  GQ: 'QZSS',
  QZ: 'QZSS',
  GI: 'IMES',
  GN: 'GPS', // multi-constellation, default to GPS
};

function gnssFromTalker(talker: string): GnssId {
  return talkerToGnss[talker] ?? 'Unknown';
}

// Map PRN ranges to constellation when talker is GN or GP
function gnssFromPrn(prn: number): GnssId {
  if (prn >= 1 && prn <= 32) return 'GPS';
  if (prn >= 33 && prn <= 64) return 'SBAS';
  if (prn >= 65 && prn <= 96) return 'GLONASS';
  if (prn >= 120 && prn <= 158) return 'SBAS';
  if (prn >= 159 && prn <= 163) return 'QZSS'; // some receivers
  if (prn >= 173 && prn <= 182) return 'IMES';
  if (prn >= 193 && prn <= 202) return 'QZSS';
  if (prn >= 201 && prn <= 264) return 'BeiDou';
  if (prn >= 301 && prn <= 336) return 'Galileo';
  if (prn >= 401 && prn <= 437) return 'BeiDou';
  return 'Unknown';
}

// --- Checksum validation ---

export function validateChecksum(sentence: string): boolean {
  const asterisk = sentence.indexOf('*');
  if (asterisk === -1 || sentence[0] !== '$') return false;
  const body = sentence.slice(1, asterisk);
  const expected = sentence.slice(asterisk + 1, asterisk + 3).toUpperCase();
  let xor = 0;
  for (let i = 0; i < body.length; i++) {
    xor ^= body.charCodeAt(i);
  }
  const computed = xor.toString(16).toUpperCase().padStart(2, '0');
  return computed === expected;
}

// --- Coordinate parsing ---

function parseLatLon(raw: string, dir: string, isLon: boolean): number | null {
  if (!raw || !dir) return null;
  const degLen = isLon ? 3 : 2;
  const deg = parseInt(raw.slice(0, degLen), 10);
  const min = parseFloat(raw.slice(degLen));
  if (isNaN(deg) || isNaN(min)) return null;
  let val = deg + min / 60;
  if (dir === 'S' || dir === 'W') val = -val;
  return val;
}

function parseFloat_(s: string): number | null {
  if (!s) return null;
  const v = parseFloat(s);
  return isNaN(v) ? null : v;
}

function parseInt_(s: string): number | null {
  if (!s) return null;
  const v = parseInt(s, 10);
  return isNaN(v) ? null : v;
}

function parseTime(hhmmss: string): { hours: number; minutes: number; seconds: number } | null {
  if (!hhmmss || hhmmss.length < 6) return null;
  const hours = parseInt(hhmmss.slice(0, 2), 10);
  const minutes = parseInt(hhmmss.slice(2, 4), 10);
  const seconds = parseFloat(hhmmss.slice(4));
  if (isNaN(hours) || isNaN(minutes) || isNaN(seconds)) return null;
  return { hours, minutes, seconds };
}

function parseDate(ddmmyy: string): { day: number; month: number; year: number } | null {
  if (!ddmmyy || ddmmyy.length < 6) return null;
  const day = parseInt(ddmmyy.slice(0, 2), 10);
  const month = parseInt(ddmmyy.slice(2, 4), 10);
  const year = 2000 + parseInt(ddmmyy.slice(4, 6), 10);
  if (isNaN(day) || isNaN(month) || isNaN(year)) return null;
  return { day, month, year };
}

// --- Parsed message types ---

export interface GGAMessage {
  type: 'GGA';
  talker: string;
  time: { hours: number; minutes: number; seconds: number } | null;
  position: Position | null;
  fixQuality: number;
  numSats: number;
  hdop: number | null;
}

export interface RMCMessage {
  type: 'RMC';
  talker: string;
  time: { hours: number; minutes: number; seconds: number } | null;
  date: { day: number; month: number; year: number } | null;
  valid: boolean;
  position: Position | null;
  speedKnots: number | null;
  course: number | null;
}

export interface GSAMessage {
  type: 'GSA';
  talker: string;
  fixMode: number; // 1=no fix, 2=2D, 3=3D
  satellitePrns: number[];
  pdop: number | null;
  hdop: number | null;
  vdop: number | null;
  systemId: number | null; // NMEA 4.10+
}

export interface GSVSatellite {
  prn: number;
  elevation: number | null;
  azimuth: number | null;
  snr: number | null;
}

export interface GSVMessage {
  type: 'GSV';
  talker: string;
  totalMessages: number;
  messageNumber: number;
  totalSats: number;
  satellites: GSVSatellite[];
  signalId: number | null; // NMEA 4.10+
}

export interface VTGMessage {
  type: 'VTG';
  talker: string;
  courseTrue: number | null;
  courseMagnetic: number | null;
  speedKnots: number | null;
  speedKmh: number | null;
}

export interface GLLMessage {
  type: 'GLL';
  talker: string;
  position: Position | null;
  time: { hours: number; minutes: number; seconds: number } | null;
  valid: boolean;
}

export type NMEAMessage = GGAMessage | RMCMessage | GSAMessage | GSVMessage | VTGMessage | GLLMessage;

// --- Sentence parsers ---

function parseGGA(talker: string, fields: string[]): GGAMessage {
  const lat = parseLatLon(fields[1], fields[2], false);
  const lon = parseLatLon(fields[3], fields[4], true);
  const alt = parseFloat_(fields[8]);
  const geoidSep = parseFloat_(fields[10]);

  return {
    type: 'GGA',
    talker,
    time: parseTime(fields[0]),
    position: lat != null && lon != null ? {
      lat,
      lon,
      altMSL: alt,
      altEllipsoid: alt != null && geoidSep != null ? alt + geoidSep : null,
    } : null,
    fixQuality: parseInt_(fields[5]) ?? 0,
    numSats: parseInt_(fields[6]) ?? 0,
    hdop: parseFloat_(fields[7]),
  };
}

function parseRMC(talker: string, fields: string[]): RMCMessage {
  const lat = parseLatLon(fields[2], fields[3], false);
  const lon = parseLatLon(fields[4], fields[5], true);

  return {
    type: 'RMC',
    talker,
    time: parseTime(fields[0]),
    valid: fields[1] === 'A',
    position: lat != null && lon != null ? { lat, lon, altMSL: null, altEllipsoid: null } : null,
    speedKnots: parseFloat_(fields[6]),
    course: parseFloat_(fields[7]),
    date: parseDate(fields[8]),
  };
}

function parseGSA(talker: string, fields: string[]): GSAMessage {
  const prns: number[] = [];
  for (let i = 2; i < 14; i++) {
    const prn = parseInt_(fields[i]);
    if (prn != null) prns.push(prn);
  }

  return {
    type: 'GSA',
    talker,
    fixMode: parseInt_(fields[1]) ?? 1,
    satellitePrns: prns,
    pdop: parseFloat_(fields[14]),
    hdop: parseFloat_(fields[15]),
    vdop: parseFloat_(fields[16]),
    systemId: fields[17] != null ? parseInt_(fields[17]) : null,
  };
}

function parseGSV(talker: string, fields: string[]): GSVMessage {
  const sats: GSVSatellite[] = [];
  // Each satellite takes 4 fields, starting at index 3
  for (let i = 3; i + 3 < fields.length; i += 4) {
    const prn = parseInt_(fields[i]);
    if (prn == null) continue;
    sats.push({
      prn,
      elevation: parseInt_(fields[i + 1]),
      azimuth: parseInt_(fields[i + 2]),
      snr: parseInt_(fields[i + 3]),
    });
  }

  // Last field might be signal ID (NMEA 4.10+)
  const lastField = fields[fields.length - 1];
  const signalId = fields.length > 3 + Math.ceil((parseInt_(fields[2]) ?? 0) / 1) * 4
    ? parseInt_(lastField) : null;

  return {
    type: 'GSV',
    talker,
    totalMessages: parseInt_(fields[0]) ?? 1,
    messageNumber: parseInt_(fields[1]) ?? 1,
    totalSats: parseInt_(fields[2]) ?? 0,
    satellites: sats,
    signalId,
  };
}

function parseVTG(talker: string, fields: string[]): VTGMessage {
  return {
    type: 'VTG',
    talker,
    courseTrue: parseFloat_(fields[0]),
    courseMagnetic: parseFloat_(fields[2]),
    speedKnots: parseFloat_(fields[4]),
    speedKmh: parseFloat_(fields[6]),
  };
}

function parseGLL(talker: string, fields: string[]): GLLMessage {
  const lat = parseLatLon(fields[0], fields[1], false);
  const lon = parseLatLon(fields[2], fields[3], true);

  return {
    type: 'GLL',
    talker,
    position: lat != null && lon != null ? { lat, lon, altMSL: null, altEllipsoid: null } : null,
    time: parseTime(fields[4]),
    valid: fields[5] === 'A',
  };
}

// --- Main parser ---

export function parseNMEA(sentence: string): NMEAMessage | null {
  const trimmed = sentence.trim();
  if (!trimmed.startsWith('$')) return null;
  if (!validateChecksum(trimmed)) return null;

  const asterisk = trimmed.indexOf('*');
  const body = trimmed.slice(1, asterisk);
  const parts = body.split(',');
  if (parts.length < 1) return null;

  const address = parts[0];
  if (address.length < 4) return null;

  const talker = address.slice(0, 2);
  const sentenceType = address.slice(2);
  const fields = parts.slice(1);

  switch (sentenceType) {
    case 'GGA': return parseGGA(talker, fields);
    case 'RMC': return parseRMC(talker, fields);
    case 'GSA': return parseGSA(talker, fields);
    case 'GSV': return parseGSV(talker, fields);
    case 'VTG': return parseVTG(talker, fields);
    case 'GLL': return parseGLL(talker, fields);
    default: return null;
  }
}

// --- Helpers for converting parsed messages to GNSS state ---

export function ggaFixToFixType(quality: number): FixType {
  switch (quality) {
    case 0: return 'none';
    case 1: return '3d'; // autonomous
    case 2: return 'dgps';
    case 4: return 'rtk-fixed';
    case 5: return 'rtk-float';
    case 6: return 'dr';
    default: return 'none';
  }
}

export function gsaFixToFixType(mode: number): FixType {
  switch (mode) {
    case 2: return '2d';
    case 3: return '3d';
    default: return 'none';
  }
}

export function gsvToSatellites(messages: GSVMessage[]): Satellite[] {
  const sats: Satellite[] = [];
  for (const msg of messages) {
    const gnss = gnssFromTalker(msg.talker);
    for (const sat of msg.satellites) {
      sats.push({
        gnssId: gnss === 'GPS' ? gnssFromPrn(sat.prn) : gnss,
        svId: sat.prn,
        elevation: sat.elevation,
        azimuth: sat.azimuth,
        snr: sat.snr,
        used: false, // will be updated from GSA
      });
    }
  }
  return sats;
}

// --- Line buffer for streaming NMEA data ---

export class NMEALineBuffer {
  private buffer = '';

  feed(chunk: string): string[] {
    this.buffer += chunk;
    const lines: string[] = [];
    let idx: number;
    while ((idx = this.buffer.indexOf('\n')) !== -1) {
      const line = this.buffer.slice(0, idx).replace(/\r$/, '');
      this.buffer = this.buffer.slice(idx + 1);
      if (line.startsWith('$')) {
        lines.push(line);
      }
    }
    return lines;
  }

  reset(): void {
    this.buffer = '';
  }
}
