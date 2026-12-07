import { createContext, useContext, useEffect, useState } from 'react';
import { api } from '../lib/api';

const FALLBACK = {
  store: { name: 'Celeb Geng', tagline: 'Fame · Loyalty · Respect', email: '', phone: '', address: '', hours: '' },
  social: {}, payments: {}, delivery: { zones: [], free_over: 0 },
};
const SettingsContext = createContext(FALLBACK);

export function SettingsProvider({ children }) {
  const [settings, setSettings] = useState(FALLBACK);
  useEffect(() => { api.get('/api/settings').then(setSettings).catch(() => {}); }, []);
  return <SettingsContext.Provider value={settings}>{children}</SettingsContext.Provider>;
}

export const useSettings = () => useContext(SettingsContext);
