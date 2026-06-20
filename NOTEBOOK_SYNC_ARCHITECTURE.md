# Synchronisation Notebook - Architecture Complète

## 📋 Vue d'ensemble

Le système de synchronisation notebook garantit qu'**un notebook est une instance unique et persistante**, jamais recréé ou dupliqué lors de la navigation.

### Problème antérieur
- ❌ Chaque clic sur un notebook depuis le catalogue ouvrait une session vierge
- ❌ Pas de continuité de travail
- ❌ Fragmentation des états entre catalogue et éditeur

### Solution actuelle
- ✅ Un notebook = une instance persistante
- ✅ Même notebook sélectionné = même session chargée
- ✅ État synchronisé en temps réel


## 🔄 Flux de travail

### Étape 1: Sélection du Notebook
```
Utilisateur ouvre Catalogue → Clique sur notebook
    ↓
CatalogContent.tsx appelle: setActiveNotebook(notebook.id)
    ↓
activeNotebookId stocké dans localStorage (AppContext)
    ↓
Navigation vers /sql-editor
```

### Étape 2: Chargement dans l'Éditeur
```
SqlEditor.tsx charge
    ↓
useEffect détecte activeNotebookId change
    ↓
loadNotebook() -> charge cells, name, folder
    ↓
Notebook affiché avec son contenu exact
```

### Étape 3: Édition et Autosave
```
Utilisateur modifie une cellule
    ↓
1.5 secondes sans modification
    ↓
Autosave déclenché
    ↓
updateNotebook() met à jour le contexte
    ↓
setActiveNotebook() maintient la sync
    ↓
Catalogue voit updatedAt changé
```

### Étape 4: Continuité de Session
```
Utilisateur ferme l'onglet / actualise
    ↓
activeNotebookId récupéré du localStorage
    ↓
SqlEditor détecte et recharge automatiquement
    ↓
Session reprend où elle s'était arrêtée
```


## 🏗️ Architecture Technique

### AppContext (Global State)

```typescript
// Nouveaux membres ajoutés:
activeNotebookId: string | null              // ID du notebook en session
setActiveNotebook: (id: string | null) => void
```

**Stockage**: localStorage avec clé `app_active_notebook`
**Persistance**: Survit aux rechargements de page

### CatalogContent (Trigger)

```typescript
// Quand utilisateur clique notebook:
onClick: () => {
  setActiveNotebook(nb.id)    // ← Active le notebook
  navigate("/sql-editor")      // ← Navigue
}
```

### SqlEditor (Orchestration)

```typescript
// 1. Auto-charge le notebook actif
useEffect(() => {
  if (activeNotebookId && notebooks.length > 0) {
    const notebook = notebooks.find(nb => nb.id === activeNotebookId)
    if (notebook) loadNotebook(notebook)
  }
}, [activeNotebookId, notebooks])

// 2. Synchronise le contenu automatiquement
useEffect(() => {
  // Détecte si notebook supprimé externally
  // Sync name/folder si changé externally
  // Maintient cohérence
}, [notebooks, currentNotebookId])

// 3. Auto-save avec sync
useEffect(() => {
  // 1.5s debounce après modification
  // updateNotebook()
  // setActiveNotebook() → keeps sync
}, [cells, saveName, ...])
```


## 🔐 Garanties de Sécurité

### 1. Pas de Duplication
```
Reclique même notebook
    ↓
activeNotebookId inchangé
    ↓
useEffect ne se déclenche pas
    ↓
Même session continue (pas de reload)
```

### 2. Détection de Suppression
```
Notebook supprimé externally
    ↓
notebooks array change
    ↓
useEffect détecte que notebook n'existe plus
    ↓
Reset à un notebook vierge
    ↓
setActiveNotebook(null)
```

### 3. Data Integrity
- Seul `code + language` sont persistés (pas execution results)
- `folderId` préservé (organisation des dossiers)
- `id` immutable (référence unique)
- `updatedAt` automatiquement mis à jour


## 📊 États de Synchronisation

### État: "Nouveau Notebook"
```
currentNotebookId = null
activeNotebookId = null
```
→ Utilisateur édite → Autosave crée notebook → ID assigné → activeNotebookId sync

### État: "Notebook Existant"
```
currentNotebookId = "abc123"
activeNotebookId = "abc123"
```
→ Cohérence parfaite, édits sauvegardés normalement

### État: "Notebook Supprimé"
```
currentNotebookId = "deleted-id"
activeNotebookId = "deleted-id"
notebooks array ne contient pas deleted-id
```
→ useEffect détecte → reset à vierge

### État: "Sélection Différente"
```
previousActiveNotebookId = "abc123"
activeNotebookId = "xyz789"
```
→ useEffect se déclenche → charge notebook xyz789


## 🎯 Cas d'Usage

### Cas 1: Travail Normal
1. Utilisateur sélectionne notebook "Analyse Q1"
2. activeNotebookId = "abc123"
3. SqlEditor charge le notebook
4. Utilisateur édite cellules
5. Autosave sauvegarde à 1.5s
6. Catalogue voit updatedAt changé


### Cas 2: Navigation Rapide
1. Utilisateur dans SqlEditor, travaille sur "Analyse Q1"
2. Clique Catalogue
3. Clique "Analyse Q2"
4. setActiveNotebook("xyz789")
5. SqlEditor recharge automatiquement Q2
6. Contenu de Q1 sauvegardé, Q2 affiché


### Cas 3: Rafraîchissement du Navigateur
1. Utilisateur travaille sur "Analyse Q1"
2. F5 (rafraîchir)
3. activeNotebookId = "abc123" (du localStorage)
4. SqlEditor auto-charge "Analyse Q1"
5. Utilisateur continue depuis où il s'était arrêté


### Cas 4: Suppression depuis Catalogue
1. Notebook "Old Analysis" existe dans SqlEditor
2. Utilisateur supprime depuis Catalogue
3. notebooks array mis à jour
4. useEffect détecte suppression
5. SqlEditor reset à vierge
6. activeNotebookId = null


## ⚙️ Configuration

### Debounce Autosave: 1500ms
```typescript
saveTimeoutRef = setTimeout(() => {
  // save logic
}, 1500)
```

### Status Indicator Duration: 2000ms
```typescript
setTimeout(() => setSaveStatus("idle"), 2000)
```

### Tous les paramètres sont ajustables dans SqlEditor.tsx


## 📱 Avantages

| Aspect | Avant | Après |
|--------|-------|-------|
| **Fragmentation** | Chaque clic = nouvelle session | Instance unique persistante |
| **UX** | Perte de contexte | Continuité fluide |
| **Performance** | Recréation de state | Réutilisation |
| **Fiabilité** | Inconsistances | Sync automatique |
| **Scalabilité** | Problèmes avec plusieurs notebooks | Gestion cohérente |


## 🔍 Monitoring

Pour déboguer, vérifiez en console:
```javascript
// État du contexte
console.log('activeNotebookId:', activeNotebookId)
console.log('currentNotebookId:', currentNotebookId)

// localStorage
localStorage.getItem('app_active_notebook')

// État du notebook
console.log('saveName:', saveName)
console.log('saveStatus:', saveStatus)
```


## 🚀 Prochaines Améliorations Possibles

1. **WebSocket Sync**: Remplacer localStorage par WebSocket pour sync temps réel multi-session
2. **Conflict Resolution**: Détection de conflits si édition simultanée
3. **Version History**: Historique automatique des versions
4. **Collaborative Editing**: Support de l'édition collaborative
