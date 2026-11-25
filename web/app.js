import { analyze, getKnowledge, getInstruments } from "./api.js";
import { mountWizard } from "./wizard.js";
import { renderDashboard, renderPillars, renderInstruments, renderExplain } from "./report.js";

const pages = {
  home: ["Home", "house"], wizard: ["Nuova consulenza", "clipboard-list"],
  dashboard: ["Dashboard", "layout-dashboard"], pillars: ["I quattro pilastri", "layers-3"],
  instruments: ["Strumenti finanziari", "briefcase-business"], explain: ["Explainable AI", "workflow"],
  about: ["Informazioni sul sistema", "info"]
};
const guides = [
  ["Liquidità", "Le spese di ogni mese.", "wallet", "#465d77", "#ecf1f6"],
  ["Fondo emergenza", "Una riserva per gli imprevisti.", "shield-check", "#087970", "#e3f5f1"],
  ["Spese programmate", "Gli obiettivi da 1 a 10 anni.", "flag", "#245dca", "#e9f0ff"],
  ["Lungo periodo", "Il capitale per il futuro.", "telescope", "#7643bb", "#f0eafa"]
];
const nav = document.querySelector("#nav");
const content = document.querySelector("#content");
const menuButton = document.querySelector("#menu");
let result = null;
let draftView = null;
let renderId = 0;
let knowledge, catalog;
const icons = () => window.lucide?.createIcons();
const isLocked = page => !result && ["explain", "dashboard"].includes(page);
// Scroll offsets belong to individual browser history entries, including repeat visits.
history.scrollRestoration = "manual";
const positions = new Map();
let visit;
function trackVisit() {
  visit = history.state?.visit ?? crypto.randomUUID();
  history.replaceState({ ...history.state, visit }, "");
}
window.addEventListener("scroll", () => {
  if (visit && history.state?.visit === visit) positions.set(visit, window.scrollY);
}, { passive: true });

function navigate(page, detail) {
  const hash = "#" + page + (detail == null ? "" : "/" + encodeURIComponent(detail));
  if (location.hash !== hash) {
    positions.set(visit, window.scrollY);
    history.pushState({ visit: crypto.randomUUID() }, "", hash);
  }
  render();
}
const compact = matchMedia("(max-width: 850px)");
const sidebar = document.querySelector("#sidebar");
const shade = document.querySelector(".scrim");
function toggleMenu(open) {
  sidebar.hidden = !open;
  document.querySelector(".shell").classList.toggle("menu-open", open);
  shade.hidden = !(open && compact.matches);
  document.querySelector(".workspace").inert = !shade.hidden;
  menuButton.setAttribute("aria-label", open ? "Chiudi menu" : "Apri menu");
  menuButton.setAttribute("aria-expanded", String(open));
}
function closeMenu() {
  toggleMenu(false);
  menuButton.focus({preventScroll:true});
}
sidebar.querySelector(".close-menu").onclick = closeMenu;
shade.onclick = closeMenu;
menuButton.onclick = () => {
  toggleMenu(sidebar.hidden);
  if (!sidebar.hidden && compact.matches) sidebar.querySelector(".close-menu").focus();
};
compact.addEventListener("change", () => toggleMenu(!compact.matches));
toggleMenu(!compact.matches);
document.addEventListener("keydown", event => {
  if (event.key === "Escape" && menuButton.getAttribute("aria-expanded") === "true") {
    toggleMenu(false); menuButton.focus();
  }
});
function updateNav(current) {
  nav.replaceChildren();
  for (const [page,[label,icon]] of Object.entries(pages)) {
    const button = document.createElement("button");
    button.dataset.page = page;
    button.innerHTML = '<i aria-hidden="true" data-lucide="' + icon + '"></i><span>' + label + '</span>';
    button.disabled = isLocked(page);
    if (button.disabled) {
      button.title = "Disponibile dopo l’analisi";
      button.insertAdjacentHTML("beforeend", '<i class="nav-lock" data-lucide="lock-keyhole" aria-hidden="true"></i>');
    }
    if (page === current) button.setAttribute("aria-current", "page");
    button.onclick = () => navigate(page);
    nav.append(button);
  }
  document.querySelector("#crumb").textContent = pages[current][0];
  document.title = pages[current][0] + " · FinExpert";
  if (compact.matches) toggleMenu(false);
  icons();
}

function home() {
  content.append(document.querySelector("#home-template").content.cloneNode(true));
  content.querySelector("[data-go]").onclick = () => navigate("wizard");
  const area = content.querySelector(".home-pillars");
  guides.forEach(([name, description, icon, tone, tint], index) => {
    const b = document.createElement("button");
    b.innerHTML = '<span class="symbol"><i data-lucide="' + icon + '"></i></span><b>' + name + '</b><small>' + description + '</small>';
    b.style.setProperty("--tone", tone); b.style.setProperty("--tint", tint);
    b.onclick = () => navigate("pillars", index + 1);
    area.append(b);
  });
}

function wizard() {
  if (!draftView) {
    const view = document.createElement("div");
    draftView = view;
    mountWizard(view, {
      onCancel: () => { draftView = null; navigate("home"); },
      onAnalyze: async profile => {
        const response = await analyze(profile);
        if (draftView !== view) return;
        result = response;
        draftView = null;
        document.querySelector("#announcement").textContent = "Analisi completata. Il piano finanziario è disponibile.";
        if (location.hash === "#wizard") navigate("dashboard");
        else render();
      }
    });
  }
  content.append(draftView);
}
function about() {
  content.innerHTML = '<section class="about"><h1>Informazioni sul sistema</h1><article><h2>FinExpert — Intelligent Financial Planning</h2><p>Progetto universitario di Fundamentals of AI. Il sistema organizza il patrimonio e il surplus mensile secondo regole esplicite e rende consultabile il ragionamento seguito.</p></article><article><h2>Dal profilo al piano</h2><p>Il browser raccoglie le risposte. SWI-Prolog le inserisce nella memoria di lavoro, applica le regole e restituisce importi, indicatori e traccia delle inferenze. Ogni analisi è isolata.</p></article><article><h2>Dati della sessione</h2><p>La consulenza viene elaborata sul computer locale. Ricaricando la pagina si chiude la sessione. Gli esempi di strumenti sono educativi e le loro condizioni si riferiscono alla data indicata nel catalogo.</p></article></section>';
}

async function render() {
  const id = ++renderId;
  trackVisit();
  const savedY = positions.get(visit);
  let [page, detail] = location.hash.slice(1).split("/");
  if (!Object.hasOwn(pages, page) || isLocked(page)) {
    page = "home";
    history.replaceState({ visit }, "", "#home");
  }
  if (page === "wizard") result = null;
  updateNav(page);
  content.replaceChildren();
  content.focus({preventScroll:true});
  window.scrollTo(0,0);
  try {
    if (page === "home") home();
    else if (page === "about") about();
    else if (page === "wizard") wizard();
    else if (page === "dashboard") renderDashboard(content,result,navigate);
    else {
      content.innerHTML = '<p class="ui-state" role="status">Caricamento dei dati da Prolog…</p>';
      if (page === "instruments") catalog ??= await getInstruments();
      else knowledge ??= await getKnowledge();
      if (id !== renderId) return;
      content.replaceChildren();
      if (page === "instruments") renderInstruments(content,catalog);
      if (page === "pillars") renderPillars(content,knowledge,detail);
      if (page === "explain") renderExplain(content,result,knowledge,detail);
    }
    icons();
    if (savedY !== undefined) window.scrollTo(0, savedY);
  } catch (error) {
    if (id !== renderId) return;
    content.innerHTML = '<div class="ui-state" role="alert"><h2>Pagina non disponibile</h2><p></p><button class="ui-retry">Riprova</button></div>';
    content.querySelector("p").textContent = error.message;
    content.querySelector("button").onclick = render;
  }
}
document.querySelector(".skip").addEventListener("click", event => {
  event.preventDefault(); content.focus();
});
document.querySelector(".brand").onclick = event => { event.preventDefault(); navigate("home"); };
window.addEventListener("hashchange", render);
render();

