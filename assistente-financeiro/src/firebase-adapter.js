import { collection, doc, getDocs, updateDoc, deleteDoc, writeBatch, query, where } from "firebase/firestore";
import { auth, db } from "./firebase.js";
// Dados em: users/{uid}/{tabela}/{id}. Cada usuário só acessa o próprio caminho (ver firestore.rules).
const col = t => collection(db, "users", auth.currentUser.uid, t);
const clean = o => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined));
export const api = {
  list: async t => (await getDocs(col(t))).docs.map(d => ({ ...d.data(), id: d.id })).sort((a, b) => String(a.created_at || "").localeCompare(String(b.created_at || ""))),
  insert: async (t, r) => {
    const b = writeBatch(db), at = new Date().toISOString();
    const out = [].concat(r).map(x => { const ref = doc(col(t)), row = { ...clean(x), created_at: at }; b.set(ref, row); return { ...row, id: ref.id }; });
    await b.commit(); return out;
  },
  update: async (t, id, p) => { await updateDoc(doc(col(t), id), clean(p)); },
  remove: async (t, id) => {
    await deleteDoc(doc(col(t), id));
    // mesmo comportamento de antes: cartão removido deixa os gastos sem cartão; caixinha removida apaga as movimentações dela
    if (t === "cards") for (const d of (await getDocs(query(col("transactions"), where("card_id", "==", id)))).docs) await updateDoc(d.ref, { card_id: null });
    if (t === "pockets") for (const d of (await getDocs(query(col("pocket_moves"), where("pocket_id", "==", id)))).docs) await deleteDoc(d.ref);
  },
};
