import { createContext, useContext, useState, useEffect } from 'react';
import { getPublicSettings } from '../api/settings.js';
import { installPixels } from '../lib/pixels.js';

const StoreSettingsContext = createContext(null);

export function StoreSettingsProvider({ children }) {
  const [settings, setSettings] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    getPublicSettings()
      .then((data) => {
        setSettings(data);
        // Install marketing pixels once settings are known (no-op if analyticsEnabled is false)
        installPixels(data);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  return (
    <StoreSettingsContext.Provider value={{ settings, loading }}>
      {children}
    </StoreSettingsContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useStoreSettings() {
  const ctx = useContext(StoreSettingsContext);
  if (!ctx) throw new Error('useStoreSettings must be used within StoreSettingsProvider');
  return ctx;
}
