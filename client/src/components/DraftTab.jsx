import { useState, useEffect, useRef } from 'react';
import { authHeaders } from '../utils/auth.js';

const DOC_TYPES = ['Letter', 'Memo', 'Note', 'Proposal'];
const ORG_TYPES = [
  { val: 'None', label: 'None (No Header)' },
  { val: 'Manual', label: 'Manual (Custom Header)' },
  { val: 'Western Railway', label: 'Western Railway' },
  { val: 'Eastern Railway', label: 'Eastern Railway' },
  { val: 'Northern Railway', label: 'Northern Railway' },
  { val: 'Southern Railway', label: 'Southern Railway' },
  { val: 'Central Railway', label: 'Central Railway' },
  { val: 'North Eastern Railway', label: 'North Eastern Railway' },
  { val: 'North Western Railway', label: 'North Western Railway' },
  { val: 'South Eastern Railway', label: 'South Eastern Railway' },
  { val: 'South Western Railway', label: 'South Western Railway' },
  { val: 'East Central Railway', label: 'East Central Railway' },
  { val: 'North Central Railway', label: 'North Central Railway' },
  { val: 'South Central Railway', label: 'South Central Railway' },
  { val: 'West Central Railway', label: 'West Central Railway' },
  { val: 'East Coast Railway', label: 'East Coast Railway' },
  { val: 'Northeast Frontier Railway', label: 'Northeast Frontier Railway' },
  { val: 'South East Central Railway', label: 'South East Central Railway' },
];
const LANGS = ['English','Hindi','Hinglish','Sanskrit','Bengali','Gujarati','Kannada','Malayalam','Marathi','Odia','Punjabi','Tamil','Telugu','Urdu','Arabic','French','German','Spanish','Portuguese','Chinese','Japanese'];
const TONES = [
  { val: 'Professional', label: '👔 Official' },
  { val: 'Polite', label: '🙏 Polite' },
  { val: 'Strict', label: '⚖️ Strict' },
  { val: 'Urgent', label: '🚨 Urgent' },
];

export default function DraftTab({ userId, user, onGenerated, setIsGenerating, onScanComplete, onOpenTemplateModal, updatePreviewBranding, resetLetterPreview, previewRef }) {
  // Form state
  const [docType, setDocType] = useState('Letter');
  const [customDocType, setCustomDocType] = useState('');
  const [orgType, setOrgType] = useState('None');
  const [customHeader, setCustomHeader] = useState('');
  const [language, setLanguage] = useState('English');
  const [tone, setTone] = useState('Professional');
  const [letterDate, setLetterDate] = useState('');
  const [manualLetterNo, setManualLetterNo] = useState('');
  const [senderName, setSenderName] = useState('');
  const [designation, setDesignation] = useState('');
  const [receiverName, setReceiverName] = useState('');
  const [receiverAddress, setReceiverAddress] = useState('');
  const [subject, setSubject] = useState('');
  const [reference, setReference] = useState('');
  const [roughPoints, setRoughPoints] = useState('');
  const [enclosures, setEnclosures] = useState('');
  const [copyTo, setCopyTo] = useState('');
  const [logoSrc, setLogoSrc] = useState('');
  const [watermarkSrc, setWatermarkSrc] = useState('');
  const [watermarkText, setWatermarkText] = useState('');
  const [generating, setGenerating] = useState(false);
  const [genStatus, setGenStatus] = useState('');
  const [signatures, setSignatures] = useState([]);
  const [systemTemplates, setSystemTemplates] = useState([]);
  const [myTemplates, setMyTemplates] = useState([]);
  const [isListening, setIsListening] = useState(false);
  const scanInputRef = useRef(null);
  const recognitionRef = useRef(null);

  useEffect(() => {
    loadSignatures();
    loadTemplates();

    const handleScanApply = (e) => {
      if (e.detail && e.detail.prompt) {
        setRoughPoints(prev => prev + (prev ? '\n\n' : '') + e.detail.prompt);
      }
    };
    window.addEventListener('scan-apply', handleScanApply);
    return () => window.removeEventListener('scan-apply', handleScanApply);
  }, [userId]);

  useEffect(() => {
    if (setIsGenerating) setIsGenerating(generating);
  }, [generating, setIsGenerating]);

  // Update preview branding when org type or logo changes
  useEffect(() => {
    updatePreviewBranding('orgType', orgType);
    updatePreviewBranding('customHeader', customHeader);
  }, [orgType, customHeader]);

  async function loadSignatures() {
    try {
      const res = await fetch(`/api/signature/list`, { headers: authHeaders({}) });
      const data = await res.json();
      setSignatures(Array.isArray(data) ? data : []);
    } catch {}
  }

  async function loadTemplates() {
    try {
      const res = await fetch(`/api/templates`, { headers: authHeaders({}) });
      const data = await res.json();
      setSystemTemplates(data.system || []);
      setMyTemplates(data.mine || []);
    } catch {}
  }

  function applyTemplate(tpl) {
    if (tpl.docType) setDocType(tpl.docType);
    if (tpl.subject) setSubject(tpl.subject);
    if (tpl.roughPoints) setRoughPoints(tpl.roughPoints);
  }

  async function deleteTemplate(id) {
    try {
      await fetch(`/api/templates/${id}`, { method: 'DELETE', headers: authHeaders({}) });
      loadTemplates();
    } catch {}
  }

  function applySignature(sig) {
    setSenderName(sig.name || '');
    setDesignation(sig.designation || '');
  }

  function handleLogoChange(e) {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = ev => {
      setLogoSrc(ev.target.result);
      updatePreviewBranding('logoSrc', ev.target.result);
    };
    reader.readAsDataURL(file);
  }

  function handleWatermarkImg(e) {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = ev => {
      setWatermarkSrc(ev.target.result);
      setWatermarkText('');
      updatePreviewBranding('watermarkSrc', ev.target.result);
      updatePreviewBranding('watermarkText', '');
    };
    reader.readAsDataURL(file);
  }

  function handleWatermarkText(val) {
    setWatermarkText(val);
    setWatermarkSrc('');
    updatePreviewBranding('watermarkText', val);
    updatePreviewBranding('watermarkSrc', '');
  }

  function clearBranding(type) {
    if (type === 'logo') {
      setLogoSrc('');
      updatePreviewBranding('logoSrc', '');
    } else {
      setWatermarkSrc('');
      setWatermarkText('');
      updatePreviewBranding('watermarkSrc', '');
      updatePreviewBranding('watermarkText', '');
    }
  }

  function toggleVoice() {
    if (isListening) {
      recognitionRef.current?.stop();
      setIsListening(false);
      return;
    }
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) { alert('Voice not supported in this browser'); return; }
    const rec = new SR();
    rec.lang = language === 'Hindi' ? 'hi-IN' : 'en-IN';
    rec.interimResults = false;
    rec.onresult = e => {
      const t = e.results[0][0].transcript;
      setRoughPoints(prev => prev + (prev ? ' ' : '') + t);
    };
    rec.onend = () => setIsListening(false);
    rec.onerror = () => setIsListening(false);
    recognitionRef.current = rec;
    rec.start();
    setIsListening(true);
  }

  async function scanLetter(e) {
    const file = e.target.files[0];
    if (!file) return;
    setGenStatus('🔍 Scanning document...');
    try {
      if (file.type === 'application/pdf') {
        // Load PDF.js dynamically
        if (!window.pdfjsLib || !window.pdfjsLib.getDocument) {
          await loadScript('https://cdnjs.cloudflare.com/ajax/libs/pdf.js/2.16.105/pdf.min.js');
          window.pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/2.16.105/pdf.worker.min.js';
        }
        const arrayBuffer = await file.arrayBuffer();
        const pdf = await window.pdfjsLib.getDocument({ data: arrayBuffer }).promise;
        let text = '';
        for (let i = 1; i <= pdf.numPages; i++) {
          const page = await pdf.getPage(i);
          const content = await page.getTextContent();
          text += content.items.map(item => item.str).join(' ') + '\n';
        }
        setGenStatus('');
        e.target.value = '';
        onScanComplete(text);
      } else {
        // Image — Tesseract OCR
        if (!window.Tesseract) {
          await loadScript('https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js');
        }
        const result = await window.Tesseract.recognize(file, 'eng+hin');
        setGenStatus('');
        e.target.value = '';
        onScanComplete(result.data.text);
      }
    } catch (err) {
      setGenStatus('❌ Scan failed: ' + err.message);
      e.target.value = '';
    }
  }

  function loadScript(src) {
    return new Promise((res, rej) => {
      const s = document.createElement('script');
      s.src = src; s.onload = res; s.onerror = rej;
      document.head.appendChild(s);
    });
  }

  async function generateLetter() {
    // Auth header handles session; no need to send userId
    if (!roughPoints.trim()) { setGenStatus('⚠️ Rough points bharein'); return; }
    setGenerating(true);
    setGenStatus('✨ AI letter generate ho raha hai...');
    try {
      const body = {
        senderName, designation, receiverName, receiverAddress,
        subject, reference, roughPoints,
        userDate: letterDate || '',
        docType, manualLetterNo, customDocType, language,
        orgType, customHeader,
        model: localStorage.getItem('psg_ai_model') || 'gemini-2.5-flash',
        fallbackModel: localStorage.getItem('psg_fallback_model') || 'gemini-1.5-flash'
      };
      const res = await fetch('/api/generate', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify(body)
      });
      const data = await res.json();
      if (data.result && !data.result.startsWith('Rate limit') && !data.result.startsWith('Server')) {
        setGenStatus('✅ Letter generated & saved!');
        onGenerated({
          content: data.result,
          letterNo: data.letterNo,
          letterDate: data.letterDate,
          senderName, designation, receiverName, enclosures, copyTo,
          orgType, customHeader, logoSrc, watermarkSrc, watermarkText
        });
        // Scroll to preview
        if (previewRef?.current) {
          setTimeout(() => previewRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' }), 200);
        }
      } else {
        setGenStatus('❌ ' + (data.result || 'Generation failed'));
      }
    } catch (err) {
      setGenStatus('❌ ' + err.message);
    } finally {
      setGenerating(false);
    }
  }

  function resetForm() {
    if (!window.confirm('Start a new letter? Current inputs will be cleared.')) return;
    setSenderName(''); setDesignation(''); setReceiverName(''); setReceiverAddress('');
    setSubject(''); setReference(''); setRoughPoints(''); setEnclosures(''); setCopyTo('');
    setManualLetterNo(''); setCustomDocType(''); setCustomHeader('');
    setGenStatus('');
    resetLetterPreview?.();
  }

  function swapSenderReceiver() {
    const tmp = senderName;
    setSenderName(receiverName);
    setReceiverName(tmp);
  }

  return (
    <div className="p-4">

      {/* Drafting Mode Header */}
      <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 mb-3">
        <div className="flex justify-between items-center mb-2">
          <span className="text-[11px] font-bold text-slate-500">Drafting Mode</span>
          <button onClick={resetForm} className="bg-emerald-500 hover:bg-emerald-600 text-white text-[11px] font-bold px-3 py-1 rounded-full flex items-center gap-1 transition-all">
            <i className="fas fa-plus"></i> New Letter
          </button>
        </div>

        {/* Doc Type Buttons */}
        <span className="section-head mt-0">🤖 AI Brain Settings</span>
        <div className="flex gap-1 mt-2">
          {DOC_TYPES.map(dt => (
            <button
              key={dt}
              onClick={() => setDocType(dt)}
              className={`flex-1 py-1.5 text-[11px] font-bold rounded border transition-all ${
                docType === dt ? 'bg-slate-900 text-white border-slate-900' : 'bg-white text-slate-500 border-slate-200 hover:border-slate-400'
              }`}
            >
              {dt}
            </button>
          ))}
        </div>
        <input
          type="text" value={customDocType} onChange={e => setCustomDocType(e.target.value)}
          placeholder="Or custom format (e.g., News Report, FIR, Love Letter)"
          className="field-input mt-2"
        />

        {/* Org Type */}
        <label className="field-label mt-2">Organization Type:</label>
        <select value={orgType} onChange={e => setOrgType(e.target.value)} className="field-input">
          {ORG_TYPES.map(o => <option key={o.val} value={o.val}>{o.label}</option>)}
        </select>
        {orgType === 'Manual' && (
          <input type="text" value={customHeader} onChange={e => setCustomHeader(e.target.value)}
            placeholder="Enter Custom Header..." className="field-input" />
        )}

        {/* Language + Tone */}
        <div className="flex gap-2">
          <div className="flex-1">
            <label className="field-label">Language:</label>
            <select value={language} onChange={e => setLanguage(e.target.value)} className="field-input">
              {LANGS.map(l => <option key={l} value={l}>{l}</option>)}
            </select>
          </div>
          <div className="flex-1">
            <label className="field-label">Tone:</label>
            <select value={tone} onChange={e => setTone(e.target.value)} className="field-input">
              {TONES.map(t => <option key={t.val} value={t.val}>{t.label}</option>)}
            </select>
          </div>
        </div>

        {/* Templates */}
        {(systemTemplates.length > 0 || myTemplates.length > 0) && (
          <div className="mt-2">
            <label className="field-label">System Templates (click to fill):</label>
            <div className="flex flex-wrap gap-1.5 mt-1">
              {systemTemplates.map(t => (
                <button key={t._id} onClick={() => applyTemplate(t)}
                  className="text-[10px] bg-blue-50 border border-blue-200 text-blue-700 px-2 py-1 rounded-full hover:bg-blue-100 transition-all">
                  {t.title}
                </button>
              ))}
            </div>
            {myTemplates.length > 0 && (
              <>
                <label className="field-label mt-2">My Templates:</label>
                <div className="flex flex-wrap gap-1.5 mt-1">
                  {myTemplates.map(t => (
                    <div key={t._id} className="flex items-center gap-1">
                      <button onClick={() => applyTemplate(t)}
                        className="text-[10px] bg-amber-50 border border-amber-300 text-amber-800 px-2 py-1 rounded-full hover:bg-amber-100 transition-all">
                        {t.title}
                      </button>
                      <button onClick={() => deleteTemplate(t._id)}
                        className="text-red-400 hover:text-red-600 text-[10px]">×</button>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        )}
      </div>

      {/* 1. Branding */}
      <span className="section-head">1. Branding Setup</span>
      <label className="field-label">Header Logo:</label>
      <div className="flex items-center gap-2 mb-2">
        <input type="file" accept="image/*" onChange={handleLogoChange} className="flex-1 text-xs" />
        {logoSrc && <button onClick={() => clearBranding('logo')} className="text-red-500 font-bold text-sm">❌</button>}
      </div>
      <label className="field-label">Watermark (Image or Text):</label>
      <div className="flex gap-2 mb-2">
        <input type="file" accept="image/*" onChange={handleWatermarkImg} className="flex-1 text-xs" />
        <input type="text" value={watermarkText} onChange={e => handleWatermarkText(e.target.value)}
          placeholder="Text e.g. URGENT" className="field-input mb-0 w-36" />
        {(watermarkSrc || watermarkText) && (
          <button onClick={() => clearBranding('wm')} className="text-red-500 font-bold text-sm">❌</button>
        )}
      </div>

      {/* 2. Letter No & Date */}
      <span className="section-head">2. Letter No. & Date</span>
      <div className="flex flex-col gap-2 mb-3 mt-1">
        <div>
          <label className="field-label">Manual Letter No. (optional):</label>
          <input value={manualLetterNo} onChange={e => setManualLetterNo(e.target.value)}
            placeholder="e.g. E/632/GEN/26/01/99" className="field-input mb-0" />
        </div>
        <div>
          <label className="field-label">Date (optional):</label>
          <input type="date" value={letterDate} onChange={e => setLetterDate(e.target.value)} className="field-input w-full md:w-48 mb-0" />
        </div>
      </div>

      {/* 3. Content */}
      <span className="section-head">3. Letter Content</span>

      {/* Sender + Signature Bank */}
      <div className="flex gap-2 items-end">
        <div className="flex-1">
          <label className="field-label">Sender Name:</label>
          <input value={senderName} onChange={e => setSenderName(e.target.value)}
            placeholder="Sender Name" className="field-input mb-0" />
        </div>
        {signatures.length > 0 && (
          <select
            onChange={e => {
              const sig = signatures.find(s => String(s.id) === e.target.value);
              if (sig) applySignature(sig);
              e.target.value = '';
            }}
            className="field-input mb-0 w-10 text-[10px] bg-white"
            title="Select signature"
          >
            <option value="">⬇</option>
            {signatures.map(s => (
              <option key={s.id} value={s.id}>{s.name}</option>
            ))}
          </select>
        )}
        <button onClick={swapSenderReceiver} title="Swap To/From"
          className="bg-amber-400 hover:bg-amber-500 text-white px-2 py-1.5 rounded text-xs font-bold mb-0 transition-all">
          ⇄
        </button>
      </div>
      <input value={designation} onChange={e => setDesignation(e.target.value)}
        placeholder="Designation" className="field-input" />
      <input value={receiverName} onChange={e => setReceiverName(e.target.value)}
        placeholder="To (Receiver Name)" className="field-input" />
      <input value={receiverAddress} onChange={e => setReceiverAddress(e.target.value)}
        placeholder="Receiver Address" className="field-input" />
      <input value={subject} onChange={e => setSubject(e.target.value)}
        placeholder="Subject" className="field-input" />
      <input value={reference} onChange={e => setReference(e.target.value)}
        placeholder="Reference (Optional)" className="field-input" />

      {/* Scan */}
      <button
        onClick={() => scanInputRef.current?.click()}
        className="w-full bg-purple-600 hover:bg-purple-700 text-white font-bold py-2 rounded-lg flex items-center justify-center gap-2 text-sm transition-all mb-3"
      >
        <i className="fas fa-camera"></i> SCAN LETTER & OPTIONS
      </button>
      <input ref={scanInputRef} type="file" accept="image/*,application/pdf"
        className="hidden" onChange={scanLetter} />

      {/* Rough Points + Voice */}
      <div className="flex justify-between items-center mb-1">
        <label className="field-label mb-0">Rough Points (Speak or Type):</label>
        <button
          onClick={toggleVoice}
          className={`text-[11px] font-bold px-3 py-1 rounded flex items-center gap-1 transition-all ${
            isListening ? 'bg-red-600 text-white animate-pulse' : 'bg-red-500 hover:bg-red-600 text-white'
          }`}
        >
          <i className="fas fa-microphone"></i> {isListening ? 'Stop' : 'Speak'}
        </button>
      </div>
      <textarea
        value={roughPoints} onChange={e => setRoughPoints(e.target.value)}
        placeholder="Points for the letter..."
        rows={5} className="field-input resize-y"
      />

      {/* 4. Attachments */}
      <span className="section-head">4. Attachments</span>
      <textarea value={enclosures} onChange={e => setEnclosures(e.target.value)}
        placeholder="Enclosures (e.g. Report A)" rows={2} className="field-input resize-y" />
      <textarea value={copyTo} onChange={e => setCopyTo(e.target.value)}
        placeholder="Copy To (e.g. DRM, Sr. DEE)" rows={2} className="field-input resize-y" />

      {/* Generate + Save Template */}
      <div className="flex gap-2 mt-2">
        <button
          onClick={generateLetter} disabled={generating}
          className="flex-1 bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 hover:to-amber-700 text-white font-black py-3 rounded-xl text-sm shadow-lg disabled:opacity-60 transition-all flex items-center justify-center gap-2"
        >
          {generating ? (
            <><span className="animate-spin">⏳</span> Generating...</>
          ) : '✨ Generate & Save'}
        </button>
        <button
          onClick={() => onOpenTemplateModal({ docType, subject, roughPoints })}
          className="bg-slate-600 hover:bg-slate-700 text-white font-bold px-4 rounded-xl text-xs transition-all"
          title="Save as Template"
        >
          💾 Template
        </button>
      </div>

      {/* Status */}
      {genStatus && (
        <p className={`mt-2 text-center text-xs py-2 px-3 rounded-lg ${
          genStatus.startsWith('❌') ? 'bg-red-50 text-red-600' :
          genStatus.startsWith('✅') ? 'bg-green-50 text-green-700' :
          'bg-blue-50 text-blue-600'
        }`}>
          {genStatus}
        </p>
      )}

      {/* Action Buttons */}
      <div className="grid grid-cols-2 gap-2 mt-3">
        <button onClick={() => window.print()} className="bg-slate-600 hover:bg-slate-700 text-white text-xs font-bold py-2 rounded-lg flex items-center justify-center gap-1 transition-all">
          <i className="fas fa-print"></i> Print
        </button>
        <button onClick={() => {
          // Copy to clipboard + open mail
          const body = document.getElementById('letter-body-el')?.innerText || '';
          navigator.clipboard.writeText(body).then(() => {
            window.open(`mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`);
          });
        }} className="bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold py-2 rounded-lg flex items-center justify-center gap-1 transition-all">
          <i className="fas fa-envelope"></i> Mail
        </button>
      </div>
    </div>
  );
}
