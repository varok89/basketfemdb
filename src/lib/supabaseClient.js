import { createClient } from "@supabase/supabase-js";

export const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL;
export const SUPABASE_KEY = import.meta.env.VITE_SUPABASE_KEY;
export const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);

// Llama a una edge function. Lanza Error si el transporte falla.
// Uso: const data = await callFn("mi-funcion", { foo: 1 });
export async function callFn(name, body) {
  const { data, error } = await supabase.functions.invoke(name, { body });
  if (error) throw new Error(error.message || `Fallo llamando ${name}`);
  return data;
}

export async function fetchAll(table, opts = {}) {
  const { order = "id", ascending = true, select = "*", filter = null, pageSize = 5000 } = opts;
  const PAGE = pageSize;
  const build = (from, withCount) => {
    let q = supabase.from(table).select(select, withCount ? { count: "exact" } : undefined)
      .order(order, { ascending }).range(from, from + PAGE - 1);
    if (filter) q = filter(q);
    return q;
  };
  const first = await build(0, true);
  if (first.error) throw first.error;
  const firstData = first.data || [];
  const total = typeof first.count === "number" ? first.count : firstData.length;
  if (total <= PAGE) return { data: firstData };
  const promesas = [];
  for (let from = PAGE; from < total; from += PAGE) promesas.push(build(from, false));
  const rest = await Promise.all(promesas);
  for (const r of rest) if (r.error) throw r.error;
  return { data: firstData.concat(...rest.map(r => r.data || [])) };
}
