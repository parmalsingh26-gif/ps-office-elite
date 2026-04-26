async function registerNotoSansFont(pdf) {
  try {
    const [regularRes, boldRes] = await Promise.all([
      fetch('/fonts/NotoSans-Regular.ttf'),
      fetch('/fonts/NotoSans-Bold.ttf'),
    ]);
    if (!regularRes.ok) throw new Error('Font file not found at /fonts/NotoSans-Regular.ttf');

    const regularBuffer = await regularRes.arrayBuffer();
    const regularBase64 = btoa(
      new Uint8Array(regularBuffer).reduce((data, byte) => data + String.fromCharCode(byte), '')
    );
    pdf.addFileToVFS('NotoSans-Regular.ttf', regularBase64);
    pdf.addFont('NotoSans-Regular.ttf', 'NotoSans', 'normal');

    if (boldRes.ok) {
      const boldBuffer = await boldRes.arrayBuffer();
      const boldBase64 = btoa(
        new Uint8Array(boldBuffer).reduce((data, byte) => data + String.fromCharCode(byte), '')
      );
      pdf.addFileToVFS('NotoSans-Bold.ttf', boldBase64);
      pdf.addFont('NotoSans-Bold.ttf', 'NotoSans', 'bold');
    }

    pdf.setFont('NotoSans', 'normal');
  } catch (err) {
    console.warn('[PDF] NotoSans font load failed, falling back to default:', err.message);
  }
}

function embedTextLayer(pdf, el, {
  pageOffsetPx,
  pageHeightPx,
  domToMm,
  marginLeft,
  marginTop,
  usableW,
}) {
  const elRect = el.getBoundingClientRect();
  const zoomX = elRect.width > 0 ? elRect.width / Math.max(1, el.offsetWidth) : 1;
  const zoomY = elRect.height > 0 ? elRect.height / Math.max(1, el.offsetHeight) : 1;
  const normX = zoomX > 0 ? 1 / zoomX : 1;
  const normY = zoomY > 0 ? 1 / zoomY : 1;
  const sliceBottom = pageOffsetPx + pageHeightPx;
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  let node;

  let restoreGraphics = false;
  try {
    const gStateCtor = pdf.constructor && pdf.constructor.GState;
    if (gStateCtor && typeof pdf.setGState === 'function') {
      pdf.saveGraphicsState();
      pdf.setGState(new gStateCtor({ opacity: 0 }));
      restoreGraphics = true;
    }
  } catch {}

  while ((node = walker.nextNode())) {
    const raw = node.textContent || '';
    if (!raw.trim()) continue;
    const parent = node.parentElement;
    if (!parent) continue;
    if (parent.closest('.wm-image-layer, .wm-text-layer, .wm-image-inner, .wm-img')) continue;
    const style = window.getComputedStyle(parent);
    if (style.display === 'none' || style.visibility === 'hidden' || parseFloat(style.opacity || '1') === 0) continue;

    const range = document.createRange();
    range.selectNodeContents(node);
    const rects = Array.from(range.getClientRects());
    for (let i = 0; i < rects.length; i++) {
      const rect = rects[i];
      if (rect.width <= 0 || rect.height <= 0) continue;
      const relX = (rect.left - elRect.left) * normX;
      const relY = (rect.top - elRect.top) * normY;
      if (relY + (rect.height * normY) < pageOffsetPx || relY > sliceBottom) continue;

      const text = i === 0 ? raw : ' ';
      const xMm = marginLeft + (relX * domToMm);
      const yMm = marginTop + ((relY - pageOffsetPx) * domToMm);
      const fontSizeMm = Math.max(1.6, (parseFloat(style.fontSize) || 12) * normY * domToMm * 0.85);
      const fontSizePt = fontSizeMm * 2.83465;
      const isBold = Number(style.fontWeight) >= 600 || String(style.fontWeight).toLowerCase() === 'bold';
      try { pdf.setFont('NotoSans', isBold ? 'bold' : 'normal'); } catch {}
      pdf.setFontSize(fontSizePt);
      const x = Math.min(marginLeft + usableW, Math.max(marginLeft, xMm));
      const y = yMm + (fontSizeMm * 0.8);
      try {
        pdf.text(text, x, y, { renderingMode: 'invisible' });
      } catch {
        // Skip fallback draw to prevent visible duplicate text.
      }
    }
  }

  if (restoreGraphics) {
    try {
      pdf.restoreGraphicsState();
    } catch {}
  }
}

export async function downloadSearchablePDF({
  paperEl,
  quality = 0.92,
  scale = 2.2,
  pageMargin,
  collectManualCutYs,
  findBestCut,
  drawWatermark,
}) {
  if (!paperEl) throw new Error('[PDF] paper element not found');
  const { default: html2canvas } = await import('html2canvas');
  const jspdfMod = await import('jspdf');
  const { jsPDF, GState: GStateCtor } = jspdfMod;

  const safeScale = Math.max(1.5, Number(scale) || 2.2);
  const jpegQuality = Math.min(0.98, Math.max(0.75, Number(quality) || 0.92));

  const canvas = await html2canvas(paperEl, {
    scale: safeScale,
    useCORS: true,
    backgroundColor: '#fff',
    onclone(doc) {
      const selectorsToHide = [
        '.virtual-page-break-guides',
      ];
      doc.querySelectorAll(selectorsToHide.join(',')).forEach((node) => {
        node.style.display = 'none';
        node.style.visibility = 'hidden';
        node.style.opacity = '0';
      });
    },
  });

  const pdf = new jsPDF('p', 'mm', 'a4');
  await registerNotoSansFont(pdf);

  const pageW = pdf.internal.pageSize.getWidth();
  const pageH = pdf.internal.pageSize.getHeight();
  const margin = pageMargin || { top: 18, right: 20, bottom: 25, left: 20 };
  const usableW = pageW - margin.left - margin.right;
  const usableH = pageH - margin.top - margin.bottom;

  const imgHTotalMm = (canvas.height * usableW) / canvas.width;
  const slicePxIdeal = Math.max(1, Math.round((usableH / imgHTotalMm) * canvas.height));
  const searchRadius = Math.max(28, Math.min(120, Math.round(slicePxIdeal * 0.07)));
  const scanLeft = Math.floor(canvas.width * 0.07);
  const scanRight = Math.ceil(canvas.width * 0.93);

  const manualCutYs = typeof collectManualCutYs === 'function' ? collectManualCutYs(paperEl, canvas.height) : [];
  let manualCutIdx = 0;

  const sliceCanvas = document.createElement('canvas');
  const sctx = sliceCanvas.getContext('2d');
  let offsetY = 0;
  let first = true;

  const domToCanvas = canvas.width / Math.max(1, paperEl.offsetWidth);
  const domToMm = usableW / Math.max(1, paperEl.offsetWidth);

  while (offsetY < canvas.height - 1) {
    if (!first) pdf.addPage();
    first = false;

    while (manualCutIdx < manualCutYs.length && manualCutYs[manualCutIdx] <= offsetY + 8) manualCutIdx++;
    const remaining = canvas.height - offsetY;
    if (remaining <= 2) break;

    let sliceEnd;
    if (remaining <= slicePxIdeal) {
      sliceEnd = canvas.height;
    } else {
      const idealEnd = offsetY + slicePxIdeal;
      const nextManual = manualCutYs[manualCutIdx];
      const useManual = nextManual != null && nextManual > offsetY + 24 && nextManual <= offsetY + Math.floor(slicePxIdeal * 1.45);
      if (useManual) {
        const w0 = Math.max(offsetY + 12, nextManual - 22);
        const w1 = Math.min(canvas.height - 1, nextManual + 22);
        sliceEnd = findBestCut(canvas, w0, w1, scanLeft, scanRight, nextManual);
        while (manualCutIdx < manualCutYs.length && manualCutYs[manualCutIdx] <= sliceEnd + 8) manualCutIdx++;
      } else {
        const winStart = Math.max(offsetY + 24, idealEnd - searchRadius);
        const winEnd = Math.min(canvas.height - 1, idealEnd + searchRadius);
        sliceEnd = findBestCut(canvas, winStart, winEnd, scanLeft, scanRight, idealEnd);
        if (sliceEnd <= offsetY + 20 || sliceEnd > canvas.height) sliceEnd = Math.min(canvas.height, idealEnd);
      }
    }

    const thisH = sliceEnd - offsetY;
    if (thisH <= 0) break;
    const destHmm = (thisH / canvas.height) * imgHTotalMm;

    sliceCanvas.width = canvas.width;
    sliceCanvas.height = thisH;
    sctx.fillStyle = '#fff';
    sctx.fillRect(0, 0, sliceCanvas.width, sliceCanvas.height);
    sctx.drawImage(canvas, 0, offsetY, canvas.width, thisH, 0, 0, canvas.width, thisH);
    const sliceData = sliceCanvas.toDataURL('image/jpeg', jpegQuality);
    pdf.addImage(sliceData, 'JPEG', margin.left, margin.top, usableW, destHmm);

    // Intentionally skip PDF-side watermark draw to keep original preview watermark style.

    embedTextLayer(pdf, paperEl, {
      pageOffsetPx: offsetY / domToCanvas,
      pageHeightPx: thisH / domToCanvas,
      domToMm,
      marginLeft: margin.left,
      marginTop: margin.top,
      usableW,
    });

    if (sliceEnd >= canvas.height) break;
    offsetY = sliceEnd;
  }

  pdf.save('letter.pdf');
}
