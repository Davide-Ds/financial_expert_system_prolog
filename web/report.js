// The API owns the plan. Ratios in this module only describe returned amounts.
const pillars = [
  { name: "Liquidità", short: "Liquidità", icon: "wallet", color: "#64748B", purpose: "Denaro disponibile per le spese essenziali del mese." },
  { name: "Fondo emergenza", short: "Emergenza", icon: "shield", color: "#0D9488", purpose: "Una riserva accessibile per gli imprevisti e le interruzioni del reddito." },
  { name: "Obbligazioni per obiettivi", short: "Obiettivi", icon: "flag", color: "#2563EB", purpose: "Capitale destinato agli acquisti programmati con un orizzonte da 1 a 10 anni." },
  { name: "Azionario di lungo periodo", short: "Lungo periodo", icon: "trending-up", color: "#8B5CF6", purpose: "Capitale residuo destinato a un orizzonte superiore a dieci anni." }
];

const euroFormat = new Intl.NumberFormat("it-IT", { style: "currency", currency: "EUR", minimumFractionDigits: 0, maximumFractionDigits: 2, useGrouping: true });
const percentFormat = new Intl.NumberFormat("it-IT", { style: "percent", maximumFractionDigits: 1 });
const scoreFormat = new Intl.NumberFormat("it-IT", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const euro = n => euroFormat.format(n);
const share = (value, total) => total > 0 ? value / total : 0;
const escape = value => String(value).replace(/[&<>"']/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char]));
const icon = name => `<i data-lucide="${name}" aria-hidden="true"></i>`;
const heading = (title, description) => `<header class="fr-heading"><h1>${title}</h1><p>${description}</p></header>`;
const shell = (el, html) => {
  el.innerHTML = `<div class="fr-report">${html}</div>`;
  window.lucide?.createIcons();
};

function kpi(label, value, note, glyph, tone) {
  return `<article class="fr-card fr-kpi"><div class="fr-line"><span>${label}</span><span class="fr-icon fr-${tone}">${icon(glyph)}</span></div><strong>${value}</strong><small>${note}</small></article>`;
}

function allocationChart(result) {
  let offset = 0;
  const arcs = result.allocations.map((amount, index) => {
    const length = 100 * share(amount, result.savings);
    if (!length) return "";
    const start = offset;
    offset += length;
    return `<circle cx="80" cy="80" r="63" pathLength="100" fill="none" stroke="${pillars[index].color}" stroke-width="16" stroke-dasharray="${length} 100" stroke-dashoffset="${-start}" transform="rotate(-90 80 80)"/>`;
  }).join("");
  return `<section class="fr-card fr-chart-panel"><h2>Distribuzione del patrimonio</h2><p class="fr-sub">Risparmi già disponibili, ripartiti per pilastro.</p>
    <div class="fr-donut-layout"><div class="fr-donut"><svg viewBox="0 0 160 160" aria-hidden="true"><circle cx="80" cy="80" r="63" fill="none" stroke="#E8EDF4" stroke-width="16"/>${arcs}</svg>
    <div class="fr-donut-total"><small>Totale</small><strong>${euro(result.savings)}</strong></div></div>
    <ul class="fr-legend">${pillars.map((p, i) => `<li><span class="fr-dot" style="--pc:${p.color}"></span><span>${p.short}</span><b>${euro(result.allocations[i])}</b><small>${percentFormat.format(share(result.allocations[i],result.savings))}</small></li>`).join("")}</ul></div></section>`;
}

function surplusPlan(result) {
  const rows = pillars.map((p,i) => {
    const amount = result.monthly_allocations[i];
    return `<li style="--pc:${p.color}"><div class="fr-line"><span>${p.short}</span><b>${euro(amount)}</b></div>
      <div class="fr-track" aria-hidden="true"><span style="width:${100 * share(amount,result.monthly_surplus)}%"></span></div>
      ${i < 3 ? `<small>Divario dopo il versamento · ${euro(result.remaining_gaps[i])}</small>` : ""}</li>`;
  }).join("");
  return `<section class="fr-card"><h2>Piano del prossimo mese</h2><p class="fr-sub">${result.monthly_surplus === 0 ? "Nessun surplus disponibile per nuovi versamenti." : `Distribuzione dei nuovi ${euro(result.monthly_surplus)} disponibili.`}</p><ul class="fr-month">${rows}</ul></section>`;
}

function allocationCards(result) {
  return pillars.map((p, i) => {
    const amount = result.allocations[i], target = result.targets[i];
    const progress = target > 0 ? share(amount,target) : null;
    return `<article class="fr-card fr-pillar" style="--pc:${p.color}"><div class="fr-pillar-head"><span class="fr-icon">${icon(p.icon)}</span><small>Pilastro ${i+1}</small></div>
      <h3>${p.name}</h3><p class="fr-sub">${p.purpose}</p><strong class="fr-sum">${euro(amount)}</strong>
      ${i < 3 ? `<div class="fr-line"><small>Target ${euro(target)}</small><b>${progress === null ? "Nessun importo richiesto" : percentFormat.format(progress)}</b></div>
      <div class="fr-track" aria-hidden="true"><span style="width:${100 * (progress ?? 0)}%"></span></div><small>Ancora da coprire · ${euro(result.current_gaps[i])}</small>`
      : `<p class="fr-sub">Il modello assegna qui il residuo senza fissare un target.</p>`}
      <div class="fr-actions"><button type="button" class="fr-link" data-destination="pillars" data-pillar="${i+1}">Dettaglio del pilastro ${icon("arrow-right")}</button>
      <button type="button" class="fr-why" data-destination="explain" data-pillar="${i+1}">${icon("git-branch")} Perché questa allocazione?</button></div></article>`;
  }).join("");
}

function goalsTable(goals) {
  if (!goals.length) return '<p class="fr-sub">Nessun acquisto futuro indicato nel questionario.</p>';
  return `<div class="fr-scroll"><table><thead><tr><th>Obiettivo</th><th>Importo</th><th>Orizzonte</th><th>Trattamento nel piano</th></tr></thead><tbody>${goals.map(goal => `<tr><th scope="row">${escape(goal.name)}</th><td>${euro(goal.amount)}</td><td>${goal.years} ${goal.years === 1 ? "anno" : "anni"}</td><td>${goal.pillar === 3 ? "Contribuisce al target del Pilastro 3" : "Fuori dal target del Pilastro 3. Nessuna somma assegnata al singolo obiettivo."}</td></tr>`).join("")}</tbody></table></div>`;
}

export function renderDashboard(el, result, navigate) {
  shell(el, `${heading("Dashboard finanziaria", "La ripartizione dei tuoi risparmi e il piano per il prossimo mese.")}
    <div class="fr-kpis">
      ${kpi("Patrimonio disponibile", euro(result.savings), "Risparmi attuali", "wallet", "blue")}
      ${kpi("Surplus mensile", euro(result.monthly_surplus), "Disponibile per il prossimo mese", "circle-dollar-sign", "teal")}
      ${kpi("Resilienza finanziaria", scoreFormat.format(result.financial_resilience), "Punteggio euristico su 1", "shield", "slate")}
      ${kpi("Indice di rischio", scoreFormat.format(result.risk_index), "Indice combinato su 1", "activity", "purple")}
    </div>
    <p class="fr-note">${icon("info")} Resilienza e rischio sono punteggi descrittivi su scala 0–1. Non esprimono probabilità o rendimenti. L’indice combinato non modifica gli importi assegnati.</p>
    <div class="fr-plan">${allocationChart(result)}${surplusPlan(result)}</div>
    <section><h2 class="fr-section-title">I tuoi quattro pilastri</h2><div class="fr-allocations">${allocationCards(result)}</div></section>
    <section class="fr-card"><h2>Obiettivi programmati</h2>${goalsTable(result.goals)}</section>`);
  el.querySelectorAll("button[data-destination]").forEach(button => button.addEventListener("click", () => {
    navigate(button.dataset.destination, Number(button.dataset.pillar));
  }));
}

export function renderPillars(el,kb,detail) {
  shell(el, `${heading("I quattro pilastri", "Il motore finanzia ogni priorità con i risparmi rimasti dopo la precedente.")}
  <nav class="fr-priorities" aria-label="Ordine di finanziamento">${pillars.map((p,i) => `<button type="button" data-guide="${i+1}"><span class="fr-dot" style="--pc:${p.color}"></span>${p.short}</button>${i<3?icon("chevron-right"):""}`).join("")}</nav>
  <div class="fr-guides">${kb.pillars.map(entry => {
    const p = pillars[entry.id-1];
    return `<article class="fr-card fr-guide" id="fr-guide-${entry.id}" tabindex="-1" style="--pc:${p.color}"><div class="fr-pillar-head"><span class="fr-icon">${icon(p.icon)}</span><small>Priorità ${entry.id} di 4</small></div><h2>${escape(entry.name)}</h2><p>${escape(entry.description)}</p><h3>Come viene finanziato</h3><p>${escape(entry.funding)}</p><h3>Rischi da considerare</h3><p>${escape(entry.risk)}</p></article>`;
  }).join("")}</div>`);
  const focusGuide = id => {
    const guide = el.querySelector(`#fr-guide-${Number(id)}`);
    if (guide) guide.focus();
  };
  el.querySelectorAll("[data-guide]").forEach(button => button.addEventListener("click", () => focusGuide(button.dataset.guide)));
  if (detail) focusGuide(detail);
}

function sourceLink(raw, index) {
  try {
    const url = new URL(raw);
    if (!["http:", "https:"].includes(url.protocol)) return "";
    return `<a href="${escape(url.href)}" target="_blank" rel="noopener noreferrer">Fonte ${index+1} · ${escape(url.hostname.replace(/^www\./,""))} ${icon("external-link")}</a>`;
  } catch {
    return "";
  }
}

function instrumentRow(item) {
  const categories = item.categories.map(x=>escape(x.replaceAll("_"," "))).join(" · ");
  return `<details class="fr-product"><summary><span><b>${escape(item.name)}</b><small>${categories}</small></span><i data-lucide="chevron-down" aria-hidden="true"></i></summary>
    <div class="fr-product-body"><dl class="fr-meta"><div><dt>Identificativo</dt><dd>${escape(item.identifier)}</dd></div><div><dt>${escape(item.metric)}</dt><dd>${escape(item.value)}</dd></div>
    <div><dt>Pilastri associati</dt><dd>${item.pillars.map(id=>escape(pillars[id-1].short)).join(", ")}</dd></div></dl>
    <h4>Caratteristiche</h4>${item.notes.map(note=>`<p>${escape(note)}</p>`).join("")}
    ${item.warnings.length ? `<h4>Rischi e avvertenze</h4>${item.warnings.map(note=>`<p>${escape(note)}</p>`).join("")}` : ""}
    <div class="fr-sources">${item.sources.map(sourceLink).join("")}</div></div></details>`;
}

export function renderInstruments(el, catalog) {
  const {instruments, as_of} = catalog;
  const date = new Intl.DateTimeFormat("it-IT", {day:"numeric", month:"long", year:"numeric", timeZone:"UTC"}).format(new Date(as_of+"T00:00:00Z"));
  shell(el, `${heading("Strumenti finanziari", "Scegli un pilastro per vedere esempi di strumenti finanziari, costi e rischi.")}
    <div class="fr-notice">${icon("info")}<p>Esempi a scopo didattico, senza raccomandazioni di acquisto. Dati del catalogo al <b>${escape(date)}</b>. Verifica condizioni e costi nella fonte.</p></div>
    <div class="fr-switch" role="group" aria-label="Filtra gli strumenti per pilastro"><button type="button" data-filter="0" aria-pressed="true">Tutti</button>${pillars.map((p,i)=>`<button type="button" data-filter="${i+1}" aria-pressed="false">${p.short}</button>`).join("")}</div>
    <div class="fr-catalog" aria-live="polite"></div>`);
  const list = el.querySelector(".fr-catalog");
  function filter(id) {
    el.querySelectorAll("[data-filter]").forEach(b=>b.setAttribute("aria-pressed",String(Number(b.dataset.filter)===id)));
    list.innerHTML = pillars.map((p,i)=>{
      const pillarId = i+1;
      if (id && id !== pillarId) return "";
      // In the full catalog, file shared products under their earliest priority.
      // Filtering a pillar shows all its products, including shared instruments.
      const items = instruments.filter(item => id ? item.pillars.includes(id) : Math.min(...item.pillars)===pillarId);
      return `<section class="fr-card"><div class="fr-catalog-title" style="--pc:${p.color}"><span class="fr-icon">${icon(p.icon)}</span><div><small>Pilastro ${pillarId}</small><h2>${p.name}</h2></div></div>${items.map(instrumentRow).join("")}</section>`;
    }).join("");
    window.lucide?.createIcons();
  }
  el.querySelectorAll("[data-filter]").forEach(b=>b.addEventListener("click",()=>filter(Number(b.dataset.filter))));
  filter(0);
}

const fieldLabels = {
  age: "Età", employment: "Situazione lavorativa", partner: "Presenza di un partner",
  partner_employment: "Lavoro del partner", partner_salary: "Stipendio del partner",
  dependents: "Persone a carico", income: "Entrate personali", expenses: "Spese essenziali",
  savings: "Patrimonio disponibile", goals: "Obiettivi programmati", psychological_risk: "Reazione alle perdite"
};
const traceLabels = {
  employment_score:"Stabilità lavorativa", partner_score:"Supporto del partner", savings_score:"Copertura delle spese",
  expense_score:"Sostenibilità delle spese", family_score:"Carichi familiari", age_score:"Contesto anagrafico",
  financial_resilience:"Resilienza finanziaria", risk_tolerance:"Tolleranza psicologica", risk_index:"Indice di rischio combinato",
  monthly_surplus:"Surplus mensile", emergency_months:"Copertura di emergenza", allocations:"Allocazione del patrimonio",
  monthly_allocations:"Allocazione del surplus"
};

function traceValue(step) {
  if (Array.isArray(step.value)) return step.value.map((n,i)=>`P${i+1} · ${euro(n)}`).join(" / ");
  if (step.item === "monthly_surplus") return euro(step.value);
  if (step.item === "emergency_months") return step.value+" mesi";
  return new Intl.NumberFormat("it-IT",{ maximumSignificantDigits:9 }).format(step.value);
}

export function renderExplain(el, result, kb, detail) {
  shell(el, `${heading("Explainable AI", "Segui il percorso dai dati del questionario agli importi del piano.")}
    <div class="fr-switch" role="group" aria-label="Modalità di spiegazione"><button type="button" data-mode="why" aria-pressed="true">WHY · Motivazioni</button><button type="button" data-mode="how" aria-pressed="false">HOW · Inferenze</button><button type="button" data-mode="kb" aria-pressed="false">Knowledge Base</button></div>
    <section class="fr-card fr-explain-content"></section>`);
  const content = el.querySelector(".fr-explain-content");
  const selected = Number(detail) || 1;
  const whyMarkup = () => `<h2>Perché questa allocazione?</h2>
    <div class="fr-answer-grid">${pillars.map((p,i)=>`<details class="fr-answer" ${i+1 === selected ? "open" : ""}><summary><span class="fr-dot" style="--pc:${p.color}"></span><b>${p.short}</b><span>${euro(result.allocations[i])}</span>${icon("chevron-down")}</summary><p>${escape(result.pillar_explanations[i])}</p></details>`).join("")}</div>
    <h2 class="fr-section-title">Perché il sistema usa questi dati?</h2>${kb.why.map(x=>`<details class="fr-product"><summary><b>${escape(fieldLabels[x.field] || x.field)}</b>${icon("chevron-down")}</summary><p>${escape(x.text)}</p></details>`).join("")}`;
  const howMarkup = () => `<h2>Traccia dell’inferenza</h2><p class="fr-sub">Passaggi registrati da Prolog durante questa consulenza, in ordine di esecuzione.</p><ol class="fr-trace">${result.inference_trace.map((step,i)=>`<li><span class="fr-index" aria-hidden="true">${i+1}</span><details class="fr-product" ${i===0?"open":""}><summary><span><b>${escape(traceLabels[step.item] || step.item)}</b><small>${escape(step.item)}</small></span><strong>${escape(traceValue(step))}</strong>${icon("chevron-down")}</summary><dl class="fr-trace-detail"><dt>Motivazione</dt><dd>${escape(step.why)}</dd><dt>Regola eseguita</dt><dd>${escape(step.how)}</dd></dl></details></li>`).join("")}</ol>`;
  const kbMarkup = () => `<h2>Regole e pesi del sistema</h2><p class="fr-sub">Parametri del modello restituiti dalla base di conoscenza Prolog.</p><dl class="fr-rules">${kb.rules.map(rule=>`<div><dt>${escape(rule.name)}</dt><dd>${escape(rule.description)}</dd></div>`).join("")}</dl>`;
  function mode(name) {
    el.querySelectorAll("[data-mode]").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.mode===name)));
    content.innerHTML = name==="why" ? whyMarkup() : name==="how" ? howMarkup() : kbMarkup();
    window.lucide?.createIcons();
  }
  el.querySelectorAll("[data-mode]").forEach(b=>b.addEventListener("click",()=>mode(b.dataset.mode)));
  mode("why");
}
