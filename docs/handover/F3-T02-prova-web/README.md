# F3-T02.2 — prova OIDC in axon-web integrato

Patch preparato su `axon-web` commit `42c589340c35f55ff5fe66307c3bbdebf1138673`.
Introduce una piccola pagina diagnostica accessibile alla radice solo tramite
la configurazione Angular **integrated**; non cambia il login di produzione.
È uno strumento temporaneo per test locali, non un componente di sicurezza.
Il deploy dell'integrazione OIDC resta bloccato.

## Applicazione e test

Dopo aver aggiornato l'ombrello, dalla directory `axon-web`:

```bash
git status --short
git apply --check ../docs/handover/F3-T02-prova-web/oidc-prova-integrata.patch
git apply ../docs/handover/F3-T02-prova-web/oidc-prova-integrata.patch
npm test -- --watch=false
npm run lint
npm run build
```

Se `git apply --check` fallisce o ci sono modifiche locali in conflitto,
fermarsi. La copia isolata ha eseguito **53 test**, lint e build con successo.

Dopo la build di produzione, verificare che la stringa della pagina di prova
non sia inclusa; eseguire questo comando **prima** della build integrata,
che sovrascrive `dist`:

```bash
if grep -rl 'Verifica OIDC locale F3-T02.2' dist/axon-web/browser; then
  echo 'ERRORE: diagnostica presente in produzione'
else
  echo 'OK: stringa diagnostica assente dalla build di produzione'
fi
npx ng build --configuration integrated
```

L'assenza della stringa è un controllo mirato, non una prova generale che
ogni asset di sviluppo sia escluso. La route diagnostica è fornita da una
file replacement attiva solo nella configurazione integrated.

## Login reale e pulizia

1. Avviare Keycloak locale configurato per issuer
   `http://localhost:8180/realms/axon` e client `axon-web-dev`. Fermare il
   precedente PoC e ogni altro processo che occupa la porta 4200. Avviare
   `npm run start:integrated` e aprire `http://localhost:4200/`.
2. Nella sezione **Verifica OIDC locale F3-T02.2**, premere **Login Keycloak
   locale** e completare il login. Dopo il redirect, verificare lo stato
   `autenticato` e che l'URL non contenga parametri del callback.
3. In DevTools verificare che dopo il callback sia assente la chiave
   `axon.oidc.split-transaction.axon-web` in sessionStorage e che nessun
   token sia presente in sessionStorage, localStorage o cookie della SPA.
   I cookie propri di Keycloak sono distinti: non condividerli.
4. Premere **Verifica sessione**: deve mostrare `autenticato` senza visualizzare
   il token. Il risultato della pagina è soltanto diagnostico, non una guard.
5. Ricaricare la pagina: la sessione del frontend in memoria deve essere
   persa e lo stato tornare `non autenticato`. Il login successivo può non
   richiedere password perché la sessione Keycloak è distinta.
6. Il refresh automatico è disattivato. Per verificare la scadenza locale,
   dopo un login attendere oltre la durata dell'access token dev (120 secondi),
   poi premere **Verifica sessione**: deve indicare `non autenticato`. La UI
   non aggiorna automaticamente lo stato alla scadenza.

Non incollare né condividere token, cookie, nonce, verifier, URL di callback,
payload o screenshot che li mostrino. Comunicare solo stati e presenza o
assenza delle chiavi. Se il login fallisce, indicare se accade prima o dopo
il redirect e gli status HTTP delle richieste discovery, token e certs,
senza payload o header.

## Limiti

I test del componente usano un servizio simulato; non sostituiscono la prova
reale con Keycloak. Il testo e l'eventuale token in memoria non sono esposti in
pagina, ma la sezione non ha funzioni di logout e non termina la sessione
Keycloak. Non utilizzare `authenticated$` come autorizzazione né usare API
OIDC grezze nei futuri guard/interceptor. Restano da provare callback errato,
transazione abbandonata, firma errata, indisponibilità storage e log, oltre
alla rimozione del vecchio codice e alla revisione del refresh in T02.3.
