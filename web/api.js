// Validate the transport contract before mounting a view. Inference belongs to Prolog.
const isNumber = Number.isFinite;
const isText = value => typeof value === "string";
const list = (value, check) => Array.isArray(value) && value.every(check);
const numbers = (value, length) => list(value, isNumber) && value.length === length;
const strings = value => list(value, isText);
const object = value => value !== null && typeof value === "object" && !Array.isArray(value);

function validReport(data) {
  const numericKeys = ["savings", "financial_resilience", "risk_tolerance", "risk_index", "monthly_surplus", "emergency_months"];
  return numericKeys.every(key => isNumber(data[key]))
    && numbers(data.targets, 3) && numbers(data.allocations, 4)
    && numbers(data.current_gaps, 3) && numbers(data.remaining_gaps, 3)
    && numbers(data.monthly_allocations, 4)
    && strings(data.pillar_explanations) && data.pillar_explanations.length === 4
    && list(data.goals, goal => object(goal) && isText(goal.name) && isNumber(goal.amount)
      && Number.isInteger(goal.years) && [3, null].includes(goal.pillar))
    && list(data.inference_trace, step => object(step) && isText(step.item)
      && (isNumber(step.value) || list(step.value, isNumber)) && isText(step.why) && isText(step.how))
    && data.inference_trace.length > 0;
}

function validKnowledge(data) {
  return list(data.pillars, p => object(p) && Number.isInteger(p.id)
    && [p.name,p.description,p.funding,p.risk].every(isText)) && data.pillars.length === 4
    && list(data.why, w => object(w) && isText(w.field) && isText(w.text)) && data.why.length > 0
    && list(data.rules, r => object(r) && isText(r.name) && isText(r.description)) && data.rules.length > 0;
}

function validCatalog(data) {
  return isText(data.as_of) && list(data.instruments, entry => object(entry)
    && [entry.name,entry.identifier,entry.metric,entry.value].every(isText)
    && [entry.categories,entry.notes,entry.warnings,entry.sources].every(strings)
    && list(entry.pillars, n => [1,2,3,4].includes(n)));
}

async function request(path, validate, options = {}) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 20000);
  try {
    let response;
    try {
      response = await fetch("/api/" + path, { ...options, signal: controller.signal, cache: "no-store" });
    } catch (error) {
      throw new Error(error.name === "AbortError" ? "Il server impiega troppo tempo. Riprova."
        : "Il server Prolog è irraggiungibile. Verifica che sia in esecuzione e riprova.");
    }
    const data = await response.json().catch(() => null);
    if (!response.ok) throw new Error(data?.error || "Il server non ha completato la richiesta.");
    if (!object(data) || !validate(data)) throw new Error("Il server ha restituito dati incompleti. Riprova.");
    return data;
  } finally {
    clearTimeout(timeout);
  }
}

export const analyze = profile => request("analyze", validReport, {
  method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(profile)
});
export const getKnowledge = () => request("knowledge-base", validKnowledge);
export const getInstruments = () => request("instruments", validCatalog);

