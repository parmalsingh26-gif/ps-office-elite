import { useState, useEffect } from 'react';
import { authHeaders } from '../utils/auth.js';

function ToggleRow({ label, hint, checked, onChange }) {
  return (
    <label className="flex items-start justify-between gap-3 text-sm bg-white p-3 rounded border border-slate-200 cursor-pointer hover:bg-slate-50/80">
      <span>
        <span className="font-bold text-slate-700 block">{label}</span>
        {hint && <span className="text-[11px] text-slate-500">{hint}</span>}
      </span>
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="mt-1 w-4 h-4 accent-indigo-600 shrink-0"
      />
    </label>
  );
}

function SelectRow({ label, hint, value, options, onChange }) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-sm bg-white p-3 rounded border border-slate-200">
      <span>
        <span className="font-bold text-slate-700 block">{label}</span>
        {hint && <span className="text-[11px] text-slate-500">{hint}</span>}
      </span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="text-xs text-slate-700 bg-slate-50 border border-slate-200 px-2 py-1.5 rounded outline-none cursor-pointer max-w-[200px]"
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>{o.label}</option>
        ))}
      </select>
    </div>
  );
}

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

  const [showMetaAlways, setShowMetaAlways] = useState(localStorage.getItem('psg_show_meta_always') !== '0');
  const [showSignatureAlways, setShowSignatureAlways] = useState(localStorage.getItem('psg_show_signature_always') !== '0');
  const [showExtrasAlways, setShowExtrasAlways] = useState(localStorage.getItem('psg_show_extras_always') === '1');
  const [spellcheck, setSpellcheck] = useState(localStorage.getItem('psg_spellcheck') !== '0');
  const [pdfQuality, setPdfQuality] = useState(localStorage.getItem('psg_pdf_quality') || '0.78');
  const [pdfScale, setPdfScale] = useState(localStorage.getItem('psg_pdf_scale') || '1.5');
  const [editorMinHeight, setEditorMinHeight] = useState(localStorage.getItem('psg_editor_min_height') || '360');
  const [watermarkOpacity, setWatermarkOpacity] = useState(localStorage.getItem('psg_watermark_opacity') || '0.1');
  const [autoFocusEditor, setAutoFocusEditor] = useState(localStorage.getItem('psg_auto_focus_editor') === '1');
  const [compactToolbar, setCompactToolbar] = useState(localStorage.getItem('psg_compact_toolbar') === '1');
  const [previewZoom, setPreviewZoom] = useState(localStorage.getItem('psg_preview_zoom') || '100');
  const [paperShadowStrong, setPaperShadowStrong] = useState(localStorage.getItem('psg_paper_shadow_strong') === '1');
  const [pageBorder, setPageBorder] = useState(localStorage.getItem('psg_page_border') === '1');
  const [wordIncludeWatermark, setWordIncludeWatermark] = useState(localStorage.getItem('psg_word_include_watermark') !== '0');
  const [smarterPaste, setSmarterPaste] = useState(localStorage.getItem('psg_smarter_paste') === '1');
  const [autosaveDraftSec, setAutosaveDraftSec] = useState(localStorage.getItem('psg_autosave_draft_sec') || '0');
  const [keyboardHint, setKeyboardHint] = useState(localStorage.getItem('psg_keyboard_hint') === '1');
  const [dblClickHint, setDblClickHint] = useState(localStorage.getItem('psg_dblclick_hint') !== '0');
  const [bodyTextAlign, setBodyTextAlign] = useState(localStorage.getItem('psg_body_text_align') || 'justify');
  const [tabInsertsSpaces, setTabInsertsSpaces] = useState(localStorage.getItem('psg_tab_inserts_spaces') === '1');
  const [defaultLineSpacing, setDefaultLineSpacing] = useState(localStorage.getItem('psg_default_line_spacing') || '1.2');

  const isAdmin = user?.role === 'admin';

  useEffect(() => {
    fetch('/api/models')
      .then((r) => r.json())
      .then((data) => setModels(data.models || []))
      .catch(() => setModels(['gemini-2.5-flash', 'gemini-1.5-pro', 'gemini-1.5-flash']));
  }, []);

  function updateSetting(key, val, setter) {
    localStorage.setItem(key, val);
    if (setter) setter(val);
    window.dispatchEvent(new Event('settings-changed'));
  }

  function boolToStorage(on) {
    return on ? '1' : '0';
  }

  useEffect(() => { loadSignatures(); }, [userId]);

  async function loadSignatures() {
    try {
      const res = await fetch(`/api/signature/list`, { headers: authHeaders({}) });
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
        headers: authHeaders(),
        body: JSON.stringify({ name: name.trim(), designation: designation.trim() })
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
    <div className="p-4 pb-24">
      <span className="section-head">Signature Bank</span>
      <p className="text-[11px] text-slate-500 mb-3">Officers ki details save karein quick access ke liye.</p>

      <label className="field-label">Name:</label>
      <input value={name} onChange={(e) => setName(e.target.value)}
        placeholder="Officer Name" className="field-input" />
      <label className="field-label">Designation:</label>
      <input value={designation} onChange={(e) => setDesignation(e.target.value)}
        placeholder="Designation" className="field-input" />
      <button
        onClick={saveSignature} disabled={saving}
        className="w-full bg-amber-500 hover:bg-amber-600 text-black font-bold py-2 rounded-lg text-sm transition-all disabled:opacity-60 flex items-center justify-center gap-2 mb-3"
      >
        ➕ Add to Bank
      </button>
      {status && <p className="text-center text-xs text-slate-600 mb-2">{status}</p>}

      <div className="border-t border-slate-200 pt-3 mt-1">
        {signatures.length === 0 && (
          <p className="text-center text-slate-400 text-sm py-4">No signatures saved yet.</p>
        )}
        {signatures.map((sig) => (
          <div key={sig.id} className="flex items-center justify-between bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 mb-2">
            <div>
              <p className="text-[12px] font-bold text-slate-800">{sig.name}</p>
              <p className="text-[11px] text-slate-500">{sig.designation}</p>
            </div>
          </div>
        ))}
      </div>

      <div className="mt-8 border-t border-slate-200 pt-4">
        <span className="section-head text-indigo-600"><i className="fas fa-sliders-h" /> Advanced Options</span>
        <p className="text-[11px] text-slate-500 mb-3">
          25+ options — letter editor, PDF/Word export, aur manual typing experience. Badalne par turant apply.
        </p>

        <div className="space-y-2 max-h-[70vh] overflow-y-auto pr-1">
          {isAdmin && (
            <>
              <div className="flex items-center justify-between text-sm bg-white p-3 rounded border border-slate-200">
                <span className="font-bold text-slate-700">Primary AI Model</span>
                <select value={aiModel} onChange={(e) => updateSetting('psg_ai_model', e.target.value, setAiModel)} className="text-xs text-slate-700 bg-slate-50 border border-slate-200 px-2 py-1 rounded outline-none cursor-pointer">
                  {(models.length ? models : ['gemini-2.5-flash', 'gemini-1.5-pro', 'gemini-1.5-flash']).map((m) => (
                    <option key={m} value={m}>{m}</option>
                  ))}
                </select>
              </div>
              <div className="flex items-center justify-between text-sm bg-white p-3 rounded border border-slate-200">
                <span className="font-bold text-slate-700">Fallback Model (auto switch on limit)</span>
                <select value={fallbackModel} onChange={(e) => updateSetting('psg_fallback_model', e.target.value, setFallbackModel)} className="text-xs text-slate-700 bg-slate-50 border border-slate-200 px-2 py-1 rounded outline-none cursor-pointer">
                  {(models.length ? models : ['gemini-2.5-flash', 'gemini-1.5-pro', 'gemini-1.5-flash']).map((m) => (
                    <option key={m} value={m}>{m}</option>
                  ))}
                </select>
              </div>
            </>
          )}

          <SelectRow
            label="Page margins (PDF / Print)"
            value={pageMargin}
            onChange={(v) => updateSetting('psg_page_margin', v, setPageMargin)}
            options={[
              { value: 'Standard', label: 'Standard' },
              { value: 'Narrow', label: 'Narrow' },
              { value: 'Wide', label: 'Wide' },
            ]}
          />
          <SelectRow
            label="Default font family"
            value={fontFamily}
            onChange={(v) => updateSetting('psg_font_family', v, setFontFamily)}
            options={[
              { value: 'Times New Roman', label: 'Times New Roman' },
              { value: 'Arial', label: 'Arial' },
              { value: 'Calibri', label: 'Calibri' },
            ]}
          />

          <ToggleRow
            label="Hamesha Letter No. & Date row dikhao"
            hint="Manual typing ke liye khali fields bhi dikhenge."
            checked={showMetaAlways}
            onChange={(v) => updateSetting('psg_show_meta_always', boolToStorage(v), setShowMetaAlways)}
          />
          <ToggleRow
            label="Hamesha signature block dikhao"
            hint="Name / designation khud type kar sakte hain."
            checked={showSignatureAlways}
            onChange={(v) => updateSetting('psg_show_signature_always', boolToStorage(v), setShowSignatureAlways)}
          />
          <ToggleRow
            label="Hamesha Encl / Copy to rows dikhao"
            checked={showExtrasAlways}
            onChange={(v) => updateSetting('psg_show_extras_always', boolToStorage(v), setShowExtrasAlways)}
          />
          <ToggleRow
            label="Browser spellcheck (red underline)"
            checked={spellcheck}
            onChange={(v) => updateSetting('psg_spellcheck', boolToStorage(v), setSpellcheck)}
          />
          <ToggleRow
            label="Paste se sirf plain text (formatting hatao)"
            checked={smarterPaste}
            onChange={(v) => updateSetting('psg_smarter_paste', boolToStorage(v), setSmarterPaste)}
          />
          <ToggleRow
            label="Tab key → 4 spaces (letter body)"
            checked={tabInsertsSpaces}
            onChange={(v) => updateSetting('psg_tab_inserts_spaces', boolToStorage(v), setTabInsertsSpaces)}
          />
          <ToggleRow
            label="Page load par editor auto-focus"
            checked={autoFocusEditor}
            onChange={(v) => updateSetting('psg_auto_focus_editor', boolToStorage(v), setAutoFocusEditor)}
          />
          <ToggleRow
            label="Compact formatting toolbar"
            checked={compactToolbar}
            onChange={(v) => updateSetting('psg_compact_toolbar', boolToStorage(v), setCompactToolbar)}
          />
          <ToggleRow
            label="Zoradar paper shadow (preview)"
            checked={paperShadowStrong}
            onChange={(v) => updateSetting('psg_paper_shadow_strong', boolToStorage(v), setPaperShadowStrong)}
          />
          <ToggleRow
            label="Paper par dark border"
            checked={pageBorder}
            onChange={(v) => updateSetting('psg_page_border', boolToStorage(v), setPageBorder)}
          />
          <ToggleRow
            label="Word export mein watermark shamil karo"
            checked={wordIncludeWatermark}
            onChange={(v) => updateSetting('psg_word_include_watermark', boolToStorage(v), setWordIncludeWatermark)}
          />
          <ToggleRow
            label="Keyboard shortcuts hint (toolbar ke neeche)"
            checked={keyboardHint}
            onChange={(v) => updateSetting('psg_keyboard_hint', boolToStorage(v), setKeyboardHint)}
          />
          <ToggleRow
            label="Double-click hint line (preview ke upar)"
            checked={dblClickHint}
            onChange={(v) => updateSetting('psg_dblclick_hint', boolToStorage(v), setDblClickHint)}
          />

          <SelectRow
            label="PDF JPEG quality"
            hint="Zyaada = bada file, zyaada clear."
            value={pdfQuality}
            onChange={(v) => updateSetting('psg_pdf_quality', v, setPdfQuality)}
            options={[
              { value: '0.55', label: 'Lower (chhota file)' },
              { value: '0.7', label: 'Medium' },
              { value: '0.78', label: 'Balanced' },
              { value: '0.92', label: 'High (bada file)' },
            ]}
          />
          <SelectRow
            label="PDF capture scale (sharpness)"
            value={pdfScale}
            onChange={(v) => updateSetting('psg_pdf_scale', v, setPdfScale)}
            options={[
              { value: '1', label: '1× (fast)' },
              { value: '1.25', label: '1.25×' },
              { value: '1.5', label: '1.5× (default)' },
              { value: '2', label: '2× (slow, sharp)' },
            ]}
          />
          <SelectRow
            label="Letter body minimum height (px)"
            value={editorMinHeight}
            onChange={(v) => updateSetting('psg_editor_min_height', v, setEditorMinHeight)}
            options={[
              { value: '220', label: '220' },
              { value: '280', label: '280' },
              { value: '360', label: '360 (default)' },
              { value: '480', label: '480' },
              { value: '600', label: '600' },
            ]}
          />
          <SelectRow
            label="Watermark image opacity"
            value={watermarkOpacity}
            onChange={(v) => updateSetting('psg_watermark_opacity', v, setWatermarkOpacity)}
            options={[
              { value: '0.04', label: '4% (bahut halka)' },
              { value: '0.08', label: '8%' },
              { value: '0.1', label: '10% (default)' },
              { value: '0.14', label: '14%' },
              { value: '0.2', label: '20% (zyaada dikhega)' },
            ]}
          />
          <SelectRow
            label="Preview zoom %"
            value={previewZoom}
            onChange={(v) => updateSetting('psg_preview_zoom', v, setPreviewZoom)}
            options={[
              { value: '85', label: '85%' },
              { value: '100', label: '100%' },
              { value: '110', label: '110%' },
              { value: '125', label: '125%' },
            ]}
          />
          <SelectRow
            label="Default body text align"
            value={bodyTextAlign}
            onChange={(v) => updateSetting('psg_body_text_align', v, setBodyTextAlign)}
            options={[
              { value: 'justify', label: 'Justify (official)' },
              { value: 'left', label: 'Left' },
              { value: 'center', label: 'Center' },
              { value: 'right', label: 'Right' },
            ]}
          />
          <SelectRow
            label="Default line spacing (toolbar sync)"
            hint="Settings save par editor line height update."
            value={defaultLineSpacing}
            onChange={(v) => updateSetting('psg_default_line_spacing', v, setDefaultLineSpacing)}
            options={[
              { value: '1', label: '1' },
              { value: '1.2', label: '1.2' },
              { value: '1.5', label: '1.5' },
              { value: '2', label: '2' },
            ]}
          />
          <SelectRow
            label="Auto-save draft (localStorage)"
            hint="Sirf letter HTML; browser mein safe."
            value={autosaveDraftSec}
            onChange={(v) => updateSetting('psg_autosave_draft_sec', v, setAutosaveDraftSec)}
            options={[
              { value: '0', label: 'Off' },
              { value: '30', label: 'Har 30 sec' },
              { value: '60', label: 'Har 60 sec' },
              { value: '120', label: 'Har 2 min' },
            ]}
          />
        </div>
      </div>
    </div>
  );
}
