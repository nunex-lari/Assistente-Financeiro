import { initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import { initializeFirestore } from "firebase/firestore";
const env = import.meta.env;
const cfg = { apiKey: env.VITE_FIREBASE_API_KEY, authDomain: env.VITE_FIREBASE_AUTH_DOMAIN, projectId: env.VITE_FIREBASE_PROJECT_ID, appId: env.VITE_FIREBASE_APP_ID };
export const configured = Boolean(cfg.apiKey && cfg.authDomain && cfg.projectId && cfg.appId && !cfg.apiKey.startsWith("cole-aqui"));
const app = configured ? initializeApp(cfg) : null;
export const auth = configured ? getAuth(app) : null;
export const db = configured ? initializeFirestore(app, { ignoreUndefinedProperties: true }) : null;
