import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return new Response(JSON.stringify({ error: "Method not allowed" }), { status: 405, headers: { ...cors, "Content-Type": "application/json" } });

  try {
    const { username, password } = await req.json();
    if (typeof username !== "string" || typeof password !== "string" || !username.trim() || !password) {
      return new Response(JSON.stringify({ error: "กรุณากรอกชื่อผู้ใช้และรหัสผ่าน" }), { status: 400, headers: { ...cors, "Content-Type": "application/json" } });
    }

    const url = Deno.env.get("SUPABASE_URL")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
    const admin = createClient(url, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } });

    const { data: profile, error: profileError } = await admin
      .from("profiles").select("id").eq("username", username.trim()).maybeSingle();
    if (profileError || !profile) throw new Error("ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง");

    const { data: userData, error: userError } = await admin.auth.admin.getUserById(profile.id);
    if (userError || !userData.user?.email) throw new Error("บัญชีนี้ยังไม่มีอีเมลสำหรับเข้าสู่ระบบ กรุณาให้ผู้ดูแลตรวจสอบบัญชี");

    const publicClient = createClient(url, anonKey, { auth: { autoRefreshToken: false, persistSession: false } });
    const { data, error } = await publicClient.auth.signInWithPassword({
      email: userData.user.email, password
    });
    if (error || !data.session) throw new Error("ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง");

    return new Response(JSON.stringify({
      access_token: data.session.access_token,
      refresh_token: data.session.refresh_token
    }), { status: 200, headers: { ...cors, "Content-Type": "application/json" } });
  } catch (error) {
    return new Response(JSON.stringify({ error: error instanceof Error ? error.message : "เข้าสู่ระบบไม่สำเร็จ" }), {
      status: 400, headers: { ...cors, "Content-Type": "application/json" }
    });
  }
});
