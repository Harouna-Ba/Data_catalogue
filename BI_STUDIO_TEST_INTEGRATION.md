# Test d'Intégration - BI Studio Isolation et Preprocessing

## Checklist de Validation

### ✅ 1. Création d'un Dashboard
- [ ] Naviguer vers BI Studio
- [ ] Cliquer sur "Créer un dashboard"
- [ ] Entrer un nom unique
- [ ] Dashboard créé avec dataSources vide

### ✅ 2. Import de Données - Phase 1: Upload
- [ ] Cliquer sur "Ajouter des données" ou bouton d'import dans la palette
- [ ] DataImportDialog s'ouvre
- [ ] Sélectionner un fichier CSV
- [ ] Fichier affiche son nom et sa taille

### ✅ 3. Import de Données - Phase 2: Aperçu
- [ ] Cliquer "Suivant" après sélection du fichier
- [ ] Voir le tableau avec les données brutes
- [ ] Compteur "X lignes • Y colonnes"
- [ ] Exemple : "1000 lignes • 8 colonnes"

### ✅ 4. Import de Données - Phase 3: Preprocessing
- [ ] Cliquer "Suivant" après aperçu
- [ ] Voir les étapes de nettoyage automatiques activées :
  - [ ] "Supprimer espaces inutiles"
  - [ ] "Supprimer lignes vides"
  - [ ] "Déterminer types de colonnes"
- [ ] Voir les boutons pour ajouter des transformations
- [ ] Voir la configuration des types de colonnes

### ✅ 5. Import de Données - Phase 4: Confirmation
- [ ] Cliquer "Suivant" après preprocessing
- [ ] Voir l'aperçu final des données transformées
- [ ] Message: "X lignes seront importées avec Y colonnes détectées"
- [ ] Avertissement: "Données isolées par dashboard"
- [ ] Cliquer "Importer"

### ✅ 6. Isolation des Données
- [ ] Données importées dans Dashboard 1
- [ ] Créer Dashboard 2
- [ ] Dashboard 2 n'a accès qu'à ses propres données
- [ ] Sources de Dashboard 1 ≠ Sources de Dashboard 2

### ✅ 7. Création de Widgets
- [ ] Dashboard 1 avec données importées
- [ ] Palette montre "Ajouter un widget" avec les types
- [ ] Cliquer sur un type de graphique (ex: Barres)
- [ ] Widget créé avec sélection auto des premières données importées
- [ ] Widget en mode édition

### ✅ 8. Configuration des Widgets
- [ ] WidgetConfigurator montre UNIQUEMENT les données du Dashboard 1
- [ ] Pas d'accès aux datasets globaux
- [ ] Sélectionner une source de données
- [ ] Axes X/Y disponibles
- [ ] Stylisation possible

### ✅ 9. Rendu du Widget
- [ ] Visualisation s'affiche correctement
- [ ] Filtrages fonctionnent
- [ ] Données du Dashboard 1 utilisées
- [ ] Pas de contamination avec d'autres données

### ✅ 10. Preprocessing Avancé
- [ ] Importer un CSV avec des problèmes de données
- [ ] Dans l'étape 3 (Preprocessing), ajouter une transformation :
  - [ ] Renommer une colonne
  - [ ] Remplir valeurs nulles
  - [ ] Filtrer des lignes
  - [ ] Transformer (majuscule, etc)
  - [ ] Agréger des données
- [ ] Voir la transformation appliquée
- [ ] Aperçu mis à jour en temps réel

### ✅ 11. Sauvegarde et Persistance
- [ ] Créer Dashboard avec données et widgets
- [ ] Rafraîchir la page
- [ ] Dashboard réapparaît avec les mêmes données et widgets
- [ ] dataSources persiste dans localStorage

### ✅ 12. Pas de Données - UX
- [ ] Créer un nouveau Dashboard
- [ ] Palette montre "Aucune donnée importée"
- [ ] Bouton "Importer des données"
- [ ] Cliquer le bouton → DataImportDialog s'ouvre
- [ ] Import terminé → palette se met à jour

### ✅ 13. Ajout de Données Supplémentaires
- [ ] Dashboard existant avec 1 source
- [ ] Cliquer "Ajouter plus de données"
- [ ] Importer un 2e fichier
- [ ] Widgets peuvent utiliser les 2 sources

### ✅ 14. Suppression de Dashboard
- [ ] Créer Dashboard avec données
- [ ] Supprimer le Dashboard (icône trash)
- [ ] Dashboard supprimé
- [ ] Données du Dashboard supprimées aussi

---

## Cas de Test Spécifiques

### Test 1: Isolation Totale
```
Dashboard A:
  - data1.csv (100 lignes)
  - Widget utilise data1

Dashboard B:
  - data2.csv (50 lignes)
  - Widget utilise data2

Résultat attendu:
✅ Dashboard A widgets affichent data1 (100 lignes)
✅ Dashboard B widgets affichent data2 (50 lignes)
✅ Aucun croisement de données
```

### Test 2: Preprocessing avec Erreurs
```
Fichier CSV avec:
- Espaces inutiles: "  John  " → "John"
- Lignes vides: supprimées
- Colonnes mal typées: "123abc" → "123abc" (string)
- NULL values: identifiées

Résultat attendu:
✅ Toutes les options de nettoyage disponibles
✅ Aperçu montre données transformées
✅ Confirmation affiche résultat final
```

### Test 3: Performance avec Gros Fichier
```
Fichier: 50 000 lignes × 30 colonnes

Résultat attendu:
✅ Upload sans freeze (async)
✅ Preprocessing rapide
✅ Aperçu fluide
✅ Import réussi
```

---

## Logs de Vérification

### Console Navigation
```
Dashboard créé ✓
dataSources: [] ✓
Import lancé ✓
Données importées ✓
Dashboard.dataSources: [DashboardDataSource] ✓
Widget créé avec les bonnes données ✓
```

### localStorage ('app_dashboards')
```json
[
  {
    "id": "...",
    "name": "Mon Dashboard",
    "widgets": [...],
    "globalFilters": [],
    "dataSources": [
      {
        "id": "...",
        "fileName": "data.csv",
        "columns": [...],
        "data": [...],
        "rowCount": 1000
      }
    ]
  }
]
```

---

## Points d'Amélioration Potentiels

- [ ] Ajouter un bouton "Dupliquer Dashboard" (garde les sources)
- [ ] Exporter/Importer les transformations de preprocessing
- [ ] Partager des templates de preprocessing
- [ ] Historique des transformations appliquées
- [ ] Undo/Redo dans le preprocessing
- [ ] Jointure de 2 sources dans le preprocessing

---

**Statut**: Prêt pour test utilisateur
**Date**: 19/05/2026
