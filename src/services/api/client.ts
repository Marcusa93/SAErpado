import { createClient } from "@supabase/supabase-js";

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

export const supabaseClient =
  url && key ? createClient(url, key) : null;

export async function getSupabaseSession() {
  if (!supabaseClient) {
    return null;
  }

  const { data, error } = await supabaseClient.auth.getSession();

  if (error) {
    console.warn("[supabase] no pudimos resolver la sesión activa", error.message);
    return null;
  }

  return data.session ?? null;
}

export async function withMockLatency<T>(value: T, delayMs = 180) {
  await new Promise((resolve) => {
    window.setTimeout(resolve, delayMs);
  });

  return value;
}
