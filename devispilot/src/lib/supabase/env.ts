// Supabase renomme ses clés : « publishable » (ex-anon) et « secret » (ex-service_role).
// Les deux noms sont acceptés ; le nouveau nom est prioritaire.
// Important : ces lectures restent écrites en toutes lettres pour que Next.js puisse les inclure dans le navigateur.
export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
export const SUPABASE_PUBLIC_KEY =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
