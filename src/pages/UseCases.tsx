import AppLayout from "@/components/AppLayout";
import {
  ShoppingCart, Users, Truck, HeartPulse, Banknote, Factory,
  MapPin, AlertTriangle, TrendingUp, Database, Sparkles, GitBranch,
  BarChart3, FileSearch, Bot, Map as MapIcon,
} from "lucide-react";
import { Link } from "react-router-dom";

interface UseCase {
  id: string;
  title: string;
  persona: string;
  icon: any;
  problem: string;
  scenario: string[];
  data: string[];
  modules: { label: string; to: string }[];
  kpis: string[];
  outcome: string;
}

const USE_CASES: UseCase[] = [
  {
    id: "retail-sales",
    title: "Analyse des ventes retail multi-canal",
    persona: "Directeur commercial / Analyste retail",
    icon: ShoppingCart,
    problem:
      "Identifier les magasins et catégories les plus performants, comprendre la saisonnalité et détecter les ruptures de tendance sur le portefeuille produits.",
    scenario: [
      "Importer les exports CSV/XLSX du POS et de l'e-commerce dans le Catalogue",
      "Profiler la qualité (taux de nulls, codes magasin manquants) via Insights",
      "Construire un pipeline de jointure ventes × produits × calendrier",
      "Visualiser CA, marge et panier moyen par région dans BI Studio (Geo Map)",
      "Planifier un Job quotidien d'export du dashboard pour le COMEX",
    ],
    data: ["sales.csv (date, store_id, sku, qty, amount)", "products.xlsx", "stores.csv (lat, lng)"],
    modules: [
      { label: "Catalogue", to: "/catalog" },
      { label: "Pipelines", to: "/pipelines" },
      { label: "BI Studio", to: "/bi-studio" },
    ],
    kpis: ["CA quotidien", "Marge %", "Panier moyen", "Top 10 SKU", "CA par région (carte)"],
    outcome: "Vue 360° des ventes rafraîchie automatiquement, ciblage des actions promo par zone géographique.",
  },
  {
    id: "geo-fleet",
    title: "Suivi de flotte & analyse géospatiale",
    persona: "Responsable logistique / Opérations terrain",
    icon: MapIcon,
    problem:
      "Optimiser les tournées de livraison, identifier les zones à forte densité d'incidents et visualiser la couverture territoriale.",
    scenario: [
      "Charger les fichiers GPS (lat/lng/timestamp) dans le Catalogue",
      "Utiliser le widget Geo Map du BI Studio avec auto-détection des coordonnées",
      "Filtrer par jour / chauffeur via les filtres globaux",
      "Croiser avec les incidents (clusters) pour repérer les zones critiques",
    ],
    data: ["gps_traces.csv (lat, lng, driver_id, ts)", "incidents.csv (lat, lng, severity)"],
    modules: [
      { label: "Catalogue", to: "/catalog" },
      { label: "BI Studio (Geo)", to: "/bi-studio" },
    ],
    kpis: ["Distance parcourue", "Couverture zones", "Densité incidents", "Temps moyen / livraison"],
    outcome: "Réorganisation des secteurs de livraison et réduction des kilomètres à vide.",
  },
  {
    id: "data-quality",
    title: "Audit qualité & data observability",
    persona: "Data Steward / Data Engineer",
    icon: AlertTriangle,
    problem:
      "Garantir la qualité, la fraîcheur et la cohérence des datasets avant qu'ils n'alimentent les rapports métier.",
    scenario: [
      "Activer le Workbench du Catalogue sur chaque source",
      "Lire le Score Qualité, le profil par colonne, les colonnes constantes ou trop nulles",
      "Corriger les types via les overrides de schéma (TIMESTAMP, BIGINT...)",
      "Documenter les anomalies en sauvegardant des analyses comme modèles",
      "Visualiser le lineage dans Analytics pour comprendre l'impact aval",
    ],
    data: ["Tous les datasets du catalogue"],
    modules: [
      { label: "Catalogue", to: "/catalog" },
      { label: "Analytics", to: "/analytics" },
    ],
    kpis: ["Score qualité global", "% complétude", "Colonnes constantes", "Datasets impactés (lineage)"],
    outcome: "Confiance accrue dans les indicateurs, diminution des incidents de production analytics.",
  },
  {
    id: "finance-kpi",
    title: "Pilotage financier & KPIs C-Level",
    persona: "DAF / Contrôle de gestion",
    icon: Banknote,
    problem:
      "Suivre en temps quasi-réel les KPIs financiers (CA, marge, OPEX, cash) avec drill-down par BU.",
    scenario: [
      "Brancher les exports comptables dans le Catalogue",
      "Construire un pipeline de consolidation multi-entités",
      "Construire un dashboard exécutif (KPI cards + tendances) dans BI Studio",
      "Programmer un job mensuel pour archiver les snapshots dans le Catalogue",
    ],
    data: ["gl.csv (account, amount, bu, period)", "budget.xlsx"],
    modules: [
      { label: "Pipelines", to: "/pipelines" },
      { label: "BI Studio", to: "/bi-studio" },
      { label: "Catalogue", to: "/catalog" },
    ],
    kpis: ["CA cumulé", "Marge brute %", "EBITDA", "Variance vs Budget", "Burn rate"],
    outcome: "Reporting financier industrialisé, fin du copier-coller Excel.",
  },
  {
    id: "customer-360",
    title: "Customer 360 & segmentation",
    persona: "Marketing / CRM",
    icon: Users,
    problem:
      "Réconcilier les données clients multi-sources et créer des segments activables pour les campagnes.",
    scenario: [
      "Importer CRM, support, web analytics",
      "Créer un pipeline de réconciliation par email/téléphone",
      "Inférer les relations FK dans Analytics (clé technique cross-source)",
      "Construire des segments (RFM, LTV) en SQL et sauvegarder comme modèles",
      "Exporter les audiences vers les outils d'activation",
    ],
    data: ["crm.csv", "tickets.csv", "web_events.csv"],
    modules: [
      { label: "Catalogue", to: "/catalog" },
      { label: "Pipelines", to: "/pipelines" },
      { label: "Analytics", to: "/analytics" },
    ],
    kpis: ["Clients actifs 30j", "LTV moyen", "Churn rate", "Taux d'engagement"],
    outcome: "Vision client unifiée et segments réutilisables dans toutes les campagnes.",
  },
  {
    id: "ml-prep",
    title: "Préparation de jeux ML & feature engineering",
    persona: "Data Scientist",
    icon: Bot,
    problem:
      "Préparer rapidement des features propres et reproductibles pour entraîner des modèles ML.",
    scenario: [
      "Profiler les datasets dans le Workbench",
      "Construire le feature pipeline en SQL + Python (notebooks)",
      "Sauvegarder l'analyse comme modèle réutilisable",
      "Lancer l'entraînement / inférence dans Outils IA",
    ],
    data: ["historical_events.csv", "labels.csv"],
    modules: [
      { label: "Catalogue", to: "/catalog" },
      { label: "SQL Editor", to: "/sql-editor" },
      { label: "Outils IA", to: "/ai-tools" },
    ],
    kpis: ["Précision modèle", "AUC", "Distribution des features", "Drift"],
    outcome: "Cycle d'expérimentation accéléré et reproductible.",
  },
  {
    id: "supply-chain",
    title: "Supply chain & alertes stock",
    persona: "Supply chain manager",
    icon: Truck,
    problem:
      "Anticiper les ruptures et surstocks par entrepôt et par référence.",
    scenario: [
      "Connecter les flux stock (entrées/sorties) au Catalogue",
      "Pipeline de calcul du stock projeté par jour",
      "Job planifié + notifications quand seuil atteint",
      "Carte (Geo Map) des entrepôts avec niveau de risque",
    ],
    data: ["stock_movements.csv", "warehouses.csv (lat, lng)"],
    modules: [
      { label: "Pipelines", to: "/pipelines" },
      { label: "BI Studio (Geo)", to: "/bi-studio" },
    ],
    kpis: ["Stock projeté", "Couverture (jours)", "Alertes rupture", "Taux de service"],
    outcome: "Réduction des ruptures et des immobilisations financières.",
  },
  {
    id: "ops-monitoring",
    title: "Industrie 4.0 — monitoring lignes de production",
    persona: "Responsable production",
    icon: Factory,
    problem:
      "Suivre l'OEE, détecter dérives qualité et planifier la maintenance préventive.",
    scenario: [
      "Importer les exports machines (cadence, défauts, arrêts)",
      "Pipeline d'agrégation horaire et calcul OEE",
      "Dashboards par ligne avec seuils d'alerte",
    ],
    data: ["production.csv", "downtime.csv", "qc_inspections.csv"],
    modules: [
      { label: "Pipelines", to: "/pipelines" },
      { label: "BI Studio", to: "/bi-studio" },
    ],
    kpis: ["OEE", "Taux de rebut", "MTBF / MTTR", "Cadence horaire"],
    outcome: "Augmentation du rendement global des équipements.",
  },
];

export default function UseCases() {
  return (
    <AppLayout
      title="Cas d'usage"
      subtitle="Scénarios métier détaillés et exploitation concrète de la plateforme"
    >
      <div className="space-y-4">
        <div className="surface-elevated rounded-lg p-4 flex items-start gap-3">
          <Sparkles className="w-5 h-5 text-primary shrink-0 mt-0.5" />
          <div>
            <h2 className="text-sm font-semibold text-foreground">Comment lire ces cas d'usage</h2>
            <p className="text-xs text-muted-foreground mt-1">
              Chaque scénario décrit un besoin métier réel, les données mobilisées, le parcours dans la plateforme,
              les modules à utiliser, les KPIs produits et le bénéfice attendu. Cliquez sur les liens pour ouvrir
              directement le module concerné.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {USE_CASES.map((uc) => {
            const Icon = uc.icon;
            return (
              <article key={uc.id} className="surface-elevated rounded-lg p-5 flex flex-col gap-3">
                <header className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-md bg-primary/10 text-primary flex items-center justify-center shrink-0">
                    <Icon className="w-5 h-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <h3 className="text-sm font-semibold text-foreground">{uc.title}</h3>
                    <p className="text-[11px] text-muted-foreground">{uc.persona}</p>
                  </div>
                </header>

                <p className="text-xs text-foreground/80 leading-relaxed"><span className="font-semibold">Problème : </span>{uc.problem}</p>

                <div>
                  <h4 className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground mb-1.5 flex items-center gap-1">
                    <FileSearch className="w-3 h-3" /> Scénario pas-à-pas
                  </h4>
                  <ol className="list-decimal list-inside text-xs space-y-1 text-foreground/80">
                    {uc.scenario.map((s, i) => <li key={i}>{s}</li>)}
                  </ol>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <h4 className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground mb-1.5 flex items-center gap-1">
                      <Database className="w-3 h-3" /> Données
                    </h4>
                    <ul className="text-[11px] space-y-0.5 text-foreground/80 font-mono">
                      {uc.data.map((d, i) => <li key={i}>· {d}</li>)}
                    </ul>
                  </div>
                  <div>
                    <h4 className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground mb-1.5 flex items-center gap-1">
                      <BarChart3 className="w-3 h-3" /> KPIs produits
                    </h4>
                    <ul className="text-[11px] space-y-0.5 text-foreground/80">
                      {uc.kpis.map((k, i) => <li key={i}>· {k}</li>)}
                    </ul>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 flex-wrap pt-1 border-t border-border/60">
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground mr-1">Modules :</span>
                  {uc.modules.map((m) => (
                    <Link
                      key={m.to}
                      to={m.to}
                      className="text-[11px] px-2 py-0.5 rounded-full bg-accent text-accent-foreground hover:bg-primary hover:text-primary-foreground transition-colors"
                    >
                      {m.label}
                    </Link>
                  ))}
                </div>

                <p className="text-xs text-[hsl(var(--success))] flex items-start gap-1.5">
                  <TrendingUp className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                  <span>{uc.outcome}</span>
                </p>
              </article>
            );
          })}
        </div>
      </div>
    </AppLayout>
  );
}
