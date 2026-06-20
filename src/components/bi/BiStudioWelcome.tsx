import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Database, BarChart3, Zap, ArrowRight, Play,
  Boxes, Settings, Plus, Cloud, Map, TrendingUp,
} from "lucide-react";
import { motion } from "framer-motion";
import { cn } from "@/lib/utils";

interface BiStudioWelcomeProps {
  onCreateDashboard: () => void;
  onConnectDataSource: () => void;
  onBrowseTemplates: () => void;
}

export default function BiStudioWelcome({
  onCreateDashboard,
  onConnectDataSource,
  onBrowseTemplates,
}: BiStudioWelcomeProps) {
  const [hoveredCard, setHoveredCard] = useState<string | null>(null);

  const dataSources = [
    {
      id: "postgresql",
      name: "PostgreSQL",
      description: "Base de données relationnelle puissante",
      icon: Database,
      color: "from-blue-500/10 to-blue-600/10",
      iconColor: "text-blue-600 dark:text-blue-400",
    },
    {
      id: "mysql",
      name: "MySQL",
      description: "Solution MySQL populaire",
      icon: Database,
      color: "from-amber-500/10 to-orange-600/10",
      iconColor: "text-amber-600 dark:text-amber-400",
    },
    {
      id: "powerbi",
      name: "Power BI",
      description: "Rapports et datasets Power BI",
      icon: Cloud,
      color: "from-yellow-500/10 to-yellow-600/10",
      iconColor: "text-yellow-600 dark:text-yellow-400",
    },
    {
      id: "csv",
      name: "CSV/Excel",
      description: "Fichiers CSV, Excel, JSON",
      icon: Boxes,
      color: "from-green-500/10 to-emerald-600/10",
      iconColor: "text-green-600 dark:text-green-400",
    },
  ];

  const templates = [
    {
      id: "sales",
      name: "Tableau de Bord Ventes",
      description: "Suivi des ventes, revenue, tendances",
      icon: TrendingUp,
    },
    {
      id: "analytics",
      name: "Analytics Utilisateurs",
      description: "Engagement, conversions, comportement",
      icon: BarChart3,
    },
    {
      id: "operations",
      name: "Opérations",
      description: "KPIs, alertes, performance",
      icon: Zap,
    },
    {
      id: "geography",
      name: "Analyse Géographique",
      description: "Cartes, régions, localisation",
      icon: Map,
    },
  ];

  const features = [
    {
      icon: BarChart3,
      title: "Visualisations Riches",
      description: "Graphiques, tables, KPIs, cartes interactives",
    },
    {
      icon: Settings,
      title: "Configuration Facile",
      description: "Glisser-déposer, personnalisation sans code",
    },
    {
      icon: Zap,
      title: "Temps Réel",
      description: "Auto-refresh, filtres dynamiques, alertes",
    },
    {
      icon: Cloud,
      title: "Multi-Sources",
      description: "PostgreSQL, MySQL, Power BI, CSV",
    },
  ];

  return (
    <div className="min-h-[calc(100vh-8rem)] bg-gradient-to-br from-background via-background to-muted/20">
      {/* Hero Section */}
      <div className="px-6 py-12 text-center">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
          className="max-w-2xl mx-auto"
        >
          <div className="flex items-center justify-center gap-3 mb-4">
            <div className="p-2.5 rounded-lg bg-gradient-to-br from-primary/20 to-primary/10">
              <BarChart3 className="w-6 h-6 text-primary" />
            </div>
            <h1 className="text-4xl font-bold bg-gradient-to-r from-primary to-primary/70 bg-clip-text text-transparent">
              BI Studio
            </h1>
          </div>
          <p className="text-lg text-muted-foreground mb-2">
            Bienvenue dans votre Centre de Visualisation de Données
          </p>
          <p className="text-sm text-muted-foreground/70 max-w-xl mx-auto">
            Créez des tableaux de bord professionnels et explorez vos données avec des visualisations puissantes.
            Connectez plusieurs sources de données pour obtenir une vue complète de votre business.
          </p>
        </motion.div>

        {/* CTA Buttons */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.1 }}
          className="flex flex-wrap items-center justify-center gap-3 mt-8"
        >
          <Button
            size="lg"
            onClick={onCreateDashboard}
            className="gap-2 h-11 px-6"
          >
            <Plus className="w-4 h-4" />
            Créer mon Premier Dashboard
          </Button>
          <Button
            size="lg"
            variant="outline"
            onClick={onBrowseTemplates}
            className="gap-2 h-11 px-6"
          >
            <Boxes className="w-4 h-4" />
            Parcourir les Modèles
          </Button>
          <Button
            size="lg"
            variant="secondary"
            onClick={onConnectDataSource}
            className="gap-2 h-11 px-6"
          >
            <Database className="w-4 h-4" />
            Connecter une Données
          </Button>
        </motion.div>
      </div>

      {/* Features Section */}
      <div className="px-6 py-12 max-w-5xl mx-auto">
        <motion.h2
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.2 }}
          className="text-2xl font-bold text-center mb-8"
        >
          Fonctionnalités Principales
        </motion.h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {features.map((feature, i) => {
            const Icon = feature.icon;
            return (
              <motion.div
                key={i}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.2 + i * 0.1 }}
                className="p-4 rounded-lg border border-border/50 bg-card/50 hover:border-border hover:bg-card transition-all"
              >
                <div className="flex items-start gap-3">
                  <div className="p-2 rounded-lg bg-primary/10 shrink-0">
                    <Icon className="w-5 h-5 text-primary" />
                  </div>
                  <div className="text-left">
                    <h3 className="font-semibold text-sm mb-1">{feature.title}</h3>
                    <p className="text-xs text-muted-foreground">{feature.description}</p>
                  </div>
                </div>
              </motion.div>
            );
          })}
        </div>
      </div>

      {/* Data Sources Section */}
      <div className="px-6 py-12 max-w-5xl mx-auto">
        <motion.h2
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.3 }}
          className="text-2xl font-bold text-center mb-8"
        >
          Sources de Données Supportées
        </motion.h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {dataSources.map((source, i) => {
            const Icon = source.icon;
            return (
              <motion.button
                key={source.id}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.3 + i * 0.1 }}
                onMouseEnter={() => setHoveredCard(source.id)}
                onMouseLeave={() => setHoveredCard(null)}
                onClick={onConnectDataSource}
                className={cn(
                  "p-5 rounded-lg border border-border/50 text-left transition-all duration-200",
                  "hover:border-primary/50 hover:shadow-lg hover:shadow-primary/10",
                  "bg-gradient-to-br",
                  source.color
                )}
              >
                <div className="flex items-start justify-between mb-3">
                  <div className={cn("p-2.5 rounded-lg bg-background/50", source.iconColor)}>
                    <Icon className="w-5 h-5" />
                  </div>
                  {hoveredCard === source.id && (
                    <ArrowRight className="w-4 h-4 text-primary animate-pulse" />
                  )}
                </div>
                <h3 className="font-semibold text-sm mb-1">{source.name}</h3>
                <p className="text-xs text-muted-foreground">{source.description}</p>
              </motion.button>
            );
          })}
        </div>
      </div>

      {/* Templates Section */}
      <div className="px-6 py-12 max-w-5xl mx-auto">
        <motion.h2
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.4 }}
          className="text-2xl font-bold text-center mb-8"
        >
          Modèles Prédéfinis
        </motion.h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {templates.map((template, i) => {
            const Icon = template.icon;
            return (
              <motion.button
                key={template.id}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.4 + i * 0.1 }}
                onClick={onBrowseTemplates}
                className="p-6 rounded-lg border border-border/50 bg-card/50 hover:border-primary/50 hover:bg-card text-left transition-all hover:shadow-lg"
              >
                <div className="flex items-start justify-between mb-3">
                  <div className="p-3 rounded-lg bg-primary/10">
                    <Icon className="w-5 h-5 text-primary" />
                  </div>
                  <Play className="w-4 h-4 text-muted-foreground group-hover:text-primary" />
                </div>
                <h3 className="font-semibold mb-1">{template.name}</h3>
                <p className="text-xs text-muted-foreground">{template.description}</p>
              </motion.button>
            );
          })}
        </div>
      </div>

      {/* Help Section */}
      <div className="px-6 py-12 max-w-5xl mx-auto text-center">
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.5 }}
          className="p-6 rounded-lg border border-border/50 bg-muted/30"
        >
          <p className="text-sm text-muted-foreground mb-4">
            Besoin d'aide pour démarrer ? Consultez notre{" "}
            <a href="#" className="text-primary hover:underline">
              documentation complète
            </a>
            {" "}ou contactez le support.
          </p>
        </motion.div>
      </div>
    </div>
  );
}
