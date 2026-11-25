:- encoding(utf8).
:- module(web_tests, [run_web_tests/0]).
:- use_module(library(plunit)).
:- use_module(library(http/http_client)).
:- use_module(library(http/http_json)).
:- use_module(library(thread)).
:- use_module(web_server).
:- use_module(inference_engine).
:- use_module(interface, []).

run_web_tests :- run_tests(finexpert_http).

% Test the actual HTTP service on a free loopback port, independent of port 8080.
:- dynamic test_port/1.
open_fixture :- start_server(Port), assertz(test_port(Port)).
close_fixture :- retract(test_port(Port)), stop_server(Port).
url(Path, URL) :- test_port(Port), format(atom(URL), 'http://localhost:~d/api/~w', [Port,Path]).

profile(_{age:30,employment:"permanent",partner:"no",partner_employment:"none",
          partner_salary:0,dependents:0,income:2400,expenses:1300,savings:18200,
          goals:[],psychological_risk:"calm_wait"}).

post(Payload, Status, Result) :-
    url(analyze, URL),
    http_post(URL, Payload, Result, [status_code(Status), json_object(dict)]).
analyze(Input, Result) :- post(json(Input), Status, Result), assertion(Status =:= 200).

:- begin_tests(finexpert_http, [setup(open_fixture),cleanup(close_fixture)]).

test(same_as_terminal, [cleanup(reset_system)]) :-
    profile(P), Goals = [_{name:"Auto",amount:8000,years:3}],
    Input = P.put(_{partner:"yes",partner_employment:"temporary",partner_salary:1500,goals:Goals}),
    with_output_to(string(_),interface:demo(30,permanent,yes,temporary,1500,2400,1300,18200,
                                           [goal(1,"Auto",8000,3)],calm_wait)),
    analyze(Input, R),
    forall(member(Key,[financial_resilience,risk_tolerance,risk_index,monthly_surplus,emergency_months]),
           (get_fact(Key,V),get_dict(Key,R,Returned),assertion(abs(V-Returned)<1.0e-12))),
    forall(member(Key,[targets,allocations,monthly_allocations,remaining_gaps]),
           (get_fact(Key,Term), Term=..[_|Values],get_dict(Key,R,List),assertion(List==Values))),
    findall(Item, trace_step(Item,_,_,_), Items),
    findall(Key,(member(S,R.inference_trace),atom_string(Key,S.item)),Keys),
    assertion(Items == Keys).

test(no_income) :-
    profile(P), analyze(P.put(income,0),R),
    assertion(R.monthly_surplus =:= 0), assertion(R.monthly_allocations == [0,0,0,0]).

test(no_savings) :-
    profile(P), analyze(P.put(savings,0),R),
    assertion(R.allocations == [0,0,0,0]), assertion(R.monthly_allocations == [1100,0,0,0]).

test(all_zero_without_partner_or_goals) :-
    profile(P), analyze(P.put(_{income:0,expenses:0,savings:0}),R),
    assertion(R.goals == []), assertion(R.targets == [0,0,0]), assertion(R.savings =:= 0).

test(zero_expenses_and_decimal_amounts) :-
    profile(P), analyze(P.put(_{expenses:0,savings:19.95,income:1200.51}),R),
    assertion(R.targets == [0,0,0]),
    R.allocations=[0,0,0,Capital], assertion(abs(Capital-19.95)<1.0e-8),
    R.monthly_allocations=[0,0,0,Flow], assertion(abs(Flow-1200.51)<1.0e-8).

test(partner_salary_excluded_from_surplus) :-
    profile(P), analyze(P.put(_{partner:"yes",partner_employment:"permanent",partner_salary:7100}),R),
    assertion(R.monthly_surplus =:= 1100).

test(goals_across_horizon) :-
    profile(P), Goals = [_{name:"Università",amount:88,years:1},_{name:"B",amount:300,years:10},
                         _{name:"C",amount:1500,years:11}],
    analyze(P.put(goals,Goals),R), nth1(3,R.targets,388),
    R.goals=[A,B,C], assertion(A.name == "Università"),
    assertion(A.pillar == 3), assertion(B.pillar == 3), assertion(C.pillar == null).

test(invalid_inputs) :-
    profile(P),
    forall(member(Key-Value,[income-(-1),expenses-"80",savings-(-1),age-17,
           employment-"unknown",dependents-0.1,partner-"sometimes",psychological_risk-"invalid",
           goals-[_{name:" ",amount:20,years:2}],goals-[_{name:"A",amount:1,years:0}],
           goals-[_{name:"A",amount:(-1),years:10}]]),
           (post(json(P.put(Key,Value)), Status, Reply), assertion(Status == 400), assertion(string(Reply.error)))).

test(missing_field) :-
    profile(P), del_dict(income,P,_,Incomplete),
    post(json(Incomplete),400,R), assertion(R.field == "income").

test(malformed_body) :-
    forall(member(Body,["","{","[]","{} trailing","{}{}"]),
           (string_codes(Body,Codes), post(codes('application/json',Codes),400,R), assertion(string(R.error)))).

test(wrong_media_type) :-
    post(codes('text/plain',[123,125]),415,R), assertion(string(R.error)).

test(repeated_analyses) :-
    profile(P), analyze(P,R1), analyze(P.put(_{savings:0,psychological_risk:"sell"}),R2), analyze(P,R3),
    assertion(R1 =@= R3), assertion(R2.allocations == [0,0,0,0]), assertion(R2.risk_tolerance =:= 0).

test(concurrent_requests) :-
    numlist(1,24,Ids), concurrent_maplist(check_isolation,Ids).

test(catalog_unique_and_knowledge_available) :-
    url(instruments,U),http_get(U,C,[json_object(dict)]),
    findall(Name-Id,(member(I,C.instruments),Name=I.name,Id=I.identifier),Pairs),
    sort(Pairs,Unique),length(Pairs,N),length(Unique,N),assertion(N>0),
    url('knowledge-base',K),http_get(K,KB,[json_object(dict)]), length(KB.pillars,4),
    assertion(KB.why\==[]),assertion(KB.rules\==[]).

:- end_tests(finexpert_http).

check_isolation(Id) :-
    profile(P), Savings is Id*777, Income is 1300+Id*23,
    format(string(Name),'Richiesta ~d',[Id]),
    Input=P.put(_{savings:Savings,income:Income,goals:[_{name:Name,amount:Id,years:3}]}),
    analyze(Input,R),
    assertion(R.savings =:= Savings), assertion(R.monthly_surplus =:= Id*23),
    R.goals=[Goal], assertion(Goal.name == Name),
    sum_list(R.allocations,Total), assertion(Total =:= Savings).

