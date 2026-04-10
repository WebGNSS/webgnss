import { useRef } from 'react';
import { DeviceChip } from '../DeviceChip/DeviceChip';
import type { ConnectionState, Protocol } from '../../types/serial';
import type { BaudRate } from '../../config';
import type { GNSSLogger } from '../../services/logger';
import type { UbloxInfo } from '../../hooks/useUblox';
import styles from './Toolbar.module.css';

export type Tab = 'live' | 'playback' | 'record';

interface ToolbarProps {
  tab: Tab;
  onTabChange: (tab: Tab) => void;
  connectionState: ConnectionState;
  baudRate: BaudRate;
  protocol: Protocol;
  error: string | null;
  isSupported: boolean;
  onConnect: (baudRate: number, protocol: Protocol) => void;
  onDisconnect: () => void;
  onSettingsChange: (settings: { baudRate?: BaudRate; protocol?: Protocol }) => void;
  logger: GNSSLogger;
  onPlaybackFile: (content: string) => void;
  ubloxInfo: UbloxInfo | null;
  ubloxDetecting: boolean;
  onUbloxUpdateRate?: (rateHz: number) => void;
  onUbloxProtocol?: (ubx: boolean, nmea: boolean) => void;
  onUbloxEnableNav?: () => void;
  onUbloxSave?: () => void;
  activeProtocols: Set<string>;
}

export function Toolbar({
  tab,
  onTabChange,
  connectionState,
  baudRate,
  protocol,
  error,
  isSupported,
  onConnect,
  onDisconnect,
  onSettingsChange,
  logger,
  onPlaybackFile,
  ubloxInfo,
  ubloxDetecting,
  onUbloxUpdateRate,
  onUbloxProtocol,
  onUbloxEnableNav,
  onUbloxSave,
  activeProtocols,
}: ToolbarProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleRecord = () => {
    if (logger.isRecording) {
      logger.stop();
      logger.download();
      onTabChange('live');
    } else {
      logger.start();
      onTabChange('record');
    }
  };

  const handlePlaybackClick = () => {
    fileInputRef.current?.click();
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    onPlaybackFile(text);
    onTabChange('playback');
    e.target.value = '';
  };

  return (
    <div className={styles.toolbar}>
      <div className={styles.brand}>WebGNSS</div>

      <DeviceChip
        connectionState={connectionState}
        baudRate={baudRate}
        protocol={protocol}
        error={error}
        isSupported={isSupported}
        onConnect={onConnect}
        onDisconnect={onDisconnect}
        onSettingsChange={onSettingsChange}
        ubloxInfo={ubloxInfo}
        ubloxDetecting={ubloxDetecting}
        onUbloxUpdateRate={onUbloxUpdateRate}
        onUbloxProtocol={onUbloxProtocol}
        onUbloxEnableNav={onUbloxEnableNav}
        onUbloxSave={onUbloxSave}
        activeProtocols={activeProtocols}
      />

      <div className={styles.tabs}>
        <button
          className={`${styles.tab} ${tab === 'live' ? styles.active : ''}`}
          onClick={() => onTabChange('live')}
        >
          Live
        </button>
        <button
          className={`${styles.tab} ${tab === 'playback' ? styles.active : ''}`}
          onClick={handlePlaybackClick}
        >
          Play Log
        </button>
        <button
          className={`${styles.tab} ${tab === 'record' ? styles.active : ''} ${logger.isRecording ? styles.recording : ''}`}
          onClick={handleRecord}
        >
          {logger.isRecording ? `Recording (${logger.entryCount})` : 'Record'}
        </button>
      </div>

      <a
        className={styles.github}
        href="https://github.com/webgnss/webgnss"
        target="_blank"
        rel="noopener noreferrer"
        title="GitHub"
      >
        <svg viewBox="0 0 16 16" width="18" height="18" fill="currentColor">
          <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z"/>
        </svg>
      </a>

      <input
        ref={fileInputRef}
        type="file"
        accept=".jsonl,.nmea,.txt,.log,.ubx"
        style={{ display: 'none' }}
        onChange={handleFileChange}
      />
    </div>
  );
}
