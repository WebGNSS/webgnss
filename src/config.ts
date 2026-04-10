export const mapConfig = {
  tileUrl: import.meta.env.VITE_TILE_URL || 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
  tileAttribution: import.meta.env.VITE_TILE_ATTRIBUTION || '&copy; OpenStreetMap contributors',
  maxZoom: Number(import.meta.env.VITE_TILE_MAX_ZOOM) || 19,
};

export const baudRates = [4800, 9600, 19200, 38400, 57600, 115200, 230400] as const;
export type BaudRate = (typeof baudRates)[number];

export const defaultBaudRate: BaudRate = 9600;

export const constellationColors: Record<string, string> = {
  GPS: '#4CAF50',
  GLONASS: '#F44336',
  Galileo: '#2196F3',
  BeiDou: '#FF9800',
  SBAS: '#9C27B0',
  QZSS: '#009688',
  IMES: '#795548',
  Unknown: '#9E9E9E',
};
