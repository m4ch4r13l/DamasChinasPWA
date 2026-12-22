import { initializeApp, type FirebaseApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  getAuth,
  type Auth,
} from 'firebase/auth';
import {
  getFirestore,
  type Firestore,
} from 'firebase/firestore';

/**
 * PEGA AQUÍ LAS CREDENCIALES DE TU PROYECTO FIREBASE (mismo proyecto que tu app Android).
 * También puedes definirlas mediante variables de entorno VITE_FIREBASE_*.
 */
export const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || 'AIzaSyAJHKkWAsJnLc4P-MaKiQVa0QaMmgtgVuw',
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || 'gen-lang-client-0319175286.firebaseapp.com',
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || 'gen-lang-client-0319175286',
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || 'gen-lang-client-0319175286.firebasestorage.app',
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '1092659113792',
  appId: import.meta.env.VITE_FIREBASE_APP_ID || '1:1092659113792:web:a862dc85d68861ed4954a5',
};

/**
 * CRÍTICO: No uses la base "(default)".
 * Pega aquí el Database ID con nombre de tu base Firestore (exactamente el mismo que usa Android).
 */
export const FIRESTORE_DATABASE_ID =
  import.meta.env.VITE_FIRESTORE_DATABASE_ID ||
  'ai-studio-android-damaschi-5d65b00d-9ec6-4c50-bb45-dda1338ad518';

function isPlaceholder(value: string): boolean {
  return !value || value.startsWith('PEGAR_');
}

export const isFirebaseConfigured: boolean =
  !isPlaceholder(firebaseConfig.apiKey) &&
  !isPlaceholder(firebaseConfig.projectId) &&
  !isPlaceholder(firebaseConfig.appId) &&
  !isPlaceholder(FIRESTORE_DATABASE_ID) &&
  FIRESTORE_DATABASE_ID !== '(default)';

let appInstance: FirebaseApp | null = null;
let authInstance: Auth | null = null;
let dbInstance: Firestore | null = null;

if (isFirebaseConfigured) {
  appInstance = initializeApp(firebaseConfig);
  authInstance = getAuth(appInstance);
  // Inicialización obligatoria apuntando explícitamente al Database ID con nombre
  dbInstance = getFirestore(appInstance, FIRESTORE_DATABASE_ID);
}

export const app = appInstance;
export const auth = authInstance;
export const db = dbInstance;

export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });
