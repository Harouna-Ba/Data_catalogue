-- PostgreSQL Migration - Data Insight Hub
-- Compatible avec PostgreSQL standard (sans Supabase)
-- Exécuter: psql -U babou -d data_insight_hub -h localhost -f migration_postgresql.sql

-- ============================================
-- 1. CREATE EXTENSION & FUNCTIONS
-- ============================================

-- Extension pour les UUID
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Fonction de mise à jour du timestamp updated_at
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ language plpgsql;


-- Roles
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'app_role') THEN
    CREATE TYPE app_role AS ENUM ('admin', 'user');
  END IF;
END$$;


CREATE TABLE IF NOT EXISTS profiles (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL UNIQUE,
  display_name TEXT,
  avatar_url TEXT,
  preferences JSONB NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'profiles_updated_at') THEN
    CREATE TRIGGER profiles_updated_at
    BEFORE UPDATE ON profiles
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
  END IF;
END$$;

CREATE INDEX IF NOT EXISTS idx_profiles_user_id ON profiles(user_id);

-- ============================================
-- 4. USER ROLES TABLE
-- ============================================

CREATE TABLE IF NOT EXISTS user_roles (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL,
  role app_role NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(user_id, role)
);

CREATE INDEX IF NOT EXISTS idx_user_roles_user_id ON user_roles(user_id);

-- ============================================
-- 5. ANALYSES TABLE
-- ============================================

CREATE TABLE IF NOT EXISTS analyses (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL,
  project_id TEXT,
  dataset_id TEXT,
  name TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'sql',
  content TEXT NOT NULL DEFAULT '',
  summary TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'analyses_updated_at') THEN
    CREATE TRIGGER analyses_updated_at
    BEFORE UPDATE ON analyses
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
  END IF;
END$$;

CREATE INDEX IF NOT EXISTS idx_analyses_user_id ON analyses(user_id);
CREATE INDEX IF NOT EXISTS idx_analyses_project ON analyses(user_id, project_id);

-- ============================================
-- 6. SNAPSHOTS TABLE
-- ============================================

CREATE TABLE IF NOT EXISTS snapshots (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL,
  project_id TEXT,
  dataset_id TEXT NOT NULL,
  label TEXT NOT NULL,
  headers JSONB NOT NULL DEFAULT '[]',
  rows JSONB NOT NULL DEFAULT '[]',
  row_count INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_snapshots_user_id ON snapshots(user_id);
CREATE INDEX IF NOT EXISTS idx_snapshots_dataset ON snapshots(user_id, dataset_id);

-- ============================================
-- 7. COLUMN OVERRIDES TABLE
-- ============================================

CREATE TABLE IF NOT EXISTS column_overrides (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL,
  dataset_id TEXT NOT NULL,
  column_name TEXT NOT NULL,
  override_type TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(user_id, dataset_id, column_name)
);

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'column_overrides_updated_at') THEN
    CREATE TRIGGER column_overrides_updated_at
    BEFORE UPDATE ON column_overrides
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
  END IF;
END$$;

CREATE INDEX IF NOT EXISTS idx_column_overrides_user_id ON column_overrides(user_id);

-- ============================================
-- 8. PROJECTS TABLE
-- ============================================

CREATE TABLE IF NOT EXISTS projects (
  id TEXT NOT NULL,
  user_id UUID NOT NULL,
  name TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (id, user_id)
);

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'projects_updated_at') THEN
    CREATE TRIGGER projects_updated_at
    BEFORE UPDATE ON projects
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
  END IF;
END$$;

CREATE INDEX IF NOT EXISTS idx_projects_user_id ON projects(user_id);

-- ============================================
-- 9. PROJECT DATASETS TABLE
-- ============================================

CREATE TABLE IF NOT EXISTS project_datasets (
  id TEXT NOT NULL,
  user_id UUID NOT NULL,
  project_id TEXT,
  folder_id TEXT,
  name TEXT NOT NULL,
  headers JSONB NOT NULL DEFAULT '[]',
  rows JSONB NOT NULL DEFAULT '[]',
  types JSONB NOT NULL DEFAULT '[]',
  row_count INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (id, user_id)
);

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'project_datasets_updated_at') THEN
    CREATE TRIGGER project_datasets_updated_at
    BEFORE UPDATE ON project_datasets
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
  END IF;
END$$;

CREATE INDEX IF NOT EXISTS idx_project_datasets_user_id ON project_datasets(user_id);
CREATE INDEX IF NOT EXISTS idx_project_datasets_project ON project_datasets(user_id, project_id);

-- ============================================
-- 10. USERS TABLE (Simple Authentication)
-- ============================================

CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'users_updated_at') THEN
    CREATE TRIGGER users_updated_at
    BEFORE UPDATE ON users
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
  END IF;
END$$;

CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);

-- ============================================
-- 11. SESSIONS TABLE (Simple Authentication)
-- ============================================

CREATE TABLE IF NOT EXISTS sessions (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token TEXT NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_sessions_user_id ON sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_sessions_token ON sessions(token);

-- ============================================
-- 12. INSERT SAMPLE ADMIN USER
-- ============================================

-- Insert admin user (email: admin@example.com, password: admin123)
-- Password hash is bcrypt hash of 'admin123'
INSERT INTO users (email, password_hash) 
VALUES ('admin@example.com', '$2b$10$YQv8Sw7i7DMqLnYsLTdKOesKKYy4xWAVBqA.qiUF9bO65qKJQaDwG')
ON CONFLICT (email) DO NOTHING;

-- Get the admin user id and insert profile + role
WITH admin_user AS (
  SELECT id FROM users WHERE email = 'admin@example.com' LIMIT 1
)
INSERT INTO profiles (user_id, display_name)
SELECT id, 'Administrator' FROM admin_user
WHERE NOT EXISTS (SELECT 1 FROM profiles WHERE user_id = (SELECT id FROM admin_user))
ON CONFLICT (user_id) DO NOTHING;

WITH admin_user AS (
  SELECT id FROM users WHERE email = 'admin@example.com' LIMIT 1
)
INSERT INTO user_roles (user_id, role)
SELECT id, 'admin' FROM admin_user
WHERE NOT EXISTS (SELECT 1 FROM user_roles WHERE user_id = (SELECT id FROM admin_user) AND role = 'admin')
ON CONFLICT (user_id, role) DO NOTHING;

-- ============================================
-- 13. INDEXES POUR PERFORMANCE
-- ============================================

CREATE INDEX IF NOT EXISTS idx_analyses_created_at ON analyses(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_snapshots_created_at ON snapshots(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_projects_created_at ON projects(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_project_datasets_created_at ON project_datasets(created_at DESC);

-- ============================================
-- DONE
-- ============================================
-- Base de données créée avec succès !
-- Tables:
-- - users (authentification)
-- - sessions (sessions utilisateur)
-- - profiles (profils utilisateur)
-- - user_roles (rôles utilisateur)
-- - analyses
-- - snapshots
-- - column_overrides
-- - projects
-- - project_datasets
