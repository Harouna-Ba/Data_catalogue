# Migration PostgreSQL - Data Insight Hub

Guide complet pour migrer de Supabase à PostgreSQL local.

## 🎯 Vue d'ensemble

Ce projet a été migré de **Supabase** vers **PostgreSQL local** avec authentification personnalisée. Cela vous permet de développer et tester la plateforme entièrement sur votre machine locale.

## 📋 Prérequis

- PostgreSQL 12+ (installé et en cours d'exécution)
- Node.js 16+ et npm/bun
- Bash (pour les scripts de configuration)

## 🚀 Installation rapide

### Option 1: Script automatisé (recommandé)

```bash
chmod +x setup-postgres.sh
./setup-postgres.sh
```

Ce script va:
1. Installer PostgreSQL s'il n'est pas présent
2. Créer l'utilisateur `babou` avec le mot de passe `pass`
3. Créer la base de données `data_insight_hub`
4. Exécuter toutes les migrations SQL

### Option 2: Installation manuelle

#### 1. Installer PostgreSQL

**Sur Ubuntu/Debian:**
```bash
sudo apt update
sudo apt install -y postgresql postgresql-contrib
sudo systemctl start postgresql
sudo systemctl enable postgresql
```

**Sur macOS (avec Homebrew):**
```bash
brew install postgresql
brew services start postgresql
```

#### 2. Créer l'utilisateur et la base de données

```bash
# Se connecter à PostgreSQL
sudo -u postgres psql

# Créer l'utilisateur
CREATE USER babou WITH PASSWORD 'pass';
ALTER USER babou CREATEDB;

# Créer la base de données
CREATE DATABASE data_insight_hub OWNER babou;

# Accorder les privilèges
GRANT ALL PRIVILEGES ON DATABASE data_insight_hub TO babou;

# Quitter
\q
```

#### 3. Exécuter les migrations

```bash
PGPASSWORD=pass psql -U babou -h localhost -d data_insight_hub -f supabase/migration_postgresql.sql
```

#### 4. Vérifier les tables créées

```bash
PGPASSWORD=pass psql -U babou -h localhost -d data_insight_hub -c "\dt"
```

Vous devriez voir:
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

## 🔑 Créer un utilisateur admin

```bash
PGPASSWORD=pass psql -U babou -h localhost -d data_insight_hub
```

Puis exécuter:

```sql
-- Créer un utilisateur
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
```

**Identifiants de test:**
- Email: `admin@example.com`
- Password: `admin123`

## 🏃 Démarrer la plateforme

### Terminal 1: Backend API

```bash
cd /home/babou/Téléchargements/data-insight-hub-main
npm install  # ou bun install
node server/api.js
```

Vous devriez voir:
```
Backend server listening on port 3001
Database: localhost:5432/data_insight_hub
```

### Terminal 2: Frontend

```bash
cd /home/babou/Téléchargements/data-insight-hub-main
npm run dev  # ou bun run dev
```

Ouvrez: `http://localhost:5173`

## 🔧 Configuration

### Variables d'environnement (.env)

```env
# PostgreSQL
REACT_APP_DB_USER=babou
REACT_APP_DB_PASSWORD=pass
REACT_APP_DB_HOST=localhost
REACT_APP_DB_PORT=5432
REACT_APP_DB_NAME=data_insight_hub

# Backend
REACT_APP_API_URL=http://localhost:3001
PORT=3001

# JWT (Sécurité)
JWT_SECRET=your-secret-key-change-in-production
```

## 📦 Structure des fichiers créés

```
├── supabase/
│   └── migration_postgresql.sql    # Migration SQL complète
├── server/
│   └── api.js                      # Backend Express.js
├── src/
│   ├── integrations/
│   │   ├── postgresql/
│   │   │   ├── client.ts          # Client DB pour frontend
│   │   │   └── auth.ts            # Service d'authentification
│   │   └── supabase/
│   │       └── client.ts          # (Ancien, à remplacer)
│   └── lib/
│       └── postgresql.ts           # Config PostgreSQL
├── .env                            # Variables d'environnement
├── .env.local                      # (Développement local)
└── setup-postgres.sh              # Script d'installation
```

## 🔄 Migration depuis Supabase

### Code à remplacer:

**Ancien (Supabase):**
```typescript
import { supabase } from "@/integrations/supabase/client";

const { data } = await supabase.from("profiles").select("*");
```

**Nouveau (PostgreSQL):**
```typescript
import pgClient from "@/integrations/postgresql/client";

const { rows } = await pgClient.getProfile(userId);
```

### Fichiers à mettre à jour:

Les fichiers suivants importent actuellement Supabase et doivent être migré vers PostgreSQL:

```
- src/pages/Profile.tsx
- src/hooks/useAuth.ts
- src/components/ThemeLoader.tsx
- src/hooks/useSupabaseAnalyses.ts
- src/pages/Auth.tsx
- src/pages/ResetPassword.tsx
- src/pages/Pipelines.tsx
- src/components/pipeline/StepConfigurator.tsx
- src/components/pipeline/CredentialsManager.tsx
```

## 🐛 Dépannage

### Erreur: "psql: command not found"
```bash
# Installer PostgreSQL client
sudo apt install postgresql-client-common postgresql-client
```

### Erreur: "FATAL: Ident authentication failed"
Assurez-vous que le mot de passe est correct dans les commandes psql:
```bash
PGPASSWORD=pass psql -U babou -h localhost -d data_insight_hub
```

### Erreur: "Database does not exist"
Vérifiez que la migration a été exécutée correctement:
```bash
PGPASSWORD=pass psql -U babou -h localhost -c "SELECT datname FROM pg_database WHERE datname='data_insight_hub';"
```

### Le backend ne se connecte pas à la BD
Vérifiez les variables d'environnement dans `.env.local`:
```bash
cat .env.local | grep DB_
```

## 📊 Vérification de la base de données

Connectez-vous directement à PostgreSQL:

```bash
PGPASSWORD=pass psql -U babou -h localhost -d data_insight_hub
```

Commandes utiles:

```sql
-- Voir toutes les tables
\dt

-- Voir la structure d'une table
\d users

-- Compter les lignes
SELECT COUNT(*) FROM users;
SELECT COUNT(*) FROM profiles;
SELECT COUNT(*) FROM analyses;

-- Quitter
\q
```

## 🔐 Sécurité

> ⚠️ **IMPORTANT**: Les informations d'identification de ce guide sont pour le développement local uniquement!

Pour la production, changez:
1. Le mot de passe de l'utilisateur PostgreSQL
2. Le secret JWT (`JWT_SECRET`)
3. Le mot de passe admin par défaut

```bash
# Générer un JWT secret sécurisé
openssl rand -base64 32
```

## 📝 Notes

- Les triggers `updated_at` sont maintenant gérés au niveau PostgreSQL
- L'authentification ne dépend plus de Supabase (gestion locale avec JWT)
- Toutes les données sont stockées localement sur votre machine
- Le backend Node.js gère l'accès à la base de données

## 🤝 Support

Si vous rencontrez des problèmes:

1. Vérifiez que PostgreSQL est en cours d'exécution: `pg_isready -h localhost`
2. Vérifiez les logs du backend: regardez les messages de `node server/api.js`
3. Vérifiez les logs du frontend: ouvrez la console navigateur
4. Vérifiez la connexion BD: `PGPASSWORD=pass psql -U babou -h localhost -d data_insight_hub -c "SELECT 1;"`

---

**Version**: 1.0  
**Date**: Mai 2026  
**État**: ✅ PostgreSQL local configuré et prêt à l'emploi
