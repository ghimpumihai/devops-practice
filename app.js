const THEMES = { docker: "Docker", kubernetes: "Kubernetes", helm: "Helm", cloud: "Cloud & IaC", observability: "Observability", cicd: "CI/CD" };
const XP_PER_LEVEL = 100;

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
  const flags = o => Object.fromEntries(Object.entries(o || {}).filter(([id]) => byId[id]).map(([id, n]) => [id, n > 0 ? 1 : 0]));
  return {
    xp: Number(s.xp) || 0, bestCombo: Number(s.bestCombo) || 0, days: Number(s.days) || 0, lastDay: String(s.lastDay || ""),
    seen: flags(s.seen), wrong: flags(s.wrong),
    badges: Array.isArray(s.badges) ? s.badges.map(String) : [], type: s.type || EMPTY.type, length: s.length || EMPTY.length,
  };
}
function save() {
  try { localStorage.setItem("devops-quiz", JSON.stringify(state)); } catch { /* private mode: play without saving */ }
}
const mistakes = () => Object.keys(state.wrong).filter(id => byId[id]).map(id => byId[id]);
const inTheme = theme => QUESTIONS.filter(q => theme === "all" || q.themes.includes(theme));
const TYPES = { mcq: "multiple choice", open: "open" };
const ofType = (list, type) => list.filter(q => type === "both" || q.type === type);
const isMastered = q => state.seen[q.id] === 1 && !state.wrong[q.id];

function day(offset = 0) {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
}
const dayStreak = () => [day(), day(-1)].includes(state.lastDay) ? state.days : 0;

const BADGES = [
  ["First steps", "Answer your first question", () => Object.keys(state.seen).length >= 1, "👣"],
  ["On a roll", "Get 5 right in a row", () => state.bestCombo >= 5, "🎯"],
  ["Unstoppable", "Get 10 right in a row", () => state.bestCombo >= 10, "🚀"],
  ["Three-day streak", "Practise 3 days in a row", () => state.days >= 3, "🔥"],
  ["Halfway there", "Master half of all questions", () => QUESTIONS.filter(isMastered).length >= QUESTIONS.length / 2, "⛰️"],
  ...Object.entries(THEMES).map(([id, name]) => [`${name} master`, `Master all ${inTheme(id).length} questions`, () => inTheme(id).every(isMastered), "🏅"]),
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
  app.className = `wrap ${quiz ? "quiz" : ""}`;
  scrollTo(0, 0);
  app.querySelector("h1, h2")?.focus();
  showStats();
}

function showStats() {
  const intoLevel = state.xp % XP_PER_LEVEL;
  document.getElementById("stats").innerHTML = `
    <strong>DevOps Quiz</strong>
    ${quiz ? `<span>Combo <b>${quiz.combo}</b></span>` : ""}
    <span>🔥 <b>${dayStreak()}</b>-day streak</span>
    <span class="level">Level <b>${Math.floor(state.xp / XP_PER_LEVEL) + 1}</b>
      <i style="--fill:${100 * intoLevel / XP_PER_LEVEL}%"></i> <span>${intoLevel}/${XP_PER_LEVEL} XP</span></span>`;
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

// The counts follow the chosen question type; "Both" shows one line per type.
function themeButtons() {
  return [["all", "Everything"], ...Object.entries(THEMES)].map(([id, name]) => {
    const all = ofType(inTheme(id), state.type), done = all.filter(isMastered);
    const lines = Object.keys(TYPES).filter(t => ["both", t].includes(state.type))
      .map(t => `<small>${ofType(done, t).length} of ${ofType(all, t).length} ${TYPES[t]}</small>`);
    return `<button data-theme="${id}" class="${id}"><span class="load" style="--fill:${100 * done.length / all.length}%"></span>
      <span class="info"><strong>${name}</strong>${lines.join("")}</span></button>`;
  }).join("");
}

function home() {
  quiz = null;
  const toReview = mistakes().length;
  const choice = (id, legend, options) => `<fieldset id="${id}"><legend>${legend}</legend><div class="segments">${options.map(([value, label]) =>
    `<label><input type="radio" name="${id}" value="${value}" ${value === state[id] ? "checked" : ""}>${label}</label>`).join("")}</div></fieldset>`;
  const byType = list => Object.keys(TYPES).map(t => [ofType(list, t).length, TYPES[t]]).filter(([n]) => n).map(([n, name]) => `${n} ${name}`).join(", ");
  show(`
    <h1 tabindex="-1">Pick a theme to start</h1>
    <div class="choices">
      ${choice("type", "Type of question", [["mcq", "Multiple choice"], ["open", "Open"], ["both", "Both"]])}
      ${choice("length", "Questions per quiz", [["10", "10"], ["20", "20"], ["all", "All"]])}
    </div>
    <p class="muted">Multiple choice and open questions are different questions. A container fills up as you master them.</p>
    <div class="themes">${themeButtons()}</div>

    <section><h3>Your mistakes</h3>
    ${toReview
      ? `<p>${plural(toReview, "question")} to repeat (${byType(mistakes())}). A question leaves this list when you get it right.</p>
         <div class="row"><button class="primary" id="review">Repeat my mistakes</button>
         ${ai ? `<button id="study">Ask ${ai} what to study</button>` : ""}</div>
         <div aria-live="polite"><p class="muted" id="aiNote"></p><div id="tips"></div></div>`
      : `<p class="muted">Nothing to repeat. Questions you get wrong will be collected here.</p>`}

    </section>
    <section><h3>AI grading</h3>
    ${ai ? `<p class="muted">On. ${ai} can check your answers to open questions.</p>`
      : location.protocol === "file:"
        ? `<p class="muted">Off. Run start.bat, then <a href="${escapeHtml(moveLink())}">open the version with AI</a>. Your progress comes along.</p>`
        : `<p class="muted">Off. Setup steps are in README.md.</p>`}

    </section>
    <section><h3>Badges (${BADGES.filter(([name]) => state.badges.includes(name)).length} of ${BADGES.length})</h3>
    <ul class="badges">${BADGES.map(([name, how, , icon]) => {
      const has = state.badges.includes(name);
      return `<li><span class="icon ${has ? "" : "locked"}">${icon}</span><span><strong>${name}</strong><small>${has ? "Earned" : how}</small></span></li>`;
    }).join("")}</ul></section>
    <p><button class="link" id="reset">Reset all progress</button></p>`);

  for (const id of ["type", "length"]) {
    document.getElementById(id).onchange = e => {
      state[id] = e.target.value;
      save();
      app.querySelector(".themes").innerHTML = themeButtons();
    };
  }
  app.querySelector(".themes").onclick = e => {
    const b = e.target.closest("[data-theme]");
    if (b) startTheme(b.dataset.theme);
  };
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
  const pool = ofType(inTheme(theme), state.type);
  // old mistakes first, then new questions, then ones already known
  const rank = q => state.wrong[q.id] ? 0 : q.id in state.seen ? 2 : 1;
  const sorted = shuffle(pool).sort((a, b) => rank(a) - rank(b));
  start(shuffle(state.length === "all" ? sorted : sorted.slice(0, Number(state.length))));
}

function start(questions) {
  quiz = { all: questions, queue: [...questions], missed: new Set(), done: 0, combo: 0, xp: 0, badges: [] };
  ask();
}

// One small container per question: painted = right, red = wrong.
function track(current) {
  if (quiz.all.length > 40) return `<div class="track solid" style="--fill:${100 * quiz.done / quiz.all.length}%"></div>`;
  return `<div class="track">${quiz.all.map(q => `<i class="${q.themes[0]} ${quiz.missed.has(q.id) ? "missed" : quiz.queue.includes(q) ? "" : "done"} ${q === current ? "now" : ""}"></i>`).join("")}</div>`;
}

function ask() {
  const q = quiz.queue[0];
  if (!q) return results();
  const options = q.type === "mcq" ? shuffle(q.options) : [];
  show(`
    <div class="row">
      <span class="muted"><span id="done">${quiz.done}</span> of ${quiz.all.length} done</span>
      <button class="link" id="quit" style="margin-left:auto">Quit</button>
    </div>
    ${track(q)}
    <p class="muted">${q.themes.map(t => `<span class="tag ${t}">${THEMES[t]}</span>`).join("")}${q.type === "mcq" ? "Multiple choice" : "Open question"} · Curs ${q.curs} · ${q.src}</p>
    <h2 tabindex="-1">${q.title ? escapeHtml(q.title) + ": " : ""}${fmt(q.q)}</h2>
    ${q.type === "mcq"
      ? options.map((o, i) => `<button class="option"><span class="key">${i + 1}</span><span>${fmt(o)}</span></button>`).join("")
      : `${q.bullets.length ? `<ul>${q.bullets.map(b => `<li>${fmt(b)}</li>`).join("")}</ul>` : ""}
         <textarea id="answer" aria-label="Your answer" placeholder="Write your answer here"></textarea>
         <div class="row"><button class="primary" id="submit">Submit answer</button>
           <button id="skip">Skip and show the answer</button></div>
         <p class="muted" id="aiNote" aria-live="polite"></p>`}
    <div id="feedback" aria-live="polite"></div>`);
  app.classList.add(q.themes[0]);
  on("quit", home);
  app.querySelectorAll(".option").forEach((b, i) => b.onclick = () => answerMcq(q, options, i));
  on("skip", () => reveal(q));
  on("submit", () => {
    const answer = document.getElementById("answer").value.trim();
    if (answer) reveal(q, answer);
    else document.getElementById("aiNote").textContent = "Write an answer first, or skip to see the model answer.";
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

const VERDICTS = { full: ["good", "✓"], partial: ["part", "~"], missing: ["bad", "✗"] };

// Shows the model answer. With an answer and an AI, the AI also checks it, point by point.
async function reveal(q, answer = "") {
  document.getElementById("submit").parentElement.remove();
  document.getElementById("aiNote").textContent = "";
  document.getElementById("answer").readOnly = true;
  const box = document.getElementById("feedback");
  const checking = Boolean(ai && answer);
  box.innerHTML = `
    ${answer ? `<div class="box" id="aiBox"></div>` : ""}
    <div class="box"><strong>Model answer</strong>
      ${q.rubric.map(([label, text]) => `<div class="point"><span class="mark"></span><div>
        <p>${label ? `<strong>${fmt(label)}:</strong> ` : ""}${fmt(text)}</p></div></div>`).join("")}</div>
    <div id="decide"></div>`;
  const aiBox = document.getElementById("aiBox");
  if (aiBox && !checking) aiBox.innerHTML = `<p>Answer submitted. Compare it with the model answer below. ${location.protocol === "file:"
    ? `To have an AI check it, run start.bat and <a href="${escapeHtml(moveLink())}">open the version with AI</a>.`
    : "To have an AI check it, see README.md."}</p>`;
  if (!checking) return decide(q);

  aiBox.innerHTML = `<p>${ai} is checking your answer. This usually takes a few seconds.</p>`;
  try {
    const result = await callAi("grade", { id: q.id, answer });
    if (!aiBox.isConnected) return; // the user moved on
    aiBox.innerHTML = `<strong>${ai}: ${result.score} of 4 points</strong><p>${fmt(result.feedback)}</p>`;
    box.querySelectorAll(".point").forEach((el, i) => {
      const point = result.points?.[i];
      if (!point) return;
      const [color, sign] = VERDICTS[point.verdict];
      el.classList.add(color);
      el.querySelector(".mark").textContent = sign;
      if (point.note) el.lastElementChild.insertAdjacentHTML("beforeend", `<p class="note">${fmt(point.note)}</p>`);
    });
    decide(q, result.score);
  } catch (e) {
    if (!aiBox.isConnected) return;
    aiBox.innerHTML = `<p>${ai} could not check it: ${escapeHtml(e.message)}</p>`;
    decide(q);
  }
}

// The user always has the final say on how an open question counts.
function decide(q, score) {
  const passed = score === undefined || score >= 3;
  const area = document.getElementById("decide");
  area.innerHTML = `<p>${score === undefined ? "How did you do?" : "Do you agree? You decide how it counts."}</p>
    <div class="row"><button ${passed ? 'class="primary"' : ""} id="gotIt">I got it right</button>
      <button ${passed ? "" : 'class="primary"'} id="missedIt">I missed it</button></div>`;
  const finish = right => { area.remove(); grade(q, right, ""); };
  on("gotIt", () => finish(true));
  on("missedIt", () => finish(false));
  document.getElementById(passed ? "gotIt" : "missedIt").focus({ preventScroll: true });
}

function grade(q, right, why) {
  let gained = 0;
  quiz.queue.shift(); // every question comes up once per quiz
  quiz.done++;
  if (right) {
    quiz.combo++;
    state.bestCombo = Math.max(state.bestCombo, quiz.combo);
    gained = 10 + 2 * Math.min(quiz.combo - 1, 5); // combo bonus, up to +10
    delete state.wrong[q.id];
  } else {
    quiz.combo = 0;
    quiz.missed.add(q.id);
    state.wrong[q.id] = 1;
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
  document.getElementById("done").textContent = quiz.done;
  app.querySelector(".track").outerHTML = track(q);

  document.getElementById("feedback").insertAdjacentHTML("beforeend", `
    <div class="box ${right ? "good" : "bad"}">
      <strong>${right ? `Correct! +${gained} XP` : "Not quite. Saved to your mistakes."}</strong>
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
    <h1 tabindex="-1">${all.length - missed.size} of ${all.length} right</h1>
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
  if (e.ctrlKey || e.altKey || e.metaKey || e.target.matches("textarea, input")) return;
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
