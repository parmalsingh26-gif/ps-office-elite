import { useState, useRef, useCallback } from 'react';
import Sidebar from './Sidebar.jsx';
import LetterPreview from './LetterPreview.jsx';
import UserProfile from './UserProfile.jsx';
import LogoutModal from './LogoutModal.jsx';
import AdminDashboard from './AdminDashboard.jsx';
import ScanMenu from './ScanMenu.jsx';
import TemplateModal from './TemplateModal.jsx';

export default function AppLayout({ user, onLogout }) {
  const [sidebarOpen, setSidebarOpen] = useState(window.innerWidth > 768);
  const [activeTab, setActiveTab] = useState('draft');
  const [showLogout, setShowLogout] = useState(false);
  const [showAdminDash, setShowAdminDash] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [showScanMenu, setShowScanMenu] = useState(false);
  const [showTemplateModal, setShowTemplateModal] = useState(false);
  const [scannedText, setScannedText] = useState('');
  const [pendingTemplate, setPendingTemplate] = useState(null); // form values to save as template
  const previewRef = useRef(null);

  // Shared preview state — DraftTab updates this, LetterPreview reads it
  const [previewData, setPreviewData] = useState({
    content: '<p><br></p>',
    letterNo: '',
    letterDate: '',
    senderName: '',
    designation: '',
    receiverName: '',
    enclosures: '',
    copyTo: '',
    orgType: 'None',
    customHeader: '',
    logoSrc: '',
    watermarkSrc: '',
    watermarkText: '',
    lineSpacing: 'ls-1-2',
    paraSpacing: 'ps-6',
  });

  const handleGenerated = useCallback((data) => {
    setPreviewData(prev => ({
      ...prev,
      content: data.content,
      letterNo: 'No: ' + data.letterNo,
      letterDate: 'Date: ' + data.letterDate,
      senderName: (data.senderName || '').toUpperCase() || 'AUTHORIZED SIGNATORY',
      designation: data.designation || '',
      receiverName: data.receiverName || '',
      enclosures: data.enclosures || '',
      copyTo: data.copyTo || '',
    }));
  }, []);

  const handleScanComplete = useCallback((text) => {
    setScannedText(text);
    setShowScanMenu(true);
  }, []);

  const handleOpenTemplateModal = useCallback((formValues) => {
    setPendingTemplate(formValues);
    setShowTemplateModal(true);
  }, []);

  const updatePreviewBranding = useCallback((key, value) => {
    setPreviewData(prev => ({ ...prev, [key]: value }));
  }, []);

  /** Letter body + meta/signature/extras — logo/org header (branding) re-draft se sync rehta hai */
  const resetLetterPreview = useCallback(() => {
    setPreviewData(prev => ({
      ...prev,
      content: '<p><br></p>',
      letterNo: '',
      letterDate: '',
      senderName: '',
      designation: '',
      receiverName: '',
      enclosures: '',
      copyTo: '',
    }));
  }, []);

  return (
    <div className="app-print-shell flex w-full h-screen overflow-hidden bg-slate-100 relative">
      {/* Hamburger toggle */}
      <button
        onClick={() => setSidebarOpen(v => !v)}
        className="fixed top-3 left-3 z-[1001] w-10 h-10 bg-slate-900 text-white rounded-lg flex items-center justify-center shadow-lg hover:bg-slate-700 transition-all no-print"
        title={sidebarOpen ? 'Sidebar band karein' : 'Sidebar kholen'}
      >
        <i className={`fas ${sidebarOpen ? 'fa-times' : 'fa-bars'}`}></i>
      </button>

      {/* Overlay (mobile) */}
      {sidebarOpen && window.innerWidth <= 768 && (
        <div
          className="fixed inset-0 bg-black/40 z-[999] no-print"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <div
        className={`fixed top-0 left-0 h-full z-[1000] transition-transform duration-250 no-print ${sidebarOpen ? 'translate-x-0' : '-translate-x-full'}`}
        style={{ width: '380px', maxWidth: '90vw' }}
      >
        <Sidebar
          user={user}
          activeTab={activeTab}
          setActiveTab={setActiveTab}
          onLogoutClick={() => setShowLogout(true)}
          onAdminDashClick={() => setShowAdminDash(true)}
          onGenerated={handleGenerated}
          setIsGenerating={setIsGenerating}
          onScanComplete={handleScanComplete}
          onOpenTemplateModal={handleOpenTemplateModal}
          updatePreviewBranding={updatePreviewBranding}
          resetLetterPreview={resetLetterPreview}
          previewRef={previewRef}
          previewData={previewData}
        />
      </div>

      {/* Preview area */}
      <div
        className="app-print-main flex-1 overflow-y-auto flex flex-col items-center bg-slate-200 transition-all duration-250"
        style={{ marginLeft: sidebarOpen ? (window.innerWidth > 768 ? '380px' : '0') : '0' }}
      >
        <UserProfile
          user={user}
          onLogoutClick={() => setShowLogout(true)}
        />
        <div ref={previewRef} className="app-print-preview-wrap w-full flex justify-center py-8 px-2 relative">
          <LetterPreview
            previewData={previewData}
            isGenerating={isGenerating}
            onResetLetterPreview={resetLetterPreview}
          />
        </div>
      </div>

      {/* Modals */}
      {showLogout && (
        <LogoutModal
          onCancel={() => setShowLogout(false)}
          onConfirm={() => { setShowLogout(false); onLogout(); }}
        />
      )}
      {showAdminDash && (
        <AdminDashboard user={user} onClose={() => setShowAdminDash(false)} />
      )}
      {showScanMenu && (
        <ScanMenu
          scannedText={scannedText}
          onClose={() => setShowScanMenu(false)}
        />
      )}
      {showTemplateModal && (
        <TemplateModal
          userId={user._id || user.userId}
          formValues={pendingTemplate}
          onClose={() => setShowTemplateModal(false)}
        />
      )}

      {/* Global AI Generating Overlay */}
      {isGenerating && (
        <div className="fixed inset-0 z-[9999] flex flex-col items-center justify-center bg-white/70 backdrop-blur-md">
           <div className="relative mb-6">
              <i className="fas fa-file-alt text-6xl text-slate-200"></i>
              <i className="fas fa-pen-fancy text-4xl text-blue-600 absolute -bottom-2 -right-2 animate-bounce"></i>
           </div>
           <h2 className="text-2xl font-black text-slate-800 tracking-wide mb-2 font-serif">Drafting Letter...</h2>
           <p className="text-sm font-semibold text-slate-500 tracking-wide">Using AI to craft perfection</p>
        </div>
      )}
    </div>
  );
}
