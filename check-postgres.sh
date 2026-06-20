#!/bin/bash
# Script de vérification de PostgreSQL - Data Insight Hub

set -e

RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m'

echo -e "${YELLOW}=== Vérification PostgreSQL ===${NC}"
echo ""

# Vérifier PostgreSQL
if command -v psql &> /dev/null; then
    echo -e "${GREEN}✓ PostgreSQL client trouvé${NC}"
    psql --version
else
    echo -e "${RED}✗ PostgreSQL client non trouvé${NC}"
    exit 1
fi

echo ""

# Vérifier la connexion
if pg_isready -h localhost -p 5432 &> /dev/null; then
    echo -e "${GREEN}✓ PostgreSQL server actif (localhost:5432)${NC}"
else
    echo -e "${RED}✗ Impossible de se connecter à PostgreSQL${NC}"
    echo "Essayez: sudo systemctl start postgresql"
    exit 1
fi

echo ""

# Vérifier la base de données
PGPASSWORD=pass psql -U babou -h localhost -d data_insight_hub -c "\dt" 2>/dev/null && {
    echo -e "${GREEN}✓ Base de données accessible${NC}"
    echo ""
    echo "Tables créées:"
    PGPASSWORD=pass psql -U babou -h localhost -d data_insight_hub -c "\dt" | grep -E "(analyses|profiles|users|projects)"
} || {
    echo -e "${RED}✗ Impossible d'accéder à la base de données${NC}"
    echo "Assurez-vous que les migrations ont été exécutées"
    exit 1
}

echo ""
echo -e "${GREEN}=== Tout semble correct! ===${NC}"
echo ""
echo "Prochaines étapes:"
echo "  1. Installer les dépendances: npm install && cd server && npm install"
echo "  2. Terminal 1: npm run dev (frontend)"
echo "  3. Terminal 2: node server/api.js (backend)"
