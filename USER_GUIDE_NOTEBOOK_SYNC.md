# Guide Utilisateur - Synchronisation Notebook

## 🎯 Ce qui a changé

L'expérience du SQL Editor a été complètement réarchitecturisée pour offrir une **continuité de travail fluide**, similaire aux environnements analytiques professionnels comme Jupyter, Databricks ou Snowflake.

### Avant
- 🔴 Chaque clic sur un notebook depuis le catalogue ouvrait une **nouvelle session vierge**
- 🔴 Travail fragmenté entre catalogue et éditeur
- 🔴 Nécessité de gérer manuellement les saves et les noms

### Après
- 🟢 Un notebook = une **instance unique persistante**
- 🟢 Continuité de session au navigation et même après rafraîchir
- 🟢 Synchronisation **entièrement automatique**


## 📖 Comment ça marche

### Scénario 1: Ouvrir un Notebook Existant

**Étape 1**: Allez dans le Catalogue
```
Click "Catalogue" dans le menu
```

**Étape 2**: Sélectionnez un notebook
```
Cliquez sur "Analyse Q1" (ou tout autre notebook)
↓
Le SQL Editor s'ouvre AVEC le contenu exact du notebook
```

**Résultat**: 
- ✅ Pas de création d'une nouvelle session
- ✅ Contenu chargé directement
- ✅ Vous pouvez commencer à éditer immédiatement


### Scénario 2: Naviguer Entre Plusieurs Notebooks

**Workflow**:
```
1. Vous travaillez sur "Analyse Q1"
   ↓ (modifications sauvegardées automatiquement)
2. Allez au Catalogue
3. Cliquez sur "Analyse Q2"
   ↓ (l'éditeur recharge automatiquement Q2)
4. Vous travaillez sur Q2
5. Cliquez sur Catalogue
6. Cliquez à nouveau sur "Analyse Q1"
   ↓ (vous êtes de retour où vous aviez laissé Q1 !)
```

**Points clés**:
- ✅ Aucune perte de progression entre notebooks
- ✅ Les modifications antérieures sont automatiquement sauvegardées
- ✅ Pas de duplication ou de création accidentelle


### Scénario 3: Rafraîchir la Page

**Workflow**:
```
1. Vous travaillez sur "Analyse Q1"
2. Vous appuyez sur F5 ou actualisez
   ↓
3. Le navigateur se recharge
   ↓
4. L'éditeur détecte que "Analyse Q1" était actif
5. Recharge automatiquement "Analyse Q1" avec le contenu
```

**Résultat**:
- ✅ Aucune perte de contexte
- ✅ Même dans le cas d'un crash navigateur, vous pouvez reprendre


### Scénario 4: Créer un Nouveau Notebook

**Méthode 1 - Depuis l'Éditeur**:
```
Cliquez sur le bouton "Nouveau" dans l'éditeur
↓
Blank notebook créé avec une cellule SQL
↓
Commencez à éditer
↓
Après 1.5s d'inactivité → Autosave crée le notebook en base
↓
Notebook reçoit un ID unique et persiste
```

**Méthode 2 - Depuis le Catalogue**:
```
Allez au Catalogue
Click le bouton "Notebook"
↓
Notebook créé dans le dossier sélectionné
↓
Un notebook vierge apparaît dans la liste
↓
Cliquez dessus pour ouvrir dans l'éditeur
```

**Résultat**:
- ✅ Notebook créé et immédiatement utilisable
- ✅ Aucune action manuelle de "Sauvegarder"


## 💾 Autosave Automatique

### Comment ça fonctionne

```
Vous modifiez une cellule
        ↓
Détection de changement
        ↓
Attendre 1.5 secondes (debounce)
        ↓
Si vous n'éditez plus:
    - Indicateur passe à "Enregistrement..." (point orange qui pulse)
    - Sauvegarde déclenchée
    - Indicateur passe à "Enregistré" (point vert) pendant 2s
    - Revient à "Modifications enregistrées" (discret)
```

### Indicateurs Visuels

| Indicateur | Signification | Action |
|-----------|-----------|--------|
| 🟠 Enregistrement... | Sauvegarde en cours | Attendez un moment |
| 🟢 Enregistré | Sauvegarde terminée | Vous pouvez naviger |
| ⚪ (gris) | État stable | Tout est à jour |

### Points Importants

- ⏱️ **1.5 secondes de délai**: Évite les sauvegardes trop fréquentes
- 🚫 **Aucun bouton "Sauvegarder"**: Plus besoin de cliquer manuellement
- 📝 **Seul le contenu est sauvegardé**: Les résultats d'exécution ne sont pas persistés
- 🔄 **Synchronisation en temps réel**: Le catalogue voit les changes immédiatement


## 📂 Gestion des Dossiers

### Persister la Localisation du Notebook

Quand vous créez ou modifiez un notebook, son **dossier d'origine est toujours préservé**:

```
Notebook "Analyse Q1" dans dossier "2025/Q1"
    ↓
Vous l'ouvrez dans l'éditeur
    ↓
Vous le modifiez
    ↓
Autosave: dossier reste "2025/Q1"
    ↓
Si vous allez au Catalogue, il est toujours dans "2025/Q1"
```

### Changer le Dossier d'un Notebook

Actuellement, le changement de dossier se fait depuis le **Catalogue** (drag-drop ou menu):

```
Catalogue: Clic droit sur notebook
    ↓
"Déplacer vers..."
    ↓
Sélectionner le nouveau dossier
    ↓
Notebook déplacé, l'éditeur voit le changement
```

**Note**: Le dossier n'est jamais modifié par l'autosave de l'éditeur, seulement le contenu.


## 🛡️ Sécurité et Intégrité des Données

### Ce Qui Est Sauvegardé
- ✅ Code des cellules (SQL, Python, Markdown)
- ✅ Langage de chaque cellule
- ✅ Nom du notebook
- ✅ Dossier du notebook
- ✅ Timestamp `updatedAt`

### Ce Qui N'Est PAS Sauvegardé
- 🚫 Résultats d'exécution (colonnes, données)
- 🚫 Messages d'erreur (temporaires)
- 🚫 État de chaque cellule (running, etc.)

**Pourquoi?** Parce que les résultats sont volatiles et générés à chaque exécution.


## ⚠️ Cas Spéciaux

### Notebook Supprimé Externally
```
Vous travaillez sur "Analyse Temp"
Quelqu'un d'autre le supprime depuis le Catalogue
    ↓
L'éditeur détecte la suppression
    ↓
Votre travail est **automatiquement sauvegardé en dernier**
    ↓
L'éditeur reset à un notebook vierge
```

**Action**: Créez un nouveau notebook ou quittez l'éditeur. Votre travail n'est pas perdu.

### Notebook Renommé Externally
```
Vous travaillez sur "Analyse Q1"
Quelqu'un le renomme en "Analyse Q1 - Final"
    ↓
L'éditeur détecte le changement
    ↓
Titre mis à jour automatiquement
    ↓
Vous pouvez continuer à travailler
```

**Résultat**: Transparent, aucune confusion.

### Changement de Dossier
```
Vous travaillez sur un notebook dans "2025/Q1"
Quelqu'un le déplace vers "Archive/2024"
    ↓
L'éditeur détecte le changement
    ↓
Vous continuez à travailler, le dossier est mis à jour
```

**Résultat**: Transparent aussi.


## 📱 Sur Mobile / Petit Écran

La synchronisation fonctionne exactement pareil:

```
Catalogue → Sélectionner notebook
    ↓
Éditeur charge le notebook
    ↓
Vous éditez (quand possible sur petit écran)
    ↓
Autosave après 1.5s
```

L'expérience est identique peu importe la résolution.


## 🎨 Raccourcis Clavier

Aucun changement dans les raccourcis existants:

- `Ctrl+Entrée`: Exécuter cellule
- `Shift+Entrée`: Exécuter + aller à suivante
- `Alt+Entrée`: Exécuter + insérer nouvelle cellule
- `A`: Insérer au-dessus
- `B`: Insérer en-dessous
- `M`: Markdown
- `Y`: Code

**Nouveauté**: Aucune touche pour "Sauvegarder" (c'est automatique !)


## 🚀 Performance

### Optimisations Appliquées
- ✅ Debounce 1.5s: Évite les requêtes inutiles
- ✅ Comparaison JSON: Détecte seulement les changements réels
- ✅ localStorage: Pas de latence réseau pour activeNotebookId
- ✅ useCallback: Fonctions mémorisées correctement

### Temps de Réponse
- **Clic Catalogue → Éditeur chargé**: ~300ms (quasi-instantané)
- **Modification → Autosave visible**: 1.5s (debounce) + ~100ms (save)
- **Rafraîchir page**: Immédiat (charge depuis localStorage)


## 🐛 Dépannage

### Symptôme: "Mon notebook ne se charge pas"
**Solution**: 
1. Vérifiez que vous cliquez bien sur le notebook dans le Catalogue
2. Vérifiez que le notebook existe (pas supprimé)
3. Rafraîchissez la page (F5)

### Symptôme: "Mes modifications ne sont pas sauvegardées"
**Solution**:
1. Attendez 2-3 secondes après édition
2. Regardez l'indicateur de statut (il devrait être vert "Enregistré")
3. Rafraîchissez et vérifiez que le contenu est toujours là

### Symptôme: "Notebook ouvert en double"
**Solution**: 
Ce ne devrait pas être possible avec la nouvelle architecture. Si ça arrive:
1. Fermez un onglet
2. Reportez le bug

### Symptôme: "Impossible de créer un nouveau notebook"
**Solution**:
1. Vérifiez qu'un projet est sélectionné
2. Vérifiez qu'il y a de l'espace disque
3. Essayez depuis le Catalogue plutôt que l'Éditeur

---

**Questions?** Consultez [NOTEBOOK_SYNC_ARCHITECTURE.md](./NOTEBOOK_SYNC_ARCHITECTURE.md) pour les détails techniques.
