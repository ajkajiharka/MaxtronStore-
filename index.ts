import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type' };
const jawab = (status: number) => new Response(JSON.stringify({ ok: status === 200 }), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    const { username, code, password } = await req.json();
    const kuat = typeof password === 'string' && password.length >= 12 && /[A-Z]/.test(password) && /[a-z]/.test(password) && /\d/.test(password) && /[^A-Za-z0-9]/.test(password);
    if (!kuat) return jawab(400);
    const hash = [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(code))))].map(b => b.toString(16).padStart(2, '0')).join('');
    const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    const { data: id } = await db.rpc('check_recovery', { p_username: String(username), p_hash: hash });
    if (!id) return jawab(403);
    const { error } = await db.auth.admin.updateUserById(id, { password });
    return jawab(error ? 500 : 200);
  } catch {
    return jawab(400);
  }
});
