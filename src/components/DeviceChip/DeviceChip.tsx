import { useState, useRef, useEffect } from 'react';
import type { ConnectionState, Protocol } from '../../types/serial';
import type { BaudRate } from '../../config';
import { baudRates } from '../../config';
import type { UbloxInfo } from '../../hooks/useUblox';
import styles from './DeviceChip.module.css';

interface DeviceChipProps {
  connectionState: ConnectionState;
  baudRate: BaudRate;
  protocol: Protocol;
  error: string | null;
  isSupported: boolean;
  onConnect: (baudRate: number, protocol: Protocol) => void;
  onDisconnect: () => void;
  onSettingsChange: (settings: { baudRate?: BaudRate; protocol?: Protocol }) => void;
  ubloxInfo: UbloxInfo | null;
  ubloxDetecting: boolean;
  onUbloxUpdateRate?: (rateHz: number) => void;
  onUbloxProtocol?: (ubx: boolean, nmea: boolean) => void;
  onUbloxEnableNav?: () => void;
  onUbloxSave?: () => void;
  activeProtocols: Set<string>;
}

export function DeviceChip({
  connectionState,
  baudRate,
  protocol,
  error,
  isSupported,
  onConnect,
  onDisconnect,
  onSettingsChange,
  ubloxInfo,
  ubloxDetecting,
  onUbloxUpdateRate,
  onUbloxProtocol,
  onUbloxEnableNav,
  onUbloxSave,
  activeProtocols,
}: DeviceChipProps) {
  const [open, setOpen] = useState(false);
  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (dialogRef.current && !dialogRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    if (open) document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [open]);

  const stateColor: Record<ConnectionState, string> = {
    disconnected: '#666',
    connecting: '#ff9800',
    connected: '#4caf50',
    error: '#f44336',
  };

  const protoLabel = activeProtocols.size > 0
    ? [...activeProtocols].join('+')
    : protocol.toUpperCase();

  const chipLabel =
    connectionState === 'connected'
      ? ubloxInfo
        ? `${ubloxInfo.model} | ${protoLabel} @ ${baudRate}`
        : `${protoLabel} @ ${baudRate}`
      : connectionState === 'connecting'
        ? 'Connecting...'
        : 'Disconnected';

  return (
    <div className={styles.wrapper} ref={dialogRef}>
      <button
        className={styles.chip}
        onClick={() => setOpen(!open)}
        style={{ borderColor: stateColor[connectionState] }}
      >
        <span className={styles.dot} style={{ backgroundColor: stateColor[connectionState] }} />
        <span className={styles.label}>{chipLabel}</span>
      </button>

      {open && (
        <div className={styles.dialog}>
          {!isSupported && (
            <div className={styles.warning}>
              Web Serial API not supported. Use Chrome or Edge.
            </div>
          )}

          <div className={styles.field}>
            <label className={styles.fieldLabel}>Baud Rate</label>
            <select
              className={styles.select}
              value={baudRate}
              onChange={(e) => onSettingsChange({ baudRate: Number(e.target.value) as BaudRate })}
              disabled={connectionState === 'connected'}
            >
              {baudRates.map((br) => (
                <option key={br} value={br}>{br}</option>
              ))}
            </select>
          </div>

          <div className={styles.field}>
            <label className={styles.fieldLabel}>Protocol</label>
            <select
              className={styles.select}
              value={protocol}
              onChange={(e) => onSettingsChange({ protocol: e.target.value as Protocol })}
              disabled={connectionState === 'connected'}
            >
              <option value="auto">Auto</option>
              <option value="nmea">NMEA</option>
              <option value="ubx">UBX</option>
            </select>
          </div>

          {error && <div className={styles.error}>{error}</div>}

          <div className={styles.actions}>
            {connectionState === 'connected' ? (
              <button className={`${styles.btn} ${styles.btnDanger}`} onClick={onDisconnect}>
                Disconnect
              </button>
            ) : (
              <button
                className={`${styles.btn} ${styles.btnPrimary}`}
                onClick={() => {
                  onConnect(baudRate, protocol);
                  setOpen(false);
                }}
                disabled={!isSupported || connectionState === 'connecting'}
              >
                Connect
              </button>
            )}
          </div>

          {/* u-blox section */}
          {connectionState === 'connected' && (
            <div className={styles.ubloxSection}>
              {ubloxDetecting && (
                <div className={styles.detecting}>Detecting u-blox...</div>
              )}
              {ubloxInfo && (
                <>
                  <div className={styles.sectionHeader}>u-blox Module</div>
                  <div className={styles.infoGrid}>
                    <span className={styles.infoLabel}>Model</span>
                    <span className={styles.infoValue}>{ubloxInfo.model}</span>
                    <span className={styles.infoLabel}>Firmware</span>
                    <span className={styles.infoValue}>{ubloxInfo.swVersion}</span>
                    <span className={styles.infoLabel}>Hardware</span>
                    <span className={styles.infoValue}>{ubloxInfo.hwVersion}</span>
                    {ubloxInfo.protocolVersion > 0 && (
                      <>
                        <span className={styles.infoLabel}>Protocol</span>
                        <span className={styles.infoValue}>v{ubloxInfo.protocolVersion}</span>
                      </>
                    )}
                  </div>

                  <div className={styles.sectionHeader}>Module Settings</div>

                  <div className={styles.field}>
                    <label className={styles.fieldLabel}>Update Rate</label>
                    <div className={styles.btnRow}>
                      {[1, 2, 5, 10].map((hz) => (
                        <button
                          key={hz}
                          className={`${styles.btn} ${styles.btnSmall}`}
                          onClick={() => onUbloxUpdateRate?.(hz)}
                        >
                          {hz} Hz
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className={styles.field}>
                    <label className={styles.fieldLabel}>Output Protocol</label>
                    <div className={styles.btnRow}>
                      <button
                        className={`${styles.btn} ${styles.btnSmall}`}
                        onClick={() => onUbloxProtocol?.(false, true)}
                      >
                        NMEA only
                      </button>
                      <button
                        className={`${styles.btn} ${styles.btnSmall}`}
                        onClick={() => onUbloxProtocol?.(true, true)}
                      >
                        UBX + NMEA
                      </button>
                      <button
                        className={`${styles.btn} ${styles.btnSmall}`}
                        onClick={() => onUbloxProtocol?.(true, false)}
                      >
                        UBX only
                      </button>
                    </div>
                  </div>

                  <div className={styles.field}>
                    <button
                      className={`${styles.btn} ${styles.btnSmall} ${styles.btnAccent}`}
                      onClick={onUbloxEnableNav}
                    >
                      Enable UBX NAV messages
                    </button>
                  </div>

                  <div className={styles.field}>
                    <button
                      className={`${styles.btn} ${styles.btnSmall} ${styles.btnWarn}`}
                      onClick={onUbloxSave}
                    >
                      Save config to flash
                    </button>
                  </div>
                </>
              )}
              {!ubloxDetecting && !ubloxInfo && (
                <div className={styles.infoMuted}>Not a u-blox module (or UBX input disabled)</div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
