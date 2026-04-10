import { useState, useCallback } from 'react';
import type { BaudRate } from '../config';
import { defaultBaudRate } from '../config';
import type { Protocol } from '../types/serial';

interface Settings {
  baudRate: BaudRate;
  protocol: Protocol;
  autoCenter: boolean;
  mapZoom: number;
}

const STORAGE_KEY = 'webgnss-settings';

function loadSettings(): Settings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return { ...defaultSettings, ...JSON.parse(raw) };
  } catch { /* ignore */ }
  return defaultSettings;
}

const defaultSettings: Settings = {
  baudRate: defaultBaudRate,
  protocol: 'auto',
  autoCenter: true,
  mapZoom: 3,
};

export function useSettings() {
  const [settings, setSettingsState] = useState<Settings>(loadSettings);

  const setSettings = useCallback((update: Partial<Settings>) => {
    setSettingsState((prev) => {
      const next = { ...prev, ...update };
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch { /* ignore */ }
      return next;
    });
  }, []);

  return { settings, setSettings };
}
