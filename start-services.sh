#!/bin/bash

# Couleurs pour les logs
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

LOG_FILE="/tmp/data-insight-services.log"

echo -e "${YELLOW}[$(date +'%Y-%m-%d %H:%M:%S')]${NC} Démarrage des services Data Insight Hub..." | tee -a "$LOG_FILE"

# ============================================
# 1. VÉRIFIER ET DÉMARRER POSTGRESQL
# ============================================

echo -e "${YELLOW}[$(date +'%Y-%m-%d %H:%M:%S')]${NC} Vérification de PostgreSQL..." | tee -a "$LOG_FILE"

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
    echo -e "${YELLOW}[$(date +'%Y-%m-%d %H:%M:%S')]${NC} Démarrage du service PostgreSQL avec systemctl..." | tee -a "$LOG_FILE"
    sudo systemctl start postgresql >> "$LOG_FILE" 2>&1
    sleep 3
    return 0
  fi
  if command -v pg_ctl >/dev/null 2>&1; then
    echo -e "${YELLOW}[$(date +'%Y-%m-%d %H:%M:%S')]${NC} Démarrage du service PostgreSQL avec pg_ctl..." | tee -a "$LOG_FILE"
    pg_ctl -D /var/lib/postgresql/data start >> "$LOG_FILE" 2>&1
    sleep 3
    return 0
  fi
  return 1
}

if is_postgres_running; then
  echo -e "${GREEN}[$(date +'%Y-%m-%d %H:%M:%S')]${NC} PostgreSQL est déjà actif" | tee -a "$LOG_FILE"
else
  echo -e "${YELLOW}[$(date +'%Y-%m-%d %H:%M:%S')]${NC} PostgreSQL n'est pas détecté sur le port 5432" | tee -a "$LOG_FILE"
  if start_postgres_service; then
    if is_postgres_running; then
      echo -e "${GREEN}[$(date +'%Y-%m-%d %H:%M:%S')]${NC} PostgreSQL a démarré avec succès" | tee -a "$LOG_FILE"
    else
      echo -e "${RED}[$(date +'%Y-%m-%d %H:%M:%S')]${NC} PostgreSQL n'a pas démarré après la tentative" | tee -a "$LOG_FILE"
      exit 1
    fi
  else
    echo -e "${YELLOW}[$(date +'%Y-%m-%d %H:%M:%S')]${NC} Impossible de démarrer PostgreSQL automatiquement" | tee -a "$LOG_FILE"
    echo -e "${YELLOW}[$(date +'%Y-%m-%d %H:%M:%S')]${NC} Si PostgreSQL est déjà lancé, assurez-vous qu'il écoute sur le port 5432 et relancez ce script." | tee -a "$LOG_FILE"
    exit 1
  fi
fi

# ============================================
# 2. LIBÉRER LE PORT 3001 S'IL EST UTILISÉ
# ============================================

echo -e "${YELLOW}[$(date +'%Y-%m-%d %H:%M:%S')]${NC} Vérification du port 3001..." | tee -a "$LOG_FILE"

if lsof -i :3001 > /dev/null 2>&1; then
    echo -e "${YELLOW}[$(date +'%Y-%m-%d %H:%M:%S')]${NC} Port 3001 en usage, libération en cours..." | tee -a "$LOG_FILE"
    lsof -i :3001 | grep -v COMMAND | awk '{print $2}' | xargs -r kill -9 2>/dev/null
    sleep 2
fi

echo -e "${GREEN}[$(date +'%Y-%m-%d %H:%M:%S')]${NC} Port 3001 est libre" | tee -a "$LOG_FILE"

# ============================================
# 3. DÉMARRER LE BACKEND EN ARRIÈRE-PLAN
# ============================================

echo -e "${YELLOW}[$(date +'%Y-%m-%d %H:%M:%S')]${NC} Démarrage du backend..." | tee -a "$LOG_FILE"

cd "$(dirname "$0")/server" || exit 1

# Créer un fichier PID pour tracker le processus
PID_FILE="/tmp/data-insight-backend.pid"

# Démarrer npm start en arrière-plan avec redirection des logs
nohup npm start > "$LOG_FILE" 2>&1 &
BACKEND_PID=$!
echo "$BACKEND_PID" > "$PID_FILE"

# Attendre que le serveur se lance
sleep 3

if kill -0 "$BACKEND_PID" 2>/dev/null; then
    echo -e "${GREEN}[$(date +'%Y-%m-%d %H:%M:%S')]${NC} Backend lancé avec PID: $BACKEND_PID" | tee -a "$LOG_FILE"
else
    echo -e "${RED}[$(date +'%Y-%m-%d %H:%M:%S')]${NC} Erreur au démarrage du backend" | tee -a "$LOG_FILE"
    cat "$LOG_FILE" | tail -20
    exit 1
fi

# Vérifier que le serveur écoute vraiment
sleep 2
if lsof -i :3001 > /dev/null 2>&1; then
    echo -e "${GREEN}[$(date +'%Y-%m-%d %H:%M:%S')]${NC} Backend actif sur le port 3001" | tee -a "$LOG_FILE"
else
    echo -e "${RED}[$(date +'%Y-%m-%d %H:%M:%S')]${NC} Backend n'écoute pas sur le port 3001" | tee -a "$LOG_FILE"
    cat "$LOG_FILE" | tail -20
    exit 1
fi

# ============================================
# 4. RÉSUMÉ DE DÉMARRAGE
# ============================================

echo "" | tee -a "$LOG_FILE"
echo -e "${GREEN}╔════════════════════════════════════════════════════════╗${NC}" | tee -a "$LOG_FILE"
echo -e "${GREEN}║     Data Insight Hub - Services Démarrés avec Succès   ║${NC}" | tee -a "$LOG_FILE"
echo -e "${GREEN}╠════════════════════════════════════════════════════════╣${NC}" | tee -a "$LOG_FILE"
echo -e "${GREEN}║ ✓ PostgreSQL: localhost:5432                          ║${NC}" | tee -a "$LOG_FILE"
echo -e "${GREEN}║ ✓ Backend API: http://localhost:3001                  ║${NC}" | tee -a "$LOG_FILE"
echo -e "${GREEN}║ ✓ Frontend: http://localhost:8080                     ║${NC}" | tee -a "$LOG_FILE"
echo -e "${GREEN}║                                                        ║${NC}" | tee -a "$LOG_FILE"
echo -e "${GREEN}║ PID Backend: $BACKEND_PID                            ║${NC}" | tee -a "$LOG_FILE"
echo -e "${GREEN}║ Logs: $LOG_FILE            ║${NC}" | tee -a "$LOG_FILE"
echo -e "${GREEN}╚════════════════════════════════════════════════════════╝${NC}" | tee -a "$LOG_FILE"
echo "" | tee -a "$LOG_FILE"

# Garder le script ouvert pour les logs
echo -e "${YELLOW}[$(date +'%Y-%m-%d %H:%M:%S')]${NC} Services en arrière-plan. Appuyez sur Ctrl+C pour arrêter le monitoring" | tee -a "$LOG_FILE"
tail -f "$LOG_FILE"
