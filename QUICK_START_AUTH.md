# 🎯 PROCÉDURE COMPLÈTE - Faire fonctionner l'authentification

**Durée estimée: 10 minutes**

## ✅ Checklist Avant de Commencer

- [ ] PostgreSQL est installé et lancé: `psql --version`
- [ ] Node.js v16+ est installé: `node --version`
- [ ] Base de données `data_insight_hub` existe: `psql -l | grep data_insight_hub`

---

## 🔧 ÉTAPE 1: Initialiser la Base de Données (2 min)

### Option A: Script Automatique

```bash
# Rendre le script exécutable
chmod +x server/init-database.sh 2>/dev/null || true

# Exécuter
cd server
psql -U babou -d data_insight_hub -f init-database.sql
cd ..

# Vérifier
psql -U babou -d data_insight_hub -c "\dt"
```

**Résultat attendu:**
```
         List of relations
 Schema |    Name    | Type  | Owner
--------+------------+-------+-------
 public | profiles   | table | babou
 public | user_roles | table | babou
 public | users      | table | babou
(3 rows)
```

### Option B: Manuel (SQL)

```bash
# Ouvrir PostgreSQL
psql -U babou -d data_insight_hub

# Copier-coller TOUS ces commandes:
```

```sql
-- Créer les tables
CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email VARCHAR(255) UNIQUE NOT NULL,
  password_hash VARCHAR(255),
  google_id VARCHAR(255) UNIQUE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  display_name VARCHAR(255),
  avatar_url VARCHAR(500),
  bio TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS user_roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role VARCHAR(50) NOT NULL DEFAULT 'user',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(user_id, role)
);

-- Créer les indices
CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
CREATE INDEX IF NOT EXISTS idx_users_google_id ON users(google_id);
CREATE INDEX IF NOT EXISTS idx_profiles_user_id ON profiles(user_id);
CREATE INDEX IF NOT EXISTS idx_user_roles_user_id ON user_roles(user_id);

-- Insérer un test user
INSERT INTO users (email, password_hash) 
VALUES ('test@example.com', '$2b$10$8gQ/3DhTQBgLVgk4lEV.mOqljx.2D2A5fPL3pqAyXvQPRkCe0uVcG')
ON CONFLICT (email) DO NOTHING;

DO $$
DECLARE
  user_id UUID;
BEGIN
  SELECT id INTO user_id FROM users WHERE email = 'test@example.com';
  IF user_id IS NOT NULL THEN
    INSERT INTO profiles (user_id, display_name)
    VALUES (user_id, 'Test User')
    ON CONFLICT (user_id) DO NOTHING;
    
    INSERT INTO user_roles (user_id, role)
    VALUES (user_id, 'user')
    ON CONFLICT (user_id, role) DO NOTHING;
  END IF;
END $$;

-- Vérifier
SELECT * FROM users;
```

```
\q  (pour quitter)
```

---

## ⚙️ ÉTAPE 2: Configuration Backend (1 min)

### Vérifier/Créer server/.env

```bash
cat server/.env
```

**Contenu requis:**

```env
DB_USER=babou
DB_PASSWORD=pass
DB_HOST=localhost
DB_PORT=5432
DB_NAME=data_insight_hub
JWT_SECRET=dev-secret-key-change-in-production
PORT=3001
FRONTEND_URL=http://localhost:8080

# Google OAuth (optionnel - laisser vide)
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
```

Si le fichier n'existe pas:

```bash
cat > server/.env << 'EOF'
DB_USER=babou
DB_PASSWORD=pass
DB_HOST=localhost
DB_PORT=5432
DB_NAME=data_insight_hub
JWT_SECRET=dev-secret-key-change-in-production
PORT=3001
FRONTEND_URL=http://localhost:8080

GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
EOF
```

---

## 🚀 ÉTAPE 3: Démarrer Backend API (2 min)

### Option A: Utiliser le script

```bash
chmod +x start-backend.sh
./start-backend.sh
```

### Option B: Manuel

```bash
cd server
npm install
node api.js
```

**✅ Vous devriez voir:**

```
Server running on http://localhost:3001
```

✅ **NE PAS FERMER CE TERMINAL** - le garder ouvert

---

## 🎨 ÉTAPE 4: Démarrer Frontend (2 min)

### Ouvrir un NOUVEAU terminal et:

```bash
npm run dev
```

**✅ Vous devriez voir:**

```
  VITE v5.x ready in XXX ms

  ➜  Local:   http://localhost:8080/
```

✅ **Navigateur devrait ouvrir automatiquement**

---

## 🧪 ÉTAPE 5: Tester l'Authentification (3 min)

### Test 1: Voir la page de connexion

1. Ouvrir http://localhost:8080
2. Cliquer sur "Connexion" (coin haut droit)
3. Atterrir sur la page Auth

✅ **Pas d'erreur JavaScript**

### Test 2: Créer un compte

1. Onglet "Créer un compte"
2. Remplir:
   ```
   Nom affiché: Jean Test
   Email: jean@test.com
   Mot de passe: password123
   ```
3. Cliquer "Créer mon compte"

✅ **Message: "Compte créé - Connectez-vous"**

### Test 3: Se connecter

1. Onglet "Connexion"
2. Remplir:
   ```
   Email: jean@test.com
   Mot de passe: password123
   ```
3. Cliquer "Se connecter"

✅ **Redirigé vers /dashboard**
✅ **Vous êtes loggé!**

### Test 4: Test user pré-créé

```
Email: test@example.com
Mot de passe: password123
```

(mot de passe: `testpassword123` - adaptez selon votre init-database.sql)

---

## 🔍 VÉRIFIER QUE ÇA FONCTIONNE

### Vérifier le token dans le navigateur

```javascript
// Ouvrir Console (F12) et:
console.log(localStorage.getItem('session_token'));
```

✅ **Devrait afficher un JWT long:**

```
eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpZCI6ImQzMzEwYWE2LTgwMzYtNGVhYi1hMDhkLWI5YmI0ZjkwZDI4YSIsImVtYWlsIjoiamVhbkB0ZXN0LmNvbSIsImlhdCI6MTcxNjExNDQwMCwiZXhwIjoxNzE2NzE5MjAwfQ...
```

### Vérifier dans PostgreSQL

```bash
psql -U babou -d data_insight_hub
SELECT * FROM users;
SELECT * FROM profiles;
SELECT * FROM user_roles;
```

✅ **Devrait voir vos utilisateurs créés**

### Vérifier l'API Backend

```bash
curl http://localhost:3001/api/auth/google/status
```

✅ **Devrait retourner:**

```json
{
  "enabled": false,
  "message": "Google OAuth is not configured. Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in .env."
}
```

---

## 🎉 SUCCÈS!

Si vous êtes arrivé ici, l'authentification fonctionne ! ✅

**Ce qui marche maintenant:**
- ✅ Créer un compte avec email/password
- ✅ Se connecter avec email/password
- ✅ Token JWT stocké localement
- ✅ Rédirection après connexion
- ✅ Session persiste au refresh
- ✅ Inscription dans PostgreSQL

---

## 🔧 AJOUTER Google OAuth (OPTIONNEL)

Si vous voulez ajouter Google Sign-In plus tard, voir [AUTHENTICATION_SETUP.md](./AUTHENTICATION_SETUP.md#-configuration-google-oauth-optionnel)

---

## 🛑 TROUBLESHOOTING

### ❌ "Backend not available"

```
Solution:
1. Vérifier que `node api.js` est lancé dans un terminal
2. Vérifier que le port 3001 n'est pas bloqué
3. Vérifier VITE_API_URL dans .env.local
```

### ❌ "Relation users does not exist"

```
Solution:
1. Exécuter: psql -U babou -d data_insight_hub -f server/init-database.sql
2. Vérifier: psql -U babou -d data_insight_hub -c "\dt"
```

### ❌ "ECONNREFUSED postgresql"

```
Solution:
1. Vérifier que PostgreSQL est lancé
2. Vérifier les credentials dans server/.env
3. Tester: psql -U babou -h localhost -d data_insight_hub
```

### ❌ "Token invalid"

```
Solution:
1. Vider localStorage: localStorage.clear()
2. Rafraîchir la page
3. Se reconnecter
```

---

## 📚 Fichiers Important

```
.env.local                    ← Config frontend
server/.env                   ← Config backend
server/init-database.sql      ← Schéma BDD
server/api.js                 ← API Express
src/pages/Auth.tsx            ← Composant connexion
src/hooks/useAuth.ts          ← Hook auth React
src/integrations/postgresql/  ← Service auth
```

---

**Prêt ? Commencez par l'ÉTAPE 1 !** 🚀

Questions ? Consultez [AUTHENTICATION_SETUP.md](./AUTHENTICATION_SETUP.md)
