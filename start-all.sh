#!/bin/bash

# Script de démarrage complet (frontend + backend)
# Usage: ./start-all.sh

set -e

# Couleurs
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

echo ""
echo "╔════════════════════════════════════════════════════════════╗"
echo "║                 DATA-INSIGHT-HUB STARTER                   ║"
echo "║                    (Frontend + Backend)                    ║"
echo "╚════════════════════════════════════════════════════════════╝"
echo ""

# Vérifier Node.js
if ! command -v node &> /dev/null; then
  echo -e "${RED}❌ Node.js n'est pas installé${NC}"
  exit 1
fi

# Vérifier npm
if ! command -v npm &> /dev/null; then
  echo -e "${RED}❌ npm n'est pas installé${NC}"
  exit 1
fi

# Vérifier PostgreSQL
if ! command -v psql &> /dev/null; then
  echo -e "${YELLOW}⚠️ PostgreSQL CLI n'est pas installé. La vérification de la base de données est ignorée.${NC}"
  echo "   Installez PostgreSQL si vous souhaitez activer la vérification et la migration automatique."
else
  echo -e "${GREEN}✅ PostgreSQL CLI détecté${NC}"
fi

# Installer les dépendances frontend
echo -e "${YELLOW}📦 Vérification des dépendances frontend...${NC}"
if [ ! -d "node_modules" ]; then
  echo "   Installation..."
  npm install --silent
fi
echo -e "${GREEN}✅ Frontend OK${NC}"

# Installer les dépendances backend
echo -e "${YELLOW}📦 Vérification des dépendances backend...${NC}"
cd server
if [ ! -d "node_modules" ]; then
  echo "   Installation..."
  npm install --silent
fi
cd ..
echo -e "${GREEN}✅ Backend OK${NC}"

if command -v psql &> /dev/null; then
  echo -e "${YELLOW}🔍 Vérification de PostgreSQL...${NC}"
  if ! psql -U babou -h localhost -d data_insight_hub -c "SELECT 1" &> /dev/null; then
    echo -e "${RED}❌ PostgreSQL non accessible${NC}"
    echo "   Créez la base de données:"
    echo "   psql -U postgres"
    echo "   CREATE DATABASE data_insight_hub;"
    exit 1
  fi
  echo -e "${GREEN}✅ PostgreSQL OK${NC}"

  # Initialiser la base de données
  echo -e "${YELLOW}📋 Vérification des tables...${NC}"
  if ! psql -U babou -h localhost -d data_insight_hub -c "SELECT 1 FROM users LIMIT 1" &> /dev/null 2>&1; then
    echo "   Création des tables..."
    psql -U babou -h localhost -d data_insight_hub -f server/init-database.sql &> /dev/null
  fi
  echo -e "${GREEN}✅ Base de données OK${NC}"
else
  echo -e "${YELLOW}⚠️ Ignoration de la vérification de PostgreSQL car psql est absent${NC}"
fi

echo ""
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo ""
echo "🚀 Démarrage..."
echo ""
echo -e "${GREEN}Frontend:${NC} http://localhost:8080"
echo -e "${GREEN}Backend:${NC}  http://localhost:3001"
echo -e "${GREEN}API:${NC}      http://localhost:3001/api/auth/google/status"
echo ""
echo "✅ Pour arrêter: Ctrl+C sur chaque terminal"
echo "📚 Documentation: https://github.com/data-insight-hub/docs"
echo ""
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo ""

# Lancer les deux services en parallèle
echo -e "${YELLOW}⚡ Démarrage du backend (Terminal 1)${NC}"
(cd server && node api.js) &
BACKEND_PID=$!

sleep 2

echo -e "${YELLOW}⚡ Démarrage du frontend (Terminal 2)${NC}"
npm run dev &
FRONTEND_PID=$!

# Trap pour arrêter les deux processus
trap "kill $BACKEND_PID $FRONTEND_PID 2>/dev/null" EXIT

echo ""
echo -e "${GREEN}✅ Systèmes démarrés!${NC}"
echo ""

# Attendre que l'utilisateur arrête le script
wait
