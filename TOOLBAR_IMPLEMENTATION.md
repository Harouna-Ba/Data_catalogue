# Implémentation Barre d'Outils (Toolbar)

## Vue d'ensemble

Une barre d'outils complète avec menus déroulants (Fichier/Accueil/Insertion/Données), sélection de police/taille, styles texte (Gras/Italique/Souligné), sélecteur de couleur, recherche non-destructive, gestion des vues enregistrées et export Excel a été implémentée en React.

## Fichiers modifiés/créés

### Nouveaux fichiers
- **[src/components/TopMenu.tsx](src/components/TopMenu.tsx)** — Composant React principal pour la barre d'outils avec:
  - Menus déroulants (Fichier, Accueil, Insertion, Données)
  - Contrôles d'édition (police, taille, gras, italique, souligné)
  - Sélecteur de couleur (4 couleurs: noir, rouge, jaune, vert)
  - Recherche avec mise en surbrillance (préserve HTML)
  - Sélecteur de vue (Excel/Grille)
  - Sauvegarde/gestion des vues via localStorage
  - Export Excel

- **[src/pages/ToolbarDev.tsx](src/pages/ToolbarDev.tsx)** — Page de développement pour tester la barre d'outils sans authentification

### Fichiers modifiés
- **[src/components/AppLayout.tsx](src/components/AppLayout.tsx)** — Intégration de `TopMenu` dans le header
- **[src/App.tsx](src/App.tsx)** — Ajout de la route `/toolbar-dev` pour les tests

## Fonctionnalités par menu

### Menu Fichier
- **Nouveau** — Vide la zone d'édition
- **Ouvrir** — Importe un fichier .txt ou .html
- **Exporter en Excel** — Télécharge les données en `.xlsx`
- **Exporter en HTML** — Télécharge le contenu en `.html`

### Menu Accueil
- **Coller** — Colle depuis le presse-papiers
- **Supprimer** — Efface le contenu sélectionné
- **Sélectionner tout** — Sélectionne tout le contenu
- **Effacer le format** — Retire tous les styles appliqués

### Menu Insertion
- **Insérer une image** — Ajoute une image via URL
- **Insérer un tableau** — Insère un tableau 3×3 éditable
- **Insérer un lien** — Ajoute un lien hypertexte avec texte personnalisé

### Menu Données
- **Trier A→Z** — Trie le contenu alphabétiquement
- **Trier Z→A** — Trie en ordre inverse
- **Dupliquer le contenu** — Crée une copie de la zone d'édition
- **Supprimer les doublons** — Élimine les lignes en double

## Contrôles d'édition

- **Sélection de police** — Arial, Calibri, Times New Roman
- **Sélection de taille** — 11, 12, 14, 16 pt
- **Boutons B/I/U** — Gras, Italique, Souligné (utilise `execCommand`)
- **Sélecteurs de couleur** — 4 couleurs cliquables pour colorer le texte sélectionné
- **Recherche** — Met en surbrillance les correspondances sans casser le HTML (utilise `TreeWalker`)
- **Sélecteur de vue** — Excel ou Grille
- **Enregistrer la vue** — Sauvegarde l'état courant en localStorage avec timestamp
- **Vues enregistrées** — Liste déroulante des vues sauvegardées avec possibilité de charger/supprimer
- **Exporter Excel** — Exporte les données en format `.xlsx` via `xlsx` (déjà inclus dans `package.json`)

## Implémentation technique

### Fonctions utilitaires (TopMenu.tsx)

```typescript
execCmd(command, value?)          // Exécute une commande d'édition (fallback avec gestion d'erreur)
getEditable()                      // Localise la zone éditable (#dev-sheet prioritaire)
clearMarks(el)                     // Nettoie les balises <mark> d'une recherche précédente
highlightPreserveHtml(el, q)      // Met en surbrillance sans détruire le HTML (TreeWalker)
wrapSelection(tag, style?)        // Enveloppe le texte sélectionné dans une balise
```

### Gestion d'état

```typescript
search              // Texte de recherche courant
saved              // Tableau des vues enregistrées (nom, date, contenu, vue)
view               // Vue sélectionnée (Excel/Grille)
menus              // Objet contenant l'état d'ouverture de chaque menu
```

### localStorage

- **Clé** : `app_saved_views`
- **Stockage** : Liste d'objets avec `{ name, date, content, view }`
- **Persistance** : Vues sauvegardées survivent aux rechargements de page

## Étapes pour tester localement

### 1. Démarrer le serveur de développement
```bash
cd /home/babou/Téléchargements/version11
npm install  # (si pas déjà fait)
npm run dev
```

Le serveur se lance sur `http://localhost:8081/`

### 2. Accéder à la page de test
Ouvrez: **http://localhost:8081/toolbar-dev**

### 3. Tester les fonctionnalités

#### Édition de texte
1. Cliquez dans la zone grise en bas (zone éditable)
2. Tapez du texte
3. Sélectionnez du texte avec la souris
4. Testez les boutons B/I/U pour appliquer des styles

#### Menu Fichier
1. Cliquez **Fichier** → **Nouveau** pour vider la zone
2. Cliquez **Fichier** → **Ouvrir** pour importer un fichier
3. Cliquez **Fichier** → **Exporter en Excel** pour télécharger `.xlsx`
4. Cliquez **Fichier** → **Exporter en HTML** pour télécharger `.html`

#### Menu Insertion
1. Cliquez **Insertion** → **Insérer un tableau** pour ajouter une table 3×3
2. Cliquez **Insertion** → **Insérer une image** et entrez une URL d'image
3. Cliquez **Insertion** → **Insérer un lien** et entrez URL + texte

#### Menu Données
1. Tapez plusieurs lignes (une par ligne)
2. Cliquez **Données** → **Trier A→Z** pour trier alphabétiquement
3. Cliquez **Données** → **Supprimer les doublons** pour nettoyer

#### Recherche
1. Tapez du texte dans la zone
2. Utilisez le champ **Recherche...** pour mettre en surbrillance les correspondances
3. Verifiez que le HTML est préservé (la surbrillance persiste même après effacement)

#### Sauvegarde des vues
1. Cliquez **Enregistrer la vue** et entrez un nom
2. Cliquez **Vues enregistrées ▾** pour ouvrir la liste
3. Cliquez sur une vue pour la charger
4. Cliquez **✕** pour supprimer une vue

#### Couleurs
1. Sélectionnez du texte
2. Cliquez sur une couleur (carrés colorés: noir, rouge, jaune, vert)
3. Observez que le texte sélectionné change de couleur

#### Police et taille
1. Sélectionnez du texte
2. Changez la police ou la taille dans les dropdowns
3. Observez le changement en temps réel

## Points clés de conception

1. **Pas d'avertissement React** — La zone éditable est initialisée via `ref` et `useEffect` pour éviter l'avertissement `contentEditable`

2. **Recherche non-destructive** — Utilise `TreeWalker` et `createDocumentFragment` pour préserver la structure HTML lors de la mise en surbrillance

3. **Menus fermés automatiquement** — Après une action, les menus se ferment via `closeAllMenus()`

4. **Sélection robuste** — `wrapSelection` utilise la DOM API pour envelopper le texte sélectionné plutôt que `execCommand("formatBlock")`

5. **localStorage persistant** — Les vues restent disponibles entre les sessions

6. **Export flexible** — Support Excel via `xlsx` (déjà dans dépendances) et HTML via données URI

## Limitations connues

1. **execCommand déprécié** — `document.execCommand` est une API obsolète mais toujours fonctionnelle. Pour une solution plus robuste à long terme, considérez `Draft.js`, `Slate`, ou `TipTap`

2. **Recherche simple** — La mise en surbrillance ne fonctionne que pour le texte brut, pas les attributs HTML

3. **Export Excel basique** — Découpe simplement par `\n` et `,/;/\t`, sans gestion des structures complexes

4. **Pas d'undo/redo** — Les opérations d'édition ne bénéficient pas d'un historique

## Prochaines améliorations possibles

- [ ] Ajouter un vrai éditeur WYSIWYG (TipTap, Slate, Draft.js)
- [ ] Implémenter undo/redo via `History API`
- [ ] Améliorer la détection de colonnes pour Excel (regex, heuristique)
- [ ] Ajouter des templates de document (lettre, CV, etc.)
- [ ] Coloration syntaxique pour le code
- [ ] Collaboration temps réel (WebSocket, CRDTs)

## Questions fréquemment posées

**Q: Pourquoi pas TipTap/Draft.js dès le départ ?**
R: Pour rapidité et légèreté. Ces libraires ajoutent ~100KB. Pour un prototype, `contentEditable` suffit.

**Q: Où les vues sont-elles stockées ?**
R: En localStorage du navigateur (clé `app_saved_views`). Non-synchronisé entre appareils.

**Q: Les données sont-elles servies en HTTPS ?**
R: Localement en dev (HTTP), mais la barre fonctionne sur HTTP et HTTPS.

**Q: Comment intégrer ça dans le reste de l'app ?**
R: La route `/toolbar-dev` est juste pour la démo. Importez `TopMenu` dans vos pages existantes :
```tsx
import TopMenu from "@/components/TopMenu";
// Dans votre composant:
<TopMenu />
```

## Support et debugging

Erreurs courantes et solutions :

| Erreur | Cause | Solution |
|--------|-------|----------|
| `React is not defined` | Import manquant | `import React from "react"` |
| Les menus ne s'ouvrent pas | État non-réactif | Vérifiez `setMenus` est appelé |
| Export Excel vide | Pas de sélection | Tapez d'abord du contenu dans la zone |
| Couleur ne s'applique pas | Pas de sélection | Sélectionnez du texte avant de cliquer |
| Recherche casse la mise en forme | HTML complexe | Utilisez une mise en surbrillance différente pour les éléments imbriqués |

## Fichiers historiques

- `src/components/TopMenu_old.tsx` — Version précédente sans menus déroulants (sauvegarde pour référence)

---

**Date d'implémentation** : 2026-06-12  
**Version** : 1.0  
**Statut** : ✅ Complet et fonctionnel
