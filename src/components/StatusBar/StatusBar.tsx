import { useRef } from 'react';
import { useGNSSState } from '../../hooks/useGNSS';
import { formatDD, formatAccuracy } from '../../utils/coordinates';
import styles from './StatusBar.module.css';

// Simple exponential moving average
function useSmoothed(value: number | null | undefined, alpha = 0.3): number | null {
  const ref = useRef<number | null>(null);
  if (value == null) return ref.current;
  if (ref.current == null) {
    ref.current = value;
  } else {
    ref.current = ref.current + alpha * (value - ref.current);
  }
  return ref.current;
}

export function StatusBar() {
  const { state } = useGNSSState();
  const { position, fix, velocity, time } = state;

  const lat = useSmoothed(position?.lat, 0.3);
  const lon = useSmoothed(position?.lon, 0.3);
  const alt = useSmoothed(position?.altMSL, 0.2);
  const speed = useSmoothed(velocity?.groundSpeed, 0.2);
  const accuracy = useSmoothed(fix.accuracy, 0.2);

  return (
    <div className={styles.bar}>
      <span className={`${styles.fix} ${fix.type !== 'none' ? styles.fixOk : ''}`}>
        {fix.type.toUpperCase()}
      </span>
      <span className={styles.item}>
        {lat != null && lon != null ? `${formatDD(lat, 6)}, ${formatDD(lon, 6)}` : '-- , --'}
      </span>
      {accuracy != null && (
        <span className={styles.item}>{formatAccuracy(accuracy)}</span>
      )}
      {alt != null && (
        <span className={styles.item}>Alt: {alt.toFixed(1)}m</span>
      )}
      {speed != null && (
        <span className={styles.item}>Spd: {(speed * 3.6).toFixed(1)} km/h</span>
      )}
      <span className={styles.item}>Sats: {fix.numSatsUsed}/{state.satellites.length}</span>
      {time && (
        <span className={styles.item}>{time.toISOString().slice(11, 19)} UTC</span>
      )}
    </div>
  );
}
