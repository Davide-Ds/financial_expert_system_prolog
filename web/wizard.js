// All answers belong to one in-memory consultation. Only the API calls the inference engine.
const employment = {
  permanent: 'Contratto a tempo indeterminato',
  temporary: 'Contratto a tempo determinato',
  none: 'Non occupato'
};
const reactions = {
  sell: 'Venderei per evitare altre perdite',
  worried_wait: 'Aspetterei, ma sarei in pensiero',
  calm_wait: 'Aspetterei con tranquillità'
};
const steps = [
  ['Età', 'Quanti anni hai?', 'Inserisci la tua età in anni compiuti.'],
  ['Lavoro', 'Qual è la tua situazione lavorativa?', 'Scegli la condizione che descrive il tuo impiego attuale.'],
  ['Partner', 'Hai un partner?', 'Se hai un partner, indica anche il suo impiego e il suo reddito netto.'],
  ['Persone a carico', 'Quante persone sono a tuo carico?', 'Conta le persone che dipendono economicamente da te.'],
  ['Entrate', 'Quanto guadagni al mese?', 'Indica le tue entrate personali nette, escludendo il reddito del partner.'],
  ['Spese', 'Quali sono le tue spese mensili?', 'Somma le spese essenziali, come affitto, alimentari, trasporti e utenze.'],
  ['Patrimonio', 'Quanto hai già da parte?', 'Inserisci il patrimonio attualmente disponibile per il piano.'],
  ['Obiettivi', 'Quali spese vuoi programmare?', 'Aggiungi gli acquisti futuri che vuoi includere. Puoi proseguire anche senza obiettivi.'],
  ['Profilo di rischio', 'Come reagiresti a una perdita del 10%?', 'Immagina che il valore dei tuoi investimenti scenda improvvisamente del 10%.']
];
const groups = [
  {label: 'Profilo personale', end: 4},
  {label: 'Situazione finanziaria', end: 7},
  {label: 'Obiettivi e rischio', end: 9},
  {label: 'Riepilogo', end: 10}
];
const monthlyMax = 1_000_000_000;
const wealthMax = 100_000_000_000;
const euro = new Intl.NumberFormat('it-IT', {style: 'currency', currency: 'EUR'});
const numberFormat = new Intl.NumberFormat('it-IT');

function node(tag, className = '', text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

function button(text, className, action) {
  const result = node('button', className, text);
  result.type = 'button';
  result.addEventListener('click', action);
  return result;
}

function choices(key, title, labels, draft, change = () => {}) {
  const fieldset = node('fieldset', 'wiz-options');
  fieldset.append(node('legend', '', title));
  for (const [value, label] of Object.entries(labels)) {
    const row = node('label', 'wiz-option');
    const input = node('input');
    Object.assign(input, {type: 'radio', name: key, value, checked: draft[key] === value, required: true});
    input.addEventListener('change', () => {
      draft[key] = value;
      change();
    });
    row.append(input, node('span', '', label));
    fieldset.append(row);
  }
  return fieldset;
}

function field(data, key, label, options = {}) {
  const {min, max, unit, money = false} = options;
  const wrapper = node('label', 'wiz-field');
  const control = node('span', 'wiz-input-wrap');
  const input = node('input');
  input.type = min === undefined ? 'text' : 'number';
  input.name = key;
  input.value = data[key];
  input.required = true;
  if (input.type === 'number') {
    input.min = String(min);
    input.max = String(max);
    input.step = money ? '0.01' : '1';
    input.inputMode = money ? 'decimal' : 'numeric';
  }
  input.addEventListener('input', () => { data[key] = input.value; });
  wrapper.append(node('span', '', label));
  control.append(input);
  if (unit) {
    const suffix = node('span', 'wiz-unit', unit);
    suffix.setAttribute('aria-hidden', 'true');
    control.append(suffix);
    input.setAttribute('aria-label', label + ' (' + unit + ')');
  }
  wrapper.append(control);
  return wrapper;
}

function numberField(data, key, label, min, max, unit, money = false) {
  return field(data, key, label, {min, max, unit, money});
}

function validationMessage(input) {
  const validity = input.validity;
  if (validity.badInput) return 'Inserisci un numero valido.';
  if (validity.valueMissing) return input.type === 'radio' ? 'Seleziona una risposta per continuare.' : 'Completa il campo indicato.';
  if (input.type === 'text' && !input.value.trim()) return 'Inserisci un nome per questo obiettivo.';
  if (validity.rangeOverflow || validity.rangeUnderflow) {
    return 'Inserisci un valore compreso tra ' + numberFormat.format(input.min) + ' e ' + numberFormat.format(input.max) + '.';
  }
  if (validity.stepMismatch) return input.step === '1' ? 'Inserisci un numero intero.' : 'Inserisci un importo con al massimo due decimali.';
  return '';
}

function submission(draft) {
  return {
    age: Number(draft.age),
    employment: draft.employment,
    partner: draft.partner,
    partner_employment: draft.partner === 'yes' ? draft.partner_employment : 'none',
    partner_salary: draft.partner === 'yes' ? Number(draft.partner_salary) : 0,
    dependents: Number(draft.dependents),
    income: Number(draft.income),
    expenses: Number(draft.expenses),
    savings: Number(draft.savings),
    goals: draft.goals.map(goal => ({name: goal.name.trim(), amount: Number(goal.amount), years: Number(goal.years)})),
    psychological_risk: draft.psychological_risk
  };
}

function summaryValues(data) {
  return [
    data.age + ' anni',
    employment[data.employment],
    data.partner === 'yes' ? 'Sì · ' + employment[data.partner_employment] + ' · ' + euro.format(data.partner_salary) + ' al mese' : 'Nessun partner',
    String(data.dependents),
    euro.format(data.income),
    euro.format(data.expenses),
    euro.format(data.savings),
    data.goals.length ? data.goals.map(goal => goal.name + ' · ' + euro.format(goal.amount) + ' tra ' + goal.years + (goal.years === 1 ? ' anno' : ' anni')).join('\n') : 'Nessun obiettivo programmato',
    reactions[data.psychological_risk]
  ];
}

export function mountWizard(container, {onAnalyze, onCancel}) {
  let draft = {
    age: '', employment: '', partner: '', partner_employment: '', partner_salary: '',
    dependents: '', income: '', expenses: '', savings: '', goals: [], psychological_risk: ''
  };
  let step = 0;
  // Keep the reviewed answers intact when cancelling a single-field edit.
  let beforeEdit = null;
  let analyzing = false;

  function navigate(next) {
    step = next;
    render();
  }

  function goalsEditor() {
    const editor = node('div', 'wiz-goals');
    const list = node('div', 'wiz-goal-list');
    const add = button('Aggiungi obiettivo', 'wiz-secondary', () => {
      draft.goals.push({name: '', amount: '', years: ''});
      refresh();
      list.lastElementChild.querySelector('input').focus();
    });
    function refresh() {
      list.replaceChildren();
      if (!draft.goals.length) list.append(node('p', 'wiz-empty', 'Nessun obiettivo inserito.'));
      draft.goals.forEach((goal, index) => {
        const card = node('fieldset', 'wiz-goal');
        const title = 'Obiettivo ' + (index + 1);
        const remove = button('Rimuovi', 'wiz-link', () => {
          draft.goals.splice(index, 1);
          refresh();
          add.focus();
        });
        remove.setAttribute('aria-label', 'Rimuovi ' + title.toLowerCase());
        const fields = node('div', 'wiz-goal-fields');
        fields.append(
          field(goal, 'name', 'Nome dell’obiettivo'),
          numberField(goal, 'amount', 'Importo previsto', 0.01, wealthMax, '€', true),
          numberField(goal, 'years', 'Tra quanti anni?', 1, 150, 'anni')
        );
        card.append(node('legend', '', title), fields, remove);
        list.append(card);
      });
    }
    refresh();
    editor.append(list, add);
    return editor;
  }

  function partnerEditor() {
    const section = node('div');
    const more = node('div', 'wiz-partner');
    function details() {
      more.replaceChildren();
      if (draft.partner !== 'yes') return;
      more.append(choices('partner_employment', 'Situazione lavorativa del partner', employment, draft),
        numberField(draft, 'partner_salary', 'Reddito mensile netto del partner', 0, monthlyMax, '€', true));
    }
    section.append(choices('partner', 'Situazione familiare', {yes: 'Ho un partner', no: 'Non ho un partner'}, draft, details), more);
    details();
    return section;
  }

  function question() {
    switch (step) {
      case 0: return numberField(draft, 'age', 'Età', 18, 150, 'anni');
      case 1: return choices('employment', 'Situazione lavorativa', employment, draft);
      case 2: return partnerEditor();
      case 3: return numberField(draft, 'dependents', 'Numero di persone a carico', 0, 200);
      case 4: return numberField(draft, 'income', 'Entrate personali nette al mese', 0, monthlyMax, '€', true);
      case 5: return numberField(draft, 'expenses', 'Spese essenziali al mese', 0, monthlyMax, '€', true);
      case 6: return numberField(draft, 'savings', 'Patrimonio disponibile', 0, wealthMax, '€', true);
      case 7: return goalsEditor();
      case 8: return choices('psychological_risk', 'Reazione alla perdita', reactions, draft);
    }
  }

  function review() {
    const list = node('dl', 'wiz-review');
    summaryValues(submission(draft)).forEach((value, index) => {
      const row = node('div');
      const edit = button('Modifica', 'wiz-link', () => {
        beforeEdit = structuredClone(draft);
        navigate(index);
      });
      edit.setAttribute('aria-label', 'Modifica ' + steps[index][0].toLowerCase());
      const detail = node('dd');
      detail.append(node('span', '', value), edit);
      row.append(node('dt', '', steps[index][0]), detail);
      list.append(row);
    });
    return list;
  }

  function render(focus = true) {
    const isReview = step === steps.length;
    const outer = node('section', 'fe-wizard');
    const heading = node('h1', '', 'Nuova consulenza');
    const layout = node('div', 'wiz-layout');
    const rail = node('aside', 'wiz-rail');
    rail.setAttribute('aria-label', 'Fasi della consulenza');
    rail.append(node('h2', '', 'Il tuo percorso'));
    const phases = node('ol');
    const activeGroup = groups.findIndex(group => step < group.end);
    groups.forEach((group, index) => {
      const item = node('li');
      const marker = node('span', 'wiz-marker', index < activeGroup ? '✓' : String(index + 1));
      marker.setAttribute('aria-hidden', 'true');
      item.append(marker, node('span', '', group.label));
      if (index === activeGroup) item.setAttribute('aria-current', 'step');
      if (index < activeGroup) item.className = 'wiz-done';
      phases.append(item);
    });
    rail.append(phases);
    const form = node('form', 'wiz-panel');
    form.noValidate = true;
    const progressTitle = isReview ? 'Questionario completato' : 'Domanda ' + (step + 1) + ' di ' + steps.length;
    const progress = node('progress');
    progress.setAttribute('aria-label', progressTitle);
    progress.max = steps.length;
    progress.value = isReview ? steps.length : step + 1;
    const progressHeader = node('div', 'wiz-progress-label');
    progressHeader.append(node('span', '', progressTitle), node('span', '', isReview ? 'Riepilogo' : steps[step][0]));
    const title = node('h2', 'wiz-question', isReview ? 'Controlla le tue risposte' : steps[step][1]);
    title.tabIndex = -1;
    const description = node('p', 'wiz-description', isReview ? 'Verifica i dati prima di avviare il motore di inferenza.' : steps[step][2]);
    const feedback = node('p', 'wiz-feedback');
    feedback.id = 'wizard-feedback';
    feedback.setAttribute('role', 'alert');
    feedback.hidden = true;
    const actions = node('div', 'wiz-actions');
    const back = button('Indietro', 'wiz-secondary', () => {
      if (beforeEdit) {
        draft = beforeEdit;
        beforeEdit = null;
        navigate(steps.length);
      } else if (step > 0) navigate(step - 1);
      else onCancel();
    });
    const submit = node('button', 'wiz-primary', isReview ? 'Analizza il profilo' : beforeEdit ? 'Salva modifica' : 'Continua');
    submit.type = 'submit';
    actions.append(back, submit);
    form.append(progressHeader, progress, title, description, isReview ? review() : question(), feedback, actions);
    form.addEventListener('input', event => {
      if (event.target.hasAttribute('aria-invalid')) {
        event.target.removeAttribute('aria-invalid');
        event.target.removeAttribute('aria-describedby');
      }
      feedback.hidden = true;
    });
    form.addEventListener('submit', async event => {
      event.preventDefault();
      if (analyzing) return;
      if (!isReview) {
        for (const input of form.querySelectorAll('input')) {
          const error = validationMessage(input);
          if (error) {
            feedback.textContent = error;
            feedback.hidden = false;
            input.setAttribute('aria-invalid', 'true');
            input.setAttribute('aria-describedby', feedback.id);
            input.focus();
            return;
          }
        }
        const next = beforeEdit ? steps.length : step + 1;
        beforeEdit = null;
        navigate(next);
        return;
      }
      analyzing = true;
      feedback.hidden = true;
      form.setAttribute('aria-busy', 'true');
      submit.textContent = 'Analisi in corso…';
      for (const action of form.querySelectorAll('button')) action.disabled = true;
      try {
        await onAnalyze(submission(draft));
      } catch (error) {
        feedback.textContent = error.message || 'Analisi non disponibile. Riprova.';
        feedback.hidden = false;
      } finally {
        analyzing = false;
        form.removeAttribute('aria-busy');
        for (const action of form.querySelectorAll('button')) action.disabled = false;
        submit.textContent = 'Analizza il profilo';
      }
    });
    layout.append(form, rail);
    outer.append(heading, layout);
    container.replaceChildren(outer);
    if (focus) title.focus();
  }
  render(false);
}
