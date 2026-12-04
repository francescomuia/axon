#!/bin/bash

# Interrompe l'esecuzione in caso di errori
set -e

# Configurazione di default
PROJECT_NAME=${1:-"hexagonal-demo"}
BASE_PACKAGE=${2:-"com.example.app"}

# Converte il package da notazione a punti a percorso directory (es. com.example.app -> com/example/app)
PACKAGE_PATH=$(echo "$BASE_PACKAGE" | tr '.' '/')

echo "=================================================="
echo " Creazione architettura Esagonale per Java"
echo " Progetto: $PROJECT_NAME"
echo " Package:  $BASE_PACKAGE"
echo "=================================================="

# Percorsi base Maven/Gradle
SRC_MAIN="src/main/java/$PACKAGE_PATH"
SRC_RESOURCES="src/main/resources"
SRC_TEST="src/test/java/$PACKAGE_PATH"

mkdir -p "$PROJECT_NAME"
cd "$PROJECT_NAME"

# 1. DOMAIN (Il cuore: logica di business pura, entità e regole)
mkdir -p "$SRC_MAIN/domain/model"
mkdir -p "$SRC_MAIN/domain/service"
mkdir -p "$SRC_MAIN/domain/exception"

# 2. APPLICATION (Use cases e PORTE)
# - port/in: Porte in entrata (Casi d'uso che espongono le funzionalità)
# - port/out: Porte in uscita (Interfacce per DB, messaggistica, servizi esterni)
mkdir -p "$SRC_MAIN/application/port/in"
mkdir -p "$SRC_MAIN/application/port/out"
mkdir -p "$SRC_MAIN/application/service" # Implementazione dei casi d'uso (chiama port/out)

# 3. ADAPTERS (I dettagli tecnologici)
# - in: Adattatori che guidano l'app (REST Controller, CLI, Consumers Kafka)
# - out: Adattatori guidati dall'app (JPA Repositories, Client HTTP per API esterne)
mkdir -p "$SRC_MAIN/adapter/in/web"
mkdir -p "$SRC_MAIN/adapter/in/web/dto"
mkdir -p "$SRC_MAIN/adapter/out/persistence"
mkdir -p "$SRC_MAIN/adapter/out/persistence/entity"
mkdir -p "$SRC_MAIN/adapter/out/client"

# 4. CONFIGURATION (Framework wiring, Spring Beans, Security)
mkdir -p "$SRC_MAIN/infrastructure/config"

# 5. RISORSE E TEST
mkdir -p "$SRC_RESOURCES"
mkdir -p "$SRC_TEST/domain"
mkdir -p "$SRC_TEST/application"
mkdir -p "$SRC_TEST/adapter/in/web"
mkdir -p "$SRC_TEST/adapter/out/persistence"

# Creazione di file segnaposto (.gitkeep o README) per comprendere i ruoli
cat <<EOF > "$SRC_MAIN/application/port/in/README.md"
# Inbound Ports (Driving Ports)
Definisci qui le interfacce dei Casi d'Uso (es. CreateOrderUseCase.java).
Vengono chiamate dai controller web o da altri trigger esterni.
EOF

cat <<EOF > "$SRC_MAIN/application/port/out/README.md"
# Outbound Ports (Driven Ports)
Definisci qui le interfacce per le risorse esterne (es. SaveOrderPort.java, SendNotificationPort.java).
Vengono implementate dagli Adattatori in 'adapter/out'.
EOF

cat <<EOF > "$SRC_MAIN/adapter/in/web/README.md"
# Inbound Adapters
Controller REST, GraphQL, o gRPC che ricevono input esterno,
lo convertono in DTO interni e invocano le "port/in".
EOF

cat <<EOF > "$SRC_MAIN/adapter/out/persistence/README.md"
# Outbound Adapters
Classi che implementano le "port/out" usando tecnologie concrete
(es. Spring Data JPA, Hibernate, JDBC, MongoDB).
EOF

echo ""
echo " Struttura creata con successo in: ./$PROJECT_NAME"
echo ""

# Mostra l'albero se il comando 'tree' è disponibile
if command -v tree &> /dev/null; then
    tree "src/main/java"
fi