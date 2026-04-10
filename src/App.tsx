import { useState, useCallback, useMemo, useEffect, useRef } from 'react';
import { Group, Panel, Separator } from 'react-resizable-panels';
import { GNSSContext, useGNSSReducer } from './hooks/useGNSS';
import { useSerial } from './hooks/useSerial';
import { useSettings } from './hooks/useSettings';
import { useUblox } from './hooks/useUblox';
import { GNSSLogger, parseLogFile } from './services/logger';
import { parseNMEA } from './parsers/nmea';
import type { NMEAMessage } from './parsers/nmea';
import type { UbxMessage } from './parsers/ubx';
import { Toolbar, type Tab } from './components/Toolbar/Toolbar';
import { SkyPlot } from './components/SkyPlot/SkyPlot';
import { SignalBars } from './components/SignalBars/SignalBars';
import { MapView } from './components/MapView/MapView';
import { DataView } from './components/DataView/DataView';
import { StatusBar } from './components/StatusBar/StatusBar';
import styles from './App.module.css';

function loadLayout(key: string): Record<string, number> | undefined {
  try {
    const raw = localStorage.getItem(`webgnss-layout-${key}`);
    if (raw) return JSON.parse(raw);
  } catch { /* ignore */ }
  return undefined;
}

function saveLayout(key: string) {
  return (layout: Record<string, number>) => {
    try { localStorage.setItem(`webgnss-layout-${key}`, JSON.stringify(layout)); } catch { /* ignore */ }
  };
}

export default function App() {
  const [state, dispatch] = useGNSSReducer();
  const { settings, setSettings } = useSettings();
  const logger = useMemo(() => new GNSSLogger(), []);
  const ublox = useUblox();
  const serial = useSerial(dispatch, logger, ublox.processMessage);
  const [tab, setTab] = useState<Tab>('live');
  const prevConnectionRef = useRef(serial.connectionState);
  const ubloxRef = useRef(ublox);
  ubloxRef.current = ublox;

  // Auto-detect u-blox when connected
  useEffect(() => {
    const prev = prevConnectionRef.current;
    prevConnectionRef.current = serial.connectionState;

    if (serial.connectionState === 'connected' && prev !== 'connected') {
      const timer = setTimeout(() => {
        ubloxRef.current.detect(serial.service);
      }, 500);
      return () => clearTimeout(timer);
    }
  }, [serial.connectionState, serial.service]);

  const handleUbloxUpdateRate = useCallback((rateHz: number) => {
    ublox.setUpdateRate(serial.service, rateHz);
  }, [ublox, serial.service]);

  const handleUbloxProtocol = useCallback((ubxOut: boolean, nmeaOut: boolean) => {
    ublox.setProtocolOutput(serial.service, ubxOut, nmeaOut, settings.baudRate);
  }, [ublox, serial.service, settings.baudRate]);

  const handleUbloxEnableNav = useCallback(() => {
    ublox.enableUbxNavMessages(serial.service, ublox.info?.protocolVersion ?? 0);
  }, [ublox, serial.service]);

  const handleUbloxSave = useCallback(() => {
    ublox.saveConfig(serial.service);
  }, [ublox, serial.service]);

  const handlePlaybackFile = useCallback((content: string) => {
    dispatch({ type: 'RESET' });

    // Detect format: JSONL (starts with {) or legacy NMEA (starts with $)
    const firstLine = content.trim().split('\n')[0]?.trim() ?? '';
    const isJsonl = firstLine.startsWith('{');

    if (isJsonl) {
      // JSONL playback - replay with original timing
      const entries = parseLogFile(content);
      let idx = 0;
      const startTs = entries[0]?.ts ?? 0;
      const playbackStart = Date.now();

      function playNext() {
        const now = Date.now();
        const elapsed = now - playbackStart;

        while (idx < entries.length) {
          const entry = entries[idx];
          const entryOffset = entry.ts - startTs;
          if (entryOffset > elapsed + 100) break; // ahead of playback time

          idx++;
          if (entry.proto === 'nmea') {
            if (entry.raw) dispatch({ type: 'ADD_RAW_SENTENCE', sentence: entry.raw });
            serial.processNMEA(entry.msg as NMEAMessage);
          } else {
            serial.processUBX(entry.msg as UbxMessage);
          }
        }

        if (idx < entries.length) {
          requestAnimationFrame(playNext);
        }
      }
      playNext();
    } else {
      // Legacy NMEA playback
      const lines = content.split('\n');
      let lineIndex = 0;

      function processNext() {
        const batchSize = 10;
        for (let i = 0; i < batchSize && lineIndex < lines.length; i++, lineIndex++) {
          const line = lines[lineIndex].trim();
          if (!line.startsWith('$')) continue;
          dispatch({ type: 'ADD_RAW_SENTENCE', sentence: line });
          const msg = parseNMEA(line);
          if (msg) serial.processNMEA(msg);
        }
        if (lineIndex < lines.length) {
          setTimeout(processNext, 50);
        }
      }
      processNext();
    }
  }, [dispatch, serial]);

  return (
    <GNSSContext value={{ state, dispatch }}>
      <div className={styles.app}>
        <Toolbar
          tab={tab}
          onTabChange={setTab}
          connectionState={serial.connectionState}
          baudRate={settings.baudRate}
          protocol={settings.protocol}
          error={serial.error}
          isSupported={serial.isSupported}
          onConnect={serial.connect}
          onDisconnect={serial.disconnect}
          onSettingsChange={setSettings}
          logger={logger}
          onPlaybackFile={handlePlaybackFile}
          ubloxInfo={ublox.info}
          ubloxDetecting={ublox.detecting}
          onUbloxUpdateRate={handleUbloxUpdateRate}
          onUbloxProtocol={handleUbloxProtocol}
          onUbloxEnableNav={handleUbloxEnableNav}
          onUbloxSave={handleUbloxSave}
          activeProtocols={serial.activeProtocols}
        />

        <div className={styles.main}>
          <Group
            id="rows"
            orientation="vertical"
            defaultLayout={loadLayout('rows')}
            onLayoutChanged={saveLayout('rows')}
          >
            <Panel id="top" defaultSize="55%" minSize="20%">
              <Group
                id="top-row"
                orientation="horizontal"
                defaultLayout={loadLayout('top-row')}
                onLayoutChanged={saveLayout('top-row')}
              >
                <Panel id="skyplot" defaultSize="40%" minSize="15%">
                  <SkyPlot />
                </Panel>
                <Separator className={styles.handle} />
                <Panel id="map" minSize="20%">
                  <MapView autoCenter={settings.autoCenter} />
                </Panel>
              </Group>
            </Panel>
            <Separator className={styles.handleH} />
            <Panel id="bottom" defaultSize="45%" minSize="15%">
              <Group
                id="bottom-row"
                orientation="horizontal"
                defaultLayout={loadLayout('bottom-row')}
                onLayoutChanged={saveLayout('bottom-row')}
              >
                <Panel id="signals" defaultSize="45%" minSize="15%">
                  <SignalBars />
                </Panel>
                <Separator className={styles.handle} />
                <Panel id="data" minSize="20%">
                  <DataView />
                </Panel>
              </Group>
            </Panel>
          </Group>
        </div>

        <StatusBar />
      </div>
    </GNSSContext>
  );
}
