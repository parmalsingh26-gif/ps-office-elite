import { useEffect, useLayoutEffect, useRef, useState, useCallback } from 'react';
import DOMPurify from 'dompurify';

const ORG_HEADERS = {
  'Western Railway': 'WESTERN RAILWAY',
  'Eastern Railway': 'EASTERN RAILWAY',
  'Northern Railway': 'NORTHERN RAILWAY',
  'Southern Railway': 'SOUTHERN RAILWAY',
  'Central Railway': 'CENTRAL RAILWAY',
  'North Eastern Railway': 'NORTH EASTERN RAILWAY',
  'North Western Railway': 'NORTH WESTERN RAILWAY',
  'South Eastern Railway': 'SOUTH EASTERN RAILWAY',
  'South Western Railway': 'SOUTH WESTERN RAILWAY',
  'East Central Railway': 'EAST CENTRAL RAILWAY',
  'North Central Railway': 'NORTH CENTRAL RAILWAY',
  'South Central Railway': 'SOUTH CENTRAL RAILWAY',
  'West Central Railway': 'WEST CENTRAL RAILWAY',
  'East Coast Railway': 'EAST COAST RAILWAY',
  'Northeast Frontier Railway': 'NORTHEAST FRONTIER RAILWAY',
  'South East Central Railway': 'SOUTH EAST CENTRAL RAILWAY',
  None: '',
};

function readEditorSettings() {
  return {
    fontFamily: localStorage.getItem('psg_font_family') || 'Times New Roman',
    pageMargin: localStorage.getItem('psg_page_margin') || 'Standard',
    spellcheck: localStorage.getItem('psg_spellcheck') !== '0',
    showMetaAlways: localStorage.getItem('psg_show_meta_always') !== '0',
    showSignatureAlways: localStorage.getItem('psg_show_signature_always') !== '0',
    showExtrasAlways: localStorage.getItem('psg_show_extras_always') === '1',
    pdfQuality: parseFloat(localStorage.getItem('psg_pdf_quality') || '0.78'),
    pdfScale: parseFloat(localStorage.getItem('psg_pdf_scale') || '1.5'),
    editorMinHeight: parseInt(localStorage.getItem('psg_editor_min_height') || '360', 10),
    watermarkOpacity: parseFloat(localStorage.getItem('psg_watermark_opacity') || '0.1'),
    autoFocusEditor: localStorage.getItem('psg_auto_focus_editor') === '1',
    compactToolbar: localStorage.getItem('psg_compact_toolbar') === '1',
    previewZoom: parseInt(localStorage.getItem('psg_preview_zoom') || '100', 10),
    paperShadowStrong: localStorage.getItem('psg_paper_shadow_strong') === '1',
    pageBorder: localStorage.getItem('psg_page_border') === '1',
    wordIncludeWatermark: localStorage.getItem('psg_word_include_watermark') !== '0',
    smarterPaste: localStorage.getItem('psg_smarter_paste') === '1',
    autosaveDraftSec: parseInt(localStorage.getItem('psg_autosave_draft_sec') || '0', 10),
    keyboardHint: localStorage.getItem('psg_keyboard_hint') === '1',
    dblClickHint: localStorage.getItem('psg_dblclick_hint') !== '0',
    bodyTextAlign: localStorage.getItem('psg_body_text_align') || 'justify',
    tabInsertsSpaces: localStorage.getItem('psg_tab_inserts_spaces') === '1',
    defaultLineSpacing: localStorage.getItem('psg_default_line_spacing') || '1.2',
  };
}

function focusLetterBodyEnd(el) {
  if (!el) return;
  el.focus();
  const range = document.createRange();
  range.selectNodeContents(el);
  range.collapse(false);
  const sel = window.getSelection();
  if (!sel) return;
  sel.removeAllRanges();
  sel.addRange(range);
}

/** @page + screen padding + PDF slice — same numbers (top, right, bottom, left mm) */
const PRINT_PAGE_LAYOUT = {
  Standard: { top: 18, right: 20, bottom: 25, left: 20 },
  Narrow: { top: 12, right: 12, bottom: 12, left: 12 },
  Wide: { top: 25, right: 25, bottom: 28, left: 25 },
};

function printMarginCssString(key) {
  const m = PRINT_PAGE_LAYOUT[key] || PRINT_PAGE_LAYOUT.Standard;
  return `${m.top}mm ${m.right}mm ${m.bottom}mm ${m.left}mm`;
}

function injectPrintPageMargins(pageMarginKey) {
  const id = 'psg-print-page-margins';
  let el = document.getElementById(id);
  if (!el) {
    el = document.createElement('style');
    el.id = id;
    document.head.appendChild(el);
  }
  el.textContent = `@media print { @page { size: A4; margin: ${printMarginCssString(pageMarginKey)}; } }`;
}

/** Browser mm → px (for on-screen page guides; print still uses real mm) */
function mmToPx(mm) {
  if (typeof document === 'undefined') return mm * 3.779527559;
  const probe = document.createElement('div');
  probe.style.cssText = `position:absolute;left:-9999px;top:0;height:${mm}mm;width:1px;visibility:hidden;pointer-events:none`;
  document.body.appendChild(probe);
  const px = probe.offsetHeight;
  probe.remove();
  return px > 0 ? px : mm * 3.779527559;
}

/**
 * PDF slice ke liye horizontal cut line: bilkul fixed px par line beech kaatne ki jagah,
 * thodi window me sabse “khali” row dhoondo (lines ke beech gap) — line cut kam hoti hai.
 */
/** Manual page-break nodes → approximate Y in captured canvas px */
function collectManualBreakCanvasYs(paperEl, canvasHeight) {
  if (!paperEl || canvasHeight < 20) return [];
  const normH = Math.max(1, paperEl.scrollHeight || paperEl.offsetHeight);
  const sy = canvasHeight / normH;
  const pr = paperEl.getBoundingClientRect();
  const ys = [...paperEl.querySelectorAll('.psg-manual-page-break[data-page-break="1"]')]
    .map((node) => {
      const nr = node.getBoundingClientRect();
      const mid = (nr.top - pr.top) + paperEl.scrollTop + nr.height / 2;
      return Math.round(mid * sy);
    })
    .filter((y) => y > 20 && y < canvasHeight - 20)
    .sort((a, b) => a - b);
  const dedup = [];
  for (const y of ys) {
    if (dedup.length === 0 || y - dedup[dedup.length - 1] > 30) dedup.push(y);
  }
  return dedup;
}

function findBestHorizontalCut(canvas, winStart, winEnd, left, right, idealY) {
  const ctx = canvas.getContext('2d');
  if (!ctx || winEnd < winStart) return Math.min(idealY, canvas.height);
  const w = Math.max(1, right - left);
  const h = winEnd - winStart + 1;
  let imageData;
  try {
    imageData = ctx.getImageData(left, winStart, w, h);
  } catch {
    return Math.min(idealY, canvas.height);
  }
  const d = imageData.data;
  const ink = [];
  for (let row = 0; row < h; row++) {
    let c = 0;
    const base = row * w * 4;
    for (let col = 0; col < w; col++) {
      const i = base + col * 4;
      const lum = 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2];
      if (lum < 248) c++;
    }
    ink.push(c);
  }
  const minI = Math.min(...ink);
  const thresh = Math.max(minI * 1.12, minI + Math.max(6, Math.floor(w * 0.004)));
  let bestAbs = Math.min(idealY, canvas.height);
  let bestDist = Infinity;
  for (let row = 0; row < h; row++) {
    if (ink[row] <= thresh) {
      const abs = winStart + row;
      const dist = Math.abs(abs - idealY);
      if (dist < bestDist) {
        bestDist = dist;
        bestAbs = abs;
      }
    }
  }
  return Math.min(canvas.height, Math.max(winStart + 1, bestAbs));
}

export default function LetterPreview({ previewData, isGenerating, onResetLetterPreview }) {
  const letterBodyRef = useRef(null);
  const senderRef = useRef(null);
  const designRef = useRef(null);
  const enclRef = useRef(null);
  const copyRef = useRef(null);
  const paperRef = useRef(null);
  const metaNoRef = useRef(null);
  const metaDateRef = useRef(null);
  const lastSyncedContentRef = useRef(null);

  const [lineSpacing, setLineSpacing] = useState(() => localStorage.getItem('psg_default_line_spacing') || '1.2');
  const [downloading, setDownloading] = useState(false);
  const [editorSettings, setEditorSettings] = useState(readEditorSettings);
  /** Y positions (px, relative to .print-page) for multi-page corner guides — text ke upar band nahi */
  const [screenPageBreakYs, setScreenPageBreakYs] = useState([]);

  useEffect(() => {
    const handler = () => {
      const next = readEditorSettings();
      setEditorSettings(next);
      setLineSpacing(next.defaultLineSpacing || '1.2');
    };
    window.addEventListener('settings-changed', handler);
    return () => window.removeEventListener('settings-changed', handler);
  }, []);

  useEffect(() => {
    injectPrintPageMargins(editorSettings.pageMargin);
  }, [editorSettings.pageMargin]);

  const hasExtras = !!(previewData.enclosures || previewData.copyTo);
  const hasMeta = !!(previewData.letterNo && String(previewData.letterNo).trim()) || !!(previewData.letterDate && String(previewData.letterDate).trim());
  const hasSignature = !!(previewData.senderName && String(previewData.senderName).trim()) || !!(previewData.designation && String(previewData.designation).trim());

  const showMeta = editorSettings.showMetaAlways || hasMeta;
  const showSignature = editorSettings.showSignatureAlways || hasSignature;
  const showExtras = editorSettings.showExtrasAlways || hasExtras;

  useLayoutEffect(() => {
    const el = paperRef.current;
    if (!el) return undefined;
    const updateBreaks = () => {
      const pagePx = mmToPx(297);
      const h = el.offsetHeight;
      if (pagePx < 40 || h < pagePx + 2) {
        setScreenPageBreakYs([]);
        return;
      }
      const ys = [];
      for (let y = pagePx; y < h - 2; y += pagePx) {
        ys.push(y);
      }
      setScreenPageBreakYs(ys);
    };
    updateBreaks();
    const ro = new ResizeObserver(() => updateBreaks());
    ro.observe(el);
    return () => ro.disconnect();
  }, [
    previewData.content,
    previewData.logoSrc,
    previewData.orgType,
    previewData.customHeader,
    editorSettings.editorMinHeight,
    editorSettings.showMetaAlways,
    editorSettings.showSignatureAlways,
    editorSettings.showExtrasAlways,
    hasMeta,
    hasSignature,
    hasExtras,
    lineSpacing,
  ]);

  useEffect(() => {
    if (previewData.content === lastSyncedContentRef.current) return;
    lastSyncedContentRef.current = previewData.content;
    if (letterBodyRef.current) {
      const html = previewData.content || '<p><br></p>';
      const safe = DOMPurify.sanitize(html, {
        ALLOWED_TAGS: ['p', 'br', 'b', 'strong', 'i', 'em', 'u', 'ol', 'ul', 'li', 'table', 'thead', 'tbody', 'tr', 'td', 'th', 'span', 'div'],
        ALLOWED_ATTR: ['style'],
      });
      letterBodyRef.current.innerHTML = safe || '<p><br></p>';
    }
  }, [previewData.content]);

  useEffect(() => {
    if (metaNoRef.current && document.activeElement !== metaNoRef.current) {
      const v = previewData.letterNo ?? '';
      if (metaNoRef.current.textContent !== v) metaNoRef.current.textContent = v;
    }
    if (metaDateRef.current && document.activeElement !== metaDateRef.current) {
      const v = previewData.letterDate ?? '';
      if (metaDateRef.current.textContent !== v) metaDateRef.current.textContent = v;
    }
  }, [previewData.letterNo, previewData.letterDate]);

  useEffect(() => {
    if (senderRef.current && document.activeElement !== senderRef.current) {
      const t = ((previewData.senderName || '').trim() ? (previewData.senderName || '').toUpperCase() : '');
      if (senderRef.current.textContent !== t) senderRef.current.textContent = t;
    }
    if (designRef.current && document.activeElement !== designRef.current) {
      const t = previewData.designation || '';
      if (designRef.current.textContent !== t) designRef.current.textContent = t;
    }
  }, [previewData.senderName, previewData.designation]);

  useEffect(() => {
    if (!enclRef.current) return;
    if (document.activeElement === enclRef.current) return;
    if (previewData.enclosures) {
      enclRef.current.innerHTML = '';
      const b = document.createElement('b');
      b.textContent = 'Encl: ';
      enclRef.current.appendChild(b);
      enclRef.current.appendChild(document.createTextNode(previewData.enclosures));
    } else if (editorSettings.showExtrasAlways) {
      enclRef.current.innerHTML = '<b>Encl:</b> ';
    } else {
      enclRef.current.innerHTML = '';
    }
  }, [previewData.enclosures, editorSettings.showExtrasAlways]);

  useEffect(() => {
    if (!copyRef.current) return;
    if (document.activeElement === copyRef.current) return;
    if (previewData.copyTo) {
      copyRef.current.innerHTML = '';
      const b = document.createElement('b');
      b.textContent = 'Copy to: ';
      copyRef.current.appendChild(b);
      copyRef.current.appendChild(document.createTextNode(previewData.copyTo));
    } else if (editorSettings.showExtrasAlways) {
      copyRef.current.innerHTML = '<b>Copy to:</b> ';
    } else {
      copyRef.current.innerHTML = '';
    }
  }, [previewData.copyTo, editorSettings.showExtrasAlways]);

  useEffect(() => {
    if (!editorSettings.autoFocusEditor || isGenerating) return;
    const id = requestAnimationFrame(() => letterBodyRef.current?.focus());
    return () => cancelAnimationFrame(id);
  }, [editorSettings.autoFocusEditor, isGenerating]);

  useEffect(() => {
    const sec = editorSettings.autosaveDraftSec;
    if (!sec || sec < 5) return undefined;
    const id = setInterval(() => {
      const html = letterBodyRef.current?.innerHTML;
      if (html && html.length > 8) localStorage.setItem('psg_draft_letter_html', html);
    }, sec * 1000);
    return () => clearInterval(id);
  }, [editorSettings.autosaveDraftSec]);

  function getOrgHeader() {
    if (previewData.orgType === 'None') return '';
    if (previewData.orgType === 'Manual') return previewData.customHeader || '';
    return ORG_HEADERS[previewData.orgType] || '';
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

  function insertManualPageBreak() {
    letterBodyRef.current?.focus();
    document.execCommand(
      'insertHTML',
      false,
      '<div class="psg-manual-page-break" contenteditable="false" data-page-break="1">&#8203;</div><p><br></p>'
    );
  }

  const handlePaperDoubleClick = useCallback((e) => {
    if (e.target.closest('.wm-image-layer') || e.target.closest('.wm-text-layer')) return;
    if (letterBodyRef.current?.contains(e.target)) return;
    focusLetterBodyEnd(letterBodyRef.current);
  }, []);

  const handleBodyPaste = useCallback((e) => {
    if (!editorSettings.smarterPaste) return;
    e.preventDefault();
    const text = e.clipboardData.getData('text/plain');
    document.execCommand('insertText', false, text);
  }, [editorSettings.smarterPaste]);

  const handleBodyKeyDown = useCallback((e) => {
    if (e.key === 'Tab' && editorSettings.tabInsertsSpaces) {
      e.preventDefault();
      document.execCommand('insertText', false, '    ');
    }
  }, [editorSettings.tabInsertsSpaces]);

  function getPaperHtmlForWord() {
    const el = paperRef.current;
    if (!el) return '';
    const clone = el.cloneNode(true);
    if (!editorSettings.wordIncludeWatermark) {
      clone.querySelectorAll('.wm-image-layer, .wm-text-layer').forEach((n) => n.remove());
    }
    // Sanitize export HTML too (defense-in-depth)
    return DOMPurify.sanitize(clone.innerHTML, {
      ALLOWED_TAGS: ['p', 'br', 'b', 'strong', 'i', 'em', 'u', 'ol', 'ul', 'li', 'table', 'thead', 'tbody', 'tr', 'td', 'th', 'span', 'div', 'img'],
      ALLOWED_ATTR: ['style', 'src', 'alt'],
    });
  }

  function drawPdfWatermark(pdf, GStateCtor) {
    const op = Math.min(0.35, Math.max(0.03, editorSettings.watermarkOpacity));
    const W = pdf.internal.pageSize.getWidth();
    const H = pdf.internal.pageSize.getHeight();
    const mw = W * 0.42;
    const mh = H * 0.42;
    const src = previewData.watermarkSrc;
    if (src) {
      const fmt = /data:image\/png/i.test(src) || /\.png(\?|$)/i.test(src) ? 'PNG' : 'JPEG';
      try {
        pdf.saveGraphicsState();
        if (GStateCtor) pdf.setGState(new GStateCtor({ opacity: op }));
        pdf.addImage(src, fmt, (W - mw) / 2, (H - mh) / 2, mw, mh, undefined, 'FAST');
      } catch {
        try {
          pdf.addImage(src, fmt === 'PNG' ? 'JPEG' : 'PNG', (W - mw) / 2, (H - mh) / 2, mw, mh);
        } catch {}
      } finally {
        try { pdf.restoreGraphicsState(); } catch {}
      }
    } else if (previewData.watermarkText) {
      try {
        pdf.saveGraphicsState();
        if (GStateCtor) pdf.setGState(new GStateCtor({ opacity: op * 0.9 }));
        pdf.setTextColor(160, 160, 160);
        pdf.setFontSize(42);
        pdf.text(previewData.watermarkText, W / 2, H / 2, { align: 'center', baseline: 'middle', angle: 45 });
      } catch {
        try {
          pdf.text(previewData.watermarkText, W / 2, H / 2, { align: 'center' });
        } catch {}
      } finally {
        try { pdf.restoreGraphicsState(); } catch {}
      }
    }
  }

  async function downloadPDF() {
    setDownloading(true);
    try {
      const { default: html2canvas } = await import('html2canvas');
      const jspdfMod = await import('jspdf');
      const { jsPDF, GState: GStateCtor } = jspdfMod;
      const el = paperRef.current;
      
      // Bump quality and scale slightly to reduce the "captured photo" blur
      const q = Math.max(0.92, editorSettings.pdfQuality);
      const sc = Math.max(2.2, editorSettings.pdfScale);

      // --- Fast DOM-based OCR (Text Extraction) ---
      // Collect text nodes before canvas capture for instant, 100% accurate selectable text
      const scaleFix = 1 / (Math.min(130, Math.max(70, editorSettings.previewZoom)) / 100);
      const elRect = el.getBoundingClientRect();
      const textNodesData = [];
      const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, null, false);
      let n;
      while ((n = walk.nextNode())) {
        const text = n.textContent.trim();
        if (text.length > 0 && n.parentElement) {
          // Skip watermark text to avoid duplicate overlapping text
          if (n.parentElement.closest('.wm-text-layer')) continue;
          
          const range = document.createRange();
          range.selectNodeContents(n);
          const rects = Array.from(range.getClientRects());
          for (let i = 0; i < rects.length; i++) {
            textNodesData.push({
              text: i === 0 ? text : ' ',
              top: (rects[i].top - elRect.top) * scaleFix,
              left: (rects[i].left - elRect.left) * scaleFix,
              width: rects[i].width * scaleFix,
              height: rects[i].height * scaleFix,
            });
          }
        }
      }
      // ---------------------------------------------

      const canvas = await html2canvas(el, {
        scale: sc,
        useCORS: true,
        backgroundColor: '#fff',
        onclone(doc) {
          doc.querySelectorAll('.wm-image-layer, .wm-text-layer, .virtual-page-break-guides').forEach((node) => {
            node.style.display = 'none';
          });
        },
      });
      const manualCutYs = collectManualBreakCanvasYs(el, canvas.height);
      let manualCutIdx = 0;
      const pdf = new jsPDF('p', 'mm', 'a4');
      const pageW = pdf.internal.pageSize.getWidth();
      const pageH = pdf.internal.pageSize.getHeight();
      const margin = PRINT_PAGE_LAYOUT[editorSettings.pageMargin] || PRINT_PAGE_LAYOUT.Standard;
      const usableH = pageH - margin.top - margin.bottom;
      /** Full capture scaled to page width (mm) */
      const imgHTotal = (canvas.height * pageW) / canvas.width;
      /** Target px height per PDF page (before line-aware snap) */
      const slicePxIdeal = Math.max(1, Math.round((usableH / imgHTotal) * canvas.height));
      const searchRadius = Math.max(28, Math.min(120, Math.round(slicePxIdeal * 0.07)));
      const scanLeft = Math.floor(canvas.width * 0.07);
      const scanRight = Math.ceil(canvas.width * 0.93);

      const sliceCanvas = document.createElement('canvas');
      const sctx = sliceCanvas.getContext('2d');
      let offsetY = 0;
      let first = true;

      while (offsetY < canvas.height - 1) {
        if (!first) pdf.addPage();
        first = false;
        while (manualCutIdx < manualCutYs.length && manualCutYs[manualCutIdx] <= offsetY + 8) {
          manualCutIdx++;
        }
        const remaining = canvas.height - offsetY;
        if (remaining <= 2) break;

        let sliceEnd;
        if (remaining <= slicePxIdeal) {
          sliceEnd = canvas.height;
        } else {
          const idealEnd = offsetY + slicePxIdeal;
          const nextManual = manualCutYs[manualCutIdx];
          const useManual =
            nextManual != null
            && nextManual > offsetY + 24
            && nextManual <= offsetY + Math.floor(slicePxIdeal * 1.45);

          if (useManual) {
            const w0 = Math.max(offsetY + 12, nextManual - 22);
            const w1 = Math.min(canvas.height - 1, nextManual + 22);
            sliceEnd = findBestHorizontalCut(canvas, w0, w1, scanLeft, scanRight, nextManual);
            while (manualCutIdx < manualCutYs.length && manualCutYs[manualCutIdx] <= sliceEnd + 8) {
              manualCutIdx++;
            }
          } else {
            const winStart = Math.max(offsetY + 24, idealEnd - searchRadius);
            const winEnd = Math.min(canvas.height - 1, idealEnd + searchRadius);
            sliceEnd = findBestHorizontalCut(canvas, winStart, winEnd, scanLeft, scanRight, idealEnd);
            if (sliceEnd <= offsetY + 20 || sliceEnd > canvas.height) {
              sliceEnd = Math.min(canvas.height, idealEnd);
            }
          }
        }

        const thisH = sliceEnd - offsetY;
        if (thisH <= 0) break;
        const destHmm = (thisH / canvas.height) * imgHTotal;

        sliceCanvas.width = canvas.width;
        sliceCanvas.height = thisH;
        sctx.fillStyle = '#ffffff';
        sctx.fillRect(0, 0, sliceCanvas.width, sliceCanvas.height);
        sctx.drawImage(canvas, 0, offsetY, canvas.width, thisH, 0, 0, canvas.width, thisH);

        const sliceData = sliceCanvas.toDataURL('image/jpeg', q);
        pdf.addImage(sliceData, 'JPEG', 0, margin.top, pageW, destHmm);
        drawPdfWatermark(pdf, GStateCtor);

        // --- Apply OCR Text to this PDF Page ---
        const pageStartPx = offsetY;
        const pageEndPx = sliceEnd;
        const pxToMm = destHmm / thisH; 
        const domToCanvas = canvas.width / el.offsetWidth;
        
        pdf.saveGraphicsState();
        if (GStateCtor) pdf.setGState(new GStateCtor({ opacity: 0 }));
        pdf.setTextColor(0, 0, 0); 
        
        textNodesData.forEach(tNode => {
           const tTopCanvas = tNode.top * domToCanvas;
           const tBottomCanvas = (tNode.top + tNode.height) * domToCanvas;
           
           if (tBottomCanvas > pageStartPx && tTopCanvas < pageEndPx) {
              const tLeftCanvas = tNode.left * domToCanvas;
              
              const xMm = (tLeftCanvas / canvas.width) * pageW;
              const yMmCanvas = tTopCanvas - pageStartPx;
              const yMm = yMmCanvas * pxToMm + margin.top;
              const heightMm = (tNode.height * domToCanvas) * pxToMm;
              
              const fontSizePt = heightMm * 2.83465 * 0.75; 
              
              if (fontSizePt > 1 && tNode.text.trim().length > 0) {
                 pdf.setFontSize(fontSizePt);
                 pdf.text(tNode.text, xMm, yMm + heightMm * 0.8);
              }
           }
        });
        pdf.restoreGraphicsState();
        // ---------------------------------------

        if (sliceEnd >= canvas.height) break;
        offsetY = sliceEnd;
      }

      pdf.save('letter.pdf');
    } catch (err) {
      alert('PDF Error: ' + err.message);
    } finally {
      setDownloading(false);
    }
  }

  function downloadWord() {
    const html = getPaperHtmlForWord();
    if (!html) return;
    const fontFamily = editorSettings.fontFamily || "'Times New Roman', serif";
    const pageMargins = printMarginCssString(editorSettings.pageMargin);
    const wordStyles = `
      body { margin: 0; padding: ${pageMargins}; font-family: ${fontFamily}; font-size: 12pt; line-height: 1.6; color: #1a1a1a; width: 100%; box-sizing: border-box; }
      body * { box-sizing: border-box; }
      .letter-first-page-only { page-break-inside: avoid; }
      .wm-image-layer, .wm-text-layer { z-index: 0; }
      .letter-body, .meta-row, .signature-section { width: 100% !important; max-width: none !important; position: relative; z-index: 1; }
      .letter-body p { margin-bottom: 6px; text-align: ${editorSettings.bodyTextAlign}; }
      .signature-section { margin-top: 30px; text-align: right; page-break-inside: avoid; }
      .psg-manual-page-break { break-after: page; page-break-after: always; height: 0; margin: 0; overflow: hidden; border: 0; }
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

  const orgHeader = getOrgHeader();
  const wmOp = Math.min(0.35, Math.max(0.03, editorSettings.watermarkOpacity));
  const wmTextA = Math.min(0.2, Math.max(0.03, wmOp * 0.85));

  const pageMarginObj = PRINT_PAGE_LAYOUT[editorSettings.pageMargin] || PRINT_PAGE_LAYOUT.Standard;
  const pad = `${pageMarginObj.top}mm ${pageMarginObj.right}mm ${pageMarginObj.bottom}mm ${pageMarginObj.left}mm`;

  const paperStyle = {
    lineHeight: lineSpacing,
    fontFamily: editorSettings.fontFamily,
    padding: pad,
    ['--wm-op']: String(wmOp),
    ['--wm-text-a']: String(wmTextA),
    boxShadow: editorSettings.paperShadowStrong
      ? '0 12px 40px rgba(0,0,0,0.18)'
      : '0 0 20px rgba(0,0,0,0.12)',
    border: editorSettings.pageBorder ? '1px solid #94a3b8' : '1px solid #e2e8f0',
  };

  const zoom = Math.min(130, Math.max(70, editorSettings.previewZoom)) / 100;

  function handleClearPageClick() {
    if (!onResetLetterPreview) return;
    if (!window.confirm('Page khali karein? Letter body, No./Date, signature aur enclosures copy lines hata di jayengi.')) return;
    onResetLetterPreview();
    requestAnimationFrame(() => focusLetterBodyEnd(letterBodyRef.current));
  }

  return (
    <div className="flex flex-col items-center w-full">
      {editorSettings.dblClickHint && (
        <p className="no-print text-[11px] text-slate-500 mb-1 max-w-[210mm] w-full text-center">
          Paper par double-click karein — cursor letter body mein, jahan chahein type / format karein.
        </p>
      )}
      {onResetLetterPreview && (
        <div className="no-print w-full max-w-[210mm] flex justify-end mb-2">
          <button
            type="button"
            onClick={handleClearPageClick}
            className="text-[11px] font-bold px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-amber-50 hover:border-amber-300 transition-colors shadow-sm flex items-center gap-1.5"
            title="Preview page khali — dubara type karein"
          >
            <i className="fas fa-eraser text-slate-500" />
            Page clear
          </button>
        </div>
      )}
      <div
        className={`editor-toolbar w-full max-w-[210mm] mb-3 rounded-lg no-print ${editorSettings.compactToolbar ? 'editor-toolbar-compact' : ''}`}
      >
        <button type="button" className="tool-btn" onClick={() => formatDoc('bold')} title="Bold"><b>B</b></button>
        <button type="button" className="tool-btn" onClick={() => formatDoc('italic')} title="Italic"><i>I</i></button>
        <button type="button" className="tool-btn" onClick={() => formatDoc('underline')} title="Underline"><u>U</u></button>

        <span className="w-px h-5 bg-slate-200 mx-1" />

        <select onChange={(e) => applyFontSize(e.target.value)} defaultValue="" className="text-xs border border-slate-200 rounded px-1 py-0.5" title="Font size">
          <option value="">Size</option>
          {[10, 11, 12, 13, 14, 16, 18].map((s) => <option key={s} value={s}>{s}pt</option>)}
        </select>

        <select value={lineSpacing} onChange={(e) => setLineSpacing(e.target.value)} className="text-xs border border-slate-200 rounded px-1 py-0.5" title="Line spacing">
          <option value="1">1</option>
          <option value="1.2">1.2</option>
          <option value="1.5">1.5</option>
          <option value="2">2</option>
        </select>

        <span className="w-px h-5 bg-slate-200 mx-1" />

        <button type="button" className="tool-btn" onClick={() => formatDoc('justifyLeft')} title="Align Left"><i className="fas fa-align-left text-xs" /></button>
        <button type="button" className="tool-btn" onClick={() => formatDoc('justifyCenter')} title="Center"><i className="fas fa-align-center text-xs" /></button>
        <button type="button" className="tool-btn" onClick={() => formatDoc('justifyRight')} title="Right"><i className="fas fa-align-right text-xs" /></button>
        <button type="button" className="tool-btn" onClick={() => formatDoc('insertUnorderedList')} title="List"><i className="fas fa-list-ul text-xs" /></button>

        <span className="w-px h-5 bg-slate-200 mx-1" />

        <input type="color" onChange={(e) => formatDoc('foreColor', e.target.value)} className="w-6 h-6 p-0 border-0 cursor-pointer rounded" title="Text Color" />
        <input type="color" onChange={(e) => formatDoc('hiliteColor', e.target.value)} defaultValue="#ffffff" className="w-6 h-6 p-0 border-0 cursor-pointer rounded" title="Highlight Color" />
        <button
          type="button"
          className="tool-btn"
          onClick={() => {
            const rows = window.prompt('Enter number of rows:', '3');
            const cols = window.prompt('Enter number of columns:', '3');
            if (rows && cols) {
              let tableHTML = '<table border="1" style="width:100%; border-collapse: collapse; margin-top: 10px; margin-bottom: 10px;">';
              for (let r = 0; r < Number(rows); r++) {
                tableHTML += '<tr>';
                for (let c = 0; c < Number(cols); c++) {
                  tableHTML += '<td style="padding: 5px; border: 1px solid #000;">Data</td>';
                }
                tableHTML += '</tr>';
              }
              tableHTML += '</table><br/>';
              document.execCommand('insertHTML', false, tableHTML);
            }
          }}
          title="Insert Table"
        >
          <i className="fas fa-table text-xs" /> Table
        </button>

        <button type="button" className="tool-btn" onClick={() => formatDoc('undo')} title="Undo"><i className="fas fa-undo text-xs" /></button>

        <span className="w-px h-5 bg-slate-200 mx-1" />

        <button
          type="button"
          className="tool-btn"
          onClick={insertManualPageBreak}
          title="Yahan se naya page (Print/PDF me break)"
        >
          <i className="fas fa-level-down-alt text-xs" /> Break
        </button>
      </div>

      {editorSettings.keyboardHint && (
        <p className="no-print text-[10px] text-slate-400 mb-2 max-w-[210mm]">
          Ctrl+B/I/U · Lists & colors toolbar se · Tab (agar Settings mein on ho)
        </p>
      )}

      <div
        className="preview-scale-wrap preview-page-desk relative"
        style={{
          width: '210mm',
          maxWidth: '100%',
          transform: `scale(${zoom})`,
          transformOrigin: 'top center',
          marginBottom: `${(zoom - 1) * 120}px`,
        }}
      >
        <div
          ref={paperRef}
          id="page-1"
          role="presentation"
          className="print-page print-page-paginated relative cursor-text"
          style={paperStyle}
          onDoubleClick={handlePaperDoubleClick}
        >
          {screenPageBreakYs.map((ty, i) => (
            <div
              key={i}
              className="virtual-page-break-guides no-print pointer-events-none absolute left-0 right-0 z-[4]"
              style={{ top: ty, transform: 'translateY(-50%)' }}
              aria-hidden
            >
              <div className="absolute left-3 top-1/2 -translate-y-1/2 w-3 h-3 border-l-2 border-t-2 border-slate-500 opacity-65 rounded-tl-sm" />
              <div className="absolute right-3 top-1/2 -translate-y-1/2 w-3 h-3 border-r-2 border-t-2 border-slate-500 opacity-65 rounded-tr-sm" />
            </div>
          ))}
          {previewData.watermarkSrc && (
            <div className="wm-image-layer wm-image-inner">
              <img src={previewData.watermarkSrc} alt="" className="wm-img" />
            </div>
          )}
          {previewData.watermarkText && (
            <div className="wm-text-layer">{previewData.watermarkText}</div>
          )}

          <div className="letter-first-page-only">
            <div style={{ textAlign: 'center', marginBottom: '10px' }}>
              {previewData.logoSrc && (
                <img src={previewData.logoSrc} alt="Logo" style={{ maxHeight: '80px', display: 'block', margin: '0 auto 6px auto' }} />
              )}
              {orgHeader && orgHeader.split('\n').map((line, i) => (
                <div key={i} className="paper-dept">{line}</div>
              ))}
            </div>

            {showMeta && (
              <div className="meta-row">
                <span
                  ref={metaNoRef}
                  contentEditable
                  suppressContentEditableWarning
                  style={{ outline: 'none', minWidth: '42%' }}
                />
                <span
                  ref={metaDateRef}
                  contentEditable
                  suppressContentEditableWarning
                  style={{ outline: 'none', minWidth: '42%', textAlign: 'right' }}
                />
              </div>
            )}
          </div>

          <div
            id="letter-body-el"
            ref={letterBodyRef}
            className="letter-body"
            contentEditable={!isGenerating}
            spellCheck={editorSettings.spellcheck}
            suppressContentEditableWarning
            style={{
              outline: 'none',
              marginBottom: '12px',
              lineHeight: lineSpacing,
              minHeight: editorSettings.editorMinHeight,
              textAlign: editorSettings.bodyTextAlign,
            }}
            onPaste={handleBodyPaste}
            onKeyDown={handleBodyKeyDown}
          />

          {showSignature && (
            <div className="signature-section">
              <br />
              <b
                ref={senderRef}
                contentEditable
                suppressContentEditableWarning
                style={{ textTransform: 'uppercase', fontSize: '14px', outline: 'none' }}
              />
              <br />
              <i
                ref={designRef}
                contentEditable
                suppressContentEditableWarning
                style={{ fontSize: '13px', outline: 'none' }}
              />
            </div>
          )}

          {showExtras && (
            <div style={{ marginTop: '12px', fontSize: '11pt' }}>
              <div ref={enclRef} className="letter-extras-editable" contentEditable suppressContentEditableWarning />
              <div ref={copyRef} className="letter-extras-editable" contentEditable suppressContentEditableWarning />
            </div>
          )}
        </div>
      </div>

      <div className="flex gap-3 mt-4 no-print">
        <button
          type="button"
          onClick={() => window.print()}
          className="bg-slate-700 hover:bg-slate-800 text-white font-bold px-6 py-2.5 rounded-xl flex items-center gap-2 text-sm transition-all shadow"
        >
          <i className="fas fa-print" /> Print
        </button>
        <button
          type="button"
          onClick={downloadPDF}
          disabled={downloading}
          className="bg-red-600 hover:bg-red-700 text-white font-bold px-6 py-2.5 rounded-xl flex items-center gap-2 text-sm transition-all shadow disabled:opacity-60"
        >
          {downloading ? '⏳' : <i className="fas fa-file-pdf" />} PDF
        </button>
        <button
          type="button"
          onClick={downloadWord}
          className="bg-blue-600 hover:bg-blue-700 text-white font-bold px-6 py-2.5 rounded-xl flex items-center gap-2 text-sm transition-all shadow"
        >
          <i className="fas fa-file-word" /> Word
        </button>
      </div>
    </div>
  );
}
