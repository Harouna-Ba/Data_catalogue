# Guide Développeur - BI Studio Isolation et Preprocessing

## Aperçu Technique

Ce guide explique les patterns et l'architecture du nouveau système d'isolation des dashboards et de preprocessing des données dans le BI Studio.

---

## 1. Architecture Générale

### Flux de Données

```
┌─────────────────────┐
│   User Upload CSV   │
└──────────┬──────────┘
           │
           v
┌─────────────────────────────────────────┐
│  DataImportDialog (4 étapes)            │
├─────────────────────────────────────────┤
│ 1. Upload     → handleFileUpload()      │
│ 2. Preview    → affiche data brute      │
│ 3. Preprocessing → usePreprocessingPipeline()
│ 4. Confirmation → handleImport()        │
└──────────┬──────────────────────────────┘
           │
           v
┌─────────────────────────────────────────┐
│  Dashboard.dataSources += DashboardDataSource
└──────────┬──────────────────────────────┘
           │
           v
┌─────────────────────────────────────────┐
│  WidgetConfigurator (props: dashboardDataSources)
└──────────┬──────────────────────────────┘
           │
           v
┌─────────────────────────────────────────┐
│  BiWidget (props: dashboardDataSources) │
│  + BiRender (bar, line, pie, etc.)      │
└─────────────────────────────────────────┘
```

### Isolation par Couches

```
┌────────────────────────────────────────┐
│         BiStudio (orchestration)       │
│  - Crée/charge/supprime dashboards    │
│  - Passe dataSources aux enfants      │
└────────────────────────────────────────┘
                  │
      ┌───────────┼───────────┐
      │           │           │
      v           v           v
┌──────────┐ ┌──────────┐ ┌──────────┐
│ DataImport
│ Dialog   │ │ Widget   │ │ Global   │
│          │ │Config    │ │ Filter   │
└──────────┘ └──────────┘ └──────────┘
      │           │
      └───────────┼───────────┘
                  │
                  v
         ┌──────────────────┐
         │ BiWidget + Render│
         │ (utilise  données│
         │  du dashboard)   │
         └──────────────────┘
```

---

## 2. Hook de Preprocessing - `usePreprocessingPipeline`

### Initialisation

```typescript
import { usePreprocessingPipeline } from "@/hooks/usePreprocessingPipeline";

export function MyComponent() {
  const pipeline = usePreprocessingPipeline();
  
  // Initialiser avec données brutes
  const handleFileUpload = async (file: File) => {
    const text = await file.text();
    const rows = parse(text);
    const headers = rows[0];
    
    pipeline.initialize(rows.slice(1), headers);
  };
}
```

### État et Fonctions

```typescript
// État complet
pipeline.state = {
  data: any[];              // Données transformées
  columns: ColumnInfo[];    // Infos des colonnes
  steps: PreprocessingStep[]; // Étapes appliquées
  history: any[][];         // Historique des transformations
}

// Fonctions principales
pipeline.initialize(rawData, headers);           // Initialiser
pipeline.applyStep(stepId, config);              // Appliquer une étape
pipeline.disableStep(stepId);                    // Désactiver une étape
pipeline.addStep(type, label, config);           // Ajouter une étape
pipeline.removeStep(stepId);                     // Supprimer une étape
```

### Exemple Complet

```typescript
function DataImportExample() {
  const pipeline = usePreprocessingPipeline();

  const handleFileUpload = async (file: File) => {
    // 1. Parser le fichier
    const text = await file.text();
    const lines = text.split("\n").filter(l => l.trim());
    const headers = lines[0].split(",").map(h => h.trim());
    const rows = lines.slice(1).map(line => {
      const values = line.split(",");
      return headers.reduce((obj, h, i) => {
        obj[h] = values[i]?.trim() || "";
        return obj;
      }, {} as Record<string, string>);
    });

    // 2. Initialiser le pipeline
    pipeline.initialize(rows, headers);
    
    // État courant: données brutes avec types auto-détectés
  };

  const handleAddTransform = (type: string) => {
    switch(type) {
      case "rename":
        pipeline.addStep("rename", "Renommer colonne", {
          oldName: "old_name",
          newName: "new_name"
        });
        break;
      
      case "filter":
        pipeline.addStep("filter", "Filtrer", {
          filterColumn: "status",
          operator: "=",
          filterValue: "active"
        });
        break;
      
      case "aggregate":
        pipeline.addStep("aggregate", "Agréger", {
          groupBy: "category",
          aggregateColumn: "sales",
          aggregationType: "sum"
        });
        break;
    }
  };

  const handleImport = () => {
    // pipeline.state.data contient les données transformées
    const finalData = pipeline.state.data;
    const finalColumns = pipeline.state.columns;
    
    // Créer la source de données du dashboard
    const source: DashboardDataSource = {
      id: crypto.randomUUID(),
      fileName: file.name,
      data: finalData,
      columns: finalColumns.map(c => ({ name: c.name, type: c.type })),
      rowCount: finalData.length
    };
    
    // Ajouter au dashboard
    setDashboards(prev => 
      prev.map(d => d.id === dashboardId 
        ? { ...d, dataSources: [...d.dataSources, source] }
        : d
      )
    );
  };

  return (
    <div>
      <input type="file" onChange={handleFileUpload} accept=".csv" />
      
      <h3>Étapes de preprocessing</h3>
      <div>
        {pipeline.state.steps.map(step => (
          <div key={step.id}>
            <input 
              type="checkbox" 
              checked={step.enabled}
              onChange={() => {
                if (step.enabled) pipeline.disableStep(step.id);
                else pipeline.applyStep(step.id);
              }}
            />
            {step.label}
            <button onClick={() => pipeline.removeStep(step.id)}>×</button>
          </div>
        ))}
      </div>

      <h3>Ajouter une transformation</h3>
      <button onClick={() => handleAddTransform("rename")}>Renommer</button>
      <button onClick={() => handleAddTransform("filter")}>Filtrer</button>
      <button onClick={() => handleAddTransform("aggregate")}>Agréger</button>

      <h3>Aperçu ({pipeline.state.data.length} lignes)</h3>
      <DataTable data={pipeline.state.data.slice(0, 10)} />

      <button onClick={handleImport}>Importer</button>
    </div>
  );
}
```

---

## 3. Isolation par Dashboard - Patterns

### Pattern 1: Passer les Sources au Composant

```typescript
// ✅ BON: Passer les sources en props
<WidgetConfigurator
  widget={editingWidget}
  onUpdate={updateWidget}
  dashboardDataSources={activeDashboard?.dataSources}  // ← Isolation
/>

// ❌ MAUVAIS: Utiliser les datasets globaux
<WidgetConfigurator
  widget={editingWidget}
  onUpdate={updateWidget}
  // dashboardDataSources pas fourni → utilise AppContext.datasets
/>
```

### Pattern 2: Utiliser les Sources du Dashboard dans un Composant

```typescript
interface Props {
  widget: WidgetConfig;
  dashboardDataSources?: DashboardDataSource[];
}

export function MyComponent({ widget, dashboardDataSources = [] }: Props) {
  const { datasets } = useApp();
  
  // ✅ Priorité aux sources du dashboard
  const dataSources = dashboardDataSources.length > 0 
    ? dashboardDataSources 
    : datasets;  // Fallback pour compatibilité
  
  const selectedData = dataSources.find(d => d.id === widget.datasetId);
  
  // Adapter les données si c'est une DashboardDataSource
  const adaptedData = useMemo(() => {
    if (!selectedData) return null;
    
    if (selectedData.data && selectedData.columns) {
      // C'est une DashboardDataSource
      const headers = selectedData.columns.map(c => c.name);
      const rows = selectedData.data.map(row =>
        headers.map(h => row[h])
      );
      return { ...selectedData, headers, rows };
    }
    
    // C'est un dataset normal
    return selectedData;
  }, [selectedData]);
  
  // Utiliser adaptedData...
}
```

### Pattern 3: Validation Avant Ajout de Widget

```typescript
const addWidget = useCallback((chartType: ChartType) => {
  if (!activeDashboard) return;
  
  // ✅ Vérifier que des données existent
  if (activeDashboard.dataSources.length === 0) {
    toast({
      title: "Aucune donnée importée",
      description: "Veuillez importer des données avant d'ajouter un widget",
      variant: "destructive"
    });
    
    // Proposer l'import
    setImportingDashboardId(activeDashboard.id);
    setShowImportDialog(true);
    return;
  }
  
  // Procéder à la création
  const w: WidgetConfig = {
    // ...config,
    datasetId: activeDashboard.dataSources[0].id  // ← Utiliser les sources du dashboard
  };
  
  setWidgets(prev => [...prev, w]);
}, [activeDashboard, toast]);
```

---

## 4. Types de Données

### DashboardDataSource

```typescript
interface DashboardDataSource {
  id: string;
  fileName: string;
  data: any[];  // Array of row objects
  columns: Array<{
    name: string;
    type: "string" | "number" | "date" | "boolean";
  }>;
  rowCount: number;
}
```

### Exemple

```typescript
const source: DashboardDataSource = {
  id: "uuid-1",
  fileName: "ventes_2024.csv",
  data: [
    { date: "2024-01-01", product: "Laptop", sales: 1500 },
    { date: "2024-01-02", product: "Mouse", sales: 50 },
    // ...
  ],
  columns: [
    { name: "date", type: "date" },
    { name: "product", type: "string" },
    { name: "sales", type: "number" }
  ],
  rowCount: 365
};
```

---

## 5. Transformations de Preprocessing

### Ajouter une Nouvelle Transformation

```typescript
// Dans usePreprocessingPipeline.ts

// 1. Ajouter le type
export interface PreprocessingStep {
  type: "..." | "myNewTransform";  // ← Nouveau type
}

// 2. Implémenter la fonction
function applyPreprocessingStep(
  data: any[],
  type: PreprocessingStep["type"],
  config: Record<string, any>,
  columns: ColumnInfo[]
): any[] {
  switch (type) {
    // ... autres cas
    
    case "myNewTransform":
      // Appliquer la transformation
      return data.map(row => ({
        ...row,
        // Transformer row selon config
      }));
    
    default:
      return data;
  }
}

// 3. Utiliser dans le composant
const handleAddTransform = (type: string) => {
  if (type === "myNewTransform") {
    pipeline.addStep("myNewTransform", "Ma transformation", {
      // config spécifique
    });
  }
};
```

---

## 6. Patterns d'Extension

### Extension 1: Jointure de Deux Sources

```typescript
// Ajouter une étape "join"
case "join":
  const { sourceId1, sourceId2, leftKey, rightKey } = config;
  // Récupérer les deux sources
  // Effectuer la jointure
  // Retourner les données jointes
  break;
```

### Extension 2: Export des Transformations

```typescript
// Sauvegarder les étapes pour réutilisation
const exportTransformations = () => {
  return JSON.stringify(pipeline.state.steps);
};

const importTransformations = (json: string) => {
  const steps = JSON.parse(json);
  steps.forEach(step => {
    pipeline.addStep(step.type, step.label, step.config);
  });
};
```

### Extension 3: Validation des Données

```typescript
case "validate":
  const { column, rule } = config;
  const invalidRows = data.filter(row => !rule(row[column]));
  if (invalidRows.length > 0) {
    console.warn(`${invalidRows.length} lignes invalides dans ${column}`);
  }
  return data;
  break;
```

---

## 7. Checklist de Compatibilité

### Avant de Modifier un Composant

- [ ] Le composant accepte `dashboardDataSources` en props ?
- [ ] Les données du dashboard ont la priorité ?
- [ ] Fallback vers AppContext.datasets existe ?
- [ ] Les types de DashboardDataSource et DataSet sont compatibles ?
- [ ] Les transformations peuvent être appliquées ?
- [ ] Les erreurs sont bien gérées ?
- [ ] Les logs/console.error existants ?

### Avant de Merger une PR

- [ ] Pas d'erreur TypeScript
- [ ] Pas d'erreur de compilation
- [ ] Composants testés avec données de dashboard
- [ ] Composants testés avec fallback global
- [ ] Navigation fonctionne correctement
- [ ] localStorage persiste les données
- [ ] Messages UX clairs et utiles

---

## 8. Debugging

### LocalStorage Inspection

```javascript
// Console
const dashboards = JSON.parse(localStorage.getItem('app_dashboards'));
dashboards.forEach(d => {
  console.log(`Dashboard: ${d.name}`);
  console.log(`  Sources: ${d.dataSources.length}`);
  console.log(`  Widgets: ${d.widgets.length}`);
  d.dataSources.forEach(s => {
    console.log(`    - ${s.fileName} (${s.rowCount} lignes)`);
  });
});
```

### Vérifier l'Isolation

```javascript
// Vérifier que les dashboards n'accèdent pas aux données les uns des autres
const dashboard1 = dashboards[0];
const dashboard2 = dashboards[1];

const dash1DataIds = dashboard1.dataSources.map(s => s.id);
const dash2DataIds = dashboard2.dataSources.map(s => s.id);

const intersection = dash1DataIds.filter(id => dash2DataIds.includes(id));
console.assert(intersection.length === 0, "Violation d'isolation!");
```

### React DevTools

```
Props à vérifier:
- WidgetConfigurator.dashboardDataSources (doit être array)
- BiWidget.dashboardDataSources (doit être array)
- activeDashboard.dataSources (doit être array)
```

---

## 9. Performance

### Optimisations Appliquées

✅ **useMemo** sur les données transformées
✅ **useCallback** sur les handlers
✅ **Lazy rendering** des aperçus (max 10 lignes)
✅ **Pagination** implicite des tables (max 100 lignes)

### Pour les Gros Fichiers

```typescript
// Si fichier > 50MB, utiliser un worker
const processLargeFile = async (file: File) => {
  const worker = new Worker("preprocessing.worker.js");
  worker.postMessage({ file });
  worker.onmessage = (e) => {
    pipeline.initialize(e.data.rows, e.data.headers);
  };
};
```

---

## 10. Ressources et Références

- **Hook API**: `usePreprocessingPipeline()`
- **Types**: `DashboardDataSource`, `PreprocessingStep`, `ColumnInfo`
- **Composants**: `DataImportDialog`, `WidgetConfigurator`, `BiWidget`
- **Page**: `BiStudio.tsx`
- **LocalStorage Key**: `"app_dashboards"`

---

**Dernière mise à jour**: 19/05/2026
**Auteur**: BI Studio Team
**Statut**: ✅ Production Ready
