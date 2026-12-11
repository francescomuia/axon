# Lavoro in corso — integrazione refresh F3-T02.3

**Non è una candidata da applicare né da attivare.** Copia di lavoro per
proseguire l'esperimento, basata su `axon-web` b09cf9e2cfa1f55c17fe92ae77e58a83ed668a86.
I file appartengono a una copia isolata di `axon-web/src/app/auth`; qui sono
conservati soltanto come stato del lavoro, non eseguiti dall'ombrello.

La prima composizione include finestra, timer, coordinatore e gate sperimentale
per letture concorrenti. Include due prove che usano la libreria OIDC reale
con issuer/risposte HTTP simulati: successo e revoca con risposta tardiva.
Nella copia isolata: 151 test Angular, 3 test del confine, lint e due build
verdi. Questo non è una prova con browser o Keycloak reali.

Da completare prima della consegna: integrazione effettiva con la facciata,
cattura dell'anchor del login prima della richiesta, lifecycle/visibilità,
cleanup e stato UI, prove integrate di timeout, concorrenza, durata errata,
orologi, eccezioni storage e più rotazioni con libreria reale. Riesaminare
attentamente ogni percorso asincrono e fallimento, compresa la pulizia che può
lanciare. Non è dimostrato che la classe WIP sia sicura: i test attuali non
sono esaustivi. Non abilita refresh né modifica `axon-web` applicato.

## Review successiva

`refresh-integration-review.spec.ts` contiene due casi diagnostici aggiunti
sulla base web `3bc9058`: la revoca con teardown che lancia passa, mentre il
teardown che lancia dopo un completamento positivo porta al rilascio del token
fittizio e il test fail-closed fallisce. Consultare
`docs/progettazione/F3-T02-3-review-candidata.md`. Il file non è una correzione
né una suite da applicare a web per l'uso operativo.
