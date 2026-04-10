import { useCallback, useRef, useState, type Dispatch } from 'react';
import { SerialService, isWebSerialSupported } from '../services/serial';
import type { NMEAMessage, GSVMessage } from '../parsers/nmea';
import { ggaFixToFixType, gsaFixToFixType, gsvToSatellites } from '../parsers/nmea';
import { pvtToPosition, pvtToVelocity, pvtToFix, pvtToTime, navSatToSatellites, navSvinfoToSatellites } from '../parsers/ubx';
import type { UbxMessage } from '../parsers/ubx';
import type { GNSSAction, Satellite } from '../types/gnss';
import type { ConnectionState, Protocol } from '../types/serial';
import type { GNSSLogger } from '../services/logger';

export function useSerial(dispatch: Dispatch<GNSSAction>, logger?: GNSSLogger, onUbxMessage?: (msg: UbxMessage) => void) {
  const [connectionState, setConnectionState] = useState<ConnectionState>('disconnected');
  const [error, setError] = useState<string | null>(null);
  const [activeProtocols, setActiveProtocols] = useState<Set<'NMEA' | 'UBX'>>(new Set());
  const serviceRef = useRef(new SerialService());
  const protocolsSeenRef = useRef(new Set<'NMEA' | 'UBX'>());
  const onUbxMessageRef = useRef(onUbxMessage);
  onUbxMessageRef.current = onUbxMessage;
  const processNMEARef = useRef((_msg: NMEAMessage) => {});
  const processUBXRef = useRef((_msg: UbxMessage) => {});

  // GSV: accumulate per-talker, merge all when a full cycle completes
  const gsvByTalkerRef = useRef<Map<string, GSVMessage[]>>(new Map());
  const gsvFlushTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // GSA: accumulate PRNs across multiple GSA messages (one per constellation)
  const gsaPrnsRef = useRef<Set<number>>(new Set());
  const gsaResetTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const flushSatellites = useCallback(() => {
    const allSats: Satellite[] = [];
    for (const msgs of gsvByTalkerRef.current.values()) {
      allSats.push(...gsvToSatellites(msgs));
    }
    // Mark used from accumulated GSA PRNs
    for (const sat of allSats) {
      sat.used = gsaPrnsRef.current.has(sat.svId);
    }
    dispatch({ type: 'UPDATE_SATELLITES', satellites: allSats });
  }, [dispatch]);

  const processNMEA = useCallback((msg: NMEAMessage) => {
    switch (msg.type) {
      case 'GGA':
        if (msg.position) {
          dispatch({ type: 'UPDATE_POSITION', position: msg.position });
          dispatch({ type: 'ADD_TRACK_POINT', position: msg.position });
        }
        dispatch({ type: 'UPDATE_FIX', fix: {
          type: ggaFixToFixType(msg.fixQuality),
          hdop: msg.hdop,
          numSatsUsed: msg.numSats,
          accuracy: msg.hdop != null ? msg.hdop * 5 : null, // HDOP × ~5m base accuracy
        }});
        if (msg.time) {
          const now = new Date();
          dispatch({ type: 'UPDATE_TIME', time: new Date(Date.UTC(
            now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(),
            msg.time.hours, msg.time.minutes, Math.floor(msg.time.seconds)
          ))});
        }
        break;

      case 'RMC':
        if (msg.position) {
          dispatch({ type: 'UPDATE_POSITION', position: msg.position });
        }
        if (msg.speedKnots != null) {
          dispatch({ type: 'UPDATE_VELOCITY', velocity: {
            groundSpeed: msg.speedKnots * 0.514444,
            course: msg.course ?? 0,
            verticalSpeed: null,
          }});
        }
        if (msg.date && msg.time) {
          dispatch({ type: 'UPDATE_TIME', time: new Date(Date.UTC(
            msg.date.year, msg.date.month - 1, msg.date.day,
            msg.time.hours, msg.time.minutes, Math.floor(msg.time.seconds)
          ))});
        }
        break;

      case 'GSA': {
        dispatch({ type: 'UPDATE_FIX', fix: {
          type: gsaFixToFixType(msg.fixMode),
          pdop: msg.pdop,
          hdop: msg.hdop,
          vdop: msg.vdop,
        }});
        // Accumulate PRNs from multiple GSA messages (one per constellation)
        // Reset the set on a short timer so a new GSA cycle starts fresh
        if (gsaResetTimerRef.current) clearTimeout(gsaResetTimerRef.current);
        else gsaPrnsRef.current = new Set();
        for (const prn of msg.satellitePrns) gsaPrnsRef.current.add(prn);
        gsaResetTimerRef.current = setTimeout(() => {
          gsaResetTimerRef.current = null;
        }, 2000);
        break;
      }

      case 'GSV': {
        const talker = msg.talker;
        const map = gsvByTalkerRef.current;

        // Reset this talker's buffer on first message of its sequence
        if (msg.messageNumber === 1) {
          map.set(talker, []);
        }
        const buf = map.get(talker);
        if (buf) buf.push(msg);

        // When this talker's sequence is complete, schedule a flush
        // The flush merges all talkers so we get the full picture
        if (msg.messageNumber === msg.totalMessages) {
          if (gsvFlushTimerRef.current) clearTimeout(gsvFlushTimerRef.current);
          // Short delay to let other constellations' GSV arrive in same cycle
          gsvFlushTimerRef.current = setTimeout(() => {
            gsvFlushTimerRef.current = null;
            flushSatellites();
          }, 200);
        }
        break;
      }

      case 'VTG':
        if (msg.speedKmh != null) {
          dispatch({ type: 'UPDATE_VELOCITY', velocity: {
            groundSpeed: msg.speedKmh / 3.6,
            course: msg.courseTrue ?? 0,
            verticalSpeed: null,
          }});
        }
        break;
    }
  }, [dispatch, flushSatellites]);

  const processUBX = useCallback((msg: UbxMessage) => {
    // Forward all UBX messages for u-blox detection etc.
    onUbxMessageRef.current?.(msg);

    switch (msg.type) {
      case 'NAV-PVT': {
        const pos = pvtToPosition(msg);
        dispatch({ type: 'UPDATE_POSITION', position: pos });
        dispatch({ type: 'ADD_TRACK_POINT', position: pos });
        dispatch({ type: 'UPDATE_VELOCITY', velocity: pvtToVelocity(msg) });
        dispatch({ type: 'UPDATE_FIX', fix: pvtToFix(msg) });
        const time = pvtToTime(msg);
        if (time) dispatch({ type: 'UPDATE_TIME', time });
        break;
      }
      case 'NAV-SAT':
        dispatch({ type: 'UPDATE_SATELLITES', satellites: navSatToSatellites(msg) });
        break;
      case 'NAV-SVINFO':
        dispatch({ type: 'UPDATE_SATELLITES', satellites: navSvinfoToSatellites(msg) });
        break;
      case 'NAV-SOL': {
        const fixType = msg.flags.gpsFixOk ? msg.gpsFix : 'none';
        dispatch({ type: 'UPDATE_FIX', fix: {
          type: fixType,
          pdop: msg.pDOP,
          numSatsUsed: msg.numSV,
        }});
        // Derive UTC time from GPS week + iTOW
        if (msg.flags.towSet && msg.flags.wknSet) {
          // GPS epoch: Jan 6, 1980 00:00:00 UTC
          const gpsEpochMs = Date.UTC(1980, 0, 6, 0, 0, 0);
          const ms = gpsEpochMs + msg.week * 7 * 86400000 + msg.iTOW;
          // GPS time is ahead of UTC by leap seconds (~18s as of 2024)
          // NAV-SOL iTOW is GPS time, not UTC. Subtract 18 leap seconds.
          dispatch({ type: 'UPDATE_TIME', time: new Date(ms - 18000) });
        }
        break;
      }
      case 'NAV-STATUS':
        dispatch({ type: 'UPDATE_FIX', fix: {
          type: msg.flags.gpsFixOk ? msg.gpsFix : 'none',
        }});
        break;
      case 'NAV-POSLLH': {
        const pos = {
          lat: msg.lat,
          lon: msg.lon,
          altMSL: msg.hMSL / 1000,
          altEllipsoid: msg.height / 1000,
        };
        dispatch({ type: 'UPDATE_POSITION', position: pos });
        dispatch({ type: 'ADD_TRACK_POINT', position: pos });
        dispatch({ type: 'UPDATE_FIX', fix: { accuracy: msg.hAcc / 1000 } }); // mm → m
        break;
      }
      case 'NAV-VELNED':
        dispatch({ type: 'UPDATE_VELOCITY', velocity: {
          groundSpeed: msg.gSpeed / 100,
          course: msg.heading,
          verticalSpeed: -msg.velD / 100,
        }});
        break;
    }
  }, [dispatch]);

  processNMEARef.current = processNMEA;
  processUBXRef.current = processUBX;

  const connect = useCallback(async (baudRate: number, protocol: Protocol) => {
    if (!isWebSerialSupported()) {
      setError('Web Serial API is not supported in this browser');
      setConnectionState('error');
      return;
    }

    setConnectionState('connecting');
    setError(null);

    const service = serviceRef.current;

    service.setOnData((data, raw) => {
      if ('type' in data) {
        if (data.type === 'GGA' || data.type === 'RMC' || data.type === 'GSA' ||
            data.type === 'GSV' || data.type === 'VTG' || data.type === 'GLL') {
          if (!protocolsSeenRef.current.has('NMEA')) {
            protocolsSeenRef.current.add('NMEA');
            setActiveProtocols(new Set(protocolsSeenRef.current));
          }
          processNMEARef.current(data as NMEAMessage);
          logger?.addNMEA(data as NMEAMessage, typeof raw === 'string' ? raw : '');
        } else {
          if (!protocolsSeenRef.current.has('UBX')) {
            protocolsSeenRef.current.add('UBX');
            setActiveProtocols(new Set(protocolsSeenRef.current));
          }
          processUBXRef.current(data as UbxMessage);
          logger?.addUBX(data as UbxMessage);
        }
      }
      if (typeof raw === 'string') {
        dispatch({ type: 'ADD_RAW_SENTENCE', sentence: raw });
      }
    });

    service.setOnRawLine(() => {});

    try {
      await service.requestAndOpen(baudRate);
      setConnectionState('connected');
      service.startReading(protocol).catch((err) => {
        console.error('Reading stopped:', err);
        setConnectionState('disconnected');
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to connect';
      setError(message);
      setConnectionState('error');
    }
  }, [dispatch, logger]);

  const disconnect = useCallback(async () => {
    await serviceRef.current.disconnect();
    setConnectionState('disconnected');
    setError(null);
    protocolsSeenRef.current.clear();
    setActiveProtocols(new Set());
    // Clear buffers
    gsvByTalkerRef.current.clear();
    gsaPrnsRef.current.clear();
    if (gsvFlushTimerRef.current) clearTimeout(gsvFlushTimerRef.current);
    if (gsaResetTimerRef.current) clearTimeout(gsaResetTimerRef.current);
  }, []);

  return {
    connectionState,
    error,
    connect,
    disconnect,
    isSupported: isWebSerialSupported(),
    activeProtocols,
    service: serviceRef.current,
    processNMEA,
    processUBX,
  };
}
