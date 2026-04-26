import { useState, useEffect } from 'react';
import { auth, googleProvider } from '../firebase.js';
import {
  signInWithRedirect, getRedirectResult, signInWithPopup, onAuthStateChanged,
  signInWithEmailAndPassword, createUserWithEmailAndPassword
} from 'firebase/auth';
import AdminModal from './AdminModal.jsx';

const REDIRECT_FLAG = 'google_redirect_pending';

// React Strict Mode effect do baar chalta hai — pehli baar result consume ho jata hai, doosri baar null aata hai; isliye ye ref
let redirectSuccessHandled = false;
let authStateHandled = false;

export default function LoginScreen({ onLogin }) {
  const [tab, setTab] = useState('login'); // 'login' | 'signup'
  const [email, setEmail] = useState('');
  const [pass, setPass] = useState('');
  const [regName, setRegName] = useState('');
  const [regMobile, setRegMobile] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPass, setRegPass] = useState('');
  const [status, setStatus] = useState('');
  const [loading, setLoading] = useState(false);
  const [showAdmin, setShowAdmin] = useState(false);

  // Google redirect se wapas aane par result handle karo
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      // Redirect/popup ke baad agar user set ho gaya, to server verify kar do
      if (u && !authStateHandled) {
        authStateHandled = true;
        verifyWithServer(u);
      }
    });

    getRedirectResult(auth).then(async (result) => {
      const hadRedirect = sessionStorage.getItem(REDIRECT_FLAG) === '1';
      sessionStorage.removeItem(REDIRECT_FLAG);

      const user = result?.user || auth.currentUser;
      if (user) {
        redirectSuccessHandled = true;
        authStateHandled = true;
        await verifyWithServer(user);
        return;
      }

      if (hadRedirect) {
        // StrictMode + redirect async: thoda wait karke authStateChanged ko chance do
        setTimeout(() => {
          if (redirectSuccessHandled) return;
          if (auth.currentUser) {
            redirectSuccessHandled = true;
            authStateHandled = true;
            verifyWithServer(auth.currentUser);
            return;
          }
          setStatus('⚠️ Login complete nahi hua. Dobara try karein.');
        }, 800);
      }
    }).catch((e) => {
      if (e?.code === 'auth/unauthorized-domain') {
        const host = (() => { try { return window.location.host; } catch { return 'this domain'; } })();
        setStatus(`❌ Firebase Authorized Domains me "${host}" add nahi hai.\nFirebase Console → Authentication → Settings → Authorized domains me "${host}" (aur production domain) add karo. (localhost already ho to LAN IP bhi add karna padega).`);
      }
      else if (e?.code && e.code !== 'auth/popup-closed-by-user')
        setStatus('❌ ' + (e.message || 'Google login failed'));
    });
    return () => unsub();
  }, []);

  async function verifyWithServer(firebaseUser) {
    setLoading(true);
    setStatus('🔄 Verifying with server...');
    try {
      const token = await firebaseUser.getIdToken(true);
      const payload = { 
        token, 
        type: 'google',
        uid: firebaseUser.uid,
        email: firebaseUser.email,
        name: firebaseUser.displayName,
        photo: firebaseUser.photoURL
      };

      const res = await fetch('/api/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (data.success) {
        setStatus('✅ Login successful!');
        speak(`Welcome ${data.user?.name || ''}`);
        onLogin({ ...data.user, authToken: data.token });
      } else {
        setStatus('❌ ' + (data.message || 'Server login failed'));
      }
    } catch (err) {
      setStatus('❌ ' + err.message);
    } finally {
      setLoading(false);
    }
  }

  function speak(text) {
    try {
      const u = new SpeechSynthesisUtterance(text);
      window.speechSynthesis.speak(u);
    } catch {}
  }

  function handleGoogleLogin() {
    if (loading) return;
    redirectSuccessHandled = false;
    authStateHandled = false;
    setLoading(true);
    setStatus('⏳ Google par redirect ho raha hai...');
    try {
      sessionStorage.setItem(REDIRECT_FLAG, '1');
      signInWithRedirect(auth, googleProvider);
    } catch (e) {
      setLoading(false);
      setStatus('❌ ' + (e?.message || 'Google login start nahi ho paya. Dobara try karein.'));
    }
  }

  async function handleGooglePopupLogin() {
    if (loading) return;
    redirectSuccessHandled = false;
    authStateHandled = false;
    setLoading(true);
    setStatus('⏳ Google popup open ho raha hai...');
    try {
      const result = await signInWithPopup(auth, googleProvider);
      if (result?.user) await verifyWithServer(result.user);
      else setStatus('⚠️ Popup login complete nahi hua.');
    } catch (e) {
      if (e?.code === 'auth/unauthorized-domain') {
        const host = (() => { try { return window.location.host; } catch { return 'this domain'; } })();
        setStatus(`❌ Firebase Authorized Domains me "${host}" add nahi hai.\nFirebase Console → Authentication → Settings → Authorized domains me "${host}" add karo.`);
      } else if (e?.code === 'auth/popup-blocked') {
        setStatus('❌ Popup blocked. Browser me popups allow karke try karein, ya Redirect login use karein.');
      } else if (e?.code === 'auth/popup-closed-by-user') {
        setStatus('⚠️ Popup aapne close kar diya hai. Dobara try karein.');
      } else if (e?.code) {
        setStatus('❌ ' + (e.message || 'Google popup login failed'));
      }
    } finally {
      setLoading(false);
    }
  }

  async function handleEmailLogin(e) {
    e.preventDefault();
    if (!email || !pass) { setStatus('⚠️ Email aur Password dono bharein'); return; }
    setLoading(true);
    setStatus('🔄 Verifying...');
    try {
      await signInWithEmailAndPassword(auth, email, pass);
      const res = await fetch('/api/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, type: 'email_auth' })
      });
      const data = await res.json();
      if (data.success) { speak(`Welcome ${data.user?.name || ''}`); onLogin({ ...data.user, authToken: data.token }); }
      else setStatus('❌ ' + (data.message || 'Login failed'));
    } catch (err) {
      setStatus('❌ Wrong Email/Password');
    } finally {
      setLoading(false);
    }
  }

  async function handleSignup(e) {
    e.preventDefault();
    if (!regName || !regMobile || !regEmail || !regPass) { setStatus('⚠️ Sab fields bharein'); return; }
    setLoading(true);
    setStatus('🔄 Account bana raha hai...');
    try {
      await createUserWithEmailAndPassword(auth, regEmail, regPass);
      const res = await fetch('/api/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: regName, email: regEmail, mobile: regMobile, type: 'signup' })
      });
      const data = await res.json();
      if (data.success) { speak(`Welcome ${regName}`); onLogin({ ...data.user, authToken: data.token }); }
      else setStatus('❌ ' + (data.message || 'Signup failed'));
    } catch (err) {
      setStatus('❌ ' + err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="login-bg flex items-center justify-center min-h-screen p-4 relative">
      {/* Admin Button — fixed top-left, above the card */}
      <button
        onClick={() => setShowAdmin(true)}
        className="admin-login-btn absolute top-5 left-5 z-10 text-white text-xs font-bold px-4 py-2 rounded-full shadow-lg border border-white/40 flex items-center gap-2 transition-all"
      >
        <i className="fas fa-user-shield"></i> ADMIN LOGIN
      </button>

      {/* Layout */}
      <div className="w-full max-w-5xl mx-auto grid grid-cols-1 lg:grid-cols-2 gap-8 items-center">
        {/* Hero / Features */}
        <div className="hidden lg:block relative">
          <div className="absolute -top-10 -left-10 w-72 h-72 rounded-full bg-sky-200/60 blur-2xl animate-float-slow"></div>
          <div className="absolute -bottom-12 -right-12 w-72 h-72 rounded-full bg-indigo-200/60 blur-2xl animate-float-slower"></div>

          <div className="relative">
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/60 backdrop-blur border border-white/60 text-xs font-bold text-slate-700 shadow-sm">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
              PS OFFICE ELITE • DocuMitra AI
            </div>

            <h2 className="mt-4 text-4xl font-black tracking-tight text-slate-900 leading-tight">
              Draft official letters
              <span className="text-indigo-600"> faster</span>,
              export as <span className="text-slate-900">PDF/Word</span>.
            </h2>
            <p className="mt-3 text-slate-700/80 text-sm leading-relaxed max-w-md">
              Templates, watermark, scan-to-text (OCR), history & favorites — designed for real office workflows.
            </p>

            <div className="mt-6 grid grid-cols-2 gap-3 max-w-md">
              {[
                { icon: 'fa-bolt', t: 'Fast drafting', d: 'AI generates clean HTML format' },
                { icon: 'fa-file-pdf', t: 'PDF export', d: 'Watermark + print-ready A4' },
                { icon: 'fa-file-word', t: 'Word export', d: 'Shareable .doc instantly' },
                { icon: 'fa-shield-halved', t: 'Admin controls', d: 'Model switching & dashboard' },
              ].map((f) => (
                <div key={f.t} className="premium-feature-card rounded-xl p-4">
                  <div className="w-9 h-9 rounded-lg premium-feature-icon text-white flex items-center justify-center mb-2">
                    <i className={`fas ${f.icon} text-sm`}></i>
                  </div>
                  <div className="text-sm font-black text-slate-900">{f.t}</div>
                  <div className="text-[11px] text-slate-600 mt-0.5 leading-snug">{f.d}</div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Login Card */}
        <div className="login-card-wrap premium-login-card relative z-[2] rounded-2xl p-8 w-full max-w-sm shadow-2xl lg:justify-self-end">
        {/* Brand */}
        <div className="text-center mb-6">
          <div className="w-16 h-16 bg-indigo-50 border border-indigo-100 rounded-full flex items-center justify-center mx-auto mb-4 text-3xl text-indigo-600 shadow-inner">
            <i className="fas fa-train"></i>
          </div>
          <h1 className="text-3xl font-black mb-1">
            <span className="text-slate-800">Docu</span><span className="text-indigo-600">Mitra AI</span>
          </h1>
          <p className="text-slate-400 text-[11px] tracking-widest uppercase">PSG Ultimate Office Automation</p>
        </div>

        {/* Tabs */}
        <div className="flex bg-slate-100 p-1 rounded-lg mb-5 border border-slate-200">
          <button
            onClick={() => { setTab('login'); setStatus(''); }}
            className={`flex-1 py-2 text-sm font-semibold rounded-md transition-all ${tab === 'login' ? 'bg-white text-indigo-700 shadow border border-slate-200' : 'text-slate-500 hover:text-slate-700'}`}
          >Login</button>
          <button
            onClick={() => { setTab('signup'); setStatus(''); }}
            className={`flex-1 py-2 text-sm font-semibold rounded-md transition-all ${tab === 'signup' ? 'bg-white text-indigo-700 shadow border border-slate-200' : 'text-slate-500 hover:text-slate-700'}`}
          >Create Account</button>
        </div>

        {tab === 'login' ? (
          <div>
            {/* Google Login */}
            <button
              onClick={handleGooglePopupLogin}
              disabled={loading}
              className="w-full flex items-center justify-center gap-3 bg-white hover:bg-slate-50 text-slate-700 font-semibold py-3 px-4 rounded-lg mb-4 shadow transition-all disabled:opacity-60 premium-google-btn"
            >
              <img src="https://www.gstatic.com/firebasejs/ui/2.0.0/images/auth/google.svg" alt="G" className="w-5 h-5" />
              Continue with Google
            </button>
            <button
              type="button"
              onClick={handleGoogleLogin}
              disabled={loading}
              className="w-full text-[11px] font-bold text-slate-500 hover:text-slate-700 mb-4 underline underline-offset-4 disabled:opacity-60"
            >
              Redirect me try karein (agar popup blocked ho)
            </button>

            <div className="relative flex items-center my-4">
              <div className="flex-1 h-px bg-slate-200"></div>
              <span className="px-3 text-slate-400 text-[11px] uppercase">or email</span>
              <div className="flex-1 h-px bg-slate-200"></div>
            </div>

            <form onSubmit={handleEmailLogin}>
              <input
                type="email" value={email} onChange={e => setEmail(e.target.value)}
                placeholder="Email Address"
                className="w-full bg-slate-50 border border-slate-200 text-slate-800 placeholder-slate-400 rounded-lg px-4 py-3 text-sm mb-3 outline-none focus:border-indigo-400 focus:bg-white transition-colors"
              />
              <input
                type="password" value={pass} onChange={e => setPass(e.target.value)}
                placeholder="Password"
                className="w-full bg-slate-50 border border-slate-200 text-slate-800 placeholder-slate-400 rounded-lg px-4 py-3 text-sm mb-4 outline-none focus:border-indigo-400 focus:bg-white transition-colors"
              />
              <button
                type="submit" disabled={loading}
                className="w-full premium-primary-btn text-white font-bold py-3 rounded-lg transition-all disabled:opacity-60 shadow-md"
              >
                {loading ? '⏳ Please wait...' : 'Login Securely'}
              </button>
            </form>
          </div>
        ) : (
          <form onSubmit={handleSignup}>
            {[
              { val: regName, set: setRegName, ph: 'Full Name', type: 'text' },
              { val: regMobile, set: setRegMobile, ph: 'Mobile Number (+91)', type: 'tel' },
              { val: regEmail, set: setRegEmail, ph: 'Email Address', type: 'email' },
              { val: regPass, set: setRegPass, ph: 'Create Password', type: 'password' },
            ].map(({ val, set, ph, type }) => (
              <input
                key={ph} type={type} value={val} onChange={e => set(e.target.value)}
                placeholder={ph}
                className="w-full bg-slate-50 border border-slate-200 text-slate-800 placeholder-slate-400 rounded-lg px-4 py-3 text-sm mb-3 outline-none focus:border-emerald-500 focus:bg-white transition-colors"
              />
            ))}
            <button
              type="submit" disabled={loading}
              className="w-full premium-accent-btn text-white font-bold py-3 rounded-lg transition-all disabled:opacity-60 shadow-md"
            >
              {loading ? '⏳ Please wait...' : 'Create New Account'}
            </button>
          </form>
        )}

        {/* Status */}
        {status && (
          <p className={`mt-4 text-center text-xs font-semibold min-h-[18px] ${status.startsWith('❌') ? 'text-red-500' : status.startsWith('✅') ? 'text-emerald-600' : 'text-slate-600'}`}>
            {status}
          </p>
        )}
        </div>
      </div>

      {showAdmin && <AdminModal onClose={() => setShowAdmin(false)} onLogin={onLogin} />}
    </div>
  );
}
