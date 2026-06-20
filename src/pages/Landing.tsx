import { motion } from "framer-motion";
import { Link, Navigate } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import AppLogo from "@/components/AppLogo";
import { Button } from "@/components/ui/button";
import {
  Database, GitBranch, Code2, PieChart, Brain, Plug, ArrowRight,
  Shield, Zap, Layers, BarChart3, Sparkles,
} from "lucide-react";

export default function Landing() {
  const { user, loading } = useAuth();

  if (!loading && user) return <Navigate to="/dashboard" replace />;

  return (
    <div className="min-h-screen bg-background text-foreground">
      {/* Top bar */}
      <header className="sticky top-0 z-40 border-b border-border bg-background/80 backdrop-blur supports-[backdrop-filter]:bg-background/60">
        <div className="mx-auto max-w-6xl flex items-center justify-between px-6 h-14">
          <Link to="/" className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl overflow-hidden bg-muted/10 flex items-center justify-center">
              <AppLogo className="w-8 h-8" />
            </div>
            <span className="font-semibold tracking-tight">DataCatalog</span>
          </Link>
          <nav className="hidden md:flex items-center gap-6 text-sm text-muted-foreground">
            <a href="#features" className="hover:text-foreground transition-colors">Capacités</a>
            <a href="#why" className="hover:text-foreground transition-colors">Pourquoi</a>
            <a href="#stats" className="hover:text-foreground transition-colors">Chiffres</a>
          </nav>
          <div className="flex items-center gap-2">
            <Link to="/auth"><Button variant="ghost" size="sm">Connexion</Button></Link>
            <Link to="/auth"><Button size="sm" className="gap-1.5">Get Started <ArrowRight className="w-3.5 h-3.5" /></Button></Link>
          </div>
        </div>
      </header>

      {/* Hero */}
      <section className="relative overflow-hidden">
        <div className="absolute inset-0 -z-10 bg-gradient-to-br from-primary/5 via-background to-muted/30" />
        <div className="absolute inset-x-0 top-0 -z-10 h-[600px] bg-[radial-gradient(ellipse_at_top,hsl(var(--primary)/0.15),transparent_70%)]" />
        <div className="mx-auto max-w-6xl px-6 py-20 md:py-32">
          <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }} className="max-w-3xl">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full border border-border bg-card text-xs text-muted-foreground mb-6">
              <Sparkles className="w-3 h-3 text-primary" />
              Plateforme data tout-en-un · SQL · Python · BI · ML
            </div>
            <h1 className="text-4xl md:text-6xl font-bold tracking-tight leading-[1.05] mb-6">
              Toute votre stack data,<br />
              <span className="text-primary">dans un seul espace.</span>
            </h1>
            <p className="text-lg text-muted-foreground mb-8 max-w-2xl">
              Importez, transformez, requêtez, visualisez et orchestrez vos données — sans devops, sans setup. De l'analyste au data engineer, tout le monde dans le même outil.
            </p>
            <div className="flex flex-col sm:flex-row gap-3">
              <Link to="/auth">
                <Button size="lg" className="gap-2 text-base px-6">Get Started <ArrowRight className="w-4 h-4" /></Button>
              </Link>
              <a href="#features">
                <Button size="lg" variant="outline" className="gap-2 text-base px-6">Voir les capacités</Button>
              </a>
            </div>
            <p className="text-xs text-muted-foreground mt-6">Gratuit pour démarrer · Aucune carte requise · Vos données restent privées</p>
          </motion.div>
        </div>
      </section>

      {/* Features */}
      <section id="features" className="mx-auto max-w-6xl px-6 py-20">
        <div className="text-center mb-12">
          <h2 className="text-3xl md:text-4xl font-bold tracking-tight mb-3">Une plateforme, six métiers data.</h2>
          <p className="text-muted-foreground">Chaque module est conçu pour s'enchaîner naturellement avec les autres.</p>
        </div>
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[
            { icon: Code2, title: "SQL Editor", desc: "Notebook interactif SQL + Python + Markdown. Auto-détection des sources et exécution alasql en mémoire.", color: "text-blue-600" },
            { icon: GitBranch, title: "Pipelines DAG", desc: "Branchement manuel, Python, Spark simulé, alertes email, planification cron.", color: "text-violet-600" },
            { icon: PieChart, title: "BI Studio", desc: "Dashboards drag-and-drop, filtres globaux, géolocalisation Power BI-like.", color: "text-emerald-600" },
            { icon: Database, title: "Catalogue projet", desc: "Workspace arborescent, anti-doublons, versions d'analyse, structure standardisée.", color: "text-amber-600" },
            { icon: Brain, title: "AI Tools", desc: "Chatbot Atlas en streaming, RAG sur vos datasets, ML Workbench intégré.", color: "text-pink-600" },
            { icon: Sparkles, title: "Analytics", desc: "Schémas, volumes et activité pipelines centralisés pour explorer vos données.", color: "text-indigo-600" },
          ].map((f, i) => (
            <motion.div
              key={f.title}
              initial={{ opacity: 0, y: 12 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ delay: i * 0.05 }}
              className="surface-elevated rounded-lg p-5 hover:border-primary/40 transition-colors"
            >
              <f.icon className={`w-6 h-6 mb-3 ${f.color}`} />
              <h3 className="font-semibold mb-1.5">{f.title}</h3>
              <p className="text-sm text-muted-foreground">{f.desc}</p>
            </motion.div>
          ))}
        </div>
      </section>

      {/* Why */}
      <section id="why" className="mx-auto max-w-6xl px-6 py-20 border-t border-border">
        <div className="grid md:grid-cols-2 gap-12 items-center">
          <div>
            <h2 className="text-3xl md:text-4xl font-bold tracking-tight mb-4">Pourquoi DataCatalog ?</h2>
            <p className="text-muted-foreground mb-6">Pas besoin de jongler entre 7 outils. Tout est intégré, tout communique, et vos données ne quittent jamais votre navigateur sauf si vous le décidez.</p>
            <ul className="space-y-3">
              {[
                { icon: Shield, label: "Sécurité de premier plan", desc: "RLS, vault de credentials, RBAC, HIBP, OAuth Google managé." },
                { icon: Zap, label: "Performance en mémoire", desc: "alasql + Pyodide pour des requêtes instantanées, sans serveur." },
                { icon: Layers, label: "Tout connecté", desc: "Un import dans le Catalogue alimente SQL, BI, Pipelines en temps réel." },
              ].map((b) => (
                <li key={b.label} className="flex gap-3">
                  <div className="w-8 h-8 rounded-md bg-primary/10 flex items-center justify-center shrink-0">
                    <b.icon className="w-4 h-4 text-primary" />
                  </div>
                  <div>
                    <div className="font-medium text-sm">{b.label}</div>
                    <div className="text-sm text-muted-foreground">{b.desc}</div>
                  </div>
                </li>
              ))}
            </ul>
          </div>
          <div className="relative">
            <div className="surface-elevated rounded-xl p-6 border-2 border-primary/20">
              <div className="flex items-center gap-2 mb-4">
                <div className="w-2 h-2 rounded-full bg-red-400" />
                <div className="w-2 h-2 rounded-full bg-amber-400" />
                <div className="w-2 h-2 rounded-full bg-emerald-400" />
                <span className="ml-2 text-xs text-muted-foreground font-mono">notebook · analysis.ipynb</span>
              </div>
              <pre className="text-xs font-mono text-foreground/80 leading-relaxed overflow-hidden">
{`-- 1. Détecté automatiquement: ventes_2026
SELECT region, SUM(amount) total
FROM ventes_2026
GROUP BY region
ORDER BY total DESC;

# 2. Python + pandas pour pivot
import pandas as pd
df = ventes_2026.copy()
df.pivot_table(index='region',
               values='amount',
               aggfunc='sum')`}
              </pre>
            </div>
          </div>
        </div>
      </section>

      {/* Stats */}
      <section id="stats" className="bg-muted/30 border-y border-border">
        <div className="mx-auto max-w-6xl px-6 py-16 grid grid-cols-2 md:grid-cols-4 gap-6">
          {[
            { v: "6", l: "modules intégrés" },
            { v: "100%", l: "navigateur — pas de serveur" },
            { v: "10+", l: "formats supportés" },
            { v: "<1s", l: "exécution moyenne SQL" },
          ].map((s) => (
            <div key={s.l} className="text-center">
              <div className="text-3xl md:text-4xl font-bold text-foreground">{s.v}</div>
              <div className="text-xs text-muted-foreground mt-1">{s.l}</div>
            </div>
          ))}
        </div>
      </section>

      {/* CTA */}
      <section className="mx-auto max-w-4xl px-6 py-24 text-center">
        <BarChart3 className="w-12 h-12 mx-auto mb-6 text-primary" />
        <h2 className="text-3xl md:text-5xl font-bold tracking-tight mb-4">Prêt à unifier votre stack data ?</h2>
        <p className="text-muted-foreground mb-8 max-w-xl mx-auto">Créez votre espace en 30 secondes. Aucune carte bancaire. Importez vos premiers fichiers et lancez votre première requête tout de suite.</p>
        <Link to="/auth">
          <Button size="lg" className="gap-2 text-base px-8">Get Started gratuitement <ArrowRight className="w-4 h-4" /></Button>
        </Link>
      </section>

      <footer className="border-t border-border">
        <div className="mx-auto max-w-6xl px-6 py-8 flex items-center justify-between text-xs text-muted-foreground">
          <span>© {new Date().getFullYear()} DataCatalog. Tous droits réservés.</span>
          <div className="flex gap-4">
            <Link to="/auth" className="hover:text-foreground">Connexion</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
