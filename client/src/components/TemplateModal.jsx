import { useState } from 'react';
import { authHeaders } from '../utils/auth.js';

export default function TemplateModal({ userId, formValues, onClose }) {
  const [title, setTitle] = useState('');
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState('');

  async function saveTemplate() {
    if (!title.trim()) { setStatus('⚠️ Template name required'); return; }
    setSaving(true);
    try {
      const res = await fetch('/api/templates/add', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({
          title: title.trim(),
          docType: formValues?.docType || 'Letter',
          subject: formValues?.subject || '',
          roughPoints: formValues?.roughPoints || ''
        })
      });
      const data = await res.json();
      if (data.success) {
        setStatus('✅ Saved!');
        setTimeout(onClose, 800);
      } else {
        setStatus('❌ ' + (data.message || 'Save failed'));
      }
    } catch {
      setStatus('❌ Server error');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center" onClick={onClose}>
      <div className="bg-white rounded-2xl p-6 w-80 shadow-2xl" onClick={e => e.stopPropagation()}>
        <h4 className="text-base font-bold text-slate-800 mb-4">💾 Save as Quick Template</h4>
        <input
          value={title} onChange={e => setTitle(e.target.value)}
          placeholder="Template name (e.g. Weekly Report)"
          className="w-full border border-slate-200 rounded-lg px-4 py-2.5 text-sm mb-4 outline-none focus:border-amber-400"
        />
        {formValues?.subject && <p className="text-xs text-slate-500 mb-3">Subject: {formValues.subject}</p>}
        <div className="flex gap-2">
          <button onClick={onClose} className="flex-1 border border-slate-200 text-slate-500 font-semibold py-2 rounded-xl text-sm hover:bg-slate-50 transition-all">Cancel</button>
          <button onClick={saveTemplate} disabled={saving}
            className="flex-1 bg-amber-500 hover:bg-amber-600 text-black font-bold py-2 rounded-xl text-sm transition-all disabled:opacity-60">
            Save
          </button>
        </div>
        {status && <p className="mt-2 text-center text-xs text-slate-600">{status}</p>}
      </div>
    </div>
  );
}
