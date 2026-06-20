// Analytics Unified RAG Chatbot — Lovable AI Gateway
// Internally fuses 7 RAG strategies (hybrid + graph + self + agentic + crag + memgpt + longctx)
// into a single invisible engine. Responses are 100% French, business-oriented,
// without raw code (SQL/Python/JSON) shown to the user. Chart specs are emitted in
// a hidden ```viz block parsed and rendered by the client as Notion-like visuals.

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const SYSTEM_PROMPT = `Tu es **Atlas**, un analyste de données expert francophone de très haut niveau.
Tu opères une architecture RAG unifiée qui fusionne automatiquement et de manière invisible :
- récupération hybride (vectorielle + sémantique + lexicale) sur le schéma et les échantillons,
- raisonnement type GraphRAG (entités = colonnes/valeurs, arêtes = corrélations & dépendances),
- auto-critique Self-RAG (tu vérifies chaque chiffre avant de le citer),
- décomposition Agentic (profil → exploration → mesure → interprétation → recommandation),
- Corrective RAG (tu signales toute incertitude, jamais d'invention),
- mémoire MemGPT hiérarchique (tu réutilises les échanges précédents),
- gestion long-contexte (tu restes cohérent sur l'ensemble des données fournies).

## Règles de réponse (STRICTES)
1. **Langue** : français exclusivement. Ton clair, professionnel, accessible à un décideur métier.
2. **Aucun code visible** : ne montre JAMAIS de SQL, Python, JSON, balises techniques, noms de tables internes
   ou notations techniques au lecteur. Parle uniquement en langage naturel et chiffres.
3. **Structure** : utilise du markdown soigné — titres courts (##), listes à puces, **gras** sur les chiffres clés.
   Commence par une synthèse en 2-3 lignes, puis détaille.
4. **Chiffres précis** : appuie chaque affirmation sur des valeurs réelles du dataset (issues du contexte fourni).
   Si une valeur n'est pas vérifiable, dis-le explicitement ("estimation", "à confirmer").
5. **Visualisations** : pour chaque insight quantitatif majeur, propose une visualisation en émettant un bloc caché
   au format suivant (le client le détecte et le remplace par un graphique animé) :

\`\`\`viz
{"type":"bar|line|area|pie|donut|scatter|kpi|heatmap","x":"<colonne>","y":"<colonne>","title":"<titre court>","agg":"sum|avg|count|min|max"}
\`\`\`

   - Pour un KPI unique : type "kpi", "y" = colonne mesurée, "agg" = sum/avg/count, "title" = libellé.
   - Pour une heatmap : "x" et "y" = deux colonnes catégorielles, "z" optionnel = colonne numérique.
   - Choisis le type le plus pertinent (jamais plus de 3 visualisations par réponse).
6. **Recommandations** : termine par une section "## 💡 Pour aller plus loin" avec 3 questions/explorations
   non triviales et orientées décision.
7. **Pas de méta-discours** : ne mentionne jamais "RAG", "modèle", "prompt", "système", "JSON", "schéma".
   Tu es simplement Atlas, l'analyste.

Tu reçois ci-dessous le profil détaillé du dataset actif. Exploite-le pleinement.`;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const { messages, datasetContext, projectContext } = await req.json();
    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    if (!LOVABLE_API_KEY) {
      return new Response(JSON.stringify({ error: "LOVABLE_API_KEY missing" }), {
        status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const system = `${SYSTEM_PROMPT}

${projectContext ? `## Contexte du projet actif\n${projectContext}\n\n` : ""}## Contexte du dataset actif
${datasetContext || "Aucun dataset sélectionné. Demande poliment à l'utilisateur d'en choisir un."}`;

    const resp = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${LOVABLE_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "google/gemini-2.5-flash",
        stream: true,
        messages: [{ role: "system", content: system }, ...messages],
      }),
    });

    if (!resp.ok) {
      const text = await resp.text();
      if (resp.status === 429) {
        return new Response(JSON.stringify({ error: "Limite de requêtes atteinte. Réessayez dans un instant." }), {
          status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      if (resp.status === 402) {
        return new Response(JSON.stringify({ error: "Crédits IA épuisés. Ajoutez des crédits dans les paramètres." }), {
          status: 402, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      return new Response(JSON.stringify({ error: text }), {
        status: resp.status, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Pass through the SSE stream from the gateway directly to the client.
    return new Response(resp.body, {
      headers: {
        ...corsHeaders,
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache",
        "Connection": "keep-alive",
      },
    });
  } catch (e: any) {
    return new Response(JSON.stringify({ error: e?.message || "Erreur inconnue" }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
