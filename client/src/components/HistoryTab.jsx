import { useState, useEffect } from 'react';

export default function HistoryTab({ userId, isAdmin, onLoadIntoPreview }) {
  const [letters, setLetters] = useState([]);
  const [loading, setLoading] = useState(false);
  const [sort, setSort] = useState('newest');
  const [folderFilter, setFolderFilter] = useState('ALL');
  const [favFilter, setFavFilter] = useState('all');
  const [search, setSearch] = useState('');

  useEffect(() => { loadHistory(); }, [userId]);

  async function loadHistory() {
    setLoading(true);
    try {
      const res = await fetch('/api/history', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: userId || '' })
      });
      const data = await res.json();
      setLetters(Array.isArray(data) ? data : []);
    } catch {
      setLetters([]);
    } finally {
      setLoading(false);
    }
  }

  async function toggleFavorite(letterId) {
    try {
      await fetch('/api/letter/favorite', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ letterId, userId })
      });
      loadHistory();
    } catch {}
  }

  async function deleteItem(letterId) {
    if (!window.confirm('Remove from history?')) return;
    try {
      await fetch('/api/letter/delete', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ letterId, userId })
      });
      loadHistory();
    } catch {}
  }

  function viewItem(letter) {
    onLoadIntoPreview({
      content: letter.finalContent || '',
      letterNo: letter.letter_no || 'No: -',
      letterDate: letter.date || '-',
      senderName: letter.sender || '',
      designation: letter.designation || '',
      receiverName: letter.receiver || '',
      enclosures: letter.enclosures || '',
      copyTo: letter.copy_to || '',
    });
  }

  // Filter + sort
  let filtered = [...letters];
  if (folderFilter !== 'ALL') filtered = filtered.filter(l => l.folder === folderFilter);
  if (favFilter === 'favorites') filtered = filtered.filter(l => l.isFavorite);
  if (search.trim()) {
    const q = search.toLowerCase();
    filtered = filtered.filter(l =>
      (l.topic || '').toLowerCase().includes(q) ||
      (l.receiver || '').toLowerCase().includes(q) ||
      (l.letter_no || '').toLowerCase().includes(q)
    );
  }
  if (sort === 'newest') filtered.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  else filtered.sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));

  return (
    <div className="p-4">
      {/* Filters */}
      <div className="flex flex-wrap gap-2 mb-3">
        <select value={sort} onChange={e => setSort(e.target.value)} className="field-input mb-0 flex-1 min-w-[110px] text-xs">
          <option value="newest">Newest First</option>
          <option value="oldest">Oldest First</option>
        </select>
        <select value={favFilter} onChange={e => setFavFilter(e.target.value)} className="field-input mb-0 flex-1 min-w-[110px] text-xs">
          <option value="all">Show All</option>
          <option value="favorites">Favorites Only</option>
        </select>
        <select value={folderFilter} onChange={e => setFolderFilter(e.target.value)} className="field-input mb-0 flex-1 min-w-[90px] text-xs">
          <option value="ALL">All Folders</option>
          <option value="GEN">General</option>
          <option value="IW">Inward</option>
          <option value="OW">Outward</option>
        </select>
        <button onClick={loadHistory} className="bg-slate-500 hover:bg-slate-600 text-white text-xs font-bold px-3 py-1 rounded transition-all">
          ↻ Refresh
        </button>
      </div>
      <input
        type="text" value={search} onChange={e => setSearch(e.target.value)}
        placeholder="🔍 Search subject, receiver..."
        className="field-input text-xs"
      />

      {loading && <p className="text-center text-slate-400 text-sm py-6 animate-pulse">Loading...</p>}

      {!loading && filtered.length === 0 && (
        <p className="text-center text-slate-400 text-sm py-8">No letters found.</p>
      )}

      {!loading && filtered.map(letter => (
        <div
          key={letter._id}
          className="bg-white border border-slate-100 rounded-xl p-3 mb-2 shadow-sm hover:shadow-md transition-all"
        >
          <div className="flex justify-between items-start">
            <div className="flex-1 min-w-0 mr-2">
              <p className="text-[12px] font-bold text-slate-800 truncate">{letter.topic || 'Untitled'}</p>
              <p className="text-[10px] text-slate-500 truncate">To: {letter.receiver || '—'}</p>
              <p className="text-[10px] text-indigo-600 font-mono">{letter.letter_no}</p>
              <p className="text-[10px] text-slate-400">{letter.date} · {letter.folder || 'GEN'}</p>
            </div>
            <div className="flex flex-col gap-1">
              <button
                onClick={() => toggleFavorite(letter._id)}
                className={`text-sm transition-all ${letter.isFavorite ? 'text-amber-500' : 'text-slate-300 hover:text-amber-400'}`}
                title="Toggle Favorite"
              >★</button>
              <button
                onClick={() => viewItem(letter)}
                className="text-[10px] bg-indigo-500 hover:bg-indigo-600 text-white px-2 py-0.5 rounded font-bold transition-all"
              >View</button>
              <button
                onClick={() => deleteItem(letter._id)}
                className="text-[10px] text-red-400 hover:text-red-600 transition-all"
                title="Delete"
              >🗑</button>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
