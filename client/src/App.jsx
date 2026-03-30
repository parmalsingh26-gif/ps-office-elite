import { useState, useCallback } from 'react';
import LoginScreen from './components/LoginScreen.jsx';
import AppLayout from './components/AppLayout.jsx';

export default function App() {
  const [user, setUser] = useState(() => {
    try { return JSON.parse(localStorage.getItem('user')); } catch { return null; }
  });

  const handleLogin = useCallback((u) => {
    localStorage.setItem('user', JSON.stringify(u));
    setUser(u);
  }, []);

  const handleLogout = useCallback(() => {
    localStorage.removeItem('user');
    sessionStorage.clear();
    setUser(null);
  }, []);

  if (!user) return <LoginScreen onLogin={handleLogin} />;
  return <AppLayout user={user} onLogout={handleLogout} />;
}
