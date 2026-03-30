import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';

// Firebase Console: Authentication > Sign-in method > Google enable; Authorized domains mein localhost (aur deploy URL) add karein
const firebaseConfig = {
  apiKey: "AIzaSyBVkmpVfQYQn2aSWR8CoTxVOBJW7jLCGDA",
  authDomain: "nyaysahayak-auth-efab5.firebaseapp.com",
  projectId: "nyaysahayak-auth-efab5",
  storageBucket: "nyaysahayak-auth-efab5.firebasestorage.app",
  messagingSenderId: "156801611450",
  appId: "1:156801611450:web:3be1f88c53e4546a7ff483"
};

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });
