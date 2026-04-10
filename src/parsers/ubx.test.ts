import { describe, it, expect } from 'vitest';
import { UbxParser, buildUbxMessage, UBX_NAV, NAV_PVT, NAV_SAT } from './ubx';

describe('UbxParser', () => {
  it('parses a valid NAV-PVT frame', () => {
    // Build a NAV-PVT payload (92 bytes)
    const payload = new Uint8Array(92);
    const view = new DataView(payload.buffer);

    // iTOW
    view.setUint32(0, 100000, true);
    // year=2024, month=3, day=15, hour=12, min=30, sec=45
    view.setUint16(4, 2024, true);
    payload[6] = 3;
    payload[7] = 15;
    payload[8] = 12;
    payload[9] = 30;
    payload[10] = 45;
    // valid flags: date + time
    payload[11] = 0x03;
    // fixType = 3 (3D)
    payload[20] = 3;
    // flags: gnssFixOk
    payload[21] = 0x01;
    // numSV
    payload[23] = 10;
    // lon = 11.5167 deg -> 115167000 * 1e-7
    view.setInt32(24, 115167000, true);
    // lat = 48.1173 deg -> 481173000 * 1e-7
    view.setInt32(28, 481173000, true);
    // height = 545400 mm
    view.setInt32(32, 545400, true);
    // hMSL = 545400 mm
    view.setInt32(36, 545400, true);
    // gSpeed = 5000 mm/s = 5 m/s
    view.setInt32(60, 5000, true);
    // pDOP = 150 -> 1.5
    view.setUint16(76, 150, true);

    const frame = buildUbxMessage(UBX_NAV, NAV_PVT, payload);
    const parser = new UbxParser();
    const messages = parser.feed(frame);

    expect(messages).toHaveLength(1);
    expect(messages[0].type).toBe('NAV-PVT');
    if (messages[0].type === 'NAV-PVT') {
      expect(messages[0].lat).toBeCloseTo(48.1173, 4);
      expect(messages[0].lon).toBeCloseTo(11.5167, 4);
      expect(messages[0].numSV).toBe(10);
      expect(messages[0].fixType).toBe('3d');
      expect(messages[0].gSpeed).toBe(5000);
      expect(messages[0].pDOP).toBeCloseTo(1.5);
    }
  });

  it('parses a NAV-SAT frame with multiple satellites', () => {
    // Header: 8 bytes + 2 satellites * 12 bytes = 32 bytes payload
    const payload = new Uint8Array(8 + 2 * 12);
    const view = new DataView(payload.buffer);

    view.setUint32(0, 200000, true); // iTOW
    payload[5] = 2; // numSvs

    // Satellite 1: GPS, svId=5, cno=35, elev=45, azim=180
    const s1 = 8;
    payload[s1] = 0; // gnssId = GPS
    payload[s1 + 1] = 5; // svId
    payload[s1 + 2] = 35; // cno
    payload[s1 + 3] = 45; // elev (signed byte)
    view.setInt16(s1 + 4, 180, true); // azim
    view.setUint32(s1 + 8, 0x08 | 0x04, true); // flags: svUsed=1, qualityInd=4

    // Satellite 2: GLONASS, svId=10, cno=28, elev=30, azim=90
    const s2 = 8 + 12;
    payload[s2] = 6; // gnssId = GLONASS
    payload[s2 + 1] = 10;
    payload[s2 + 2] = 28;
    payload[s2 + 3] = 30;
    view.setInt16(s2 + 4, 90, true);
    view.setUint32(s2 + 8, 0x03, true); // not used, qualityInd=3

    const frame = buildUbxMessage(UBX_NAV, NAV_SAT, payload);
    const parser = new UbxParser();
    const messages = parser.feed(frame);

    expect(messages).toHaveLength(1);
    expect(messages[0].type).toBe('NAV-SAT');
    if (messages[0].type === 'NAV-SAT') {
      expect(messages[0].numSvs).toBe(2);
      expect(messages[0].satellites[0].gnssId).toBe('GPS');
      expect(messages[0].satellites[0].svId).toBe(5);
      expect(messages[0].satellites[0].cno).toBe(35);
      expect(messages[0].satellites[0].svUsed).toBe(true);
      expect(messages[0].satellites[1].gnssId).toBe('GLONASS');
      expect(messages[0].satellites[1].svUsed).toBe(false);
    }
  });

  it('rejects frames with bad checksum', () => {
    const frame = buildUbxMessage(UBX_NAV, NAV_PVT, new Uint8Array(92));
    // Corrupt checksum
    frame[frame.length - 1] ^= 0xff;

    const parser = new UbxParser();
    const messages = parser.feed(frame);
    expect(messages).toHaveLength(0);
  });

  it('handles fragmented data', () => {
    const frame = buildUbxMessage(UBX_NAV, NAV_PVT, new Uint8Array(92));
    const parser = new UbxParser();

    // Feed in chunks
    const mid = Math.floor(frame.length / 2);
    const msgs1 = parser.feed(frame.slice(0, mid));
    expect(msgs1).toHaveLength(0);

    const msgs2 = parser.feed(frame.slice(mid));
    expect(msgs2).toHaveLength(1);
  });

  it('buildUbxMessage creates valid frames', () => {
    const payload = new Uint8Array([0x01, 0x02, 0x03]);
    const frame = buildUbxMessage(0x01, 0x07, payload);

    expect(frame[0]).toBe(0xb5); // sync 1
    expect(frame[1]).toBe(0x62); // sync 2
    expect(frame[2]).toBe(0x01); // class
    expect(frame[3]).toBe(0x07); // id
    expect(frame[4]).toBe(3); // length lo
    expect(frame[5]).toBe(0); // length hi
    expect(frame[6]).toBe(0x01); // payload
    expect(frame[7]).toBe(0x02);
    expect(frame[8]).toBe(0x03);
    expect(frame.length).toBe(11); // 6 header + 3 payload + 2 checksum
  });
});
