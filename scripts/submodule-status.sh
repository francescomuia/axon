#!/usr/bin/env bash

# Colori per il terminale
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
CYAN='\033[0;36m'
BOLD='\033[1m'
NC='\033[0m' # No Color

# Risolve la root del repo
ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR" || exit 1

echo -e "\n${BOLD}${CYAN}=== VERIFICA STATO DEI GIT SUBMODULES ===${NC}\n"

# Recupera la lista dei path di tutti i submodule configurati
SUBMODULES=$(git config --file .gitmodules --get-regexp path | awk '{ print $2 }')

if [ -z "$SUBMODULES" ]; then
    echo -e "${RED}[ERRORE] Nessun submodule trovato nel file .gitmodules.${NC}"
    exit 1
fi

TOTAL_ISSUES=0

for sm in $SUBMODULES; do
    echo -e "${BOLD}▶ Modulo: ${sm}${NC}"

    # 1. Verifica se la cartella esiste ed è inizializzata
    if [ ! -d "$sm" ] || [ ! -e "$sm/.git" ]; then
        echo -e "  ${RED}✖ Non inizializzato! (Esegui: git submodule update --init)${NC}\n"
        TOTAL_ISSUES=$((TOTAL_ISSUES + 1))
        continue
    fi

    (
        cd "$sm" || exit 1

        # Controllo Branch corrente
        CURRENT_BRANCH=$(git symbolic-ref --short HEAD 2>/dev/null)
        DETACHED=false
        if [ -z "$CURRENT_BRANCH" ]; then
            CURRENT_BRANCH=$(git rev-parse --short HEAD 2>/dev/null)
            DETACHED=true
        fi

        # 2. Controllo modifiche locali (Working directory / Staged / Untracked)
        # --porcelain restituisce una riga per ogni file modificato/nuovo
        LOCAL_CHANGES=$(git status --porcelain)

        # 3. Controllo commit da pushare
        UNPUSHED_COUNT=0
        UPSTREAM=$(git rev-parse --abbrev-ref --symbolic-full-name @{u} 2>/dev/null)

        if [ -n "$UPSTREAM" ]; then
            # Conta quanti commit ci sono in locale che non sono su upstream
            UNPUSHED_COUNT=$(git rev-list --count @{u}..HEAD 2>/dev/null || echo 0)
        fi

        MODULE_DIRTY=false

        # Mostra dettagli se ci sono modifiche da committare
        if [ -n "$LOCAL_CHANGES" ]; then
            MODULE_DIRTY=true
            FILE_COUNT=$(echo "$LOCAL_CHANGES" | wc -l | tr -d ' ')
            echo -e "  ${YELLOW}✖ MODIFICHE NON SALVATE:${NC} $FILE_COUNT file modificati/nuovi (da aggiungere/committare)"
        fi

        # Mostra dettagli su commit da pushare
        if [ "$UNPUSHED_COUNT" -gt 0 ]; then
            MODULE_DIRTY=true
            echo -e "  ${RED}✖ DA PUSHARE:${NC} $UNPUSHED_COUNT commit pronti in locale su [${CURRENT_BRANCH}] verso [${UPSTREAM}]"
        fi

        # Controllo se non c'è upstream associato e non siamo detached
        if [ -z "$UPSTREAM" ] && [ "$DETACHED" = false ]; then
            echo -e "  ${YELLOW}⚠ NESSUN UPSTREAM:${NC} Il branch '${CURRENT_BRANCH}' non traccia alcun branch remoto"
        fi

        # Alert se è in Detached HEAD
        if [ "$DETACHED" = true ]; then
            echo -e "  ${CYAN}ℹ NOTA:${NC} Si trova in stato 'Detached HEAD' al commit ${CURRENT_BRANCH}"
        fi

        # Se tutto è pulito
        if [ "$MODULE_DIRTY" = false ]; then
            echo -e "  ${GREEN}✔ Pulito${NC} (Branch: ${CURRENT_BRANCH}, nessun commit da pushare, nessun file modificato)"
            exit 0
        else
            exit 1
        fi
    )

    SUBMODULE_STATUS=$?
    if [ $SUBMODULE_STATUS -ne 0 ]; then
        TOTAL_ISSUES=$((TOTAL_ISSUES + 1))
    fi
    echo ""
done

# --- Resoconto Finale ---
echo -e "${BOLD}${CYAN}-----------------------------------------${NC}"
if [ $TOTAL_ISSUES -eq 0 ]; then
    echo -e "${GREEN}${BOLD}TUTTI I SUBMODULE SONO PULITI E ALLINEATI.${NC}\n"
    exit 0
else
    echo -e "${YELLOW}${BOLD}ATTENZIONE: $TOTAL_ISSUES submodule richiedono il tuo intervento (commit/push).${NC}\n"
    exit 1
fi