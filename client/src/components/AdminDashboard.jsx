import { useState, useEffect } from 'react';

export default function AdminDashboard({ user, onClose }) {
  const [stats, setStats] = useState({ userCount: '—', letterCount: '—' });
  const [users, setUsers] = useState([]);
  const [showUsers, setShowUsers] = useState(false);
  const [loading, setLoading] = useState(false);
  const adminToken = user?.adminToken;

  useEffect(() => { fetchStats(); }, []);

  async function fetchStats() {
    if (!adminToken) return;
    try {
      const res = await fetch('/api/admin/stats', {
        headers: { 'Authorization': 'Bearer ' + adminToken }
      });
      const data = await res.json();
      if (data.success) setStats({ userCount: data.userCount, letterCount: data.letterCount });
    } catch {}
  }

  async function fetchUsers() {
    if (!adminToken) return;
    setLoading(true);
    try {
      const res = await fetch('/api/admin/users', {
        headers: { 'Authorization': 'Bearer ' + adminToken }
      });
      const data = await res.json();
      if (data.success) { setUsers(data.users || []); setShowUsers(true); }
    } catch {} finally { setLoading(false); }
  }

  return (
    <div className="fixed inset-0 bg-slate-900/95 z-50 flex flex-col items-center justify-center text-white">
      <h2 className="text-3xl font-black text-yellow-400 mb-2" style={{ fontFamily: 'Playfair Display, serif' }}>
        ADMIN CONTROL ROOM
      </h2>
      <p className="text-slate-400 text-sm mb-8">System Overview & Statistics</p>

      <div className="flex gap-6 mb-8">
        <button
          onClick={fetchUsers}
          className="bg-white/10 hover:bg-white/20 border border-white/20 rounded-2xl p-8 text-center w-48 cursor-pointer transition-all"
        >
          <i className="fas fa-users text-4xl text-blue-400 mb-2 block"></i>
          <div className="text-5xl font-black mb-1">{stats.userCount}</div>
          <div className="text-sm text-slate-300">Total Users</div>
        </button>
        <div className="bg-white/10 border border-white/20 rounded-2xl p-8 text-center w-48">
          <i className="fas fa-file-alt text-4xl text-green-400 mb-2 block"></i>
          <div className="text-5xl font-black mb-1">{stats.letterCount}</div>
          <div className="text-sm text-slate-300">Letters Generated</div>
        </div>
      </div>

      {/* User List */}
      {showUsers && (
        <div className="bg-slate-800 rounded-2xl border border-slate-700 w-[90%] max-w-lg max-h-72 overflow-y-auto mb-6">
          <div className="sticky top-0 bg-slate-800 px-4 py-3 border-b border-slate-700 flex justify-between items-center">
            <h3 className="font-bold text-yellow-400">👥 Registered Users</h3>
            <button onClick={() => setShowUsers(false)} className="text-slate-400 hover:text-white text-xl">×</button>
          </div>
          <div className="p-4">
            {loading && <p className="text-center text-slate-400 text-sm">Loading...</p>}
            {users.map(u => (
              <div key={u._id} className="flex items-center gap-3 border-l-4 border-blue-500 bg-white/5 rounded-lg px-3 py-2 mb-2">
                <img src={u.photo || 'https://ui-avatars.com/api/?name=User'} alt=""
                  className="w-9 h-9 rounded-full object-cover"
                  onError={e => { e.target.src = 'https://ui-avatars.com/api/?name=User'; }} />
                <div>
                  <div className="font-bold text-sm">{u.name}</div>
                  <div className="text-slate-400 text-xs">{u.email}</div>
                  <div className="text-slate-500 text-[10px]">Joined: {u.createdAt ? new Date(u.createdAt).toLocaleDateString() : '—'}</div>
                </div>
              </div>
            ))}
            {!loading && users.length === 0 && <p className="text-center text-slate-400">No users found.</p>}
          </div>
        </div>
      )}

      <button onClick={onClose}
        className="bg-red-500 hover:bg-red-600 text-white font-bold px-10 py-3 rounded-full transition-all">
        Exit Dashboard
      </button>
    </div>
  );
}
