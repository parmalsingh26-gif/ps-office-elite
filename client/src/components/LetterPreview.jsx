import { useEffect, useRef, useState } from 'react';

const ORG_HEADERS = {
  Railway: 'GOVERNMENT OF INDIA\nMINISTRY OF RAILWAYS',
  Bank: 'GOVERNMENT OF INDIA\nBANKING & FINANCE DEPT.',
  SSC: 'GOVERNMENT OF INDIA',
  Corporate: 'CORPORATE OFFICE',
  Other: 'OFFICE OF THE UNDERSIGNED',
  None: '',
};

export default function LetterPreview({ previewData, updatePreviewBranding, isGenerating }) {
  const letterBodyRef = useRef(null);
  const senderRef = useRef(null);
  const designRef = useRef(null);
  const enclRef = useRef(null);
  const copyRef = useRef(null);
  const paperRef = useRef(null);

  const [lineSpacing, setLineSpacing] = useState('1.2');
  const [paraSpacing, setParaSpacing] = useState('6');
  const [downloading, setDownloading] = useState(false);

  const [settings, setSettings] = useState({
    fontFamily: localStorage.getItem('psg_font_family') || 'Times New Roman',
    pageMargin: localStorage.getItem('psg_page_margin') || 'Standard'
  });

  useEffect(() => {
    const handleSettings = () => {
      setSettings({
        fontFamily: localStorage.getItem('psg_font_family') || 'Times New Roman',
        pageMargin: localStorage.getItem('psg_page_margin') || 'Standard'
      });
    };
    window.addEventListener('settings-changed', handleSettings);
    return () => window.removeEventListener('settings-changed', handleSettings);
  }, []);

  // Update contenteditable areas when previewData changes
  useEffect(() => {
    if (letterBodyRef.current) letterBodyRef.current.innerHTML = previewData.content || '';
    if (senderRef.current) senderRef.current.textContent = (previewData.senderName || '').toUpperCase() || 'AUTHORIZED SIGNATORY';
    if (designRef.current) designRef.current.textContent = previewData.designation || '';
    if (enclRef.current) enclRef.current.innerHTML = previewData.enclosures ? `<b>Encl:</b> ${previewData.enclosures}` : '';
    if (copyRef.current) copyRef.current.innerHTML = previewData.copyTo ? `<b>Copy to:</b> ${previewData.copyTo}` : '';
  }, [previewData]);

  function getOrgHeader() {
    if (previewData.orgType === 'None') return '';
    if (previewData.orgType === 'Manual') return previewData.customHeader || '';
    return ORG_HEADERS[previewData.orgType] || 'GOVERNMENT OF INDIA';
  }

  function applyFontSize(pt) {
    if (!pt) return;
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0 || sel.isCollapsed) return;
    const range = sel.getRangeAt(0);
    const span = document.createElement('span');
    span.style.fontSize = pt + 'pt';
    try { range.surroundContents(span); } catch {}
  }

  function formatDoc(cmd, val = null) {
    if (cmd === 'hiliteColor' && !document.queryCommandSupported('hiliteColor')) cmd = 'backColor';
    document.execCommand(cmd, false, val);
    letterBodyRef.current?.focus();
  }

  async function downloadPDF() {
    setDownloading(true);
    try {
      const { default: html2canvas } = await import('html2canvas');
      const { jsPDF } = await import('jspdf');
      const el = paperRef.current;
      const canvas = await html2canvas(el, { scale: 1.5, useCORS: true, backgroundColor: '#fff' });
      const pdf = new jsPDF('p', 'mm', 'a4');
      const w = pdf.internal.pageSize.getWidth();
      const h = (canvas.height * w) / canvas.width;
      pdf.addImage(canvas.toDataURL('image/jpeg', 0.7), 'JPEG', 0, 0, w, h);
      pdf.save('letter.pdf');
    } catch (err) {
      alert('PDF Error: ' + err.message);
    } finally {
      setDownloading(false);
    }
  }

  function downloadWord() {
    const el = paperRef.current;
    if (!el) return;
    const html = el.innerHTML;
    const fontFamily = (el.style && el.style.fontFamily) || "'Times New Roman', serif";
    const pageMargins = '18mm 20mm 20mm 25mm';
    const wordStyles = `
      body { margin: 0; padding: ${pageMargins}; font-family: ${fontFamily}; font-size: 12pt; line-height: 1.6; color: #1a1a1a; width: 100%; box-sizing: border-box; }
      body * { box-sizing: border-box; }
      .letter-body, .meta-row, .signature-section { width: 100% !important; max-width: none !important; }
      .letter-body p { margin-bottom: 6px; text-align: justify; }
      .signature-section { margin-top: 30px; text-align: right; }
    `;
    const blob = new Blob([
      `<!DOCTYPE html><html xmlns:o='urn:schemas-microsoft-com:office:office' xmlns:w='urn:schemas-microsoft-com:office:word'>
<head><meta charset='utf-8'><style>${wordStyles}</style></head>
<body>${html}</body></html>`
    ], { type: 'application/msword' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'letter.doc';
    a.click();
    URL.revokeObjectURL(a.href);
  }

  const hasExtras = previewData.enclosures || previewData.copyTo;
  const orgHeader = getOrgHeader();

  return (
    <div className="flex flex-col items-center w-full">
      {/* Formatting Toolbar */}
      <div className="editor-toolbar w-full max-w-[210mm] mb-3 rounded-lg no-print">
        <button className="tool-btn" onClick={() => formatDoc('bold')} title="Bold"><b>B</b></button>
        <button className="tool-btn" onClick={() => formatDoc('italic')} title="Italic"><i>I</i></button>
        <button className="tool-btn" onClick={() => formatDoc('underline')} title="Underline"><u>U</u></button>

        <span className="w-px h-5 bg-slate-200 mx-1"></span>

        <select onChange={e => applyFontSize(e.target.value)} defaultValue="" className="text-xs border border-slate-200 rounded px-1 py-0.5" title="Font size">
          <option value="">Size</option>
          {[10,11,12,13,14,16,18].map(s => <option key={s} value={s}>{s}pt</option>)}
        </select>

        <select value={lineSpacing} onChange={e => setLineSpacing(e.target.value)} className="text-xs border border-slate-200 rounded px-1 py-0.5" title="Line spacing">
          <option value="1">1</option>
          <option value="1.2">1.2</option>
          <option value="1.5">1.5</option>
          <option value="2">2</option>
        </select>

        <span className="w-px h-5 bg-slate-200 mx-1"></span>

        <button className="tool-btn" onClick={() => formatDoc('justifyLeft')} title="Align Left"><i className="fas fa-align-left text-xs"></i></button>
        <button className="tool-btn" onClick={() => formatDoc('justifyCenter')} title="Center"><i className="fas fa-align-center text-xs"></i></button>
        <button className="tool-btn" onClick={() => formatDoc('justifyRight')} title="Right"><i className="fas fa-align-right text-xs"></i></button>
        <button className="tool-btn" onClick={() => formatDoc('insertUnorderedList')} title="List"><i className="fas fa-list-ul text-xs"></i></button>
        
        <span className="w-px h-5 bg-slate-200 mx-1"></span>
        
        <input type="color" onChange={(e) => formatDoc('foreColor', e.target.value)} className="w-6 h-6 p-0 border-0 cursor-pointer rounded" title="Text Color" />
        <input type="color" onChange={(e) => formatDoc('hiliteColor', e.target.value)} defaultValue="#ffffff" className="w-6 h-6 p-0 border-0 cursor-pointer rounded" title="Highlight Color" />
        <button className="tool-btn" onClick={() => {
          const rows = prompt('Enter number of rows:', '3');
          const cols = prompt('Enter number of columns:', '3');
          if (rows && cols) {
            let tableHTML = '<table border="1" style="width:100%; border-collapse: collapse; margin-top: 10px; margin-bottom: 10px;">';
            for (let r = 0; r < rows; r++) {
              tableHTML += '<tr>';
              for (let c = 0; c < cols; c++) {
                tableHTML += '<td style="padding: 5px; border: 1px solid #000;">Data</td>';
              }
              tableHTML += '</tr>';
            }
            tableHTML += '</table><br/>';
            document.execCommand('insertHTML', false, tableHTML);
          }
        }} title="Insert Table"><i className="fas fa-table text-xs"></i> Table</button>

        <button className="tool-btn" onClick={() => formatDoc('undo')} title="Undo"><i className="fas fa-undo text-xs"></i></button>
      </div>

      {/* A4 Paper */}
      <div
        ref={paperRef}
        id="page-1"
        className="print-page relative"
        style={{ 
          lineHeight: lineSpacing,
          fontFamily: settings.fontFamily,
          padding: settings.pageMargin === 'Narrow' ? '12mm' : settings.pageMargin === 'Wide' ? '25mm' : '18mm 20mm 20mm 25mm'
        }}
      >
        {/* Watermark — use img + flex so PDF export keeps it centered */}
        {previewData.watermarkSrc && (
          <div className="wm-image-layer wm-image-inner">
            <img src={previewData.watermarkSrc} alt="" className="wm-img" />
          </div>
        )}
        {previewData.watermarkText && (
          <div className="wm-text-layer">{previewData.watermarkText}</div>
        )}

        {/* Header */}
        <div style={{ textAlign: 'center', marginBottom: '10px' }}>
          {previewData.logoSrc && (
            <img src={previewData.logoSrc} alt="Logo" style={{ maxHeight: '80px', display: 'block', margin: '0 auto 6px auto' }} />
          )}
          {orgHeader && orgHeader.split('\n').map((line, i) => (
            <div key={i} className="paper-dept">{line}</div>
          ))}
        </div>

        {/* Letter Number + Date */}
        <div className="meta-row" contentEditable suppressContentEditableWarning>
          <span>{previewData.letterNo || 'No: E/632/GEN/../..'}</span>
          <span>{previewData.letterDate || 'Date: --/--/----'}</span>
        </div>

        {/* Letter Body */}
        <div
          id="letter-body-el"
          ref={letterBodyRef}
          className="letter-body"
          contentEditable
          suppressContentEditableWarning
          style={{ outline: 'none', marginBottom: '12px', lineHeight: lineSpacing }}
        />

        {/* Signature */}
        <div className="signature-section">
          <br />
          <b
            ref={senderRef}
            contentEditable
            suppressContentEditableWarning
            style={{ textTransform: 'uppercase', fontSize: '14px', outline: 'none' }}
          >
            AUTHORIZED SIGNATORY
          </b>
          <br />
          <i
            ref={designRef}
            contentEditable
            suppressContentEditableWarning
            style={{ fontSize: '13px', outline: 'none' }}
          />
        </div>

        {/* Extras (Enclosures + Copy To) */}
        {hasExtras && (
          <div style={{ marginTop: '12px', fontSize: '11pt' }}>
            <div ref={enclRef} className="letter-extras-editable" contentEditable suppressContentEditableWarning />
            <div ref={copyRef} className="letter-extras-editable" contentEditable suppressContentEditableWarning />
          </div>
        )}
      </div>

      {/* Action Buttons below paper */}
      <div className="flex gap-3 mt-4 no-print">
        <button
          onClick={() => window.print()}
          className="bg-slate-700 hover:bg-slate-800 text-white font-bold px-6 py-2.5 rounded-xl flex items-center gap-2 text-sm transition-all shadow"
        >
          <i className="fas fa-print"></i> Print
        </button>
        <button
          onClick={downloadPDF}
          disabled={downloading}
          className="bg-red-600 hover:bg-red-700 text-white font-bold px-6 py-2.5 rounded-xl flex items-center gap-2 text-sm transition-all shadow disabled:opacity-60"
        >
          {downloading ? '⏳' : <i className="fas fa-file-pdf"></i>} PDF
        </button>
        <button
          onClick={downloadWord}
          className="bg-blue-600 hover:bg-blue-700 text-white font-bold px-6 py-2.5 rounded-xl flex items-center gap-2 text-sm transition-all shadow"
        >
          <i className="fas fa-file-word"></i> Word
        </button>
      </div>
    </div>
  );
}
