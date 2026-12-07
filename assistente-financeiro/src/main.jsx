import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import htm from "htm";
import { onAuthStateChanged, signInWithEmailAndPassword, createUserWithEmailAndPassword, updateProfile, signOut } from "firebase/auth";
import { auth as fbAuth, configured } from "./firebase.js";
import { createApp } from "./app.js";
import { RULES } from "./rules.js";
import { api } from "./firebase-adapter.js";
import "./style.css";
const html = htm.bind(React.createElement);
const App = createApp(React, html, api, RULES);
const toUser = u => u && { id: u.uid, email: u.email, nome: u.displayName };
let push = null;
const ERR = { "auth/invalid-credential": "E-mail ou senha incorretos.", "auth/wrong-password": "E-mail ou senha incorretos.", "auth/user-not-found": "E-mail ou senha incorretos.", "auth/email-already-in-use": "Este e-mail já tem conta. Use a aba Entrar.", "auth/weak-password": "A senha precisa ter pelo menos 6 caracteres.", "auth/invalid-email": "E-mail inválido.", "auth/too-many-requests": "Muitas tentativas. Aguarde um pouco e tente de novo.", "auth/operation-not-allowed": "Ative o login por E-mail/senha no Firebase (Authentication > Sign-in method)." };
const msg = e => ERR[e.code] || e.message;
const auth = {
  signIn: async (email, password) => { try { await signInWithEmailAndPassword(fbAuth, email, password); return null; } catch (e) { return msg(e); } },
  signUp: async (email, password, nome) => {
    try { const c = await createUserWithEmailAndPassword(fbAuth, email, password); if (nome) { await updateProfile(c.user, { displayName: nome }); if (push) push(c.user); } return null; } catch (e) { return msg(e); }
  },
};
function Root() {
  const [s, setS] = useState(undefined);
  useEffect(() => { push = u => setS(toUser(u)); return onAuthStateChanged(fbAuth, u => setS(toUser(u) || null)); }, []);
  if (s === undefined) return null;
  return html`<${App} user=${s} auth=${auth} onSignOut=${() => signOut(fbAuth)}/>`;
}
createRoot(document.getElementById("root")).render(configured ? html`<${Root}/>` : html`<div class="auth"><div class="c"><h1>Configuração necessária</h1><p>Preencha as variáveis VITE_FIREBASE_* no arquivo .env (modelo em .env.example) e reinicie.</p></div></div>`);
// Aplicativo web: registra o service worker (só no site publicado; não mexe nos dados)
if ("serviceWorker" in navigator && import.meta.env.PROD) window.addEventListener("load", () => navigator.serviceWorker.register("/sw.js").catch(() => {}));
