import { useState, useCallback, useRef } from 'react';
import type { SerialService } from '../services/serial';
import type { UbxMessage, UbxMonVer } from '../parsers/ubx';
import {
  buildUbxPoll, buildCfgRate, buildCfgMsg, buildCfgSave,
  UBX_MON, MON_VER, UBX_NAV, NAV_SVINFO, NAV_SAT, NAV_PVT,
  NAV_POSLLH, NAV_VELNED, NAV_STATUS, NAV_SOL,
} from '../parsers/ubx';

export interface UbloxInfo {
  swVersion: string;
  hwVersion: string;
  extensions: string[];
  protocolVersion: number; // major version: 6, 7, 8, 9, 10...
  model: string; // extracted from extensions or hw version
}

function parseProtocolVersion(extensions: string[]): number {
  for (const ext of extensions) {
    const match = ext.match(/PROTVER\s+(\d+)/);
    if (match) return parseInt(match[1], 10);
  }
  return 0;
}

function parseModel(extensions: string[], hwVersion: string): string {
  for (const ext of extensions) {
    // Extensions often contain strings like "MOD=NEO-M8N" or "NEO-M9N"
    const modMatch = ext.match(/MOD=(.+)/);
    if (modMatch) return modMatch[1].trim();
    // Or just the module name
    if (ext.match(/^(NEO|LEA|MAX|SAM|ZOE|ZED|EVA|MIA)/)) return ext.trim();
  }
  // Fallback: decode hw version to generation
  if (hwVersion.startsWith('0004')) return 'u-blox 6';
  if (hwVersion.startsWith('0007')) return 'u-blox 7';
  if (hwVersion.startsWith('0008')) return 'u-blox 8';
  return `u-blox (HW: ${hwVersion})`;
}

export function useUblox() {
  const [info, setInfo] = useState<UbloxInfo | null>(null);
  const [detecting, setDetecting] = useState(false);
  const listenerRef = useRef<((msg: UbxMessage) => void) | null>(null);
  const detect = useCallback(async (service: SerialService): Promise<UbloxInfo | null> => {
    setDetecting(true);

    return new Promise<UbloxInfo | null>((resolve) => {
      let resolved = false;
      const timers: ReturnType<typeof setTimeout>[] = [];

      const timeout = setTimeout(() => {
        cleanup();
        if (!resolved) {
          resolved = true;
          setDetecting(false);
          setInfo(null);
          resolve(null);
        }
      }, 3000);

      function cleanup() {
        clearTimeout(timeout);
        for (const t of timers) clearTimeout(t);
        listenerRef.current = null;
      }

      listenerRef.current = (msg: UbxMessage) => {
        if (msg.type === 'MON-VER') {
          cleanup();
          if (resolved) return;
          resolved = true;
          const ver = msg as UbxMonVer;
          const detected: UbloxInfo = {
            swVersion: ver.swVersion,
            hwVersion: ver.hwVersion,
            extensions: ver.extensions,
            protocolVersion: parseProtocolVersion(ver.extensions),
            model: parseModel(ver.extensions, ver.hwVersion),
          };
          setInfo(detected);
          setDetecting(false);
          resolve(detected);
        }
      };

      async function sendPoll() {
        try {
          await service.write(buildUbxPoll(UBX_MON, MON_VER));
        } catch { /* ignore */ }
      }

      async function run() {
        // Just poll MON-VER without changing any port config.
        // If the module has UBX output enabled (default), we'll get a response.
        // If not, detection simply fails silently - user can enable UBX via protocol buttons.
        sendPoll();
        timers.push(setTimeout(sendPoll, 500));
        timers.push(setTimeout(sendPoll, 1200));
      }

      run();
    });
  }, []);

  // Process UBX messages to intercept MON-VER
  const processMessage = useCallback((msg: UbxMessage) => {
    listenerRef.current?.(msg);
  }, []);

  const setUpdateRate = useCallback(async (service: SerialService, rateHz: number) => {
    const measRateMs = Math.round(1000 / rateHz);
    await service.write(buildCfgRate(measRateMs));
  }, []);

  const setProtocolOutput = useCallback(async (
    service: SerialService,
    outputUbx: boolean,
    outputNmea: boolean,
    baudRate: number,
  ) => {
    let outMask = 0;
    if (outputUbx) outMask |= 1;
    if (outputNmea) outMask |= 2;
    // Use PUBX NMEA command - works on both UART and USB connections
    const sentence = `PUBX,41,1,0003,${outMask.toString().padStart(4, '0')},${baudRate},0`;
    let ck = 0;
    for (let i = 0; i < sentence.length; i++) ck ^= sentence.charCodeAt(i);
    const line = `$${sentence}*${ck.toString(16).toUpperCase().padStart(2, '0')}\r\n`;
    await service.write(new TextEncoder().encode(line));
  }, []);

  const enableUbxNavMessages = useCallback(async (service: SerialService, protocolVersion: number) => {
    // Enable key NAV messages on UART1+USB
    if (protocolVersion >= 15) {
      // u-blox 8+: has NAV-PVT and NAV-SAT
      await service.write(buildCfgMsg(UBX_NAV, NAV_PVT, 1));
      await service.write(buildCfgMsg(UBX_NAV, NAV_SAT, 5)); // every 5th cycle (less frequent)
    } else {
      // u-blox 6/7: NAV-SOL, NAV-POSLLH, NAV-VELNED, NAV-STATUS, NAV-SVINFO
      await service.write(buildCfgMsg(UBX_NAV, NAV_SOL, 1));
      await service.write(buildCfgMsg(UBX_NAV, NAV_POSLLH, 1));
      await service.write(buildCfgMsg(UBX_NAV, NAV_VELNED, 1));
      await service.write(buildCfgMsg(UBX_NAV, NAV_STATUS, 1));
      await service.write(buildCfgMsg(UBX_NAV, NAV_SVINFO, 5));
    }
  }, []);

  const saveConfig = useCallback(async (service: SerialService) => {
    await service.write(buildCfgSave());
  }, []);

  return {
    info,
    detecting,
    detect,
    processMessage,
    setUpdateRate,
    setProtocolOutput,
    enableUbxNavMessages,
    saveConfig,
  };
}
