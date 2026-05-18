import { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { getWallet } from '../api/wallet.js';
import { useAuth } from './AuthContext.jsx';

const WalletContext = createContext(null);

export function WalletProvider({ children }) {
  const { user } = useAuth();
  const [balance, setBalance] = useState(0);
  const [entries, setEntries] = useState([]);
  const [currency, setCurrency] = useState('INR');
  const [loading, setLoading] = useState(false);

  const refresh = useCallback(async () => {
    if (!user) { setBalance(0); setEntries([]); return; }
    setLoading(true);
    try {
      const data = await getWallet();
      setBalance(data.balance || 0);
      setEntries(data.entries || []);
      setCurrency(data.currency || 'INR');
    } catch { /* silent — wallet is non-critical */ }
    finally { setLoading(false); }
  }, [user]);

  useEffect(() => { refresh(); }, [refresh]);

  return (
    <WalletContext.Provider value={{ balance, entries, currency, loading, refresh }}>
      {children}
    </WalletContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useWallet() {
  const ctx = useContext(WalletContext);
  if (!ctx) throw new Error('useWallet must be used within WalletProvider');
  return ctx;
}
