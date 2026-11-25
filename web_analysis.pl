:- encoding(utf8).
:- module(web_analysis, [analyze_profile/2]).
:- use_module(inference_engine).
:- use_module(knowledge_base, [goal_in_horizon/1]).
:- use_module(explanation, [allocation_reason/2]).

% HTTP workers have separate facts and traces. Clean the worker before and
% after every request, including failures, because HTTP threads are reused.
analyze_profile(Input, Result) :-
    validated_profile(Input, Profile),
    setup_call_cleanup(reset_system,
                       once((commit_profile(Profile), infer, collect_results(Result))),
                       reset_system).

validated_profile(D, Profile) :-
    ( is_dict(D) -> true ; invalid(profile, "È richiesto un oggetto JSON.") ),
    integer_field(D, age, 18, 150, Age),
    Occupations = [permanent,temporary,none],
    enum_field(D, employment, Occupations, Employment),
    enum_field(D, partner, [yes,no], Partner),
    enum_field(D, partner_employment, Occupations, PartnerEmployment),
    money_field(D, partner_salary, 1000000000, Salary),
    ( Partner == yes -> true
    ; PartnerEmployment == none, Salary =:= 0 -> true
    ; invalid(partner, "In assenza di partner, usa occupazione none e stipendio zero.") ),
    integer_field(D, dependents, 0, 200, Dependents),
    money_field(D, income, 1000000000, Income),
    money_field(D, expenses, 1000000000, Expenses),
    money_field(D, savings, 100000000000, Savings),
    required(D, goals, RawGoals),
    ( is_list(RawGoals) -> validate_goals(RawGoals, 1, Goals)
    ; invalid(goals, "Gli obiettivi devono essere una lista.") ),
    enum_field(D, psychological_risk, [sell,worried_wait,calm_wait], Psychology),
    Profile = profile{age:Age, employment:Employment, partner:Partner,
                      partner_employment:PartnerEmployment, partner_salary:Salary,
                      dependents:Dependents, income:Income, expenses:Expenses,
                      savings:Savings, goals:Goals, psychological_risk:Psychology}.

validate_goals([], _, []).
validate_goals([D|Rest], N, [goal(N,Name,Amount,Years)|Goals]) :-
    ( is_dict(D) -> true ; invalid(goals, "Ogni obiettivo deve essere un oggetto.") ),
    required(D, name, RawName),
    ( string(RawName), normalize_space(string(Name), RawName), Name \== "" -> true
    ; invalid(name, "Inserisci il nome dell’obiettivo.") ),
    money_field(D, amount, 100000000000, Amount),
    ( Amount > 0 -> true ; invalid(amount, "L’importo dell’obiettivo deve essere positivo.") ),
    integer_field(D, years, 1, 150, Years),
    Next is N + 1,
    validate_goals(Rest, Next, Goals).

required(D, Key, Value) :-
    ( get_dict(Key, D, Value) -> true ; invalid(Key, "Campo obbligatorio mancante.") ).

integer_field(D, Key, Min, Max, Value) :-
    required(D, Key, Value),
    ( integer(Value), between(Min, Max, Value) -> true
    ; format(string(Message), "Inserisci un intero da ~d a ~d.", [Min,Max]), invalid(Key, Message) ).

money_field(D, Key, Max, Value) :-
    required(D, Key, Input),
    ( number(Input), Input >= 0, Input =< Max -> Value is round(Input*100)/100
    ; format(string(Message), "Inserisci un importo da 0 a ~d euro.", [Max]), invalid(Key, Message) ).

enum_field(D, Key, Allowed, Value) :-
    required(D, Key, Input),
    ( string(Input), member(Value, Allowed), atom_string(Value, Input) -> true
    ; invalid(Key, "Scelta non ammessa.") ).

invalid(Field, Reason) :- throw(invalid_profile(Field, Reason)).

collect_results(Result) :-
    get_fact(savings, Savings), get_fact(financial_resilience, Resilience),
    get_fact(risk_tolerance, Tolerance), get_fact(risk_index, Risk),
    get_fact(monthly_surplus, Surplus), get_fact(emergency_months, Months),
    get_fact(targets, targets(T1,T2,T3)),
    get_fact(allocations, allocation(A1,A2,A3,A4)),
    get_fact(monthly_allocations, allocation(M1,M2,M3,M4)),
    get_fact(current_gaps, gaps(G1,G2,G3)),
    get_fact(remaining_gaps, gaps(R1,R2,R3)),
    get_fact(goals, RawGoals), maplist(goal_json, RawGoals, Goals),
    findall(Entry, trace_entry(Entry), Trace),
    findall(Text, (between(1,4,Id), allocation_reason(Id,Text)), Reasons),
    Result = _{savings:Savings, financial_resilience:Resilience, risk_tolerance:Tolerance,
               risk_index:Risk, monthly_surplus:Surplus, emergency_months:Months,
               targets:[T1,T2,T3], allocations:[A1,A2,A3,A4],
               monthly_allocations:[M1,M2,M3,M4], remaining_gaps:[R1,R2,R3],
               current_gaps:[G1,G2,G3], inference_trace:Trace, goals:Goals,
               pillar_explanations:Reasons}.

goal_json(goal(_,Name,Amount,Years), _{name:Name,amount:Amount,years:Years,pillar:Pillar}) :-
    ( goal_in_horizon(Years) -> Pillar = 3 ; Pillar = null ).

trace_entry(_{item:Item,value:Value,why:Why,how:How}) :-
    trace_step(Item, Raw, Why, How),
    ( Raw = allocation(A,B,C,D) -> Value = [A,B,C,D] ; Value = Raw ).
