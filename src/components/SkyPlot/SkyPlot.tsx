import { useRef, useEffect } from 'react';
import { useGNSSState } from '../../hooks/useGNSS';
import { constellationColors } from '../../config';
import styles from './SkyPlot.module.css';

export function SkyPlot() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const { state } = useGNSSState();

  useEffect(() => {
    const canvas = canvasRef.current;
    const wrap = wrapRef.current;
    if (!canvas || !wrap) return;

    const resizeObserver = new ResizeObserver(() => {
      const rect = wrap.getBoundingClientRect();
      const size = Math.min(rect.width, rect.height);
      canvas.width = size * devicePixelRatio;
      canvas.height = size * devicePixelRatio;
      canvas.style.width = `${size}px`;
      canvas.style.height = `${size}px`;
      draw();
    });

    resizeObserver.observe(wrap);
    return () => resizeObserver.disconnect();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    draw();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.satellites]);

  function draw() {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    const cx = w / 2;
    const cy = h / 2;
    const radius = Math.min(cx, cy) * 0.85;
    const dpr = devicePixelRatio;

    ctx.clearRect(0, 0, w, h);

    // Background
    ctx.fillStyle = '#1c1c21';
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.fill();

    // Elevation circles (0, 30, 60, 90)
    ctx.strokeStyle = '#2e2e36';
    ctx.lineWidth = 1 * dpr;
    for (const elev of [0, 30, 60]) {
      const r = radius * (1 - elev / 90);
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Elevation labels
    ctx.fillStyle = '#6b6b78';
    ctx.font = `${10 * dpr}px sans-serif`;
    ctx.textAlign = 'center';
    for (const elev of [0, 30, 60, 90]) {
      const r = radius * (1 - elev / 90);
      ctx.fillText(`${elev}°`, cx, cy - r - 3 * dpr);
    }

    // Azimuth lines
    const labels = ['N', 'E', 'S', 'W'];
    for (let i = 0; i < 12; i++) {
      const angle = (i * 30 - 90) * (Math.PI / 180);
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(angle) * radius, cy + Math.sin(angle) * radius);
      ctx.strokeStyle = i % 3 === 0 ? '#3a3a44' : '#2e2e36';
      ctx.stroke();

      // Cardinal labels
      if (i % 3 === 0) {
        const label = labels[i / 3];
        const labelR = radius + 14 * dpr;
        ctx.fillStyle = '#9a9aa6';
        ctx.font = `bold ${12 * dpr}px sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, cx + Math.cos(angle) * labelR, cy + Math.sin(angle) * labelR);
      }
    }

    // Satellites
    for (const sat of state.satellites) {
      if (sat.elevation == null || sat.azimuth == null) continue;

      const r = radius * (1 - sat.elevation / 90);
      const angle = (sat.azimuth - 90) * (Math.PI / 180);
      const x = cx + Math.cos(angle) * r;
      const y = cy + Math.sin(angle) * r;
      const color = constellationColors[sat.gnssId] ?? constellationColors.Unknown;
      const dotRadius = (sat.used ? 8 : 6) * dpr;

      // Dot
      ctx.beginPath();
      ctx.arc(x, y, dotRadius, 0, Math.PI * 2);
      if (sat.used) {
        ctx.fillStyle = color;
        ctx.fill();
      } else {
        ctx.strokeStyle = color;
        ctx.lineWidth = 2 * dpr;
        ctx.stroke();
      }

      // Label
      ctx.fillStyle = '#e4e4e8';
      ctx.font = `${9 * dpr}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.fillText(String(sat.svId), x, y - dotRadius - 2 * dpr);
    }
  }

  return (
    <div className={styles.container}>
      <div className={styles.header}>Satellite Position View</div>
      <div ref={wrapRef} className={styles.canvasWrap}>
        <canvas ref={canvasRef} className={styles.canvas} />
      </div>
      <div className={styles.legend}>
        {Object.entries(constellationColors).filter(([k]) => k !== 'Unknown').map(([name, color]) => (
          <span key={name} className={styles.legendItem}>
            <span className={styles.legendDot} style={{ backgroundColor: color }} />
            {name}
          </span>
        ))}
        <span className={styles.legendSep} />
        <span className={styles.legendItem}>
          <span className={styles.legendDotFilled} />
          Used in fix
        </span>
        <span className={styles.legendItem}>
          <span className={styles.legendDotHollow} />
          Tracked
        </span>
      </div>
    </div>
  );
}
