:- encoding(utf8).
:- module(web_catalog, [knowledge_document/1, instruments_document/1]).
:- use_module(knowledge_base).
:- use_module(explanation, [why_reason/2, pillar_guide/5]).
:- use_module(financial_instruments, [instrument_example/7, recommended_category/2, category_description/3]).

knowledge_document(_{pillars:Pillars, why:Why, rules:Rules}) :-
    findall(_{id:N,name:Name,description:Description,funding:Funding,risk:Risk},
            pillar_guide(N,Name,Description,Funding,Risk), Pillars),
    findall(_{field:Field,text:Text}, why_reason(Field,Text), Why),
    findall(_{name:Title,description:Detail}, knowledge_rule(Title,Detail), Rules).

knowledge_rule("Stabilità lavorativa", Text) :-
    employment_score(permanent, P), employment_score(temporary, T), employment_score(none, N),
    format(string(Text), "Tempo indeterminato ~2f · determinato ~2f · non occupato ~2f.", [P,T,N]).
knowledge_rule("Sostegno del partner", Text) :-
    partner_score(no, none, A), partner_score(yes, permanent, P),
    partner_score(yes, temporary, T), partner_score(yes, none, N),
    format(string(Text), "Assente ~2f · indeterminato ~2f · determinato ~2f · non occupato ~2f.", [A,P,T,N]).
knowledge_rule("Tolleranza alle perdite", Text) :-
    psych_score(sell, S), psych_score(worried_wait, W), psych_score(calm_wait, C),
    format(string(Text), "Vende ~2f · attende con preoccupazione ~2f · attende con calma ~2f.", [S,W,C]).
knowledge_rule("Punteggio per età", Text) :- age_bands(Bands), band_description("Età", Bands, Text).
knowledge_rule("Pesi della resilienza finanziaria", Text) :-
    resilience_weights(E,P,S,X,F,A),
    format(string(Text), "Lavoro ~2f · partner ~2f · risparmi ~2f · spese ~2f · famiglia ~2f · età ~2f.", [E,P,S,X,F,A]).
knowledge_rule("Indice combinato", Text) :-
    combined_weights(R,P),
    format(string(Text), "~2f × resilienza finanziaria + ~2f × tolleranza psicologica. L’indice descrive il profilo di rischio.", [R,P]).
knowledge_rule("Mesi del fondo emergenza", Text) :-
    emergency_bands(Bands), band_description("Resilienza", Bands, Text).
knowledge_rule("Orizzonte delle spese programmate", Text) :- why_reason(goals, Text).
knowledge_rule("Ordine di finanziamento", "Liquidità → fondo emergenza → spese programmate → investimenti di lungo periodo. Il nuovo surplus colma per primi i divari residui.").

band_description(Label, Bands, Text) :-
    findall(Part, (member(Limit-Value, Bands),
                   ( Limit == otherwise -> format(string(Part), "altrimenti ~w", [Value])
                   ; format(string(Part), "< ~w → ~w", [Limit,Value]) )), Parts),
    atomics_to_string(Parts, " · ", Body),
    format(string(Text), "~s, prima fascia applicabile: ~s.", [Label,Body]).

% Entries with the same product and identifier can belong to several
% categories. Retain all of their notes, source links and risk descriptions.
instruments_document(_{as_of:"2026-10-30", instruments:Instruments}) :-
    findall(Name-Id, instrument_example(_,Name,Id,_,_,_,_), Entries),
    list_to_set(Entries, Keys),
    maplist(product, Keys, Instruments).

product(Name-Id, Product) :-
    once(instrument_example(_,Name,Id,Metric,Value,_,_)),
    findall(Category, instrument_example(Category,Name,Id,_,_,_,_), RawCategories),
    sort(RawCategories, CategoryIds),
    findall(Title, (member(C, CategoryIds), category_description(C, Title, _)), Categories),
    findall(Warning, (member(C, CategoryIds), category_description(C, _, Warning)), Warnings),
    findall(P, (member(C, CategoryIds), recommended_category(P,C)), RawPillars),
    sort(RawPillars, Pillars),
    findall(Note, instrument_example(_,Name,Id,_,_,Note,_), RawNotes), list_to_set(RawNotes, Notes),
    findall(URL, instrument_example(_,Name,Id,_,_,_,URL), RawSources), list_to_set(RawSources, Sources),
    Product = _{name:Name, identifier:Id, metric:Metric, value:Value, categories:Categories,
                pillars:Pillars, notes:Notes, warnings:Warnings, sources:Sources}.
