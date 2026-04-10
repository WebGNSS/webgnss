export interface DMS {
  degrees: number;
  minutes: number;
  seconds: number;
  direction: string;
}

export function ddToDms(dd: number, isLon: boolean): DMS {
  const dir = isLon ? (dd >= 0 ? 'E' : 'W') : (dd >= 0 ? 'N' : 'S');
  const abs = Math.abs(dd);
  const degrees = Math.floor(abs);
  const minFloat = (abs - degrees) * 60;
  const minutes = Math.floor(minFloat);
  const seconds = (minFloat - minutes) * 60;
  return { degrees, minutes, seconds: Math.round(seconds * 1000) / 1000, direction: dir };
}

export function dmsToString(dms: DMS): string {
  return `${dms.degrees}° ${dms.minutes}' ${dms.seconds.toFixed(3)}" ${dms.direction}`;
}

export function formatDD(dd: number, decimals = 7): string {
  return dd.toFixed(decimals);
}

export function formatAccuracy(meters: number): string {
  if (meters < 0.01) return `${(meters * 1000).toFixed(1)} mm`;
  if (meters < 1) return `${(meters * 100).toFixed(1)} cm`;
  if (meters < 10) return `${meters.toFixed(2)} m`;
  if (meters < 100) return `${meters.toFixed(1)} m`;
  return `${Math.round(meters)} m`;
}
