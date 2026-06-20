#!/bin/bash

# Script de démarrage du backend API
# Usage: ./start-backend.sh

set -e

echo "🚀 Démarrage de l'API Data-Insight-Hub..."
echo ""

# Vérifier que le répertoire server existe
if [ ! -d "server" ]; then
  echo "❌ Erreur: répertoire 'server' non trouvé"
  echo "   Exécutez ce script depuis la racine du projet"
  exit 1
fi

# Vérifier que Node.js est installé
if ! command -v node &> /dev/null; then
  echo "❌ Node.js n'est pas installé"
  echo "   Téléchargez: https://nodejs.org/"
  exit 1
fi

# Vérifier que npm est installé
if ! command -v npm &> /dev/null; then
  echo "❌ npm n'est pas installé"
  exit 1
fi

# Installer les dépendances si nécessaire
cd server

if [ ! -d "node_modules" ]; then
  echo "📦 Installation des dépendances..."
  npm install
  echo ""
fi

# Vérifier la configuration
echo "✅ Vérification de la configuration..."

# Vérifier .env
if [ ! -f ".env" ]; then
  echo "⚠️  Fichier server/.env manquant - création avec valeurs par défaut..."
  cat > .env << 'EOF'
DB_USER=babou
DB_PASSWORD=pass
DB_HOST=localhost
DB_PORT=5432
DB_NAME=data_insight_hub
JWT_SECRET=dev-secret-key-change-in-production
PORT=3001
FRONTEND_URL=http://localhost:8080

# Google OAuth (optionnel)
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
EOF
  echo "   ✅ Créé: server/.env"
fi

# Vérifier la connexion PostgreSQL
echo ""
echo "🔍 Vérification de PostgreSQL..."

is_postgres_running() {
  if command -v lsof >/dev/null 2>&1 && lsof -i :5432 >/dev/null 2>&1; then
    return 0
  fi
  if command -v ss >/dev/null 2>&1 && ss -tnlp | grep -qE '[:.]5432\b'; then
    return 0
  fi
  return 1
}

start_postgres_service() {
  if command -v systemctl >/dev/null 2>&1 && systemctl list-unit-files | grep -q '^postgresql.service'; then
    echo "🔧 Démarrage du service PostgreSQL via systemctl..."
    sudo systemctl start postgresql
    sleep 3
    return 0
  fi
  if command -v pg_ctl >/dev/null 2>&1; then
    echo "🔧 Démarrage du service PostgreSQL via pg_ctl..."
    pg_ctl -D /var/lib/postgresql/data start
    sleep 3
    return 0
  fi
  return 1
}

if ! is_postgres_running; then
  echo "⚠️ PostgreSQL n'est pas détecté sur le port 5432"
  if start_postgres_service; then
    echo "🔄 Tentative de démarrage automatique de PostgreSQL terminée"
  else
    echo "⚠️ Impossible de démarrer PostgreSQL automatiquement"
  fi
fi

if command -v psql >/dev/null 2>&1; then
  if psql -U babou -h localhost -d data_insight_hub -c "SELECT 1" &> /dev/null; then
    echo "✅ PostgreSQL accessible"
  else
    echo "❌ Impossible de se connecter à PostgreSQL"
    echo "   Vérifiez que PostgreSQL est lancé et que:"
    echo "   - DB_USER=babou"
    echo "   - DB_PASSWORD=pass"
    echo "   - DB_HOST=localhost"
    echo "   - DB_PORT=5432"
    echo "   - DB_NAME=data_insight_hub"
    echo ""
    echo "   Solution: créer la base de données"
    echo "   psql -U postgres"
    echo "   CREATE DATABASE data_insight_hub;"
    echo "   \\q"
    exit 1
  fi
else
  if is_postgres_running; then
    echo "✅ PostgreSQL semble actif sur le port 5432 (psql non installé)"
  else
    echo "❌ PostgreSQL n'est pas accessible et psql n'est pas installé"
    echo "   Installez le client PostgreSQL ou démarrez le service PostgreSQL manuellement."
    exit 1
  fi
fi

# Vérifier que les tables existent
echo "📋 Vérification des tables..."
if command -v psql >/dev/null 2>&1; then
  if psql -U babou -h localhost -d data_insight_hub -c "SELECT 1 FROM users LIMIT 1" &> /dev/null; then
    echo "✅ Tables existantes"
  else
    echo "⚠️  Les tables d'authentification n'existent pas"
    echo "   Initialisation en cours..."
    psql -U babou -h localhost -d data_insight_hub -f ../server/init-database.sql &> /dev/null
    if [ $? -eq 0 ]; then
      echo "✅ Tables créées avec succès"
    else
      echo "❌ Erreur lors de la création des tables"
      echo "   Exécutez manuellement: psql -U babou -d data_insight_hub -f server/init-database.sql"
      exit 1
    fi
  fi
else
  echo "⚠️  psql n'est pas installé, impossibilité de vérifier les tables. Le backend démarrera si PostgreSQL est accessible."
fi

echo ""
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo "✅ Configuration OK - Démarrage du serveur..."
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo ""
echo "📡 API disponible sur: http://localhost:3001"
echo "📡 Frontend disponible sur: http://localhost:8080"
echo "📚 Documentation: ../AUTHENTICATION_SETUP.md"
echo ""
echo "Press Ctrl+C to stop"
echo ""

# Lancer l'API
node api.js
