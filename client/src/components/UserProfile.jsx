export default function UserProfile({ user, onLogoutClick }) {
  return (
    <div
      className="fixed top-3 right-3 z-[9999] bg-white border border-slate-200 rounded-full px-3 py-1.5 flex items-center gap-2 shadow-lg no-print"
    >
      <img
        src={user.photo || `https://ui-avatars.com/api/?name=${encodeURIComponent(user.name || 'U')}&background=6366f1&color=fff`}
        alt={user.name}
        className="w-8 h-8 rounded-full object-cover border border-slate-200"
        onError={e => { e.target.src = `https://ui-avatars.com/api/?name=${encodeURIComponent(user.name || 'U')}`; }}
      />
      <div className="leading-tight">
        <p className="text-[12px] font-bold text-slate-800 max-w-[120px] truncate">{user.name}</p>
        <p className="text-[10px] text-emerald-600 font-medium">● Verified</p>
      </div>
      <button
        onClick={onLogoutClick}
        className="bg-red-50 hover:bg-red-100 text-red-600 border border-red-200 text-[11px] font-bold px-3 py-1 rounded-full transition-all ml-1"
      >
        EXIT
      </button>
    </div>
  );
}
