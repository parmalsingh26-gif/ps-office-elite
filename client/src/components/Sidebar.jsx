import DraftTab from './DraftTab.jsx';
import HistoryTab from './HistoryTab.jsx';
import SettingsTab from './SettingsTab.jsx';

export default function Sidebar({
  user, activeTab, setActiveTab, onLogoutClick, onAdminDashClick,
  onGenerated, setIsGenerating, onScanComplete, onOpenTemplateModal, updatePreviewBranding,
  resetLetterPreview, previewRef, previewData
}) {
  const userId = user?._id || user?.userId;
  const isAdmin = user?.role === 'admin';

  return (
    <div className="h-full flex flex-col bg-amber-50 border-r border-slate-200 shadow-xl overflow-hidden sidebar-anim">
      {/* Header */}
      <div className="flex items-center justify-between px-5 pt-14 pb-3 border-b border-amber-200 flex-shrink-0">
        <div>
          <h3 className="text-lg font-black text-slate-900 leading-tight">PS OFFICE ELITE</h3>
          <p className="text-[10px] text-slate-500 uppercase tracking-wider">AI Letter System</p>
        </div>
        <div className="flex flex-col items-end gap-1">
          <button onClick={onLogoutClick} className="text-[11px] text-red-500 hover:text-red-700 underline">Logout</button>
          {isAdmin && (
            <button onClick={onAdminDashClick} className="text-[10px] text-indigo-500 hover:text-indigo-700 underline">Admin Panel</button>
          )}
        </div>
      </div>

      {/* Tab switcher */}
      <div className="flex border-b border-amber-200 flex-shrink-0">
        {[
          { id: 'draft', label: '📝 Draft', fn: () => setActiveTab('draft') },
          { id: 'history', label: '📂 History', fn: () => setActiveTab('history') },
          { id: 'settings', label: '⚙️ Settings', fn: () => setActiveTab('settings') },
        ].map(t => (
          <button
            key={t.id}
            onClick={t.fn}
            className={`tab-btn flex-1 py-2.5 text-xs font-bold transition-all border-b-2 ${
              activeTab === t.id
                ? 'tab-btn-active border-amber-500 text-amber-700 bg-amber-100'
                : 'border-transparent text-slate-500 hover:text-slate-700'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Tab content */}
      <div className="flex-1 overflow-y-auto">
        <div key={activeTab} className="tab-pane-anim">
          {activeTab === 'draft' && (
            <DraftTab
              userId={userId}
              user={user}
              onGenerated={onGenerated}
              setIsGenerating={setIsGenerating}
              onScanComplete={onScanComplete}
              onOpenTemplateModal={onOpenTemplateModal}
              updatePreviewBranding={updatePreviewBranding}
              resetLetterPreview={resetLetterPreview}
              previewRef={previewRef}
              previewData={previewData}
            />
          )}
          {activeTab === 'history' && (
            <HistoryTab userId={userId} isAdmin={isAdmin} onLoadIntoPreview={onGenerated} />
          )}
          {activeTab === 'settings' && (
            <SettingsTab userId={userId} user={user} />
          )}
        </div>
      </div>

      {/* Footer */}
      <div className="p-3 border-t border-amber-200 text-center flex-shrink-0">
        <p className="text-[9px] text-slate-400 uppercase tracking-widest">System Architect</p>
        <p className="text-[11px] font-bold text-slate-500 tracking-wider">PARMAL SINGH GURJAR</p>
      </div>
    </div>
  );
}
