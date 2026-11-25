:- encoding(utf8).
:- module(web_server, [run_local/0, start_server/1, stop_server/1, analyze_profile/2]).
:- use_module(library(http/thread_httpd)).
:- use_module(library(http/http_dispatch)).
:- use_module(library(http/http_files)).
:- use_module(library(http/http_client), [http_read_data/3]).
:- use_module(library(http/http_header), [http_parse_header_value/3]).
:- use_module(library(http/http_json), [reply_json_dict/1, reply_json_dict/2]).
:- use_module(library(http/json), [json_read_dict/2]).
:- use_module(web_analysis, [analyze_profile/2]).
:- use_module(web_catalog).

% Resolve assets relative to the source file, including from the VS Code REPL.
:- prolog_load_context(directory, Dir),
   directory_file_path(Dir, web, Web),
   asserta(user:file_search_path(finexpert_assets, Web)).
:- http_handler(root(.), http_reply_from_files(finexpert_assets(.), []), [prefix]).
:- http_handler(root(api/analyze), analyze_request, [method(post)]).
:- http_handler(root('api/knowledge-base'), knowledge_request, [method(get)]).
:- http_handler(root(api/instruments), instruments_request, [method(get)]).

start_server(Port) :- http_server(http_dispatch, [port(localhost:Port)]).
stop_server(Port) :- http_stop_server(Port, []).

analyze_request(Request) :-
    catch(( read_profile(Request, Input),
            analyze_profile(Input, Result),
            format('Cache-Control: no-store~n'),
            reply_json_dict(Result) ),
          Error, api_error(Error)).

read_profile(Request, Input) :-
    ( select(content_type(Type), Request, Rest),
      http_parse_header_value(content_type, Type, media(application/json,_)) -> true
    ; throw(unsupported_media) ),
    % Read the complete UTF-8 body so trailing bytes / multiple JSON values
    % are rejected, including when a client reuses a keep-alive connection.
    catch(( http_read_data([content_type('application/json; charset=utf-8')|Rest],
                           Body, [to(string)]),
            setup_call_cleanup(open_string(Body, In),
                               read_single_json(In, Input), close(In)) ),
          _, throw(invalid_json)).

read_single_json(In, Input) :-
    json_read_dict(In, Input),
    read_string(In, _, Tail),
    ( string_codes(Tail, Codes), maplist(json_space, Codes) -> true ; throw(invalid_json) ).
json_space(Code) :- memberchk(Code, [9,10,13,32]).

api_error(unsupported_media) :- !,
    reply_json_dict(_{error:"Invia il profilo con Content-Type application/json."}, [status(415)]).
api_error(invalid_json) :- !,
    reply_json_dict(_{error:"Il corpo della richiesta deve contenere un solo documento JSON valido."}, [status(400)]).
api_error(invalid_profile(Field, Message)) :- !,
    reply_json_dict(_{error:Message, field:Field}, [status(400)]).
api_error(Error) :-
    print_message(error, Error),
    reply_json_dict(_{error:"Errore interno durante l’analisi."}, [status(500)]).

knowledge_request(_) :- knowledge_document(Data), reply_json_dict(Data).
instruments_request(_) :- instruments_document(Data), reply_json_dict(Data).

run_local :-
    start_server(8080),
    format(user_error, 'FinExpert: http://localhost:8080/ (Ctrl+C per terminare)~n', []),
    thread_get_message(stop).

