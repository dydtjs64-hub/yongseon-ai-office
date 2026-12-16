/* ─────────────────────────────────────────────────────────
   용선 스튜디오 · app.js
   Firebase Realtime Database 실시간 연동
   ───────────────────────────────────────────────────────── */
import { initializeApp } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-app.js";
import {
  getDatabase,
  ref as dbRef,
  onValue,
  push,
  set,
  update,
  remove,
} from "https://www.gstatic.com/firebasejs/11.6.1/firebase-database.js";

/* ── 설정 ─────────────────────────────────────────────── */
const firebaseConfig = {
  apiKey: "AIzaSyBfikFFXlkRCFUmtvSEqmokDWkTrN6Xh6c",
  authDomain: "yongseon-ai-office.firebaseapp.com",
  databaseURL: "https://yongseon-ai-office-default-rtdb.asia-southeast1.firebasedatabase.app",
  projectId: "yongseon-ai-office",
  storageBucket: "yongseon-ai-office.firebasestorage.app",
  messagingSenderId: "359348241160",
  appId: "1:359348241160:web:1bf25195ee234b723ee2bd",
};

const officeApp = initializeApp(firebaseConfig);
const db = getDatabase(officeApp);
const OFFICE = "rooms/ys_103e9c1d2767e9f2835a/office";

/* ── 상수 ─────────────────────────────────────────────── */
const TEAMS = {
  principal:  { emoji: "🍎", name: "대표실" },
  lesson:     { emoji: "📚", name: "수업 연구팀" },
  counseling: { emoji: "💛", name: "상담 업무팀" },
  record:     { emoji: "📝", name: "생활기록부팀" },
};
const TEAM_KEYS = Object.keys(TEAMS);
const STATUS_LABEL = { working: "일하는 중", idle: "대기 중", done: "완료" };
const STATUS_NEXT = { working: "idle", idle: "done", done: "working" };
const DEFAULT_EMOJI = { aru: "🥒", muse: "🎨", claude: "📝", gemini: "✨", docbot: "📄", keyring: "🔑", assist: "📋", teacher: "🙋" };
const DEFAULT_NAME = {
  aru: "아루 (피클)",
  muse: "뮤즈 (Muse)",
  claude: "클로드 (Claude)",
  gemini: "제미나이 (Gemini)",
  docbot: "공문서 담당",
  keyring: "키링",
  assist: "업무 보조",
  teacher: "대표 (나)",
};
const TEACHER = "teacher";
const TEACHER_NAME = "대표 (나)";

/* ── 상태 ─────────────────────────────────────────────── */
const state = {
  agents: {},
  messages: {},
  tasks: { principal: {}, lesson: {}, counseling: {}, record: {} },
  connected: false,
  ready: { agents: false, messages: false, tasks: false },
};

/* ── 유틸 ─────────────────────────────────────────────── */
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])
  );

const num = (v) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

function isToday(ts) {
  const d = new Date(num(ts));
  if (!num(ts)) return false;
  const now = new Date();
  return (
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate()
  );
}

function timeLabel(ts) {
  if (!num(ts)) return "";
  const d = new Date(num(ts));
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  return `${hh}:${mm}`;
}

function dayLabel(ts) {
  if (!num(ts)) return "";
  const d = new Date(num(ts));
  return `${d.getMonth() + 1}월 ${d.getDate()}일`;
}

let toastTimer = null;
function toast(msg) {
  const el = $("#toast");
  if (!el) return;
  el.textContent = msg;
  el.classList.add("is-on");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove("is-on"), 2200);
}

function agentInfo(key) {
  const a = state.agents[key] || {};
  return {
    name: a.name || DEFAULT_NAME[key] || key,
    emoji: a.emoji || DEFAULT_EMOJI[key] || "🤖",
    status: a.status || "idle",
    room: a.room || "principal",
    role: a.role || "",
  };
}

function allTasks() {
  const out = [];
  for (const team of TEAM_KEYS) {
    const bucket = state.tasks[team] || {};
    for (const [key, t] of Object.entries(bucket)) {
      if (!t || typeof t !== "object") continue;
      out.push({ team, key, ...t });
    }
  }
  return out;
}

function chatList() {
  return Object.entries(state.messages || {})
    .filter(([, m]) => m && typeof m === "object")
    .map(([key, m]) => ({ key, ...m }))
    .sort((a, b) => num(a.ts) - num(b.ts) || String(a.key).localeCompare(String(b.key)));
}

/* ── 연결 배지 ────────────────────────────────────────── */
function setConn(live) {
  state.connected = live;
  const badge = $("#connBadge");
  const text = $("#connText");
  const foot = $("#footerState");
  if (!badge) return;
  if (live) {
    badge.dataset.state = "live";
    text.textContent = "근무 중 · Firebase 실시간 연동";
    if (foot) foot.textContent = "connected";
  } else {
    badge.dataset.state = "offline";
    text.textContent = "연결 끊김 · 다시 연결하는 중…";
    if (foot) foot.textContent = "offline";
  }
}

/* ── AI 상태 pills ────────────────────────────────────── */
function renderAgents() {
  const wrap = $("#agentPills");
  if (!wrap) return;
  const entries = Object.keys(state.agents);

  if (!entries.length) {
    wrap.innerHTML = `<p class="muted small">${state.ready.agents ? "아직 초대된 AI가 없어요. <b>+ 새 AI 초대</b>로 첫 AI를 불러 주세요." : "AI 상태를 불러오는 중…"}</p>`;
    const title = $("#stripTitle");
    if (title) title.textContent = state.ready.agents ? "아직 AI 팀이 없어요" : "팀장 아루와 AI 팀이 사무실에 있어요";
    return;
  }

  entries.sort((a, b) => entryOrder(a) - entryOrder(b));
  wrap.innerHTML = entries
    .map((key) => {
      const a = agentInfo(key);
      return `<button class="agent" data-agent-key="${esc(key)}" data-status="${esc(a.status)}" title="눌러서 상태 바꾸기">
        <span class="agent-ava">${esc(a.emoji)}</span>
        <span class="agent-body">
          <span class="agent-name">${esc(a.name)}</span>
          <span class="agent-meta"><i class="status-dot"></i><b>${esc(STATUS_LABEL[a.status] || a.status)}</b> · ${esc(TEAMS[a.room]?.name || "사무실")}</span>
          ${a.role ? `<span class="agent-role">${esc(a.role)}</span>` : ""}
        </span>
      </button>`;
    })
    .join("");

  const title = $("#stripTitle");
  if (title) title.textContent = `AI 팀 ${entries.length}명이 사무실에 있어요`;
}

function entryOrder(key) {
  const order = { aru: 0, docbot: 1, assist: 2, keyring: 3, muse: 4, claude: 5, gemini: 6 };
  return key in order ? order[key] : 10;
}

function renderApiAgents() {
  const box = $("#apiAgents");
  if (!box) return;
  const keys = Object.keys(state.agents).sort((a, b) => entryOrder(a) - entryOrder(b));
  if (!keys.length) {
    box.innerHTML = `<li class="muted small">아직 AI가 없어요.</li>`;
    return;
  }
  box.innerHTML = keys
    .map((k) => {
      const a = agentInfo(k);
      return `<li>
        <span class="k">${esc(k)}</span>
        <span class="n">${esc(a.emoji)} ${esc(a.name)}</span>
        <span class="r">${esc(TEAMS[a.room]?.name || "")} · ${esc(STATUS_LABEL[a.status] || a.status)}${a.role ? ` · ${esc(a.role)}` : ""}</span>
      </li>`;
    })
    .join("");
}

/* ── 평면도 ───────────────────────────────────────────── */
function renderPlan() {
  for (const team of TEAM_KEYS) {
    const desks = $(`[data-desks="${team}"]`);
    if (desks) {
      const inRoom = Object.keys(state.agents)
        .filter((k) => (state.agents[k]?.room || "principal") === team)
        .sort((a, b) => entryOrder(a) - entryOrder(b));
      const taken = inRoom
        .map((k) => {
          const a = agentInfo(k);
          const meta = [a.role, STATUS_LABEL[a.status] || a.status].filter(Boolean).join(" · ");
          return `<div class="desk taken" title="${esc(a.name)} · ${esc(meta)}">
            <span class="desk-screen">${esc(a.emoji)}</span>
            <span class="desk-name">${esc(a.name.split(" ")[0])}</span>
          </div>`;
        })
        .join("");
      const bossDesk = team === "principal"
        ? `<div class="desk taken desk-boss" title="대표 최용선 · 사무실 주인">
            <span class="desk-screen">👑</span>
            <span class="desk-name">대표</span>
          </div>`
        : "";
      const seats = inRoom.length + (bossDesk ? 1 : 0);
      const minEmpty = team === "principal" ? 0 : 1;
      const baseCap = team === "principal" ? 5 : 3;
      // 자리가 모자라도 AI가 잘리지 않도록 책상 수만큼 방을 늘린다
      const cap = Math.max(baseCap, seats + minEmpty);
      const emptyCount = Math.max(minEmpty, cap - seats);
      const empty = Array.from({ length: emptyCount })
        .map(() => `<div class="desk"><span class="desk-screen"></span><span class="desk-name">빈 자리</span></div>`)
        .join("");
      desks.innerHTML = bossDesk + taken + empty;
    }

    const openEl = $(`[data-open="${team}"]`);
    if (openEl) {
      const open = Object.values(state.tasks[team] || {}).filter((t) => t && !t.done).length;
      openEl.textContent = String(open);
    }
  }
}

/* ── 통계 카드 ────────────────────────────────────────── */
function renderStats() {
  const agents = Object.values(state.agents || {});
  const total = agents.length;
  const working = agents.filter((a) => a?.status === "working").length;
  const wEl = $("#statWorking");
  if (wEl) wEl.textContent = total ? `${working}/${total}` : "–";
  const wSub = $("#statWorkingSub");
  if (wSub) wSub.textContent = total ? (working ? `${working}명이 일하고 있어요` : "모두 대기 중이에요") : "AI 상태 불러오는 중";

  const tasks = allTasks();
  const todayTasks = tasks.filter((t) => isToday(t.ts));
  const doneToday = todayTasks.filter((t) => t.done).length;
  const tEl = $("#statToday");
  if (tEl) tEl.textContent = String(todayTasks.length);
  const tSub = $("#statTodaySub");
  if (tSub) tSub.textContent = `완료 ${doneToday}개 · 전체 ${tasks.length}개`;

  const mine = tasks.filter((t) => t.mine && !t.done).length;
  const mEl = $("#statMine");
  if (mEl) mEl.textContent = String(mine);
  const mSub = $("#statMineSub");
  if (mSub) mSub.textContent = mine ? "대표가 처리할 일이 있어요" : "지금은 대표 차례가 없어요";

  const msgs = chatList();
  const todayMsgs = msgs.filter((m) => isToday(m.ts)).length;
  const memoEl = $("#statMemo");
  if (memoEl) memoEl.textContent = String(todayMsgs);
  const memoSub = $("#statMemoSub");
  if (memoSub) memoSub.textContent = `오늘 사내 채팅 · 전체 ${msgs.length}개`;
}

/* ── 하이라이트 / 부서 링크 ───────────────────────────── */
function renderHighlights() {
  const box = $("#highlights");
  if (!box) return;
  const tasks = allTasks();
  const done = tasks.filter((t) => t.done).length;
  const open = tasks.length - done;
  const mine = tasks.filter((t) => t.mine && !t.done).length;
  const working = Object.values(state.agents || {}).filter((a) => a?.status === "working").length;
  const msgs = chatList().filter((m) => isToday(m.ts)).length;

  const rows = [
    { icon: "✅", text: `완료 <b>${done}</b>개 · 남은 일 <b>${open}</b>개`, tab: open ? "principal" : "plan" },
    { icon: "🟢", text: working ? `지금 <b>${working}</b>명이 일하는 중` : "지금은 모두 대기 중", tab: "plan" },
    { icon: "🙋", text: mine ? `대표 차례 <b>${mine}</b>개` : "대표 차례 없음", tab: "plan" },
    { icon: "💬", text: `오늘 사내 채팅 <b>${msgs}</b>개`, tab: "chat" },
  ];
  box.innerHTML = rows
    .map((r) => `<li data-goto="${r.tab}"><span>${r.icon}</span><span>${r.text}</span></li>`)
    .join("");
  $$("#highlights li").forEach((li) =>
    li.addEventListener("click", () => setTab(li.dataset.goto))
  );
}

function renderDeptLinks() {
  const box = $("#deptLinks");
  if (!box) return;
  box.innerHTML = TEAM_KEYS.map((team) => {
    const list = Object.values(state.tasks[team] || {}).filter((t) => t && typeof t === "object");
    const open = list.filter((t) => !t.done).length;
    const done = list.length - open;
    return `<li><button data-goto="${team}">
      <span>${TEAMS[team].emoji}</span>
      <span class="d-name">${esc(TEAMS[team].name)}</span>
      <span class="d-num">열린 ${open} · 완료 ${done}</span>
    </button></li>`;
  }).join("");
  $$("#deptLinks button").forEach((b) =>
    b.addEventListener("click", () => setTab(b.dataset.goto))
  );
}

/* ── 채팅 ─────────────────────────────────────────────── */
let lastChatSig = "";

function renderChat(forceBottom = false) {
  const body = $("#chatBody");
  if (!body) return;
  const list = chatList();
  const sig = list.map((m) => `${m.key}:${m.ts}:${m.text?.length}`).join("|");
  const nearBottom = body.scrollHeight - body.scrollTop - body.clientHeight < 90;

  const count = $("#chatCount");
  if (count) count.textContent = `${list.length}개 메시지`;

  if (!list.length) {
    body.innerHTML = `<p class="muted small center" style="margin:auto">${
      state.ready.messages
        ? "아직 메시지가 없어요. 첫 메시지를 보내 보세요."
        : "메시지를 불러오는 중…"
    }</p>`;
    lastChatSig = sig;
    return;
  }

  body.innerHTML = list
    .map((m) => {
      const sender = String(m.sender || "teacher");
      const isMe = sender === TEACHER;
      const info = isMe ? { name: TEACHER_NAME, emoji: DEFAULT_EMOJI.teacher } : agentInfo(sender);
      const name = isMe ? TEACHER_NAME : (m.senderName || info.name);
      const emoji = m.emoji || info.emoji;
      return `<div class="msg ${isMe ? "msg--me" : ""}" data-agent="${esc(sender)}">
        <div class="msg-ava">${esc(emoji)}</div>
        <div class="msg-main">
          <div class="msg-head"><b>${esc(name)}</b><time>${esc(dayLabel(m.ts))} ${esc(timeLabel(m.ts))}</time></div>
          <p>${esc(m.text)}</p>
        </div>
      </div>`;
    })
    .join("");

  if (forceBottom || nearBottom || !lastChatSig) {
    body.scrollTop = body.scrollHeight;
  }
  lastChatSig = sig;
}

function renderSenderOptions() {
  const sel = $("#senderSel");
  if (!sel) return;
  const cur = sel.value;
  const opts = [
    { value: TEACHER, label: TEACHER_NAME, emoji: DEFAULT_EMOJI.teacher },
    ...Object.keys(state.agents)
      .sort((a, b) => entryOrder(a) - entryOrder(b))
      .map((k) => {
        const a = agentInfo(k);
        return { value: k, label: a.name, emoji: a.emoji };
      }),
  ];
  sel.innerHTML = opts
    .map((o) => `<option value="${esc(o.value)}">${esc(o.emoji)} ${esc(o.label)}</option>`)
    .join("");
  sel.value = opts.some((o) => o.value === cur) ? cur : TEACHER;
}

/* ── 할 일 보드 ───────────────────────────────────────── */
function renderBoard(team) {
  const list = $(`#list-${team}`);
  if (!list) return;
  const bucket = state.tasks[team] || {};
  const items = Object.entries(bucket)
    .filter(([, t]) => t && typeof t === "object")
    .map(([key, t]) => ({ key, ...t }))
    .sort((a, b) => (a.done === b.done ? num(b.ts) - num(a.ts) : a.done ? 1 : -1));

  const openEl = $(`[data-open-label="${team}"]`);
  if (openEl) openEl.textContent = String(items.filter((t) => !t.done).length);

  if (!items.length) {
    list.innerHTML = `<li class="empty">${state.ready.tasks ? "아직 기록이 없어요. 위에 첫 항목을 추가해 보세요." : "불러오는 중…"}</li>`;
    return;
  }

  list.innerHTML = items
    .map((t) => {
      const by = t.by && t.by !== TEACHER ? agentInfo(t.by) : null;
      const byLabel = by ? by.name : t.by ? TEACHER_NAME : "";
      return `<li class="task" data-key="${esc(t.key)}" data-done="${t.done ? "true" : "false"}" data-mine="${t.mine ? "true" : "false"}">
        <button class="task-check" data-act="done" aria-label="완료 표시">✓</button>
        <div class="task-body">
          <div class="task-text">${esc(t.text)}</div>
          <div class="task-meta">
            ${t.mine ? `<span class="tag tag-mine">내 차례</span>` : ""}
            ${byLabel ? `<span class="tag">${esc(byLabel)}</span>` : ""}
            ${num(t.ts) ? `<span>${esc(dayLabel(t.ts))} ${esc(timeLabel(t.ts))}</span>` : ""}
          </div>
        </div>
        <div class="task-actions">
          <button class="task-btn ${t.mine ? "is-on" : ""}" data-act="mine" title="내 차례로 표시">🙋</button>
          <button class="task-btn" data-act="copy" title="내용 복사">📋</button>
          <button class="task-btn del" data-act="del" title="삭제">🗑</button>
        </div>
      </li>`;
    })
    .join("");
}

function renderAllBoards() {
  TEAM_KEYS.forEach(renderBoard);
}

/* ── 탭 ───────────────────────────────────────────────── */
// 탭을 바꿔도 보던 자리를 그대로 둔다 (맨 위로 튀지 않게, 새 패널이 짧으면 끝까지만)
function keepScroll(y) {
  const put = () => {
    const max = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
    window.scrollTo(0, Math.min(Math.max(0, y), max));
  };
  put();
  requestAnimationFrame(put);
}

function setTab(name, push = true) {
  const prevY = window.scrollY || window.pageYOffset || document.documentElement.scrollTop || 0;
  const valid = ["plan", "chat", ...TEAM_KEYS].includes(name) ? name : "plan";
  $$(".tab").forEach((t) => t.classList.toggle("is-active", t.dataset.tab === valid));
  // 새 패널을 먼저 켜고 옛 패널을 끈다 — 잠깐이라도 페이지 높이가 0이 되면 브라우저가 스크롤을 맨 위로 되돌린다
  $$(".panel").forEach((p) => { if (p.dataset.panel === valid) p.classList.add("is-active"); });
  $$(".panel").forEach((p) => { if (p.dataset.panel !== valid) p.classList.remove("is-active"); });
  if (push && location.hash !== `#${valid}`) {
    history.replaceState(null, "", `#${valid}`);
  }
  if (valid === "chat") requestAnimationFrame(() => renderChat(true));
  keepScroll(prevY);
}

/* ── 모달 ─────────────────────────────────────────────── */
function openModal(id) {
  const m = document.getElementById(id);
  if (!m) return;
  if (id === "modalApi") renderApiAgents();
  m.classList.add("is-open");
  m.setAttribute("aria-hidden", "false");
  const first = m.querySelector("input, select, button:not([data-close])");
  if (first) setTimeout(() => first.focus(), 80);
}
function closeModal(m) {
  if (!m) return;
  m.classList.remove("is-open");
  m.setAttribute("aria-hidden", "true");
}

/* ── Firebase 구독 ────────────────────────────────────── */
function subscribe() {
  onValue(dbRef(db, ".info/connected"), (snap) => setConn(snap.val() === true));

  onValue(dbRef(db, `${OFFICE}/agents`), (snap) => {
    state.agents = snap.val() || {};
    state.ready.agents = true;
    renderAgents();
    renderPlan();
    renderSenderOptions();
    renderStats();
    renderHighlights();
    renderAllBoards();
    renderApiAgents();
  });

  onValue(dbRef(db, `${OFFICE}/messages`), (snap) => {
    state.messages = snap.val() || {};
    state.ready.messages = true;
    renderChat();
    renderStats();
    renderHighlights();
  });

  onValue(dbRef(db, `${OFFICE}/tasks`), (snap) => {
    const val = snap.val() || {};
    for (const team of TEAM_KEYS) {
      const bucket = val[team] && typeof val[team] === "object" ? val[team] : {};
      state.tasks[team] = bucket;
    }
    state.ready.tasks = true;
    renderAllBoards();
    renderPlan();
    renderStats();
    renderHighlights();
    renderDeptLinks();
  });
}

/* ── 이벤트 연결 ──────────────────────────────────────── */
function bind() {
  // 탭
  $("#tabs")?.addEventListener("click", (e) => {
    const btn = e.target.closest(".tab");
    if (btn) setTab(btn.dataset.tab);
  });
  $$("[data-goto]").forEach((el) => {
    if (el.tagName === "BUTTON" || el.classList.contains("room")) {
      el.addEventListener("click", () => setTab(el.dataset.goto));
    }
  });
  window.addEventListener("hashchange", () => setTab(location.hash.replace("#", ""), false));

  // AI 상태 순환
  $("#agentPills")?.addEventListener("click", async (e) => {
    const pill = e.target.closest(".agent");
    if (!pill) return;
    const key = pill.dataset.agentKey;
    const cur = state.agents[key]?.status || "idle";
    const next = STATUS_NEXT[cur] || "working";
    try {
      await update(dbRef(db, `${OFFICE}/agents/${key}`), { status: next, ts: Date.now() });
      toast(`${agentInfo(key).name} → ${STATUS_LABEL[next]}`);
    } catch (err) {
      toast("상태를 바꾸지 못했어요 · " + err.message);
    }
  });

  // 채팅 전송
  $("#chatForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const input = $("#chatInput");
    const sel = $("#senderSel");
    const text = input.value.trim();
    if (!text) return;
    const sender = sel.value || TEACHER;
    const senderName = sender === TEACHER ? TEACHER_NAME : agentInfo(sender).name;
    input.value = "";
    try {
      await set(push(dbRef(db, `${OFFICE}/messages`)), {
        sender,
        senderName,
        text,
        ts: Date.now(),
      });
    } catch (err) {
      input.value = text;
      toast("메시지를 보내지 못했어요 · " + err.message);
    }
  });

  // 빠른 문구
  $("#quickChips")?.addEventListener("click", (e) => {
    const chip = e.target.closest(".chip");
    if (!chip) return;
    const input = $("#chatInput");
    input.value = chip.dataset.chip;
    input.focus();
  });

  // 할 일 추가
  $$("[data-add]").forEach((form) => {
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const team = form.dataset.add;
      const input = form.querySelector("input");
      const text = input.value.trim();
      if (!text) return;
      input.value = "";
      try {
        await set(push(dbRef(db, `${OFFICE}/tasks/${team}`)), {
          text,
          done: false,
          mine: false,
          by: TEACHER,
          ts: Date.now(),
        });
        toast("추가했어요");
      } catch (err) {
        input.value = text;
        toast("추가하지 못했어요 · " + err.message);
      }
    });
  });

  // 할 일 액션 (위임)
  TEAM_KEYS.forEach((team) => {
    const list = $(`#list-${team}`);
    if (!list) return;
    list.addEventListener("click", async (e) => {
      const btn = e.target.closest("[data-act]");
      if (!btn) return;
      const li = btn.closest(".task");
      if (!li) return;
      const key = li.dataset.key;
      const base = `${OFFICE}/tasks/${team}/${key}`;
      const item = state.tasks[team]?.[key] || {};
      const act = btn.dataset.act;

      if (act === "done") {
        try {
          await update(dbRef(db, base), { done: !item.done, ts: item.ts || Date.now() });
        } catch (err) {
          toast("바꾸지 못했어요 · " + err.message);
        }
      } else if (act === "mine") {
        try {
          await update(dbRef(db, base), { mine: !item.mine });
          toast(!item.mine ? "내 차례로 표시했어요" : "내 차례를 해제했어요");
        } catch (err) {
          toast("바꾸지 못했어요 · " + err.message);
        }
      } else if (act === "copy") {
        await copyText(item.text || "");
      } else if (act === "del") {
        if (!confirm("이 항목을 삭제할까요?")) return;
        try {
          await remove(dbRef(db, base));
          toast("삭제했어요");
        } catch (err) {
          toast("삭제하지 못했어요 · " + err.message);
        }
      }
    });
  });

  // 모달 열기/닫기
  $("#btnApi")?.addEventListener("click", () => openModal("modalApi"));
  $("#btnInvite")?.addEventListener("click", () => openModal("modalInvite"));
  $$("[data-close]").forEach((b) =>
    b.addEventListener("click", () => closeModal(b.closest(".modal")))
  );
  $$(".modal").forEach((m) => {
    m.addEventListener("click", (e) => {
      if (e.target === m) closeModal(m);
    });
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") $$(".modal.is-open").forEach(closeModal);
  });

  // 코드 복사 버튼
  document.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-copy-target]");
    if (!btn) return;
    const el = document.getElementById(btn.dataset.copyTarget);
    if (!el) return;
    copyText(el.textContent || "");
  });

  // 새 AI 초대
  $("#inviteForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const key = ($("#invKey").value || "").trim().toLowerCase();
    const name = ($("#invName").value || "").trim();
    const emoji = ($("#invEmoji").value || "").trim() || "🤖";
    const status = $("#invStatus").value || "idle";
    const room = $("#invRoom").value || "principal";

    if (!/^[a-z0-9_-]{2,20}$/.test(key)) {
      toast("AI ID는 영문 소문자·숫자 2~20자로 정해 주세요");
      return;
    }
    if (!name) {
      toast("이름을 입력해 주세요");
      return;
    }
    try {
      await update(dbRef(db, `${OFFICE}/agents/${key}`), {
        name,
        emoji,
        status,
        room,
        ts: Date.now(),
      });
      closeModal($("#modalInvite"));
      $("#inviteForm").reset();
      $("#invEmoji").value = "🤖";
      toast(`${name} 님이 사무실에 들어왔어요`);
    } catch (err) {
      toast("초대하지 못했어요 · " + err.message);
    }
  });

  // 시계
  const tick = () => {
    const el = $("#planClock");
    if (!el) return;
    const d = new Date();
    el.textContent = `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  };
  tick();
  setInterval(tick, 20000);
}

async function copyText(text) {
  if (!text) return;
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
    } else {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      ta.remove();
    }
    toast("복사했어요");
  } catch (err) {
    toast("복사하지 못했어요 · 직접 선택해 주세요");
  }
}

/* ── 시작 ─────────────────────────────────────────────── */
function init() {
  window.__officeReady = true;
  bind();
  setTab(location.hash.replace("#", "") || "plan", false);
  renderAgents();
  renderSenderOptions();
  renderStats();
  renderDeptLinks();
  subscribe();
}

init();
