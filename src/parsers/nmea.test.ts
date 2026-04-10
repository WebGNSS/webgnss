import { describe, it, expect } from 'vitest';
import { parseNMEA, validateChecksum, NMEALineBuffer } from './nmea';

describe('NMEA checksum', () => {
  it('validates a correct GGA sentence', () => {
    expect(validateChecksum('$GPGGA,123519,4807.038,N,01131.000,E,1,08,0.9,545.4,M,47.0,M,,*4F')).toBe(true);
  });

  it('rejects an invalid checksum', () => {
    expect(validateChecksum('$GPGGA,123519,4807.038,N,01131.000,E,1,08,0.9,545.4,M,47.0,M,,*00')).toBe(false);
  });
});

describe('parseNMEA', () => {
  it('parses GGA sentence', () => {
    const msg = parseNMEA('$GPGGA,123519,4807.038,N,01131.000,E,1,08,0.9,545.4,M,47.0,M,,*4F');
    expect(msg).not.toBeNull();
    expect(msg!.type).toBe('GGA');
    if (msg!.type === 'GGA') {
      expect(msg.position).not.toBeNull();
      expect(msg.position!.lat).toBeCloseTo(48.1173, 4);
      expect(msg.position!.lon).toBeCloseTo(11.5167, 4);
      expect(msg.position!.altMSL).toBe(545.4);
      expect(msg.fixQuality).toBe(1);
      expect(msg.numSats).toBe(8);
      expect(msg.hdop).toBe(0.9);
    }
  });

  it('parses RMC sentence', () => {
    const msg = parseNMEA('$GPRMC,123519,A,4807.038,N,01131.000,E,022.4,084.4,230394,003.1,W*6A');
    expect(msg).not.toBeNull();
    expect(msg!.type).toBe('RMC');
    if (msg!.type === 'RMC') {
      expect(msg.valid).toBe(true);
      expect(msg.position!.lat).toBeCloseTo(48.1173, 4);
      expect(msg.speedKnots).toBe(22.4);
      expect(msg.course).toBe(84.4);
      expect(msg.date).toEqual({ day: 23, month: 3, year: 2094 });
    }
  });

  it('parses GSV sentence', () => {
    const msg = parseNMEA('$GPGSV,3,1,11,03,03,111,00,04,15,270,00,06,01,010,00,13,06,292,00*74');
    expect(msg).not.toBeNull();
    expect(msg!.type).toBe('GSV');
    if (msg!.type === 'GSV') {
      expect(msg.totalMessages).toBe(3);
      expect(msg.messageNumber).toBe(1);
      expect(msg.totalSats).toBe(11);
      expect(msg.satellites).toHaveLength(4);
      expect(msg.satellites[0].prn).toBe(3);
      expect(msg.satellites[0].elevation).toBe(3);
      expect(msg.satellites[0].azimuth).toBe(111);
      expect(msg.satellites[0].snr).toBe(0);
    }
  });

  it('parses GSA sentence', () => {
    const msg = parseNMEA('$GPGSA,A,3,04,05,,09,12,,,24,,,,,2.5,1.3,2.1*39');
    expect(msg).not.toBeNull();
    expect(msg!.type).toBe('GSA');
    if (msg!.type === 'GSA') {
      expect(msg.fixMode).toBe(3);
      expect(msg.satellitePrns).toContain(4);
      expect(msg.satellitePrns).toContain(5);
      expect(msg.pdop).toBe(2.5);
      expect(msg.hdop).toBe(1.3);
      expect(msg.vdop).toBe(2.1);
    }
  });

  it('returns null for unknown sentence types', () => {
    expect(parseNMEA('$GPXXX,1,2,3*00')).toBeNull();
  });

  it('returns null for invalid checksum', () => {
    expect(parseNMEA('$GPGGA,123519,4807.038,N,01131.000,E,1,08,0.9,545.4,M,47.0,M,,*00')).toBeNull();
  });
});

describe('NMEALineBuffer', () => {
  it('buffers and splits lines', () => {
    const buf = new NMEALineBuffer();
    const lines1 = buf.feed('$GPGGA,123');
    expect(lines1).toHaveLength(0);

    const lines2 = buf.feed('519,4807.038,N*27\r\n$GP');
    expect(lines2).toHaveLength(1);
    expect(lines2[0]).toBe('$GPGGA,123519,4807.038,N*27');

    const lines3 = buf.feed('RMC,test*00\r\n');
    expect(lines3).toHaveLength(1);
    expect(lines3[0]).toBe('$GPRMC,test*00');
  });
});
