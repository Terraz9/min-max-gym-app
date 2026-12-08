/* Min-Max 4x — app logic */
(function () {
  "use strict";

  const D = window.MINMAX;
  const DAYS = D.days;
  const KEY = "minmax.v1";
  const SETTINGS_KEY = "minmax.settings";

  /* ---------------- storage ---------------- */
  let state = load();

  function load() {
    let s = null;
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) s = JSON.parse(raw);
    } catch (e) {}
    if (!s) return { logs: {}, week: 1, cycle: 1, swaps: {} };

    // --- one-time migration: keys were week|day|exercise|set (4 parts).
    // Now they are cycle|week|day|exercise|set (5 parts).
    const migrated = {};
    let changed = false;
    Object.keys(s.logs || {}).forEach((k) => {
      const parts = k.split("|");
      if (parts.length === 4) {
        migrated["1|" + k] = s.logs[k];
        changed = true;
      } else {
        migrated[k] = s.logs[k];
      }
    });
    s.logs = migrated;
    if (s.cycle == null) { s.cycle = 1; changed = true; }
    if (!s.swaps) { s.swaps = {}; changed = true; }
    if (changed) {
      try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) {}
    }
    return s;
  }
  function save() {
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
    } catch (e) {
      toast("Storage full — export soon");
    }
  }
  function settings() {
    try {
      return Object.assign({ unit: "kg", inc: 2.5 }, JSON.parse(localStorage.getItem(SETTINGS_KEY) || "{}"));
    } catch (e) {
      return { unit: "kg", inc: 2.5 };
    }
  }
  function saveSettings(s) {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(s));
  }

  /* one-time discovery tip for the long-press menu */
  const TIP_KEY = "minmax.tip.hold";
  function hasSeenTip() {
    try { return localStorage.getItem(TIP_KEY) === "1"; } catch (e) { return true; }
  }
  function markTipSeen() {
    try {
      if (localStorage.getItem(TIP_KEY) === "1") return;
      localStorage.setItem(TIP_KEY, "1");
    } catch (e) {}
    const t = $("dl-tip");
    if (t) t.style.display = "none";
  }

  /* log key: cycle|week|day|exerciseName|setIndex -- name-based so reordering is safe */
  function key(w, d, name, i, cyc) {
    const c = cyc == null ? state.cycle : cyc;
    return c + "|" + w + "|" + d + "|" + name + "|" + i;
  }
  function getSet(w, d, name, i, cyc) {
    return state.logs[key(w, d, name, i, cyc)] || null;
  }
  function putSet(w, d, name, i, val, cyc) {
    const k = key(w, d, name, i, cyc);
    if (val === null) delete state.logs[k];
    else state.logs[k] = val;
    save();
  }

  /* ---------------- swaps (week-aware, per cycle) ----------------
     state.swaps["Day|OriginalName"] = [ {fromWeek, to, cycle} ... ]
     The swap with the highest fromWeek <= week (same cycle) wins. */
  function swapList(day, name) {
    return state.swaps[day + "|" + name] || [];
  }
  function resolveName(day, name, week, cyc) {
    const c = cyc == null ? state.cycle : cyc;
    let best = null;
    swapList(day, name).forEach((s) => {
      if (s.cycle !== c) return;
      if (s.fromWeek > week) return;
      if (!best || s.fromWeek > best.fromWeek) best = s;
    });
    return best ? best.to : name;
  }
  function isSwapped(day, name, week, cyc) {
    return resolveName(day, name, week, cyc) !== name;
  }
  function addSwap(day, name, to, week, cyc) {
    const c = cyc == null ? state.cycle : cyc;
    const wk = week == null ? state.week : week;
    const id = day + "|" + name;
    if (!state.swaps[id]) state.swaps[id] = [];
    // one entry per (cycle, week); a later entry supersedes earlier ones
    state.swaps[id] = state.swaps[id].filter((s) => !(s.cycle === c && s.fromWeek === wk));
    // drop any now-redundant entries AFTER this week that point at the same target
    state.swaps[id] = state.swaps[id].filter((s) => !(s.cycle === c && s.fromWeek > wk && s.to === to));
    state.swaps[id].push({ fromWeek: wk, to: to, cycle: c });
    save();
  }
  function clearSwapAt(day, name, week, cyc) {
    const c = cyc == null ? state.cycle : cyc;
    const id = day + "|" + name;
    if (!state.swaps[id]) return;
    state.swaps[id] = state.swaps[id].filter((s) => !(s.cycle === c && s.fromWeek === week));
    if (state.swaps[id].length === 0) delete state.swaps[id];
    save();
  }

  /* ---------------- helpers ---------------- */
  const $ = (id) => document.getElementById(id);
  function el(tag, cls, txt) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (txt != null) n.textContent = txt;
    return n;
  }
  function toast(msg) {
    const t = $("toast");
    t.textContent = msg;
    t.classList.add("show");
    clearTimeout(toast._t);
    toast._t = setTimeout(() => t.classList.remove("show"), 1800);
  }
  function buzz(ms) {
    if (navigator.vibrate) try { navigator.vibrate(ms); } catch (e) {}
  }
  function fmt(n) {
    if (n == null || isNaN(n)) return "";
    return (Math.round(n * 100) / 100).toString();
  }

  /* ---------------- program access ---------------- */
  function weekData(w) {
    return D.weeks[String(w)] || [];
  }
  function exercisesFor(w, day) {
    return weekData(w).filter((i) => i.type === "ex" && i.day === day);
  }
  function allExercises(w) {
    return weekData(w).filter((i) => i.type === "ex");
  }
  function setCount(ex) {
    const n = parseInt(ex.sets, 10);
    return isNaN(n) ? 1 : n;
  }
  function repRange(ex) {
    const m = String(ex.reps).match(/(\d+)\s*[-–]\s*(\d+)/);
    if (m) return [parseInt(m[1], 10), parseInt(m[2], 10)];
    const one = String(ex.reps).match(/^(\d+)$/);
    if (one) return [parseInt(one[1], 10), parseInt(one[1], 10)];
    return null;
  }
  function meta(name) {
    return D.meta[name] || { kind: "load" };
  }

  /* Is this exercise a recurring slot that appears twice in a week? */
  function dayOfWeekFor(w, day) {
    return day;
  }

  /* ---------------- previous-session lookup ---------------- */
  /* Same exercise, same day slot, most recent EARLIER week that has data.
     Walks back through the current cycle, then the previous cycle, then
     falls back to the imported baseline. */
  function prevSession(w, day, name, i) {
    const c = state.cycle;
    for (let pw = w - 1; pw >= 1; pw--) {
      const v = getSet(pw, day, name, i, c);
      if (v && (v.w != null || v.reps != null || v.secs != null)) return v;
    }
    // previous cycle(s), week 12 backwards
    for (let pc = c - 1; pc >= 1; pc--) {
      for (let pw = 12; pw >= 1; pw--) {
        const v = getSet(pw, day, name, i, pc);
        if (v && (v.w != null || v.reps != null || v.secs != null)) return v;
      }
    }
    const b = D.baselines[name];
    if (b) return { w: b.w, reps: b.reps, secs: b.secs, base: true };
    return null;
  }

  /* ---------------- delta ---------------- */
  function delta(cur, prev) {
    if (!prev) return { cls: "first", txt: "first time" };
    const mk = meta(cur._name || "");
    // timed exercise: compare seconds (then added weight)
    if (prev.secs != null || cur.secs != null) {
      const a = cur.secs, b = prev.secs;
      if (a == null || b == null) return { cls: "first", txt: "first time" };
      if (a === b) return { cls: "same", txt: "=" };
      const d = a - b;
      return { cls: d > 0 ? "up" : "down", txt: (d > 0 ? "↑ +" : "↓ ") + d + "s" };
    }
    const aw = cur.w, bw = prev.w;
    const ar = cur.reps, br = prev.reps;
    if (aw == null && ar == null) return { cls: "first", txt: "first time" };
    // bodyweight: weight is 0 / null -> compare reps
    const bodyweight = (aw == null || aw === 0) && (bw == null || bw === 0);
    if (bodyweight) {
      if (ar == null || br == null) return { cls: "first", txt: "first time" };
      if (ar === br) return { cls: "same", txt: "=" };
      const d = ar - br;
      return { cls: d > 0 ? "up" : "down", txt: (d > 0 ? "↑ +" : "↓ ") + d + " rep" + (Math.abs(d) === 1 ? "" : "s") };
    }
    if (aw == null || bw == null) return { cls: "first", txt: "first time" };
    const dw = aw - bw;
    const dr = (ar || 0) - (br || 0);
    if (dw === 0 && dr === 0) return { cls: "same", txt: "=" };
    const parts = [];
    if (dw !== 0) parts.push((dw > 0 ? "+" : "") + fmt(dw) + " " + settings().unit);
    if (dr !== 0) parts.push((dr > 0 ? "+" : "") + dr + " rep" + (Math.abs(dr) === 1 ? "" : "s"));
    const up = dw > 0 || (dw === 0 && dr > 0);
    return { cls: up ? "up" : "down", txt: (up ? "↑ " : "↓ ") + parts.join(", ") };
  }

  /* ---------------- home ---------------- */
  function renderHome() {
    const w = state.week;
    $("home-sub").textContent = "Week " + w;
    $("week-label").textContent = w;
    const tag = w === 1 ? "Intro" : w === 7 ? "Deload" : "";
    $("week-tag").textContent = tag;
    $("week-prev").disabled = w <= 1;
    $("week-next").disabled = w >= 12;

    const badge = $("cycle-badge");
    if (state.cycle > 1) {
      badge.textContent = "Cycle " + state.cycle;
      badge.style.display = "";
    } else {
      badge.style.display = "none";
    }

    const fin = $("btn-finish-cycle");
    if (w >= 12) {
      fin.style.display = "";
      fin.textContent = "Finish cycle " + state.cycle + " → start cycle " + (state.cycle + 1);
    } else {
      fin.style.display = "none";
    }

    const list = $("day-list");
    list.innerHTML = "";
    DAYS.forEach((day) => {
      const exs = exercisesFor(w, day);
      let done = 0;
      let total = 0;
      exs.forEach((ex) => {
        const n = setCount(ex);
        const nm = resolveName(day, ex.name, w);
        total += n;
        for (let i = 0; i < n; i++) {
          const v = getSet(w, day, nm, i);
          if (v && v.done) done++;
        }
      });
      const card = el("button", "day-card");
      const left = el("div");
      left.style.flex = "1";
      left.appendChild(el("div", "name", day));
      left.appendChild(el("div", "count", exs.length + " exercises · " + total + " sets"));
      const st = el("div", "status");
      if (done === 0) {
        st.textContent = "—";
      } else if (done >= total) {
        st.textContent = "✓ done";
        st.classList.add("done");
      } else {
        st.textContent = done + "/" + total;
        st.classList.add("partial");
      }
      card.appendChild(left);
      card.appendChild(st);
      card.appendChild(el("div", "chev", "›"));
      card.addEventListener("click", () => openDay(day));
      list.appendChild(card);
    });
  }

  /* ---------------- day list (all exercises of one workout) ---------------- */
  let dayCtx = { day: null, week: 1 };

  function exerciseDone(w, day, ex) {
    const n = setCount(ex);
    const nm = resolveName(day, ex.name, w);
    for (let s = 0; s < n; s++) {
      const v = getSet(w, day, nm, s);
      if (!v || !v.done) return false;
    }
    return true;
  }

  function openDay(day) {
    dayCtx.day = day;
    dayCtx.week = state.week;
    show("screen-daylist");
    renderDayList();
    pushHistory("screen", null);
  }

  function renderDayList() {
    const w = dayCtx.week;
    const day = dayCtx.day;
    const exs = exercisesFor(w, day);

    $("dl-title").textContent = day;
    $("dl-week").textContent = "Week " + w + " ▾";

    // one-time tip, remembered on the device
    const tip = $("dl-tip");
    if (hasSeenTip()) {
      tip.style.display = "none";
    } else {
      tip.style.display = "";
      tip.textContent = "Tip: hold an exercise to swap it";
    }

    let doneSets = 0, totalSets = 0, doneEx = 0;
    exs.forEach((ex) => {
      const n = setCount(ex);
      const nm = resolveName(day, ex.name, w);
      totalSets += n;
      for (let s = 0; s < n; s++) {
        const v = getSet(w, day, nm, s);
        if (v && v.done) doneSets++;
      }
      if (exerciseDone(w, day, ex)) doneEx++;
    });
    $("dl-count").textContent = doneSets + "/" + totalSets;

    const list = $("dl-list");
    list.innerHTML = "";
    exs.forEach((ex) => {
      const nm0 = resolveName(day, ex.name, w);
      const n = setCount(ex);
      let isDone = true;
      for (let s = 0; s < n; s++) {
        const v = getSet(w, day, nm0, s);
        if (!v || !v.done) { isDone = false; break; }
      }
      const rir = (ex.rir1 && ex.rir1 !== "N/A")
        ? "RIR " + ex.rir1 + (ex.rir2 && ex.rir2 !== "N/A" ? " / " + ex.rir2 : "")
        : "";
      const shown = nm0;
      const kind = (D.meta[shown] || D.meta[ex.name] || {}).kind;
      const repsTxt = kind === "timed" ? "time" : (ex.reps || "");
      const meta = (kind === "timed" ? "" : n + " × " + repsTxt) + (kind === "timed" ? "timed" : "");

      const row = el("div", "dl-row" + (isDone ? " done" : ""));

      const tick = el("button", "dl-tick" + (isDone ? " on" : ""), isDone ? "✓" : "");
      tick.setAttribute("aria-label", (isDone ? "Uncheck " : "Check off ") + shown);
      tick.addEventListener("click", (ev) => {
        ev.stopPropagation();
        const mark = !isDone;
        for (let s = 0; s < n; s++) {
          const rec = getSet(w, day, nm0, s) || {};
          rec.done = mark;
          putSet(w, day, nm0, s, rec);
        }
        if (mark && n > 1) {
          // fill set 2 from set 1 when nothing was entered yet
          const a = getSet(w, day, nm0, 0) || {};
          const b = getSet(w, day, nm0, 1) || {};
          if (b.w == null && b.reps == null && b.secs == null) {
            putSet(w, day, nm0, 1, { w: a.w, reps: a.reps, secs: a.secs, done: true });
          }
        }
        buzz(12);
        renderDayList();
      });

      const main = el("div", "dl-main");
      main.appendChild(el("div", "dl-name", shown));
      const sub = el("div", "dl-sub");
      const logistics = [];
      if (ex.rest && ex.rest !== "N/A") logistics.push("rest " + ex.rest);
      sub.textContent = [meta, rir].filter(Boolean).join("  ·  ") + (logistics.length ? "  ·  " + logistics[0] : "");
      main.appendChild(sub);

      row.appendChild(tick);
      row.appendChild(main);

      if (shown !== ex.name) {
        const more = el("button", "row-more", "⋯");
        more.setAttribute("aria-label", "Options for " + shown);
        more.addEventListener("click", (ev) => {
          ev.stopPropagation();
          openExerciseMenu(day, ex, w);
        });
        row.appendChild(more);
      } else {
        row.appendChild(el("div", "chev", "›"));
      }

      attachRowGestures(row, () => openWorkout(day, ex.name), () => openExerciseMenu(day, ex, w));
      list.appendChild(row);
    });
  }

  /* Tap = log the exercise. Long-press = open the menu.
     A small movement cancels the long-press so scrolling never opens menus. */
  const LONG_PRESS_MS = 450;
  const MOVE_TOLERANCE = 12;

  function attachRowGestures(row, onTap, onHold) {
    let timer = null;
    let startX = 0, startY = 0;
    let fired = false;

    const cancel = () => {
      if (timer) { clearTimeout(timer); timer = null; }
    };

    row.addEventListener("pointerdown", (ev) => {
      if (ev.button != null && ev.button !== 0) return;
      fired = false;
      startX = ev.clientX;
      startY = ev.clientY;
      cancel();
      timer = setTimeout(() => {
        timer = null;
        fired = true;
        markTipSeen();
        buzz(18);
        onHold();
      }, LONG_PRESS_MS);
    });

    row.addEventListener("pointermove", (ev) => {
      if (!timer) return;
      const dx = Math.abs(ev.clientX - startX);
      const dy = Math.abs(ev.clientY - startY);
      if (dx > MOVE_TOLERANCE || dy > MOVE_TOLERANCE) cancel();
    });

    ["pointerup", "pointercancel", "pointerleave"].forEach((ev) => {
      row.addEventListener(ev, cancel);
    });

    row.addEventListener("click", () => {
      if (fired) { fired = false; return; }
      markTipSeen();
      onTap();
    });

    row.addEventListener("contextmenu", (ev) => {
      ev.preventDefault();
      cancel();
      fired = true;
      markTipSeen();
      onHold();
    });
  }

  /* ---------------- technique reference ---------------- */
  function openTechNote(techKey) {
    const note = (D.techNotes || {})[techKey];
    if (!note) return;
    const overlay = el("div", "sheet-overlay");
    const sheet = el("div", "sheet");
    sheet.appendChild(el("div", "sheet-title", note.title));
    sheet.appendChild(el("div", "tech-body", note.body));

    const close = el("button", "sheet-btn", "Got it");
    close.addEventListener("click", () => { overlay.remove(); closeHistory(); });
    sheet.appendChild(close);

    overlay.appendChild(sheet);
    overlay.addEventListener("click", (e) => {
      if (e.target === overlay) { overlay.remove(); closeHistory(); }
    });
    document.body.appendChild(overlay);
    pushHistory("sheet", () => overlay.remove());
  }

  /* ---------------- exercise menu (open / replace / reset) ---------------- */
  function openExerciseMenu(day, ex, w) {
    const shown = resolveName(day, ex.name, w);
    const overlay = el("div", "sheet-overlay");
    const sheet = el("div", "sheet");
    sheet.appendChild(el("div", "sheet-title", shown));

    const mk = (label, fn, cls) => {
      const b = el("button", "sheet-btn" + (cls ? " " + cls : ""), label);
      b.addEventListener("click", fn);
      sheet.appendChild(b);
    };

    mk("Log this exercise", () => {
      overlay.remove();
      openWorkout(day, ex.name);
    }, "primary");

    mk("Replace exercise…", () => {
      overlay.remove();
      openSwapPicker(day, ex, w);
    });

    if (shown !== ex.name) {
      mk("Reset to program", () => {
        // a swap back to the original from this week on; earlier weeks keep what you did
        addSwap(day, ex.name, ex.name, w);
        overlay.remove();
        renderDayList();
        toast("Reset to " + ex.name + " from week " + w);
      }, "danger");
    }

    mk("Cancel", () => { overlay.remove(); closeHistory(); });
    overlay.appendChild(sheet);
    overlay.addEventListener("click", (e) => {
      if (e.target === overlay) { overlay.remove(); closeHistory(); }
    });
    document.body.appendChild(overlay);
    pushHistory("sheet", () => overlay.remove());
  }

  function openSwapPicker(day, ex, w) {
    const current = resolveName(day, ex.name, w);
    // exercises already present in this day (slots other than this one)
    const taken = {};
    exercisesFor(w, day).forEach((other) => {
      if (other.name === ex.name) return;
      taken[resolveName(day, other.name, w)] = true;
    });

    const pool = (D.catalogue && D.catalogue.length) ? D.catalogue.slice()
      : Object.keys(D.meta);
    const names = pool.filter((n) => n !== ex.name).sort((a, b) => a.localeCompare(b));

    const overlay = el("div", "sheet-overlay");
    const sheet = el("div", "sheet sheet-tall");
    sheet.appendChild(el("div", "sheet-title", "Replace " + ex.name));

    const hint = el("div", "sheet-hint",
      "Applies from week " + w + " onward. Earlier weeks keep what you did.");
    sheet.appendChild(hint);

    const search = document.createElement("input");
    search.type = "search";
    search.className = "swap-search";
    search.placeholder = "Filter exercises (" + names.length + ")";
    search.setAttribute("autocomplete", "off");
    sheet.appendChild(search);

    const scroll = el("div", "swap-list");
    sheet.appendChild(scroll);

    function renderItems(q) {
      scroll.innerHTML = "";
      const needle = (q || "").trim().toLowerCase();
      let shownCount = 0;
      names.forEach((n) => {
        if (needle && n.toLowerCase().indexOf(needle) < 0) return;
        shownCount++;
        const isTaken = !!taken[n] && n !== current;
        const isCurrent = n === current;
        const b = el("button",
          "swap-item" + (isCurrent ? " active" : "") + (isTaken ? " taken" : ""), n);
        if (isTaken) {
          b.appendChild(el("span", "taken-tag", "already in this workout"));
        } else if (isCurrent) {
          b.appendChild(el("span", "taken-tag current-tag", "current"));
        } else {
          b.addEventListener("click", () => {
            addSwap(day, ex.name, n, w);
            overlay.remove();
            closeHistory();
            renderDayList();
            toast("Swapped to " + n);
          });
        }
        scroll.appendChild(b);
      });
      if (!shownCount) {
        scroll.appendChild(el("div", "swap-empty", "No exercises match"));
      }
    }
    renderItems("");
    search.addEventListener("input", () => renderItems(search.value));

    const cancel = el("button", "sheet-btn", "Cancel");
    cancel.addEventListener("click", () => { overlay.remove(); closeHistory(); });
    sheet.appendChild(cancel);

    overlay.appendChild(sheet);
    overlay.addEventListener("click", (e) => {
      if (e.target === overlay) { overlay.remove(); closeHistory(); }
    });
    document.body.appendChild(overlay);
    pushHistory("sheet", () => overlay.remove());
    if (window.matchMedia && window.matchMedia("(pointer: fine)").matches) {
      setTimeout(() => { try { search.focus(); } catch (e) {} }, 50);
    }
  }

  $("dl-back").addEventListener("click", () => { show("screen-home"); renderHome(); closeHistory(); });
  $("dl-week").addEventListener("click", openWeekPicker);

  /* ---------------- week picker ---------------- */
  function weekStats(w) {
    let done = 0, total = 0;
    DAYS.forEach((day) => {
      exercisesFor(w, day).forEach((ex) => {
        const n = setCount(ex);
        total += n;
        for (let s = 0; s < n; s++) {
          const v = getSet(w, day, resolveName(day, ex.name, w), s);
          if (v && v.done) done++;
        }
      });
    });
    return { done, total };
  }

  function openWeekPicker() {
    const overlay = el("div", "sheet-overlay");
    const sheet = el("div", "sheet");
    const title = state.cycle > 1
      ? "Select week · Cycle " + state.cycle
      : "Select week";
    sheet.appendChild(el("div", "sheet-title", title));

    const grid = el("div", "week-grid");
    for (let w = 1; w <= 12; w++) {
      const { done, total } = weekStats(w);
      const pct = total ? (done / total) * 100 : 0;
      const cell = el("button", "week-cell" + (w === state.week ? " current" : ""));

      const num = el("div", "wc-num", String(w));
      const tagText = w === 1 ? "Intro" : w === 7 ? "Deload" : "";
      const tag = el("div", "wc-tag", tagText || "\u00a0");
      const barWrap = el("div", "wc-bar");
      const bar = el("i");
      bar.style.width = pct + "%";
      if (done >= total && total > 0) bar.classList.add("full");
      barWrap.appendChild(bar);

      cell.appendChild(num);
      cell.appendChild(tag);
      cell.appendChild(barWrap);
      cell.addEventListener("click", () => {
        state.week = w;
        save();
        overlay.remove();
        if ($("screen-daylist").classList.contains("active")) {
          dayCtx.week = w;
          renderDayList();
        }
        renderHome();
      });
      grid.appendChild(cell);
    }
    sheet.appendChild(grid);

    const close = el("button", "sheet-btn", "Cancel");
    close.addEventListener("click", () => { overlay.remove(); closeHistory(); });
    sheet.appendChild(close);

    overlay.appendChild(sheet);
    overlay.addEventListener("click", (e) => {
      if (e.target === overlay) { overlay.remove(); closeHistory(); }
    });
    document.body.appendChild(overlay);
    pushHistory("sheet", () => overlay.remove());
  }

  $("week-prev").addEventListener("click", () => {
    if (state.week > 1) { state.week--; save(); renderHome(); }
  });
  $("week-next").addEventListener("click", () => {
    if (state.week < 12) { state.week++; save(); renderHome(); }
  });
  $("btn-summary").addEventListener("click", openSummary);
  $("btn-export").addEventListener("click", exportData);
  $("btn-settings").addEventListener("click", openSettings);
  $("week-open").addEventListener("click", openWeekPicker);
  $("btn-finish-cycle").addEventListener("click", openFinishCycle);

  function openFinishCycle() {
    const next = state.cycle + 1;
    const overlay = el("div", "sheet-overlay");
    const sheet = el("div", "sheet");
    sheet.appendChild(el("div", "sheet-title", "Start cycle " + next + "?"));

    const p = el("div", "sheet-hint");
    p.textContent = "Cycle " + state.cycle + " stays saved. Week 1 of cycle " + next +
      " will use your final cycle " + state.cycle + " numbers as the reference.";
    sheet.appendChild(p);

    const go = el("button", "sheet-btn primary", "Start cycle " + next);
    go.addEventListener("click", () => {
      state.cycle = next;
      state.week = 1;
      save();
      overlay.remove();
      renderHome();
      toast("Cycle " + next + " started");
    });
    sheet.appendChild(go);

    const cancel = el("button", "sheet-btn", "Cancel");
    cancel.addEventListener("click", () => { overlay.remove(); closeHistory(); });
    sheet.appendChild(cancel);

    overlay.appendChild(sheet);
    overlay.addEventListener("click", (e) => {
      if (e.target === overlay) { overlay.remove(); closeHistory(); }
    });
    document.body.appendChild(overlay);
    pushHistory("sheet", () => overlay.remove());
  }

  /* ---------------- workout ---------------- */
  let cur = { week: 1, day: null, idx: 0, exs: [] };

  function openWorkout(day, startName) {
    cur.week = state.week;
    cur.day = day;
    cur.exs = exercisesFor(cur.week, day);
    if (startName) {
      const i = cur.exs.findIndex((e) => e.name === startName);
      cur.idx = i >= 0 ? i : firstUnfinished(cur.exs, cur.week, day);
    } else {
      cur.idx = firstUnfinished(cur.exs, cur.week, day);
    }
    $("wo-title").textContent = day;
    show("screen-workout");
    renderExercise();
    pushHistory("screen", null);
  }

  function firstUnfinished(exs, w, day) {
    for (let i = 0; i < exs.length; i++) {
      const n = setCount(exs[i]);
      const nm = resolveName(day, exs[i].name, w);
      let allDone = true;
      for (let s = 0; s < n; s++) {
        const v = getSet(w, day, nm, s);
        if (!v || !v.done) { allDone = false; break; }
      }
      if (!allDone) return i;
    }
    return 0;
  }

  function show(id) {
    document.querySelectorAll(".screen").forEach((s) => s.classList.remove("active"));
    $(id).classList.add("active");
    window.scrollTo(0, 0);
  }

  /* ---------------- back navigation ----------------
     Android's back gesture pops history. Each screen/sheet pushes one entry on
     open and consumes it on close, so back walks Workout -> Day list -> Home
     instead of leaving the app. */
  const SCREEN_STACK = [];
  let ignorePop = 0;

  function screenName() {
    const a = document.querySelector(".screen.active");
    return a ? a.id : "screen-home";
  }

  function pushHistory(kind, onBack) {
    SCREEN_STACK.push({ kind: kind, onBack: onBack });
    try { history.pushState({ mm: SCREEN_STACK.length }, ""); } catch (e) {}
  }

  /* Called when the user closes something with an in-app control.
     Rewind the browser history by one so the stack stays aligned. */
  function closeHistory() {
    if (!SCREEN_STACK.length) return;
    SCREEN_STACK.pop();
    ignorePop++;
    try { history.back(); } catch (e) { ignorePop--; }
  }

  /* Called by popstate: the browser already moved back one entry. */
  function handlePop() {
    if (ignorePop > 0) { ignorePop--; return; }
    if (!SCREEN_STACK.length) return; // nothing of ours left; let the app exit
    const entry = SCREEN_STACK.pop();
    if (entry.kind === "sheet") {
      try { entry.onBack && entry.onBack(); } catch (e) {}
      return;
    }
    const s = screenName();
    if (s === "screen-workout") {
      show("screen-daylist");
      dayCtx.day = cur.day;
      dayCtx.week = cur.week;
      renderDayList();
    } else if (s === "screen-daylist" || s === "screen-summary") {
      show("screen-home");
      renderHome();
    }
  }

  window.addEventListener("popstate", handlePop);

  function renderExercise() {
    const ex = cur.exs[cur.idx];
    if (!ex) return;
    const w = cur.week, day = cur.day;
    const n = setCount(ex);
    const shown = resolveName(day, ex.name, w);
    const mk = meta(shown);

    $("ex-name").textContent = shown;
    $("wo-count").textContent = cur.idx + 1 + " / " + cur.exs.length;

    // meta line: targets on top, logistics below
    const t = [];
    if (ex.reps && ex.reps !== "N/A") t.push(ex.reps + " reps");
    if (mk.kind === "timed") t.push("time");
    if (ex.rir1 && ex.rir1 !== "N/A") t.push("RIR " + ex.rir1 + (ex.rir2 && ex.rir2 !== "N/A" ? " / " + ex.rir2 : ""));
    $("ex-targets").textContent = t.join("  ·  ");

    const logistics = [];
    if (ex.rest && ex.rest !== "N/A") logistics.push("rest " + ex.rest);
    if (ex.warm && ex.warm !== "N/A") logistics.push("warm-up " + ex.warm + " sets");
    $("ex-logistics").textContent = logistics.join("  ·  ");
    $("ex-logistics").style.display = logistics.length ? "" : "none";

    // last-set intensity technique: always visible, tappable for the definition.
    // The node is rebuilt each render so listeners can never stack up.
    const oldTech = $("ex-tech");
    const techBar = el("div", "ex-tech");
    techBar.id = "ex-tech";
    oldTech.replaceWith(techBar);
    if (ex.tech && ex.tech !== "N/A") {
      techBar.style.display = "";
      techBar.appendChild(el("div", "tech-label", ex.tech));
      const note = (D.techNotes || {})[ex.tech];
      if (note) {
        techBar.appendChild(el("div", "tech-more", "tap for how to do it"));
        techBar.addEventListener("click", () => openTechNote(ex.tech));
        techBar.classList.add("tappable");
      }
    } else {
      techBar.style.display = "none";
    }

    // notes panel (notes only; technique moved out)
    const notes = $("ex-notes");
    notes.innerHTML = "";
    if (ex.notes) notes.appendChild(el("div", null, ex.notes));
    else notes.appendChild(el("div", null, "No notes."));
    notes.classList.remove("open");

    // dots
    const dots = $("ex-dots");
    dots.innerHTML = "";
    cur.exs.forEach((e, i) => {
      const d = el("div", "ex-dot");
      const cnt = setCount(e);
      let done = true;
      for (let s = 0; s < cnt; s++) {
        const v = getSet(w, day, resolveName(day, e.name, w), s);
        if (!v || !v.done) { done = false; break; }
      }
      if (done) d.classList.add("done");
      if (i === cur.idx) d.classList.add("current");
      dots.appendChild(d);
    });

    // progress
    let doneSets = 0, totalSets = 0;
    cur.exs.forEach((e) => {
      const cnt = setCount(e);
      totalSets += cnt;
      const nm = resolveName(day, e.name, w);
      for (let s = 0; s < cnt; s++) {
        const v = getSet(w, day, nm, s);
        if (v && v.done) doneSets++;
      }
    });
    $("wo-progress").style.width = totalSets ? (doneSets / totalSets) * 100 + "%" : "0%";

    // sets
    const list = $("set-list");
    list.innerHTML = "";
    for (let i = 0; i < n; i++) {
      list.appendChild(renderSet(ex, i, w, day));
    }

    // nav buttons
    $("ex-prev").disabled = cur.idx === 0;
    const last = cur.idx === cur.exs.length - 1;
    $("ex-next").textContent = last ? "Finish" : "Next ›";
  }

  function renderSet(ex, i, w, day) {
    const nm = resolveName(day, ex.name, w);
    const mk = meta(nm);
    const cur = getSet(w, day, nm, i) || {};
    const prev = prevSession(w, day, nm, i);
    const range = repRange(ex);

    const card = el("div", "set-card" + (cur.done ? " done" : ""));

    // header
    const top = el("div", "set-top");
    top.appendChild(el("div", "set-lbl", "Set " + (i + 1)));
    top.appendChild(el("div", "spacer"));
    const chk = el("button", "check" + (cur.done ? " on" : ""), cur.done ? "✓" : "");
    chk.addEventListener("click", () => {
      const v = getSet(w, day, nm, i) || {};
      v.done = !v.done;
      putSet(w, day, nm, i, v);
      buzz(12);
      // auto-copy set 1 -> set 2 when marking set 1 done and set 2 empty
      if (v.done && i === 0 && setCount(ex) > 1) {
        const next = getSet(w, day, nm, 1);
        if (!next || (next.w == null && next.reps == null && next.secs == null)) {
          putSet(w, day, nm, 1, { w: v.w, reps: v.reps, secs: v.secs });
        }
      }
      renderExercise();
    });
    top.appendChild(chk);
    card.appendChild(top);

    // rows per kind
    if (mk.kind === "timed") {
      card.appendChild(fieldRow("secs", cur.secs, "sec", 5, w, day, ex, i, nm));
      card.appendChild(fieldRow("w", cur.w, "in", 2.5, w, day, ex, i, nm));
    } else if (mk.kind === "bw") {
      card.appendChild(fieldRow("reps", cur.reps, "reps", 1, w, day, ex, i, nm));
      card.appendChild(fieldRow("w", cur.w, "kg", 2.5, w, day, ex, i, nm));
    } else {
      card.appendChild(fieldRow("w", cur.w, "kg", settings().inc, w, day, ex, i, nm));
      card.appendChild(fieldRow("reps", cur.reps, "reps", 1, w, day, ex, i, nm));
    }

    // previous + delta
    const pl = el("div", "prev-line");
    let prevTxt = "first time";
    if (prev) {
      prevTxt = describePrev(prev);
    }
    pl.appendChild(el("span", "prev-val", prev ? "last: " + prevTxt : "no history"));
    const d = delta(
      { w: cur.w, reps: cur.reps, secs: cur.secs, _name: nm },
      prev ? { w: prev.w, reps: prev.reps, secs: prev.secs } : null
    );
    if (prev && (cur.w != null || cur.reps != null || cur.secs != null)) {
      pl.appendChild(el("span", "delta " + d.cls, d.txt));
    }
    card.appendChild(pl);

    // failure toggle
    const fr = el("div", "failure-row");
    fr.appendChild(el("div", "cap2", "Failure?"));
    const tg = el("button", "toggle" + (cur.failure ? " on" : ""), cur.failure ? "Yes" : "No");
    tg.addEventListener("click", () => {
      const v = getSet(w, day, nm, i) || {};
      v.failure = !v.failure;
      putSet(w, day, nm, i, v);
      buzz(8);
      renderExercise();
    });
    fr.appendChild(tg);
    card.appendChild(fr);

    return card;
  }

  function describePrev(p) {
    if (p.secs != null && p.secs !== 0) {
      const extra = p.w ? " +" + fmt(p.w) + "kg" : "";
      return p.secs + " sec" + extra;
    }
    if (!p.w) {
      return "BW × " + p.reps;
    }
    return fmt(p.w) + " kg × " + p.reps;
  }

  function fieldRow(field, value, unit, step, w, day, ex, i, nm) {
    const row = el("div", "row");
    const caps = { w: meta(nm || ex.name).kind === "timed" ? "added" : "weight", reps: "reps", secs: "time" };
    row.appendChild(el("div", "cap", caps[field] || field));

    const st = el("div", "stepper");
    const minus = el("button", null, "−");
    const plus = el("button", null, "+");

    const center = el("div", "center");
    const valEl = el("div", "value" + (value == null ? " empty" : ""), value == null ? "—" : fmt(value));
    const unitEl = el("span", "unit", unit);
    center.appendChild(valEl);
    center.appendChild(unitEl);

    function commit(v) {
      const rec = getSet(w, day, nm, i) || {};
      if (v == null) delete rec[field];
      else rec[field] = v;
      putSet(w, day, nm, i, rec);
      renderExercise();
    }

    minus.addEventListener("click", () => {
      const b = value == null ? 0 : Number(value);
      commit(Math.max(0, Math.round((b - step) * 100) / 100));
      buzz(6);
    });
    plus.addEventListener("click", () => {
      const b = value == null ? 0 : Number(value);
      commit(Math.round((b + step) * 100) / 100);
      buzz(6);
    });

    valEl.addEventListener("click", () => {
      const input = document.createElement("input");
      input.type = "number";
      input.inputMode = "decimal";
      input.step = String(step);
      input.value = value == null ? "" : String(value);
      center.replaceChild(input, valEl);
      input.focus();
      input.select();
      const finish = () => {
        const raw = input.value.trim();
        commit(raw === "" ? null : Number(raw));
      };
      input.addEventListener("blur", finish);
      input.addEventListener("keydown", (e) => {
        if (e.key === "Enter") { input.blur(); }
      });
    });

    st.appendChild(minus);
    st.appendChild(center);
    st.appendChild(plus);
    row.appendChild(st);
    return row;
  }

  $("ex-prev").addEventListener("click", () => {
    if (cur.idx > 0) { cur.idx--; renderExercise(); window.scrollTo(0, 0); }
  });
  $("ex-next").addEventListener("click", () => {
    if (cur.idx < cur.exs.length - 1) {
      cur.idx++;
      renderExercise();
      window.scrollTo(0, 0);
    } else {
      // last exercise -> back to the day list, now fully ticked
      show("screen-daylist");
      dayCtx.day = cur.day;
      dayCtx.week = cur.week;
      renderDayList();
    }
  });
  $("wo-back").addEventListener("click", () => {
    show("screen-daylist");
    dayCtx.day = cur.day;
    dayCtx.week = cur.week;
    renderDayList();
    closeHistory();
  });
  $("btn-info").addEventListener("click", () => {
    $("ex-notes").classList.toggle("open");
  });

  /* swipe between exercises */
  let touchX = null, touchY = null;
  document.addEventListener("touchstart", (e) => {
    if (!$("screen-workout").classList.contains("active")) return;
    touchX = e.touches[0].clientX;
    touchY = e.touches[0].clientY;
  }, { passive: true });
  document.addEventListener("touchend", (e) => {
    if (touchX == null) return;
    const dx = e.changedTouches[0].clientX - touchX;
    const dy = e.changedTouches[0].clientY - touchY;
    touchX = touchY = null;
    if (Math.abs(dx) < 70 || Math.abs(dy) > 60) return;
    if (document.querySelector(".stepper input")) return;
    if (dx < 0 && cur.idx < cur.exs.length - 1) { cur.idx++; renderExercise(); window.scrollTo(0, 0); }
    if (dx > 0 && cur.idx > 0) { cur.idx--; renderExercise(); window.scrollTo(0, 0); }
  }, { passive: true });

  /* ---------------- summary ---------------- */
  function openSummary() {
    const w = state.week;
    $("sum-week").textContent = w;
    let sets = 0, vol = 0;
    const wrap = $("sum-days");
    wrap.innerHTML = "";
    DAYS.forEach((day) => {
      const exs = exercisesFor(w, day);
      const card = el("div", "sum-card");
      card.appendChild(el("div", "n", day));
      let dSets = 0;
      exs.forEach((ex) => {
        const n = setCount(ex);
        const nm = resolveName(day, ex.name, w);
        const lines = [];
        for (let i = 0; i < n; i++) {
          const v = getSet(w, day, nm, i);
          if (v && v.done) {
            dSets++;
            sets++;
            if (v.w && v.reps) vol += v.w * v.reps;
            lines.push("Set " + (i + 1) + ": " + describePrev(v) + (v.failure ? " · fail" : ""));
          }
        }
        if (lines.length) {
          const r = el("div");
          const nmEl = el("div", "sum-row");
          nmEl.style.color = "var(--text)";
          nmEl.style.fontWeight = "600";
          nmEl.textContent = nm;
          r.appendChild(nmEl);
          lines.forEach((l) => {
            const lr = el("div", "sum-row");
            lr.style.paddingLeft = "10px";
            lr.textContent = l;
            r.appendChild(lr);
          });
          card.appendChild(r);
        }
      });
      if (dSets === 0) {
        const e = el("div", "sum-row", "nothing logged");
        e.style.fontStyle = "italic";
        card.appendChild(e);
      }
      wrap.appendChild(card);
    });
    $("sum-sets").textContent = sets;
    $("sum-vol").textContent = Math.round(vol);
    show("screen-summary");
    pushHistory("screen", null);
  }
  $("sum-back").addEventListener("click", () => { show("screen-home"); renderHome(); closeHistory(); });
  $("sum-export").addEventListener("click", exportData);

  /* ---------------- export ---------------- */
  function buildRows() {
    const rows = [["Cycle", "Week", "Day", "Exercise", "Set", "Weight", "Reps", "Seconds", "Failure", "Done"]];
    Object.keys(state.logs).forEach((k) => {
      const v = state.logs[k];
      const parts = k.split("|");
      // cycle|week|day|exercise|set
      const [cyc, w, day, name, i] = parts;
      rows.push([cyc, w, day, name, Number(i) + 1,
        v.w != null ? v.w : "", v.reps != null ? v.reps : "",
        v.secs != null ? v.secs : "", v.failure ? "Yes" : "", v.done ? "Yes" : ""]);
    });
    return rows;
  }

  function exportData() {
    const rows = buildRows();
    const csv = rows.map((r) => r.map((c) => {
      const s = String(c);
      return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
    }).join(",")).join("\r\n");

    const json = JSON.stringify({
      week: state.week,
      cycle: state.cycle,
      swaps: state.swaps,
      logs: state.logs
    }, null, 2);
    const stamp = new Date().toISOString().slice(0, 10);

    showExportSheet(csv, json, stamp);
  }

  function download(filename, text, mime) {
    const blob = new Blob([text], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 1000);
  }

  function showExportSheet(csv, json, stamp) {
    const overlay = el("div");
    overlay.style.cssText = "position:fixed;inset:0;z-index:200;background:rgba(0,0,0,.6);display:flex;align-items:flex-end";
    const sheet = el("div");
    sheet.style.cssText = "width:100%;background:var(--bg-2);border-radius:18px 18px 0 0;padding:18px 16px calc(18px + env(safe-area-inset-bottom));border-top:1px solid var(--line)";
    const h = el("div", null, "Export");
    h.style.cssText = "font-size:16px;font-weight:700;margin-bottom:14px";
    sheet.appendChild(h);

    const mk = (label, fn, primary) => {
      const b = el("button", null, label);
      b.style.cssText = "display:block;width:100%;padding:15px;margin-bottom:9px;font-size:15px;font-weight:600;" +
        (primary ? "background:var(--blue);border-color:var(--blue);color:#fff" : "");
      b.addEventListener("click", fn);
      sheet.appendChild(b);
    };

    mk("Download CSV (for Sheets)", () => {
      download("minmax-" + stamp + ".csv", csv, "text/csv");
      toast("CSV downloaded");
    }, true);
    mk("Download JSON backup", () => {
      download("minmax-backup-" + stamp + ".json", json, "application/json");
      toast("Backup downloaded");
    });
    mk("Copy CSV", async () => {
      try {
        await navigator.clipboard.writeText(csv);
        toast("CSV copied");
      } catch (e) {
        toast("Copy failed — use download");
      }
    });
    mk("Cancel", () => { overlay.remove(); closeHistory(); });

    overlay.appendChild(sheet);
    overlay.addEventListener("click", (e) => {
      if (e.target === overlay) { overlay.remove(); closeHistory(); }
    });
    document.body.appendChild(overlay);
    pushHistory("sheet", () => overlay.remove());
  }

  /* ---------------- settings ---------------- */
  function openSettings() {
    const s = settings();
    const overlay = el("div");
    overlay.style.cssText = "position:fixed;inset:0;z-index:200;background:rgba(0,0,0,.6);display:flex;align-items:flex-end";
    const sheet = el("div");
    sheet.style.cssText = "width:100%;background:var(--bg-2);border-radius:18px 18px 0 0;padding:18px 16px calc(18px + env(safe-area-inset-bottom));border-top:1px solid var(--line)";
    sheet.appendChild(el("div", null, "Settings")).style.cssText = "font-size:16px;font-weight:700;margin-bottom:16px";

    function seg(title, opts, current, onPick) {
      const wrap = el("div");
      wrap.style.marginBottom = "16px";
      const lab = el("div", null, title);
      lab.style.cssText = "font-size:12px;color:var(--dim);text-transform:uppercase;letter-spacing:.6px;margin-bottom:8px";
      wrap.appendChild(lab);
      const row = el("div");
      row.style.cssText = "display:flex;gap:8px";
      opts.forEach(([val, label]) => {
        const b = el("button", null, label);
        b.style.cssText = "flex:1;padding:12px;font-size:14px;font-weight:600;" +
          (String(val) === String(current) ? "background:var(--blue);border-color:var(--blue);color:#fff" : "");
        b.addEventListener("click", () => { onPick(val); overlay.remove(); openSettings(); });
        row.appendChild(b);
      });
      wrap.appendChild(row);
      return wrap;
    }

    sheet.appendChild(seg("Unit", [["kg", "kg"], ["lb", "lb"]], s.unit, (v) => { s.unit = v; saveSettings(s); }));
    sheet.appendChild(seg("Weight step", [["1.25", "1.25"], ["2.5", "2.5"], ["5", "5"]], String(s.inc), (v) => { s.inc = Number(v); saveSettings(s); }));

    const danger = el("button", null, "Clear all logged data");
    danger.style.cssText = "display:block;width:100%;padding:14px;font-size:14px;font-weight:600;color:#ff9a94;border-color:#5a2422;margin-bottom:9px";
    danger.addEventListener("click", () => {
      if (confirm("Delete every logged set? This cannot be undone.")) {
        state.logs = {};
        save();
        overlay.remove();
        renderHome();
        toast("All data cleared");
      }
    });
    sheet.appendChild(danger);

    const close = el("button", null, "Close");
    close.style.cssText = "display:block;width:100%;padding:15px;font-size:15px;font-weight:600";
    close.addEventListener("click", () => { overlay.remove(); closeHistory(); });
    sheet.appendChild(close);

    overlay.appendChild(sheet);
    overlay.addEventListener("click", (e) => {
      if (e.target === overlay) { overlay.remove(); closeHistory(); }
    });
    document.body.appendChild(overlay);
    pushHistory("sheet", () => overlay.remove());
  }

  /* ---------------- wake lock ---------------- */
  let wakeLock = null;
  async function requestWake() {
    try {
      if ("wakeLock" in navigator) wakeLock = await navigator.wakeLock.request("screen");
    } catch (e) {}
  }
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible" && $("screen-workout").classList.contains("active")) requestWake();
  });

  /* ---------------- boot ---------------- */
  renderHome();
  // base history entry so the first Back from Home exits cleanly
  try { history.replaceState({ mm: 0 }, ""); } catch (e) {}
  if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("sw.js").catch(() => {});
    });
  }
  // expose for verification harness
  window.__mm = {
    state: () => state,
    render: renderHome,
    open: (day, week) => { if (week) state.week = week; openWorkout(day); },
    set: (w, d, n, i, v) => { putSet(w, d, n, i, v); },
    delta: delta,
    prev: prevSession,
    exercisesFor: exercisesFor,
    setCount: setCount,
    resolveName: resolveName,
    addSwap: addSwap,
    clearSwapAt: clearSwapAt,
    exportCsv: () => buildRows().map((r) => r.join(",")).join("\n"),
    cycleUp: () => {
      state.cycle += 1;
      state.week = 1;
      save();
      renderHome();
      return state.cycle;
    }
  };
})();
