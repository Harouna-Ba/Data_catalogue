#!/bin/bash
# Script d'installation PostgreSQL pour Data Insight Hub
# Usage: ./setup-postgres.sh

set -e  # Exit on error

echo "================================"
echo "Data Insight Hub - PostgreSQL Setup"
echo "================================"
echo ""

# Couleurs pour le output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# Configuration
DB_USER="babou"
DB_PASSWORD="pass"
DB_HOST="localhost"
DB_NAME="data_insight_hub"
MIGRATION_FILE="supabase/migration_postgresql.sql"

# Vérifier que PostgreSQL est installé
echo -e "${YELLOW}Vérification de PostgreSQL...${NC}"
if ! command -v psql &> /dev/null; then
    echo -e "${RED}PostgreSQL n'est pas installé!${NC}"
    echo "Installation de PostgreSQL..."
    sudo apt-get update
    sudo apt-get install -y postgresql postgresql-contrib
else
    echo -e "${GREEN}✓ PostgreSQL trouvé${NC}"
fi

echo ""
echo -e "${YELLOW}Vérification du service PostgreSQL...${NC}"
if sudo systemctl is-active --quiet postgresql; then
    echo -e "${GREEN}✓ Service PostgreSQL actif${NC}"
else
    echo -e "${YELLOW}Démarrage du service PostgreSQL...${NC}"
    sudo systemctl start postgresql
    sudo systemctl enable postgresql
    echo -e "${GREEN}✓ Service PostgreSQL démarré${NC}"
fi

echo ""
echo -e "${YELLOW}Création de la base de données...${NC}"

# Créer la base de données et l'utilisateur
sudo -u postgres psql -tc "SELECT 1 FROM pg_roles WHERE rolname = '${DB_USER}'" | grep -q 1 || sudo -u postgres psql -c "CREATE USER ${DB_USER} WITH PASSWORD '${DB_PASSWORD}';"

# Créer la base de données
sudo -u postgres psql -tc "SELECT 1 FROM pg_database WHERE datname = '${DB_NAME}'" | grep -q 1 || sudo -u postgres createdb -O ${DB_USER} ${DB_NAME}

# Donner les privilèges
sudo -u postgres psql -c "ALTER USER ${DB_USER} CREATEDB;"
sudo -u postgres psql -c "GRANT ALL PRIVILEGES ON DATABASE ${DB_NAME} TO ${DB_USER};"

echo -e "${GREEN}✓ Base de données créée${NC}"

echo ""
echo -e "${YELLOW}Exécution de la migration...${NC}"

# Exécuter le script de migration
if [ -f "${MIGRATION_FILE}" ]; then
    PGPASSWORD="${DB_PASSWORD}" psql -U ${DB_USER} -h ${DB_HOST} -d ${DB_NAME} -f "${MIGRATION_FILE}"
    echo -e "${GREEN}✓ Migration exécutée${NC}"
else
    echo -e "${RED}Fichier de migration non trouvé: ${MIGRATION_FILE}${NC}"
    exit 1
fi

echo ""
echo -e "${YELLOW}Vérification des tables...${NC}"
PGPASSWORD="${DB_PASSWORD}" psql -U ${DB_USER} -h ${DB_HOST} -d ${DB_NAME} -c "\dt"

echo ""
echo -e "${GREEN}================================${NC}"
echo -e "${GREEN}✓ Installation terminée avec succès!${NC}"
echo -e "${GREEN}================================${NC}"
echo ""
echo "Configuration PostgreSQL:"
echo "  User: ${DB_USER}"
echo "  Password: ${DB_PASSWORD}"
echo "  Host: ${DB_HOST}"
echo "  Database: ${DB_NAME}"
echo ""
echo "Connexion PostgreSQL:"
echo "  psql -U ${DB_USER} -h ${DB_HOST} -d ${DB_NAME}"
echo ""
echo "Prochaines étapes:"
echo "  1. npm install (pour les dépendances du backend)"
echo "  2. npm run dev (pour démarrer le frontend)"
echo "  3. node server/api.js (dans un autre terminal pour le backend)"
echo ""
