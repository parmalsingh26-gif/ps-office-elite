import { useState } from 'react';

export default function AdminModal({ onClose, onLogin }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [status, setStatus] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleAdminLogin(e) {
    e.preventDefault();
    if (!username || !password) { setStatus('❌ Details bharein'); return; }
    setStatus('⏳ Checking...');
    setLoading(true);
    try {
      const res = await fetch('/api/admin-login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password })
      });
      const data = await res.json();
      if (data.success) {
        const user = { ...data.user, adminToken: data.adminToken, authToken: data.adminToken };
        localStorage.setItem('user', JSON.stringify(user));
        onLogin(user);
        onClose();
      } else {
        setStatus('❌ ' + (data.message || 'Wrong credentials'));
      }
    } catch (err) {
      setStatus('❌ Server error');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center" onClick={onClose}>
      <div
        className="bg-white rounded-2xl p-8 w-80 shadow-2xl relative"
        onClick={e => e.stopPropagation()}
      >
        <button onClick={onClose} className="absolute top-3 right-4 text-slate-400 hover:text-slate-600 text-2xl leading-none">×</button>
        <div className="text-center mb-6">
          <div className="w-12 h-12 bg-red-100 rounded-full flex items-center justify-center mx-auto mb-3">
            <i className="fas fa-user-shield text-red-700 text-xl"></i>
          </div>
          <h3 className="text-lg font-bold text-red-800">Admin Access</h3>
        </div>
        <form onSubmit={handleAdminLogin}>
          <input
            type="text" value={username} onChange={e => setUsername(e.target.value)}
            placeholder="Admin Username"
            className="w-full border border-slate-200 rounded-lg px-4 py-2.5 text-sm mb-3 outline-none focus:border-red-400"
          />
          <input
            type="password" value={password} onChange={e => setPassword(e.target.value)}
            placeholder="Secret Password"
            className="w-full border border-slate-200 rounded-lg px-4 py-2.5 text-sm mb-4 outline-none focus:border-red-400"
          />
          <button
            type="submit" disabled={loading}
            className="w-full bg-red-700 hover:bg-red-600 text-white font-bold py-2.5 rounded-lg transition-all disabled:opacity-60"
          >
            {loading ? 'Checking...' : 'Unlock System'}
          </button>
        </form>
        {status && <p className="mt-3 text-xs text-center text-red-500">{status}</p>}
      </div>
    </div>
  );
}
