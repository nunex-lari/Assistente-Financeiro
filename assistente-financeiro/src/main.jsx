import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import htm from "htm";
import { supabase, configured } from "./supabase.js";
import { createApp } from "./app.js";
import { RULES } from "./rules.js";
import { api } from "./supabase-adapter.js";
import "./style.css";
const html = htm.bind(React.createElement);
const App = createApp(React, html, api, RULES);
const auth = {
  signIn: async (email, password) => { const { error } = await supabase.auth.signInWithPassword({ email, password }); return error ? error.message : null; },
  signUp: async (email, password, nome) => {
    const { data, error } = await supabase.auth.signUp({ email, password, options: { data: { nome } } });
    return error ? error.message : data.session ? null : "Conta criada. Confirme o e-mail e depois entre.";
  },
};
function Root() {
  const [s, setS] = useState(undefined);
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setS(data.session));
    const { data } = supabase.auth.onAuthStateChange((_e, x) => setS(x));
    return () => data.subscription.unsubscribe();
  }, []);
  if (s === undefined) return null;
  return html`<${App} user=${s && s.user} auth=${auth} onSignOut=${() => supabase.auth.signOut()}/>`;
}
createRoot(document.getElementById("root")).render(configured ? html`<${Root}/>` : html`<div class="auth"><div class="c"><h1>Configuração necessária</h1><p>Crie o arquivo .env a partir do .env.example e reinicie.</p></div></div>`);
