import { useState } from 'react';

export default function ScanMenu({ scannedText, onClose }) {
  const [pages, setPages] = useState(1);
  const [customInstr, setCustomInstr] = useState('');

  function applyAction(action) {
    let prompt = '';
    const lengthInst = pages > 1
      ? `IMPORTANT: Write a LONG, DETAILED response to fill approx ${pages} PAGES.`
      : 'Keep the response standard professional length (approx 1 page).';

    if (action === 'reply') {
      prompt = `I received this letter:\n------\n"${scannedText}"\n------\n\nTASK: Write a formal Reply. ${lengthInst}`;
    } else if (action === 'copy') {
      prompt = `Source Text:\n------\n"${scannedText}"\n------\n\nTASK: Re-type this exactly same-to-same. Correct minor typos only.`;
    } else if (action === 'custom') {
      prompt = `Source: "${scannedText}"\n\nTASK: ${customInstr}. ${lengthInst}`;
    }

    // Store prompt in roughPoints via global event
    window._scanPrompt = prompt;
    // Dispatch a custom event so DraftTab can pick it up (or use a shared event bus)
    window.dispatchEvent(new CustomEvent('scan-apply', { detail: { prompt } }));
    alert(`✅ Action set! (Target: ${pages} page${pages > 1 ? 's' : ''})\nRough Points mein fill ho gaya. Generate button click karein.`);
    onClose();
  }

  return (
    <div className="fixed inset-0 bg-black/85 backdrop-blur-sm z-50 flex items-center justify-center">
      <div className="bg-white rounded-2xl p-8 w-[90%] max-w-md text-center shadow-2xl">
        <div className="w-14 h-14 bg-purple-100 rounded-full flex items-center justify-center mx-auto mb-4">
          <i className="fas fa-magic text-purple-600 text-2xl"></i>
        </div>
        <h3 className="text-xl font-bold text-slate-800 mb-1">Scan Complete!</h3>

        <div className="bg-green-50 border border-green-200 rounded-lg p-2 inline-flex items-center gap-2 mb-3 text-sm">
          <label className="font-bold text-green-800 text-xs">Target Pages:</label>
          <input type="number" value={pages} onChange={e => setPages(+e.target.value)} min={1} max={5}
            className="w-12 text-center border border-slate-200 rounded px-1 py-0.5 text-sm" />
        </div>
        <p className="text-slate-500 text-sm mb-5">Document read complete. Action select karein:</p>

        <div className="flex flex-col gap-3">
          <button onClick={() => applyAction('reply')}
            className="w-full bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-700 font-bold py-3 px-4 rounded-xl flex items-center gap-3 text-left transition-all">
            <div className="w-8 h-8 bg-indigo-600 rounded-lg flex items-center justify-center flex-shrink-0">
              <i className="fas fa-reply text-white text-sm"></i>
            </div>
            <div>
              <div className="text-sm">Auto-Reply</div>
              <div className="text-xs text-indigo-500 font-normal">AI will write a formal reply</div>
            </div>
          </button>

          <button onClick={() => applyAction('copy')}
            className="w-full bg-green-50 hover:bg-green-100 border border-green-200 text-green-700 font-bold py-3 px-4 rounded-xl flex items-center gap-3 text-left transition-all">
            <div className="w-8 h-8 bg-green-600 rounded-lg flex items-center justify-center flex-shrink-0">
              <i className="fas fa-file-alt text-white text-sm"></i>
            </div>
            <div>
              <div className="text-sm">Type Same-to-Same</div>
              <div className="text-xs text-green-600 font-normal">Exact copy of the letter</div>
            </div>
          </button>

          <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 text-left">
            <input value={customInstr} onChange={e => setCustomInstr(e.target.value)}
              placeholder="Custom: e.g. Translate to Hindi..."
              className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm outline-none focus:border-purple-400 mb-2"
            />
            <button onClick={() => applyAction('custom')}
              className="w-full bg-slate-900 hover:bg-slate-700 text-white font-bold py-2 rounded-lg text-sm transition-all">
              Go
            </button>
          </div>
        </div>

        <button onClick={onClose} className="mt-4 text-slate-400 hover:text-slate-600 text-sm underline">
          Close / Cancel
        </button>
      </div>
    </div>
  );
}
