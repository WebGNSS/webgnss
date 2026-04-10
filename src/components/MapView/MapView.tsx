import { useEffect, useRef } from 'react';
import { MapContainer, TileLayer, Marker, Polyline, useMap } from 'react-leaflet';
import L from 'leaflet';
import { useGNSSState } from '../../hooks/useGNSS';
import { mapConfig } from '../../config';
import 'leaflet/dist/leaflet.css';
import styles from './MapView.module.css';

// Fix default marker icon
const defaultIcon = L.icon({
  iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
  iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
  shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [1, -34],
  shadowSize: [41, 41],
});

function MapResizeHandler() {
  const map = useMap();
  const containerRef = useRef(map.getContainer().parentElement);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const observer = new ResizeObserver(() => {
      map.invalidateSize();
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [map]);

  return null;
}

function MapUpdater({ autoCenter }: { autoCenter: boolean }) {
  const map = useMap();
  const { state } = useGNSSState();
  const hasCenteredRef = useRef(false);

  useEffect(() => {
    if (state.position && autoCenter) {
      const { lat, lon } = state.position;
      if (!hasCenteredRef.current) {
        map.setView([lat, lon], 15);
        hasCenteredRef.current = true;
      } else {
        map.panTo([lat, lon]);
      }
    }
  }, [state.position, autoCenter, map]);

  return null;
}

interface MapViewProps {
  autoCenter: boolean;
}

export function MapView({ autoCenter }: MapViewProps) {
  const { state } = useGNSSState();
  const mapDivRef = useRef<HTMLDivElement>(null);

  const trackLatLngs: [number, number][] = state.trackPoints.map((p) => [p.lat, p.lon]);

  return (
    <div className={styles.container}>
      <div className={styles.header}>Map View</div>
      <div className={styles.map} ref={mapDivRef}>
        <MapContainer
          center={[0, 0]}
          zoom={3}
          className={styles.leaflet}
          attributionControl={true}
        >
          <TileLayer
            url={mapConfig.tileUrl}
            attribution={mapConfig.tileAttribution}
            maxZoom={mapConfig.maxZoom}
          />
          <MapResizeHandler />
          <MapUpdater autoCenter={autoCenter} />
          {state.position && (
            <Marker
              position={[state.position.lat, state.position.lon]}
              icon={defaultIcon}
            />
          )}
          {trackLatLngs.length > 1 && (
            <Polyline
              positions={trackLatLngs}
              pathOptions={{ color: '#4CAF50', weight: 3, opacity: 0.7 }}
            />
          )}
        </MapContainer>
      </div>
    </div>
  );
}
