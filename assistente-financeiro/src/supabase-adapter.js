import { supabase } from "./supabase.js";
const ck = ({ data, error }) => { if (error) throw error; return data; };
export const api = {
  list: async t => ck(await supabase.from(t).select("*").order("created_at")),
  insert: async (t, r) => ck(await supabase.from(t).insert(r).select()),
  update: async (t, id, p) => ck(await supabase.from(t).update(p).eq("id", id).select()),
  remove: async (t, id) => ck(await supabase.from(t).delete().eq("id", id)),
};
