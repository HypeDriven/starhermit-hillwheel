import { localizedStyle as __l10nStyle } from "./l10n/font.ts";
import { localizedDrawOptions as __l10nDrawOptions } from "./l10n/font.ts";
// localization-runtime:attached
import { openLocalizedOptions as __l10nOptions } from "./l10n/menu.ts";
// The browser build's DOM shell (ui.js + style.css) as starhermit:ui, built
// every frame over the hills: the title (key art, name and tagline, the
// signed-in profile line with avatar and sync status, Quick play with its
// note, the five mode buttons with their one-line descriptions, the controls
// strip, Leaderboards / Settings / How to play / Invite / Sign in), the mode
// setup lists, Settings, How to play, Leaderboards; the run's HUD (pause
// button, objective and course track, speed and cans, the fuel meter, the
// score, the airborne slope-match meter), the coaching banner, the four-pedal tray (left-handed mirrors it,
// the lesson's pedal pulses), the 3-2-1 countdown, the pause and results
// panels, and the account toast. The browser's media queries are layouts
// picked by the window's logical size: desktop (≥ 1024 px: a wider panel,
// roomier HUD), portrait phone (≤ 640 px wide: bottom-sheet panels, taller
// pedals, no speed line), short landscape (≤ 500 px tall: slim HUD, no key
// hints on the pedals).
// The browser build's DOM shell (ui.js + style.css) as starhermit:ui, built
// every frame over the hills: the title (key art, name and tagline, the
// signed-in profile line with avatar and sync status, Quick play with its
// note, the five mode buttons with their one-line descriptions, the controls
// strip, Leaderboards / Settings / How to play / Invite / Sign in), the mode
// setup lists, Settings, How to play, Leaderboards; the run's HUD (pause
// button, objective and course track, speed and cans, the fuel meter, the
// score, the airborne slope-match meter), the coaching banner, the four-pedal tray (left-handed mirrors it,
// the lesson's pedal pulses), the 3-2-1 countdown, the pause and results
// panels, and the account toast. The browser's media queries are layouts
// picked by the window's logical size: desktop (≥ 1024 px: a wider panel,
// roomier HUD), portrait phone (≤ 640 px wide: bottom-sheet panels, taller
// pedals, no speed line), short landscape (≤ 500 px tall: slim HUD, no key
// hints on the pedals).
import { frame } from "starhermit:engine";
import { requestRebind } from "starhermit:input";
import * as draw from "starhermit:draw";
import * as ui from "starhermit:ui";
import { Content, Cup, Rules, type State, type VehicleId } from "./game.ts";
import { sh, N, T } from "./i18n.ts";
import * as platform from "./platform.ts";
import { PALETTES, type Palette } from "./platform.ts";
import {
  VEHICLE_NAMES, app, backToTitle, canUndo, click, coachHint, copyInvite, copyTrack, countdownText, cupRoadComplete, dailyContent, dailyLabel, formatCupTime, garageVehicle, gasVerb, isFirstRun, keysFor, leaderboardLine,
  nextLevel, openPage, pauseRun, pedalRects, pedalShown, progress, queueBoost, quickPlay, quitToTitle, restartLevel, resumeRun, settings,
  selectVehicle, showLeaderboard, showSetup, signIn, stageLabel, startChallenge, startCupTrack, startCustomTrack, startDaily, startJourneyLevel, startPractice, startRankedCup, startTutorial, touchOnly, undo, vehicleUnlocked,
  type Mode, type Pedal,
} from "./main.ts";

// ------------------------------------------------------------------ layout
interface Layout { lw: number; lh: number; sc: number; desktop: boolean; phone: boolean; shortLand: boolean }
function layoutNow(): Layout {
  const v = ui.viewport!();
  const sc = v.scale;
  const lw = Math.max(1, v.width), lh = Math.max(1, v.height);
  const shortLand = lw > lh && lh <= 500;
  return { lw, lh, sc, desktop: lw >= 1024, phone: !shortLand && lw <= 640 && lh >= lw, shortLand };
}
const lastSize = new Map<string, number>();
const prefs = (): ui.UiPreferences => ui.preferences();
function textWidth(text: string, style: string | readonly string[], kind?: "button" | "heading"): number {
  return ui.measureText(text, { ...(kind ? { kind } : {}), style: typeof style === "string" ? style : [...style] }).width / prefs().scale;
}
interface Btn { id: string; text: string; style?: string; disabled?: boolean; act: () => void }
const buttonWidth = (text: string, style: string): number => textWidth(text, style, "button") + 4;
/** A button `width` wide (null: its text's); a label too long for it wraps inside. */
function button(b: Btn, width: number | null = null): void {
  const style = b.style ?? "btn";
  const opts: ui.ButtonOptions = {};
  if (b.disabled) opts.disabled = true;
  const s: ui.Style = width != null ? { width } : {};
  if (width != null && buttonWidth(b.text, style) > width) {
    const inner = Math.max(20, width - 40);
    const align = style === "btn-primary" || style === "btn-small" ? "center" : "start";
    opts.content = () => { ui.style(__l10nStyle({ text: { align } })).paragraph(b.text, inner); };
  }
  if (ui.style(__l10nStyle(style), __l10nStyle(s)).id(b.id).button(b.text, opts)) b.act();
}
/** Buttons at their own widths in rows that wrap at `width` (CSS flex-wrap). */
function flow(label: string, list: Btn[], width: number, gap = 8, align: "start" | "center" = "start"): void {
  ui.row(label, () => {
    for (const b of list) button(b, buttonWidth(b.text, b.style ?? "btn") > width ? width : null);
  }, { wrap: true, width, gap, justify: align, align: "center" });
}
/** Text up to `width` wide: one label when it fits, else a paragraph. */
function para(text: string, width: number, cls = "body", id?: string, center = false): void {
  if (!text) return;
  const styles: (string | ui.Style)[] = [cls];
  if (center) styles.push({ text: { align: "center" } });
  let u = ui.style(...__l10nStyle(styles));
  if (id) u = u.id(id);
  if (ui.measureText(text, { style: styles }).width / prefs().scale <= width) u.label(text);
  else u.paragraph(text, width);
}
function heading(cls: string, text: string, width: number, id?: string): void {
  if (ui.measureText(text, { kind: "heading", style: [cls] }).width / prefs().scale <= width) (id ? ui.id(id) : ui).style(cls).heading(text);
  else ui.style(__l10nStyle(cls)).paragraph(text, width);
}
/** A two-column definition list (ui.js dl.hw-score-table): label left, value right. */
function dl(id: string, rows: [string, string, boolean?][], w: number): void {
  ui.column(id, () => rows.forEach(([k, v, total], i) => ui.row(`${id}-${i}`, () => {
    para(k, w - 80, total ? "total" : "dt");
    ui.spacer();
    ui.style(__l10nStyle(total ? "total" : "dd")).id(`${id}-${i}-v`).label(v);
  }, { width: w, align: "center", ...(total ? { style: "total-row" } : {}) })), { spacing: 4, width: w });
}

// ------------------------------------------------------------------ the frame
export function drawScreens(): void {
  const L = layoutNow();
  const f = frame();
  if (app.screen === "title") {
    // style.css .hw-screen-layer[data-screen="title"]: the key art under a dark gradient.
    draw.box(0, 0, f.width, f.height, "keyart");
    draw.box(0, 0, f.width, f.height, "keyart-shade");
  } else if (app.screen !== "game") draw.box(0, 0, f.width, f.height, "screen-shade");
  switch (app.screen) {
    case "title": page("title", L, titleScreen); break;
    case "setup": page("setup", L, setupScreen); break;
    case "garage": page("garage", L, garageScreen); break;
    case "editor": page("editor", L, editorScreen); break;
    case "settings": page("settings", L, settingsScreen); break;
    case "help": {
      const version = JSON.stringify(["throttle", "brake", "tilt_back", "tilt_forward", "pause", "undo", "recenter"].map((action) => keysFor(action)));
      ui.retain!("help-screen", version, () => page("help", L, helpScreen));
      break;
    }
    case "leaderboard": page("leaderboard", L, leaderboardScreen); break;
    case "game": gameScreen(L); break;
  }
  if (app.focusNext) {
    const age = f.frame - app.openedFrame;
    if (age >= 1) ui.setFocus(app.focusNext);
    if (age >= 3) app.focusNext = null;
  }
}

/** A panel (style.css .hw-panel): centred, at most 560 px wide (70ch on desktop); on a portrait phone a
 * bottom sheet at most 85 % of the height; scrolling inside when taller than the room. */
function page(key: string, L: Layout, build: (w: number, L: Layout) => void): void {
  const pad = L.phone ? 20 : 24;
  const outer = L.phone ? L.lw - 32 : Math.min(L.desktop ? 616 : 560, L.lw - 32);
  const avail = Math.max(80, L.phone ? L.lh * 0.85 : L.lh - 32);
  const h = lastSize.get(key) ?? 0;
  const scroll = h > avail;
  const inner = outer - 2 * pad - (scroll ? 14 : 0);
  const fresh = frame().frame - app.openedFrame <= 5;
  const at = L.phone ? { anchor: "bottom" as const, y: 8 } : "center" as const;
  ui.place(`page-${key}`, at, () => {
    const body = (): void => {
      const r = ui.column(`${key}-col`, () => build(inner, L), { style: L.phone ? "sheet" : "panel", width: outer - (scroll ? 14 : 0), spacing: 12, padding: pad });
      lastSize.set(key, r.height / L.sc);
    };
    if (scroll) ui.scrollArea(`${key}-scroll`, { width: outer, height: avail }, body, fresh ? { scrollTo: { top: 0 } } : undefined);
    else body();
  });
}
function backButton(w: number): void { flow("back-row", [{ id: "btn-back", text: T("← Back"), style: "btn-small", act: backToTitle }], w); }

// ------------------------------------------------------------------ title
type StandardMode = Exclude<Mode, "cup">;
const MODE_DESCRIPTIONS: Record<StandardMode, string> = {
  journey: N("40 stages, easy to wild. Your progress is saved."),
  learn: N("Five short lessons, one control at a time."),
  daily: N("One shared course per day — the same hills for everyone."),
  practice: N("Pick a hill type. Undo is allowed."),
  challenge: N("Special rules: fuel-starved, timed, cliffs, marathon."),
};
const SYNC_LABELS: Record<string, string> = { syncing: N("syncing…"), saving: N("saving…"), synced: N("synced"), offline: N("offline") };
function titleScreen(w: number): void {
  heading(w < 360 ? "title-small" : "title", "Hillwheel", w, "title-h");
  para(T("Hold the gas to climb, tilt in the air, land on both wheels. Reach the green flag before the fuel runs out."), w, "tagline", "tagline");
  if (platform.signedIn()) {
    const sync = platform.syncState();
    const line = `${platform.displayName() || "…"} · ${SYNC_LABELS[sync] ? T(SYNC_LABELS[sync]!) : sync}`;
    ui.row("profile-row", () => {
      const av = platform.avatarBitmap();
      if (av) {
        ui.widget("", {
          role: "image", size: { width: 22, height: 22 },
          draw: (r) => draw.image(av, r.x, r.y, r.width, r.height),
        });
      }
      para(line, w - 30, "profile", "profile-line");
    }, { spacing: 8, align: "center" });
  }
  const first = isFirstRun();
  const resume = stageLabel(Content.getStage(progress().lastStage || 0))();
  button({ id: "btn-quick", text: first ? T("Quick play — learn the basics") : T("Quick play — {stage}", { stage: resume }), style: "btn-primary", act: quickPlay }, w);
  const done = Object.keys(progress().stagesCompleted).length;
  para(first ? T("Your first run is a two-minute lesson. Skip it any time from Journey below.")
    : T("Journey: {progress}", { progress: T("{done}/{total} stages", { done, total: Content.STAGES.length }) }), w, "note", "primary-note", true);
  const daily = dailyContent();
  const modes: [StandardMode, string][] = [
    ["journey", T("Journey")], ["learn", T("Learn")], ["daily", T("Daily — {date}", { date: daily.date })],
    ["practice", T("Practice")], ["challenge", T("Challenge")],
  ];
  ui.column("modes", () => {
    for (const [mode, label] of modes) {
      const desc = T(MODE_DESCRIPTIONS[mode]);
      if (ui.style(__l10nStyle("btn-mode"), __l10nStyle({ width: w })).id(`mode-${mode}`).button(`${label}. ${desc}`, {
        content: () => ui.column(`mode-${mode}-face`, () => {
          para(label, w - 32, "mode-label");
          para(desc, w - 32, "mode-desc");
        }, { spacing: 2, width: w - 32 }),
      })) showSetup(mode);
    }
  }, { spacing: 8, width: w });
  ui.column("controls-strip", () => {
    para(touchOnly() ? T("Controls: on-screen pedals — GAS, BRAKE, and TILT ◀ ▶ for the air.")
      : T("Controls: {gas} gas · {brake} brake · {tiltL} {tiltR} tilt in the air · {pause} pause", {
        gas: keysFor("throttle", "/"), brake: keysFor("brake", "/"), tiltL: keysFor("tilt_back", "/"), tiltR: keysFor("tilt_forward", "/"), pause: keysFor("pause", "/"),
      }), w, "strip-text", "controls-text");
  }, { style: "strip", width: w });
  const row: Btn[] = [
    { id: "btn-cups", text: T("Cups"), style: "btn-small", act: () => showSetup("cup") },
    { id: "btn-garage", text: T("Garage"), style: "btn-small", act: () => openPage("garage") },
    { id: "btn-editor", text: T("Track editor"), style: "btn-small", act: openEditor },
    { id: "btn-leaderboards", text: T("Leaderboards"), style: "btn-small", act: showLeaderboard },
    { id: "btn-settings", text: T("Settings"), style: "btn-small", act: () => openPage("settings") },
    { id: "btn-help", text: T("How to play"), style: "btn-small", act: () => openPage("help") },
  ];
  if (platform.inviteLink()) row.push({ id: "btn-invite", text: sh("invite"), style: "btn-small", act: copyInvite });
  if (!platform.signedIn()) row.push({ id: "btn-signin", text: sh("signIn"), style: "btn-small", act: signIn });
  flow("title-row", row, w);
}

function garageScreen(w: number): void {
  heading("h1", T("Garage"), w, "garage-h");
  para(T("Distance: {n} m", { n: progress().totalDistance }), w, "tagline", "garage-distance");
  const selected = garageVehicle();
  for (const id of Object.keys(VEHICLE_NAMES) as VehicleId[]) {
    const name = T(VEHICLE_NAMES[id]);
    const spec = Rules.VEHICLES[id];
    const unlocked = vehicleUnlocked(id);
    const text = id === selected ? `${name} ✓` : unlocked ? name : T("{label} 🔒", { label: name });
    ui.column(`garage-${id}`, () => {
      button({ id: `vehicle-${id}`, text, style: id === selected ? "btn-done" : "btn", disabled: !unlocked, act: () => selectVehicle(id) }, w);
      para(T("Weight {weight}% · Fuel use {fuel}%", { weight: Math.round(spec.mass * 100), fuel: Math.round(spec.fuelUse * 100) }), w, "note");
      if (!unlocked) para(T("Unlocks at {n} m", { n: spec.unlockDistance }), w, "note");
    }, { spacing: 3, width: w });
  }
  const tune = platform.tuning(selected);
  ui.column("garage-tune", () => {
    para(T("Engine {engine} · Tires {tires} · Suspension {suspension} · Grip {grip}", { ...tune }), w, "note", "garage-parts");
    para(T("Mastery {mastery} · Driver {trait}", { ...tune }), w, "note", "garage-mastery");
    para(T("Drive farther and finish runs to improve your parts. Finish three different Journey stages to earn a driver trait."), w, "note");
  }, { spacing: 3, width: w });
  backButton(w);
}

const DEFAULT_TRACK = "HW1-304132303132";
let trackSection = 0;
let trackDraft = "";
function openEditor(): void {
  trackSection = 0;
  trackDraft = settings.trackCode ?? DEFAULT_TRACK;
  openPage("editor");
}
function editorScreen(w: number): void {
  const code = settings.trackCode ?? DEFAULT_TRACK;
  const sections = Rules.decodeTrack(code)!;
  const current = sections[trackSection]!;
  const change = (height: number, items: number): void => {
    sections[trackSection] = { height: Math.max(-3, Math.min(3, height)), items };
    trackDraft = Rules.encodeTrack(sections);
    platform.setSetting("trackCode", trackDraft);
  };
  heading("h1", T("Track editor"), w, "editor-title");
  ui.widget(T("Track profile"), {
    role: "image", size: { width: w, height: 65 },
    draw: (r, style) => {
      const points = [0, ...sections.map((s) => s.height), 0];
      const line = draw.line;
      for (let i = 1; i < points.length; i++) {
        const dx = r.width / (points.length - 1), dy = r.height / 8;
        const x = r.x + i * dx, y = r.y + r.height / 2 - points[i]! * dy;
        line(x - dx, r.y + r.height / 2 - points[i - 1]! * dy, x, y, style.colors.text, 2 * style.scale);
        if (i === trackSection + 1) draw.circle(x, y, 5 * style.scale, style.colors.text);
      }
    },
  });
  flow("editor-sections", sections.map((_, i) => ({
    id: `editor-section-${i}`, text: String(i + 1), style: i === trackSection ? "btn-done" : "btn-small", act: () => { trackSection = i; click(); },
  })), w);
  para(T("Section {n} · Height {height} m", { n: trackSection + 1, height: current.height * 4 }), w, "note", "section-height");
  flow("editor-shape", [
    { id: "editor-lower", text: T("Lower"), style: "btn-small", disabled: current.height === -3, act: () => change(current.height - 1, current.items) },
    { id: "editor-raise", text: T("Raise"), style: "btn-small", disabled: current.height === 3, act: () => change(current.height + 1, current.items) },
    { id: "editor-can", text: `${T("Fuel can")}${current.items & 1 ? " ✓" : ""}`, style: "btn-small", act: () => change(current.height, current.items ^ 1) },
    { id: "editor-jump", text: `${T("Jump")}${current.items & 2 ? " ✓" : ""}`, style: "btn-small", act: () => change(current.height, current.items ^ 2) },
  ], w);
  trackDraft = ui.textField("editor-code", trackDraft, { width: w, maxChars: 16, placeholder: T("Track code") });
  const imported = Rules.decodeTrack(trackDraft);
  flow("editor-actions", [
    { id: "editor-drive", text: T("Drive"), style: "btn-primary", act: () => startCustomTrack(code) },
    { id: "editor-copy", text: T("Copy code"), style: "btn-small", act: () => copyTrack(code) },
    { id: "editor-load", text: T("Load code"), style: "btn-small", disabled: !imported,
      act: () => { if (imported) platform.setSetting("trackCode", Rules.encodeTrack(imported)); } },
    { id: "btn-back", text: T("← Back"), style: "btn-small", act: backToTitle },
  ], w);
}

// ------------------------------------------------------------------ mode setup
const MODE_TITLES: Record<Mode, string> = { journey: N("Journey"), learn: N("Learn"), daily: N("Daily challenge"), practice: N("Practice"), challenge: N("Challenge"), cup: N("Trophy road") };
interface Level { label: string; done?: boolean; locked?: boolean; act: () => void }
function levelsFor(mode: Mode): Level[] {
  const p = progress();
  const done = p.stagesCompleted;
  switch (mode) {
    case "journey": return Content.STAGES.map((s, i) => ({
      label: `${stageLabel(s)()}${s.mastery ? " ★" : ""}${done[s.id] ? ` ✓ ${done[s.id]}` : ""}`,
      done: !!done[s.id], locked: i > 0 && !done[Content.STAGES[i - 1]!.id] && i > (p.lastStage || 0) + 1,
      act: () => startJourneyLevel(i),
    }));
    case "learn": return Content.TUTORIALS.map((t, i) => ({
      label: `${T(t.title)}${p.tutorialDone.includes(t.id) ? " ✓" : ""}`, done: p.tutorialDone.includes(t.id), act: () => startTutorial(i),
    }));
    case "daily": {
      const d = dailyContent();
      return [{ label: T("{name} — ranked", { name: dailyLabel(d)() }), act: () => startDaily(d) }];
    }
    case "practice": return [N("Easy hills"), N("Rolling hills"), N("Steep hills"), N("Wild hills"), N("Stunt trail")].map((label, i) => ({ label: T(label), act: () => startPractice(i) }));
    case "challenge": return Content.CHALLENGES.map((c, i) => ({ label: T("{name} — {desc}", { name: T(c.name), desc: T(c.desc) }), act: () => startChallenge(i) }));
    case "cup": return Cup.CUP_TRACKS.map((track, i) => {
      const name = T("Stage {n}", { n: i + 1 });
      const time = p.cupRoad[track.id];
      const locked = i > 0 && !p.cupRoad[Cup.CUP_TRACKS[i - 1]!.id];
      return { label: time ? `${name} · ${formatCupTime(time)}` : name, done: !!time, locked, act: () => startCupTrack(i) };
    });
  }
}
function setupScreen(w: number, L: Layout): void {
  const mode = app.setupMode;
  heading("h1", T(MODE_TITLES[mode]), w, "setup-h");
  if (mode === "daily") para(T("One shared course per day — the same hills for everyone."), w, "tagline", "setup-sub");
  else if (mode !== "learn") para(T(VEHICLE_NAMES[garageVehicle()]), w, "tagline", "setup-vehicle");
  if (mode === "cup") para(T("Finish the trophy road to unlock the ranked cup."), w, "note", "cup-road-note");
  const levels = levelsFor(mode);
  const list = (): void => {
    const r = ui.column("level-list", () => levels.forEach((lv, i) => {
      const text = lv.locked ? T("{label} 🔒", { label: lv.label }) : lv.label;
      button({ id: `level-${i}`, text, style: lv.done ? "btn-done" : "btn", disabled: !!lv.locked, act: () => { if (frame().frame !== app.openedFrame) lv.act(); } }, w - (tall ? 14 : 0));
    }), { spacing: 6, width: w - (tall ? 14 : 0) });
    lastSize.set("level-list", r.height / L.sc);
  };
  // The list scrolls inside at most half the window (style.css .hw-level-list max-height: 50vh).
  const maxH = Math.max(120, L.lh * 0.5);
  const tall = (lastSize.get("level-list") ?? 0) > maxH;
  if (tall) ui.scrollArea("level-scroll", { width: w, height: maxH }, list, frame().frame - app.openedFrame <= 5 ? { scrollTo: { top: 0 } } : undefined);
  else list();
  if (mode === "cup") {
    const ready = cupRoadComplete();
    if (ready) para(T("Your combined time ranks against drivers in the same vehicle."), w, "note", "cup-rank-note");
    button({ id: "btn-cup-ranked", text: T("Ranked cup"), style: "btn-primary", disabled: !ready, act: startRankedCup }, w);
    button({ id: "btn-cup-board", text: T("Cup leaderboard"), style: "btn-small", act: () => showLeaderboard(garageVehicle()) }, w);
  }
  backButton(w);
}

// ------------------------------------------------------------------ settings and help
function check(key: "leftHanded" | "holdToDrive" | "telemetryConsent", label: string): void {
  const cur = !!settings[key];
  const next = ui.id(`set-${key}`).checkbox(label, cur);
  if (next !== cur) { platform.setSetting(key, next); click(); }
}
const PALETTE_NAMES: Record<Palette, string> = { default: N("Default"), deuteranopia: N("Deuteranopia"), protanopia: N("Protanopia"), tritanopia: N("Tritanopia") };
/** ui.js settingsForm: the game's own options; sound, graphics, language and the accessibility toggles are the runtime's. */
function settingsForm(w: number): void {
  ui.column("settings-form", () => {
    const cur = Math.max(0, PALETTES.indexOf(settings.palette));
    ui.row("palette-row", () => {
      para(T("Colour palette"), Math.max(80, w * 0.45), "body");
      ui.spacer();
      const next = ui.style(__l10nStyle({ width: Math.min(200, w * 0.5) })).id("set-palette").select(T("Colour palette"), cur, PALETTES.map((p) => T(PALETTE_NAMES[p])));
      if (next !== cur) platform.setSetting("palette", PALETTES[next]!);
    }, { width: w, align: "center", spacing: 10 });
    check("leftHanded", T("Left-handed pedals"));
    check("holdToDrive", T("Hold to drive (off = toggle)"));
    check("telemetryConsent", T("Share anonymous telemetry"));
    para(T("Sound, graphics, language, reduced motion, high contrast and larger text are in the StarHermit Options."), w, "gfx-note", "options-note");
    flow("options-btns", [
      { id: "btn-options", text: T("Open Options"), style: "btn-small", act: () => __l10nOptions() },
      { id: "btn-rebind", text: T("Keyboard bindings"), style: "btn-small", act: () => requestRebind() },
    ], w);
  }, { style: "section", width: w, spacing: 8 });
}
function settingsScreen(w: number): void {
  heading("h1", T("Settings"), w, "settings-h");
  settingsForm(w);
  backButton(w);
}
function helpScreen(w: number): void {
  heading("h1", T("How to play"), w, "help-title");
  const or = " " + T("or") + " ";
  const cards: [string, string][] = [
    [T("Drive"), T("Hold {gas} or the GAS pedal to accelerate. {brake} or BRAKE slows you down. Coast downhill to save fuel.", { gas: keysFor("throttle"), brake: keysFor("brake") })],
    [T("Balance"), T("Only works in the air: {tiltL} tilts the nose up, {tiltR} tilts it down. Match the slope you are landing on.", { tiltL: keysFor("tilt_back"), tiltR: keysFor("tilt_forward") })],
    [T("Crashing"), T("Landing nose-first, on the roof, or too hard ends the run. Land on both wheels for a smooth-landing bonus.")],
    [T("Goal"), T("Reach the green flag before the fuel runs out. Yellow flags are checkpoints; yellow cans refill fuel.")],
    [T("Score"), T("Distance, checkpoints, smooth landings, cans, leftover fuel and time all add up.")],
    [T("Pause"), T("{pause} pauses. Practice mode allows undo with {undo}. {recenter} re-centres the camera.", { pause: keysFor("pause", or), undo: keysFor("undo", or), recenter: keysFor("recenter", or) })],
  ];
  const gap = 10;
  const cols = Math.max(1, Math.floor((w + gap) / (200 + gap)));
  const cw = (w - gap * (cols - 1)) / cols;
  ui.grid("help-cards", () => {
    cards.forEach(([title, body], i) => ui.column(`help-${i}`, () => {
      para(title, cw - 24, "help-h");
      para(body, cw - 24, "help-p");
    }, { style: "help-card", width: cw, spacing: 6 }));
  }, { columns: cols, gap, width: w, align: "stretch" });
  backButton(w);
}
function leaderboardScreen(w: number): void {
  heading("h1", app.cupBoard ? T("Cup leaderboard") : T("Leaderboards"), w, "lb-h");
  if (app.cupBoard) para(T(VEHICLE_NAMES[app.cupBoard]), w, "note", "lb-vehicle");
  const b = app.board;
  if (!b || b.loading) para(T("Loading…"), w, "note", "lb-note");
  else if (!b.entries) para(T("Leaderboard is unavailable right now."), w, "note", "lb-note");
  else if (!b.entries.length) para(T("No scores yet — be the first."), w, "note", "lb-note");
  else {
    ui.column("lb-list", () => b.entries!.forEach((e, i) => {
      const name = (e as { daily?: boolean }).daily ? T("Daily {date}", { date: e.name }) : e.name || T("player");
      para(`${i + 1}. ${name} — ${app.cupBoard ? formatCupTime(e.score) : e.score}`, w - 8, e.me ? "board-me" : "board", `lb-${i}`);
    }), { spacing: 4, width: w });
  }
  backButton(w);
}

// ------------------------------------------------------------------ the HUD
const PEDAL_LABELS: Record<Pedal, { label: () => string; aria: string; action: string }> = {
  throttle: { label: () => T("GAS"), aria: N("Gas"), action: "throttle" },
  brake: { label: () => T("BRAKE"), aria: N("Brake"), action: "brake" },
  tiltL: { label: () => "◀ " + T("TILT"), aria: N("Tilt back"), action: "tilt_back" },
  tiltR: { label: () => T("TILT") + " ▶", aria: N("Tilt forward"), action: "tilt_forward" },
};
const FUEL_COLORS: Record<Palette, string> = { default: "#f2c14e", deuteranopia: "#5aa8d8", protanopia: "#d8c85a", tritanopia: "#d85a8a" };

function gameScreen(L: Layout): void {
  const s = app.session;
  if (!s) return;
  if (app.phase === "paused") { pausePanel(L); return; }
  if (app.phase === "results" || app.phase === "resolving") { if (app.results) resultsPanel(L); return; }
  hudTop(L);
  landingGuide(L);
  const trayH = tray(L);
  const hint = coachHint();
  if (hint) {
    const w = Math.min(L.lw * 0.9, 640);
    ui.place("hint", { anchor: "bottom", y: trayH + (L.phone ? 8 : 4) }, () => ui.column("hint-col", () => {
      para(hint, w - 40, "hint-text", "hint-text", true);
    }, { style: "hint-banner", align: "center" }));
  }
  const cd = countdownText();
  if (cd) {
    const long = cd.length > 3;
    const maxW = Math.min(L.lw - 32, long ? 560 : 420);
    ui.place("countdown", { anchor: "top", y: Math.max(80, L.lh * 0.3 - 50) }, () => ui.column("countdown-col", () => {
      para(cd, maxW - 56, long ? "countdown-long" : "countdown-main", "countdown-text", true);
      para(T("Get ready: {verb} to drive", { verb: gasVerb() }), maxW - 56, "countdown-hint", "countdown-hint", true);
    }, { style: "countdown", align: "center", spacing: 8 }));
  }
}

/** ui.js buildHud top bar: pause, objective + course track, speed line, fuel meter, score. */
function hudTop(L: Layout): void {
  const s = app.session!;
  const st = s.state;
  const f = frame();
  const padX = L.desktop ? 24 : L.shortLand ? 10 : 12;
  const padY = L.desktop ? 12 : L.shortLand ? 4 : 8;
  const barH = (padY * 2 + 44) * L.sc + f.safeArea.top;
  draw.box(0, 0, f.width, barH * 1.3, "hud-top");
  const gap = L.phone ? 8 : 12;
  const fuelW = L.phone ? 56 : 90;
  const score = String(Rules.scoreBreakdown(st).total);
  const timed = st.maxTicks < Rules.MAX_TICKS;
  const secondsLeft = timed ? Math.max(0, Math.ceil((st.maxTicks - st.tick) / Rules.TICK_RATE)) : 0;
  const scoreW = Math.max(36, textWidth(score, "hud-score"), textWidth(T("SCORE"), "hud-label"), timed ? textWidth(String(secondsLeft), "hud-score") : 0);
  const fuelColW = Math.max(fuelW, textWidth(T("FUEL"), "hud-label"));
  const showMirror = !L.phone && !L.shortLand && !!app.mirror;
  const mirrorW = showMirror ? textWidth(app.mirror, "hud-mirror") : 0;
  const objW = Math.max(60, L.lw - 2 * padX - 44 - fuelColW - scoreW - (showMirror ? mirrorW + gap : 0) - 3 * gap);
  const x = Math.max(0, Math.floor(st.vehicle.x));
  const left = Math.max(0, Math.ceil(st.goalX - x));
  const obj = T("{m} m to the flag · ⚑ {cp}/{total}", { m: left, cp: st.nextCheckpoint, total: st.checkpoints.length });
  ui.place("hud-top", { anchor: "top-start", x: padX, y: padY }, () => ui.row("hud-row", () => {
    pauseButton();
    ui.column("hud-objective", () => {
      const cls = textWidth(obj, "hud-obj") <= objW ? "hud-obj" : "hud-obj-small";
      ui.style(__l10nStyle(cls), __l10nStyle({ width: objW, text: { overflow: "ellipsis" } })).id("hud-objective-text").label(obj);
      courseTrack(Math.min(320, objW - 8));
    }, { spacing: 4, width: objW });
    if (showMirror) ui.style(__l10nStyle("hud-mirror")).id("hud-mirror").label(app.mirror);
    ui.column("hud-fuel", () => {
      ui.style(__l10nStyle("hud-label")).label(T("FUEL"));
      fuelMeter(fuelW);
    }, { spacing: 3, align: "end", width: fuelColW });
    ui.column("hud-score", () => {
      ui.style(__l10nStyle("hud-label")).label(T("SCORE"));
      ui.style(__l10nStyle("hud-score")).id("hud-score-value").label(score);
      if (timed) clockReadout(secondsLeft, scoreW);
    }, { spacing: 3, align: "end", width: scoreW });
  }, { spacing: gap, align: "center", width: L.lw - 2 * padX }));
  const stunt = st.stunts;
  if (st.race) {
    const rivals = st.race.rivals.filter((rival) => !rival.terminalReason);
    const place = 1 + rivals.filter((rival) => rival.vehicle.x > st.vehicle.x).length;
    ui.place("hud-race", { anchor: "top-start", x: padX, y: padY + 52 }, () => {
      ui.style(__l10nStyle("hud-obj")).id("race-position").label(T("Race position {place}/{remaining}", { place, remaining: 1 + rivals.length }));
    });
  }
  if (stunt) {
    const cleared = stunt.jumps.length;
    const jumps = Rules.courseJumps(st);
    const jump = jumps.find(({ x }) => x >= st.vehicle.x);
    const jumpName = jump?.kind === "ridge" ? T("Ridge jump") : T("Ravine jump");
    ui.place("hud-stunt", { anchor: "top-end", x: -padX, y: padY + 52 }, () => ui.column("hud-stunt-controls", () => {
      button({ id: "btn-boost", text: T("Boost {n}/2", { n: stunt.boost }), style: "btn-small",
        disabled: !stunt.boost || stunt.boostTicks > 0 || app.phase !== "active", act: queueBoost }, null);
      if (jump) ui.style(__l10nStyle("hud-obj")).label(`${jumpName} · ${Math.ceil(jump.x - st.vehicle.x)} m`);
      ui.style(__l10nStyle("hud-obj")).label(T("Stunts {n}/{total} · Tricks {score}", { n: cleared, total: jumps.length, score: stunt.trickScore }));
    }, { align: "end", spacing: 3 }));
  }
}
/** Whole seconds left on a capped run (Sprinter). Digits only — no new string.
 * Amber from 8, red from 3. Normal modes leave maxTicks at the five-minute cap
 * and draw nothing here. */
function clockReadout(left: number, w: number): void {
  const color = left <= 3 ? "#d84e2e" : left <= 8 ? "#f2c14e" : "#f0f4ee";
  ui.widget(String(left), {
    role: "meter", size: { width: w, height: 22 }, value: left, min: 0, max: 14,
    draw: (r, ws) => {
      const size = 20 * ws.scale * ui.preferences().textScale;
      draw.text(String(left), r.x + r.width, r.y, __l10nDrawOptions({ size, color: ws.highContrast ? "#ffffff" : color, align: "end", weight: "700" }));
    },
  });
}
function pauseButton(): void {
  // The ❚❚ button (ui.js buildHud): two drawn bars, named "Pause".
  const r = ui.id("btn-pause").widget(T("Pause"), {
    role: "button", size: { width: 44, height: 44 }, style: "hud-btn",
    draw: (rect, st) => {
      const k = st.scale, cx = rect.x + rect.width / 2, cy = rect.y + rect.height / 2;
      draw.rect(cx - 6 * k, cy - 7 * k, 4 * k, 14 * k, st.colors.text);
      draw.rect(cx + 2 * k, cy - 7 * k, 4 * k, 14 * k, st.colors.text);
    },
  });
  if (r.activated) { ui.setFocus(null); pauseRun(); }
}
/** The course from start to the green flag: checkpoint ticks and the position marker. */
function courseTrack(w: number): void {
  const st = app.session!.state;
  const x = Math.max(0, Math.floor(st.vehicle.x));
  const frac = Math.min(1, x / st.goalX);
  ui.widget(T("Course progress"), {
    role: "meter", size: { width: w, height: 14 }, value: Math.round(frac * 100), min: 0, max: 100,
    draw: (r, ws) => {
      const k = ws.scale, cy = r.y + r.height / 2, tw = r.width - 7 * k, x0 = r.x + 7 * k * 0.5;
      draw.roundRect(x0, cy - 3 * k, tw, 6 * k, 3, ws.highContrast ? "#ffffff66" : "#ffffff38");
      for (const cx of st.checkpoints) draw.rect(x0 + tw * (cx / st.goalX) - 1 * k, cy - 6 * k, 2 * k, 12 * k, "#f2c14e");
      draw.rect(x0 + tw - 2 * k, cy - 6 * k, 4 * k, 12 * k, "#4ed88a");
      const mx = x0 + tw * frac;
      draw.circle(mx, cy, 8 * k, "#ffffff80");
      draw.circle(mx, cy, 7 * k, "#1c2a22");
      draw.circle(mx, cy, 5 * k, "#f0f4ee");
    },
  });
}
/** Signed nose-versus-slope while the hop is long enough to correct, else null.
 * Positive means the nose is high: tilt forward (the right-hand pedal). */
function pitchError(st: State | undefined): number | null {
  if (!st) return null;
  const v = st.vehicle;
  if (v.grounded || st.airTime <= 0.12) return null;
  const ahead = st.terrain.slope(v.x + Math.max(2, v.vx * 0.4));
  let err = v.angle - ahead;
  while (err > Math.PI) err -= Math.PI * 2;
  while (err < -Math.PI) err += Math.PI * 2;
  return err;
}
/** While airborne, a wordless meter: the centre tick is the slope ahead, and the
 * marker slides with the nose. Right of centre means the nose is high (tilt
 * forward). Green inside a smooth landing, red past a crash angle. The place
 * of the marker is the signal; the colour repeats it. No animation, so reduced
 * motion still shows it. The name is the existing air hint — no new string. */
function landingGuide(L: Layout): void {
  const err = pitchError(app.session?.state);
  if (err == null) return;
  const abs = Math.abs(err);
  const color = abs < 0.18 ? "#4ed88a" : abs > 0.85 ? "#d84e2e" : "#f2c14e";
  const t = Math.max(-1, Math.min(1, err / 0.7));
  const w = Math.min(220, L.lw * 0.55);
  const y = L.phone ? 78 : L.shortLand ? 52 : 64;
  ui.place("landing", { anchor: "top", y }, () => {
    ui.widget(T("In the air: TILT ◀ ▶ to match the slope"), {
      role: "meter", size: { width: w, height: 18 }, value: Math.round(50 + t * 50), min: 0, max: 100,
      draw: (r, ws) => {
        const k = ws.scale, cy = r.y + r.height / 2, tw = r.width - 8 * k, x0 = r.x + 4 * k;
        draw.roundRect(x0, cy - 3 * k, tw, 6 * k, 3, ws.highContrast ? "#ffffff66" : "#ffffff38");
        const mid = x0 + tw * 0.5;
        draw.rect(mid - k, cy - 7 * k, 2 * k, 14 * k, "#f0f4ee");
        const mx = x0 + tw * (0.5 + t * 0.45);
        draw.circle(mx, cy, 7 * k, "#1c2a22");
        draw.circle(mx, cy, 5 * k, color);
      },
    });
  });
}
/** The FUEL bar (role meter), red under 25 %; a colour-vision palette recolours it (style.css). */
function fuelMeter(w: number): void {
  const v = app.session!.state.vehicle;
  const pct = Math.max(0, Math.min(1, v.fuel / (v.fuelMax || 100)));
  const color = settings.palette !== "default" ? FUEL_COLORS[settings.palette] : pct < 0.25 ? "#d84e2e" : FUEL_COLORS.default;
  ui.widget(T("Fuel"), {
    role: "meter", size: { width: w, height: 14 }, value: Math.round(pct * 100), min: 0, max: 100,
    draw: (r) => {
      draw.roundRect(r.x, r.y, r.width, r.height, 7, "#6a7a6e");
      const k = r.height / 14;
      draw.roundRect(r.x + k, r.y + k, r.width - 2 * k, r.height - 2 * k, 6, "#16201a");
      if (pct > 0) draw.roundRect(r.x + k, r.y + k, Math.max(2 * k, (r.width - 2 * k) * pct), r.height - 2 * k, 6, color);
    },
  });
}

/** The pedal tray (ui.js buildHud): ◀ TILT and BRAKE at one side, GAS and TILT ▶ at the other (left-handed
 * swaps them); each pedal shows its keys on keyboard devices. Returns its height in logical px. */
function tray(L: Layout): number {
  const showKeys = !touchOnly() && !L.shortLand;
  const h = L.phone ? 72 : L.shortLand ? 48 : 64;
  const pad = L.desktop ? 24 : L.shortLand ? 10 : 12;
  const maxW = L.desktop ? 200 : 160;
  const groups: [Pedal, Pedal][] = settings.leftHanded ? [["throttle", "tiltR"], ["tiltL", "brake"]] : [["tiltL", "brake"], ["throttle", "tiltR"]];
  const err = pitchError(app.session?.state);
  const correction: Pedal | null = err == null || Math.abs(err) < 0.18 ? null : err > 0 ? "tiltR" : "tiltL";
  const highlight = correction ?? app.coach?.highlight ?? null;
  const t = frame().time;
  const build = (list: Pedal[]): void => {
    for (const p of list) {
      const def = PEDAL_LABELS[p];
      const label = def.label();
      const keys = showKeys ? keysFor(def.action) : "";
      const w = Math.min(maxW, Math.max(L.shortLand ? 48 : 64, textWidth(label, "pedal-label") + 20, keys ? textWidth(keys, "pedal-keys") + 20 : 0));
      const on = pedalShown(p);
      const hint = highlight === p && !on;
      const r = ui.id(`pedal-${p}`).widget(T(def.aria), {
        role: "button", size: { width: w, height: h }, style: on ? "pedal-on" : hint ? "pedal-hint" : "pedal",
        draw: (rect, st) => {
          const k = st.scale, cx = rect.x + rect.width / 2;
          if (hint && !st.reducedMotion) {
            // style.css hw-pulse: a ring growing to 10 px and fading every 1.1 s.
            const ph = (t % 1.1) / 1.1, grow = (ph < 0.5 ? ph * 2 : 2 - ph * 2) * 10 * k;
            draw.strokeRoundRect(rect.x - grow, rect.y - grow, rect.width + 2 * grow, rect.height + 2 * grow, 14 + grow / k, `rgba(242,193,78,${(0.6 * (1 - grow / (10 * k))).toFixed(3)})`, 3);
          }
          const ls = 17.6 * k * ui.preferences().textScale * (L.phone ? 16 / 17.6 : 1);
          const ks = 12 * k * ui.preferences().textScale;
          const total = ls + (keys ? ks + 3 * k : 0);
          let y = rect.y + (rect.height - total) / 2;
          draw.text(label, cx, y, __l10nDrawOptions({ size: ls, color: st.colors.text, align: "center", weight: "600" }));
          y += ls + 3 * k;
          if (keys) draw.text(keys, cx, y, __l10nDrawOptions({ size: ks, color: st.highContrast ? "#ffffff" : "#b8c8bc", align: "center" }));
        },
      });
      pedalRects.set(p, { x: r.x, y: r.y, width: r.width, height: r.height });
    }
  };
  ui.place("tray-left", { anchor: "bottom-start", x: pad, y: pad }, () => ui.row("tray-left-row", () => build(groups[0]), { spacing: 8 }));
  ui.place("tray-right", { anchor: "bottom-end", x: pad, y: pad }, () => ui.row("tray-right-row", () => build(groups[1]), { spacing: 8 }));
  return h + pad;
}

// ------------------------------------------------------------------ pause and results
/** A centred panel over the run (the old screen layer), scrolling when taller than the window. */
function overlay(key: string, L: Layout, build: (w: number) => void, onClose: () => void): void {
  const pad = L.phone ? 20 : 24;
  const outer = L.phone ? L.lw - 32 : Math.min(L.desktop ? 616 : 560, L.lw - 32);
  const w = outer - 2 * pad;
  const avail = Math.max(80, L.lh * 0.92 - 2 * pad);
  const h = lastSize.get(`dlg-${key}`) ?? 0;
  const body = (): void => {
    const r = ui.column(`${key}-body`, () => build(w - (h > avail ? 14 : 0)), { spacing: 12, width: w - (h > avail ? 14 : 0) });
    lastSize.set(`dlg-${key}`, r.height / L.sc);
  };
  const fresh = frame().frame - app.openedFrame <= 4;
  const open = ui.dialog(key, "", true, () => {
    if (h > avail) ui.scrollArea(`${key}-scroll`, { width: w, height: avail }, body, fresh ? { scrollTo: { top: 0 } } : undefined);
    else body();
  });
  // The Escape that opened it must not close it the same frame.
  if (!open && frame().frame !== app.openedFrame) onClose();
}
function pausePanel(L: Layout): void {
  overlay(T("Paused"), L, (w) => {
    heading("h1", T("Paused"), w, "pause-h");
    ui.column("pause-btns", () => {
      button({ id: "btn-resume", text: T("Resume"), style: "btn-primary", act: resumeRun }, w);
      button({ id: "btn-restart", text: T("Restart"), act: restartLevel }, w);
      if (canUndo()) button({ id: "btn-undo", text: T("Undo"), act: undo }, w);
      button({ id: "btn-quit", text: T("Quit to title"), style: "btn-danger", act: () => quitToTitle() }, w);
    }, { spacing: 8, width: w });
    settingsForm(w);
  }, resumeRun);
}
const END_REASONS: Record<string, { title: string; text: string | null }> = {
  crashed: { title: N("Crashed"), text: N("You landed nose-first or too hard. In the air, tilt to match the slope you are about to land on.") },
  out_of_fuel: { title: N("Out of fuel"), text: N("The tank ran dry. Ease off the gas on descents and grab the yellow fuel cans.") },
  timeout: { title: N("Out of time"), text: N("The clock ran out before the flag. Keep the gas down on the flats.") },
  abandoned: { title: N("Run abandoned"), text: null },
  eliminated: { title: N("Eliminated at checkpoint"), text: null },
  race_lost: { title: N("A rival finished first"), text: null },
};
function resultsPanel(L: Layout): void {
  const r = app.results!;
  overlay(T("Results"), L, (w) => {
    heading("h1", r.won ? T("Finished!") : T("Run over"), w, "results-h");
    if (r.isDaily) para(T("Daily challenge"), w, "tagline", "results-sub");
    if (app.session?.state.vehicleId) para(T(VEHICLE_NAMES[app.session.state.vehicleId]), w, "note", "results-vehicle");
    if (r.won) para(T("{stage} complete", { stage: r.stageName() }), w, "note", "results-stage");
    if (r.cupMs !== null) para(T("Finish time {time}", { time: formatCupTime(r.cupMs) }), w, "note", "results-cup-time");
    if (r.cupTotal !== null) {
      para(app.meta?.rankedCup ? T("Ranked cup complete") : T("Trophy road complete"), w, "tagline", "results-cup-complete");
      para(T("Combined time {time}", { time: formatCupTime(r.cupTotal) }), w, "note", "results-cup-total");
    }
    const bd = r.breakdown;
    dl("score-table", [
      [T("Distance"), String(bd.distance)],
      [T("Checkpoints"), String(bd.checkpointBonus)],
      [T("Finish bonus"), String(bd.finishBonus)],
      [T("Smooth landings"), String(bd.landingBonus)],
      [T("Fuel cans"), String(bd.canBonus)],
      [T("Fuel bonus"), String(bd.fuelBonus)],
      [T("Time bonus"), String(bd.timeBonus)],
      ...(bd.trickBonus === undefined ? [] : [[T("Tricks"), String(bd.trickBonus)] as [string, string], [T("Stunts"), String(bd.stuntBonus)] as [string, string]]),
      [T("Total"), String(bd.total), true],
    ], w);
    if (r.newAchievements.length) para(T("Achievements: {names}", { names: r.newAchievements.map((n) => T(n)).join(", ") }), w, "achievements", "results-ach");
    const lb = leaderboardLine();
    if (lb) para(lb, w, "note", "results-lb");
    if (!r.won && r.result.terminalReason) {
      const e = END_REASONS[r.result.terminalReason];
      ui.column("end-reason", () => {
        para(e ? T(e.title) : r.result.terminalReason.replace(/_/g, " "), w - 26, "end-title", "end-title");
        if (e?.text) para(T(e.text), w - 26, "end-text", "end-text");
      }, { style: "end-reason", width: w, spacing: 4 });
    }
    const row: Btn[] = [];
    if (r.nextLabel) row.push({ id: "btn-next", text: T(r.nextLabel), style: "btn-primary", act: nextLevel });
    if (!app.meta?.rankedCup || !r.won) row.push({ id: "btn-retry", text: r.won ? T("Restart") : T("Try again"), style: r.nextLabel ? "btn" : "btn-primary", act: restartLevel });
    row.push({ id: "btn-quit", text: T("Quit to title"), style: "btn-danger", act: () => quitToTitle() });
    flow("results-btns", row, w);
  }, () => { app.openedFrame = frame().frame; /* the results stay until a choice is made */ });
}

