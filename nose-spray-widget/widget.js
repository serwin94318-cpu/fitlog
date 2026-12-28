const FULL = { maxWidth: "infinity", maxHeight: "infinity" };
const LEFT = { maxWidth: "infinity", frameAlign: "leading" };
const DAY = 86400000;
const dayAt = (year, month, day) => Date.UTC(year, month - 1, day) / DAY;
const FORMATS = new Map(), formatOf = (locale, options) => { const key = locale + JSON.stringify(options); if (!FORMATS.has(key)) FORMATS.set(key, new Intl.DateTimeFormat(locale, options)); return FORMATS.get(key); };
const dayOf = (when, zone) => {
  if (typeof when === "string" && /^\d{4}-\d{2}-\d{2}([T ][\d:.]+)?$/.test(when)) return dayAt(+when.slice(0, 4), +when.slice(5, 7), +when.slice(8, 10));
  if (typeof when === "number" && Math.abs(when) < 1e7) return when;
  const date = new Date(typeof when === "number" && when >= 1e9 && when < 4e9 ? when * 1000 : when ?? NaN), p = {};
  if (isNaN(date)) return NaN;
  for (const { type, value } of formatOf("en-US", { timeZone: zone, year: "numeric", month: "numeric", day: "numeric" }).formatToParts(date)) p[type] = +value;
  return dayAt(p.year, p.month, p.day);
};
const partsOf = day => { const d = new Date(day * DAY); return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, n: d.getUTCDate(), weekday: d.getUTCDay() }; };
const daysFrom = (first, n) => Array.from({ length: n }, (_, i) => first + i);
const weekOf = (day, firstWeekday = 0) => daysFrom(day - (partsOf(day).weekday - firstWeekday + 7) % 7, 7);
const WEEKDAYS = ["日", "一", "二", "三", "四", "五", "六"];

// Colors: white until sprayed, then the ground turns green.
const GREEN = { light: "#22B35A", dark: "#3CC474" }, ON_GREEN = "#06210F";
const BROWN = { light: "#5A3420", dark: "#A9714B" }, LABEL = { light: "#F6EBDD", dark: "#F3E4D2" };
const INK = { light: "#12261B", dark: "#ECF7F0" }, GRAY = { light: "#12261BB3", dark: "#ECF7F0B3" };
const GROUND = { light: "#FFFFFF", dark: "#141A17" }, GROUND_DONE = { light: "#D5F3DF", dark: "#0F3520" };

const settingsOf = ctx => ctx.settings ?? Object.fromEntries(Object.entries(widget.settings).map(([key, s]) => [key, s.default]));
// "4", "4:30 am", "19:30" as minutes after midnight, else 4:00
const resetOf = ctx => {
  const m = String(settingsOf(ctx).resetTime ?? "").trim().match(/^(上午|下午)?\s*(\d{1,2})(?:[:：](\d{2}))?\s*(am|pm)?$/i);
  if (!m) return 240;
  const pm = m[1] === "下午" || /pm/i.test(m[4] ?? ""), am = m[1] === "上午" || /am/i.test(m[4] ?? "");
  const h = pm ? (+m[2] % 12) + 12 : am ? +m[2] % 12 : +m[2], min = +(m[3] ?? 0);
  return h > 23 || min > 59 ? 240 : h * 60 + min;
};
const todayOf = ctx => dayOf(ctx.now - resetOf(ctx) * 60000, ctx.timeZone);
const clock = (ms, ctx) => formatOf("zh-TW", { timeZone: ctx.timeZone, hour: "numeric", minute: "2-digit", hourCycle: ctx.units?.hours === 12 ? "h12" : "h23" }).format(new Date(ms));
const facts = ctx => {
  const log = ctx.state.log, today = todayOf(ctx), goal = settingsOf(ctx).dailyGoal, times = log[today] ?? [], n = times.length;
  const past = Object.keys(log).map(Number).filter(d => d < today && log[d].length), last = past.length ? Math.max(...past) : null;
  return {
    log, today, goal, n, done: n >= goal, at: n ? clock(times[n - 1], ctx) : "",
    word: n >= goal ? "✓" : n ? n + "/" + goal + " 次" : "還沒",
    ago: last === null ? "" : today - last === 1 ? "昨天" + clock(log[last].at(-1), ctx).replace(/^(?=\d)/, " ") : "上次 " + (today - last) + " 天前",
    share: d => Math.min(1, (log[d]?.length ?? 0) / goal),
  };
};

const t = (s, font, weight, o = {}) => Text(String(s), { font, weight, color: INK, lineLimit: 1, ...o });
const second = (s, font = 15, o = {}) => t(s, font, "regular", { color: GRAY, ...o });
// The cap of the bottle: solid = sprayed, pale = not yet.
const cap = (w, h, share, o = {}) => Path({ d: [["M", 0, 1], ["L", 0, w / 2 / h], ["A", 0.5, w / 2 / h, 0.5, 180, 360], ["L", 1, 1], ["Z"]], width: w, height: h, fill: GREEN, opacity: share >= 1 ? 1 : share > 0 ? 0.6 : 0.25, ...o });
const bottle = (w, h, share, label) => {
  const top = Math.round(h * 0.7), base = h - top - 2;
  return VStack({ spacing: 2, width: w, height: h },
    ZStack({ width: w, height: top }, cap(w, top, share, { accentable: true, label })),
    ZStack({ width: w, height: base }, RoundedRectangle({ radius: Math.min(10, Math.max(2, w * 0.12)), fill: BROWN, width: w, height: base }), w >= 24 ? Rectangle({ fill: LABEL, width: w, height: Math.round(base * 0.5) }) : null));
};
const logButton = (f, height) => Button({ action: "log", maxWidth: "infinity" },
  Text(f.n ? "再記一次" : "我噴了", { font: 15, weight: "semibold", color: GROUND, lineLimit: 1, height, maxWidth: "infinity", background: INK, clip: "capsule" }));
const undoButton = hidden => Button({ action: "undo", hidden }, Icon("arrow-bend-up-left", { label: "復原，取消這次紀錄", font: 17, color: GRAY, width: 32, height: 32, frameAlign: "trailing" }));
// Under the state: the time of today, else the last time before.
const line = (f, font, o) => f.n ? t(f.at, 15, "semibold", { privacy: true, ...o }) : second(f.ago, font, { privacy: true, ...o });
// The slot of the control: the button until it is done, then the last time before today, and undo.
const slot = (f, height, font) => HStack({ spacing: f.done ? 0 : 8, height, maxWidth: "infinity", margin: { trailing: f.done ? -4 : 0 } },
  f.done ? second(f.ago, font, { ...LEFT, privacy: true }) : logButton(f, height),
  f.done || f.goal > 1 ? undoButton(f.n === 0) : null);
// Not yet: a word. Done: only a check mark, in the same room.
const says = (f, font, o) => f.done
  ? Icon("check", { label: "今天有噴", font, weight: "bold", color: { light: "#137A3A", dark: "#5BDB90" }, height: Math.ceil(font * 1.2), accentable: true, privacy: true, effect: { value: f.n }, ...o })
  : t(f.word, font, "bold", { height: Math.ceil(font * 1.2), contentTransition: "numericText", accentable: true, privacy: true, ...o });

// Whole weeks up to this one: each day is a cap with its date. Dates stand centered in their caps.
const calendar = (f, weeks, w, h, gap) => {
  const first = weekOf(f.today)[0] - (weeks - 1) * 7, days = daysFrom(first, weeks * 7), sprayed = days.filter(d => f.share(d) >= 1).length;
  return VStack({ spacing: 0, maxWidth: "infinity" },
    HStack({ height: 18, maxWidth: "infinity" }, t("近 " + weeks + " 週", 15, "semibold", LEFT), sprayed ? second("噴了 " + sprayed + " 天", 15, { privacy: true }) : null),
    HStack({ spacing: 0, maxWidth: "infinity", padding: { top: 8, bottom: 4 } }, WEEKDAYS.map(d => second(d, 13, { maxWidth: "infinity" }))),
    VStack({ spacing: gap, maxWidth: "infinity" }, daysFrom(0, weeks).map(k => HStack({ spacing: 0, height: h, maxWidth: "infinity" }, days.slice(k * 7, k * 7 + 7).map(d => {
      const share = f.share(d), n = partsOf(d).n;
      return ZStack({ height: h, maxWidth: "infinity" }, d > f.today ? null : cap(w, h, share),
        t(n, 13, d === f.today ? "bold" : "regular", { color: d > f.today ? GRAY : share >= 1 ? ON_GREEN : INK, width: w, frameAlign: "center", textAlign: "center", padding: { top: 6 } }));
    })))));
};

widget = {
  layout: 2,
  settings: {
    dailyGoal: { title: "每天噴幾次", type: "number", min: 1, max: 4, step: 1, default: 1 },
    resetTime: { title: "幾點算新的一天", type: "text", default: "4:00" },
  },
  initialState: { log: {} },
  refreshMinutes: 720,
  // The new day, and the evening when it is still open.
  timeline(ctx) {
    const d = new Date(ctx.now), reset = resetOf(ctx), at = (i, min) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + i, 0, min).getTime() + 1000;
    return [0, 1, 2].flatMap(i => [at(i, reset), at(i, 1260)]).filter(ms => ms > ctx.now).sort((a, b) => a - b).map(ms => ({ at: ms, state: {} }));
  },
  relevantNow(ctx) { return !facts(ctx).done && new Date(ctx.now).getHours() >= 21; },
  actions: {
    log(ctx) {
      const f = facts(ctx);
      if (f.done) return;
      ctx.state.log[f.today] = [...(f.log[f.today] ?? []), ctx.now];
      for (const d of Object.keys(ctx.state.log)) if (+d < f.today - 200) delete ctx.state.log[d];
    },
    undo(ctx) {
      const f = facts(ctx);
      if (f.n > 1) ctx.state.log[f.today] = f.log[f.today].slice(0, -1);
      else delete ctx.state.log[f.today];
    },
  },
  render(ctx) {
    const f = facts(ctx), fam = ctx.family, ground = f.done ? GROUND_DONE : GROUND;
    const root = { containerBackground: { linear: [ground, ground] }, tint: GREEN, color: INK, design: "rounded", padding: 4, ...FULL };
    const name = f.done ? "今天噴過了" : "今天還沒噴完";
    const now = share => bottle(...share, f.share(f.today), name);
    if (fam === "small") return VStack({ ...root, align: "leading", spacing: 0 },
      HStack({ align: "top", spacing: 4, height: 76, maxWidth: "infinity" },
        VStack({ align: "leading", spacing: 2, ...LEFT }, second("今天鼻噴", 15), says(f, 28), line(f, 13)),
        now([24, 76])),
      Spacer({ minLength: 0 }), slot(f, 36, 13));
    if (fam === "medium") return HStack({ ...root, spacing: 20 },
      VStack({ align: "leading", spacing: 2, width: 120, maxHeight: "infinity" }, second("今天鼻噴", 15, LEFT), says(f, 28, LEFT), line(f, 15, LEFT), Spacer({ minLength: 0 }), slot(f, 36, 13)),
      VStack({ align: "leading", spacing: 0, ...FULL }, second("近 7 天", 15, { ...LEFT, padding: { leading: 2 } }), Spacer({ minLength: 0 }),
        HStack({ spacing: 0, maxWidth: "infinity" }, daysFrom(f.today - 6, 7).map(d => VStack({ spacing: 6, maxWidth: "infinity" }, bottle(18, 68, f.share(d), "星期" + WEEKDAYS[partsOf(d).weekday] + (f.share(d) >= 1 ? "，有噴" : "，沒有紀錄")),
          t(WEEKDAYS[partsOf(d).weekday], 13, d === f.today ? "bold" : "regular", { color: d === f.today ? INK : GRAY }))))));
    const top = (w, h, font) => HStack({ spacing: 20, height: h, maxWidth: "infinity" }, now([w, h]),
      VStack({ align: "leading", spacing: 2, ...FULL }, second("今天鼻噴", 15, LEFT), says(f, font, LEFT), line(f, 15, LEFT), Spacer({ minLength: 0 }), slot(f, 36, 15)));
    if (fam === "extraWide") return HStack({ ...root, spacing: 32 }, top(124, ctx.height - 40, 48), VStack({ ...FULL }, calendar(f, 5, 40, 48, 6)));
    const xl = fam === "extraLarge";
    return VStack({ ...root, spacing: 0 }, xl ? top(72, 184, 48) : top(48, 122, 28), Spacer({ minLength: 12 }), xl ? calendar(f, 7, 29, 34, 4) : calendar(f, 4, 27, 31, 4));
  },
  extraWide: ctx => widget.render(ctx),
  lockScreen: {
    circular: ctx => { const f = facts(ctx); return f.done ? Icon("check", { label: "今天鼻噴，有噴", font: 34, weight: "bold", privacy: true }) : VStack({ spacing: 2 }, Icon("drop", { font: 20 }), Text(f.word, { font: 13, weight: "semibold", lineLimit: 1, minScale: 0.6, privacy: true })); },
    rectangular: ctx => { const f = facts(ctx); return VStack({ align: "leading", spacing: 0, ...LEFT },
      Text("今天鼻噴", { font: 15, weight: "semibold", lineLimit: 1 }),
      f.done ? Icon("check", { label: "有噴", font: 15, weight: "bold", privacy: true }) : Text(f.word, { font: 15, lineLimit: 1, privacy: true }),
      Text(f.n ? f.at : f.ago, { font: 15, color: "secondary", lineLimit: 1, privacy: true })); },
    inline: ctx => { const f = facts(ctx); return Text("鼻噴：" + f.word + (f.done ? " " + f.at : ""), { privacy: true }); },
  },
  // The value is a date and a time, so it stays true when iOS shows it for days.
  control: ctx => {
    const all = Object.values(ctx.state.log).flat(), last = all.length ? Math.max(...all) : null, p = last === null ? null : partsOf(dayOf(last, ctx.timeZone));
    return { title: "記錄鼻噴", value: p ? p.month + "/" + p.n + " " + clock(last, ctx) : "還沒有紀錄", icon: "drop", action: "log", privacy: true };
  },
};
