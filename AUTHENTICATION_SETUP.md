# 🔐 Guide Complet - Authentification Data-Insight-Hub

## 🚀 DÉMARRAGE RAPIDE (5 minutes)

### Étape 1: Initialiser la Base de Données

```bash
# Ouvrir PostgreSQL
psql -U babou -d data_insight_hub

# Copier-coller le contenu de server/init-database.sql et exécuter
\i server/init-database.sql

# Vérifier que les tables sont créées
\dt users;
\dt profiles;
\dt user_roles;
```

### Étape 2: Lancer le Backend API

```bash
cd server
npm install
node api.js
```

Vous devriez voir:
```
Server running on http://localhost:3001
```

### Étape 3: Lancer le Frontend

```bash
# Dans un autre terminal
npm run dev
```

Vous devriez voir:
```
  VITE v5.x ready in XXX ms

  ➜  Local:   http://localhost:8080/
```

### Étape 4: Tester l'Authentification

1. Ouvrir http://localhost:8080
2. Cliquer sur "Connexion"
3. Choisir "Créer un compte"
4. Entrer:
   - Email: `test@example.com` (ou autre)
   - Mot de passe: `password123` (min 8 caractères)
5. Cliquer "Créer mon compte"
6. Retour à "Connexion" et se connecter avec mêmes identifiants

✅ Vous êtes connecté !

---

## 📊 Architecture d'Authentification

```
┌─────────────────┐
│   Frontend      │ (React + Vite)
│  - Auth.tsx     │
│  - useAuth.ts   │
└────────┬────────┘
         │
    HTTP │ /api/auth/*
         │
┌────────▼────────┐
│  Backend API    │ (Node.js + Express)
│  - server/api.js│
│  - PostgreSQL   │
└────────┬────────┘
         │
┌────────▼──────────┐
│   PostgreSQL      │
│  - users table    │
│  - profiles table │
│  - user_roles     │
└───────────────────┘
```

---

## 🔑 Routes d'Authentification

### Email/Password

```
POST /api/auth/signup
Body: { email, password }
Response: { token, user: { id, email } }
```

```
POST /api/auth/signin
Body: { email, password }
Response: { token, user: { id, email } }
```

```
POST /api/auth/refresh
Headers: Authorization: Bearer <token>
Response: { token }
```

```
POST /api/auth/update-password
Headers: Authorization: Bearer <token>
Body: { password }
Response: { ok: true }
```

### Google OAuth

```
GET /api/auth/google/status
Response: { enabled: bool, message: string }
```

```
GET /api/auth/google?redirect=/dashboard
→ Redirige vers Google
```

```
GET /api/auth/google/callback?code=...&state=...
→ Crée/trouve utilisateur, redirige avec token
```

---

## 🔧 Configuration Google OAuth (OPTIONNEL)

Si vous voulez activer Google Sign-In:

### 1. Créer une Application Google

```
1. Aller sur: https://console.cloud.google.com
2. Créer un nouveau projet
3. Activer "Google+ API"
4. Créer des "OAuth 2.0 Client IDs" (type: Web application)
5. Ajouter les URIs autorisées:
   - http://localhost:8080
   - http://localhost:3001
   - http://localhost:3001/api/auth/google/callback
```

### 2. Copier les Credentials

```
Client ID: xxxxx.apps.googleusercontent.com
Client Secret: xxxxx
```

### 3. Ajouter à server/.env

```env
GOOGLE_CLIENT_ID=xxxxx.apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=xxxxx
```

### 4. Redémarrer le backend

```bash
node api.js
```

✅ Le bouton "Continuer avec Google" sera activé !

---

## 🗄️ Schéma Base de Données

### Table: users

```sql
id          UUID PRIMARY KEY
email       VARCHAR(255) UNIQUE NOT NULL
password_hash VARCHAR(255)          -- NULL si OAuth
google_id   VARCHAR(255) UNIQUE     -- NULL si email/password
created_at  TIMESTAMP
updated_at  TIMESTAMP
```

### Table: profiles

```sql
id          UUID PRIMARY KEY
user_id     UUID UNIQUE FK users(id)
display_name VARCHAR(255)
avatar_url  VARCHAR(500)
bio         TEXT
created_at  TIMESTAMP
updated_at  TIMESTAMP
```

### Table: user_roles

```sql
id          UUID PRIMARY KEY
user_id     UUID FK users(id)
role        VARCHAR(50)   -- 'user', 'admin', etc.
permissions JSONB         -- Permissions additionnelles
created_at  TIMESTAMP
```

---

## 🧪 Test Utilisateurs

### Compte de Test (pré-créé)

```
Email: test@example.com
Mot de passe: testpassword123
```

Supprimez cette ligne du fichier `server/init-database.sql` après test:

```sql
INSERT INTO users (email, password_hash) 
VALUES ('test@example.com', '$2b$10$...');
```

---

## 🐛 Dépannage

### "Backend non disponible"

```
Erreur: fetch failed / Network error

Solution:
1. Vérifier que le backend est lancé: node server/api.js
2. Vérifier que le port 3001 est libre: lsof -i :3001
3. Vérifier VITE_API_URL dans .env.local
```

### "Email déjà utilisé"

```
Erreur: Cet email est déjà utilisé

Solution:
1. Utiliser un email différent
2. Supprimer l'utilisateur de la base de données:
   DELETE FROM users WHERE email = 'ancien@email.com';
```

### "Mot de passe incorrect"

```
Erreur: Email ou mot de passe incorrect

Solution:
1. Vérifier CAPS LOCK
2. Réinitialiser via SQL (dev only):
   UPDATE users SET password_hash = '$2b$10$8gQ/3DhTQBgLVgk4lEV.mOqljx.2D2A5fPL3pqAyXvQPRkCe0uVcG' 
   WHERE email = 'votre@email.com';
```

### "Table n'existe pas"

```
Erreur: relation "users" does not exist

Solution:
1. Exécuter init-database.sql:
   psql -U babou -d data_insight_hub -f server/init-database.sql
2. Vérifier que PostgreSQL est lancé: psql -U babou
```

### "Google OAuth non configuré"

```
Message: Google OAuth n'est pas configuré

Solution:
1. Si vous n'en avez pas besoin: ignorer ce message
2. Si vous le voulez: suivre la section "Configuration Google OAuth"
```

---

## 🔒 Sécurité en Production

### ⚠️ À CHANGER AVANT LE DÉPLOIEMENT

1. **JWT Secret**
   ```env
   # AVANT (dev)
   JWT_SECRET=dev-secret-key-change-in-production
   
   # APRÈS (production)
   JWT_SECRET=$(openssl rand -base64 32)
   ```

2. **Mot de passe PostgreSQL**
   ```env
   DB_PASSWORD=pass  # ❌ DANGEREUX
   ```
   Changer en mot de passe fort!

3. **CORS**
   ```javascript
   // AVANT (localhost)
   cors({ origin: 'http://localhost:8080' })
   
   // APRÈS (production)
   cors({ origin: 'https://votre-domaine.com' })
   ```

4. **HTTPS**
   - Activer SSL/TLS sur le serveur
   - Ajouter `secure: true` sur les cookies

5. **Rate Limiting**
   ```bash
   npm install express-rate-limit
   ```

6. **Validation Email**
   - Implémenter confirmation par email
   - Vérifier unicité

---

## 📋 Checklist de Déploiement

- [ ] Base de données initialisée
- [ ] JWT_SECRET changé
- [ ] DB_PASSWORD changé
- [ ] Google OAuth configuré (ou désactivé)
- [ ] CORS configuré pour votre domaine
- [ ] HTTPS activé
- [ ] Rate limiting activé
- [ ] Logs centralisés
- [ ] Monitoring en place
- [ ] Backup automatique PostgreSQL

---

## 📚 Architecture Complète

```
data-insight-hub/
├── server/
│   ├── api.js .................. Backend Express
│   ├── init-database.sql ....... Schéma base de données
│   ├── package.json
│   ├── .env .................... Config locale
│   └── node_modules/
│
├── src/
│   ├── pages/
│   │   └── Auth.tsx ............ Page d'authentification
│   ├── hooks/
│   │   └── useAuth.ts .......... Hook auth React
│   ├── integrations/
│   │   └── postgresql/
│   │       ├── auth.ts ........ Service auth frontend
│   │       └── client.ts ...... PostgreSQL client
│   └── context/
│       └── AppContext.tsx ...... État global app
│
├── .env.local .................. Config frontend
└── vite.config.ts .............. Config Vite
```

---

## 🎯 Points Clés à Retenir

✅ **Backend API DOIT être lancé** pour l'authentification fonctionner
✅ **Tables PostgreSQL DOIVENT exister** - exécuter init-database.sql
✅ **Token JWT stocké en localStorage** - survit aux rafraîchissements
✅ **Google OAuth est OPTIONNEL** - marche avec email/password seul
✅ **Les mots de passe sont hashés avec bcrypt** - sécurisés
✅ **JWT expire en 7 jours** - refresh token disponible

---

## 📞 Support

Pour des problèmes:

1. Vérifier les logs du backend: `node api.js` (regarde console)
2. Vérifier les logs du frontend: F12 → Console
3. Vérifier PostgreSQL: `psql -U babou -d data_insight_hub`
4. Vérifier connectivité: `curl http://localhost:3001/api/auth/google/status`

---

**Generé**: 19 Mai 2026
**Version**: 1.0
**Status**: ✅ Prêt pour production (avec les changements de sécurité)
