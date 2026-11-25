# FinExpert — Intelligent Financial Planning

Webapp locale del progetto di Fundamentals of AI. Il questionario raccoglie il profilo, SWI-Prolog esegue le inferenze e il browser presenta il piano e le regole applicate. L'applicazione ha finalità educative.

## Avvio su Windows e in VS Code

1. Installa SWI-Prolog per Windows con le librerie HTTP incluse. Aggiungi la cartella `bin` al PATH oppure usa il percorso completo indicato sotto.
2. In VS Code scegli **File → Apri cartella**, seleziona la cartella che contiene `web_server.pl` e apri **Terminale → Nuovo terminale**.
3. Esegui nel terminale PowerShell e lascia aperto il processo.

```powershell
swipl -q -s web_server.pl -g run_local -t halt
```

Se PowerShell non riconosce `swipl`, usa il percorso dell'installazione locale.

```powershell
& "C:\Program Files\swipl\bin\swipl.exe" -q -s web_server.pl -g run_local -t halt
```

Apri [FinExpert su localhost](http://localhost:8080/), seleziona **Inizia una nuova analisi**, completa le nove domande e scegli **Analizza il profilo** nel riepilogo. La dashboard e le spiegazioni diventano disponibili dopo una risposta valida del motore. La guida ai pilastri e il catalogo sono sempre accessibili. Ricaricando la pagina si chiude la consulenza corrente.

Il frontend usa moduli JavaScript, CSS, grafici SVG e copie locali di Inter e Lucide con le rispettive licenze in `web/vendor/`. Per usare la webapp basta un browser moderno. Non occorrono Node, npm, una compilazione o una connessione Internet. I link alle fonti del catalogo aprono siti esterni.

Per fermare il server usa **Ctrl+C** nel terminale e, se compare il menu di interruzione di SWI-Prolog, premi **e**. Se la porta 8080 è occupata, avvia `swipl`, esegui `[web_server].` e poi `start_server(8081).` nella console Prolog. Apri la porta scelta nel browser. Il server ascolta sull'interfaccia locale.

## API e componenti

| Endpoint | Funzione |
|---|---|
| `POST /api/analyze` | Valida un oggetto JSON completo con i campi sotto elencati e gli obiettivi in forma `{name, amount, years}`. Restituisce indicatori, target, allocazioni attuali e mensili, divari, obiettivi e traccia WHY/HOW. |
| `GET /api/knowledge-base` | Restituisce guida, motivazioni degli input, pesi e regole. |
| `GET /api/instruments` | Restituisce il catalogo didattico con data di riferimento, categorie, rischi e fonti. I prodotti comuni a più pilastri hanno una scheda con più associazioni. |

Il client invia numeri JSON per i valori numerici. Le scelte sono `permanent`, `temporary`, `none` per il lavoro, `yes` o `no` per il partner e `sell`, `worried_wait` o `calm_wait` per la reazione alle perdite. Senza partner si inviano `partner_employment: "none"` e `partner_salary: 0`. Senza obiettivi si invia `goals: []`. L'analisi richiede `Content-Type: application/json`. Un input non valido riceve HTTP 400, un tipo di contenuto errato riceve HTTP 415.

Gli array di allocazione seguono l'ordine P1–P4. I target e i divari riguardano P1–P3. Gli obiettivi oltre l'orizzonte di P3 hanno `pillar: null`. La loro presenza non implica una somma individuale assegnata a P4. Il rischio combinato descrive il profilo. L'allocazione segue la successione dei pilastri.

## File e modifiche ai moduli originali

| File | Modifica |
|---|---|
| `inference_engine.pl` | Ingresso comune del profilo, memoria e traccia locali al thread, esposizione dei divari attuali già calcolati dal motore. |
| `knowledge_base.pl` | Fasce di età e resilienza consultabili dalla webapp e criterio comune per l'orizzonte degli obiettivi. |
| `explanation.pl` | Espone guida ai pilastri, motivazioni WHY e spiegazioni degli importi per il report. |
| `financial_instruments.pl` | Esporta le descrizioni delle categorie già presenti nel catalogo. |
| `interface.pl` | Riutilizza l'ingresso comune del motore e ripristina i lettori da terminale utilizzati dai test originali. |
| `README.md` | Aggiunge avvio web, istruzioni per VS Code, API, test e inventario delle modifiche. |

I nuovi moduli `web_server.pl`, `web_analysis.pl` e `web_catalog.pl` gestiscono rispettivamente HTTP, validazione/esecuzione delle analisi e proiezioni JSON della base di conoscenza. I fatti e la traccia appartengono al singolo thread Prolog. Ogni richiesta inizializza la memoria del proprio worker e la svuota con `setup_call_cleanup/3`, anche in caso di errore. La cartella `web/` contiene home e navigazione, client API, wizard, report, grafici e risorse locali.

## Test

Esegui dalla cartella del progetto. La suite HTTP apre e chiude una porta locale libera, anche se la webapp è in esecuzione.

```powershell
swipl -q -g "[test_suite,web_tests],run_all_tests,run_web_tests" -t halt
```

La suite originale verifica motore, input e strumenti. `web_tests.pl` controlla la parità con il terminale, i limiti dell'orizzonte, gli importi nulli, la gestione del partner, gli errori HTTP, le analisi ripetute e la separazione fra richieste concorrenti.

## Versione da terminale

```powershell
swipl -q -s interface.pl -g main -t halt
```

Per gli esempi interattivi sotto riportati, carica `swipl -s interface.pl` e inserisci la query al prompt `?-`.

Il profilo completo contiene `age`, `employment`, `partner`, `partner_employment`, `partner_salary`, `dependents`, `income`, `expenses`, `savings`, `goals` e `psychological_risk`. Il surplus usa soltanto il reddito personale. Resilienza, tolleranza psicologica e indice combinato sono punteggi euristici su scala 0–1.

### Esempi dimostrativi

```prolog
demo(
    30,                             % Age
    permanent,                      % Employment
    yes,                            % Partner
    permanent,                      % Partner employment
    2000,                           % Partner salary
    2500,                           % Personal monthly income
    1500,                           % Essential monthly expenses
    30000,                          % Current savings
    [goal(1, "Car", 8000, 3)],       % Future goal
    calm_wait                       % Psychological risk
).
```

**Scenario 1 — Elevata disponibilità**

Reddito stabile, risparmi sufficienti e buona tolleranza psicologica al rischio.

```prolog
demo(30, permanent, yes, permanent, 2000,
        2500, 1500, 50000,
        [goal(1, "Car", 8000, 3)],
        calm_wait).
```

Verifica che il sistema assegni il capitale residuo al Pilastro 4 dopo aver soddisfatto i primi tre.


**Scenario 2 — Risparmi insufficienti**
Lavoro a tempo determinato, nessun partner e un acquisto futuro.

```prolog
demo(26, temporary, no, none, 0,
        1800, 1300, 5000,
        [goal(1, "Car", 10000, 2)],
        worried_wait).
```

Verifica la differenza tra allocation e recommended target e che il Pilastro 4 rimanga vuoto.


**Scenario 3 — Più obiettivi futuri**
Reddito stabile, tre acquisti programmati e risparmi consistenti.

```prolog
demo(35, permanent, yes, temporary, 1500,
        3500, 1800, 80000,
        [goal(1, "Car", 12000, 2),
         goal(2, "House", 30000, 7),
         goal(3, "Wedding", 10000, 4)],
        calm_wait).
```

Verifica che il Pilastro 3 sommi correttamente tutti e tre gli obiettivi: 52.000 €.

Attenzione: nel `demo/10` il numero di persone a carico è fissato a `0`. Per testare anche quel parametro, devi usare `main.` oppure modificare `demo` aggiungendo un undicesimo argomento.
