#!/usr/bin/env bash

# Arresta l'esecuzione in caso di variabili non definite
set -u

# Colori per l'output nel terminale
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Risolve la root del repository principale (directory genitore di 'scripts/')
ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR" || exit 1

echo -e "${BLUE}===================================================${NC}"
echo -e "${BLUE}     AVVIO VERIFICA SUBMODULES (UMBRELLA REPO)     ${NC}"
echo -e "${BLUE}===================================================${NC}\n"

# Definizione dei moduli da verificare: i tre backend di dominio + la libreria comune (stesso comando di verifica)
BACKEND_MODULES=("axon-catalog" "axon-integrations" "axon-common" "axon-release")
FRONTEND_MODULE="axon-web"

# Tracciamento dei risultati
declare -a REPORT_NAMES=()
declare -a REPORT_STATUS=()
GLOBAL_EXIT_CODE=0

# Funzione per eseguire la verifica su un singolo repository
execute_verify() {
    local module="$1"
    local command="$2"

    echo -e "${YELLOW}>>> Verifico submodule: [${module}]${NC}"
    echo -e "    Comando: ${command}"

    # Controllo se la cartella esiste ed è popolata
    if [ ! -d "$module" ] || [ -z "$(ls -A "$module" 2>/dev/null)" ]; then
        echo -e "${RED}[ERRORE] Il submodule '${module}' è vuoto o non inizializzato.${NC}"
        echo -e "         Esegui prima: git submodule update --init --recursive\n"
        REPORT_NAMES+=("$module")
        REPORT_STATUS+=("NON INIZIALIZZATO")
        GLOBAL_EXIT_CODE=1
        return
    fi

    # Esecuzione comando all'interno del submodule in una subshell
    (
        cd "$module" || exit 1
        bash -c "$command"
    )
    local status=$?

    REPORT_NAMES+=("$module")
    if [ $status -eq 0 ]; then
        echo -e "${GREEN}[OK] '${module}' verificato con successo.${NC}\n"
        REPORT_STATUS+=("OK")
    else
        echo -e "${RED}[KO] Fallimento durante la verifica di '${module}' (Exit code: $status).${NC}\n"
        REPORT_STATUS+=("FALLITO")
        GLOBAL_EXIT_CODE=1
    fi
}

# 1. Verifica dei servizi Backend (Maven)
for repo in "${BACKEND_MODULES[@]}"; do
    execute_verify "$repo" "./mvnw -q verify"
done

# 2. Verifica del modulo Web (Node/NPM)
execute_verify "$FRONTEND_MODULE" "npm ci && npm run build && npm run lint"

# --- RIEPILOGO FINALE ---
echo -e "${BLUE}===================================================${NC}"
echo -e "${BLUE}                 RIEPILOGO FINALE                  ${NC}"
echo -e "${BLUE}===================================================${NC}"

for i in "${!REPORT_NAMES[@]}"; do
    name="${REPORT_NAMES[$i]}"
    stat="${REPORT_STATUS[$i]}"

    if [ "$stat" == "OK" ]; then
        printf "  [ ${GREEN}%-18s${NC} ] -> %s\n" "$stat" "$name"
    else
        printf "  [ ${RED}%-18s${NC} ] -> %s\n" "$stat" "$name"
    fi
done

echo -e "${BLUE}===================================================${NC}"

if [ $GLOBAL_EXIT_CODE -eq 0 ]; then
    echo -e "${GREEN}Esito complessivo: TUTTI I MODULI SONO CONFORMI.${NC}\n"
else
    echo -e "${RED}Esito complessivo: VERIFICA FALLITA SU UNO O PIÙ MODULI.${NC}\n"
fi

exit $GLOBAL_EXIT_CODE