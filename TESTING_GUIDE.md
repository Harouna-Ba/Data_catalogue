# 🧪 Guide de Test Manuel - Synchronisation Notebook

## Avant de Commencer

1. Assurez-vous que l'application compile sans erreur
2. Ouvrez DevTools (F12)
3. Console active pour voir les logs
4. localStorage accessible

---

## 📋 Test Suite 1: Basic Navigation

### Test 1.1: Ouvrir Notebook
**Étapes**:
1. Allez à Catalogue
2. Identifiez un notebook existant (ou créez-en un)
3. Cliquez dessus
4. Vérifiez que SqlEditor s'ouvre

**Vérifications**:
- [ ] ✅ Notebook chargé avec son contenu
- [ ] ✅ Titre du notebook visible
- [ ] ✅ Cellules affichées
- [ ] ✅ Pas d'erreur console

**Debug**:
```javascript
// Console:
localStorage.getItem('app_active_notebook')
// Devrait afficher l'ID du notebook
```

### Test 1.2: activeNotebookId Persisté
**Étapes**:
1. Ouvrir un notebook
2. Appuyer F5 (refresh)
3. Vérifier que notebook est toujours chargé

**Vérifications**:
- [ ] ✅ Même notebook recharge après refresh
- [ ] ✅ Contenu intact
- [ ] ✅ Pas de nouvelle session créée

**Debug**:
```javascript
// Console:
localStorage.getItem('app_active_notebook')
// Devrait toujours être l'ID
```

---

## 📋 Test Suite 2: Autosave

### Test 2.1: Autosave Déclenché
**Étapes**:
1. Ouvrir un notebook
2. Modifier le texte d'une cellule
3. Attendre 2 secondes
4. Vérifier indicateur de statut

**Vérifications**:
- [ ] ✅ Indicateur passe à "Enregistrement..." (orange pulsing)
- [ ] ✅ Puis "Enregistré" (vert)
- [ ] ✅ Puis "Modifications enregistrées" (gris)

**Debug**:
```javascript
// Console:
document.querySelector('[class*="saving"]')
// Devrait afficher l'indicateur
```

### Test 2.2: Contenu Sauvegardé
**Étapes**:
1. Ouvrir notebook
2. Modifier cellule
3. Attendre autosave
4. Refresh page

**Vérifications**:
- [ ] ✅ Modification persiste après refresh
- [ ] ✅ Pas d'erreur

**Debug**:
```javascript
// Dans le contexte:
console.log('Notebook name:', saveName)
console.log('Cells:', cells)
```

### Test 2.3: Pas Double Sauvegarde
**Étapes**:
1. Ouvrir notebook
2. Modifier cellule
3. Attendre 0.5s
4. Modifier à nouveau
5. Attendre 2s

**Vérifications**:
- [ ] ✅ Autosave se déclenche une fois, pas deux
- [ ] ✅ Pas de requêtes API en doublon

**Debug**:
```javascript
// Network tab (F12):
Voir seulement une requête updateNotebook
```

---

## 📋 Test Suite 3: Navigation Entre Notebooks

### Test 3.1: Switch Simple
**Étapes**:
1. Ouvrir Notebook A
2. Modifier cellule A
3. Attendre autosave (voir vert)
4. Catalogue
5. Cliquer Notebook B
6. Vérifier contenu B

**Vérifications**:
- [ ] ✅ SqlEditor bascule vers B
- [ ] ✅ Contenu de B affiché
- [ ] ✅ Modifications de A sauvegardées

**Debug**:
```javascript
// Console:
activeNotebookId  // Devrait être B maintenant
currentNotebookId // Devrait être B
```

### Test 3.2: Retour au Notebook A
**Étapes**:
1. (suite du test précédent) Vous êtes sur Notebook B
2. Allez au Catalogue
3. Cliquez Notebook A
4. Vérifiez contenu A

**Vérifications**:
- [ ] ✅ Contenu de A présent avec modifications
- [ ] ✅ Pas recréation de session
- [ ] ✅ État exact où il s'était arrêté

**Debug**:
```javascript
// Vérifier que A a le même ID:
activeNotebookId === (ancienID de A)
```

### Test 3.3: Multi-Session Rapide
**Étapes**:
1. Notebook A → modifier → Catalogue
2. Notebook B → modifier → Catalogue
3. Notebook C → modifier → Catalogue
4. Retour à A
5. Retour à B
6. Retour à C

**Vérifications**:
- [ ] ✅ Chaque notebook a ses modifications
- [ ] ✅ Pas de confusion entre eux
- [ ] ✅ Performance acceptable

---

## 📋 Test Suite 4: Cas Limites

### Test 4.1: Créer Nouveau Notebook
**Étapes**:
1. SqlEditor → Cliquer "Nouveau"
2. Modifier quelques cellules
3. Attendre autosave (2-3s)
4. Refresh page

**Vérifications**:
- [ ] ✅ Nouveau notebook créé (reçoit ID)
- [ ] ✅ activeNotebookId défini
- [ ] ✅ Modifications persistées
- [ ] ✅ Notebook apparaît dans Catalogue

**Debug**:
```javascript
// Console:
currentNotebookId  // Devrait avoir une valeur
activeNotebookId   // Devrait avoir la même valeur
```

### Test 4.2: Renommer Depuis Catalogue
**Étapes**:
1. SqlEditor ouvrir notebook
2. Catalogue → Renommer le notebook
3. Vérifier SqlEditor

**Vérifications**:
- [ ] ✅ Titre change dans SqlEditor
- [ ] ✅ Pas d'erreur
- [ ] ✅ Vous pouvez continuer édition

**Debug**:
```javascript
// Console:
saveName  // Devrait avoir le nouveau nom
```

### Test 4.3: Déplacer Dossier Depuis Catalogue
**Étapes**:
1. SqlEditor ouvrir notebook en dossier X
2. Catalogue → Déplacer notebook vers dossier Y
3. Vérifier SqlEditor

**Vérifications**:
- [ ] ✅ Notebook continue d'être édité
- [ ] ✅ folderId mis à jour
- [ ] ✅ Pas d'erreur

**Debug**:
```javascript
// Console:
saveFolderId  // Devrait avoir nouveau dossier
```

### Test 4.4: Supprimer Depuis Catalogue
**Étapes**:
1. SqlEditor ouvrir notebook
2. (Depuis autre onglet) Catalogue → Supprimer notebook
3. Retour à SqlEditor

**Vérifications**:
- [ ] ✅ SqlEditor détecte suppression
- [ ] ✅ Reset à notebook vierge
- [ ] ✅ activeNotebookId = null
- [ ] ✅ Pas de crash

**Debug**:
```javascript
// Console après suppression:
currentNotebookId  // Devrait être null
activeNotebookId   // Devrait être null
cells              // Vierge
```

---

## 📋 Test Suite 5: Performance

### Test 5.1: Rapidité Navigation
**Étapes**:
1. Ouvrir DevTools → Performance tab
2. Click Notebook A
3. Mesurer temps jusqu'à "interactive"

**Objectif**:
- [ ] ✅ < 500ms pour load & render

### Test 5.2: Taille localStorage
**Étapes**:
1. DevTools → Application → localStorage
2. Vérifier taille clé `app_active_notebook`

**Objectif**:
- [ ] ✅ < 100 bytes (juste ID)

### Test 5.3: Memory Leak
**Étapes**:
1. DevTools → Memory tab
2. Prendre snapshot
3. Navigate 10 fois entre notebooks
4. Prendre snapshot
5. Comparer

**Objectif**:
- [ ] ✅ Pas d'augmentation mémoire

---

## 📋 Test Suite 6: Edge Cases Avancés

### Test 6.1: Fermer Tab et Rouvrir
**Étapes**:
1. Notebook A ouvert
2. Fermer complètement le tab/window
3. Rouvrir l'app

**Vérifications**:
- [ ] ✅ activeNotebookId = null (nouveau session)
- [ ] ✅ Pas d'erreur
- [ ] ✅ Application stable

### Test 6.2: Autosave Pendant Navigation
**Étapes**:
1. Notebook A, modifier
2. IMMÉDIATEMENT (avant autosave) aller au Catalogue
3. Cliquer Notebook B

**Vérifications**:
- [ ] ✅ Modification A sauvegardée
- [ ] ✅ B chargé correctement
- [ ] ✅ Pas de conflit

### Test 6.3: Multiple Windows (Si supporté)
**Étapes**:
1. Ouvrir 2 windows de l'app
2. Window 1: Notebook A
3. Window 2: Notebook B
4. Modifier dans W1
5. Vérifier W2

**Vérifications** (Attendre WebSocket):
- [ ] ✅ Chaque window a son activeNotebookId

---

## ✅ Checklist de Validation

### Avant Production
- [ ] Tous les tests 1-3 passent
- [ ] Pas d'erreur console
- [ ] Pas de 404 ou 500
- [ ] Performance acceptable
- [ ] No memory leaks detected
- [ ] localStorage fonctionne
- [ ] Refresh page OK

### Optionnel
- [ ] Tests 4-6 pour robustesse
- [ ] Performance profiling
- [ ] Load testing

---

## 🐛 Troubleshooting

### Problème: Notebook ne charge pas
**Diagnostic**:
```javascript
// Console:
console.log({
  activeNotebookId,
  currentNotebookId,
  notebooks: notebooks.length,
  cells: cells.length
})
```

### Problème: localStorage vide
**Diagnostic**:
```javascript
// Console:
localStorage.getItem('app_active_notebook')
// Ou vérifier dans DevTools → Application
```

### Problème: Autosave n'est pas déclenché
**Diagnostic**:
```javascript
// Console:
console.log('saveStatus:', saveStatus)
// Ou attendre 2s et refaire
```

### Problème: Performance lente
**Diagnostic**:
```javascript
// DevTools → Performance → Record
// Identifier bottleneck
```

---

## 📞 Reporting Issue

Si test échoue:
1. **Screenshot**: Capture l'état
2. **Console Logs**: Copier errors
3. **Reproduction Steps**: Étapes exactes
4. **Expected vs Actual**: Qu'attendiez-vous
5. **Browser**: Chrome/Firefox/Safari
6. **localStorage**: Vidé récemment?

Créer issue avec ces infos.

---

**Fin du Guide de Test**

Bonne chance! 🚀
