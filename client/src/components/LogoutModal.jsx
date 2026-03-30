import { auth } from '../firebase.js';
import { signOut } from 'firebase/auth';

export default function LogoutModal({ onCancel, onConfirm }) {
  async function handleLogout() {
    try { await signOut(auth); } catch {}
    onConfirm();
  }

  return (
    <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center" onClick={onCancel}>
      <div
        className="bg-white rounded-2xl p-8 w-80 shadow-2xl text-center"
        onClick={e => e.stopPropagation()}
      >
        <div className="w-14 h-14 bg-red-100 rounded-full flex items-center justify-center mx-auto mb-4">
          <i className="fas fa-sign-out-alt text-red-600 text-2xl"></i>
        </div>
        <h3 className="text-xl font-bold text-slate-800 mb-2">Logout?</h3>
        <p className="text-slate-500 text-sm mb-6">Kya aap logout karna chahte hain?</p>
        <div className="flex gap-3">
          <button
            onClick={onCancel}
            className="flex-1 border border-slate-200 text-slate-600 font-semibold py-2.5 rounded-xl hover:bg-slate-50 transition-all"
          >
            Cancel
          </button>
          <button
            onClick={handleLogout}
            className="flex-1 bg-red-600 hover:bg-red-500 text-white font-bold py-2.5 rounded-xl transition-all"
          >
            Logout
          </button>
        </div>
      </div>
    </div>
  );
}
