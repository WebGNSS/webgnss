import { useRef, useEffect } from 'react';
import { useGNSSState } from '../../hooks/useGNSS';
import { ddToDms, dmsToString, formatDD, formatAccuracy } from '../../utils/coordinates';
import styles from './DataView.module.css';

export function DataView() {
  const { state } = useGNSSState();
  const logRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (logRef.current) {
      logRef.current.scrollTop = logRef.current.scrollHeight;
    }
  }, [state.rawSentences]);

  const pos = state.position;
  const vel = state.velocity;
  const fix = state.fix;

  return (
    <div className={styles.container}>
      <div className={styles.header}>Data View</div>
      <div className={styles.content}>
        <table className={styles.table}>
          <tbody>
            <tr>
              <td className={styles.label}>Latitude</td>
              <td className={styles.value}>
                {pos ? `${formatDD(pos.lat)} (${dmsToString(ddToDms(pos.lat, false))})` : '--'}
              </td>
            </tr>
            <tr>
              <td className={styles.label}>Longitude</td>
              <td className={styles.value}>
                {pos ? `${formatDD(pos.lon)} (${dmsToString(ddToDms(pos.lon, true))})` : '--'}
              </td>
            </tr>
            <tr>
              <td className={styles.label}>Altitude (MSL)</td>
              <td className={styles.value}>{pos?.altMSL != null ? `${pos.altMSL.toFixed(1)} m` : '--'}</td>
            </tr>
            <tr>
              <td className={styles.label}>Speed</td>
              <td className={styles.value}>
                {vel ? `${(vel.groundSpeed * 3.6).toFixed(1)} km/h (${vel.groundSpeed.toFixed(2)} m/s)` : '--'}
              </td>
            </tr>
            <tr>
              <td className={styles.label}>Course</td>
              <td className={styles.value}>{vel ? `${vel.course.toFixed(1)}°` : '--'}</td>
            </tr>
            <tr>
              <td className={styles.label}>Fix</td>
              <td className={styles.value}>
                <span className={`${styles.fixBadge} ${fix.type !== 'none' ? styles.fixOk : styles.fixNone}`}>
                  {fix.type.toUpperCase()}
                </span>
              </td>
            </tr>
            <tr>
              <td className={styles.label}>Satellites</td>
              <td className={styles.value}>{fix.numSatsUsed} used / {state.satellites.length} in view</td>
            </tr>
            <tr>
              <td className={styles.label}>Accuracy</td>
              <td className={styles.value}>{fix.accuracy != null ? formatAccuracy(fix.accuracy) : '--'}</td>
            </tr>
            <tr>
              <td className={styles.label}>HDOP / VDOP / PDOP</td>
              <td className={styles.value}>
                {fix.hdop?.toFixed(1) ?? '--'} / {fix.vdop?.toFixed(1) ?? '--'} / {fix.pdop?.toFixed(1) ?? '--'}
              </td>
            </tr>
            <tr>
              <td className={styles.label}>UTC Time</td>
              <td className={styles.value}>{state.time ? state.time.toISOString() : '--'}</td>
            </tr>
          </tbody>
        </table>

        <div className={styles.logHeader}>Raw NMEA</div>
        <div ref={logRef} className={styles.log}>
          {state.rawSentences.map((s, i) => (
            <div key={i} className={styles.logLine}>{s}</div>
          ))}
        </div>
      </div>
    </div>
  );
}
