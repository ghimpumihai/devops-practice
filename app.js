const THEMES = { docker: "Docker", kubernetes: "Kubernetes", helm: "Helm", cloud: "Cloud & IaC", observability: "Observability", cicd: "CI/CD" };
const XP_PER_LEVEL = 100;
const RIGHT_TO_CLEAR = 2; // a mistake leaves the list after this many correct answers
const REPEAT_AFTER = 3;   // a wrong answer comes back after this many other questions

const app = document.getElementById("app");
const byId = Object.fromEntries(QUESTIONS.map(q => [q.id, q]));

// ---------- saved progress ----------
const EMPTY = { xp: 0, bestCombo: 0, days: 0, lastDay: "", seen: {}, wrong: {}, badges: [], type: "mcq", length: "10" };
let state = clean(load());

function load() {
  let saved = null;
  try { saved = JSON.parse(localStorage.getItem("devops-quiz")); } catch { /* start fresh */ }
  // progress brought over from the double-clicked index.html (see moveLink), used only when there is none here
  const moved = location.hash.match(/^#progress=(.+)/);
  if (moved) {
    history.replaceState(null, "", location.pathname);
    try { if (!Object.keys(saved?.seen || {}).length) saved = JSON.parse(decodeURIComponent(moved[1])); } catch { /* broken link */ }
  }
  return saved || {};
}
function clean(s) {
  const numbers = (o, max) => Object.fromEntries(Object.entries(o || {}).filter(([id, n]) => byId[id] && n >= 0 && n <= max).map(([id, n]) => [id, Number(n)]));
  return {
    xp: Number(s.xp) || 0, bestCombo: Number(s.bestCombo) || 0, days: Number(s.days) || 0, lastDay: String(s.lastDay || ""),
    seen: numbers(s.seen, 1), wrong: numbers(s.wrong, RIGHT_TO_CLEAR),
    badges: Array.isArray(s.badges) ? s.badges.map(String) : [], type: s.type || EMPTY.type, length: s.length || EMPTY.length,
  };
}
function save() {
  try { localStorage.setItem("devops-quiz", JSON.stringify(state)); } catch { /* private mode: play without saving */ }
}
const mistakes = () => Object.keys(state.wrong).filter(id => byId[id]).map(id => byId[id]);
const inTheme = theme => QUESTIONS.filter(q => theme === "all" || q.themes.includes(theme));
const isMastered = q => state.seen[q.id] === 1 && !state.wrong[q.id];

function day(offset = 0) {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
}
const dayStreak = () => [day(), day(-1)].includes(state.lastDay) ? state.days : 0;

const BADGES = [
  ["First steps", "Answer your first question", () => Object.keys(state.seen).length >= 1],
  ["On a roll", "Get 5 right in a row", () => state.bestCombo >= 5],
  ["Unstoppable", "Get 10 right in a row", () => state.bestCombo >= 10],
  ["Three-day streak", "Practise 3 days in a row", () => state.days >= 3],
  ["Halfway there", "Master half of all questions", () => QUESTIONS.filter(isMastered).length >= QUESTIONS.length / 2],
  ...Object.entries(THEMES).map(([id, name]) => [`${name} master`, `Master every ${name} question`, () => inTheme(id).every(isMastered)]),
];

// ---------- helpers ----------
const escapeHtml = s => s.replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const fmt = s => escapeHtml(s).replace(/`([^`]+)`/g, "<code>$1</code>");
const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;
const on = (id, fn) => document.getElementById(id)?.addEventListener("click", fn);

function shuffle(list) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function show(html) {
  app.innerHTML = html;
  scrollTo(0, 0);
  app.querySelector("h1, h2")?.focus();
  showStats();
}

function showStats() {
  document.getElementById("stats").innerHTML = `
    <strong>DevOps Quiz</strong>
    <span>Level <b>${Math.floor(state.xp / XP_PER_LEVEL) + 1}</b></span>
    <span><b>${state.xp}</b> XP</span>
    <span><b>${dayStreak()}</b>-day streak</span>
    ${quiz ? `<span>Combo <b>${quiz.combo}</b></span>` : ""}`;
}

// ---------- AI (only when started with server.js) ----------
let ai = null; // name of the AI, or null when there is none

async function callAi(action, data) {
  const res = await fetch(`/api/${action}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) })
    .catch(() => { throw new Error("The quiz server is not running. Start it again."); });
  const result = await res.json();
  if (!res.ok) throw new Error(result.error);
  return result;
}
const moveLink = () => `http://localhost:8137/#progress=${encodeURIComponent(JSON.stringify(state))}`;

// Runs an AI request from a button and shows waiting and error messages below it.
async function withAi(button, action, data, onResult) {
  const note = document.getElementById("aiNote");
  button.disabled = true;
  note.textContent = `${ai} is reading this. It can take up to a minute.`;
  try {
    const result = await callAi(action, data);
    if (!button.isConnected) return; // the user moved on
    note.textContent = "";
    onResult(result);
  } catch (e) {
    if (button.isConnected) note.textContent = `That did not work: ${e.message}`;
  }
  button.disabled = false;
}

// ---------- home ----------
let quiz = null;

function home() {
  quiz = null;
  const toReview = mistakes().length;
  const option = (value, label, current) => `<option value="${value}" ${value === current ? "selected" : ""}>${label}</option>`;
  const themeButton = ([id, name]) => {
    const all = inTheme(id), done = all.filter(isMastered).length;
    return `<button data-theme="${id}"><strong>${name}</strong>
      <div class="bar"><i style="width:${100 * done / all.length}%"></i></div>
      <small>${done} of ${all.length} mastered</small></button>`;
  };
  show(`
    <h1 tabindex="-1">Pick a theme to start</h1>
    <div class="row">
      <label>Questions <select id="type">
        ${option("mcq", "Multiple choice", state.type)}${option("open", "Open", state.type)}${option("both", "Both", state.type)}
      </select></label>
      <label>Length <select id="length">
        ${option("10", "10", state.length)}${option("20", "20", state.length)}${option("all", "All", state.length)}
      </select></label>
    </div>
    <div class="themes">${[["all", "Everything"], ...Object.entries(THEMES)].map(themeButton).join("")}</div>

    <h3>Your mistakes</h3>
    ${toReview
      ? `<p>${plural(toReview, "question")} to repeat. Each one leaves this list after ${RIGHT_TO_CLEAR} correct answers.</p>
         <div class="row"><button class="primary" id="review">Repeat my mistakes</button>
         ${ai ? `<button id="study">Ask ${ai} what to study</button>` : ""}</div>
         <div aria-live="polite"><p class="muted" id="aiNote"></p><div id="tips"></div></div>`
      : `<p class="muted">Nothing to repeat. Questions you get wrong will be collected here.</p>`}

    <h3>AI grading</h3>
    ${ai ? `<p class="muted">On. ${ai} can check your answers to open questions.</p>`
      : location.protocol === "file:"
        ? `<p class="muted">Off. Run start.bat, then <a href="${escapeHtml(moveLink())}">open the version with AI</a>. Your progress comes along.</p>`
        : `<p class="muted">Off. Setup steps are in README.md.</p>`}

    <h3>Badges</h3>
    <ul class="badges">${BADGES.map(([name, how]) => state.badges.includes(name)
      ? `<li>🏅 <strong>${name}</strong></li>`
      : `<li class="muted">${name}: ${how}</li>`).join("")}</ul>
    <p><button class="link" id="reset">Reset all progress</button></p>`);

  for (const id of ["type", "length"]) {
    document.getElementById(id).onchange = e => { state[id] = e.target.value; save(); };
  }
  app.querySelectorAll("[data-theme]").forEach(b => b.onclick = () => startTheme(b.dataset.theme));
  on("review", () => start(shuffle(mistakes())));
  on("study", e => withAi(e.target, "study", { ids: mistakes().map(q => q.id) }, ({ tips }) => {
    document.getElementById("tips").innerHTML = `<div class="box"><strong>What to study next</strong><ul>${tips.map(t => `<li>${fmt(t)}</li>`).join("")}</ul></div>`;
  }));
  on("reset", () => {
    if (!confirm("Delete your XP, badges and mistakes list?")) return;
    state = structuredClone(EMPTY);
    save();
    home();
  });
}

// ---------- quiz ----------
function startTheme(theme) {
  const pool = inTheme(theme).filter(q => state.type === "both" || q.type === state.type);
  // old mistakes first, then new questions, then ones already known
  const rank = q => state.wrong[q.id] ? 0 : q.id in state.seen ? 2 : 1;
  const sorted = shuffle(pool).sort((a, b) => rank(a) - rank(b));
  start(shuffle(state.length === "all" ? sorted : sorted.slice(0, Number(state.length))));
}

function start(questions) {
  quiz = { all: questions, queue: [...questions], missed: new Set(), done: 0, combo: 0, xp: 0, badges: [] };
  ask();
}

function ask() {
  const q = quiz.queue[0];
  if (!q) return results();
  const options = q.type === "mcq" ? shuffle(q.options) : [];
  show(`
    <div class="row">
      <span class="muted">${quiz.done} of ${quiz.all.length} done${quiz.missed.has(q.id) ? " · <strong>Repeat</strong>" : ""}</span>
      <button class="link" id="quit" style="margin-left:auto">Quit</button>
    </div>
    <div class="bar"><i style="width:${100 * quiz.done / quiz.all.length}%"></i></div>
    <p class="muted">${q.themes.map(t => THEMES[t]).join(", ")} · Curs ${q.curs} · ${q.src}</p>
    <h2 tabindex="-1">${q.title ? escapeHtml(q.title) + ": " : ""}${fmt(q.q)}</h2>
    ${q.type === "mcq"
      ? options.map((o, i) => `<button class="option"><span class="key">${i + 1}</span><span>${fmt(o)}</span></button>`).join("")
      : `${q.bullets.length ? `<ul>${q.bullets.map(b => `<li>${fmt(b)}</li>`).join("")}</ul>` : ""}
         <textarea id="answer" aria-label="Your answer" placeholder="Write your answer, then compare it with the model answer"></textarea>
         <div class="row">${ai ? `<button class="primary" id="check">Check with ${ai}</button>` : ""}
           <button ${ai ? "" : 'class="primary"'} id="reveal">Show model answer</button></div>
         <p class="muted" id="aiNote" aria-live="polite"></p>`}
    <div id="feedback" aria-live="polite"></div>`);
  on("quit", home);
  app.querySelectorAll(".option").forEach((b, i) => b.onclick = () => answerMcq(q, options, i));
  on("reveal", () => reveal(q));
  on("check", e => {
    const answer = document.getElementById("answer").value;
    if (!answer.trim()) { document.getElementById("aiNote").textContent = "Write an answer first."; return; }
    withAi(e.target, "grade", { id: q.id, answer }, result => reveal(q, result));
  });
}

function answerMcq(q, options, picked) {
  const right = options[picked] === q.options[0];
  app.querySelectorAll(".option").forEach((b, i) => {
    b.disabled = true;
    if (options[i] === q.options[0]) { b.classList.add("right"); b.querySelector(".key").textContent = "✓"; }
    else if (i === picked) { b.classList.add("wrong"); b.querySelector(".key").textContent = "✗"; }
  });
  grade(q, right, fmt(q.why));
}

function reveal(q, result) {
  const passed = !result || result.score >= 3;
  document.getElementById("reveal").parentElement.remove();
  const box = document.getElementById("feedback");
  box.innerHTML = `
    ${result ? `<div class="box"><strong>${ai}: ${result.score} of 4 points</strong><p>${fmt(result.feedback)}</p></div>` : ""}
    <div class="box"><strong>Model answer</strong>
      ${q.rubric.map(([label, text]) => `<p>${label ? `<strong>${fmt(label)}:</strong> ` : ""}${fmt(text)}</p>`).join("")}</div>
    <p>${result ? "Do you agree? You decide how it counts." : "How did you do?"}</p>
    <div class="row"><button ${passed ? 'class="primary"' : ""} id="gotIt">I got it right</button>
      <button ${passed ? "" : 'class="primary"'} id="missedIt">I missed it</button></div>`;
  const finish = right => {
    box.querySelectorAll(":scope > p, :scope > .row").forEach(e => e.remove());
    grade(q, right, "");
  };
  on("gotIt", () => finish(true));
  on("missedIt", () => finish(false));
  document.getElementById(passed ? "gotIt" : "missedIt").focus({ preventScroll: true });
}

function grade(q, right, why) {
  const repeat = quiz.missed.has(q.id);
  let gained = 0;
  quiz.queue.shift();
  if (right) {
    quiz.done++;
    quiz.combo++;
    state.bestCombo = Math.max(state.bestCombo, quiz.combo);
    gained = repeat ? 5 : 10 + 2 * Math.min(quiz.combo - 1, 5); // combo bonus, up to +10
    if (state.wrong[q.id] && --state.wrong[q.id] === 0) delete state.wrong[q.id];
  } else {
    quiz.combo = 0;
    quiz.missed.add(q.id);
    state.wrong[q.id] = RIGHT_TO_CLEAR;
    quiz.queue.splice(REPEAT_AFTER, 0, q);
  }
  state.seen[q.id] = right ? 1 : 0;

  const oldLevel = Math.floor(state.xp / XP_PER_LEVEL);
  state.xp += gained;
  quiz.xp += gained;
  const levelUp = Math.floor(state.xp / XP_PER_LEVEL) > oldLevel;
  if (state.lastDay !== day()) {
    state.days = state.lastDay === day(-1) ? state.days + 1 : 1;
    state.lastDay = day();
  }
  const earned = BADGES.filter(([name, , test]) => !state.badges.includes(name) && test()).map(([name]) => name);
  state.badges.push(...earned);
  quiz.badges.push(...earned);
  save();
  showStats();

  document.getElementById("feedback").insertAdjacentHTML("beforeend", `
    <div class="box ${right ? "good" : "bad"}">
      <strong>${right ? `Correct! +${gained} XP` : "Not quite. This one will come back."}</strong>
      ${why ? `<p>${why}</p>` : ""}
      ${levelUp ? `<p>⬆️ You reached level ${Math.floor(state.xp / XP_PER_LEVEL) + 1}!</p>` : ""}
      ${earned.map(b => `<p>🏅 New badge: ${b}</p>`).join("")}
    </div>
    <button class="primary" id="next">${quiz.queue.length ? "Next question" : "See results"}</button>`);
  on("next", ask);
  const next = document.getElementById("next");
  next.focus({ preventScroll: true });
  next.scrollIntoView({ block: "nearest" });
}

function results() {
  const { all, missed, xp, badges } = quiz;
  quiz = null;
  const toReview = mistakes().length;
  show(`
    <h1 tabindex="-1">${all.length - missed.size} of ${all.length} right on the first try</h1>
    <p>You earned ${xp} XP.${badges.length ? ` New badges: ${badges.join(", ")}.` : ""}</p>
    ${missed.size ? `<h3>Worth another look</h3><ul>${[...missed].map(id => `<li>${fmt(byId[id].title || byId[id].q)}</li>`).join("")}</ul>` : ""}
    <div class="row">
      ${toReview ? `<button class="primary" id="review">Repeat my mistakes (${toReview})</button>` : ""}
      <button id="home">Back to themes</button>
    </div>`);
  on("review", () => start(shuffle(mistakes())));
  on("home", home);
}

// keys 1-4 pick an answer; Enter presses the focused "Next" button
document.addEventListener("keydown", e => {
  if (e.ctrlKey || e.altKey || e.metaKey || e.target.matches("textarea, select")) return;
  const b = app.querySelectorAll(".option")[Number(e.key) - 1];
  if (b && !b.disabled) b.click();
});

home();
if (location.protocol !== "file:") {
  fetch("/api/status").then(r => r.json()).then(s => {
    ai = s.ai;
    if (document.getElementById("type")) home();
  }).catch(() => { /* no server: the quiz works without AI */ });
}
