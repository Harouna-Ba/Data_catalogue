# 🚀 Guide de démarrage rapide - PostgreSQL Migration

Complétez les étapes suivantes pour configurer et démarrer la plateforme avec PostgreSQL local.

## ⏳ ÉTAPE 1: Installer PostgreSQL (EN COURS)

Le terminal attend votre mot de passe sudo pour installer PostgreSQL.

**⚠️ IMPORTANT**: Tapez votre mot de passe sudo dans le terminal qui demande `[sudo] Mot de passe de babou :`

```
$ sudo apt update && sudo apt install -y postgresql postgresql-contrib
[sudo] Mot de passe de babou: ← TAPEZ VOTRE MOT DE PASSE ICI
```

Attendez que l'installation se termine. Vous verrez un message comme:
```
Processing triggers for man-db (2.9.4-2ubuntu2.1) ...
```

Quand l'installation sera terminée, continuez avec l'étape 2.

---

## ✅ ÉTAPE 2: Créer la base de données (À FAIRE UNE FOIS POSTGRESQL INSTALLÉ)

Une fois l'installation terminée, exécutez ces commandes dans le même terminal:

```bash
# Vérifier que PostgreSQL est installé
psql --version

# Démarrer le service PostgreSQL
sudo systemctl start postgresql
sudo systemctl enable postgresql

# Créer l'utilisateur babou
sudo -u postgres psql -c "CREATE USER babou WITH PASSWORD 'pass';"

# Créer la base de données
sudo -u postgres psql -c "CREATE DATABASE data_insight_hub OWNER babou;"
sudo -u postgres psql -c "ALTER USER babou CREATEDB;"
sudo -u postgres psql -c "GRANT ALL PRIVILEGES ON DATABASE data_insight_hub TO babou;"

# Exécuter les migrations
PGPASSWORD=pass psql -U babou -h localhost -d data_insight_hub -f supabase/migration_postgresql.sql

# Vérifier les tables créées
PGPASSWORD=pass psql -U babou -h localhost -d data_insight_hub -c "\dt"
```

Vous devriez voir 9 tables listées:
```
                       List of relations
 Schema |          Name          | Type  | Owner  
--------+------------------------+-------+--------
 public | analyses               | table | babou
 public | column_overrides       | table | babou
 public | profiles               | table | babou
 public | project_datasets       | table | babou
 public | projects               | table | babou
 public | sessions               | table | babou
 public | snapshots              | table | babou
 public | user_roles             | table | babou
 public | users                  | table | babou
(9 rows)
```

---

## � Sauvegarde et restauration de la base de données

Un script de sauvegarde PostgreSQL est fourni dans `server/backup-db.sh`, et la restauration dans `server/restore-db.sh`.

### Sauvegarder la base de données

```bash
cd server
bash backup-db.sh
```

Le script génère un fichier compressé dans `server/backups/` comme :

- `data_insight_hub-backup-YYYYMMDD-HHMMSS.dump`

### Restaurer une sauvegarde

```bash
cd server
bash restore-db.sh server/backups/data_insight_hub-backup-YYYYMMDD-HHMMSS.dump
```

Si vous voulez lancer directement depuis la racine du projet :

```bash
npm run backup:db
npm run restore:db -- server/backups/data_insight_hub-backup-YYYYMMDD-HHMMSS.dump
```

---

## �🔐 ÉTAPE 3: Créer un utilisateur admin (OPTIONNEL)

```bash
PGPASSWORD=pass psql -U babou -h localhost -d data_insight_hub
```

Puis tapez ou copiez ces commandes SQL:

```sql
-- Créer un utilisateur admin
INSERT INTO users (email, password_hash) 
VALUES ('admin@example.com', '$2b$10$YQv8Sw7i7DMqLnYsLTdKOesKKYy4xWAVBqA.qiUF9bO65qKJQaDwG')
ON CONFLICT (email) DO NOTHING;

-- Créer le profil
WITH admin_user AS (
  SELECT id FROM users WHERE email = 'admin@example.com'
)
INSERT INTO profiles (user_id, display_name)
SELECT id, 'Administrator' FROM admin_user
WHERE NOT EXISTS (SELECT 1 FROM profiles WHERE user_id = (SELECT id FROM admin_user))
ON CONFLICT (user_id) DO NOTHING;

-- Assigner le rôle admin
WITH admin_user AS (
  SELECT id FROM users WHERE email = 'admin@example.com'
)
INSERT INTO user_roles (user_id, role)
SELECT id, 'admin' FROM admin_user
WHERE NOT EXISTS (SELECT 1 FROM user_roles WHERE user_id = (SELECT id FROM admin_user) AND role = 'admin')
ON CONFLICT (user_id, role) DO NOTHING;

-- Quitter
\q
```

**Identifiants de test:**
- Email: `admin@example.com`
- Password: `admin123`

---

## 📦 ÉTAPE 4: Installer les dépendances

### Frontend (React + Vite)

```bash
cd /home/babou/Téléchargements/data-insight-hub-main
npm install
# ou si vous utilisez bun:
# bun install
```

### Backend (Express + PostgreSQL)

```bash
cd /home/babou/Téléchargements/data-insight-hub-main/server
npm install
```

---

## 🏃 ÉTAPE 5: Démarrer la plateforme

### Terminal 1: Démarrer le Backend (Express API)

```bash
cd /home/babou/Téléchargements/data-insight-hub-main/server
npm start
```

Vous devriez voir:
```
Backend server listening on port 3001
Database: localhost:5432/data_insight_hub
```

### Terminal 2: Démarrer le Frontend (React)

```bash
cd /home/babou/Téléchargements/data-insight-hub-main
npm run dev
```

Vous devriez voir:
```
  VITE v5.x.x  ready in xxx ms

  ➜  Local:   http://localhost:5173/
  ➜  press h to show help
```

---

## 🌐 Ouvrir la plateforme

Ouvrez votre navigateur et allez à: **http://localhost:5173**

Vous pouvez vous connecter avec:
- Email: `admin@example.com`
- Password: `admin123`

---

## 📊 Vérifier la base de données

Pour vérifier le contenu de la base de données à tout moment:

```bash
# Se connecter à PostgreSQL
PGPASSWORD=pass psql -U babou -h localhost -d data_insight_hub

# Commandes utiles
\dt                                    -- Voir toutes les tables
\d users                              -- Voir la structure de la table users
SELECT COUNT(*) FROM users;           -- Compter les utilisateurs
SELECT COUNT(*) FROM profiles;        -- Compter les profils
SELECT * FROM users LIMIT 5;          -- Voir les 5 premiers utilisateurs
\q                                     -- Quitter
```

---

## 🔧 Configuration

Les fichiers de configuration sont:

- **`.env`** - Variables d'environnement principales
- **`.env.local`** - Surchargement local (développement)
- **`server/.env`** (à créer si nécessaire)

```env
# .env.local
DB_USER=babou
DB_PASSWORD=pass
DB_HOST=localhost
DB_PORT=5432
DB_NAME=data_insight_hub
REACT_APP_API_URL=http://localhost:3001
JWT_SECRET=dev-secret-key-change-in-production
PORT=3001
```

---

## 🆘 Dépannage

### ❌ "psql: command not found"
```bash
# Installer le client PostgreSQL
sudo apt install postgresql-client-common postgresql-client
```

### ❌ "FATAL: database "data_insight_hub" does not exist"
Assurez-vous que les migrations ont été exécutées:
```bash
PGPASSWORD=pass psql -U babou -h localhost -c "SELECT datname FROM pg_database WHERE datname='data_insight_hub';"
```

### ❌ "Connection refused" (Backend ne se connecte pas)
Vérifiez que PostgreSQL est en cours d'exécution:
```bash
pg_isready -h localhost
# Devrait afficher: accepting connections
```

Si ne pas actif, démarrez-le:
```bash
sudo systemctl start postgresql
```

### ❌ "Token invalide" (Frontend)
Le token JWT a expiré. Reconnectez-vous.

---

## 📝 Notes importantes

1. **PostgreSQL doit être en cours d'exécution** pour que tout fonctionne
2. **Le backend doit être actif** avant d'utiliser le frontend
3. **Changez le JWT_SECRET en production!**
4. **Les données sont locales** sur votre machine (pas de cloud)

---

## 📚 Ressources

- [Documentation PostgreSQL Migration](./POSTGRESQL_MIGRATION.md)
- [Migration SQL](./supabase/migration_postgresql.sql)
- [Backend API](./server/api.js)
- [Frontend Client](./src/integrations/postgresql/client.ts)

---

## ✨ C'est prêt!

Une fois tous les services démarrés, vous avez une plateforme Data Insight Hub entièrement fonctionnelle avec PostgreSQL local!

**Prochaines étapes:**
- Créer des projets
- Uploader des données
- Créer des analyses SQL
- Explorer les capacités BI

Amusez-vous! 🎉
