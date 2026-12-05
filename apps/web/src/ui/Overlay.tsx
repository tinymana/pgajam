import { useEffect, useRef, useState } from "react";
import type React from "react";
import type { Attributes } from "../game/career";
import { FACES, type Face, type Game, type HudState } from "../game/Game";
import { PATTERNS, PATTERN_COLUMNS } from "../game/locker";
import { PANEL_MENUS } from "../game/Game";
import { FAN_THUMBS } from "../game/fanpack";
import patternAtlasUrl from "../assets/patterns/atlas.jpg";
import titleArt from "../assets/title.jpg";
import lobbyQuick from "../assets/menu/quick.jpg";
import lobbyMystery from "../assets/menu/mystery.jpg";
import lobbyVault from "../assets/menu/vault.jpg";
import lobbyLocker from "../assets/menu/locker.jpg";
import lobbyBoard from "../assets/menu/board.jpg";
import lobbyPin from "../assets/menu/ctp.jpg";
import artParkland from "../assets/menu/parkland.jpg";
import artLinks from "../assets/menu/links.jpg";
import artDesert from "../assets/menu/desert.jpg";
import artCareer from "../assets/menu/career.jpg";
import artDuel from "../assets/menu/duel.jpg";
import artDaily from "../assets/menu/daily.jpg";
import artDrive from "../assets/menu/drive.jpg";
import artPutt from "../assets/menu/putt.jpg";
import portraitsUrl from "../assets/portraits.png";
import windArrow from "../assets/ui2/arrow.webp";
import gaugeBall from "../assets/ui2/gauge_ball.webp";
import gaugeBlank from "../assets/ui2/gauge_empty.webp";
import gaugeLit from "../assets/ui2/gauge_full.webp";
import ballSpin from "../assets/ui2/ball_spin.webp";
import clubDriver from "../assets/ui2/club_driver.webp";
import clubIron from "../assets/ui2/club_iron.webp";
import clubPutter from "../assets/ui2/club_putter.webp";
import clubWedge from "../assets/ui2/club_wedge.webp";
import fireBadge from "../assets/ui2/fire.webp";
import iceBadge from "../assets/ui2/ice.webp";
import steamyBadge from "../assets/ui2/steamy.webp";

const CLUB_PICTURES = { driver: clubDriver, iron: clubIron, wedge: clubWedge, putter: clubPutter };
import perfectStamp from "../assets/ui2/perfect.webp";
import whoopsStamp from "../assets/ui2/whoops.webp";
import { useStore } from "../game/store";

const toPar = (n: number): string => (n === 0 ? "E" : n > 0 ? `+${n}` : `${n}`);

const DOT_ROWS: { key: keyof Attributes; label: string; color: string }[] = [
  { key: "power", label: "POWER", color: "#ff3b30" },
  { key: "accuracy", label: "ACCURACY", color: "#ffd60a" },
  { key: "ballControl", label: "BALL CONTROL", color: "#34e05a" },
  { key: "recovery", label: "RECOVERY", color: "#32d7ff" },
  { key: "putting", label: "PUTTING", color: "#5b7bff" },
  { key: "consistency", label: "CONSISTENCY", color: "#ff4fd8" },
];

/** An earned trait shown as a row of dots: its level out of its top level, and what the next level needs. */
interface TraitRow {
  label: string;
  level: number;
  max: number;
  color: string;
  note: string;
}

function Dots({ attributes, traits = [] }: { attributes?: Attributes; traits?: TraitRow[] }) {
  return (
    <div className="dots">
      {traits.map((trait) => (
        <div className="dots__row" key={trait.label}>
          <span className="dots__label">{trait.label}</span>
          <span className="dots__track" aria-label={`${trait.label} level ${trait.level} of ${trait.max}`}>
            {Array.from({ length: trait.max }, (_, i) => (
              <i key={i} className={i < trait.level ? "dot dot--on" : "dot"} style={i < trait.level ? { background: trait.color } : undefined} />
            ))}
          </span>
          <span className="dots__note">{trait.note}</span>
        </div>
      ))}
      {attributes && DOT_ROWS.map(({ key, label, color }) => (
        <div className="dots__row" key={key}>
          <span className="dots__label">{label}</span>
          <span className="dots__track" aria-label={`${label} ${attributes[key]} of 10`}>
            {Array.from({ length: 10 }, (_, i) => (
              <i key={i} className={i < attributes[key] ? "dot dot--on" : "dot"} style={i < attributes[key] ? { background: color } : undefined} />
            ))}
          </span>
        </div>
      ))}
    </div>
  );
}

/**
 * The skill build on the player card: six skills from 1 to 10, points to spend, and what each
 * level gives. W/S pick a skill and A/D take a point off or put one on; the − and + buttons do the
 * same by touch.
 */
function Skills({ hud, game }: { hud: HudState; game: Game }) {
  const s = hud.skills;
  return (
    <div className="skills">
      <div className="skills__head">
        <b>SKILLS</b>
        <span className={s.free > 0 ? "skills__left skills__left--on" : "skills__left"}>
          {s.free > 0 ? `${s.free} FREE POINT${s.free === 1 ? "" : "S"}` : `${hud.rep.toLocaleString()} REP TO SPEND`}
        </span>
        <small>{s.free > 0 ? "PUT THEM ON ANY SKILL" : "EACH LEVEL COSTS MORE · TAKE BACK BEFORE YOU LEAVE"}</small>
      </div>
      {s.rows.map((row, i) => {
        const color = DOT_ROWS.find((d) => d.key === row.id)?.color ?? "#fff";
        return (
          <div className={i === s.index ? "skills__row skills__row--on" : "skills__row"} key={row.id}>
            <span className="skills__label">{row.label}</span>
            <button
              type="button"
              className="skills__step"
              aria-label={`Take a point off ${row.label}`}
              disabled={!row.canTakeBack}
              onPointerDown={(event) => {
                event.stopPropagation();
                game.skillAdjust(i, -1);
              }}
            >
              −
            </button>
            <span className="dots__track" aria-label={`${row.label} ${row.level} of 10`}>
              {Array.from({ length: 10 }, (_, k) => (
                <i key={k} className={k < row.level ? "dot dot--on" : "dot"} style={k < row.level ? { background: color } : undefined} />
              ))}
            </span>
            <button
              type="button"
              className="skills__step"
              aria-label={`Put a point on ${row.label}`}
              disabled={row.price === null || hud.rep < row.price}
              onPointerDown={(event) => {
                event.stopPropagation();
                game.skillAdjust(i, 1);
              }}
            >
              +
            </button>
            <span className={row.price === null ? "skills__price skills__price--max" : row.price === 0 ? "skills__price skills__price--free" : hud.rep < row.price ? "skills__price skills__price--short" : "skills__price"}>
              {row.price === null ? "MAX" : row.price === 0 ? "FREE" : row.price.toLocaleString()}
            </span>
            <span className="skills__note">{row.note}</span>
          </div>
        );
      })}
    </div>
  );
}

/** The ratings worked out from how the golfer has played. They name the golfer; they do not change the ball. */
function Form({ attributes }: { attributes: Attributes }) {
  return (
    <div className="form">
      <small>FORM · FROM HOW YOU PLAY</small>
      {DOT_ROWS.map(({ key, label, color }) => (
        <span className="form__chip" key={key}>
          <i style={{ background: color }} />
          {label} <b>{attributes[key]}</b>
        </span>
      ))}
    </div>
  );
}

/** The golfer's portrait, cut from the atlas; `small` is the in-round HUD size. */
function Portrait({ face, small = false }: { face: Face; small?: boolean }) {
  const i = FACES.indexOf(face);
  const position = `${((i % 4) / 3) * 100}% ${(Math.floor(i / 4) / 2) * 100}%`;
  return (
    <div className={`portrait${small ? " portrait--small" : ""} portrait--${face}`} aria-hidden="true">
      <div className="portrait__burst" />
      <div className="portrait__face" style={{ backgroundImage: `url(${portraitsUrl})`, backgroundPosition: position }} />
    </div>
  );
}


// Fetched as soon as the page opens, so the title screen is drawn whole the moment loading ends.
if (typeof Image !== "undefined") new Image().src = titleArt;

function Title({ game }: { game: Game }) {
  // The start screen is the art alone; "press start" is painted into it. Any key or tap goes in.
  return (
    <button type="button" className="title title--start" aria-label="Press start to enter" onPointerDown={() => game.start()}>
      <div className="title__art" style={{ backgroundImage: `url(${titleArt})` }}>
        {/* A glow that pulses over the painted "press start" button. */}
        <div className="title__press title__press--start" />
      </div>
    </button>
  );
}

/** The course screen: a photograph of the generated course, its vital statistics, and the ways to play it. */
function CourseScreen({ hud, game }: { hud: HudState; game: Game }) {
  const menu = hud.menu;
  if (!menu) return null;
  const facts = menu.subtitle.split(" · ");
  const plays = menu.items.slice(0, -1);
  const back = menu.items.length - 1;
  return (
    <div className="screen screen--menu">
      <div className="course">
        <div className="course__photo" style={menu.image ? { backgroundImage: `url(${menu.image})` } : undefined}>
          {!menu.image && <div className="course__developing blink">SURVEYING THE COURSE</div>}
          <div className="course__title">
            <h1 className="headline">{menu.title}</h1>
            <div className="course__facts">
              {facts.map((fact) => (
                <span key={fact}>{fact}</span>
              ))}
            </div>
          </div>
        </div>
        <div className="course__plays">
          {plays.map((item, i) => (
            <button key={item.label} type="button" className={`course__play${menu.index === i ? " course__play--on" : ""}${i === 0 ? " course__play--lead" : ""}`} onPointerDown={() => game.menuActivate(i)}>
              <span className="course__go">PLAY ▶</span>
              <span className="course__label">{item.label}</span>
              {item.detail && <span className="course__detail">{item.detail}</span>}
            </button>
          ))}
          <button type="button" className={`course__play course__play--back${menu.index === back ? " course__play--on" : ""}`} onPointerDown={() => game.menuActivate(back)}>
            <span className="course__label">◀ BACK</span>
          </button>
        </div>
      </div>
      <div className="smallprint">W / S TO MOVE · ENTER TO PLAY · ESC TO GO BACK</div>
    </div>
  );
}

/** The pictures the panel menus use, by the name a menu item gives. */
const PANEL_ART: Record<string, string> = { quick: lobbyQuick, mystery: lobbyMystery, vault: lobbyVault, locker: lobbyLocker, board: lobbyBoard, ctp: lobbyPin, parkland: artParkland, links: artLinks, desert: artDesert, career: artCareer, duel: artDuel, daily: artDaily, drive: artDrive, putt: artPutt };
/** The most panels shown at once; a longer menu slides along as the focus moves. */
const PANEL_MAX = 7;

/**
 * Mouse hover picks a menu item, but only when the mouse itself moves. When the menu reflows under
 * a still pointer (a panel opening wider, a long menu scrolling) the browser reports the pointer
 * over a different item; treating that as a choice made the menus flicker between items.
 */
const hoverGate = { x: -1, y: -1 };
function hoverPoint(event: React.PointerEvent, game: Game, index: number): void {
  if (event.pointerType !== "mouse") return;
  if (Math.hypot(event.clientX - hoverGate.x, event.clientY - hoverGate.y) < 4) return;
  hoverGate.x = event.clientX;
  hoverGate.y = event.clientY;
  game.menuPoint(index);
}

/**
 * A panel menu (the lobby, the Course Portal, the Course Vault): tall panels standing side by
 * side, each a picture of where it leads. The one in focus opens wide and says what it is; the
 * rest stand narrow with their names running up them. The last menu item (BACK) is a small
 * button underneath.
 */
function PanelMenu({ hud, game }: { hud: HudState; game: Game }) {
  const windowStart = useRef<{ id: string; first: number }>({ id: "", first: 0 });
  const menu = hud.menu;
  if (!menu) return null;
  const back = menu.items.length - 1;
  // A long menu shows a window of panels that keeps the focus in view. The window only moves when
  // the focus would leave it, so pointing at a panel never slides another one under the mouse.
  const focus = Math.min(menu.index, back - 1);
  let first = windowStart.current.id === menu.id ? windowStart.current.first : focus - Math.floor(PANEL_MAX / 2);
  if (focus < first) first = focus;
  else if (focus >= first + PANEL_MAX) first = focus - PANEL_MAX + 1;
  first = Math.max(0, Math.min(Math.max(0, back - PANEL_MAX), first));
  windowStart.current = { id: menu.id, first };
  const all = menu.items.slice(0, back).map((item, i) => ({ item, i }));
  const shown = all.filter(({ item }) => !item.small).slice(first, first + PANEL_MAX);
  const small = all.filter(({ item }) => item.small);
  return (
    <div className="screen screen--menu lobby">
      <h1 className="headline">{menu.title}</h1>
      <div className="menu__subtitle">{menu.subtitle}</div>
      <div className="lobby__row">
        {first > 0 && <span className="lobby__more">◀</span>}
        {shown.map(({ item, i }) => (
          <button
            key={`${item.label}-${i}`}
            type="button"
            className={`lobby__panel${menu.index === i ? " lobby__panel--on" : ""}`}
            onPointerMove={(event) => hoverPoint(event, game, i)}
            onPointerDown={() => game.menuActivate(i)}
          >
            <span className="lobby__art" style={{ backgroundImage: `url(${PANEL_ART[item.art ?? ""] ?? lobbyMystery})` }} />
            {item.badge !== undefined && <span className="lobby__badge">{item.badge}</span>}
            <span className="lobby__name">{item.label}</span>
            <span className="lobby__open">
              <span className="lobby__title">{item.label}</span>
              {item.detail && <span className="lobby__detail">{item.detail}</span>}
              {item.about && <span className="lobby__about">{item.about}</span>}
              <span className="lobby__go">ENTER ▶</span>
            </span>
          </button>
        ))}
        {first + PANEL_MAX < back && <span className="lobby__more">▶</span>}
      </div>
      <div className="lobby__foot">
        <button type="button" className={`lobby__back${menu.index === back ? " lobby__back--on" : ""}`} onPointerMove={(event) => hoverPoint(event, game, back)} onPointerDown={() => game.menuActivate(back)}>
          ◀ {menu.items[back]?.label}
        </button>
        {small.map(({ item, i }) => (
          <button key={item.label} type="button" className={`lobby__back${menu.index === i ? " lobby__back--on" : ""}`} onPointerMove={(event) => hoverPoint(event, game, i)} onPointerDown={() => game.menuActivate(i)}>
            ⚙ {item.label}
          </button>
        ))}
      </div>
      <div className="smallprint">A / D TO MOVE · ENTER TO CHOOSE · ESC TO GO BACK</div>
    </div>
  );
}

/**
 * A card menu (multiplayer, closest to the pin): the first item is the thing to do, as a big gold
 * button; the rows under it are people, with their pictures; the last item is BACK.
 */
function CardMenu({ hud, game }: { hud: HudState; game: Game }) {
  const menu = hud.menu;
  if (!menu) return null;
  const back = menu.items.length - 1;
  const lead = menu.items[0];
  return (
    <div className="screen screen--menu board">
      <h1 className="headline">{menu.title}</h1>
      <div className="menu__subtitle">{menu.subtitle}</div>
      <div className="board__panel">
        {lead && (
          <button type="button" className={`board__lead${menu.index === 0 ? " board__lead--on" : ""}`} onPointerMove={(event) => hoverPoint(event, game, 0)} onPointerDown={() => game.menuActivate(0)}>
            <span className="board__leadname">{lead.label} ▶</span>
            {lead.detail && <span className="board__leadnote">{lead.detail}</span>}
          </button>
        )}
        {menu.items.slice(1, back).map((item, n) => {
          const i = n + 1;
          const rank = /^[0-9]+$/.test(item.chip ?? "");
          return (
            <button
              key={`${item.label}-${i}`}
              type="button"
              className={`board__row board__row--card${rank && n < 3 ? ` board__row--${n + 1}` : ""}${item.who === hud.account ? " board__row--you" : ""}${menu.index === i ? " board__row--on" : ""}`}
              onPointerMove={(event) => hoverPoint(event, game, i)}
              onPointerDown={() => game.menuActivate(i)}
            >
              {rank ? <span className="board__rank">{item.chip}</span> : <span className={`board__chip board__chip--${item.tone ?? "plain"}`}>{item.chip}</span>}
              <Avatar tag={item.who ?? "?"} photo={item.photo ?? null} />
              <span className="board__tag">
                {rank ? item.who : item.label.replace(/^▶ /, "")}
                {item.who === hud.account && <em>YOU</em>}
              </span>
              <span className="board__strokes">{rank ? "" : item.detail}</span>
              <span className="board__score board__score--wide">{rank || item.chip === "LAST WEEK" ? item.score : ""}</span>
            </button>
          );
        })}
      </div>
      <button type="button" className={`lobby__back board__back${menu.index === back ? " lobby__back--on" : ""}`} onPointerMove={(event) => hoverPoint(event, game, back)} onPointerDown={() => game.menuActivate(back)}>
        ◀ BACK
      </button>
      <div className="smallprint">W / S TO MOVE · ENTER TO CHOOSE · ESC TO GO BACK</div>
    </div>
  );
}

/** The first-time setup's golfer pick: a portrait for each (the last item is BACK). */
function PortraitMenu({ hud, game }: { hud: HudState; game: Game }) {
  const menu = hud.menu!;
  const back = menu.items.length - 1;
  return (
    <div className="screen screen--menu">
      <h1 className="headline">{menu.title}</h1>
      <div className="menu__subtitle">{menu.subtitle}</div>
      <div className="portraits">
        {menu.items.slice(0, back).map((item, i) => (
          <button key={item.label} type="button" className={`portrait${menu.index === i ? " portrait--on" : ""}`} onPointerMove={(event) => hoverPoint(event, game, i)} onPointerDown={() => game.menuActivate(i)}>
            {item.photo && <img src={item.photo} alt="" draggable={false} />}
            <span>{item.label}</span>
          </button>
        ))}
      </div>
      <button type="button" className={`lobby__back board__back${menu.index === back ? " lobby__back--on" : ""}`} onPointerMove={(event) => hoverPoint(event, game, back)} onPointerDown={() => game.menuActivate(back)}>
        ◀ BACK
      </button>
      <div className="smallprint">W / S TO MOVE · ENTER TO CHOOSE · ESC TO GO BACK</div>
    </div>
  );
}

function Menu({ hud, game }: { hud: HudState; game: Game }) {
  const menu = hud.menu;
  if (!menu) return null;
  if (menu.id === "course") return <CourseScreen hud={hud} game={game} />;
  if (PANEL_MENUS.has(menu.id)) return <PanelMenu hud={hud} game={game} />;
  if (menu.id === "duels" || menu.id === "pin" || menu.id === "dailyBoard" || menu.id === "teeTime") return <CardMenu hud={hud} game={game} />;
  if (menu.id === "setupBody") return <PortraitMenu hud={hud} game={game} />;
  if (menu.id === "board") return <BoardScreen hud={hud} game={game} />;
  return (
    <div className="screen screen--menu">
      <h1 className="headline">{menu.title}</h1>
      <div className="menu__subtitle">{menu.subtitle}</div>
      <div className={`menu${menu.items.length > 7 ? " menu--long" : ""}`}>
        {menu.items.map((item, i) => (
          <button key={`${i}-${item.label}`} type="button" className={`menu__item${menu.index === i ? " menu__item--on" : ""}`} onPointerDown={() => game.menuActivate(i)}>
            <span className="menu__label">{item.label}</span>
            {item.detail && <span className="menu__detail">{item.detail}</span>}
          </button>
        ))}
      </div>
      <div className="smallprint">W / S TO MOVE · ENTER TO CHOOSE · ESC TO GO BACK</div>
    </div>
  );
}

const PATTERN_ROWS = Math.ceil(PATTERNS.length / PATTERN_COLUMNS);
/** A small picture of each studio model, by its key. */
const GEAR_THUMBS: Record<string, string> = {
  ...import.meta.glob<string>("../assets/gear/thumb/*.jpg", { eager: true, import: "default" }),
  ...FAN_THUMBS,
};
const gearThumb = (key: string): string => GEAR_THUMBS[`../assets/gear/thumb/${key}.jpg`] ?? GEAR_THUMBS[`../assets/fanpack/thumb/${key}.jpg`] ?? "";

function LockerRoom({ hud, game }: { hud: HudState; game: Game }) {
  const locker = hud.locker;
  if (!locker) return null;
  const item = locker.items[locker.index];
  return (
    <div
      className="locker"
      ref={(node) => {
        // The item in focus and the section in focus are both kept in view (the sections are one scrolling row on a phone).
        node?.querySelector(".tile--on")?.scrollIntoView({ block: "nearest" });
        node?.querySelector(".locker__tab--on")?.scrollIntoView({ block: "nearest", inline: "nearest" });
      }}
    >
      <div className="locker__head">
        <h1 className="locker__title">PRO SHOP</h1>
        <div className="locker__rep">
          <b>{locker.rep.toLocaleString()}</b> REP
        </div>
      </div>
      <div className="locker__tabs" role="tablist">
        {locker.slots.map((slot) => (
          <button key={slot.id} type="button" role="tab" aria-selected={slot.id === locker.slot} className={`locker__tab${slot.id === locker.slot ? " locker__tab--on" : ""}${slot.id === "drop" ? " locker__tab--drop" : ""}`} onClick={() => game.lockerPick(slot.id)}>
            {slot.label}
          </button>
        ))}
      </div>
      {locker.slot === "patterns" && (
        <div className="locker__drop">
          <span>PATTERN SHOP</span>
          <b>BUY ONCE, WEAR IT SIX WAYS</b>
          <i>SHIRT · LONG SLEEVE · SHORTS · TROUSERS · GLOVE · BALL</i>
        </div>
      )}
      {locker.drop && (
        <div className="locker__drop">
          <span>DROP SUNDAY</span>
          <b>{locker.drop.name}</b>
          <i>GONE IN {locker.drop.left}</i>
        </div>
      )}
      <div className="locker__grid">
        {locker.items.map((entry, i) => (
          <button key={entry.id} type="button" className={`tile${i === locker.index ? " tile--on" : ""}${entry.owned ? "" : " tile--locked"}${entry.rarity ? ` tile--${entry.rarity}` : ""}`} onClick={() => game.lockerTap(i)}>
<span className="tile__bg" style={
                entry.gear !== null && entry.tile === null ? { backgroundImage: `url(${gearThumb(entry.gear)})`, backgroundSize: "cover", backgroundPosition: "center" } : entry.tile !== null
                  ? { backgroundImage: `url(${patternAtlasUrl})`, backgroundSize: `${PATTERN_COLUMNS * 100}% ${PATTERN_ROWS * 100}%`, backgroundPosition: `${((entry.tile % PATTERN_COLUMNS) / (PATTERN_COLUMNS - 1)) * 100}% ${(Math.floor(entry.tile / PATTERN_COLUMNS) / (PATTERN_ROWS - 1)) * 100}%` }
                  : { background: entry.swatch.length > 1 ? `linear-gradient(135deg, ${entry.swatch.map((c, n) => `${c} ${(n * 100) / entry.swatch.length}% ${((n + 1) * 100) / entry.swatch.length}%`).join(", ")})` : entry.swatch[0] }
              } />
            <span
              className="tile__swatch"
              style={
                entry.gear !== null && entry.tile === null ? { backgroundImage: `url(${gearThumb(entry.gear)})`, backgroundSize: "cover", backgroundPosition: "center" } : entry.tile !== null
                  ? { backgroundImage: `url(${patternAtlasUrl})`, backgroundSize: `${PATTERN_COLUMNS * 100}% ${PATTERN_ROWS * 100}%`, backgroundPosition: `${((entry.tile % PATTERN_COLUMNS) / (PATTERN_COLUMNS - 1)) * 100}% ${(Math.floor(entry.tile / PATTERN_COLUMNS) / (PATTERN_ROWS - 1)) * 100}%` }
                  : { background: entry.swatch.length > 1 ? `linear-gradient(135deg, ${entry.swatch.map((c, n) => `${c} ${(n * 100) / entry.swatch.length}% ${((n + 1) * 100) / entry.swatch.length}%`).join(", ")})` : entry.swatch[0] }
              }
            />
            {entry.rarity && (
              <span className="tile__rarity">
                {entry.rarity.toUpperCase()}
                {entry.kind ? ` · ${entry.kind}` : ""}
              </span>
            )}
            <span className="tile__name">{entry.name}</span>
            <span className="tile__tag">{entry.equipped ? "WEARING" : entry.owned ? "OWNED" : `${entry.price.toLocaleString()} REP`}</span>
          </button>
        ))}
      </div>
      {locker.wheel && (
        <label className="locker__wheel">
          PICK YOUR COLOUR
          <input type="color" value={locker.wheel} onChange={(event) => game.lockerWheel(event.target.value)} />
        </label>
      )}
      <div className="locker__foot">
        <button type="button" className="locker__back" onPointerDown={() => game.lockerClose()}>
          BACK
        </button>
        <button type="button" className={`locker__act${locker.canAct ? "" : " locker__act--off"}`} onPointerDown={() => game.lockerAct()}>
          {item ? locker.action : ""}
        </button>
      </div>
      <div className="locker__keys locker__keys--keys">A / D SECTION · W / S ITEM · ENTER TO BUY OR WEAR · ESC BACK</div>
      <div className="locker__keys locker__keys--touch">TAP TO TRY ON · TAP AGAIN TO WEAR · SWIPE THE GOLFER FOR THE NEXT SECTION</div>
    </div>
  );
}

function Generating({ hud }: { hud: HudState }) {
  return (
    <div className="screen screen--menu">
      <h1 className="headline">BUILDING YOUR COURSE</h1>
      <div className="menu__subtitle blink">{hud.generating}</div>
      <div className="smallprint">EVERY HOLE IS ROUTED, SHAPED AND TEST-PLAYED BEFORE YOU SEE IT</div>
    </div>
  );
}

/** An on-screen pad for the initials and the PIN, so they can be entered by touch as well as from a keyboard. */
function Keypad({ game, keys, wide }: { game: Game; keys: string[]; wide?: boolean }) {
  return (
    <div className={`keypad${wide ? " keypad--letters" : ""}`}>
      {keys.map((key) => (
        <button key={key} type="button" className={`keypad__key${key.length > 1 ? " keypad__key--wide" : ""}`} onPointerDown={() => game.keypad(key === "⌫" ? "Backspace" : key === "OK" ? "Enter" : key)}>
          {key}
        </button>
      ))}
    </div>
  );
}
const LETTER_KEYS = [..."ABCDEFGHIJKLMNOPQRSTUVWXYZ", "⌫", "OK"];
const NUMBER_KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "⌫", "0", "OK"];

function Initials({ hud, game }: { hud: HudState; game: Game }) {
  // Three slots, as on an arcade cabinet; a longer name grows more.
  const slots = Array.from({ length: Math.max(3, Math.min(8, hud.initials.length + 1)) }, (_, i) => hud.initials[i] ?? "");
  return (
    <div className="screen screen--panel">
      <h1 className="headline">ENTER YOUR INITIALS</h1>
      <div className={`initials${slots.length > 3 ? " initials--long" : ""}`}>
        {slots.map((letter, i) => (
          <span key={i} className={`initials__slot${i === hud.initials.length ? " initials__slot--cursor" : ""}`}>
            {letter || "_"}
          </span>
        ))}
      </div>
      <Keypad game={game} keys={LETTER_KEYS} wide />
      <div className="smallprint">THREE LETTERS, OR A NAME UP TO EIGHT · OK TO CONFIRM</div>
    </div>
  );
}

/** Who to send the last round to: a friend's three-letter tag. */
function Rival({ hud, game }: { hud: HudState; game: Game }) {
  const rival = hud.rival;
  if (!rival) return null;
  if (rival.code)
    return (
      <div className="screen screen--panel">
        <h1 className="headline">JOIN A TEE TIME</h1>
        <div className="menu__subtitle">{rival.round}</div>
        <div className="initials">
          {[0, 1, 2, 3].map((i) => (
            <span key={i} className={`initials__slot${i === rival.tag.length && !rival.busy ? " initials__slot--cursor" : ""}`}>
              {rival.tag[i] ?? "_"}
            </span>
          ))}
        </div>
        <Keypad game={game} keys={NUMBER_KEYS} />
        <div className={`smallprint${rival.message ? " smallprint--loud" : ""}`}>{rival.message || "THE CODE YOUR FRIEND SENT · ⌫ ON EMPTY GOES BACK"}</div>
      </div>
    );
  return (
    <div className="screen screen--panel">
      <h1 className="headline">CHALLENGE WHO?</h1>
      <div className="menu__subtitle">{rival.round}</div>
      <div className={`initials${rival.tag.length >= 3 ? " initials--long" : ""}`}>
        {Array.from({ length: Math.max(3, Math.min(8, rival.tag.length + 1)) }, (_, i) => i).map((i) => (
          <span key={i} className={`initials__slot${i === rival.tag.length && !rival.busy ? " initials__slot--cursor" : ""}`}>
            {rival.tag[i] ?? "_"}
          </span>
        ))}
      </div>
      <Keypad game={game} keys={LETTER_KEYS} wide />
      <div className={`smallprint${rival.message ? " smallprint--loud" : ""}`}>{rival.message || "YOUR FRIEND'S INITIALS OR NAME · OK TO SEND · ⌫ ON EMPTY GOES BACK"}</div>
    </div>
  );
}

/** The challenge being played: who set the target and what it is. Sits under the scoreboard. */
function DuelTag({ hud }: { hud: HudState }) {
  const duel = hud.duel;
  if (!duel || duel.result !== null) return null;
  return (
    <div className="dueltag">
      VS {duel.rival} · BEAT {duel.rivalStrokes} STROKES ({toPar(duel.rivalToPar)})
    </div>
  );
}

function Pin({ hud, game }: { hud: HudState; game: Game }) {
  const pin = hud.pin;
  if (!pin) return null;
  return (
    <div className="screen screen--panel">
      <h1 className="headline">{pin.title}</h1>
      <div className="initials">
        {[0, 1, 2, 3].map((i) => (
          <span key={i} className={`initials__slot${i === pin.digits && !pin.busy ? " initials__slot--cursor" : ""}`}>
            {i < pin.digits ? "●" : "_"}
          </span>
        ))}
      </div>
      <Keypad game={game} keys={NUMBER_KEYS} />
      <div className={`smallprint${pin.message ? " smallprint--loud" : ""}`}>{pin.message || "FOUR NUMBERS · NEW INITIALS? THIS BECOMES YOUR PIN · ⌫ ON AN EMPTY PIN GOES BACK"}</div>
    </div>
  );
}

/** Reads a picture the player chose, crops it square from the middle and shrinks it to a small JPEG. */
function squarePhoto(file: File, done: (photo: string) => void): void {
  const url = URL.createObjectURL(file);
  const image = new Image();
  image.onload = () => {
    const side = Math.min(image.naturalWidth, image.naturalHeight);
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 256;
    const context = canvas.getContext("2d");
    if (context && side > 0) {
      context.drawImage(image, (image.naturalWidth - side) / 2, (image.naturalHeight - side) / 2, side, side, 0, 0, 256, 256);
      done(canvas.toDataURL("image/jpeg", 0.85));
    }
    URL.revokeObjectURL(url);
  };
  image.onerror = () => URL.revokeObjectURL(url);
  image.src = url;
}

function Card({ hud, game }: { hud: HudState; game: Game }) {
  const c = hud.career;
  const share = (part: number, whole: number): string => (whole > 0 ? `${Math.round((part / whole) * 100)}%` : "—");
  const stats: [string, string][] = [
    ["ROUNDS", String(c.rounds)],
    ["BEST ROUND", c.bestRoundToPar === null ? "—" : toPar(c.bestRoundToPar)],
    ["HOLES IN ONE", String(c.holesInOne)],
    ["ALBATROSSES", String(c.albatrosses)],
    ["EAGLES", String(c.eagles)],
    ["BIRDIES", String(c.birdies)],
    ["PARS", String(c.pars)],
    ["BOGEYS", String(c.bogeys)],
    ["DOUBLES +", String(c.doubles)],
    ["GREENS IN REG", share(c.greensInRegulation, c.holes)],
    ["FAIRWAYS", share(c.fairwaysHit, c.fairwayChances)],
    ["PUTTS / HOLE", c.holes > 0 ? (c.putts / c.holes).toFixed(1) : "—"],
    ["LONG DRIVE", c.longestDrive ? `${c.longestDrive} YDS` : "—"],
    ["LONG PUTT", c.longestPutt ? `${c.longestPutt} FT` : "—"],
    ["REP TO SPEND", hud.rep.toLocaleString()],
    ["REP EARNED", hud.repEarned.toLocaleString()],
  ];
  return (
    <div className="screen screen--panel">
      <div className="career">
        <div className="career__who">
          {hud.photo ? <img className="career__photo" src={hud.photo} alt="" /> : <Portrait face={c.rounds === 0 ? "wink" : "smug"} />}
          <div className="career__name">{hud.initials}</div>
          <div className="career__nick">{hud.nickname}</div>
          {hud.buff && <div className="career__buff">{hud.buff}</div>}
          <label className="career__upload">
            {hud.photo ? "CHANGE PHOTO" : "ADD YOUR PHOTO"}
            <input
              type="file"
              accept="image/*"
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) squarePhoto(file, (photo) => game.setPhoto(photo));
                event.target.value = "";
              }}
            />
          </label>
          {hud.photo && (
            <button type="button" className="career__remove" onPointerDown={() => game.setPhoto(null)}>
              REMOVE
            </button>
          )}
        </div>
        <div className="career__body">
          <div className="career__index">
            <small>HANDICAP INDEX</small>
            <b>{hud.handicap}</b>
            {hud.handicap === "—" && <i>PLAY {Math.max(1, 3 - c.rounds)} MORE ROUND{3 - c.rounds === 1 ? "" : "S"} TO GET ONE</i>}
          </div>
          <Skills hud={hud} game={game} />
          <Dots
            traits={[
              { label: "TOUCH", level: hud.touch.level, max: hud.touch.max, color: "#ffffff", note: hud.touch.next === null ? "MAXED OUT" : `${hud.touch.have} / ${hud.touch.next} PERFECT SWINGS` },
              { label: "VISION", level: hud.vision.level, max: hud.vision.max, color: "#ffcf1f", note: hud.vision.next === null ? "MAXED OUT" : `${hud.vision.have} / ${hud.vision.next} HOLES PLAYED` },
            ]}
          />
          <Form attributes={hud.attributes} />
          <div className="career__stats">
            {stats.map(([label, value]) => (
              <div key={label} className="career__stat">
                <b>{value}</b>
                <small>{label}</small>
              </div>
            ))}
          </div>
        </div>
      </div>
      <button type="button" className="career__go" onPointerDown={() => game.cardContinue()}>
        CONTINUE ▶
      </button>
    </div>
  );
}

/** A golfer's picture in a circle, or their initials on a colour of their own when they have none. */
function Avatar({ tag, photo }: { tag: string; photo: string | null }) {
  if (photo) return <img className="avatar" src={photo} alt="" />;
  let hash = 0;
  for (const letter of tag) hash = (hash * 31 + letter.charCodeAt(0)) % 360;
  return (
    <span className="avatar avatar--plain" style={{ background: `linear-gradient(135deg, hsl(${hash} 70% 52%), hsl(${(hash + 40) % 360} 75% 34%))` }}>
      {tag.slice(0, 2)}
    </span>
  );
}

/**
 * The leaderboard screen. It is driven as a menu (the first item switches between this week and
 * all time, the last goes back, the rows between are the golfers), but drawn as a board.
 */
function BoardScreen({ hud, game }: { hud: HudState; game: Game }) {
  const menu = hud.menu;
  if (!menu) return null;
  const leaders = hud.leaders;
  const rows = leaders?.rows ?? [];
  const back = menu.items.length - 1;
  return (
    <div className="screen screen--menu board">
      <h1 className="headline">LEADERBOARD</h1>
      <div className="menu__subtitle">{(leaders?.name ?? "").toUpperCase()} · {menu.subtitle}</div>
      <div className="board__panel">
        <button type="button" className={`board__tabs${menu.index === 0 ? " board__tabs--on" : ""}`} onPointerDown={() => game.menuActivate(0)}>
          <span className={leaders?.week ? "board__tab board__tab--on" : "board__tab"}>THIS WEEK</span>
          <span className={leaders && !leaders.week ? "board__tab board__tab--on" : "board__tab"}>ALL TIME</span>
        </button>
        {rows.length === 0 && <div className="board__empty">{!leaders ? "NO SERVER HERE" : leaders.offline ? "CAN'T REACH THE SERVER" : leaders.rows === null ? "LOADING" : "NOBODY YET · BE THE FIRST"}</div>}
        {rows.map((row, n) => (
          <div key={row.tag} className={`board__row${n < 3 ? ` board__row--${n + 1}` : ""}${row.tag === hud.account ? " board__row--you" : ""}${menu.index === n + 1 ? " board__row--on" : ""}`} onPointerMove={(event) => hoverPoint(event, game, n + 1)}>
            <span className="board__rank">{n + 1}</span>
            <Avatar tag={row.tag} photo={row.photo} />
            <span className="board__tag">
              {row.tag}
              {row.tag === hud.account && <em>YOU</em>}
            </span>
            <span className="board__strokes">{row.strokes} STROKES</span>
            <span className={`board__score${row.toPar < 0 ? " board__score--under" : row.toPar > 0 ? " board__score--over" : ""}`}>{toPar(row.toPar)}</span>
          </div>
        ))}
      </div>
      <button type="button" className={`lobby__back board__back${menu.index === back ? " lobby__back--on" : ""}`} onPointerMove={(event) => hoverPoint(event, game, back)} onPointerDown={() => game.menuActivate(back)}>
        ◀ BACK
      </button>
      <div className="smallprint">W / S TO MOVE · ENTER ON THE TOP ROW SWITCHES WEEK AND ALL TIME · ESC TO GO BACK</div>
    </div>
  );
}

/** The online board for the course just played, on the final screen. Nothing when there is no server. */
function Leaderboard({ hud }: { hud: HudState }) {
  const leaders = hud.leaders;
  if (!leaders) return null;
  return (
    <div className="leaders">
      <div className="leaders__title">LEADERBOARD · {leaders.week ? "THIS WEEK" : "ALL TIME"}</div>
      {leaders.rows === null ? (
        <div className="leaders__note">{leaders.offline ? "CAN'T REACH THE SERVER" : "LOADING"}</div>
      ) : leaders.rows.length === 0 ? (
        <div className="leaders__note">NOBODY YET</div>
      ) : (
        leaders.rows.slice(0, 8).map((row, n) => (
          <div key={row.tag} className={`leaders__row${row.tag === hud.account ? " leaders__row--you" : ""}`}>
            <span>{n + 1}</span>
            <span className="leaders__who">
              <Avatar tag={row.tag} photo={row.tag === hud.account && hud.photo ? hud.photo : row.photo} />
              {row.tag}
            </span>
            <span>{toPar(row.toPar)}</span>
            <span>{row.strokes}</span>
          </div>
        ))
      )}
      {!hud.account && <div className="leaders__note">SIGN IN WITH A PIN TO GET ON IT</div>}
    </div>
  );
}

/** How the round went, in words: "2 BIRDIES · 1 PAR · 1 BOGEY". */
function roundLine(hud: HudState): string {
  const counts = new Map<string, number>();
  hud.scores.forEach((score, i) => {
    if (score === null || score === undefined) return;
    const d = score - (hud.pars[i] ?? 0);
    const name = score === 1 ? "ACE" : d <= -2 ? "EAGLE" : d === -1 ? "BIRDIE" : d === 0 ? "PAR" : d === 1 ? "BOGEY" : "DOUBLE+";
    counts.set(name, (counts.get(name) ?? 0) + 1);
  });
  const plural = (name: string, n: number): string => (n === 1 || name === "DOUBLE+" ? name : name === "BOGEY" ? "BOGEYS" : `${name}S`);
  return ["ACE", "EAGLE", "BIRDIE", "PAR", "BOGEY", "DOUBLE+"]
    .filter((name) => counts.has(name))
    .map((name) => `${counts.get(name)} ${plural(name, counts.get(name)!)}`)
    .join(" · ");
}

/**
 * The final screen: one results panel. The score up top, centred, the card across the middle,
 * then the board, with Press Start under it all.
 */
function Summary({ hud }: { hud: HudState }) {
  const strokes = hud.scores.reduce<number>((a, s) => a + (s ?? 0), 0);
  const par = hud.pars.reduce((a, b) => a + b, 0);
  return (
    <div className="screen screen--panel">
      <div className="results">
        <div className="results__head">
          <span className="results__kicker">FINAL</span>
          <span className="results__course">{hud.courseName.toUpperCase()}</span>
        </div>
        <div className="results__hero">
          <div className={`bigscore ${hud.totalToPar < 0 ? "bigscore--good" : hud.totalToPar > 0 ? "bigscore--bad" : ""}`}>{toPar(hud.totalToPar)}</div>
          <div className="results__line">
            <b>
              {strokes} STROKES · PAR {par}
            </b>
            <span>{roundLine(hud)}</span>
          </div>
          {hud.duel?.result && (
            <div className={`duelresult duelresult--${hud.duel.result}`}>
              <div className="duelresult__title">{hud.duel.result === "won" ? "YOU WIN" : hud.duel.result === "lost" ? "YOU LOSE" : "ALL SQUARE"}</div>
              <div className="duelresult__line">
                YOU {toPar(hud.totalToPar)} · {hud.duel.rival} {toPar(hud.duel.rivalToPar)}
              </div>
            </div>
          )}
        </div>
        <table className={`scorecard${hud.pars.length > 3 ? " scorecard--long" : ""}`}>
          <tbody>
            <tr>
              <th>HOLE</th>
              {hud.pars.map((_, i) => (
                <td key={i}>{i + 1}</td>
              ))}
              <td className="scorecard__total">TOT</td>
            </tr>
            <tr>
              <th>PAR</th>
              {hud.pars.map((p, i) => (
                <td key={i}>{p}</td>
              ))}
              <td className="scorecard__total">{par}</td>
            </tr>
            <tr className="scorecard__you">
              <th>{hud.initials}</th>
              {hud.scores.map((s, i) => {
                const d = (s ?? 0) - (hud.pars[i] ?? 0);
                return (
                  <td key={i} className={d < 0 ? "under" : d > 0 ? "over" : ""}>
                    {s ?? "-"}
                  </td>
                );
              })}
              <td className="scorecard__total">{strokes}</td>
            </tr>
          </tbody>
        </table>
        <div className="results__lower">
          <Leaderboard hud={hud} />
        </div>
      </div>
      <div className="blink start">PRESS START</div>
    </div>
  );
}

function Momentum({ hud }: { hud: HudState }) {
  // Cold comes first: two holes over par in a row. It stays up until a par or better thaws it.
  if (hud.iceCold && hud.momentum === "none")
    return (
      <div className="fire-badge fire-badge--ice">
        <img src={iceBadge} alt="Ice cold" />
        <div className="fire-badge__note">MAKE PAR TO THAW</div>
      </div>
    );
  if (hud.momentum === "fire")
    return (
      <div className={`fire-badge${hud.boostOn ? "" : " fire-badge--off"}`}>
        <img src={fireBadge} alt="On fire" />
        <div className="fire-badge__note">
          BIG SWEET SPOT{hud.boostOn ? " · +5 YDS" : ""} · MISS AND IT'S OUT
        </div>
      </div>
    );
  if (hud.momentum === "heating")
    return (
      <div className="fire-badge fire-badge--steamy">
        <img src={steamyBadge} alt="You're steamy: heating up" />
        <div className="fire-badge__note">HEATING UP</div>
      </div>
    );
  if (hud.perfectStreak === 1) return <div className="momentum momentum--streak">PERFECT ×1</div>;
  return null;
}

/**
 * A patch of the screen that reads a finger: a swipe (which way, and how many steps long) or a
 * tap (where on the patch). It keeps the touch to itself, so a swipe here is never taken for a swing.
 */
function SwipePad({ className, onSwipe, onTap, label }: { className: string; onSwipe: (dx: number, dy: number) => void; onTap: (x: number, y: number) => void; label: string }) {
  const start = useRef<{ id: number; x: number; y: number } | null>(null);
  return (
    <div
      className={className}
      role="button"
      aria-label={label}
      onPointerDown={(event) => {
        start.current = { id: event.pointerId, x: event.clientX, y: event.clientY };
        event.currentTarget.setPointerCapture(event.pointerId);
        event.stopPropagation();
      }}
      onPointerUp={(event) => {
        const from = start.current;
        start.current = null;
        if (!from || from.id !== event.pointerId) return;
        const dx = event.clientX - from.x;
        const dy = event.clientY - from.y;
        if (Math.max(Math.abs(dx), Math.abs(dy)) >= SWIPE_MIN) onSwipe(dx, dy);
        else {
          const box = event.currentTarget.getBoundingClientRect();
          onTap((event.clientX - box.left) / box.width, (event.clientY - box.top) / box.height);
        }
      }}
      onPointerCancel={() => {
        start.current = null;
      }}
    />
  );
}
/** How far a finger travels on a pad, in screen pixels, before it is a swipe and not a tap. */
const SWIPE_MIN = 12;

/**
 * The dial as a touch pad for the shot's shape: put a finger on the ball and drag the red dot
 * left for draw or right for fade. It follows the finger. A drag that goes mostly up or down
 * is someone reaching for roll or spin, so they are told when those go on.
 */
function ShapePad({ game }: { game: Game }) {
  const start = useRef<{ id: number; x: number; y: number } | null>(null);
  const place = (event: React.PointerEvent<HTMLDivElement>): void => {
    const box = event.currentTarget.getBoundingClientRect();
    // The dot's full travel is about a third of the dial either side of its middle.
    game.shapeTo((event.clientX - (box.left + box.width / 2)) / (box.width * 0.3));
  };
  return (
    <div
      className="gauge__pad"
      role="slider"
      aria-label="Shot shape: drag left for draw, right for fade"
      onPointerDown={(event) => {
        start.current = { id: event.pointerId, x: event.clientX, y: event.clientY };
        event.currentTarget.setPointerCapture(event.pointerId);
        event.stopPropagation();
        place(event);
      }}
      onPointerMove={(event) => {
        if (start.current?.id === event.pointerId) place(event);
      }}
      onPointerUp={(event) => {
        const from = start.current;
        start.current = null;
        if (!from || from.id !== event.pointerId) return;
        const dx = event.clientX - from.x;
        const dy = event.clientY - from.y;
        if (Math.abs(dy) >= SWIPE_MIN * 2 && Math.abs(dy) > Math.abs(dx) * 1.5) game.explainAirSpin();
      }}
      onPointerCancel={() => {
        start.current = null;
      }}
    />
  );
}

/**
 * The studio's round power gauge. The lit ring is uncovered clockwise as power builds, and the
 * ball in the middle shows where the shot shape is set (left draw, right fade, up roll, down spin).
 */
function Meter({ hud, game }: { hud: HudState; game: Game }) {
  const usingMeter = hud.meterStage !== "idle";
  const fill = usingMeter ? hud.meterPower : hud.swingBack;
  const active = usingMeter || hud.swingStage !== "idle";
  // The coloured track runs 240° clockwise, from the lower left (240° round from the top) to the lower right.
  const sweep = `conic-gradient(from 240deg at 50% 50%, #000 0deg ${Math.round(fill * 240)}deg, transparent ${Math.round(fill * 240)}deg)`;
  return (
    <div className={`gauge${active ? " gauge--active" : ""}${hud.shaping ? " gauge--shaping" : ""}${hud.momentum === "fire" ? " gauge--fire" : ""}`}>
      {hud.momentum === "fire" && (
        <div className="gauge__steam" aria-hidden="true">
          <i />
          <i />
          <i />
          <i />
        </div>
      )}
      <img className="gauge__base" src={gaugeBlank} alt="" />
      <img className="gauge__lit" src={gaugeLit} alt="" style={{ maskImage: sweep, WebkitMaskImage: sweep }} />
      <img className="gauge__ball" src={gaugeBall} alt="" />
      {hud.powerTarget >= 0 && <i className="gauge__target" style={{ transform: `rotate(${240 + hud.powerTarget * 240}deg)` }} />}
      {/* The swing's power so far, in the opening at the foot of the ring. */}
      <span className={`gauge__pct${fill >= 0.995 ? " gauge__pct--full" : ""}`}>{Math.round(fill * 100)}%</span>
      <span className="gauge__full">{hud.powerFull}</span>
      {!hud.isPutter && <i className="gauge__dot" style={{ left: `${50 + hud.spinX * 13}%`, top: `${50 + hud.spinY * 13}%` }} />}
      {!hud.isPutter && hud.phase === "aim" && (
        <ShapePad game={game} />
      )}
      {!hud.isPutter && (
        <>
          {/* Plain labels, on every device: the shape is set by dragging the dot (or with the arrow keys). */}
          <span className={`gauge__label gauge__label--l${hud.spinX < 0 ? " gauge__label--on" : ""}`}>◀ DRAW</span>
          <span className={`gauge__label gauge__label--r${hud.spinX > 0 ? " gauge__label--on" : ""}`}>FADE ▶</span>
        </>
      )}
    </div>
  );
}

/** A perfect swing: where the gauge sat, its full ring flares gold and throws gold sparks. */
function PerfectBurst() {
  return (
    <div className="perfect-burst" aria-hidden="true">
      <img className="perfect-burst__ring" src={gaugeLit} alt="" />
      <i className="perfect-burst__flash" />
      {Array.from({ length: 14 }, (_, i) => (
        <i key={i} className="perfect-burst__spark" style={{ ["--a" as string]: `${(i * 360) / 14 + (i % 2) * 9}deg`, ["--d" as string]: `${0.75 + (i % 3) * 0.2}`, ["--w" as string]: `${i % 4 === 0 ? 1.4 : 1}` }} />
      ))}
    </div>
  );
}

/**
 * Roll and spin in the air, shown where the power gauge sits: the ball itself, turning. It rolls
 * forward under an up arrow for roll, backward over a down arrow for spin back, at one of three
 * speeds for the three taps.
 */
function SpinBall({ hud, game }: { hud: HudState; game: Game }) {
  const level = Math.min(3, Math.abs(hud.airSpin));
  const roll = hud.airSpin < 0;
  const back = hud.airSpin > 0;
  return (
    <div className={`spinball spinball--${level}${roll ? " spinball--roll" : back ? " spinball--back" : ""}`}>
      {/* The arrows are buttons: tap (or swipe up or down anywhere on the screen) while the ball is in the air. */}
      <button type="button" className="spinball__arrows spinball__arrows--up spinball__tap" aria-label="Roll" onPointerDown={() => game.airSpinBy(-1)}>
        {[3, 2, 1].map((n) => (
          <i key={n} className={roll && level >= n ? "on" : ""} />
        ))}
      </button>
      <div className="spinball__ball">
        <div className="spinball__skin" style={{ backgroundImage: `url(${ballSpin})` }} />
      </div>
      <button type="button" className="spinball__arrows spinball__arrows--down spinball__tap" aria-label="Spin back" onPointerDown={() => game.airSpinBy(1)}>
        {[1, 2, 3].map((n) => (
          <i key={n} className={back && level >= n ? "on" : ""} />
        ))}
      </button>
      {/* The whole ball is a pad too: swipe up for roll or down for spin, one arrow a swipe; or tap its top or bottom half. */}
      <SwipePad
        className="spinball__pad"
        label="Swipe up for roll, down for spin"
        onSwipe={(dx, dy) => {
          // One swipe, one arrow: three swipes for the full effect.
          if (Math.abs(dy) >= Math.abs(dx)) game.airSpinBy(dy < 0 ? -1 : 1);
        }}
        onTap={(_x, y) => game.airSpinBy(y < 0.5 ? -1 : 1)}
      />
      <div className="spinball__label">{roll ? "ROLL" : back ? "SPIN" : hud.airSpinOpen ? "SWIPE ↑ ROLL · ↓ SPIN" : ""}</div>
    </div>
  );
}

const CONTROLS: [string, string][] = [
  ["HOLD MOUSE", "PULL BACK, PUSH THROUGH"],
  ["SPACE X3", "CLICK METER"],
  ["LEFT / RIGHT BEFORE SWING", "DRAW / FADE"],
  ["UP / DOWN IN THE AIR", "ROLL / SPIN BACK"],
  ["A D", "AIM"],
  ["W S / 1-9", "CLUB"],
  ["F", "FLYOVER"],
  ["V", "TOP VIEW"],
  ["L", "LEFT / RIGHT-HANDED"],
  ["G", "3D / SPRITE GOLFER"],
  ["C", "RE-AIM"],
  ["M", "SOUND"],
  ["N", "NEXT TRACK"],
  ["Z ON THE GREEN", "ZOOM TO THE HOLE"],
  ["H", "HIDE THIS"],
];

/**
 * The bag: every club with how far it carries, the one in hand lit, and the one that carries about
 * as far as the pin marked. A tap takes a club and closes it; a tap outside closes it.
 */
function Bag({ hud, game, close }: { hud: HudState; game: Game; close: () => void }) {
  // The club whose carry is nearest the pin (the putter only when on the green, where it is the only sensible one).
  let best = -1;
  if (hud.toPinYards > 0) {
    let gap = Infinity;
    hud.clubs.forEach((club, i) => {
      if (club.carry === 0) return;
      const off = Math.abs(club.carry - hud.toPinYards);
      if (off < gap) {
        gap = off;
        best = i;
      }
    });
  }
  return (
    <div
      className="bag"
      role="dialog"
      aria-label="Choose a club"
      onPointerDown={(event) => {
        event.stopPropagation();
        if (event.target === event.currentTarget) close();
      }}
    >
      <div className="bag__panel">
        <div className="bag__head">
          <b>THE BAG</b>
          {hud.toPinYards > 0 && <small>{hud.toPinYards} YDS TO THE PIN</small>}
        </div>
        <div className="bag__grid">
          {hud.clubs.map((club, i) => (
            <button
              key={club.name}
              type="button"
              className={`bag__club${i === hud.clubIndex ? " bag__club--on" : ""}${i === best ? " bag__club--best" : ""}`}
              onPointerDown={(event) => {
                event.stopPropagation();
                game.clubPick(i);
                close();
              }}
            >
              <span className="bag__name">{club.name.toUpperCase()}</span>
              <span className="bag__carry">{club.carry > 0 ? `${club.carry} YDS` : "ROLL IT"}</span>
              {i === best && <span className="bag__tag">BEST FIT</span>}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

function Play({ hud, game }: { hud: HudState; game: Game }) {
  const aiming = hud.phase === "aim";
  const [bagOpen, setBagOpen] = useState(false);
  // A new perfect swing flares the gauge for 1.2 s of real time (not game time, which a slow frame stretches).
  const [burst, setBurst] = useState(0);
  const seenBursts = useRef(hud.perfectBurst);
  useEffect(() => {
    if (hud.perfectBurst <= seenBursts.current) return;
    seenBursts.current = hud.perfectBurst;
    setBurst(hud.perfectBurst);
    // (A test picture can hold the burst mid-flare: slow test machines draw a frame a second.)
    const done = window.setTimeout(() => !document.body.classList.contains("hold-burst") && setBurst(0), 1200);
    return () => window.clearTimeout(done);
  }, [hud.perfectBurst]);
  // A tap on the club opens the bag (the keys still step through it).
  const clubPlate = (
    <button type="button" className="plate plate--club plate--pick" aria-label="Choose a club" onPointerDown={(event) => {
      event.stopPropagation();
      setBagOpen(true);
    }}>
      <img className="club__picture" src={CLUB_PICTURES[hud.clubKind]} alt="" />
      <div>
        <div className="club__name">{hud.clubName.toUpperCase()}</div>
        <div className="club__detail">
          {hud.isPutter ? "ROLL IT" : `CARRY ${hud.clubCarryYards}`} · {hud.lie}
        </div>
      </div>
      <span className="touchonly club__more" aria-hidden="true">▾</span>
    </button>
  );
  return (
    <>
      <div className="plate plate--player">
        <span className="plate__name">{hud.initials}</span>
        <span className={`plate__score ${hud.totalToPar < 0 ? "under" : hud.totalToPar > 0 ? "over" : ""}`}>{toPar(hud.totalToPar)}</span>
      </div>
      <div className="momentum-slot">
        <Momentum hud={hud} />
      </div>
      <div className="topbar">
        <div className="topbar__cell">
          <small>HOLE</small>
          <b>
            {hud.holeNumber}
            <i>/{hud.holeCount}</i>
          </b>
        </div>
        <div className="topbar__cell">
          <small>PAR</small>
          <b>{hud.par}</b>
        </div>
        <div className="topbar__cell">
          <small>YARDS</small>
          <b>{hud.holeYards}</b>
        </div>
        <div className="topbar__cell topbar__cell--shot">
          <small>{hud.phase === "holeOut" ? "SHOTS" : "SHOT"}</small>
          <b>{hud.phase === "holeOut" ? hud.strokes : hud.strokes + 1}</b>
        </div>
      </div>
      <div className="plate plate--wind">
        <img className="wind__arrow" src={windArrow} alt="" style={{ transform: `rotate(${hud.windRelative + 90}deg)` }} />
        <div className="wind__speed">
          <b>{hud.windMph}</b> MPH
        </div>
      </div>

      {aiming && hud.flyover && (
        <div className="flyover">
          <span className="flyover__title">FLYOVER</span>
          <span className="blink">ANY KEY TO RETURN</span>
        </div>
      )}
      {/* The club can be changed during the flyover too, without ending it. */}
      {aiming && hud.flyover && <div className="dock">{clubPlate}</div>}
      {aiming && bagOpen && <Bag hud={hud} game={game} close={() => setBagOpen(false)} />}
      {aiming && !hud.flyover && (
        <>
          {/* Everything along the bottom sits in one row that lays itself out, so nothing can overlap. */}
          <div className="dock">
            {clubPlate}
            <div className="dock__gap">
              {/* On a touch screen the aim is turned by dragging a finger sideways; this says so. */}
              {/* On a touch screen: the two views, and the pause menu. */}
              <div className="touchonly viewtaps">
                {/* On the green the light from the cup shows the way, so the flyover and top view stand aside. */}
                {!hud.isPutter && (
                  <>
                    <button type="button" onPointerDown={() => game.viewBy("flyover")}>
                      FLYOVER
                    </button>
                    <button type="button" className={hud.topView ? "on" : ""} onPointerDown={() => game.viewBy("top")}>
                      TOP VIEW
                    </button>
                  </>
                )}
                <button type="button" onPointerDown={() => game.pause()}>
                  MENU
                </button>
              </div>
              <div className="touchonly aimhint">DRAG SIDEWAYS TO AIM · PULL DOWN, THEN PUSH UP TO SWING</div>
            </div>
            <Meter hud={hud} game={game} />
          </div>
          {(hud.powerReadout || hud.meterStage === "accuracy") && (
            <div className="swingline">
              {hud.powerReadout && <div className="swingline__read">{hud.powerReadout}</div>}
              {hud.meterStage === "accuracy" && (
                <div className="accuracy">
                  <div className={`accuracy__sweet${hud.momentum === "fire" ? " accuracy__sweet--fire" : ""}`} style={{ left: `${50 - hud.sweet * 44}%`, width: `${hud.sweet * 88}%` }} />
                  <div className="accuracy__mark" style={{ left: `${50 + hud.meterAccuracy * 44}%` }} />
                </div>
              )}
            </div>
          )}
          {hud.swingStage !== "idle" || hud.meterStage !== "idle" ? null : hud.help ? (
            <div className="help">
              {CONTROLS.map(([key, what]) => (
                <span key={key}>
                  <b>{key}</b> {what}
                </span>
              ))}
            </div>
          ) : (
            <button type="button" className="help-tip help-tip--button" onPointerDown={() => game.pause()}>
              H: CONTROLS · ESC: PAUSE
            </button>
          )}
        </>
      )}
      {aiming && !hud.flyover && hud.pinTagX >= 0 && (
        <div className="pin-tag" style={{ left: `${hud.pinTagX}%`, top: `${hud.pinTagY}%` }}>
          <b>{hud.toPin}</b>
          {hud.elevation !== "LEVEL" && <small>{hud.elevation}</small>}
        </div>
      )}
      {hud.popups.length > 0 && (
        <div className="popups">
          {hud.popups.map((p) => (
            <div key={p.id} className="popup">
              <b>{p.text}</b>
              <small>{p.why}</small>
            </div>
          ))}
        </div>
      )}
      {hud.screenFx && (
        <div key={hud.screenFxId} className={`screenfx screenfx--${hud.screenFx}`} aria-hidden="true">
          {Array.from({ length: 26 }, (_, i) => (
            <i key={i} style={{ "--x": `${((i * 37) % 100) - 50}`, "--y": `${30 + ((i * 53) % 60)}`, "--s": `${0.6 + ((i * 29) % 10) / 8}`, "--d": `${((i * 17) % 10) * 0.03}s` } as React.CSSProperties} />
          ))}
        </div>
      )}
      {hud.driveSplash > 0 && (
        <div key={hud.driveSplash} className="drive-splash">
          <b>{hud.driveSplash}</b>
          <span>YARDS</span>
        </div>
      )}
      {hud.swingRead && (
        <div className={`swingread${hud.swingRead.perfect ? " swingread--perfect" : ""}`}>
          <div className="swingread__bar">
            <i className="swingread__sweet" />
            {/* Outside the forgiving zone the mark always sits clear of it, so a miss never reads as straight. */}
            <i className="swingread__mark" style={{ left: `${50 + (hud.swingRead.path === 0 ? 0 : Math.sign(hud.swingRead.path) * (8 + Math.abs(hud.swingRead.path) * 38))}%` }} />
          </div>
          <div className="swingread__line">{hud.swingRead.verdict}</div>
          <div className="swingread__nums">
            POWER {hud.swingRead.power}% · STRIKE {hud.swingRead.strike}%
          </div>
        </div>
      )}
      {hud.stamp && <img key={hud.stamp} className="stamp" src={hud.stamp === "perfect" ? perfectStamp : whoopsStamp} alt={hud.stamp === "perfect" ? "Perfect!" : "Whoops!"} />}
      {burst > 0 && <PerfectBurst key={burst} />}
      {hud.phase === "flight" && (hud.airSpinOpen || hud.airSpin !== 0) && <SpinBall hud={hud} game={game} />}
      {hud.phase === "flight" && <div className="hints hints--solo">SPACE / CLICK TO FAST-FORWARD</div>}
    </>
  );
}

export function Overlay({ game }: { game: Game }) {
  const hud = useStore(game.store);
  const inPlay = hud.phase === "intro" || hud.phase === "aim" || hud.phase === "flight" || hud.phase === "holeOut";
  // Waved off once, the turn-sideways prompt stays away for the visit.
  const [uprightOk, setUprightOk] = useState(false);
  return (
    <div className={`overlay${hud.clutch ? " overlay--clutch" : ""}`} data-phase={hud.phase} style={{ "--title-art": `url(${titleArt})` } as React.CSSProperties}>
      {hud.phase === "loading" && <div className="screen screen--loading"><div className="blink start">LOADING</div></div>}
      {hud.fault && (
        // Shown when something breaks behind the scenes, so a player can screenshot it for us.
        <div className="fault" role="status">
          <b>SOMETHING WENT WRONG · SCREENSHOT THIS FOR TINY MANA</b>
          <span>{hud.fault}</span>
          <span>BUILD {hud.build}</span>
        </div>
      )}
      {hud.phase === "error" && (
        <div className="screen screen--panel">
          <h1 className="headline">GRAPHICS UNAVAILABLE</h1>
          <div className="smallprint">{hud.error}</div>
        </div>
      )}
      {hud.phase === "title" && <Title game={game} />}
      {(inPlay || hud.phase === "pinDone") && (
        // Shown only on a phone held upright (see arcade.css): the course needs the screen sideways.
        <div className={`rotate${uprightOk ? " rotate--waved" : ""}`} role="status">
          <span className="rotate__phone" aria-hidden="true" />
          <b>TURN YOUR PHONE SIDEWAYS</b>
          <small>THE COURSE PLAYS ON A WIDE SCREEN</small>
          <button type="button" className="rotate__anyway" onClick={() => setUprightOk(true)}>
            PLAY UPRIGHT ANYWAY
          </button>
        </div>
      )}
      {(hud.phase === "menu" || hud.phase === "card" || hud.phase === "summary") && hud.initials.length >= 3 && (
        <div className="repbadge" aria-label={`${hud.rep} rep to spend, ${hud.repEarned} earned in all`}>
          <b>{hud.rep.toLocaleString()}</b>
          <span>REP</span>
          <i>{hud.repEarned.toLocaleString()} EARNED</i>
        </div>
      )}
      {hud.phase === "menu" && <Menu hud={hud} game={game} />}
      {hud.phase === "locker" && <LockerRoom hud={hud} game={game} />}
      {hud.phase === "generating" && <Generating hud={hud} />}
      {hud.phase === "initials" && <Initials hud={hud} game={game} />}
      {hud.phase === "pin" && <Pin hud={hud} game={game} />}
      {hud.phase === "rival" && <Rival hud={hud} game={game} />}
      {hud.pinResult && (
        <div className="pinresult">
          <div className="pinresult__title">{hud.pinResult.title}</div>
          <div className="pinresult__note">{hud.pinResult.note}</div>
          <div className="pinresult__line">{hud.pinResult.line}</div>
          <button type="button" className="pinresult__go" onPointerDown={() => game.pinContinue()}>
            CONTINUE ▶
          </button>
        </div>
      )}
      {(hud.phase === "aim" || hud.phase === "intro") && <DuelTag hud={hud} />}
      {hud.contest && (hud.phase === "aim" || hud.phase === "flight") && <div className="dueltag">{hud.contest}</div>}
      {hud.phase === "card" && <Card hud={hud} game={game} />}
      {hud.phase === "summary" && <Summary hud={hud} />}
      {inPlay && <Play hud={hud} game={game} />}
      {hud.phase === "intro" && (
        <div className="intro">
          <span className="intro__hole">HOLE {hud.holeNumber}</span>
          <span className="intro__par">
            PAR {hud.par} · {hud.holeYards} YARDS
          </span>
        </div>
      )}
      {hud.phase === "holeOut" && (
        <div className={`holeout holeout--${hud.holeOutTone}`}>
          <span className="holeout__title">{hud.holeOutTitle}!</span>
          <span className="holeout__detail">{hud.holeOutDetail}</span>
          <span className="holeout__rep">
            <b>+{hud.holeRep}</b> REP THIS HOLE
            <i>{hud.rep.toLocaleString()} TOTAL</i>
          </span>
          <span className="blink holeout__next">PRESS START</span>
        </div>
      )}
      {hud.callout && (
        <div key={hud.callout.id} className={`callout callout--${hud.callout.tone}`}>
          {hud.callout.text}
        </div>
      )}
      {hud.clutch && <div className="clutch" />}
    </div>
  );
}
