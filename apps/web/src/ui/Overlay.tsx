import { useEffect, useRef } from "react";
import type { Attributes } from "../game/career";
import type { Game, HudState } from "../game/Game";
import { drawPortrait } from "../game/pixelArt";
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

function Dots({ attributes }: { attributes: Attributes }) {
  return (
    <div className="dots">
      {DOT_ROWS.map(({ key, label, color }) => (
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

function Portrait() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(drawPortrait(), 0, 0);
  }, []);
  return (
    <div className="portrait" aria-hidden="true">
      <div className="portrait__burst" />
      <canvas ref={ref} className="portrait__face" width={32} height={32} />
    </div>
  );
}

function Board({ hud }: { hud: HudState }) {
  return (
    <div className="board">
      <h2 className="board__title">TODAY'S BEST · MANA SPRINGS</h2>
      {hud.board.slice(0, 5).map((entry, i) => (
        <div className="board__row" key={i}>
          <span>{i + 1}</span>
          <span>{entry.initials}</span>
          <span>{entry.strokes}</span>
          <span className={entry.toPar < 0 ? "under" : entry.toPar > 0 ? "over" : ""}>{toPar(entry.toPar)}</span>
        </div>
      ))}
    </div>
  );
}

function Title({ hud }: { hud: HudState }) {
  return (
    <div className="screen screen--title">
      <div className="logo">
        <span className="logo__studio">TINY MANA STUDIOS PRESENTS</span>
        <span className="logo__main">ARCADE</span>
        <span className="logo__main logo__main--b">GOLF</span>
        <span className="logo__tag">REAL GOLF UNDERNEATH · OUTRAGEOUS ON TOP</span>
      </div>
      {hud.board.length > 0 && <Board hud={hud} />}
      <div className="blink start">PRESS START</div>
      <div className="smallprint">ENTER / CLICK · PHASE 1 DEMO · WORKING TITLE</div>
    </div>
  );
}

function Initials({ hud }: { hud: HudState }) {
  const slots = [0, 1, 2].map((i) => hud.initials[i] ?? "");
  return (
    <div className="screen screen--panel">
      <h1 className="headline">ENTER YOUR INITIALS</h1>
      <div className="initials">
        {slots.map((letter, i) => (
          <span key={i} className={`initials__slot${i === hud.initials.length ? " initials__slot--cursor" : ""}`}>
            {letter || "_"}
          </span>
        ))}
      </div>
      <div className="smallprint">TYPE THREE LETTERS · ENTER TO CONFIRM</div>
    </div>
  );
}

function Card({ hud }: { hud: HudState }) {
  const c = hud.career;
  return (
    <div className="screen screen--panel">
      <div className="card">
        <div className="card__left">
          <Portrait />
          <div className="card__name">{hud.initials}</div>
        </div>
        <div className="card__right">
          <div className="card__nick">{hud.nickname}</div>
          <Dots attributes={hud.attributes} />
          <div className="card__record">
            <span>ROUNDS {c.rounds}</span>
            <span>BEST {c.bestRoundToPar === null ? "—" : toPar(c.bestRoundToPar)}</span>
            <span>BIRDIES {c.birdies}</span>
            <span>LONG DRIVE {c.longestDrive ? `${c.longestDrive} YDS` : "—"}</span>
          </div>
        </div>
      </div>
      <div className="versus">
        {hud.initials} <em>VS</em> {hud.courseName.toUpperCase()} <small>QUICK PLAY · 3 HOLES</small>
      </div>
      <div className="blink start">PRESS START</div>
    </div>
  );
}

function Summary({ hud }: { hud: HudState }) {
  const strokes = hud.scores.reduce<number>((a, s) => a + (s ?? 0), 0);
  return (
    <div className="screen screen--panel">
      <h1 className="headline headline--small">FINAL · {hud.courseName.toUpperCase()}</h1>
      <div className="summary">
        <div className="summary__score">
          <table className="scorecard">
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
                <td className="scorecard__total">{hud.pars.reduce((a, b) => a + b, 0)}</td>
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
          <div className={`bigscore ${hud.totalToPar < 0 ? "bigscore--good" : hud.totalToPar > 0 ? "bigscore--bad" : ""}`}>{toPar(hud.totalToPar)}</div>
        </div>
        <div className="card card--compact">
          <div className="card__right">
            <div className="card__nick">{hud.nickname}</div>
            <Dots attributes={hud.attributes} />
          </div>
        </div>
      </div>
      <div className="blink start">PRESS START TO RUN IT BACK</div>
    </div>
  );
}

function Momentum({ hud }: { hud: HudState }) {
  if (hud.momentum === "fire")
    return (
      <div className={`momentum momentum--fire${hud.boostOn ? "" : " momentum--off"}`}>
        ON FIRE <small>{hud.boostOn ? "+5 YDS CARRY" : "BOOST OFF"} · F</small>
      </div>
    );
  if (hud.momentum === "heating") return <div className="momentum momentum--heating">HEATING UP</div>;
  if (hud.iceCold) return <div className="momentum momentum--ice">ICE COLD</div>;
  return null;
}

/** Vertical bar for the mouse swing. */
function Meter({ hud }: { hud: HudState }) {
  const active = hud.swingStage !== "idle";
  return (
    <div className={`meter${active ? " meter--active" : ""}`}>
      <div className="meter__label">{hud.swingStage === "forward" ? "SWING!" : "MOUSE"}</div>
      <div className="meter__bar">
        <div className="meter__fill" style={{ height: `${Math.round(hud.swingBack * 100)}%` }} />
        {[25, 50, 75].map((tick) => (
          <i key={tick} style={{ bottom: `${tick}%` }} />
        ))}
      </div>
    </div>
  );
}

const GAUGE_OVERRUN = 0.12;
const gaugeX = (pos: number): string => `${((pos + GAUGE_OVERRUN) / (1 + GAUGE_OVERRUN)) * 100}%`;

/** Horizontal three-press power gauge: impact line on the left, full power on the right. */
function Gauge({ hud }: { hud: HudState }) {
  const live = hud.meterStage !== "idle";
  const fillTo = hud.meterStage === "power" ? Math.max(0, hud.meterPos) : hud.meterPower;
  return (
    <div className={`gauge${live ? " gauge--live" : ""}`}>
      <div className="gauge__bar">
        <div className="gauge__fill" style={{ left: gaugeX(0), width: `${(fillTo / (1 + GAUGE_OVERRUN)) * 100}%` }} />
        <div className="gauge__sweet" style={{ left: gaugeX(-0.022), width: `${(0.044 / (1 + GAUGE_OVERRUN)) * 100}%` }} />
        {[0.25, 0.5, 0.75, 1].map((tick) => (
          <i key={tick} className="gauge__tick" style={{ left: gaugeX(tick) }}>
            <span>{tick * 100}</span>
          </i>
        ))}
        {hud.meterStage === "accuracy" && <div className="gauge__locked" style={{ left: gaugeX(hud.meterPower) }} />}
        {live && <div className="gauge__mark" style={{ left: gaugeX(hud.meterPos) }} />}
      </div>
      <div className="gauge__read">
        {hud.meterStage === "idle" ? "SPACE: START" : hud.meterStage === "power" ? "SPACE: SET POWER" : "SPACE: HIT THE LINE!"}
        {hud.powerReadout && <b> {hud.powerReadout}</b>}
      </div>
    </div>
  );
}

/** Where to strike the ball. Click it, or use I J K L; O resets. */
function ImpactBall({ hud, game }: { hud: HudState; game: Game }) {
  const pick = (event: React.PointerEvent<HTMLDivElement>): void => {
    const box = event.currentTarget.getBoundingClientRect();
    const x = ((event.clientX - box.left) / box.width) * 2 - 1;
    const y = ((event.clientY - box.top) / box.height) * 2 - 1;
    const r = Math.hypot(x, y);
    const k = r > 1 ? 1 / r : 1;
    game.setSpin(x * k, y * k);
  };
  return (
    <div className="impact">
      <span className="impact__label impact__label--t">RUN</span>
      <span className="impact__label impact__label--b">BITE</span>
      <span className="impact__label impact__label--l">DRAW</span>
      <span className="impact__label impact__label--r">FADE</span>
      <div className="impact__ball" onPointerDown={pick}>
        <i className="impact__dot" style={{ left: `${50 + hud.spinX * 38}%`, top: `${50 + hud.spinY * 38}%` }} />
      </div>
    </div>
  );
}

function Play({ hud, game }: { hud: HudState; game: Game }) {
  const aiming = hud.phase === "aim";
  return (
    <>
      <div className="plate plate--player">
        <span className="plate__name">{hud.initials}</span>
        <span className={`plate__score ${hud.totalToPar < 0 ? "under" : hud.totalToPar > 0 ? "over" : ""}`}>{toPar(hud.totalToPar)}</span>
      </div>
      <div className="momentum-slot">
        <Momentum hud={hud} />
      </div>
      <div className="plate plate--hole">
        <span>
          HOLE <b>{hud.holeNumber}</b>
        </span>
        <span>
          PAR <b>{hud.par}</b>
        </span>
        <span>
          <b>{hud.holeYards}</b> YDS
        </span>
        <span className="plate__stroke">
          {hud.phase === "holeOut" ? "SHOTS" : "SHOT"} <b>{hud.phase === "holeOut" ? hud.strokes : hud.strokes + 1}</b>
        </span>
      </div>
      <div className="plate plate--wind">
        <div className="wind__arrow" style={{ transform: `rotate(${hud.windRelative}deg)` }}>
          ▲
        </div>
        <div className="wind__speed">
          <b>{hud.windMph}</b> MPH
        </div>
      </div>

      {aiming && (
        <>
          <div className="plate plate--club">
            <div className="club__name">{hud.clubName.toUpperCase()}</div>
            <div className="club__detail">{hud.isPutter ? "ROLL IT" : `FULL CARRY ${hud.clubCarryYards} YDS`}</div>
            <div className="club__lie">LIE · {hud.lie}</div>
          </div>
          <div className="plate plate--pin">
            <div className="pin__distance">{hud.toPin}</div>
            <div className="pin__detail">TO THE PIN · {hud.elevation}</div>
          </div>
          <Meter hud={hud} />
          <Gauge hud={hud} />
          {!hud.isPutter && <ImpactBall hud={hud} game={game} />}
          <div className="hints">
            <span>
              <b>SPACE X3</b> POWER GAUGE
            </span>
            <span>
              <b>HOLD MOUSE</b> PULL BACK, PUSH THROUGH
            </span>
            <span>
              <b>A D</b> AIM
            </span>
            <span>
              <b>W S / 1-9</b> CLUB
            </span>
            <span>
              <b>I J K L</b> SPIN <b>O</b> RESET
            </span>
            <span>
              <b>V</b> TOP VIEW
            </span>
            <span>
              <b>C</b> RE-AIM
            </span>
            <span>
              <b>M</b> {hud.muted ? "UNMUTE" : "MUTE"}
            </span>
          </div>
        </>
      )}
      {hud.ticker && hud.phase !== "holeOut" && <div className="ticker">{hud.ticker}</div>}
      {hud.phase === "flight" && <div className="hints hints--solo">SPACE / CLICK TO FAST-FORWARD</div>}
    </>
  );
}

export function Overlay({ game }: { game: Game }) {
  const hud = useStore(game.store);
  const inPlay = hud.phase === "intro" || hud.phase === "aim" || hud.phase === "flight" || hud.phase === "holeOut";
  return (
    <div className={`overlay${hud.clutch ? " overlay--clutch" : ""}`} data-phase={hud.phase}>
      <div className="scanlines" />
      {hud.phase === "loading" && <div className="screen screen--title"><div className="blink start">LOADING</div></div>}
      {hud.phase === "error" && (
        <div className="screen screen--panel">
          <h1 className="headline">GRAPHICS UNAVAILABLE</h1>
          <div className="smallprint">{hud.error}</div>
        </div>
      )}
      {hud.phase === "title" && <Title hud={hud} />}
      {hud.phase === "initials" && <Initials hud={hud} />}
      {hud.phase === "card" && <Card hud={hud} />}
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
