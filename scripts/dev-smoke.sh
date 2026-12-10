#!/usr/bin/env bash
# Verifica di avvio locale: non esegue controlli semantici o di autenticazione.
set -Eeuo pipefail

ROOT=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)
cd "$ROOT"

TIMEOUT_SECONDS=120
pids=()
repos=(axon-catalog axon-release axon-integrations)
ports=(8080 8081 8082)
log_dir=""

cleanup() {
  local result=$? pid
  trap - EXIT INT TERM
  for pid in "${pids[@]}"; do
    # Ogni servizio avviato da questo script ha una sessione e un gruppo propri.
    kill -TERM -- "-$pid" 2>/dev/null || true
  done
  if (( ${#pids[@]} > 0 )); then
    # Lascia tempo ai processi di terminare, poi non bloccare la pulizia.
    sleep 2
    for pid in "${pids[@]}"; do
      kill -KILL -- "-$pid" 2>/dev/null || true
      wait "$pid" 2>/dev/null || true
    done
  fi
  if [[ -n "$log_dir" ]]; then
    if (( result == 0 )); then
      rm -rf -- "$log_dir"
    else
      echo "Log dei servizi avviati: $log_dir" >&2
    fi
  fi
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

fail() { echo "ERRORE: $*" >&2; exit 1; }
for cmd in git java node npm curl setsid timeout; do
  command -v "$cmd" >/dev/null 2>&1 || fail "comando mancante: $cmd"
done

# Dev Services richiede un runtime funzionante, non solo il relativo comando.
if command -v docker >/dev/null 2>&1 && docker info >/dev/null 2>&1; then
  echo "Runtime container: Docker"
elif command -v podman >/dev/null 2>&1 && podman info >/dev/null 2>&1; then
  echo "Runtime container: Podman"
else
  fail "Docker o Podman non disponibile/non raggiungibile"
fi

echo "Stato submodule:"
submodule_status=$(git submodule status --recursive) || fail "impossibile leggere i submodule"
printf '%s\n' "$submodule_status"
if grep -qE '^[-U]' <<< "$submodule_status"; then
  fail "submodule non inizializzati o in conflitto; controllare git submodule status"
fi
if grep -qE '^\+' <<< "$submodule_status"; then
  echo "ATTENZIONE: almeno un submodule è su un commit diverso dal gitlink registrato." >&2
fi
for repo in "${repos[@]}"; do
  [[ -x "$repo/mvnw" ]] || fail "$repo/mvnw mancante o non eseguibile"
done
[[ -f axon-web/package.json ]] || fail "axon-web non inizializzato"

http_200() {
  local status
  status=$(curl --silent --noproxy '*' --output /dev/null --write-out '%{http_code}' \
    --connect-timeout 1 --max-time 2 "$1") || return 1
  [[ "$status" == 200 ]]
}

port_open() {
  timeout 2 bash -c 'echo > /dev/tcp/127.0.0.1/"$1"' _ "$1" 2>/dev/null
}

log_dir=$(mktemp -d "${TMPDIR:-/tmp}/axon-dev-smoke.XXXXXXXX")
for i in "${!repos[@]}"; do
  repo=${repos[$i]}
  port=${ports[$i]}
  if port_open "$port"; then
    echo "$repo: porta $port già occupata; verifico il servizio esistente senza avviarne un altro."
  else
    echo "$repo: avvio in dev sulla porta $port (log: $log_dir/$repo.log)"
    (
      cd "$ROOT/$repo"
      exec setsid ./mvnw quarkus:dev
    ) >"$log_dir/$repo.log" 2>&1 &
    pids+=("$!")
  fi

  # Avviare il servizio successivo solo quando questo è pronto: in questo
  # modo il primo Dev Service condiviso (per esempio Keycloak) è già avviato.
  echo "$repo: attesa readiness (timeout: ${TIMEOUT_SECONDS}s)..."
  deadline=$((SECONDS + TIMEOUT_SECONDS))
  until http_200 "http://127.0.0.1:$port/q/health/ready"; do
    for pid in "${pids[@]}"; do
      kill -0 "$pid" 2>/dev/null || fail "un processo dev avviato è terminato; controllare i log"
    done
    (( SECONDS < deadline )) || fail "timeout in attesa di $repo sulla porta $port"
    sleep 2
  done
  echo "OK $repo: /q/health/ready su $port (HTTP 200)"
done

# ng serve può ascoltare su localhost IPv6 (::1), anziché su 127.0.0.1.
# Il frontend deve essere già avviato: questo script non avvia ng serve.
http_200 'http://localhost:4200/' || fail "frontend non raggiungibile su http://localhost:4200 con HTTP 200; controllare l'indirizzo e la risposta di ng serve"
echo "OK axon-web: http://localhost:4200/ (HTTP 200)"
echo "Smoke di avvio completato. Autenticazione e controlli semantici non sono stati verificati."
