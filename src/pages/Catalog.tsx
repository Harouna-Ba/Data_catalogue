import { useState, useRef, useCallback, useMemo } from "react";
import { Navigate } from "react-router-dom";
import AppLayout from "@/components/AppLayout";
import { useApp } from "@/context/AppContext";
import CatalogExplorer from "@/components/catalog/CatalogExplorer";
import CatalogContent from "@/components/catalog/CatalogContent";
import DbtFileEditor from "@/components/catalog/DbtFileEditor";
import CollaborativePopup, { CollaborationState } from "@/components/catalog/CollaborativePopup";
import CollaborativeChatPanel from "@/components/catalog/CollaborativeChatPanel";
import { useDeveloperMode } from "@/hooks/useDeveloperMode";
import { useLocalStorage } from "@/hooks/useLocalStorage";
import { useAuth } from "@/hooks/useAuth";
import { secureFetch } from "@/lib/api";
import { ResizablePanelGroup, ResizablePanel, ResizableHandle } from "@/components/ui/resizable";
import { Button } from "@/components/ui/button";
import { MessageCircle, Plus, Upload, ArrowUpDown, FolderTree, BookOpen, Code2, Search, X, Users, Database } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";

type SortMode = "name" | "date" | "type";

// Structure projet complète, type Databricks/Snowflake workspace
const PROJECT_TREE: { name: string; children?: { name: string; desc?: string }[] }[] = [
  {
    name: "src",
    children: [
      { name: "datasets", desc: "Données sources" },
      { name: "notebooks", desc: "Notebooks d'analyse" },
      { name: "queries", desc: "Requêtes SQL" },
      { name: "analyses", desc: "Analyses sauvegardées" },
      { name: "models", desc: "Modèles ML/IA" },
      { name: "pipelines", desc: "Pipelines ETL" },
      { name: "dashboards", desc: "Tableaux de bord BI" },
    ],
  },
  { name: "exports", children: [] },
  { name: "configs", children: [] },
  { name: "logs", children: [] },
  { name: "metadata", children: [] },
  { name: "docs", children: [] },
];

export default function Catalog() {
  const { folders, addFolder, addDataset, assignDatasetToFolder, addQuery, addNotebook, importToActiveProject, importDatabaseToActiveProject, activeProjectId, notebooks, removeNotebook } = useApp();
  const { developerMode } = useDeveloperMode();
  const { toast } = useToast();
  const [selectedFolder, setSelectedFolder] = useState<string | null>(null);
  const [showNewFolder, setShowNewFolder] = useState(false);
  const [newFolder, setNewFolder] = useState("");
  const [sortMode, setSortMode] = useState<SortMode>("name");
  const [loading, setLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [showInitDialog, setShowInitDialog] = useState(false);
  const [projectName, setProjectName] = useState("");
  const [projectType, setProjectType] = useState<"classic" | "dbt">("classic");
  const [showProjectTypeDialog, setShowProjectTypeDialog] = useState(false);
  const [openedDbtFiles, setOpenedDbtFiles] = useState<Array<{ name: string; path: string; content: string; type: any }>>([]);
  const [activeFilePath, setActiveFilePath] = useState<string | null>(null);
  const [showDbImportDialog, setShowDbImportDialog] = useState(false);
  const [dbSourceType, setDbSourceType] = useState<"postgresql" | "mysql">("postgresql");
  const [dbConfig, setDbConfig] = useState<Record<string, any>>({ host: "localhost", port: "5432", database: "", user: "", password: "", ssl: false });
  const [dbImportAlias, setDbImportAlias] = useState("");
  const [dbSchema, setDbSchema] = useState<any | null>(null);
  const [dbLoading, setDbLoading] = useState(false);
  const [dbError, setDbError] = useState<string | null>(null);
  const [dbImporting, setDbImporting] = useState(false);
  const [showInviteDialog, setShowInviteDialog] = useState(false);
  const [showChatWindow, setShowChatWindow] = useState(false);
  const [inviteInput, setInviteInput] = useState("");
  const collaborationProjectId = selectedFolder || activeProjectId || null;
  const collaborationProjectName = selectedFolder
    ? folders.find((f) => f.id === selectedFolder)?.name ?? "Projet sélectionné"
    : activeProjectId
    ? folders.find((f) => f.id === activeProjectId)?.name ?? "Projet actif"
    : "Aucun projet sélectionné";
  const collaborationStorageKey = useMemo(
    () => `catalog_collab_${collaborationProjectId ?? "workspace"}`,
    [collaborationProjectId]
  );
  const [collaboration, setCollaboration] = useLocalStorage<CollaborationState>(collaborationStorageKey, {
    members: [],
    messages: [],
  });
  const collaborationMemberCount = collaboration.members.length;
  const collaborationMessageCount = collaboration.messages.length;
  const { user } = useAuth();
  const currentUser = user?.profile?.name || user?.email || "Utilisateur";
  const fileRef = useRef<HTMLInputElement>(null);

  // Helper function to create a unique file identifier
  const getFileId = (file: { name: string; path: string }) => `${file.path || file.name}`;

  // Handler to open a file in the editor
  const handleOpenDbtFile = useCallback((file: { name: string; path: string; content: string; type: any }) => {
    const fileId = getFileId(file);
    
    // Check if file is already open
    const existingIndex = openedDbtFiles.findIndex(f => getFileId(f) === fileId);
    
    if (existingIndex >= 0) {
      // File already open, just switch to it
      setActiveFilePath(fileId);
    } else {
      // Add new file to the list
      setOpenedDbtFiles([...openedDbtFiles, file]);
      setActiveFilePath(fileId);
    }
  }, [openedDbtFiles]);

  // Handler to close a file
  const handleCloseDbtFile = useCallback((file: { name: string; path: string; content: string; type: any }) => {
    const fileId = getFileId(file);
    const newOpenedFiles = openedDbtFiles.filter(f => getFileId(f) !== fileId);
    setOpenedDbtFiles(newOpenedFiles);
    
    // If the closed file was active, switch to another one
    if (activeFilePath === fileId) {
      if (newOpenedFiles.length > 0) {
        setActiveFilePath(getFileId(newOpenedFiles[newOpenedFiles.length - 1]));
      } else {
        setActiveFilePath(null);
      }
    }
  }, [openedDbtFiles, activeFilePath]);

  // Get the currently active file
  const activeFile = openedDbtFiles.find(f => getFileId(f) === activeFilePath) || null;

  const sendInvite = () => {
    const target = inviteInput.trim();
    if (!target) {
      toast({ title: "Inviter requis", description: "Saisissez un utilisateur ou une adresse email.", variant: "destructive" });
      return;
    }
    if (!collaborationProjectId) {
      toast({ title: "Projet requis", description: "Sélectionnez d'abord un projet actif ou un dossier.", variant: "destructive" });
      return;
    }
    if (collaboration.members.includes(target)) {
      toast({ title: "Déjà invité", description: `${target} fait déjà partie de la collaboration.`, variant: "warning" });
      setInviteInput("");
      setShowInviteDialog(false);
      return;
    }
    // create an invitation message targeted at the invitee (they will see a red notification)
    const inviteMessage = {
      id: crypto.randomUUID(),
      author: currentUser,
      content: `${currentUser} vous a invité à collaborer sur le projet « ${collaborationProjectName} ».`,
      ts: new Date(),
      type: "invitation",
      target,
    } as any;
    setCollaboration({ ...collaboration, messages: [...collaboration.messages, inviteMessage] });
    toast({ title: "Invitation envoyée", description: `Invitation envoyée à ${target}.`, variant: "default" });
    setInviteInput("");
    setShowInviteDialog(false);
  };

  const confirmInvitation = () => {
    // find a pending invitation targeted at the current user
    const pending = collaboration.messages.find((m: any) => m.type === "invitation" && m.target === currentUser);
    if (!pending) return;
    // add the current user to members and append a system confirmation message
    setCollaboration({
      ...collaboration,
      members: [...collaboration.members, currentUser],
      messages: [
        ...collaboration.messages,
        {
          id: crypto.randomUUID(),
          author: "Système",
          content: `${currentUser} a confirmé l'invitation pour le projet « ${collaborationProjectName} ».`,
          ts: new Date(),
          type: "system",
        },
      ],
    });
    setShowInviteDialog(false);
    toast({ title: "Invitation confirmée", description: `${currentUser} a rejoint la collaboration.`, variant: "success" });
  };

  if (!developerMode) {
    return <Navigate to="/" replace />;
  }

  const handleAddFolder = () => {
    if (!newFolder.trim()) return;
    addFolder(newFolder, selectedFolder || undefined);
    setNewFolder("");
    setShowNewFolder(false);
  };

  const handleImportToFolder = useCallback(
    async (files: FileList | null) => {
      if (!files) return;
      setLoading(true);
      let dupCount = 0;
      for (const file of Array.from(files)) {
        try {
          if (activeProjectId) {
            const { duplicate } = await importToActiveProject(file, selectedFolder || undefined);
            if (duplicate) dupCount++;
          } else {
            const ds = await addDataset(file);
            assignDatasetToFolder(ds.id, selectedFolder || "imports");
          }
        } catch (e: any) {
          console.error(e);
          toast({ title: "Erreur d'import", description: e?.message || "Échec", variant: "destructive" });
        }
      }
      if (dupCount > 0) {
        toast({
          title: `${dupCount} doublon${dupCount > 1 ? "s" : ""} détecté${dupCount > 1 ? "s" : ""}`,
          description: "Un fichier identique existe déjà dans ce projet (même nom, même structure).",
        });
      }
      setLoading(false);
    },
    [addDataset, assignDatasetToFolder, selectedFolder, importToActiveProject, activeProjectId, toast]
  );

  const confirmInitProject = () => {
    const name = projectName.trim();
    if (!name) {
      toast({ title: "Nom requis", description: "Donnez un nom clair à votre projet.", variant: "destructive" });
      return;
    }
    // Anti-doublon : vérifier qu'aucun projet racine du même nom n'existe
    const exists = folders.some(f => !f.parentId && f.name.toLowerCase() === name.toLowerCase());
    if (exists) {
      toast({ title: "Projet déjà existant", description: `Un projet « ${name} » existe déjà.`, variant: "destructive" });
      return;
    }
    // Créer la racine du projet puis l'arborescence imbriquée
    const rootId = addFolder(name);
    
    if (projectType === "dbt") {
      // Structure DBT complète avec fichiers de configuration
      const dbtFolders = [
        "models",
        "models/staging",
        "models/marts",
        "tests",
        "data",
        "metadata",
        "macros",
        "snapshots",
        "analyses",
      ];
      
      // Créer les dossiers sans duplication
      const folderMap: Record<string, string> = { "": rootId };
      dbtFolders.forEach(folderPath => {
        const parts = folderPath.split("/");
        let parentId = rootId;
        let currentPath = "";
        for (const part of parts) {
          currentPath = currentPath ? `${currentPath}/${part}` : part;
          // Vérifier si le dossier existe déjà dans la structure
          let existing = folderMap[currentPath];
          if (!existing) {
            existing = addFolder(part, parentId);
            folderMap[currentPath] = existing;
          }
          parentId = existing;
        }
      });

      // Créer les fichiers de configuration au root
      const rootId_var = rootId;

      // dbt_project.yml
      addQuery({
        name: "dbt_project.yml",
        sql: `# DBT Project Configuration
name: '${name.toLowerCase().replace(/[^a-z0-9_]/g, '_')}'
version: '1.0.0'
config-version: 2

profile: '${name.toLowerCase().replace(/[^a-z0-9_]/g, '_')}'

model-paths: ["models"]
analysis-paths: ["analyses"]
test-paths: ["tests"]
data-paths: ["data"]
macro-paths: ["macros"]
snapshot-paths: ["snapshots"]
target-path: "target"
clean-targets:
  - "target"
  - "dbt_packages"

models:
  ${name.toLowerCase().replace(/[^a-z0-9_]/g, '_')}:
    staging:
      +materialized: view
      +schema: staging
    marts:
      +materialized: table
      +schema: marts

seeds:
  +schema: seeds

tests:
  +store_failures: true
`,
        folderId: rootId_var,
      });

      // packages.yml
      addQuery({
        name: "packages.yml",
        sql: `packages:
  - package: dbt-labs/dbt_utils
    version: 1.1.1
  - package: dbt-labs/audit_helper
    version: 0.9.0
  - package: elementary-data/elementary
    version: 0.15.1
  - package: dbt-labs/dbt_expectations
    version: 0.9.0
  - package: calogica/dbt_dateutils
    version: 0.9.2
`,
        folderId: rootId_var,
      });

      // profiles.yml.example
      addQuery({
        name: "profiles.yml.example",
        sql: `${name.toLowerCase().replace(/[^a-z0-9_]/g, '_')}:
  target: dev
  outputs:
    dev:
      type: postgres
      host: localhost
      port: 5432
      user: postgres
      password: password
      schema: dbt_${name.toLowerCase().replace(/[^a-z0-9_]/g, '_')}_dev
      threads: 4
      keepalives_idle: 0
    prod:
      type: postgres
      host: localhost
      port: 5432
      user: postgres
      password: password
      schema: dbt_${name.toLowerCase().replace(/[^a-z0-9_]/g, '_')}_prod
      threads: 8
      keepalives_idle: 0
`,
        folderId: rootId_var,
      });

      // variables.yml
      addQuery({
        name: "variables.yml",
        sql: `vars:
  start_date: '2020-01-01'
  end_date: '2024-12-31'
  use_staging_views: true
  materialized_marts: true
  null_threshold: 0.05
  anomaly_threshold: 0.10
`,
        folderId: rootId_var,
      });

      // README.md
      addQuery({
        name: "README.md",
        sql: `# ${name} - DBT Project

## Overview
Projet DBT pour les transformations de données et analytics.

## Setup

### Prerequisites
- Python 3.8+
- dbt-core
- dbt-postgres

### Installation
\`\`\`bash
pip install dbt-core dbt-postgres
dbt deps
dbt seed
\`\`\`

### Configuration
1. Copiez \`profiles.yml.example\` en \`profiles.yml\`
2. Configurez votre connexion PostgreSQL
3. Exécutez \`dbt debug\` pour vérifier la connexion

## Running dbt

\`\`\`bash
dbt run
dbt test
dbt docs generate
dbt build
\`\`\`
`,
        folderId: rootId_var,
      });

      // Créer modèles dans models/staging
      let modelsId = folderMap["models"];
      let stagingId = folderMap["models/staging"];
      let martsId = folderMap["models/marts"];

      // SAFETY: Si les dossiers ne sont pas trouvés, les créer maintenant
      if (!modelsId) {
        modelsId = addFolder("models", rootId);
        folderMap["models"] = modelsId;
      }
      if (!stagingId) {
        stagingId = addFolder("staging", modelsId);
        folderMap["models/staging"] = stagingId;
      }
      if (!martsId) {
        martsId = addFolder("marts", modelsId);
        folderMap["models/marts"] = martsId;
      }

      addQuery({
        name: "stg_customers.sql",
        sql: `-- Staging model for customers
{{ config(
    materialized='view',
    schema='staging'
) }}

select
    id,
    first_name,
    last_name,
    email,
    phone,
    created_at,
    updated_at
from {{ source('raw', 'customers') }}
where deleted_at is null
`,
        folderId: stagingId,
      });

      addQuery({
        name: "stg_orders.sql",
        sql: `-- Staging model for orders
{{ config(
    materialized='view',
    schema='staging'
) }}

select
    id,
    customer_id,
    order_date,
    total_amount,
    status,
    created_at,
    updated_at
from {{ source('raw', 'orders') }}
where deleted_at is null
`,
        folderId: stagingId,
      });

      // Créer modèles dans models/marts
      addQuery({
        name: "fct_customers.sql",
        sql: `-- Facts table for customers
{{ config(
    materialized='table',
    schema='marts'
) }}

select
    c.id,
    c.first_name,
    c.last_name,
    c.email,
    count(o.id) as total_orders,
    sum(o.total_amount) as lifetime_value,
    max(o.created_at) as last_order_date
from {{ ref('stg_customers') }} c
left join {{ ref('stg_orders') }} o on c.id = o.customer_id
group by 1, 2, 3, 4
`,
        folderId: martsId,
      });

      // Créer schema.yml dans models
      addQuery({
        name: "schema.yml",
        sql: `version: 2

sources:
  - name: raw
    description: Raw data from source systems
    database: postgres
    schema: public
    tables:
      - name: customers
        description: Customer master data
        columns:
          - name: id
            description: Primary key
            tests:
              - unique
              - not_null
          - name: email
            description: Customer email
            tests:
              - unique
      - name: orders
        description: Order transactions
        columns:
          - name: id
            description: Primary key
            tests:
              - unique
              - not_null
          - name: customer_id
            description: Foreign key to customers
            tests:
              - relationships:
                  to: source('raw', 'customers')
                  field: id

models:
  - name: stg_customers
    description: Staging layer for customers
    columns:
      - name: id
        tests:
          - unique
          - not_null

  - name: fct_customers
    description: Fact table with customer metrics
    columns:
      - name: id
        tests:
          - unique
          - not_null
`,
        folderId: modelsId,
      });

      // Créer dans tests
      let testsId = folderMap["tests"];
      if (!testsId) {
        testsId = addFolder("tests", rootId);
        folderMap["tests"] = testsId;
      }
      addQuery({
        name: "generic_tests.sql",
        sql: `-- Generic test: ensure column is not null
{% test not_null(model, column_name) %}
  select *
  from {{ model }}
  where {{ column_name }} is null
{% endtest %}

-- Generic test: ensure column is unique
{% test unique(model, column_name) %}
  select {{ column_name }}
  from {{ model }}
  group by {{ column_name }}
  having count(*) > 1
{% endtest %}
`,
        folderId: testsId,
      });

      // Créer dans macros
      let macrosId = folderMap["macros"];
      if (!macrosId) {
        macrosId = addFolder("macros", rootId);
        folderMap["macros"] = macrosId;
      }
      addQuery({
        name: "generate_alias_name.sql",
        sql: `-- Custom macro for alias generation
{% macro generate_alias_name(custom_alias_name=none, node=none) -%}
    {%- if custom_alias_name is none -%}
        {{ node.name }}
    {%- else -%}
        {{ custom_alias_name | trim }}
    {%- endif -%}
{%- endmacro %}

-- Utility macro to generate surrogate keys
{% macro surrogate_key(field_list) -%}
    md5(concat_ws('||', {{ field_list|join(', ') }}))
{%- endmacro %}
`,
        folderId: macrosId,
      });

      // Créer dans snapshots
      let snapshotsId = folderMap["snapshots"];
      if (!snapshotsId) {
        snapshotsId = addFolder("snapshots", rootId);
        folderMap["snapshots"] = snapshotsId;
      }
      addQuery({
        name: "customers_snapshot.sql",
        sql: `{% snapshot customers_snapshot %}
    {{
        config(
          target_schema='snapshots',
          unique_key='id',
          strategy='timestamp',
          updated_at='updated_at',
        )
    }}
    select *
    from {{ source('raw', 'customers') }}
{% endsnapshot %}
`,
        folderId: snapshotsId,
      });
    } else {
      // Structure classique
      PROJECT_TREE.forEach(node => {
        const parentId = addFolder(node.name, rootId);
        node.children?.forEach(child => addFolder(child.name, parentId));
      });
    }
    
    setSelectedFolder(rootId);
    setShowInitDialog(false);
    setShowProjectTypeDialog(false);
    setProjectName("");
    setProjectType("classic");
    toast({ 
      title: "Projet créé", 
      description: `« ${name} » initialisé avec succès (Type: ${projectType === "dbt" ? "DBT" : "Classique"}).` 
    });
  };

  const loadDatabaseSchema = useCallback(async () => {
    if (!activeProjectId) {
      setDbError("Sélectionnez d'abord un projet actif.");
      return;
    }
    setDbLoading(true);
    setDbError(null);
    try {
      const response = await secureFetch("/api/datasource/schema", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sourceType: dbSourceType, config: dbConfig }),
      });
      const json = await response.json();
      if (!response.ok || json.error) {
        throw new Error(json.error || "Impossible de charger le schéma de la base");
      }
      setDbSchema(json);
    } catch (e: any) {
      setDbError(e?.message || "Erreur lors du chargement du schéma");
    } finally {
      setDbLoading(false);
    }
  }, [activeProjectId, dbConfig, dbSourceType]);

  const importDatabase = useCallback(async () => {
    if (!activeProjectId) {
      toast({ title: "Projet requis", description: "Sélectionnez un projet actif avant d'importer.", variant: "destructive" });
      return;
    }
    setDbImporting(true);
    try {
      const result = await importDatabaseToActiveProject(dbSourceType, dbConfig, dbImportAlias);
      toast({ title: "Import terminé", description: `Import de ${result.imported} tables réussi dans metadata/${dbImportAlias || dbConfig.database || dbSourceType} (${result.tables} tables découvertes).` });
      setShowDbImportDialog(false);
      setDbSchema(null);
      setDbImportAlias("");
    } catch (e: any) {
      console.error(e);
      toast({ title: "Erreur d'import", description: e?.message || "Impossible d'importer la base de données.", variant: "destructive" });
    } finally {
      setDbImporting(false);
    }
  }, [activeProjectId, dbConfig, dbImportAlias, dbSourceType, importDatabaseToActiveProject, toast]);

  const handleNewNotebook = () => {
    addNotebook({
      name: "Nouveau notebook",
      cells: [{ id: crypto.randomUUID(), language: "sql", code: "" }],
      folderId: selectedFolder || undefined,
    });
  };

  const handleNewSql = () => {
    addQuery({
      name: "Nouvelle requête.sql",
      sql: "SELECT 1;",
      folderId: selectedFolder || undefined,
    });
  };

  const cycleSortMode = () => {
    setSortMode(prev => prev === "name" ? "date" : prev === "date" ? "type" : "name");
  };

  return (
    <AppLayout
      title="Catalogue"
      subtitle="Workspace projet complet — fichiers, notebooks, requêtes"
      actions={
        <div className="flex items-center gap-2 flex-wrap">
          <div className="relative">
            <Search className="absolute left-2 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground pointer-events-none" />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Rechercher..."
              className="h-8 pl-7 pr-7 text-xs w-48"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery("")}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>
          <Button variant="outline" size="sm" onClick={() => setShowProjectTypeDialog(true)}>
            <FolderTree className="w-3.5 h-3.5 mr-1.5" />
            Nouveau Projet
          </Button>
          <Button variant="outline" size="sm" onClick={() => setShowDbImportDialog(true)} disabled={!activeProjectId}>
            <Database className="w-3.5 h-3.5 mr-1.5" />
            Importer DB
          </Button>
          <Button variant="outline" size="sm" onClick={cycleSortMode}>
            <ArrowUpDown className="w-3.5 h-3.5 mr-1.5" />
            Tri: {sortMode === "name" ? "Nom" : sortMode === "date" ? "Date" : "Type"}
          </Button>
          <Button variant="outline" size="sm" onClick={() => fileRef.current?.click()} disabled={loading}>
            <Upload className="w-3.5 h-3.5 mr-1.5" />
            {loading ? "Import..." : "Importer"}
          </Button>
          <input ref={fileRef} type="file" accept=".csv,.xlsx,.xls,.json,.txt,.pdf" multiple className="hidden" onChange={(e) => handleImportToFolder(e.target.files)} />
          <Button variant="outline" size="sm" onClick={handleNewNotebook}>
            <BookOpen className="w-3.5 h-3.5 mr-1.5" />
            Notebook
          </Button>
          <Button variant="outline" size="sm" onClick={handleNewSql}>
            <Code2 className="w-3.5 h-3.5 mr-1.5" />
            SQL
          </Button>
          <Button variant="outline" size="sm" onClick={() => setShowInviteDialog(true)}>
            <Users className="w-3.5 h-3.5 mr-1.5" />
            Collaborer
            {collaborationMemberCount > 0 || collaborationMessageCount > 0 ? (
              <span className="ml-2 text-xs text-muted-foreground">
                {collaborationMemberCount} membres · {collaborationMessageCount} messages
              </span>
            ) : null}
          </Button>
          <Button variant="outline" size="sm" onClick={() => setShowNewFolder(!showNewFolder)}>
            <Plus className="w-3.5 h-3.5 mr-1.5" />
            Dossier
          </Button>
        </div>
      }
    >
      <div className="h-[calc(100vh-140px)]">
        {showNewFolder && (
          <div className="flex items-center gap-2 mb-3">
            <input
              value={newFolder}
              onChange={(e) => setNewFolder(e.target.value)}
              placeholder="Nom du dossier..."
              className="px-3 py-1.5 rounded-md border border-border bg-card text-sm text-foreground focus:outline-none focus:ring-1 focus:ring-ring"
              onKeyDown={(e) => e.key === "Enter" && handleAddFolder()}
              autoFocus
            />
            <Button size="sm" onClick={handleAddFolder}>Créer</Button>
          </div>
        )}
        <ResizablePanelGroup direction="horizontal" className="rounded-lg border border-border bg-card">
          <ResizablePanel defaultSize={25} minSize={15} maxSize={40}>
            <CatalogExplorer selectedFolder={selectedFolder} onSelectFolder={setSelectedFolder} onOpenDbtFile={handleOpenDbtFile} />
          </ResizablePanel>
          <ResizableHandle withHandle />
          <ResizablePanel defaultSize={75}>
            {activeFile ? (
              <DbtFileEditor 
                files={openedDbtFiles}
                activeFile={activeFile}
                projectName={folders.find(f => f.id === activeProjectId)?.name || "Project"}
                onSelectFile={(file) => setActiveFilePath(getFileId(file))}
                onCloseFile={handleCloseDbtFile}
                catalogFiles={notebooks.map(nb => ({ name: nb.name, content: nb.content || "" }))}
              />
            ) : (
              <div className="h-full overflow-y-auto p-4 space-y-4">
                <CatalogContent 
                  selectedFolder={selectedFolder} 
                  sortMode={sortMode} 
                  onImport={handleImportToFolder} 
                  searchQuery={searchQuery}
                  onOpenDbtFile={handleOpenDbtFile}
                />
              </div>
            )}
          </ResizablePanel>
        </ResizablePanelGroup>
      </div>

      <Dialog open={showProjectTypeDialog} onOpenChange={setShowProjectTypeDialog}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Type de projet</DialogTitle>
            <DialogDescription>
              Choisissez le type de projet que vous souhaitez créer.
            </DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-2 gap-4 py-4">
            <button
              onClick={() => {
                setProjectType("classic");
                setShowProjectTypeDialog(false);
                setShowInitDialog(true);
              }}
              className="flex flex-col items-center justify-center p-6 border-2 border-border rounded-lg hover:border-primary hover:bg-accent transition-all"
            >
              <FolderTree className="w-8 h-8 mb-2 text-primary" />
              <span className="font-semibold text-sm">Projet Classique</span>
              <span className="text-xs text-muted-foreground text-center mt-1">Structure standard complète</span>
            </button>
            <button
              onClick={() => {
                setProjectType("dbt");
                setShowProjectTypeDialog(false);
                setShowInitDialog(true);
              }}
              className="flex flex-col items-center justify-center p-6 border-2 border-border rounded-lg hover:border-primary hover:bg-accent transition-all"
            >
              <Code2 className="w-8 h-8 mb-2 text-primary" />
              <span className="font-semibold text-sm">Projet DBT</span>
              <span className="text-xs text-muted-foreground text-center mt-1">DBT Core complet</span>
            </button>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowProjectTypeDialog(false)}>Annuler</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={showInitDialog} onOpenChange={setShowInitDialog}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Nouveau projet</DialogTitle>
            <DialogDescription>
              Donnez un nom clair et explicite à votre projet. La structure {projectType === "dbt" ? "DBT" : "standard"} sera créée automatiquement.
            </DialogDescription>
          </DialogHeader>
          <div className="py-2">
            <Input
              value={projectName}
              onChange={(e) => setProjectName(e.target.value)}
              placeholder="ex: analyse-ventes-2026"
              onKeyDown={(e) => e.key === "Enter" && confirmInitProject()}
              autoFocus
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => { setShowInitDialog(false); setProjectName(""); setProjectType("classic"); }}>Annuler</Button>
            <Button onClick={confirmInitProject}>Créer le projet</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={showDbImportDialog} onOpenChange={setShowDbImportDialog}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Importer une base de données</DialogTitle>
            <DialogDescription>
              Importez toutes les tables d'une base PostgreSQL/MySQL dans un dossier dédié sous <code className="rounded bg-slate-100 px-1 py-0.5">metadata/&lt;nom_de_l_import&gt;</code>.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-3 py-2">
            <div className="grid grid-cols-2 gap-3">
              <label className="text-[11px] text-muted-foreground">Type de base</label>
              <select
                className="w-full px-3 py-2 rounded border border-border bg-background text-sm"
                value={dbSourceType}
                onChange={(e) => setDbSourceType(e.target.value as "postgresql" | "mysql")}
              >
                <option value="postgresql">PostgreSQL</option>
                <option value="mysql">MySQL</option>
              </select>
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <Input value={dbConfig.host} onChange={(e) => setDbConfig((prev) => ({ ...prev, host: e.target.value }))} placeholder="Host" />
              <Input value={dbConfig.port} onChange={(e) => setDbConfig((prev) => ({ ...prev, port: e.target.value }))} placeholder="Port" />
              <Input value={dbConfig.database} onChange={(e) => setDbConfig((prev) => ({ ...prev, database: e.target.value }))} placeholder="Database" />
              <Input value={dbConfig.user} onChange={(e) => setDbConfig((prev) => ({ ...prev, user: e.target.value }))} placeholder="Utilisateur" />
              <Input value={dbConfig.password} type="password" onChange={(e) => setDbConfig((prev) => ({ ...prev, password: e.target.value }))} placeholder="Mot de passe" />
              <label className="flex items-center gap-2 text-xs text-muted-foreground">
                <input
                  type="checkbox"
                  checked={dbConfig.ssl}
                  onChange={(e) => setDbConfig((prev) => ({ ...prev, ssl: e.target.checked }))}
                  className="h-4 w-4 rounded border border-border"
                />
                Activer SSL
              </label>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <Input
                value={dbImportAlias}
                onChange={(e) => setDbImportAlias(e.target.value)}
                placeholder="Nom de l'import (ex: analytics-db)"
              />
              <div className="text-xs text-muted-foreground leading-relaxed">
                Définit le dossier dans <code className="rounded bg-slate-100 px-1 py-0.5">metadata/</code> où seront importées les tables.
              </div>
            </div>
            {dbError && <div className="text-sm text-destructive">{dbError}</div>}
            <div className="grid gap-3 md:grid-cols-2">
              <Button variant="outline" onClick={loadDatabaseSchema} className="gap-2" disabled={dbLoading}>
                {dbLoading ? "Chargement..." : "Charger le schéma"}
              </Button>
              <Button onClick={importDatabase} disabled={dbImporting || !activeProjectId}>
                {dbImporting ? "Import en cours..." : "Importer toutes les tables"}
              </Button>
            </div>
            {dbSchema && (
              <div className="rounded-lg border border-border p-3 bg-muted/50 text-sm">
                <div className="mb-3 text-xs uppercase tracking-wider text-muted-foreground">Aperçu du schéma</div>
                <div className="grid gap-2">
                  <div className="flex flex-wrap gap-2">
                    <span className="rounded-full bg-slate-100 px-2 py-1 text-[10px] text-slate-700">Schemas: {Array.from(new Set(dbSchema.schema.map((t: any) => t.schema))).join(", ")}</span>
                    <span className="rounded-full bg-slate-100 px-2 py-1 text-[10px] text-slate-700">Tables: {dbSchema.schema.length}</span>
                    <span className="rounded-full bg-slate-100 px-2 py-1 text-[10px] text-slate-700">Relations: {dbSchema.relations?.length ?? 0}</span>
                  </div>
                  <div className="grid gap-1 text-xs">
                    {dbSchema.schema.slice(0, 6).map((table: any) => (
                      <div key={`${table.schema}.${table.name}`} className="text-[11px] text-foreground">
                        <span className="font-semibold">{table.schema}.{table.name}</span> — {table.columns.length} colonnes
                      </div>
                    ))}
                    {dbSchema.schema.length > 6 && <div className="text-[11px] text-muted-foreground">...et {dbSchema.schema.length - 6} autres tables</div>}
                  </div>
                </div>
              </div>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => { setShowDbImportDialog(false); setDbSchema(null); setDbError(null); setDbImportAlias(""); }}>
              Annuler
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <CollaborativePopup
        open={showInviteDialog}
        onOpenChange={setShowInviteDialog}
        projectId={collaborationProjectId}
        projectName={collaborationProjectName}
        inviteInput={inviteInput}
        setInviteInput={setInviteInput}
        onSendInvite={sendInvite}
        collaboration={collaboration}
        setCollaboration={setCollaboration}
      />
      {activeProjectId ? (
        <button
          aria-label="Ouvrir le chat collaboratif"
          onClick={() => setShowChatWindow((current) => !current)}
          className="fixed bottom-6 right-6 z-50 inline-flex h-12 w-12 items-center justify-center rounded-full border border-border bg-[hsl(var(--card))] text-foreground shadow-lg shadow-black/10 transition hover:bg-[hsl(var(--surface-sunken))] focus:outline-none focus:ring-2 focus:ring-primary/60"
        >
          <MessageCircle className="h-6 w-6" />
        </button>
      ) : null}
      <CollaborativeChatPanel
        open={showChatWindow}
        onClose={() => setShowChatWindow(false)}
        projectName={collaborationProjectName}
        collaboration={collaboration}
        setCollaboration={setCollaboration}
        currentUser={currentUser}
      />
    </AppLayout>
  );
}

