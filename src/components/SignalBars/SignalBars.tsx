import { useMemo } from 'react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell } from 'recharts';
import { useGNSSState } from '../../hooks/useGNSS';
import { constellationColors } from '../../config';
import styles from './SignalBars.module.css';

export function SignalBars() {
  const { state } = useGNSSState();

  const data = useMemo(() => {
    return state.satellites
      .filter((s) => s.snr != null)
      .sort((a, b) => {
        // Sort by constellation, then by svId
        if (a.gnssId !== b.gnssId) return a.gnssId.localeCompare(b.gnssId);
        return a.svId - b.svId;
      })
      .map((s) => ({
        name: `${s.gnssId[0]}${s.svId}`,
        snr: s.snr ?? 0,
        gnssId: s.gnssId,
        svId: s.svId,
        used: s.used,
      }));
  }, [state.satellites]);

  return (
    <div className={styles.container}>
      <div className={styles.header}>Satellite Signal View</div>
      <div className={styles.chart}>
        {data.length === 0 ? (
          <div className={styles.empty}>No satellite signals</div>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} margin={{ top: 8, right: 8, bottom: 4, left: -10 }}>
              <XAxis
                dataKey="name"
                tick={{ fontSize: 10, fill: '#888' }}
                interval={0}
                angle={-45}
                textAnchor="end"
                height={40}
              />
              <YAxis
                domain={[0, 55]}
                tick={{ fontSize: 10, fill: '#888' }}
                label={{ value: 'SNR (dB-Hz)', angle: -90, position: 'insideLeft', style: { fontSize: 10, fill: '#888' }, offset: 20 }}
              />
              <Tooltip
                cursor={false}
                contentStyle={{ background: '#242429', border: '1px solid #3a3a44', borderRadius: 4, fontSize: 12, color: '#e4e4e8' }}
                labelStyle={{ color: '#9a9aa6' }}
                itemStyle={{ color: '#e4e4e8' }}
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                formatter={(value: any, _name: any, props: any) => [
                  `${value} dB-Hz${props.payload.used ? ' (used)' : ''}`,
                  `${props.payload.gnssId} ${props.payload.svId}`,
                ]}
              />
              <Bar dataKey="snr" radius={[2, 2, 0, 0]}>
                {data.map((entry, index) => (
                  <Cell
                    key={index}
                    fill={constellationColors[entry.gnssId] ?? constellationColors.Unknown}
                    opacity={entry.used ? 1 : 0.5}
                  />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        )}
      </div>
    </div>
  );
}
