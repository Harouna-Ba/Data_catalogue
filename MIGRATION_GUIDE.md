# 🔄 Guide de migration du code Supabase → PostgreSQL

Ce document explique comment migrer les appels Supabase vers le nouveau client PostgreSQL.

## 📍 Avant: Code Supabase

```typescript
import { supabase } from "@/integrations/supabase/client";

// Récupérer les profils
const { data, error } = await supabase
  .from("profiles")
  .select("*")
  .eq("user_id", userId)
  .single();

// Insérer un profil
await supabase
  .from("profiles")
  .insert({
    user_id: userId,
    display_name: "John Doe",
  });

// Mettre à jour un profil
await supabase
  .from("profiles")
  .update({ display_name: "Jane Doe" })
  .eq("user_id", userId);
```

## 📍 Après: Code PostgreSQL

```typescript
import pgClient from "@/integrations/postgresql/client";

// Récupérer le profil
const { rows } = await pgClient.getProfile(userId);
const profile = rows[0];

// Insérer/créer un profil
await pgClient.updateProfile(userId, {
  display_name: "John Doe",
});

// Mettre à jour un profil
await pgClient.updateProfile(userId, {
  display_name: "Jane Doe",
});
```

## 🔀 Mappage des opérations

| Supabase | PostgreSQL | Description |
|----------|-----------|-------------|
| `.select()` | `.getXxx()` | Récupérer les données |
| `.insert()` | `.createXxx()` | Créer une nouvelle ligne |
| `.update()` | `.updateXxx()` | Mettre à jour une ligne |
| `.delete()` | `.deleteXxx()` | Supprimer une ligne |

## 📚 Exemples par table

### Profiles

```typescript
// AVANT (Supabase)
const { data } = await supabase
  .from("profiles")
  .select("*")
  .eq("user_id", userId)
  .single();

// APRÈS (PostgreSQL)
const { rows } = await pgClient.getProfile(userId);
const profile = rows[0];

// Mettre à jour
await pgClient.updateProfile(userId, {
  display_name: "New Name",
  preferences: { theme: "dark" }
});
```

### Projects

```typescript
// AVANT (Supabase)
const { data } = await supabase
  .from("projects")
  .select("*")
  .eq("user_id", userId);

// APRÈS (PostgreSQL)
const { rows } = await pgClient.getProjects(userId);

// Créer
await pgClient.createProject(userId, "project-1", "My Project");

// Mettre à jour
await pgClient.updateProject(userId, "project-1", "Updated Name");

// Supprimer
await pgClient.deleteProject(userId, "project-1");
```

### Project Datasets

```typescript
// AVANT (Supabase)
const { data } = await supabase
  .from("project_datasets")
  .select("*")
  .eq("project_id", projectId);

// APRÈS (PostgreSQL)
const { rows } = await pgClient.getProjectDatasets(userId, projectId);

// Créer
await pgClient.createProjectDataset(userId, {
  id: "dataset-1",
  project_id: projectId,
  name: "My Dataset",
  headers: ["col1", "col2"],
  rows: [[1, 2], [3, 4]],
  types: ["number", "number"],
});

// Mettre à jour
await pgClient.updateProjectDataset(userId, "dataset-1", {
  name: "Updated Name",
  row_count: 10,
});

// Supprimer
await pgClient.deleteProjectDataset(userId, "dataset-1");
```

### Analyses

```typescript
// AVANT (Supabase)
const { data } = await supabase
  .from("analyses")
  .select("*")
  .eq("user_id", userId);

// APRÈS (PostgreSQL)
const { rows } = await pgClient.getAnalyses(userId);

// Créer
await pgClient.createAnalysis(userId, {
  name: "Sales Analysis",
  kind: "sql",
  content: "SELECT * FROM sales;",
  project_id: projectId,
});

// Mettre à jour
await pgClient.updateAnalysis(userId, analysisId, {
  content: "SELECT COUNT(*) FROM sales;",
});

// Supprimer
await pgClient.deleteAnalysis(userId, analysisId);
```

### Snapshots

```typescript
// AVANT (Supabase)
const { data } = await supabase
  .from("snapshots")
  .select("*")
  .eq("dataset_id", datasetId);

// APRÈS (PostgreSQL)
const { rows } = await pgClient.getSnapshots(userId, datasetId);

// Créer
await pgClient.createSnapshot(userId, {
  label: "Snapshot 1",
  dataset_id: datasetId,
  headers: ["col1"],
  rows: [[1]],
  row_count: 1,
});

// Supprimer
await pgClient.deleteSnapshot(userId, snapshotId);
```

## 🔐 Authentification

### Avant: Supabase Auth

```typescript
import { useAuth } from "@/hooks/useAuth";

export function useAuth() {
  const { user, signOut } = useAuth();
  // ...
}
```

### Après: Auth PostgreSQL

```typescript
import { usePostgresAuth } from "@/integrations/postgresql/auth";

export function useMyAuth() {
  const { signin, signup, signout } = usePostgresAuth();
  
  const handleSignin = async () => {
    try {
      const { token, user } = await signin("user@example.com", "password");
      localStorage.setItem("session_token", token);
    } catch (error) {
      console.error("Login failed:", error);
    }
  };
  
  const handleSignup = async () => {
    try {
      const { token, user } = await signup("user@example.com", "password");
      localStorage.setItem("session_token", token);
    } catch (error) {
      console.error("Signup failed:", error);
    }
  };
  
  const handleSignout = () => {
    signout();
    // Rediriger vers login
  };
  
  return { handleSignin, handleSignup, handleSignout };
}
```

## 📋 Checklist de migration

- [ ] Remplacer les imports Supabase par PostgreSQL
- [ ] Adapter les appels `.select()` vers `.getXxx()`
- [ ] Adapter les appels `.insert()` vers `.createXxx()`
- [ ] Adapter les appels `.update()` vers `.updateXxx()`
- [ ] Adapter les appels `.delete()` vers `.deleteXxx()`
- [ ] Tester les opérations CRUD
- [ ] Vérifier les messages d'erreur
- [ ] Tester l'authentification
- [ ] Tester la récupération du token

## 🧪 Test

Pour tester que tout fonctionne:

```typescript
import pgClient from "@/integrations/postgresql/client";

async function testDatabase() {
  try {
    // Test de profil
    const profile = await pgClient.getProfile("test-user-id");
    console.log("✓ Profil récupéré:", profile);
    
    // Test de projets
    const projects = await pgClient.getProjects("test-user-id");
    console.log("✓ Projets récupérés:", projects);
    
    console.log("✓ Tous les tests passés!");
  } catch (error) {
    console.error("✗ Test échoué:", error);
  }
}
```

## ⚠️ Différences importantes

1. **Pas de RLS (Row Level Security)** au niveau de la BD
   - La sécurité est gérée au niveau du backend avec JWT
   - Tous les appels doivent inclure le `user_id` explicitement

2. **Pas de subscriptions en temps réel**
   - Utilisez le polling ou WebSocket si nécessaire
   - Exemple: `setInterval(() => pgClient.getProjects(userId), 5000)`

3. **Pas d'auto-génération d'UUID côté client**
   - Les UUIDs sont générés par PostgreSQL côté serveur

4. **Erreurs différentes**
   - Les erreurs viennent du serveur Express
   - Format: `{ error: "message", status: 400 }`

## 📞 Support

Si une opération n'existe pas dans `pgClient`:
1. Consultez la [documentation complète](./POSTGRESQL_MIGRATION.md)
2. Vérifiez [le code du client](./src/integrations/postgresql/client.ts)
3. Ajoutez la nouvelle opération si nécessaire

---

**État**: ✅ Guide complet  
**Dernière mise à jour**: Mai 2026
