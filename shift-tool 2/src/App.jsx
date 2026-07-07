import React, { useState, useMemo, useEffect } from "react";

/* ---- 自動保存 (localStorage / 失敗しても動作継続) ---- */
const STORAGE_KEY = "shift-tool-v1";
const loadSaved = () => {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch { return null; }
};
const saveState = obj => {
  try { window.localStorage.setItem(STORAGE_KEY, JSON.stringify(obj)); } catch { /* noop */ }
};
const clearSaved = () => {
  try { window.localStorage.removeItem(STORAGE_KEY); } catch { /* noop */ }
};
const SAVED = loadSaved();

/* ============================================================
   8月シフト作成ツール (2026年8月 / 8月1日=土曜)
   クリニック: あ・い・う・え・お (+か: 手動のみ)
   ============================================================ */

/* ---- カレンダー (対象年月で切替) ---- */
let YEAR = 2026;
let MONTH = 7; // 0-indexed
let NUM_DAYS = 31;
const setCal = (year, month1) => {
  YEAR = year;
  MONTH = month1 - 1;
  NUM_DAYS = new Date(year, month1, 0).getDate();
};
const DOW_LABEL = ["日", "月", "火", "水", "木", "金", "土"];

const STAFF = [
  { id: "A", name: "川上", home: "あ" }, { id: "B", name: "畔柳", home: "あ" },
  { id: "C", name: "伊藤", home: "あ" }, { id: "D", name: "圡田", home: "あ" },
  { id: "E", name: "太田", home: "あ" }, { id: "F", name: "西尾", home: "あ" },
  { id: "G", name: "深谷", home: "あ" }, { id: "H", name: "北野", home: "あ" },
  { id: "I", name: "高井", home: "あ" }, { id: "J", name: "岡田", home: "い" },
  { id: "K", name: "小林", home: "う" }, { id: "L", name: "上野", home: "え" },
  { id: "M", name: "佐藤", home: "お" }, { id: "N", name: "鈴木", home: "お" },
];
const STAFF_NAME = Object.fromEntries(STAFF.map(s => [s.id, s.name]));
const PN = id => STAFF_NAME[id] || id;
const CLINIC_NAME = { "あ": "名古屋", "い": "岐阜", "う": "四日市", "え": "静岡", "お": "浜松", "か": "京都" };
const CLINIC_SHORT = { "あ": "名", "い": "岐", "う": "四", "え": "静", "お": "浜", "か": "京" };
const HOME_A = STAFF.filter(s => s.home === "あ").map(s => s.id);

const dow = d => new Date(YEAR, MONTH, d).getDay();
const isWeekend = d => dow(d) === 0 || dow(d) === 6;
const nthOfWeekday = d => Math.ceil(d / 7); // 第n(その曜日)
const dayLabel = d => `${MONTH + 1}/${d}(${DOW_LABEL[dow(d)]})`;

/* ---- セルコード ---- */
const CODES = [
  { c: "あ9",  label: "名古屋 9-18",  short: "名9",  bg: "#0B5FBF", fg: "#fff" },
  { c: "あ10", label: "名古屋 10-19", short: "名10", bg: "#3B82F6", fg: "#fff" },
  { c: "あ11", label: "名古屋 11-20", short: "名11", bg: "#93C5FD", fg: "#0B2C57" },
  { c: "い",   label: "岐阜 10-19", short: "岐",   bg: "#059669", fg: "#fff" },
  { c: "う",   label: "四日市 10-19", short: "四",   bg: "#D97706", fg: "#fff" },
  { c: "え",   label: "静岡 10-19", short: "静",   bg: "#7C3AED", fg: "#fff" },
  { c: "お",   label: "浜松 10-19", short: "浜",   bg: "#DB2777", fg: "#fff" },
  { c: "か",   label: "京都(手動)", short: "京",   bg: "#475569", fg: "#fff" },
  { c: "休",   label: "公休",     short: "−",    bg: "#E5E7EB", fg: "#6B7280" },
  { c: "希",   label: "希望休",   short: "希",   bg: "#FDE68A", fg: "#92400E" },
  { c: "有",   label: "有給",     short: "有",   bg: "#FBCFE8", fg: "#9D174D" },
  { c: "夏",   label: "夏季休暇", short: "夏",   bg: "#A7F3D0", fg: "#065F46" },
];
const CODE_MAP = Object.fromEntries(CODES.map(x => [x.c, x]));
const isOff = c => ["休", "希", "有", "夏"].includes(c);
const isKoukyuuOff = c => ["休", "希"].includes(c);
const isWork = c => c && !isOff(c);

/* ---- 既定の開院日 ----
   岐阜院: 土={第1,2,4} 日={第2,3,4} + 平日(水・金)
   四日市院: 土={第1,3,4} 日={第1,2,3} + 平日(水)          */
function defaultIOpen() {
  const s = new Set();
  for (let d = 1; d <= NUM_DAYS; d++) {
    const w = dow(d), n = nthOfWeekday(d);
    if (w === 6 && [1, 2, 4].includes(n)) s.add(d);
    if (w === 0 && [2, 3, 4].includes(n)) s.add(d);
    if (w === 3 || w === 5) s.add(d);
  }
  return s;
}
function defaultUOpen() {
  const s = new Set();
  for (let d = 1; d <= NUM_DAYS; d++) {
    const w = dow(d), n = nthOfWeekday(d);
    if (w === 6 && [1, 3, 4].includes(n)) s.add(d);
    if (w === 0 && [1, 2, 3].includes(n)) s.add(d);
    if (w === 3) s.add(d);
  }
  return s;
}

const parseDays = txt =>
  [...new Set(String(txt || "").split(/[,、\s]+/).map(x => parseInt(x, 10))
    .filter(x => x >= 1 && x <= NUM_DAYS))].sort((a, b) => a - b);

/* ============================================================
   自動生成ロジック
   ============================================================ */
function generateSchedule(settings) {
  const { year, month, koukyuu, iOpen, uOpen,
    surgeonDays = new Set(), oSurgeonDays = new Set(),
    lb1Start, lb1Len, lb2Start, lb2Len, leaves } = settings;
  setCal(year || 2026, month || 8);
  const grid = {}; STAFF.forEach(s => { grid[s.id] = {}; });
  const notes = [];
  const setC = (p, d, c) => { grid[p][d] = c; };
  const cell = (p, d) => grid[p][d];
  const free = (p, d) => d >= 1 && d <= NUM_DAYS && grid[p][d] === undefined;
  /* 出張不可: 全期間チェック or 日付指定 */
  const ntDays = {};
  STAFF.forEach(s => { ntDays[s.id] = new Set(parseDays((leaves[s.id] || {}).noTravelDays)); });
  const noTravelOn = (p, d) => !!(leaves[p] || {}).noTravel || ntDays[p].has(d);

  /* 1) 休暇の反映 */
  STAFF.forEach(s => {
    const lv = leaves[s.id] || {};
    parseDays(lv.kibo).forEach(d => setC(s.id, d, "希"));
    parseDays(lv.yukyu).forEach(d => { if (free(s.id, d)) setC(s.id, d, "有"); });
    parseDays(lv.kaki).forEach(d => { if (free(s.id, d)) setC(s.id, d, "夏"); });
  });

  /* 2) 四日市院: K固定 */
  const setStreakAt = (p, d) => {
    let n = 0;
    for (let k = d - 1; k >= 1; k--) {
      const c = grid[p][k];
      if (c !== undefined && isWork(c)) n++;
      else break;
    }
    return n;
  };
  [...uOpen].sort((a, b) => a - b).forEach(d => {
    if (free("K", d)) {
      setC("K", d, "う");
      if (setStreakAt("K", d) > 5)
        notes.push(`四日市院: 開院日の並びにより小林が${dayLabel(d)}時点で5連勤超になります`);
    }
    else notes.push(`四日市院 ${dayLabel(d)}: 小林が休暇のため未配置`);
  });

  /* 3) 岐阜院: J6割・残りD (出張不可のDは除外、5連勤ガード) */
  const iDays = [...iOpen].sort((a, b) => a - b);
  let jCnt = 0;
  iDays.forEach((d, idx) => {
    const jOk = free("J", d) && setStreakAt("J", d) + 1 <= 5;
    const dFree = !noTravelOn("D", d) && free("D", d);
    const dOk = dFree && setStreakAt("D", d) + 1 <= 5;
    const wantJ = jCnt < Math.ceil((idx + 1) * 0.6);
    if (wantJ && jOk) { setC("J", d, "い"); jCnt++; }
    else if (dOk) setC("D", d, "い");
    else if (jOk) { setC("J", d, "い"); jCnt++; }
    else if (free("J", d)) { setC("J", d, "い"); jCnt++; }
    else if (dFree) setC("D", d, "い");
    else notes.push(`岐阜院 ${dayLabel(d)}: 配置可能な職員がいないため未配置`);
  });

  /* 4) 浜松院: 佐藤/鈴木のブロック交代 (同じ人が3〜4日固めて勤務、隔日交代はしない)
     交代中のもう1人は静岡院ブロックまたは公休に回る */
  const setWorkStreak = (p, d) => {
    let n = 0;
    for (let k = d - 1; k >= 1; k--) {
      const c = grid[p][k];
      if (c !== undefined && isWork(c)) n++;
      else break;
    }
    return n;
  };
  const oCnt = { M: 0, N: 0 };
  const oOther = p => (p === "M" ? "N" : "M");
  let oBlock = null; // { p, len }
  for (let d = 1; d <= NUM_DAYS; d++) {
    const oNeed = 1 + (oSurgeonDays.has(d) ? 1 : 0);
    if (oNeed === 2) {
      /* 執刀医日: 両名配置。揃わない場合は静岡側(上野)から補充 */
      const cand = ["M", "N"].filter(p => free(p, d));
      if (!cand.length) { notes.push(`浜松院 ${dayLabel(d)}: 佐藤・鈴木共に休暇のため未配置`); oBlock = null; continue; }
      cand.forEach(p => {
        setC(p, d, "お"); oCnt[p]++;
        if (setWorkStreak(p, d) > 5)
          notes.push(`浜松院: 執刀医勤務日の並びにより${PN(p)}が${dayLabel(d)}時点で5連勤超になります`);
      });
      if (cand.length < 2) {
        if (free("L", d) && !noTravelOn("L", d)) {
          setC("L", d, "お");
          notes.push(`浜松院 ${dayLabel(d)}: 執刀医日の2人目として上野を配置(佐藤/鈴木の休暇と重複)`);
        } else {
          notes.push(`浜松院 ${dayLabel(d)}: 執刀医勤務日ですが${cand.length}人しか配置できません(上野も配置不可)`);
        }
      }
      if (oBlock && cand.includes(oBlock.p)) oBlock.len++;
      continue;
    }
    /* 通常日: ブロック継続 or 交代 */
    let pick = null;
    if (oBlock && free(oBlock.p, d) && oBlock.len < 4 && setWorkStreak(oBlock.p, d) < 5) {
      pick = oBlock.p; oBlock.len++;
    } else {
      const cands = ["M", "N"].filter(p => free(p, d) && setWorkStreak(p, d) < 5);
      const pref = oBlock ? oOther(oBlock.p) : (oCnt.M <= oCnt.N ? "M" : "N");
      pick = cands.includes(pref) ? pref
        : (cands[0] ?? ["M", "N"].find(p => free(p, d)));
      if (pick) oBlock = { p: pick, len: 1 };
    }
    if (!pick) { notes.push(`浜松院 ${dayLabel(d)}: 佐藤・鈴木共に配置できず未配置`); oBlock = null; continue; }
    setC(pick, d, "お"); oCnt[pick]++;
  }

  /* 5) 静岡院: Lの連勤ブロック + 浜松院メンバー優先 + 名古屋院から連勤で補充 */
  const lDays = new Set();
  for (let i = 0; i < lb1Len; i++) if (lb1Start + i <= NUM_DAYS) lDays.add(lb1Start + i);
  for (let i = 0; i < lb2Len; i++) if (lb2Start + i <= NUM_DAYS) lDays.add(lb2Start + i);
  const maxRun = p => (p === "C" ? 2 : 4);
  const eCnt = {}; HOME_A.forEach(p => { eCnt[p] = 0; });
  /* M/Nの公休枠を確保: 月全体の空き日数が必要公休数を下回るなら静岡院に出さない */
  const needOffOf = p => {
    const kibo = Object.values(grid[p]).filter(c => c === "希").length;
    return Math.max(0, koukyuu - kibo);
  };
  const freeAll = p => {
    let n = 0;
    for (let k = 1; k <= NUM_DAYS; k++) if (free(p, k)) n++;
    return n;
  };
  /* え配置ガード: 配置済みの前後固定勤務と連結して5連勤超にならないか */
  const fixedAfterE = (p, k) => {
    let n = 0;
    for (let t = k + 1; t <= NUM_DAYS; t++) {
      const c = grid[p][t];
      if (c !== undefined && isWork(c)) n++;
      else break;
    }
    return n;
  };
  const canWorkE = (p, d) => setWorkStreak(p, d) + 1 + fixedAfterE(p, d) <= 5;
  const prevEStreak = (p, d) => {
    let n = 0;
    for (let k = d - 1; k >= 1; k--) {
      if (grid[p][k] === "え") n++;
      else break;
    }
    return n;
  };
  let run = null; // { p, len }
  for (let d = 1; d <= NUM_DAYS; d++) {
    let need = 1 + (surgeonDays.has(d) ? 1 : 0);
    const today = [];
    if (lDays.has(d)) {
      if (free("L", d)) { setC("L", d, "え"); today.push("L"); need--; }
      else notes.push(`静岡院 ${dayLabel(d)}: 上野が配置できないためブロック勤務不可`);
    }
    while (need > 0) {
      /* 浜松院の空き人員を優先。前日も静岡院だった人を優先しブロックを継続 */
      const spareCands = ["M", "N"].filter(p =>
        !noTravelOn(p, d) && free(p, d) && canWorkE(p, d) &&
        freeAll(p) - 1 >= needOffOf(p) && !today.includes(p));
      spareCands.sort((a, b) =>
        ((grid[b][d - 1] === "え") ? 1 : 0) - ((grid[a][d - 1] === "え") ? 1 : 0));
      const spare = spareCands[0];
      if (spare) { setC(spare, d, "え"); today.push(spare); need--; continue; }
      let p = null;
      if (run && free(run.p, d) && !noTravelOn(run.p, d) && run.len < maxRun(run.p) &&
          canWorkE(run.p, d) && !today.includes(run.p)) p = run.p;
      else {
        const cands = HOME_A.filter(x =>
          x !== "A" && !noTravelOn(x, d) && free(x, d) && !today.includes(x) &&
          canWorkE(x, d) && prevEStreak(x, d) + 1 <= maxRun(x));
        if (!cands.length) { notes.push(`静岡院 ${dayLabel(d)}: 配置可能な職員がいません`); break; }
        const futureFree = x => {
          let n = 0;
          for (let k = d; k < d + maxRun(x) && k <= NUM_DAYS; k++) { if (free(x, k)) n++; else break; }
          return n;
        };
        cands.sort((a, b) => eCnt[a] - eCnt[b] || futureFree(b) - futureFree(a) || a.localeCompare(b));
        p = cands[0]; run = { p, len: 0 };
      }
      setC(p, d, "え"); run.len++; eCnt[p]++; today.push(p); need--;
    }
    if (run && !today.includes(run.p)) run = null;
  }

  /* 6) 公休の配置(希望休込みで公休数、土日休みの公平性を考慮) */
  const needOff = {}; const wkndOff = {};
  STAFF.forEach(s => {
    const kibo = Object.values(grid[s.id]).filter(c => c === "希").length;
    needOff[s.id] = Math.max(0, koukyuu - kibo);
    wkndOff[s.id] = [...Array(NUM_DAYS)].reduce((n, _, i) =>
      n + (isWeekend(i + 1) && isKoukyuuOff(cell(s.id, i + 1)) ? 1 : 0), 0);
    if (kibo > koukyuu) notes.push(`${PN(s.id)}: 希望休(${kibo}日)が公休数を超えています`);
  });
  const futureAvail = (p, from) => {
    let n = 0;
    for (let k = from; k <= NUM_DAYS; k++) if (free(p, k)) n++;
    return n;
  };
  let remain = Object.values(needOff).reduce((a, b) => a + b, 0);
  /* 連勤カウント: dの前日から遡って休みでない日数 (未割当セルは名古屋院勤務予定として数える) */
  const backStreak = (p, d) => {
    let n = 0;
    for (let k = d - 1; k >= 1; k--) {
      const c = grid[p][k];
      if (c !== undefined && isOff(c)) break;
      n++;
    }
    return n;
  };
  /* d以降、勤務継続に必要な最小公休数をシミュレーション
     (未割当日は公休にできる前提。直後の固定勤務チェーンを先読みし、
      壁にぶつかる前に休みを取る。固定勤務のみで5連勤超なら infeasible) */
  const simFutureOffs = (p, from, startStreak) => {
    const fixedChainAfter = k => {
      let n = 0;
      for (let t = k + 1; t <= NUM_DAYS; t++) {
        const c = grid[p][t];
        if (c !== undefined && isWork(c)) n++;
        else break;
      }
      return n;
    };
    let offs = 0, s = startStreak, infeasible = false;
    for (let k = from; k <= NUM_DAYS; k++) {
      const c = grid[p][k];
      if (c !== undefined && isOff(c)) { s = 0; continue; }
      if (c !== undefined && isWork(c)) { s++; if (s > 5) infeasible = true; continue; }
      /* 未割当日: 今日働くと直後の固定チェーン込みで5連勤超なら休みを取る */
      if (s + 1 + fixedChainAfter(k) > 5) { offs++; s = 0; }
      else s++;
    }
    return { offs, infeasible };
  };
  const streakNoted = new Set();
  for (let d = 1; d <= NUM_DAYS; d++) {
    const pool = STAFF.map(s => s.id).filter(p => free(p, d));
    const daysRem = NUM_DAYS - d + 1;
    const maxOffs = Math.max(0, pool.length - 5);
    /* 強制公休: 今日出勤すると (a)6連勤になる、
       (b)固定勤務との組み合わせで5連勤超が避けられなくなる、または
       (c)残りの公休では今後の連勤を5日以下に抑えられなくなる 場合 */
    const mustOff = p => {
      const bs = backStreak(p, d);
      if (bs + 1 > 5) return true;
      const simWork = simFutureOffs(p, d + 1, bs + 1);
      if (simWork.infeasible && !simFutureOffs(p, d + 1, 0).infeasible) return true;
      return simWork.offs > needOff[p];
    };
    const forced = pool.filter(p => needOff[p] > 0 && mustOff(p));
    const wknd = isWeekend(d);
    forced.forEach(p => {
      setC(p, d, "休"); needOff[p]--; remain--;
      if (wknd) wkndOff[p]++;
    });
    pool.filter(p => needOff[p] <= 0 && free(p, d) && backStreak(p, d) >= 5)
      .forEach(p => {
        if (!streakNoted.has(p)) {
          notes.push(`${PN(p)}: ${dayLabel(d)}前後で5連勤超過見込み、公休残なしのため解消できません`);
          streakNoted.add(p);
        }
      });
    /* 均等配分: 残り公休を残日数で割って1日あたりの目標数を決める
       (名古屋院を常に5-6人に抑えるには公休が足りない場合、超過を月全体へ均す) */
    const target = Math.max(0,
      Math.min(maxOffs, Math.ceil(remain / daysRem)) - forced.length);
    /* 任意公休: 今日使っても、今後の連勤を切るための公休が残る人のみ対象 */
    const cands = pool.filter(p =>
      needOff[p] > 0 && free(p, d) &&
      simFutureOffs(p, d + 1, 0).offs <= needOff[p] - 1);
    cands.sort((a, b) => {
      if (wknd) {
        if (wkndOff[a] !== wkndOff[b]) return wkndOff[a] - wkndOff[b];
      }
      const stA = backStreak(a, d) >= 4 ? 1 : 0;
      const stB = backStreak(b, d) >= 4 ? 1 : 0;
      if (stA !== stB) return stB - stA;
      /* 浜松院所属は名古屋院への配置を避けるため公休を優先的に充てる */
      const hoA = STAFF.find(s => s.id === a).home === "お" ? 0 : 1;
      const hoB = STAFF.find(s => s.id === b).home === "お" ? 0 : 1;
      if (hoA !== hoB) return hoA - hoB;
      const sa = futureAvail(a, d) - needOff[a];
      const sb = futureAvail(b, d) - needOff[b];
      if (sa !== sb) return sa - sb;
      return needOff[b] - needOff[a] || a.localeCompare(b);
    });
    cands.slice(0, target).forEach(p => {
      setC(p, d, "休"); needOff[p]--; remain--;
      if (wknd) wkndOff[p]++;
    });
  }
  if (remain > 0) notes.push(`公休を配置しきれませんでした(残り${remain}日分)。開院日設定や公休数を調整してください`);

  /* 7) 名古屋院: 残り全員を配置、シフト時間を割当 */
  const nineCnt = {}, tenCnt = {};
  STAFF.forEach(s => { nineCnt[s.id] = 0; tenCnt[s.id] = 0; });
  let prev = {};
  for (let d = 1; d <= NUM_DAYS; d++) {
    const pool = STAFF.map(s => s.id).filter(p => free(p, d));
    const cur = {};
    if (pool.length < 5) notes.push(`名古屋院 ${dayLabel(d)}: ${pool.length}人(5人未満)`);
    if (pool.length > 6) notes.push(`名古屋院 ${dayLabel(d)}: ${pool.length}人(6人超過→超過分は11-20に配置)`);
    if (pool.length) {
      /* 9-18: 前日11-20を除外し、回数最小・名古屋院所属優先 */
      let elig = pool.filter(p => prev[p] !== "あ11");
      if (!elig.length) { elig = pool; notes.push(`名古屋院 ${dayLabel(d)}: 9-18に前日11-20の職員しか配置できません`); }
      elig.sort((a, b) =>
        (HOME_A.includes(a) ? 0 : 1) - (HOME_A.includes(b) ? 0 : 1) ||
        nineCnt[a] - nineCnt[b] || tenCnt[a] - tenCnt[b] || a.localeCompare(b));
      const nine = elig[0];
      setC(nine, d, "あ9"); nineCnt[nine]++; cur[nine] = "あ9";
      /* 10-19: 2名 (9-18回数が少ない人を優先し、翌日の9-18候補として温存) */
      const rest = pool.filter(p => p !== nine)
        .sort((a, b) => tenCnt[a] - tenCnt[b] || nineCnt[a] - nineCnt[b] || a.localeCompare(b));
      rest.slice(0, 2).forEach(p => { setC(p, d, "あ10"); tenCnt[p]++; cur[p] = "あ10"; });
      /* 残り: 11-20 (9-18回数が多い人から充てる) */
      rest.slice(2).forEach(p => { setC(p, d, "あ11"); cur[p] = "あ11"; });
    }
    prev = cur;
  }

  return { grid, notes };
}

/* ============================================================
   検証 (グリッドから再計算 — 手動編集にも対応)
   ============================================================ */
function validate(grid, settings) {
  const { year, month, koukyuu, iOpen, uOpen,
    surgeonDays = new Set(), oSurgeonDays = new Set(), leaves } = settings;
  setCal(year || 2026, month || 8);
  const errors = [], warns = [];
  const cell = (p, d) => grid[p]?.[d] || "";
  const ntDays = {};
  STAFF.forEach(s => { ntDays[s.id] = new Set(parseDays((leaves?.[s.id] || {}).noTravelDays)); });
  const noTravelOn = (p, d) => !!(leaves?.[p] || {}).noTravel || ntDays[p].has(d);
  const clinicOf = c => (c.startsWith("あ") ? "あ" : c);

  for (let d = 1; d <= NUM_DAYS; d++) {
    const codes = STAFF.map(s => ({ p: s.id, c: cell(s.id, d) }));
    const n9 = codes.filter(x => x.c === "あ9").length;
    const n10 = codes.filter(x => x.c === "あ10").length;
    const n11 = codes.filter(x => x.c === "あ11").length;
    const nA = n9 + n10 + n11;
    if (nA > 0 || d) {
      if (nA < 5) errors.push(`名古屋院 ${dayLabel(d)}: ${nA}人 (5人未満)`);
      else if (nA > 6) warns.push(`名古屋院 ${dayLabel(d)}: ${nA}人 (6人超過)`);
      if (nA >= 5) {
        if (n9 !== 1) errors.push(`名古屋院 ${dayLabel(d)}: 9-18が${n9}人 (1人であるべき)`);
        if (n10 !== 2) warns.push(`名古屋院 ${dayLabel(d)}: 10-19が${n10}人 (2人が基本)`);
      }
    }
    /* 岐阜院 */
    const iStaff = codes.filter(x => x.c === "い").map(x => x.p);
    if (iOpen.has(d)) {
      if (iStaff.length === 0) errors.push(`岐阜院 ${dayLabel(d)}: 未配置`);
      else if (iStaff.length > 1) errors.push(`岐阜院 ${dayLabel(d)}: ${iStaff.length}人配置 (1人)`);
      iStaff.forEach(p => { if (p !== "J" && p !== "D") warns.push(`岐阜院 ${dayLabel(d)}: ${PN(p)}が配置 (岡田/圡田以外)`); });
    } else if (iStaff.length) warns.push(`岐阜院 ${dayLabel(d)}: 閉院日に配置 (${iStaff.map(PN).join(",")})`);
    /* 四日市院 */
    const uStaff = codes.filter(x => x.c === "う").map(x => x.p);
    if (uOpen.has(d)) {
      if (uStaff.length === 0) errors.push(`四日市院 ${dayLabel(d)}: 未配置`);
      uStaff.forEach(p => { if (p !== "K") errors.push(`四日市院 ${dayLabel(d)}: ${PN(p)}が配置 (小林固定)`); });
    } else if (uStaff.length) warns.push(`四日市院 ${dayLabel(d)}: 閉院日に配置 (${uStaff.map(PN).join(",")})`);
    /* 静岡院 */
    const eStaff = codes.filter(x => x.c === "え").map(x => x.p);
    const eNeed = 1 + (surgeonDays.has(d) ? 1 : 0);
    if (eStaff.length < eNeed) errors.push(`静岡院 ${dayLabel(d)}: ${eStaff.length}人 (${eNeed}人必要)`);
    else if (eStaff.length > eNeed) warns.push(`静岡院 ${dayLabel(d)}: ${eStaff.length}人 (${eNeed}人で可)`);
    if (eStaff.includes("A")) errors.push(`静岡院 ${dayLabel(d)}: 川上は配置不可`);
    /* 浜松院 */
    const oStaff = codes.filter(x => x.c === "お").map(x => x.p);
    const oNeed = 1 + (oSurgeonDays.has(d) ? 1 : 0);
    if (oStaff.length < oNeed) errors.push(`浜松院 ${dayLabel(d)}: ${oStaff.length}人 (${oNeed}人必要)`);
    else if (oStaff.length > oNeed) warns.push(`浜松院 ${dayLabel(d)}: ${oStaff.length}人 (${oNeed}人で可)`);
    oStaff.forEach(p => {
      if (p === "M" || p === "N") return;
      if (p === "L" && oSurgeonDays.has(d)) {
        warns.push(`浜松院 ${dayLabel(d)}: 上野が執刀医日の2人目として配置`);
        return;
      }
      errors.push(`浜松院 ${dayLabel(d)}: ${PN(p)}が配置 (佐藤/鈴木のみ)`);
    });
    /* 未入力セル */
    codes.forEach(x => { if (!x.c) warns.push(`${PN(x.p)} ${dayLabel(d)}: 未入力`); });
  }

  /* 11-20 → 翌日9-18 禁止 */
  STAFF.forEach(s => {
    for (let d = 1; d < NUM_DAYS; d++) {
      if (cell(s.id, d) === "あ11" && cell(s.id, d + 1) === "あ9")
        errors.push(`${PN(s.id)}: ${dayLabel(d)}に11-20 → ${dayLabel(d + 1)}に9-18 (禁止)`);
    }
  });

  /* 連勤は5日まで */
  STAFF.forEach(s => {
    let runLen = 0, runStart = 0;
    for (let d = 1; d <= NUM_DAYS + 1; d++) {
      if (d <= NUM_DAYS && isWork(cell(s.id, d))) {
        if (runLen === 0) runStart = d;
        runLen++;
      } else {
        if (runLen > 5)
          errors.push(`${PN(s.id)}: ${dayLabel(runStart)}から${runLen}連勤 (上限5日)`);
        runLen = 0;
      }
    }
  });

  /* 出張不可: 所属院・名古屋院以外への配置を検出 (静岡院・岐阜院・か等への出張) */
  STAFF.forEach(s => {
    for (let d = 1; d <= NUM_DAYS; d++) {
      if (!noTravelOn(s.id, d)) continue;
      const c = cell(s.id, d);
      const cl = clinicOf(c);
      if (isWork(c) && cl !== s.home && cl !== "あ")
        errors.push(`${PN(s.id)}: ${dayLabel(d)}に${CLINIC_NAME[cl] || cl}院へ配置 (出張不可)`);
    }
  });

  /* 静岡院の連勤上限 */
  STAFF.forEach(s => {
    let runLen = 0;
    for (let d = 1; d <= NUM_DAYS + 1; d++) {
      if (d <= NUM_DAYS && cell(s.id, d) === "え") runLen++;
      else {
        if (runLen > 0 && HOME_A.includes(s.id)) {
          const lim = s.id === "C" ? 2 : 4;
          if (runLen > lim) warns.push(`静岡院: ${PN(s.id)}が${runLen}連勤 (上限${lim}日)`);
        }
        runLen = 0;
      }
    }
  });

  /* 浜松院所属の名古屋院勤務は優先度低 */
  STAFF.filter(s => s.home === "お").forEach(s => {
    for (let d = 1; d <= NUM_DAYS; d++) {
      if ((cell(s.id, d) || "").startsWith("あ"))
        warns.push(`${PN(s.id)}が${dayLabel(d)}に名古屋院に配置 (浜松/静岡を優先)`);
    }
  });

  /* 9-18の均等 (名古屋院所属A〜I) */
  const nineCounts = HOME_A.map(p =>
    [...Array(NUM_DAYS)].filter((_, i) => cell(p, i + 1) === "あ9").length);
  if (nineCounts.length) {
    const mx = Math.max(...nineCounts), mn = Math.min(...nineCounts);
    if (mx - mn > 1) warns.push(`9-18の回数に偏り: 最大${mx}回/最小${mn}回 (A〜I間)`);
  }

  /* J 6割 */
  const iTotal = iOpen.size;
  if (iTotal) {
    const jI = [...Array(NUM_DAYS)].filter((_, i) => cell("J", i + 1) === "い").length;
    const ratio = jI / iTotal;
    if (ratio < 0.5 || ratio > 0.75)
      warns.push(`岐阜院の岡田勤務比率: ${(ratio * 100).toFixed(0)}% (目安6割)`);
  }

  /* 公休数・希望休・土日休み */
  const wkndArr = [];
  STAFF.forEach(s => {
    let off = 0, kibo = 0, wknd = 0;
    for (let d = 1; d <= NUM_DAYS; d++) {
      const c = cell(s.id, d);
      if (isKoukyuuOff(c)) { off++; if (isWeekend(d)) wknd++; }
      if (c === "希") kibo++;
    }
    if (off !== koukyuu) warns.push(`${PN(s.id)}: 公休${off}日 (規定${koukyuu}日)`);
    if (kibo > 3) warns.push(`${PN(s.id)}: 希望休${kibo}日 (上限3日)`);
    wkndArr.push(wknd);
  });
  const wMx = Math.max(...wkndArr), wMn = Math.min(...wkndArr);
  if (wMx - wMn > 2) warns.push(`土日休みの偏り: 最大${wMx}日/最小${wMn}日`);

  return { errors, warns };
}

/* ============================================================
   UI
   ============================================================ */
export default function ShiftTool() {
  const [year, setYear] = useState(SAVED?.year ?? 2026);
  const [month, setMonth] = useState(SAVED?.month ?? 8);
  setCal(year, month); // 描画前にカレンダーを同期
  const [koukyuu, setKoukyuu] = useState(SAVED?.koukyuu ?? 9);
  const [iOpen, setIOpen] = useState(() =>
    SAVED?.iOpen ? new Set(SAVED.iOpen) : defaultIOpen());
  const [uOpen, setUOpen] = useState(() =>
    SAVED?.uOpen ? new Set(SAVED.uOpen) : defaultUOpen());
  const [surgeonTxt, setSurgeonTxt] = useState(SAVED?.surgeonTxt ?? "");
  const [oSurgeonTxt, setOSurgeonTxt] = useState(SAVED?.oSurgeonTxt ?? "");
  const [lb1Start, setLb1Start] = useState(SAVED?.lb1Start ?? 4);
  const [lb1Len, setLb1Len] = useState(SAVED?.lb1Len ?? 5);
  const [lb2Start, setLb2Start] = useState(SAVED?.lb2Start ?? 18);
  const [lb2Len, setLb2Len] = useState(SAVED?.lb2Len ?? 5);
  const [leaves, setLeaves] = useState(() => {
    const base = Object.fromEntries(STAFF.map(s =>
      [s.id, { kibo: "", yukyu: "", kaki: "", noTravelDays: "", noTravel: false }]));
    if (SAVED?.leaves) {
      STAFF.forEach(s => { if (SAVED.leaves[s.id]) base[s.id] = { ...base[s.id], ...SAVED.leaves[s.id] }; });
    }
    return base;
  });
  const [grid, setGrid] = useState(SAVED?.grid ?? null);
  const [notes, setNotes] = useState(SAVED?.notes ?? []);

  /* 変更を自動保存 */
  useEffect(() => {
    saveState({
      year, month, koukyuu,
      iOpen: [...iOpen], uOpen: [...uOpen],
      surgeonTxt, oSurgeonTxt,
      lb1Start, lb1Len, lb2Start, lb2Len,
      leaves, grid, notes,
    });
  }, [year, month, koukyuu, iOpen, uOpen, surgeonTxt, oSurgeonTxt,
      lb1Start, lb1Len, lb2Start, lb2Len, leaves, grid, notes]);

  const resetAll = () => {
    if (!window.confirm("保存されているデータ(設定・休暇入力・シフト)をすべて消去して初期状態に戻します。よろしいですか？")) return;
    clearSaved();
    window.location.reload();
  };
  const [sel, setSel] = useState(null); // {p, d}
  const [openPanel, setOpenPanel] = useState("clinic");

  const changeMonth = (y, m1) => {
    setYear(y); setMonth(m1);
    setCal(y, m1);
    setIOpen(defaultIOpen());
    setUOpen(defaultUOpen());
    const half = Math.floor(NUM_DAYS / 2);
    setLb1Start(Math.min(4, half));
    setLb2Start(Math.min(half + 3, NUM_DAYS - 4));
    setGrid(null); setNotes([]); setSel(null);
  };

  /* Lブロック自動提案:
     静岡院へ応援できる人(名古屋院の川上を除くメンバー・浜松院の佐藤/鈴木)の休暇・出張不可が多い期間に
     Lの連勤を重ねる。静岡院執刀医日(+1)・浜松院執刀医日(+2: M/N両名拘束)も加点。
     L自身の休暇日は大幅減点して回避。 */
  const suggestLBlocks = () => {
    const half = Math.floor(NUM_DAYS / 2);
    const nt = {}, lv = {};
    STAFF.forEach(s => {
      const L = leaves[s.id];
      nt[s.id] = new Set(parseDays(L.noTravelDays));
      lv[s.id] = new Set([...parseDays(L.kibo), ...parseDays(L.yukyu), ...parseDays(L.kaki)]);
    });
    const eHelpers = ["B", "C", "D", "E", "F", "G", "H", "I", "M", "N"];
    const score = d => {
      let sc = 0;
      eHelpers.forEach(p => {
        if (lv[p].has(d) || leaves[p].noTravel || nt[p].has(d)) sc++;
      });
      if (oSurgeonDays.has(d)) sc += 2;
      if (surgeonDays.has(d)) sc += 1;
      if (lv["L"].has(d)) sc -= 100;
      return sc;
    };
    const best = (from, to, len) => {
      let bs = -Infinity, bStart = from;
      for (let s0 = from; s0 + len - 1 <= to; s0++) {
        let sum = 0;
        for (let k = 0; k < len; k++) sum += score(s0 + k);
        if (sum > bs) { bs = sum; bStart = s0; }
      }
      return bStart;
    };
    setLb1Start(best(1, half, lb1Len));
    setLb2Start(best(half + 1, NUM_DAYS, lb2Len));
  };

  const surgeonDays = useMemo(() => new Set(parseDays(surgeonTxt)), [surgeonTxt, year, month]);
  const oSurgeonDays = useMemo(() => new Set(parseDays(oSurgeonTxt)), [oSurgeonTxt, year, month]);
  const settings = useMemo(() => ({
    year, month, koukyuu, iOpen, uOpen, surgeonDays, oSurgeonDays,
    lb1Start, lb1Len, lb2Start, lb2Len, leaves,
  }), [year, month, koukyuu, iOpen, uOpen, surgeonDays, oSurgeonDays, lb1Start, lb1Len, lb2Start, lb2Len, leaves]);

  const validation = useMemo(
    () => (grid ? validate(grid, settings) : { errors: [], warns: [] }),
    [grid, settings]);

  const stats = useMemo(() => {
    if (!grid) return null;
    return STAFF.map(s => {
      const cnt = { "あ9": 0, "あ10": 0, "あ11": 0, "い": 0, "う": 0, "え": 0, "お": 0, "か": 0 };
      let off = 0, wknd = 0, work = 0;
      for (let d = 1; d <= NUM_DAYS; d++) {
        const c = grid[s.id]?.[d] || "";
        if (cnt[c] !== undefined) cnt[c]++;
        if (isKoukyuuOff(c)) { off++; if (isWeekend(d)) wknd++; }
        if (isWork(c)) work++;
      }
      return { id: s.id, ...cnt, off, wknd, work };
    });
  }, [grid]);

  const dailyACount = useMemo(() => {
    if (!grid) return [];
    return [...Array(NUM_DAYS)].map((_, i) => {
      const d = i + 1;
      return STAFF.filter(s => (grid[s.id]?.[d] || "").startsWith("あ")).length;
    });
  }, [grid]);

  /* 転換の提案: 名古屋が6人以上の日、圡田/岡田→岐阜・小林→四日市を提案
     (転換先がその日すでに配置済みの場合は提案しない) */
  const suggestions = useMemo(() => {
    if (!grid) return [];
    const out = [];
    for (let d = 1; d <= NUM_DAYS; d++) {
      const aCount = STAFF.filter(s => (grid[s.id]?.[d] || "").startsWith("あ")).length;
      if (aCount < 6) continue;
      const iStaffed = STAFF.some(s => grid[s.id]?.[d] === "い");
      const uStaffed = STAFF.some(s => grid[s.id]?.[d] === "う");
      if (!iStaffed) {
        if ((grid["D"]?.[d] || "").startsWith("あ")) out.push({ p: "D", d, to: "い" });
        if ((grid["J"]?.[d] || "").startsWith("あ")) out.push({ p: "J", d, to: "い" });
      }
      if (!uStaffed && (grid["K"]?.[d] || "").startsWith("あ")) out.push({ p: "K", d, to: "う" });
    }
    return out;
  }, [grid]);

  const applySugg = ({ p, d, to }) => {
    setGrid(g => {
      const old = g[p][d];
      const next = { ...g, [p]: { ...g[p], [d]: to } };
      /* 転換で9-18/10-19の枠が空いた場合、11-20の人を繰り上げ */
      if (old === "あ9" || old === "あ10") {
        const promote = STAFF.map(s => s.id).find(x => next[x]?.[d] === "あ11");
        if (promote) next[promote] = { ...next[promote], [d]: old };
      }
      return next;
    });
    if (to === "い") setIOpen(prev => new Set(prev).add(d));
    else setUOpen(prev => new Set(prev).add(d));
  };

  /* 貼り付け取込: スプレッドシートやLINE文面から氏名+日付を抽出 */
  const [pasteTxt, setPasteTxt] = useState("");
  const [pasteTarget, setPasteTarget] = useState("kibo");
  const NAME_ALIAS = { D: ["土田"] }; // 圡田の異体字ゆれ対応
  const importPaste = () => {
    const z2h = s => s.replace(/[０-９]/g, ch => String.fromCharCode(ch.charCodeAt(0) - 0xFEE0));
    const lines = pasteTxt.split(/\r?\n/);
    const updates = {}; const misses = [];
    lines.forEach(raw => {
      let t = z2h(raw.trim());
      if (!t) return;
      const st = STAFF.find(s =>
        t.includes(s.name) || (NAME_ALIAS[s.id] || []).some(a => t.includes(a)));
      if (!st) { misses.push(t.slice(0, 12)); return; }
      /* "8/12" "8月12日" → "12" (対象月のプレフィックスを除去) */
      t = t.replace(new RegExp(`${month}\\s*[/月]`, "g"), " ");
      const nums = (t.match(/\d+/g) || []).map(Number).filter(n => n >= 1 && n <= NUM_DAYS);
      if (!nums.length) { misses.push(t.slice(0, 12)); return; }
      updates[st.id] = [...(updates[st.id] || []), ...nums];
    });
    if (!Object.keys(updates).length) {
      window.alert("取り込める行がありませんでした。1行に1人分(氏名と日付)を貼り付けてください。");
      return;
    }
    setLeaves(lv => {
      const next = { ...lv };
      Object.entries(updates).forEach(([id, days]) => {
        const cur = parseDays(next[id][pasteTarget]);
        const merged = [...new Set([...cur, ...days])].sort((a, b) => a - b);
        next[id] = { ...next[id], [pasteTarget]: merged.join(",") };
      });
      return next;
    });
    const label = { kibo: "希望休", noTravelDays: "出張不可日", yukyu: "有給", kaki: "夏季休暇" }[pasteTarget];
    window.alert(
      `${Object.keys(updates).map(PN).join("・")} の${label}を取り込みました` +
      (misses.length ? `\n認識できなかった行: ${misses.join(" / ")}` : ""));
    setPasteTxt("");
  };

  const doGenerate = () => {
    const r = generateSchedule(settings);
    setGrid(r.grid); setNotes(r.notes); setSel(null);
  };

  const setCell = (p, d, c) => {
    setGrid(g => ({ ...g, [p]: { ...g[p], [d]: c } }));
  };

  const toggleDay = (setter) => (d) => {
    setter(prev => {
      const n = new Set(prev);
      n.has(d) ? n.delete(d) : n.add(d);
      return n;
    });
  };

  const exportCSV = () => {
    if (!grid) return;
    const head = ["所属", "氏名", ...[...Array(NUM_DAYS)].map((_, i) => dayLabel(i + 1))];
    const rows = STAFF.map(s => {
      const cells = [...Array(NUM_DAYS)].map((_, i) => {
        const c = grid[s.id]?.[i + 1] || "";
        return CODE_MAP[c]?.label || c;
      });
      return [`${CLINIC_NAME[s.home]}院`, s.name, ...cells];
    });
    const csv = "\uFEFF" + [head, ...rows].map(r => r.map(x => `"${x}"`).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `${year}年${month}月シフト.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  /* ---- 描画ヘルパー (コンポーネント化しない: 入力フォーカス維持のため) ---- */
  const renderDayToggles = (set, onToggle) => (
    <div className="dtoggles">
      {[...Array(NUM_DAYS)].map((_, i) => {
        const d = i + 1, w = dow(d);
        return (
          <button key={d}
            className={`dtg ${set.has(d) ? "on" : ""} ${w === 0 ? "sun" : w === 6 ? "sat" : ""}`}
            onClick={() => onToggle(d)}>
            <span className="dtg-d">{d}</span>
            <span className="dtg-w">{DOW_LABEL[w]}</span>
          </button>
        );
      })}
    </div>
  );

  const renderPanel = (id, title, body) => (
    <div className={`panel ${openPanel === id ? "open" : ""}`} key={id}>
      <button className="panel-head" onClick={() => setOpenPanel(openPanel === id ? "" : id)}>
        <span>{title}</span><span className="chev">{openPanel === id ? "−" : "+"}</span>
      </button>
      {openPanel === id && <div className="panel-body">{body}</div>}
    </div>
  );

  return (
    <div className="app">
      <style>{CSS}</style>

      <header className="hd">
        <div>
          <h1>{year}年{month}月 シフト作成ツール</h1>
          <p className="sub">
            名古屋・岐阜・四日市・静岡・浜松 5院 / 職員14名 / {month}月1日は{DOW_LABEL[dow(1)]}曜・{NUM_DAYS}日間
          </p>
        </div>
        <div className="hd-btns">
          <div className="ym-pick">
            <select value={year} onChange={e => changeMonth(+e.target.value, month)}>
              {[2026, 2027, 2028].map(y => <option key={y} value={y}>{y}年</option>)}
            </select>
            <select value={month} onChange={e => changeMonth(year, +e.target.value)}>
              {[...Array(12)].map((_, i) => <option key={i + 1} value={i + 1}>{i + 1}月</option>)}
            </select>
          </div>
          <button className="btn primary" onClick={doGenerate}>自動生成</button>
          <button className="btn" onClick={exportCSV} disabled={!grid}>CSV書き出し</button>
          <button className="btn danger" onClick={resetAll}>初期化</button>
        </div>
      </header>
      <p className="autosave-note">入力内容とシフトはこのブラウザに自動保存されます(別の端末には引き継がれません)</p>

      {/* ---------- 設定 ---------- */}
      {renderPanel("clinic", "開院日・静岡院の設定", <>
        <div className="cfg-row">
          <div className="cfg-block">
            <h3><span className="dot" style={{ background: "#059669" }} />岐阜院の開院日
              <small>(既定: 第1土・第2土日・第3日・第4土日 + 水金)</small></h3>
            {renderDayToggles(iOpen, toggleDay(setIOpen))}
            <p className="hint">{iOpen.size}日開院 / 岡田の目標: 約{Math.round(iOpen.size * 0.6)}日</p>
          </div>
          <div className="cfg-block">
            <h3><span className="dot" style={{ background: "#D97706" }} />四日市院の開院日
              <small>(既定: 第1土日・第2日・第3土日・第4土 + 水)</small></h3>
            {renderDayToggles(uOpen, toggleDay(setUOpen))}
            <p className="hint">{uOpen.size}日開院 / 小林固定</p>
          </div>
        </div>
        <div className="cfg-row">
          <div className="cfg-block">
            <h3><span className="dot" style={{ background: "#7C3AED" }} />静岡院: 執刀医勤務日 (2人配置)</h3>
            <input className="txt" value={surgeonTxt} placeholder="例: 12, 26"
              onChange={e => setSurgeonTxt(e.target.value)} />
          </div>
          <div className="cfg-block">
            <h3><span className="dot" style={{ background: "#DB2777" }} />浜松院: 執刀医勤務日 (2人配置)</h3>
            <input className="txt" value={oSurgeonTxt} placeholder="例: 8, 22"
              onChange={e => setOSurgeonTxt(e.target.value)} />
            <p className="hint">執刀医日は佐藤・鈴木の2人体制(他院への応援不可)。通常日は2人が浜松/静岡を3〜4日ずつ固めて交代します(隔日交代はしません)</p>
          </div>
          <div className="cfg-block">
            <h3><span className="dot" style={{ background: "#7C3AED" }} />静岡院: Lの連勤ブロック</h3>
            <div className="lblocks">
              <label>前半 開始日
                <select value={lb1Start} onChange={e => setLb1Start(+e.target.value)}>
                  {[...Array(Math.floor(NUM_DAYS / 2))].map((_, i) =>
                    <option key={i + 1} value={i + 1}>{month}/{i + 1}</option>)}
                </select>
              </label>
              <label>日数
                <select value={lb1Len} onChange={e => setLb1Len(+e.target.value)}>
                  <option value={4}>4連勤</option><option value={5}>5連勤</option>
                </select>
              </label>
              <label>後半 開始日
                <select value={lb2Start} onChange={e => setLb2Start(+e.target.value)}>
                  {[...Array(NUM_DAYS - Math.floor(NUM_DAYS / 2))].map((_, i) => {
                    const d = Math.floor(NUM_DAYS / 2) + 1 + i;
                    return <option key={d} value={d}>{month}/{d}</option>;
                  })}
                </select>
              </label>
              <label>日数
                <select value={lb2Len} onChange={e => setLb2Len(+e.target.value)}>
                  <option value={4}>4連勤</option><option value={5}>5連勤</option>
                </select>
              </label>
              <label>&nbsp;
                <button className="btn small" onClick={suggestLBlocks}>休暇状況から自動提案</button>
              </label>
            </div>
            <p className="hint">
              提案ロジック: 静岡院へ応援できるメンバー(名古屋院の川上を除くメンバー・浜松院の佐藤/鈴木)の休暇・出張不可が集中する期間、
              執刀医勤務日(静岡院/浜松院)の前後にLの連勤を配置します。休暇・出張不可・執刀医日を入力してから押してください。
            </p>
          </div>
        </div>
      </>)}

      {renderPanel("leave", `休暇の入力 (公休数: ${koukyuu}日 / うち希望休3日)`, <>
        <div className="paste-box">
          <h3>スプレッドシート / LINE文面の貼り付け取込</h3>
          <textarea className="txt area" rows={4} value={pasteTxt}
            placeholder={"1行に1人分を貼り付け (氏名 + 日付):\n川上 1,9,17\n圡田さん 8/5と8/13は出張NGです\n佐藤\t3\t14\t22"}
            onChange={e => setPasteTxt(e.target.value)} />
          <div className="paste-actions">
            <select value={pasteTarget} onChange={e => setPasteTarget(e.target.value)}>
              <option value="kibo">希望休として取込</option>
              <option value="noTravelDays">出張不可日として取込</option>
              <option value="yukyu">有給として取込</option>
              <option value="kaki">夏季休暇として取込</option>
            </select>
            <button className="btn small primary" onClick={importPaste} disabled={!pasteTxt.trim()}>取り込む</button>
          </div>
          <p className="hint">
            希望休のスプレッドシートは行ごとコピーして貼り付け、LINEの出張不可連絡は文面をそのまま貼り付けでOKです。
            氏名を含む行から日付(「5」「8/5」「8月5日」いずれの形式でも)を自動抽出し、既存の入力に追記します(重複は自動整理)。
          </p>
        </div>
        <div className="cfg-block" style={{ marginBottom: 12 }}>
          <label className="inline-lbl">公休数
            <input className="txt num" type="number" min={0} max={15} value={koukyuu}
              onChange={e => setKoukyuu(Math.max(0, +e.target.value || 0))} />日
          </label>
        </div>
        <div className="leave-grid">
          <div className="lg-head">
            <span>職員</span><span>希望休 (〜3日)</span><span>有給</span>
            <span>夏季休暇</span><span>出張不可日</span><span>全月不可</span>
          </div>
          {STAFF.map(s => (
            <div className="lg-row" key={s.id}>
              <span className="lg-name">{s.name}<small>{CLINIC_SHORT[s.home]}</small></span>
              {["kibo", "yukyu", "kaki", "noTravelDays"].map(k => (
                <input key={k} className="txt" placeholder="例: 3,10,25"
                  value={leaves[s.id][k]}
                  onChange={e => setLeaves(lv => ({ ...lv, [s.id]: { ...lv[s.id], [k]: e.target.value } }))} />
              ))}
              <label className="nt-check">
                <input type="checkbox" checked={!!leaves[s.id].noTravel}
                  onChange={e => setLeaves(lv => ({ ...lv, [s.id]: { ...lv[s.id], noTravel: e.target.checked } }))} />
              </label>
            </div>
          ))}
        </div>
        <p className="hint">出張不可: 指定日(または全月チェック)は所属院・名古屋院以外(静岡院・岐阜院など)への自動配置を行いません。連勤は全員5日までで自動生成します。月を切り替えても休暇入力は保持されます(日付は新しい月の日数内のみ有効)。</p>
      </>)}

      {/* ---------- グリッド ---------- */}
      {grid ? (
        <>
          {sel && (
            <div className="editor">
              <strong>{PN(sel.p)} — {dayLabel(sel.d)}</strong>
              <div className="editor-btns">
                {CODES.map(c => (
                  <button key={c.c} className="chip" style={{ background: c.bg, color: c.fg }}
                    onClick={() => { setCell(sel.p, sel.d, c.c); }}>
                    {c.label}
                  </button>
                ))}
                <button className="chip clear" onClick={() => setCell(sel.p, sel.d, "")}>クリア</button>
                <button className="chip close" onClick={() => setSel(null)}>閉じる</button>
              </div>
            </div>
          )}

          <div className="grid-wrap">
            <table className="grid">
              <thead>
                <tr>
                  <th className="sticky corner">氏名</th>
                  {[...Array(NUM_DAYS)].map((_, i) => {
                    const d = i + 1, w = dow(d);
                    return (
                      <th key={d} className={w === 0 ? "sun" : w === 6 ? "sat" : ""}>
                        <div className="th-d">{d}</div>
                        <div className="th-w">{DOW_LABEL[w]}</div>
                      </th>
                    );
                  })}
                </tr>
                <tr className="strip">
                  <th className="sticky corner strip-lbl">名古屋人数</th>
                  {dailyACount.map((n, i) => (
                    <th key={i} className={`strip-cell ${n < 5 ? "bad" : n > 6 ? "over" : "ok"}`}>{n}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {STAFF.map(s => (
                  <tr key={s.id}>
                    <th className="sticky name">{s.name}<small>{CLINIC_SHORT[s.home]}</small></th>
                    {[...Array(NUM_DAYS)].map((_, i) => {
                      const d = i + 1;
                      const c = grid[s.id]?.[d] || "";
                      const st = CODE_MAP[c];
                      const selected = sel && sel.p === s.id && sel.d === d;
                      return (
                        <td key={d}
                          className={`cell ${selected ? "selcell" : ""} ${isWeekend(d) ? "wk" : ""}`}
                          style={st ? { background: st.bg, color: st.fg } : {}}
                          onClick={() => setSel({ p: s.id, d })}>
                          {st ? st.short : ""}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* ---------- 検証・統計 ---------- */}
          <div className="bottom">
            <div className="vbox">
              <h3>チェック結果
                <span className="badge err">{validation.errors.length}</span>
                <span className="badge wrn">{validation.warns.length}</span>
              </h3>
              {validation.errors.length === 0 && validation.warns.length === 0 &&
                <p className="okmsg">すべてのルールを満たしています</p>}
              <ul className="vlist">
                {validation.errors.map((m, i) => <li key={"e" + i} className="v-err">✕ {m}</li>)}
                {validation.warns.map((m, i) => <li key={"w" + i} className="v-wrn">△ {m}</li>)}
              </ul>
              {suggestions.length > 0 && (
                <>
                  <h4>転換の提案 — 名古屋が6人以上の日 (クリックで適用・開院日にも自動追加)</h4>
                  <div className="sugg-chips">
                    {suggestions.map((s, i) => (
                      <button key={i} className="sugg-chip" onClick={() => applySugg(s)}>
                        {dayLabel(s.d)} {PN(s.p)}→{CLINIC_NAME[s.to]}
                      </button>
                    ))}
                  </div>
                </>
              )}
              {notes.length > 0 && (
                <>
                  <h4>生成時のメモ</h4>
                  <ul className="vlist">{notes.map((m, i) => <li key={i} className="v-note">・{m}</li>)}</ul>
                </>
              )}
            </div>
            <div className="sbox">
              <h3>個人別集計</h3>
              <table className="stats">
                <thead><tr>
                  <th>氏名</th><th>9-18</th><th>10-19</th><th>11-20</th>
                  <th>い</th><th>う</th><th>え</th><th>お</th>
                  <th>公休</th><th>土日休</th><th>勤務計</th>
                </tr></thead>
                <tbody>
                  {stats.map(r => (
                    <tr key={r.id}>
                      <th>{PN(r.id)}</th>
                      <td className="hl">{r["あ9"]}</td><td>{r["あ10"]}</td><td>{r["あ11"]}</td>
                      <td>{r["い"] || ""}</td><td>{r["う"] || ""}</td><td>{r["え"] || ""}</td><td>{r["お"] || ""}</td>
                      <td>{r.off}</td><td>{r.wknd}</td><td>{r.work}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      ) : (
        <div className="empty">
          <p>開院日と休暇を設定して「自動生成」を押すと、8月のシフト案を作成します。</p>
          <p className="empty-sub">生成後はセルをクリックして手動で調整できます。ルール違反は自動でチェックされます。</p>
        </div>
      )}

      <footer className="legend">
        {CODES.map(c => (
          <span key={c.c} className="lg-item">
            <span className="lg-swatch" style={{ background: c.bg }} />{c.label}
          </span>
        ))}
      </footer>
    </div>
  );
}

/* ============================================================ */
const CSS = `
* { box-sizing: border-box; }
.app {
  font-family: "Hiragino Kaku Gothic ProN", "Hiragino Sans", "Yu Gothic UI", "Noto Sans JP", sans-serif;
  background: #F4F6F8; min-height: 100vh; padding: 20px; color: #1B2430;
  font-size: 14px;
}
.hd { display: flex; justify-content: space-between; align-items: flex-end; flex-wrap: wrap; gap: 12px; margin-bottom: 16px; }
.hd h1 { margin: 0; font-size: 22px; letter-spacing: .02em; }
.sub { margin: 4px 0 0; color: #64748B; font-size: 12.5px; }
.hd-btns { display: flex; gap: 8px; }
.btn {
  border: 1px solid #CBD5E1; background: #fff; border-radius: 8px;
  padding: 9px 18px; font-size: 14px; cursor: pointer; font-weight: 600; color: #1B2430;
}
.btn:disabled { opacity: .4; cursor: default; }
.btn.primary { background: #0B5FBF; border-color: #0B5FBF; color: #fff; }
.btn.primary:hover { background: #0A54A8; }
.btn.small { padding: 6px 12px; font-size: 12.5px; }
.btn.danger { border-color: #FCA5A5; color: #DC2626; }
.autosave-note { margin: -8px 0 12px; color: #94A3B8; font-size: 11.5px; }

.panel { background: #fff; border: 1px solid #E2E8F0; border-radius: 10px; margin-bottom: 10px; overflow: hidden; }
.panel-head {
  width: 100%; display: flex; justify-content: space-between; align-items: center;
  background: none; border: none; padding: 12px 16px; font-size: 14px; font-weight: 700;
  cursor: pointer; color: #1B2430;
}
.chev { color: #94A3B8; font-size: 16px; }
.panel-body { padding: 4px 16px 16px; border-top: 1px solid #F1F5F9; }
.cfg-row { display: flex; gap: 24px; flex-wrap: wrap; margin-top: 12px; }
.cfg-block { flex: 1; min-width: 300px; }
.cfg-block h3 { font-size: 13px; margin: 0 0 8px; display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.cfg-block h3 small { color: #94A3B8; font-weight: 400; }
.dot { width: 10px; height: 10px; border-radius: 3px; display: inline-block; }
.hint { color: #64748B; font-size: 12px; margin: 6px 0 0; }

.dtoggles { display: grid; grid-template-columns: repeat(auto-fill, minmax(34px, 1fr)); gap: 3px; }
.dtg {
  border: 1px solid #E2E8F0; background: #FAFBFC; border-radius: 6px; padding: 3px 0;
  cursor: pointer; display: flex; flex-direction: column; align-items: center; line-height: 1.2;
}
.dtg-d { font-size: 12.5px; font-weight: 700; }
.dtg-w { font-size: 10px; color: #94A3B8; }
.dtg.sat .dtg-w { color: #2563EB; } .dtg.sun .dtg-w { color: #DC2626; }
.dtg.on { background: #1B2430; border-color: #1B2430; }
.dtg.on .dtg-d, .dtg.on .dtg-w { color: #fff; }

.txt { border: 1px solid #CBD5E1; border-radius: 7px; padding: 7px 10px; font-size: 13px; width: 100%; }
.txt.num { width: 70px; margin: 0 6px; }
.inline-lbl { font-weight: 600; font-size: 13px; }
.lblocks { display: flex; gap: 12px; flex-wrap: wrap; }
.lblocks label { display: flex; flex-direction: column; gap: 4px; font-size: 12px; color: #64748B; }
.lblocks select { border: 1px solid #CBD5E1; border-radius: 7px; padding: 6px 8px; font-size: 13px; }

.leave-grid { display: flex; flex-direction: column; gap: 4px; }
.lg-head, .lg-row { display: grid; grid-template-columns: 84px 1fr 1fr 1fr 1fr 60px; gap: 6px; align-items: center; }
.lg-head { font-size: 11.5px; color: #64748B; font-weight: 600; padding: 0 0 2px; }
.lg-name { font-weight: 700; } .lg-name small { color: #94A3B8; margin-left: 4px; font-weight: 400; }
.nt-check { display: flex; justify-content: center; }
.nt-check input { width: 17px; height: 17px; cursor: pointer; }
.ym-pick { display: flex; gap: 6px; }
.ym-pick select { border: 1px solid #CBD5E1; border-radius: 8px; padding: 8px 10px; font-size: 14px; font-weight: 600; background: #fff; cursor: pointer; }
.paste-box { margin: 12px 0 16px; padding: 12px 14px; background: #F8FAFC; border: 1px solid #E2E8F0; border-radius: 8px; }
.paste-box h3 { margin: 0 0 8px; font-size: 13px; }
.txt.area { resize: vertical; font-family: inherit; line-height: 1.6; }
.paste-actions { display: flex; gap: 8px; margin-top: 8px; align-items: center; }
.paste-actions select { border: 1px solid #CBD5E1; border-radius: 7px; padding: 7px 10px; font-size: 13px; background: #fff; }

.editor {
  position: sticky; top: 8px; z-index: 30; background: #1B2430; color: #fff;
  border-radius: 10px; padding: 10px 14px; margin-bottom: 10px;
  display: flex; align-items: center; gap: 12px; flex-wrap: wrap;
  box-shadow: 0 6px 20px rgba(0,0,0,.25);
}
.editor-btns { display: flex; gap: 5px; flex-wrap: wrap; }
.chip { border: none; border-radius: 6px; padding: 5px 10px; font-size: 12px; cursor: pointer; font-weight: 600; }
.chip.clear { background: #fff; color: #1B2430; }
.chip.close { background: #475569; color: #fff; }

.grid-wrap { overflow: auto; background: #fff; border: 1px solid #E2E8F0; border-radius: 10px; max-height: 62vh; }
.grid { border-collapse: separate; border-spacing: 0; font-size: 11.5px; }
.grid th, .grid td { border-bottom: 1px solid #F1F5F9; border-right: 1px solid #F1F5F9; text-align: center; }
.grid thead th { position: sticky; top: 0; background: #fff; z-index: 10; padding: 4px 2px; min-width: 38px; }
.grid thead tr.strip th { top: 37px; }
.th-d { font-size: 12.5px; font-weight: 700; }
.th-w { font-size: 10px; color: #94A3B8; }
th.sat .th-w { color: #2563EB; } th.sun .th-w { color: #DC2626; }
.sticky { position: sticky; left: 0; background: #fff; z-index: 11; }
.corner { z-index: 12 !important; }
.name { font-weight: 700; font-size: 12.5px; padding: 0 8px; min-width: 76px; white-space: nowrap; }
.name small { color: #94A3B8; margin-left: 3px; font-weight: 400; }
.strip-lbl { font-size: 10.5px; color: #64748B; font-weight: 600; }
.strip-cell { font-size: 11px; font-weight: 700; padding: 2px 0 !important; }
.strip-cell.ok { background: #ECFDF5 !important; color: #059669; }
.strip-cell.bad { background: #FEE2E2 !important; color: #DC2626; }
.strip-cell.over { background: #FEF3C7 !important; color: #B45309; }
.cell { padding: 6px 2px; cursor: pointer; font-weight: 600; min-width: 38px; height: 34px; }
.cell:hover { outline: 2px solid #1B2430; outline-offset: -2px; }
.cell.wk:not([style*="background"]) { background: #F8FAFC; }
.selcell { outline: 2.5px solid #1B2430; outline-offset: -2.5px; }

.bottom { display: flex; gap: 12px; margin-top: 12px; flex-wrap: wrap; align-items: flex-start; }
.vbox, .sbox { background: #fff; border: 1px solid #E2E8F0; border-radius: 10px; padding: 14px 16px; }
.vbox { flex: 1; min-width: 320px; }
.sbox { flex: 1.2; min-width: 380px; overflow-x: auto; }
.vbox h3, .sbox h3 { margin: 0 0 10px; font-size: 14px; display: flex; align-items: center; gap: 8px; }
.vbox h4 { margin: 14px 0 6px; font-size: 12.5px; color: #64748B; }
.badge { border-radius: 99px; padding: 1px 9px; font-size: 12px; font-weight: 700; }
.badge.err { background: #FEE2E2; color: #DC2626; }
.badge.wrn { background: #FEF3C7; color: #B45309; }
.okmsg { color: #059669; font-weight: 700; }
.vlist { list-style: none; margin: 0; padding: 0; max-height: 260px; overflow-y: auto; font-size: 12.5px; line-height: 1.7; }
.v-err { color: #DC2626; } .v-wrn { color: #B45309; } .v-note { color: #64748B; }
.sugg-chips { display: flex; flex-wrap: wrap; gap: 5px; margin-top: 6px; max-height: 150px; overflow-y: auto; }
.sugg-chip {
  border: 1px solid #93C5FD; background: #EFF6FF; color: #1D4ED8;
  border-radius: 6px; padding: 4px 9px; font-size: 12px; cursor: pointer; font-weight: 600;
}
.sugg-chip:hover { background: #DBEAFE; }

.stats { border-collapse: collapse; width: 100%; font-size: 12px; }
.stats th, .stats td { border-bottom: 1px solid #F1F5F9; padding: 4px 7px; text-align: center; }
.stats thead th { color: #64748B; font-size: 11px; font-weight: 600; }
.stats tbody th { font-weight: 700; }
.stats td.hl { font-weight: 700; color: #0B5FBF; }

.empty { background: #fff; border: 1px dashed #CBD5E1; border-radius: 10px; padding: 48px 24px; text-align: center; color: #64748B; }
.empty-sub { font-size: 12.5px; color: #94A3B8; }

.legend { display: flex; gap: 14px; flex-wrap: wrap; margin-top: 14px; padding: 6px 2px; }
.lg-item { display: inline-flex; align-items: center; gap: 5px; font-size: 11.5px; color: #475569; }
.lg-swatch { width: 12px; height: 12px; border-radius: 3px; display: inline-block; }
`;
