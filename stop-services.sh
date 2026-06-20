#!/bin/bash

# Couleurs pour les logs
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

PID_FILE="/tmp/data-insight-backend.pid"

echo -e "${YELLOW}Arrêt des services Data Insight Hub...${NC}"

# ============================================
# 1. ARRÊTER LE BACKEND
# ============================================

if [ -f "$PID_FILE" ]; then
    BACKEND_PID=$(cat "$PID_FILE")
    if kill -0 "$BACKEND_PID" 2>/dev/null; then
        echo -e "${YELLOW}Arrêt du backend (PID: $BACKEND_PID)...${NC}"
        kill -SIGTERM "$BACKEND_PID"
        
        # Attendre gracieusement, puis forcer si nécessaire
        for i in {1..10}; do
            if ! kill -0 "$BACKEND_PID" 2>/dev/null; then
                echo -e "${GREEN}✓ Backend arrêté${NC}"
                break
            fi
            sleep 1
        done
        
        if kill -0 "$BACKEND_PID" 2>/dev/null; then
            echo -e "${YELLOW}Forçage de l'arrêt du backend...${NC}"
            kill -9 "$BACKEND_PID" 2>/dev/null
            echo -e "${GREEN}✓ Backend arrêté (forcé)${NC}"
        fi
    fi
    rm -f "$PID_FILE"
else
    # Si pas de PID file, chercher les processus npm/node
    if pgrep -f "npm start\|node api.js" > /dev/null; then
        echo -e "${YELLOW}Backend détecté, arrêt...${NC}"
        pkill -f "npm start\|node api.js"
        sleep 2
        echo -e "${GREEN}✓ Backend arrêté${NC}"
    fi
fi

# ============================================
# 2. LIBÉRER LE PORT 3001
# ============================================

if lsof -i :3001 > /dev/null 2>&1; then
    echo -e "${YELLOW}Libération du port 3001...${NC}"
    lsof -i :3001 | grep -v COMMAND | awk '{print $2}' | xargs -r kill -9 2>/dev/null
    sleep 1
    echo -e "${GREEN}✓ Port 3001 libéré${NC}"
fi

echo ""
echo -e "${GREEN}╔═════════════════════════════════════════╗${NC}"
echo -e "${GREEN}║  Services arrêtés avec succès          ║${NC}"
echo -e "${GREEN}╚═════════════════════════════════════════╝${NC}"
