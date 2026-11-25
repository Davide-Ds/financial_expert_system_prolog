:- module(inference_engine, [infer/0, reset_system/0, commit_profile/1, put_fact/2, get_fact/2, trace_step/4]).
:- use_module(knowledge_base).
:- thread_local wm/2.
:- thread_local trace_step/4.


% =========================================================
% WORKING MEMORY
% =========================================================
reset_system :- retractall(wm(_, _)), retractall(trace_step(_, _, _, _)).
put_fact(Key, Value) :- assertz(wm(Key, Value)).
get_fact(Key, Value) :- wm(Key, Value).

% Both interfaces pass a complete, validated profile to the same entry point.
commit_profile(D) :-
    forall(member(Key, [age,employment,partner,partner_employment,partner_salary,
                        dependents,income,expenses,savings,goals,psychological_risk]),
           (get_dict(Key, D, Value), put_fact(Key, Value))).


% =========================================================
% INFERENCE ENGINE
% =========================================================

infer :- employment, partner, savings_score, expense_score, family_score,
         calculate_age_score, resilience, psychology, combined, surplus,
         emergency, allocation, monthly_surplus_allocation.


% ---------------------------------------------------------
% Employment
% ---------------------------------------------------------
employment :- wm(employment, Employment), employment_score(Employment, Score),
              assertz(wm(employment_score, Score)),
              tr(employment_score, Score, 'Employment stability', 'permanent=1.00, temporary=0.55, none=0.10').


% ---------------------------------------------------------
% Partner
% ---------------------------------------------------------
partner :- wm(partner, Partner), wm(partner_employment, PartnerEmployment),
           partner_score(Partner, PartnerEmployment, Score),
           assertz(wm(partner_score, Score)),
           tr(partner_score, Score, 'Partner support', 'permanent=0.20, temporary=0.10, otherwise=0').


% ---------------------------------------------------------
% Savings coverage
% ---------------------------------------------------------
savings_score :- wm(savings, Savings), wm(expenses, Expenses),
                 (Expenses =< 0 -> Score = 1.0,
                   How = 'expenses <= 0, therefore savings coverage is maximal';
                   Months is min(12, Savings/Expenses), Score is min(1.0, Months/12),
                   How = 'min(1, months covered / 12)'),
                 assertz(wm(savings_score, Score)),
                 tr(savings_score, Score, 'Savings coverage', How).

% ---------------------------------------------------------
% Expense resilience
% ---------------------------------------------------------
expense_score :- wm(income, Income), wm(expenses, Expenses),
                 (Income =< 0 -> Score = 0.0, 
                   How = 'income <= 0, therefore expense resilience = 0';
                   Score is 1 - min(1, Expenses/Income), 
                   How = '1 - min(1, expenses / income)'),
                 assertz(wm(expense_score, Score)),
                 tr(expense_score, Score, 'Essential expenses versus personal income', How).

% ---------------------------------------------------------
% Family
% ---------------------------------------------------------
family_score :- wm(dependents, Dependents), Score is max(0, 1 - min(1, Dependents / 4)),
                assertz(wm(family_score, Score)),
                tr(family_score, Score, 'Number of dependents', '1 - min(1, dependents / 4)').


% ---------------------------------------------------------
% Age
% ---------------------------------------------------------
calculate_age_score :- wm(age, Age), age_score(Age, Score),
                       assertz(wm(age_score, Score)),
                       tr(age_score, Score, 'Age context', 'small heuristic weight').


% ---------------------------------------------------------
% Financial resilience
% ---------------------------------------------------------
resilience :- wm(employment_score, Employment), wm(partner_score, Partner),
              wm(savings_score, Savings), wm(expense_score, Expenses),
              wm(family_score, Family), wm(age_score, Age),
              resilience_weights(WE, WP, WS, WX, WF, WA),
              Value0 is WE*Employment + WP*Partner + WS*Savings + WX*Expenses + WF*Family + WA*Age,
              Value is max(0, min(1, Value0)),
              assertz(wm(financial_resilience, Value)),
              tr(financial_resilience, Value, 'Objective financial situation',
                'weighted employment/partner/savings/expenses/family/age'
                ).


% ---------------------------------------------------------
% Psychological risk tolerance
% ---------------------------------------------------------
psychology :- wm(psychological_risk, Profile),
              psych_score(Profile, Value),
              assertz(wm(risk_tolerance, Value)),
              tr(risk_tolerance, Value, 'Reaction to a >=10% loss', 
              'sell=0.00, worried_wait=0.50, calm_wait=1.00').


% ---------------------------------------------------------
% Combined index
% ---------------------------------------------------------
combined :- wm(financial_resilience, Financial),
            wm(risk_tolerance, Psychological),
            combined_weights(WF, WP), Value is WF*Financial + WP*Psychological,
            assertz(wm(risk_index, Value)),
            tr(risk_index, Value, 'Financial resilience and psychological tolerance',
                'weighted combination of resilience and risk tolerance').


% ---------------------------------------------------------
% Monthly surplus
% ---------------------------------------------------------
surplus :- wm(income, Income),
           wm(expenses, Expenses),
           Value is max(0, Income - Expenses),
           assertz(wm(monthly_surplus, Value)),
           tr(monthly_surplus, Value, 'Personal income minus essential expenses', 
              'max(0, income - expenses)').


% ---------------------------------------------------------
% Emergency fund
% ---------------------------------------------------------
emergency :- wm(financial_resilience, Resilience),
             emergency_months(Resilience, Months),
             assertz(wm(emergency_months, Months)),
             tr(emergency_months, Months, 'Financial resilience', 
                '3/4/6/9/12 month heuristic bands').


% ---------------------------------------------------------
% Total future goals
% ---------------------------------------------------------
goal_total(Total) :- wm(goals, Goals),
                     findall(Amount, (member(goal(_, _, Amount, Years), Goals), goal_in_horizon(Years)), Amounts),
                     sum_list(Amounts, Total).


% ---------------------------------------------------------
% Four-pillar allocation of savings
% ---------------------------------------------------------
allocation :- wm(expenses, Expenses), wm(emergency_months, EmergencyMonths),
              wm(savings, Savings), goal_total(GoalTotal),
              Target1 is Expenses, Target2 is Expenses * EmergencyMonths, Target3 is GoalTotal, % Recommended targets
              Allocation1 is min(Savings, Target1), Remaining1 is Savings - Allocation1,        % Pillar 1
              Allocation2 is min(Remaining1, Target2), Remaining2 is Remaining1 - Allocation2,  % Pillar 2
              Allocation3 is min(Remaining2, Target3), Remaining3 is Remaining2 - Allocation3,  % Pillar 3
              Allocation4 is max(0, Remaining3),                                                % Pillar 4
              assertz(wm(targets, targets(Target1, Target2, Target3))),
              assertz(wm(allocations, allocation(Allocation1, Allocation2, Allocation3, Allocation4))),
              tr(allocations, allocation(Allocation1, Allocation2, Allocation3, Allocation4),
                 'Four-pillar allocation', 'current savings: P1 -> P2 -> P3 -> P4').


% =========================================================
% NEXT MONTH SURPLUS ALLOCATION
% =========================================================
monthly_surplus_allocation :- wm(monthly_surplus, MonthlySurplus),
                            % Targets and allocations from current savings
                              wm(targets, targets(T1, T2, T3)),
                              wm(allocations, allocation(A1, A2, A3, _A4)),
                              % Remaining amounts needed to reach each target
                              Gap1 is max(0, T1 - A1), Gap2 is max(0, T2 - A2), Gap3 is max(0, T3 - A3),
                              assertz(wm(current_gaps, gaps(Gap1, Gap2, Gap3))),
                              % Allocate next month's available surplus
                              M1 is min(MonthlySurplus, Gap1), Remaining1 is MonthlySurplus - M1,
                              M2 is min(Remaining1, Gap2), Remaining2 is Remaining1 - M2,
                              M3 is min(Remaining2, Gap3), Remaining3 is Remaining2 - M3,
                              M4 is max(0, Remaining3),
                              % Store projected monthly allocation
                              assertz(wm(monthly_allocations, allocation(M1, M2, M3, M4))),
                              % Store any remaining target gaps after next month
                              NewGap1 is max(0, Gap1 - M1), NewGap2 is max(0, Gap2 - M2), NewGap3 is max(0, Gap3 - M3),
                              assertz(wm(remaining_gaps, gaps(NewGap1, NewGap2, NewGap3))),
                              tr(monthly_allocations, allocation(M1, M2, M3, M4),
                                'Projected allocation of next month cash flow surplus',
                                'Fill unmet targets in priority order: P1 -> P2 -> P3 -> P4').


% =========================================================
% TRACE
% =========================================================
tr(Item, Value, Why, How) :- assertz(trace_step(Item, Value, Why, How)).
