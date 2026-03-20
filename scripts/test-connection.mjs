import { supabase } from "../src/lib/supabase.js";

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseKey =
  process.env.SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_ANON_KEY;

const response = await fetch(`${supabaseUrl}/auth/v1/settings`, {
  headers: {
    apikey: supabaseKey
  }
});

if (!response.ok) {
  const body = await response.text();
  throw new Error(`Supabase Auth connection failed: ${response.status} ${body}`);
}

const description = response.headers.get("content-type") || "unknown content type";

console.log(`Auth endpoint reachable: ${response.status} (${description})`);
console.log(`Supabase client ready: ${Boolean(supabase)}`);
