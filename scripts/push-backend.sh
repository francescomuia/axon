#!/bin/bash
COMMENT="${1:?Errore: Devi passare un argomento!}"

cd axon-catalog && git add -A && git commit -m "${COMMENT}" && git push && cd ..

cd axon-integrations && git add -A && git commit -m "${COMMENT}" && git push && cd ..

cd axon-release && git add -A && git commit -m "${COMMENT}" && git push && cd ..

git add -A && git commit -m "${COMMENT}" && git push