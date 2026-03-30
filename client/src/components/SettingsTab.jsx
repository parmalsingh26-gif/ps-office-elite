import { useState, useEffect } from 'react';

export default function SettingsTab({ userId, user }) {
  const [name, setName] = useState('');
  const [designation, setDesignation] = useState('');
  const [signatures, setSignatures] = useState([]);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState('');

  const [models, setModels] = useState([]);
  const [aiModel, setAiModel] = useState(localStorage.getItem('psg_ai_model') || 'gemini-2.5-flash');
  const [fallbackModel, setFallbackModel] = useState(localStorage.getItem('psg_fallback_model') || 'gemini-1.5-flash');
  const [pageMargin, setPageMargin] = useState(localStorage.getItem('psg_page_margin') || 'Standard');
  const [fontFamily, setFontFamily] = useState(localStorage.getItem('psg_font_family') || 'Times New Roman');

  const isAdmin = user?.role === 'admin';

  useEffect(() => {
    fetch('/api/models')
      .then(r => r.json())
      .then(data => setModels(data.models || []))
      .catch(() => setModels(['gemini-2.5-flash', 'gemini-1.5-pro', 'gemini-1.5-flash']));
  }, []);

  function updateSetting(key, val, setter) {
    localStorage.setItem(key, val);
    setter(val);
    window.dispatchEvent(new Event('settings-changed'));
  }

  useEffect(() => { loadSignatures(); }, [userId]);

  async function loadSignatures() {
    if (!userId) return;
    try {
      const res = await fetch(`/api/signature/list?userId=${userId}`);
      const data = await res.json();
      setSignatures(Array.isArray(data) ? data : []);
    } catch {}
  }

  async function saveSignature() {
    if (!name.trim()) { setStatus('⚠️ Name required'); return; }
    setSaving(true);
    try {
      await fetch('/api/signature/add', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId, name: name.trim(), designation: designation.trim() })
      });
      setName('');
      setDesignation('');
      setStatus('✅ Signature saved!');
      loadSignatures();
    } catch {
      setStatus('❌ Save failed');
    } finally {
      setSaving(false);
      setTimeout(() => setStatus(''), 2000);
    }
  }

  return (
    <div className="p-4">
      <span className="section-head">Signature Bank</span>
      <p className="text-[11px] text-slate-500 mb-3">Officers ki details save karein quick access ke liye.</p>

      <label className="field-label">Name:</label>
      <input value={name} onChange={e => setName(e.target.value)}
        placeholder="Officer Name" className="field-input" />
      <label className="field-label">Designation:</label>
      <input value={designation} onChange={e => setDesignation(e.target.value)}
        placeholder="Designation" className="field-input" />
      <button
        onClick={saveSignature} disabled={saving}
        className="w-full bg-amber-500 hover:bg-amber-600 text-black font-bold py-2 rounded-lg text-sm transition-all disabled:opacity-60 flex items-center justify-center gap-2 mb-3"
      >
        ➕ Add to Bank
      </button>
      {status && <p className="text-center text-xs text-slate-600 mb-2">{status}</p>}

      {/* Signature List */}
      <div className="border-t border-slate-200 pt-3 mt-1">
        {signatures.length === 0 && (
          <p className="text-center text-slate-400 text-sm py-4">No signatures saved yet.</p>
        )}
        {signatures.map(sig => (
          <div key={sig.id} className="flex items-center justify-between bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 mb-2">
            <div>
              <p className="text-[12px] font-bold text-slate-800">{sig.name}</p>
              <p className="text-[11px] text-slate-500">{sig.designation}</p>
            </div>
          </div>
        ))}
      </div>
      <div className="mt-8 border-t border-slate-200 pt-4 pb-10">
        <span className="section-head text-indigo-600"><i className="fas fa-sliders-h"></i> Advanced Options</span>
        <p className="text-[11px] text-slate-500 mb-3">Page layout & font apply to PDF and Print. All options below are active.</p>
        
        <div className="space-y-3">
          {isAdmin && (
            <>
              <div className="flex items-center justify-between text-sm bg-white p-3 rounded border border-slate-200">
                <span className="font-bold text-slate-700">Primary AI Model</span>
                <select value={aiModel} onChange={e => updateSetting('psg_ai_model', e.target.value, setAiModel)} className="text-xs text-slate-700 bg-slate-50 border border-slate-200 px-2 py-1 rounded outline-none cursor-pointer">
                  {(models.length ? models : ['gemini-2.5-flash', 'gemini-1.5-pro', 'gemini-1.5-flash']).map(m => (
                    <option key={m} value={m}>{m}</option>
                  ))}
                </select>
              </div>
              <div className="flex items-center justify-between text-sm bg-white p-3 rounded border border-slate-200">
                <span className="font-bold text-slate-700">Fallback Model (auto switch on limit)</span>
                <select value={fallbackModel} onChange={e => updateSetting('psg_fallback_model', e.target.value, setFallbackModel)} className="text-xs text-slate-700 bg-slate-50 border border-slate-200 px-2 py-1 rounded outline-none cursor-pointer">
                  {(models.length ? models : ['gemini-2.5-flash', 'gemini-1.5-pro', 'gemini-1.5-flash']).map(m => (
                    <option key={m} value={m}>{m}</option>
                  ))}
                </select>
              </div>
            </>
          )}
          <div className="flex items-center justify-between text-sm bg-white p-3 rounded border border-slate-200">
            <span className="font-bold text-slate-700">Page Margins (PDF/Print)</span>
            <select value={pageMargin} onChange={e => updateSetting('psg_page_margin', e.target.value, setPageMargin)} className="text-xs text-slate-700 bg-slate-50 border border-slate-200 px-2 py-1 rounded outline-none cursor-pointer">
               <option value="Standard">Standard (Normal)</option>
               <option value="Narrow">Narrow</option>
               <option value="Wide">Wide</option>
            </select>
          </div>
          <div className="flex items-center justify-between text-sm bg-white p-3 rounded border border-slate-200">
            <span className="font-bold text-slate-700">Default Font Family</span>
            <select value={fontFamily} onChange={e => updateSetting('psg_font_family', e.target.value, setFontFamily)} className="text-xs text-slate-700 bg-slate-50 border border-slate-200 px-2 py-1 rounded outline-none cursor-pointer">
               <option value="Times New Roman">Times New Roman</option>
               <option value="Arial">Arial</option>
               <option value="Calibri">Calibri</option>
            </select>
          </div>
        </div>
      </div>
    </div>
  );
}
