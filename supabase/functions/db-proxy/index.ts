// External DB proxy: connects to MySQL or PostgreSQL on behalf of the client
// and returns the query result as { headers, rows }.
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { Client as PgClient } from "https://deno.land/x/postgres@v0.19.3/mod.ts";
import { Client as MyClient } from "https://deno.land/x/mysql@v2.12.1/mod.ts";

interface Body {
  engine: "mysql" | "postgres";
  host: string;
  port?: string | number;
  database: string;
  user: string;
  password: string;
  query?: string;
  ssl?: boolean;
  limit?: number;
  mode?: "query" | "permissions";
}

const PERMISSION_QUERIES = {
  postgres: `
    SELECT current_user AS "user", current_database() AS "db",
           has_database_privilege(current_user, current_database(), 'CONNECT') AS can_connect,
           has_database_privilege(current_user, current_database(), 'CREATE')  AS can_create
    UNION ALL
    SELECT 'grant'::text, table_schema || '.' || table_name, NULL, NULL
    FROM information_schema.role_table_grants
    WHERE grantee = current_user
    LIMIT 50
  `,
  mysql: "SHOW GRANTS FOR CURRENT_USER()",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    const body = (await req.json()) as Body;
    const mode = body.mode || "query";
    const effectiveQuery = mode === "permissions" ? PERMISSION_QUERIES[body.engine] : body.query;
    if (!body?.engine || !body?.host || !effectiveQuery) {
      return json({ error: "Champs requis manquants (engine, host, query)" }, 400);
    }

    // Loopback addresses cannot be reached from a remote edge function
    if (/^(localhost|127\.0\.0\.1|0\.0\.0\.0|::1)$/i.test(body.host.trim())) {
      return json({
        error: "Impossible de joindre 'localhost' depuis le proxy distant. Exposez votre base via une IP publique, un tunnel (ngrok, Cloudflare Tunnel) ou un service managé (Neon, Supabase, PlanetScale).",
      }, 400);
    }

    const limit = Math.min(Math.max(body.limit ?? 5000, 1), 50000);
    const port = body.port ? Number(body.port) : body.engine === "mysql" ? 3306 : 5432;

    let headers: string[] = [];
    let rows: any[] = [];

    if (body.engine === "postgres") {
      const client = new PgClient({
        hostname: body.host,
        port,
        database: body.database,
        user: body.user,
        password: body.password,
        tls: body.ssl ? { enabled: true, enforce: false } : { enabled: false },
      });
      await client.connect();
      try {
        const res = await client.queryObject<Record<string, any>>(effectiveQuery);
        rows = res.rows.slice(0, limit);
        headers = rows.length ? Object.keys(rows[0]) : [];
      } finally {
        await client.end();
      }
    } else {
      const client = await new MyClient().connect({
        hostname: body.host,
        port,
        username: body.user,
        password: body.password,
        db: body.database,
      });
      try {
        const result = (await client.query(effectiveQuery)) as Record<string, any>[];
        rows = Array.isArray(result) ? result.slice(0, limit) : [];
        headers = rows.length ? Object.keys(rows[0]) : [];
      } finally {
        await client.close();
      }
    }

    // Stringify dates / non-JSON values defensively
    rows = rows.map((r) => {
      const out: Record<string, any> = {};
      for (const k of Object.keys(r)) {
        const v = r[k];
        out[k] = v instanceof Date ? v.toISOString() : v;
      }
      return out;
    });

    return json({ headers, rows, count: rows.length });
  } catch (e: any) {
    return json({ error: e?.message || String(e) }, 500);
  }
});

function json(payload: unknown, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}
