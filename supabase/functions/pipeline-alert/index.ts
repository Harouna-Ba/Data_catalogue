// Pipeline failure alert — sends an email via Resend if RESEND_API_KEY is set.
// Falls back to a structured log response so the UI can show a toast.
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";

interface AlertPayload {
  to: string;
  jobName: string;
  error?: string;
  logs?: { ts: string; level: string; message: string }[];
  attempt?: number;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    const body = (await req.json()) as AlertPayload;
    if (!body?.to || !body?.jobName) {
      return new Response(JSON.stringify({ error: "Missing 'to' or 'jobName'" }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY");
    const logsHtml = (body.logs || []).slice(-20).map(l =>
      `<div style="font-family:monospace;font-size:12px;color:${l.level==='error'?'#dc2626':l.level==='warn'?'#ca8a04':'#475569'}">[${l.level}] ${l.message}</div>`
    ).join("");

    const html = `
      <div style="font-family:system-ui;max-width:560px;padding:24px;border:1px solid #e5e7eb;border-radius:12px">
        <h2 style="color:#dc2626;margin:0 0 12px">❌ Pipeline Job échoué</h2>
        <p><strong>Job :</strong> ${body.jobName}</p>
        ${body.attempt ? `<p><strong>Tentative :</strong> ${body.attempt}</p>` : ""}
        ${body.error ? `<p style="background:#fef2f2;padding:12px;border-radius:8px;color:#991b1b"><strong>Erreur :</strong> ${body.error}</p>` : ""}
        <h3 style="margin-top:20px;font-size:14px">Logs récents</h3>
        <div style="background:#f8fafc;padding:12px;border-radius:8px;max-height:300px;overflow:auto">${logsHtml || '<em>Aucun log</em>'}</div>
        <p style="color:#94a3b8;font-size:11px;margin-top:20px">Notification automatique — Pipelines</p>
      </div>`;

    if (!RESEND_API_KEY) {
      return new Response(JSON.stringify({
        sent: false,
        reason: "RESEND_API_KEY non configurée — alerte loggée uniquement",
        preview: { to: body.to, subject: `[ÉCHEC] Job ${body.jobName}` },
      }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    const resp = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${RESEND_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: "Pipelines <onboarding@resend.dev>",
        to: [body.to],
        subject: `[ÉCHEC] Job ${body.jobName}`,
        html,
      }),
    });

    const data = await resp.json();
    if (!resp.ok) throw new Error(data?.message || `Resend ${resp.status}`);
    return new Response(JSON.stringify({ sent: true, id: data?.id }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e: any) {
    return new Response(JSON.stringify({ error: e?.message || String(e) }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
