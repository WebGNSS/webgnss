export interface Position {
  lat: number;
  lon: number;
  altMSL: number | null;
  altEllipsoid: number | null;
}

export interface Velocity {
  groundSpeed: number; // m/s
  course: number; // degrees true
  verticalSpeed: number | null; // m/s
}

export type GnssId = 'GPS' | 'GLONASS' | 'Galileo' | 'BeiDou' | 'SBAS' | 'QZSS' | 'IMES' | 'Unknown';

export interface Satellite {
  gnssId: GnssId;
  svId: number;
  elevation: number | null; // degrees 0-90
  azimuth: number | null; // degrees 0-360
  snr: number | null; // dB-Hz
  used: boolean;
}

export type FixType = 'none' | '2d' | '3d' | 'dgps' | 'rtk-float' | 'rtk-fixed' | 'dr' | 'combined';

export interface FixInfo {
  type: FixType;
  hdop: number | null;
  vdop: number | null;
  pdop: number | null;
  numSatsUsed: number;
  accuracy: number | null; // meters
}

export interface GNSSState {
  position: Position | null;
  velocity: Velocity | null;
  fix: FixInfo;
  satellites: Satellite[];
  time: Date | null;
  rawSentences: string[];
  trackPoints: Position[];
}

export type GNSSAction =
  | { type: 'UPDATE_POSITION'; position: Position }
  | { type: 'UPDATE_VELOCITY'; velocity: Velocity }
  | { type: 'UPDATE_FIX'; fix: Partial<FixInfo> }
  | { type: 'UPDATE_SATELLITES'; satellites: Satellite[] }
  | { type: 'UPDATE_TIME'; time: Date }
  | { type: 'ADD_RAW_SENTENCE'; sentence: string }
  | { type: 'ADD_TRACK_POINT'; position: Position }
  | { type: 'RESET' };

export const initialGNSSState: GNSSState = {
  position: null,
  velocity: null,
  fix: { type: 'none', hdop: null, vdop: null, pdop: null, numSatsUsed: 0, accuracy: null },
  satellites: [],
  time: null,
  rawSentences: [],
  trackPoints: [],
};
