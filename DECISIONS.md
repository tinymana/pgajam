# Decisions

Decisions requiring creative director approval. Nothing here is settled until marked **Approved**.
Background for each item is in `docs/TECHNICAL_ASSESSMENT.md` (TA) or `docs/PHASE_1_ARCHITECTURE.md` (P1).

## Pending

| ID | Decision | Recommendation | Needed by | Ref |
|---|---|---|---|---|
| D-01 | On Fire needs three straight birdies, but Quick Play is three holes. How does momentum work in short rounds? | Carry momentum across consecutive rounds in one session; reset on leaving the clubhouse. | Phase 3 | TA §6.1 |
| D-02 | Is the On Fire carry bonus automatic or optional? Is it active in tournaments? | Optional, shown on the HUD, player toggles per shot. Active everywhere so rules are uniform. | Phase 3 | TA §6.2 |
| D-03 | Which loops make up a three- or six-hole round on a nine-hole course? | Player chooses in casual play; tournaments specify. Records kept per loop combination. | Phase 2 | TA §6.3 |
| D-04 | Are player names globally unique? PIN length? | Unique names; 4-digit PIN to keep the arcade feel, backed by lockouts. | Phase 4 | TA §3.2, §6.4 |
| D-05 | Account recovery method. | Optional recovery email, plus commissioner reset inside private leagues. | Phase 4 | TA §3.2 |
| D-06 | Should full power be easy to reach (skill is in path and timing) or hard (hand speed matters)? | Decide by playing both in the Phase 1 prototype. | Phase 1, M6 | TA §3.3 |
| D-07 | Server-held wind-gust seed for official tournament rounds, to prevent pre-computed shots. | Adopt for tournaments only; casual and practice play stay fully offline-capable. | Phase 5 | TA §3.4 |
| D-08 | Do course records reset when physics is significantly retuned? | Keep old records, labelled by era; start a new record book per major engine version. | Phase 4 | TA §3.5 |
| D-09 | Number of biomes at Phase 2. | Two contrasting biomes (suggest links and desert); the remaining five in Phase 6. | Phase 2 | TA §5.2 |
| D-10 | How announcer lines are produced: voice actor, in-house recording, or synthesized voice. | No recommendation — cost and creative call. Needed before commentary system design. | Phase 3 | TA §3.8 |
| D-13 | Arcade exaggeration: should drives fly real-world distances or further? | Start at real distances, add a named multiplier during feel-tuning. | Phase 1, M6 | P1 §4.4 |
| D-14 | Which aim aids (aim line, carry arc, slope grid) are shown in competitive modes. | Defer until the prototype is playable. | Phase 3 | P1 §7 |
| D-15 | Shipped game title and public naming, independent of the working names used internally. | Needs an original title and a proper legal check before anything is public. | Before any public release | TA §3.9 |
| D-18 | Resolved 2026-11-28: the game is named **Tee Jam**; new title art replaces the "PGA JAM" art. A stadium screen painted into the new art still shows garbled lettering that reads close to the old name; worth a touch-up before release. The name itself has not been checked for conflicts. | — | Before any public release | D-15 |
| D-20 | Momentum thresholds changed by the creative director for three-hole rounds: three perfect full swings in a row ignite On Fire, which lasts until the first swing that misses the sweet spot (amended the same day from "the next three swings"); On Fire widens the accuracy sweet spot (and keeps the +5 yd carry). Birdie route shortened to match. Supersedes the master prompt thresholds and D-01. | Approved 2026-11-28 | — | D-01 |
| D-21 | Creative director, 2026-11-28: for multiplayer and leaderboards, a player's overall ranking is a **handicap index**; alongside it sit golf stats (albatrosses, eagles, birdies, pars, bogeys, greens in regulation and the like). Profile pictures should be rendered from the player's own 3D golfer. Left-handed golfers are supported. | Approved; to be designed with accounts and multiplayer. The handicap formula (how many rounds count, how 3/6/9-hole rounds are weighted, how course difficulty is rated for generated courses) is open. | With multiplayer | D-05 |
| D-19 | The golfer is referred to as "Chi Chi". If he is meant to be a real golfer, his name and likeness are that person's (or their estate's) to license. | Fine for private development. Before anything public, either obtain permission or make him a fictional character with his own name. The game itself shows only the player's initials, so no code change is needed either way. | Before any public release | D-18 |
| D-16 | Art direction: 16-bit arcade (low-res pixels, dither, sprites, bitmap font) instead of the master prompt's "Dreamcast-era, modernised" 3D. | Confirm, since it contradicts §16 of the master prompt. Rules are in `docs/ART_DIRECTION.md`. | Now | ART_DIRECTION |
| D-17 (settled 2026-11-27: sprites from the creative director's sheet, normal proportions; a 3D version was tried and dropped) | How the golfer is made: digitised photos of a real performer, commissioned pixel art, or keep the outlined 3D figure. | Digitised performer is truest to the reference; it needs a shoot and a likeness release. | Phase 3 | ART_DIRECTION |

## Provisional choices made to get the demo playable

These were needed to build the Phase 1 demo. Each is easy to change and none is locked; they are listed so nothing was decided silently.

| Topic | What the demo does | Relates to |
|---|---|---|
| Arcade presentation ahead of schedule | Initials entry, player card with dots, announcer, momentum and clutch putts were pulled forward from Phase 3 at the creative director's direction. | Roadmap |
| Momentum across rounds | Streaks carry from one round to the next within a session, so On Fire is reachable in three-hole play. | D-01 |
| On Fire bonus | +5 yards of carry, shown on the HUD, on by default, toggled with B. Fire state ends on any hole that is not a birdie or better. | D-02 |
| Swing mapping | Backswing length sets most of the power; forward speed adds up to the last 26% (8% for the putter). | D-06 |
| Shot shaping | Hold arrow keys after power is set: left draw, right fade, up roll, down spin. Full hold is 3° of face angle and ±40% backspin. | — |
| In-air spin | Tap Up / Down while the ball is flying, three taps for full roll or spin-back. This is player control after impact, which the master prompt did not anticipate; it stays deterministic because the taps are recorded as shot input and only affect the landing. | — |
| Loops and round lengths (D-03) | 3 holes: any one loop, player's choice. 6 holes: front and middle. 9 holes: all three. Best scores kept per length. | D-03 |
| Biomes at Phase 2 (D-09) | Three: parkland, links, desert. | D-09 |
| Course Vault storage | Recipe only (seed, biome, generator version), in the browser. Full-layout storage waits for the server. | TA §3.5 |
| Mouse input | Plain click-and-drag by default. Raw pointer-lock input is opt-in (R key): it failed under browser automation and is restricted inside embedded frames. | TA §3.3 |
| Announcer voice | The browser's built-in speech synthesis as a stand-in. | D-10 |
| Aim aids | Aim line, landing ring and beacon always shown. | D-14 |
| Penalties | Water and out of bounds both cost one stroke and replay from the same spot. | — |
| Stroke limit | Pick up at par + 4. | — |
| Cup | Slightly larger and more forgiving than a real hole (6 cm radius; drops at up to 2.2 m/s dead centre). | — |
| Sign-in | Initials only, stored in the browser. No PIN, no server. | D-04 |
| Title | "Arcade Golf" is a placeholder. | D-15 |

## Approved

| ID | Decision | Approved | Notes |
|---|---|---|---|
| D-11 | Renderer: Three.js `WebGPURenderer` with WebGL 2 fallback, confirmed by a spike; classic `WebGLRenderer` if the spike fails. | 2026-11-27 | Spike code is in `apps/web/src/spike`. Automated start-up checks run in CI; **visual sign-off on real hardware in Chrome, Firefox and Safari is still outstanding** before this is final. |
| D-12 | Monorepo layout and tooling: pnpm workspaces, Vite, Vitest, Playwright. | 2026-11-27 | TypeScript is pinned to 6.x because the linter does not yet support 7. |
| — | Technical assessment and Phase 1 architecture (scope per `docs/TECHNICAL_ASSESSMENT.md` §8). | 2026-11-27 | |

## D-22 — Create-a-golfer, first version (28 Nov 2026)

**Decided by:** creative director ("gameplay is pretty locked… start working on features"; "yes create a golfer").

- Swing, physics and momentum are treated as approved. They are not to change without sign-off.
- Clothes are painted onto the one base body as recipes (colour, pattern, sleeve or leg length), not modelled. This gives a large catalogue from no new art. Hats, glasses and other shaped accessories need models from the studio and are not in this version.
- Locker items are cosmetic only. Nothing bought with rep changes a shot.
- Rep is spent from the same balance it is earned into. Locker and rep are stored on the device; they can be edited there, so they move to the server with accounts before they matter between players.
- A golfer who has never opened the locker looks exactly like the studio's model.
- Open: ball "camos" are plain colours for now (patterns need a ball texture pass); the shoe is painted on a bare foot, so toes still show in close-up until a shoe model exists.

## D-23 — Irregular pond banks (28 Nov 2026)

**Asked for by:** creative director ("maybe it's the shapes of it always being a circle").

Ponds were ellipses in the engine, so drawing them any other shape would have put visible water where the ball is not in a hazard. The shape was changed in the engine instead (`pondReach`, `pondNorm`): arithmetic only, seeded per pond, never larger than the ellipse the generator placed. This changes generated courses, so `GENERATOR_VERSION` went from 2 to 3 and the golden hashes were regenerated. Ball flight and shot physics are untouched.

## D-24 — Putting forgiveness (28 Nov 2026)

**Asked for by:** creative director ("close putts are really tough to make, how can we fix?").

Cause: a putt took the full path and face error of the swing, as a full shot does, so two degrees of wobble missed from four feet; the cup was close to true size; and the gauge's target was dying pace, so anything a touch under came up short. Changes, all visible tuning values in `tuning.ts`, none hidden or random: `puttErrorShare` 0.35, `cupRadius` 0.085 m, a gentler edge-speed rule, and a firm-pace target on the gauge. Full-shot physics are unchanged.

## D-25 — Third-party sound effects (28 Nov 2026)

The swing, strike, putt and cup recordings supplied by the creative director are from the Freesound community collection (file names `freesound_community-…`). The master prompt asks for original assets only, so these are an exception made on the creative director's instruction. **Open:** confirm the licence of each clip covers commercial use and whether credit is required, before public release. Source file names are kept in `art/source/sfx/SOURCES.md`. (30 Nov 2026: the music is the creative director's own work, so only these sound effects need checking.)

## D-26 — Drop Sunday, first version (28 Nov 2026)

**Chosen by:** creative director, as the next feature.

- A drop is generated from the week number, so it needs no server and is the same for everyone. Weeks start Sunday 00:00 UTC.
- Twelve items per drop with a fixed make-up of slots and rarities; rarity decides price and which patterns an item may use. Themes rotate through a list of twelve.
- A drop item's id (`drop-<week>-<place>`) is all that is saved; the item is regenerated from it. **Consequence:** the drop generator and theme list must not change in a way that alters past weeks, or items players own will change. Add new themes and patterns behind a version before changing either.
- Open: prices against earn rates have not been play-tested; old drops do not yet rotate back.

## D-27 — Handicap index and profile photo, first version (28 Nov 2026)

Follows D-21 (handicap index is the overall ranking; golf stats sit beside it; players may use their own picture).

- **Index formula** (in `career.ts`, unit-tested): differential = strokes over par × 18 ÷ holes played − 1.5 × (course difficulty − 3); index = mean of the best 40% of the last 20 differentials × 0.96; three rounds needed. This borrows the shape of the World Handicap System but is not it: there are no course or slope ratings, and three-hole rounds are scaled up, which makes short rounds swingy. **Open:** whether short rounds should count less, and a proper course rating from the generator's test golfers.
- **Photo:** stored as a 256 px JPEG in the browser's storage, per set of initials. It never leaves the device in this version. When accounts arrive, uploaded pictures of people will need moderation and a way to report and remove them before they are shown to other players.

## D-28 — Earned traits change input forgiveness, not physics (29 Nov 2026)

**Approved by:** creative director (chose "Earned touch + vision" from three options, with the numbers shown).

The brief says attribute dots describe play and never change the physics. That still holds: the same swing input always produces the same shot. What traits change is the input side (how wide the sweet spot is, how fast the click meter sweeps) and what the game shows (putting line length), the same kind of lever On Fire already pulls. Values are in `apps/web/src/game/traits.ts` and unit-tested.

**For multiplayer:** two players with different Touch are not on equal terms at the controls. Decide before ranked play whether traits apply there, or whether ranked uses the standard (level 6) feel for everyone.

## D-29 — A solid flagstick (29 Nov 2026)

**Asked for by:** creative director, twice ("sometimes the ball can clank off the pin"; "need the ball hitting flagstick not it just goes through it").

An engine change to ball behaviour, so recorded here: the stick is a cylinder 5 cm in radius (stick plus ball) and 2.1 m tall, in the hole for every shot but a putt. A strike happens at most once a shot, is deterministic, and is reported as a `pin` event. It can turn a shot that would have run through the green into one that stops by the hole, and occasionally the reverse. Golden hashes regenerated.

## D-30 — Patterns are bought once and worn anywhere (29 Nov 2026)

The creative director supplied pattern packs "for the store for balls, camos, etc". Rather than list every pattern as a separate shirt, pair of shorts and ball (336 items), a pattern is one purchase that unlocks six ways to wear it. (Later the same day, at his say-so, five more: printed on the cap, bucket hat, visor, beret and golf shoes. The base model comes with the pattern rather than having to be bought separately.) Prices by rarity: 250 / 500 / 900 / 1,600 / 3,000 rep. **Open:** whether the weekly drop should feature patterns (its generator is frozen for past weeks, see D-26, so that would start from a future week); pattern prices have not been play-tested against earn rates; "Graffiti" and "Toxic Waste" contain lettering and a hazard symbol, which is worth a second look before release.

## D-31 — Fan pack: likenesses of real brands and teams (29 Nov 2026)

**Decided by:** creative director, after I had left them out and said why. His reasons: the game is for him and his friends, nothing is being sold, and he will remove them if it goes public.

The models in question: seven team caps, six shoes, one pair of sunglasses and the cheese wedge hat. They carry real logos and product designs. The master prompt asks for original assets only, so this is a recorded exception, not a change to that rule.

How it is contained: every such model is flagged `fan: true` in `apps/web/src/game/gear.ts` and named neutrally in the game; their files are kept apart in `apps/web/src/assets/fanpack`; building with `VITE_FAN_PACK=0` leaves all of them out; they are not used on the website or in its screenshots, and the demo hosted on claude.ai is built without them (the GitHub Pages build, which is his own deployment, has them).

**Must happen before any public release, paid or free:** build without the fan pack (or delete the flagged entries and the `assets/fanpack` folder), and take legal advice if any are to stay. Note that the GitHub Pages build and the repository are already reachable by anyone with the address.

## D-32 — A golfer's leading strength changes play (29 Nov 2026)

**Asked for by:** creative director ("players' leading attribute should give them a nickname and a buff… like Derby Owners Club").

This departs from the brief's rule that attribute dots only describe and never change the physics, so it is recorded as his decision. The edges are small, fixed and listed in `career.ts` (`BUFF`), unit-tested, and shown to the player on the card. One of them, The Bomber's +5 yards, changes ball flight, through the same carry-bonus input On Fire uses; the engine itself is unchanged and shots remain replayable from their recorded inputs. The rest change input forgiveness or what is shown.

**Open:** balance has not been play-tested (The Bomber's edge is the only one that moves the ball); and, as with traits (D-28), whether edges apply in ranked play.

## D-33 — Trees stop the ball (29 Nov 2026)

**Prompted by:** creative director ("do trees have collision? seems like I go right through them"). Built while he was away, on the reading that the question was a request: the course data itself was commented "trees do not yet block the ball".

An engine change to ball behaviour. Plants are a trunk post and an upright ellipsoid crown, sized from one table (`plants.ts`) shared with the renderer. Crowns take speed and drop the ball; trunks, cacti and rocks bounce it. One strike per plant per shot, deterministic. Generated courses already keep trees at least 13 m outside every fairway, so a straight ball is unaffected; the generator's test golfers passed unchanged.

**To confirm with him:** that he wants this at all (one tuning value, `treesBlock`, turns it off), and how punishing a crown should be (`crownGrab`, now 0.85).

## D-34 — Accounts: tag and PIN, server holds rep and wardrobe (29 Nov 2026)

**Asked for by the creative director:** sign-in "where you can use email", but he also likes "the nba jam pin code"; rep and wardrobe go to the server first.

**Built:** the database side (`supabase/migrations/0001_accounts.sql`, run and exercised against a local Postgres), the game's client for it (`apps/web/src/game/account.ts`), and the PIN screen after the initials. The creative director made the Supabase project himself (`tee-jam`, in his tiny-mana-studios organisation, which my connection cannot see) and runs the migration from the SQL editor; the project's address and publishable key are in `account.ts`. The sign-in flow is tested in the browser against a stand-in server; it has not been tried against the real one from here.

- A **tag** (3–12 letters or digits, unique) and a **four-digit PIN**. A tag nobody has becomes a new account with that PIN. Email is optional and only stored, for PIN recovery later.
- The PIN is kept hashed. Five wrong PINs in a row lock the tag for five minutes, because four digits can otherwise be guessed.
- Tables cannot be read or written from outside; the game calls three functions (`teejam_sign_in`, `teejam_load`, `teejam_save`). Names are prefixed `teejam_` so they could share a project with other games.
- Signing in on a device that already has progress keeps whichever copy has more lifetime rep, whole. A new account takes the device's progress.
- Initials are the tag for now (the server allows up to 12 characters). The PIN is asked each visit, after the initials.
- Progress on a device belongs to the first golfer who signs in there; anyone else signing in on that device gets their own server copy, never the device's.
- Built with `VITE_ACCOUNTS=0` (the claude.ai demo, which cannot reach outside servers) or opened with `?accounts=off`, the game behaves exactly as before, on the device only. If the server cannot be reached, Enter carries on without signing in.
- The career card's stats and photo are still kept per device; only rep and wardrobe travel.

**Open:** the server trusts the game for rep and purchases, so someone who wants to can give themselves rep. That is fine among friends and has to change (rounds scored on the server) before ranked play or a public release. Whether tags stay three initials on screen or grow longer is his call.

## D-35 — Heat carries between rounds and visits; On Fire shows as steam (29 Nov 2026)

**Decided by:** creative director ("once your round is done the player when he plays again should still be on fire"; "not insanely in love with the player being this red, maybe make him steam a bit").

Momentum was already kept between rounds within one visit but was lost when the page was reopened. It is now saved on the device per set of initials and restored when the golfer is chosen. The rules for gaining and losing heat are unchanged (engine untouched). **Amended the same night at his word ("Ice cold should not carry over between rounds"):** a cold streak is cleared when a round starts; only heat carries. The red tint on the golfer is gone; steam puffs rise from his head and shoulders while On Fire. **Open:** heat is not sent to the server with rep and wardrobe, so it does not follow a golfer to another device.

## D-36 — Online leaderboards (29 Nov 2026)

**Chosen by the creative director** as the next feature after accounts.

- A board is per course: the built-in course is `mana-springs`; a generated course is its generator version, biome, seed and the loops played, so only golfers who played the same course over the same holes share a board.
- A board lists each golfer's best round (lowest to par, then fewest strokes, then earliest), of all time or since Monday. Boards can be read by anyone; only a signed-in golfer's rounds are added.
- The server checks a score is possible for the number of holes and takes at most one round per golfer every twenty seconds. It does **not** check the round was really played: like rep (D-34), scores are trusted from the game, which is fine among friends and must change before anything public or ranked.
- Database side in `supabase/migrations/0002_leaderboards.sql`, exercised on a local Postgres; the creative director runs it on the project.
- **Profile pictures (added the same day):** the career card photo is uploaded when signed in, shrunk to 128 px, and shown on the boards to everyone. Only a small JPEG data URL is accepted, on the server and again in the game before it is drawn. **Open:** there is no way to report or remove someone else's picture; fine among friends, needed before anything public.

## D-37 — Multiplayer starts as challenges played in your own time (29 Nov 2026)

**Chosen by the creative director** ("Ok go") from the options offered after leaderboards.

- A challenge is a finished round sent to another golfer's tag: the course (the built-in one, or a generated course's seed, biome, loops and generator version), the holes, and the score to beat. Fewest strokes wins; equal strokes is a tie.
- The friend plays whenever they like. Both see the result in the MULTIPLAYER menu; the one answering also sees it on the final screen.
- Wind, pins and anything else drawn from the round's own random numbers differ between the two rounds; only the course is the same. Making those match as well is a possible later step.
- A course from another generator version cannot be played as a challenge (it would not be the same course).
- Limits on the server: five unanswered challenges to the same golfer, thirty sent an hour. Scores are trusted from the game, as with boards (D-36).
- Not built: playing at the same time, more than two golfers, declining a challenge, any notice outside the game that a dare is waiting.

## D-38 — Accounts finished: stay signed in, change PIN, longer names, career on the server (29 Nov 2026)

**Chosen by the creative director** as the next piece of work.

- The session is kept on the device, so a golfer is signed in again on the next visit without the PIN. If the server no longer knows the session (PIN changed, signed out), they are asked again.
- OPTIONS → CHANGE PIN asks for the old PIN and then the new one; other devices then have to sign in again. OPTIONS → SIGN OUT hands the controls to the next golfer.
- **No email recovery.** Sending email needs a mail service set up on the server, which I cannot reach. A forgotten PIN is reset by hand with the SQL at the top of `0004_profile.sql`. Email is still an optional stored field for later.
- Names are 3 to 8 letters on screen (the server allows 12). Three initials remain the default look.
- Career stats and heat are saved to the server at the end of each round. On sign-in, whichever copy has played more holes is kept and the other brought level.

## D-39 — Weekly closest to the pin (29 Nov 2026)

**Asked for by the creative director:** "a weekly closest to the pin challenge, winner earns reps".

- The shot: a hole of the built-in course, 105 to 185 yards out on the hole's line, with a set wind. All three are drawn from the week's number, so everyone faces the same shot. Weeks turn over on Sunday (UTC) with the Drop.
- Only a ball that stops on the green (or in the hole) is measured. Five tries a day per golfer, counted on the server; a try is spent when the ball is put down, whether or not the shot is finished.
- The nearest ball of the week wins **1,000 rep** (my number; his to change). The server settles a finished week the next time anyone signs in and pays the winner on their next sign-in. This is the first rep the server hands out itself.
- Contest shots earn no other rep and do not change heat.
- As with boards, distances are trusted from the game (D-34, D-36).

## D-40 — One start screen, one clubhouse (29 Nov 2026)

**Decided with the creative director**, who asked whether the start menu should "just be the start menu" with the options inside the game, and answered the proposal by sending new title art with PRESS START TO ENTER painted in.

- The start screen has no menu. Any key or tap goes in: to the initials (and PIN) when they are not known, otherwise straight to the clubhouse.
- The clubhouse replaces both the old title menu and the old Arcade Play lobby. Four panels: PLAY, COMPETE, MY CAREER, PRO SHOP. OPTIONS is a small button; EXIT returns to the start screen.
- PLAY and COMPETE are panel menus of three each. Nothing is reachable from only one place any more.
- The old title art, with five buttons painted into it, is replaced by the new art.

## D-41 — Heat lasts one round (30 Nov 2026)

**Decided by:** creative director ("No, on fire and heating up shouldn't carry either"), after first asking for On Fire to carry (D-35) and then for Ice Cold not to.

Every round and every contest shot starts with no heat and no cold spell. This replaces D-35's carry-over; the steam (instead of the red tint) from D-35 stays. The engine's rules for gaining and losing heat within a round are untouched.

## D-42 — The female golfer: same skeleton, scaled to his hip height (30 Nov 2026)

**Asset from the creative director** (`Meshy_AI_arcade_golfer_female_rigged…glb`, a Mixamo rig with the same 24 joints in the same order as his golfer).

- She is built by `tools/build_body.py`: joints renamed to his names by position, everything scaled by 1.055 so her hips stand where his do. The swing poses place the hips and hands at fixed heights; without the scale her legs would have to stretch. Her proportions (narrower shoulders and hips) are kept. The cost: she stands about as tall as him (1.79 m).
- One rig serves both: it swaps joint rest positions, mesh and skin when the choice changes. Worn models are re-attached at her joints. The clothes painter uses her own region map.
- The choice is a free wardrobe slot, GOLFER (HIM / HER), saved with the rest of the locker (and so with the account).
- **Open:** worn models (hats, chains) were fitted on him; they may sit a little off on her. Shoes follow her foot joints and are sized to her foot length (added the same day). The golf skirt model he also sent is not used yet.

## D-43 — Skill levels, bought with rep, that change the ball (30 Nov 2026)

**Decided by:** creative director. He asked for skills that "should affect play", with everyone starting on 1 in each and 3 to spend. From options he chose skills that change the ball (not only the controls), builds that count in every mode, and the performance dots kept as "form". On earning, he first picked a point per 1,500 rep earned, then the same day settled on levels bought with rep: "very expensive", and dearer each time ("every time you buy power block it goes up"). Levels bought cannot be sold back.

This deliberately departs from the brief's line that attributes "describe demonstrated player ability rather than automatically modifying gameplay physics". The brief's other line, that new players must be able to beat experienced ones on execution, is why the effects stay modest.

- **Prices** (`LEVEL_PRICE` in `apps/web/src/game/skills.ts`). After 3 free levels, reaching level 2 costs 1,000 rep, then 1,500, 2,000, 3,000, 4,000, 5,000, 6,500, 8,000 and 10,000 for level 10. That is 41,000 to max one skill and 246,000 for all six. A level bought on the current visit to the card can be taken back for its rep, to undo a slip; otherwise levels are kept.
- **Effects** live in the same file as fixed numbers (`AT_TEN`), rising evenly from nothing at level 1 to the full amount at 10. The card prints them, so no effect is hidden.
- **Where they act.** Accuracy, Putting and Consistency scale the swing's errors before the engine sees the shot. Power adds to `carryBonus`, the same lever On Fire uses. Ball Control scales the shaping and spin inputs. Recovery is a new optional engine input, `ShotContext.lieReliefMil`.
- **Engine changes:** `lieReliefMil`, which takes back part of a bad lie's speed, spin and mis-hit penalty, and spin-bias and in-air spin limits raised from ±1000 to ±1500 so Ball Control's extra isn't clipped at full taps. Inputs inside the old limits behave exactly as before, so the golden hashes are unchanged.
- **Determinism** holds: a skill build is an input like any other, and the same inputs give the same shot.
- **Storage.** The build is stored on the career (`skills`), so it syncs with the account; rep paid goes through the usual rep save.
- **Open:**
  - The prices have not been play-tested against how fast rep comes in. Skills now compete with the Pro Shop for the same rep.
  - Whether competitive modes should later level everyone (as D-28 also asks for Touch).

## D-44 — Fair duels and fair play (30 Nov 2026)

**Asked for by:** creative director ("fairer duels"; on cheat-proofing: "not sure what you'd do here but go ahead").

**Duels.** A challenge now carries the seed of the round that set its score (`CourseSpec.round`). The golfer answering it plays every hole in the same wind and draws the same luck from bad lies, since bad-lie luck now comes from the round seed rather than the golfer's initials. Pins were already the same, because they come from the course. Challenges sent before this have no seed and play in wind of their own.

**Fair play: the server no longer believes whatever the game sends** (`supabase/migrations/0006_fair_play.sql`). The game runs on the player's own machine, so this can't stop a determined cheat, but it makes faking obvious things slow and visible:

- A score needs a round ticket, which the game asks for when a round starts. A ticket is only good at least 20 seconds per hole after it was issued, and only once.
- A score's implied par must be 3 to 5 a hole. This applies to challenges too.
- Rep can grow by at most 2,000 at once plus 300 a minute since the last save. More than that is cut back, not refused, and the game adopts what the server kept. For ten minutes after an account is made, any rep the device already had comes in without limit. The weekly pin prize is now paid by the server.
- A skill build must have been affordable from rep earned: the cheapest possible cost, with the three dearest levels counted as the free points, must not exceed career rep earned.

**Rollout.** The game works with the server before and after this SQL runs. Without tickets it posts scores the old way.

**Open:** a rate fast enough for honest play has not been measured against real rounds.

## D-45 — Hole in one: 5,000 rep (30 Nov 2026)

**Asked for by:** creative director ("if you get a hole-in-one it should be a lot of rep").

5,000 rep, half the price of a skill's top level, against 400 for an albatross and 150 for an eagle. The server's rep check (D-44) now allows 7,000 at once instead of 2,000, so a hole in one on top of a round's rep is never cut back (`0007_hole_in_one.sql`).

## D-46 — Closest to the pin on the main menu (30 Nov 2026)

**Asked for by:** creative director (players had trouble finding the daily shot under Compete).

It is a fifth clubhouse panel, after Pro Shop, so the existing panels keep their places. When signed in, it shows a badge with the tries left today. It stays in Compete too, and BACK returns to wherever it was opened from.

## D-47 — Four daily challenges, top three paid, ties shared (30 Nov 2026)

**Decided by:** creative director. He chose Target Practice and Long Drive from the options I offered, then refined them:
- He suggested "a longest drive to the bullseye", which became Bullseye Drive.
- He set Target Practice as "3 different distances, 3 shots at each, 9 shots total", scored by bullseye ring.
- He chose to pay the top three, with "ties get split, rep points shared".

**Long Putt**, added the same day at his suggestion ("closest to the pin for putts").

**Rules** (`apps/web/src/game/dailies.ts`, tested):
- **Target Practice:** rings at 75, 125 and 175 yards scoring 50 / 25 / 10 within 2.5 / 6 / 12 yards of the middle, with three balls at each distance.
- **Bullseye Drive:** total yards plus 50 / 25 / 10 within 8 / 16 / 25 yards of a bullseye 290 yards out. It scores nothing if the ball finishes off the fairway and outside the rings.
- **Long Putt:** one putt from a spot set for the week, 35 to 65 feet from the par 3's cup, moved in until it is on the green. It scores 3,000 less the centimetres from the cup, so it ranks like the others, and holed scores 3,000. Putts have no wind.
- All are scored where the ball stops. Targets and drive are played on Mana Springs' long par 5.
- Wind is set per challenge per week, so it is the same for everyone all week.

**Server** (`0008_daily_challenges.sql`):
- Five tries a day per challenge.
- Each golfer's best score counts for the week.
- Weekly payouts of 1,000 / 500 / 250. Golfers tied on the same score share the prizes for the places they cover, so two tied for first get 750 each and the next golfer is third.
- Payouts go straight into rep on the server, and are collected on sign-in through the existing `teejam_ctp_claim`.
- Closest to the Pin moves from its single 1,000 prize (0005) to the same top-three payout for weeks not already paid.

**Open:** scores are reported by the game, as with Closest to the Pin; the server bounds them (450, 700 and 3,000) and allows one result per try within 15 minutes.

## D-48 — Light from the cup while putting (30 Nov 2026)

**Asked for by:** creative director (on long putts the hole is "an absolute guess"; he asked for "a light shine out like a tracer, maybe custom, or leave the flag in").

I chose the light over leaving the flag in: a 3.2 m shaft rising from the cup, brightest at the hole, in the aim line's colour, so the existing AIM LINE items in the Pro Shop make it customisable. The flag still comes out on the green. He also said he wasn't keen on the flyover and top view when putting, so those buttons are hidden for putts; the keys still work.

## D-49 — Graphics: performance first, looks a close second (30 Nov 2026)

**Asked for by:** creative director ("push graphics as much and make it as mobile friendly as possible"; "performance first but looks a close 1st too"). He approved four items: grass detail, sky and light, contact shadows, and phone auto-quality.

- **Every effect is per pixel on surfaces that are already drawn.** There are no new passes, no shadow maps and no post-processing. Grass blades are one extra texture read faded by distance. The sheen is one dot product. The sun glow is a few powers on the sky dome. The golfer's shadows are two textured discs. Real-time shadow maps were ruled out: on phones they cost more than everything else here put together.
- **The drawn sun is lower than the light.** The sun is drawn about 18° up on the light's bearing, while the light falls from about 58°. A sun at 58° would never be in a golfer's view, and lowering the light itself would lengthen every shadow and change the look of all three courses.
- **Auto-quality only changes resolution.** Scenery detail stays where it is, because switching detail rebuilds the course and would hitch. Resolution steps down when the median gap between frames is over 25 ms, measured over 60-frame windows, so one hitch costs nothing. The floor is 0.75 CSS pixels. Resolution climbs back only after four quick windows in a row, and never into a ratio that already proved too slow. A step down that does not help is undone (the frame rate is capped by something else). Auto-quality is off in automated test browsers, which draw in software, so their screenshots stay sharp. `?autoq=1` turns it on in a browser test. The stepping logic is its own class (`quality.ts`) and is unit-tested with simulated frame times, because software drawing in CI can be slower than one frame a second.

## D-50 — Bunkers cut into the ground, and smooth surface edges (1 Dec 2026)

**Asked for by:** creative director, with photos of real courses. "The fairway to rough transitions look terrible … on a course they almost hard line to each section." "Most sand pits have negative elevation or a downhill slope with a lip."

- **Edges (looks only).** Play still reads surfaces from the engine's 1 m cells. For drawing, the engine now also exports `edgeDistances(spec)`: signed distances to the exact shapes the cells are classified from (bunker circles, green and fringe ellipses, tee boxes, fairway bands, the waste line). Built courses carry their spec so the renderer can use it. Within 7 m of a change of surface, each texel of the surface map (two per metre) is laid from those distances, ramped over a metre in the classifier's order. The shader then cuts the fairway, first-cut, green and sand edges crisp along the middle of the ramp. A first attempt used distance fields of the cells themselves, but those kept a faint staircase along shallow-angled edges. Measuring every texel of a 720 m course takes about 0.3 s on a desktop. Only edge texels are measured, so it costs a fraction of that.
- **Bunkers (a change to play).** The engine's ground now has a steep face (1.8 to 3.2 m wide), a floor 0.6 to 1 m down, and a grass lip reaching 2.6 m out. The lip is 0.12 m high, rising to 0.4 m on the side facing the green, and fades to nothing on a green. Faces and lips are sized for the 2 m height grid. A finer grid would quadruple the ground's triangles, too costly on phones. The sand itself (where a ball counts as in the bunker) is unchanged.
- **Generator version 3 → 4.** The scripted golfers that vet every generated loop play on this ground, so the same seed can now give a different course. Bumping the version keeps dares fair: a dare made on version 3 is refused as "from an older version" rather than played on different ground. It also means generated courses' leaderboards (keyed by version) start fresh. The old entries stay in the database under `g3`. Mana Springs (quick play) and the daily challenges are built by hand, so their boards keep going, though their bunkers take the new shape. The golden hashes for m2 (full shots) and m3 (course generation) were regenerated.

## D-51 — The cup light replaces the flagstick (1 Dec 2026)

**Asked for by:** creative director. "I love what you did with the light out the hole on the putting. I wonder if we do that for all holes and lose the pin? The pin is still misbehaving on approach shots by floating in the air … and players can customize them in the Pro Shop."

- There's one light, at the hole being played. It's shown from the hole's intro through to the hole-out, and hidden in menus and in the two challenges with painted targets. Other holes show only their cups.
- It's life size (3.2 m) within 22 m. Beyond that it scales with distance, up to 8×. In flight it may only shrink, so a rising camera doesn't make it grow. The distance tag sits two-thirds of the way up it.
- The flagstick model (which scaled up to 5× and looked like it floated) is no longer loaded.
- The Pro Shop has a new slot, "light", with its own items. The free default follows the aim line's colour, so nobody's game changes colour unasked. Disco cycles its hue in the frame loop. Old saved lockers get the default (repairLocker fills missing slots). The server doesn't check items, so no SQL is needed.

## D-52 — Graphics pass three: trees, glow, crowd shadows, haze (1 Dec 2026)

**Asked for by:** creative director, who chose all four from a list ("even more chance to improve graphics without sacrificing playability?").

- **Trees:** the studio tree models moved to a node material. Colour scales from 0.58 at the foot to 1.04 at the top. A vertex sway of up to 0.22 m at the crown, scaled by height² in the model's own 0–1 space (positionGeometry: three applies the instance transform before positionNode, so positionLocal is already in metres), runs on `time` plus the instance index. Both are in the shader, so they add nothing per frame on the CPU.
- **Glow:** three's RenderPipeline with a bloom node (strength 0.5, radius 0.35, threshold 0.9), so only near-white things glow and the sky doesn't. It's drawn only while auto-quality has never lowered the resolution. The first step down turns it off, and the ceiling rule (D-49) means it never comes back on that device. It's off in automated browsers unless `?glow=1` or the `glow()` test hook is used.
- **Crowd shadows:** one instanced soft disc per spectator (0.42 m, 45% black), nudged away from the sun.
- **Haze:** linear fog from 160 m to 1450 m (previously 420 m to 1700 m).

## D-53 — Who's online (1 Dec 2026)

**Asked for by:** creative director. "A who's online so you can challenge fellow Tee Jammers."

- **Presence is a heartbeat, not a live connection.** `teejam_ping(token, doing)` is called once a minute while the tab is visible and the golfer is signed in. It stamps `seen_at` on the player and keeps `doing` to 40 sanitised characters. `teejam_online(token)` lists others seen in the last 3 minutes, up to 30, most recent first. Supabase Realtime presence was the alternative. A heartbeat needs no extra connection or library, costs one tiny call a minute, and fits the "only RPC functions" rule (D-34).
- **Daring someone online reuses the existing dare.** It opens the challenge screen with their tag filled in, so the player still confirms with Enter, and it sends their last round, the same as typing the tag. There's no separate invite system.
- Listing requires being signed in (a valid session). Tags and photos are already public on the leaderboards, so `doing` is the only new thing shared.

## D-54 — Motion-captured swings from Mixamo (3 Dec 2026)

**Asked for by:** creative director, who sent nine Mixamo golf animations ("here are some golf animations").

- **Converted once, offline.** `tools/convert_mixamo.mjs` reads the FBX files with three's FBXLoader and writes `apps/web/src/assets/golfer/clips.json` (about 96 KB): for every frame, each joint's world turn away from the mocap's T-pose, turned a quarter round so the target is at +x, plus the hips' place and where each hand is from the top of the spine. Only the converted data is in the repo, not the FBX files. Mixamo's licence allows its animations in games, including commercial ones; it doesn't allow handing out the raw files.
- **Retargeting at run time.** Our rig rests in an A-pose with wider shoulders; the mocap's rests in a T-pose. For each body the rig works out, once, the turn taking each of our bones to the mocap's rest direction, and applies the mocap turn on top. Positions come from our own bone lengths (forward kinematics from the hips), then the whole body is shifted so the lower ankle is at its rest height.
- **Hands and club.** Joint turns alone leave the hands about 15 cm apart, because the shoulders differ. So the left hand is reached (two-bone IK, as before) to where the mocap's left hand is relative to the chest, and the shaft follows the mocap hand's turn. At address the shaft is aimed so the head just touches the ground, and that direction is stored in the hand's own frame; the ball is placed at the head. The right hand closes on the grip below the left, as in every other pose.
- **Where the hands go (revised the same day).** Reaching the left hand to the mocap's chest-relative position left our elbows bent about 60° at address (our shoulders are wider and our arms longer for our height). Instead the mocap's turns on our own bones put each hand where its arms would, elbows bent as much as the mocap's; the two hands then meet halfway, spaced as the mocap's were. Up to impact the lead arm is then pushed out to 98.5% of its length (a golfer's lead arm is straight), easing off over the next few frames into the finish.
- **Which clips, and when.** Driver and iron: Golf_Drive. Wedge: Golf_Chip_1. Putter: Golf_Putt. The backswing maps pull-back 0 → 1 onto address → top. The follow-through maps 0 → 1 onto impact → finish. Impact isn't taken from the clip's own mark (a frame or so early for our longer arms): the rig finds the first frame after the top where the head comes back to the ball, per club and body.
- **Not changed:** timing, power and everything the engine sees. The swing is looks only. Celebrations and walking keep the hand-made poses. The other clips (Putt_Victory, Post_Shot, Bad_Shot, Pre-Putt, Drive_1, Golf_Chip) are not used yet.

## D-55 — A green takes the skid out of fast landings (3 Dec 2026)

**Asked for by:** creative director. "From fairway to green with 2 clicks up roll the ball is like a rocket ship, this needs to be fixed."

- **What was wrong.** Landings keep 1 − grab × steepness of their forward speed, so a shallow, part-power approach kept most of it; the green's low rolling friction (set for putting) then let it run 30 to 70 m (a 70% 5-iron: 73 m). In-air roll multiplied that by up to 1 + 0.9 × 1.5.
- **The fix.** After every landing on a green, forward speed v becomes v ÷ ⁴√(1 + (v / 5)⁴). Below about 3 m/s it barely changes (full short irons and wedges stop as before: a full pitching wedge still runs about 3 m); far above 5 m/s it settles near 5, which rolls about 13 m on a green. Air roll still adds run, but within that. Only sqrt is used, so it stays deterministic across browsers. Putting is unaffected (no landing). A soft knee rather than a hard cap keeps more speed meaning more run, so shots still differ.
- Measured run-out on a flat green (no air spin → two Up taps), before: 7-iron at 70% 34 → 79 m, pitching wedge full 3.2 → 8.6 m. After: 12.5 → 13.3 m, and 3.1 → 7.1 m.
- **Generator 4 → 5.** The scripted golfers that vet generated loops play by these rules, so the same seed can give a different course. As in D-50: dares on version 4 courses are refused as "from an older version", and generated courses' leaderboards start fresh (old entries stay under `g4`). The engine version changes on its own (it hashes the tuning). Golden hashes m2 and m3 were regenerated.

## D-56 — The male golfer replaced by a Meshy model, at his own size (3 Dec 2026)

**Asset from the creative director** (`Meshy_AI_Stylized_Golfer_Rigged_20261203_animate.glb`): a stylized golfer with modelled clothes, Meshy's Mixamo-named 24-joint rig in the same order as ours, T-pose, 36k triangles, a 2048 base-colour texture and a 4096 normal map.

- **Built with the existing pipeline** (`extract_skin.mjs` → `build_body.py` → `bake_body_regions.py`), replacing his body, skeleton, skin and region map. The normal map isn't used (the golfer's material has no normal map). The skin is shipped at 1024 like the others for now.
- **Not scaled to the old hip height.** D-42 scaled her so the hand-made poses' fixed heights fitted. The motion-captured swings fit any leg length (the feet set the height), so he keeps his 1.80 m; stretched to the old hips he'd have stood 2.15 m. `build_body.py` gained `--keep-size`. The mocap's hip moves and hand spacing are scaled by his hip height over the mocap's.
- **The clothes painter works in the old golfer's heights** (waist 1.03 m, neckline 1.455 m). Rather than giving every body its own constants, the region baker now stores heights moved, piece by piece between joints, onto the old golfer's joint heights. For a body built at its own size, its belt line can be named (`bake_body_regions.py <folder> <belt height>`; 1.004 m for him), and it is pinned to the old waist. Heights measured off the new texture put the shorts, belt and shirt hem where the painter expects them.
- **Ankles grounded one by one.** Meshy's rig has its right ankle joint 3 cm lower than its left; the mocap pose now lifts the body until the lower of the two ankles, each against its own rest height, is back at rest height.
- **Model shoes still work.** His modelled sneakers are shrunk inside a Pro Shop shoe model like the bare foot was.
- **Four more (same day).** The studio's African American, Asian, Indian and Mexican golfers (Meshy FBX exports) are built the same way: `tools/extract_skin_fbx.mjs` is the FBX twin of `extract_skin.mjs` (Meshy's FBX names the joints as ours; it also takes Mixamo names), then `build_body.py --keep-size` and `bake_body_regions.py <folder> auto`, which finds the belt line from the texture (top of the shorts to the bottom of the shirt). They're bodies `m2`–`m5`, Pro Shop items `body-him-2`…`5`, named "Him 2"…"Him 5" (placeholders until the studio names them). The Asian golfer is 1.71 m; the rest are 1.80 m. They add about 1.1 MB each to the site, fetched only when chosen.
- **Fits are measured against the golfer they were made on.** Hats, chains, shoes and the skirt were fitted on the first studio golfer, whose skeleton is kept as `fit_skeleton.json`. Every body (now including the new "him") has its hats and shades moved with the top of the head, chains with the neck, and shoes along and sized to the foot, relative to that skeleton.
- **Skin tones against each body's own skin.** `paintBody` takes the body's skin colour (measured by the baker); a tone scales the skin by tone ÷ that colour, so the same tone comes out the same on every golfer.
- **Three more women (same day):** African American, Asian and Indian female golfers (Meshy GLB), bodies `f2`–`f4`, items `body-her-2`…`4` ("Her 2"…"Her 4"; the first is now "Her 1").
- **Her too (same day).** The studio's new female golfer (`Meshy_AI_Stylized_Female_Golfer_Rigged…glb`) replaces D-42's at her own size (1.70 m), with D-42's scaling to his hips dropped. The belt finder now takes any non-white shorts (hers are navy) and a slightly blue-white shirt.
- **Open:** the textures' khaki shorts count as skin to the painter's colour test, so a skin tone also tints them a little when no Pro Shop bottoms are worn. The old male body is in git history.

## D-57 — Fitting by the mesh, a waggle, and dances (3 Dec 2026)

**Asked for by:** creative director: "SHOES ARE ALL JACKED UP", "HATS LOOK REALLY OFF", "can players have a little waggle before they hit so they're not statues", and seventeen Mixamo dances as "celebration movements".

- **Fits by the mesh.** `tools/measure_fit.py` writes each body's `fit.json`: the box its head (vertices weighted mostly to the head joints) and each foot fill at rest, ignoring the outer 1%. `fit_reference.json` is the same for the golfer the gear was made on. A hat or shades moves from his head top-centre to this body's and scales by head width; a shoe moves from his heel (middle of the foot, on the ground) to this body's and scales by foot length. If a foot's box is less than 85% of the other's length (a rig that weights a heel to the leg), the other foot, mirrored, stands in. Chains still follow the neck joint.
- **Waggle.** At address the pose comes from the swing clip at 6.5% of the way to the top (10% for the putter), eased out and back twice over 1.5 s, every 4.6 s. Automated browsers hold still so their pictures repeat (a test hook holds a point in the waggle).
- **Dances.** `tools/convert_dances.mjs` converts fifteen of the seventeen (one was a half-second fragment, one a duplicate): the first 3.6 s at 15 fps, the dancer facing the camera, hips moves relative to the start. That's 500 KB (145 KB compressed), in its own file, loaded the first time a dance plays; until then the fist pump stands in. The rig poses a dance like a swing (each body's A-to-T correction), scales hip moves to the golfer's height, and only stops feet sinking into the ground (jumps stay jumps). Short dances loop. The club is hidden while dancing. Which dance plays is random (looks only, not part of the shot).

## D-58 — Tee times: multiplayer by 4-digit code (3 Dec 2026)

**Asked for by:** creative director. "Initials are tough to remember … you start a tee time (room) with code then invite." He chose codes over a friends list.

- **A tee time is a course, holes and a round seed, with a code.** `teejam_game_create` picks a random 4-digit code no live tee time holds (leading zeros allowed), valid for 7 days, then free for reuse. Starting one in the game builds a fresh course first (country and 3/6/9 holes chosen), so the tee time has a name; its spec carries its own round seed, so everyone gets the same wind and bad-lie luck, as dares do (D-44).
- **Still asynchronous.** Everyone plays in their own time; there is no live room. The board keeps each golfer's best round (fewest strokes, ties to whoever got there first). The leader other than you is shown as the target while playing.
- **Server:** `teejam_games` and `teejam_game_scores`, reached only through `teejam_game_create`, `teejam_game_open`, `teejam_game_score` and `teejam_games` (D-34's functions-only rule). All need a signed-in session. Scores are checked as dares are (strokes within the holes' range, a par a real course could have). Twenty tee times an hour per golfer at most.
- **Kept:** tapping a golfer under Who's Online still dares them with your last round (no typing), and existing dares still show. The type-a-tag CHALLENGE A FRIEND entry is gone from the menu.
- **Open:** a 4-digit space holds 10,000 live codes; at 40 failed random picks the server answers 'full'. Far beyond a friends-and-family game.

## D-59 — Standing taller, and the putt-victory reaction (3 Dec 2026)

**Asked for by:** creative director ("the player looks a little hunched"; and yes to using the reaction clips).

- **Posture.** After the mocap's joint turns are applied, each spine joint keeps only part of its bend from the joint below it: lower spine 65%, middle and upper 55%, neck 60%, head 80%. The hips' own tilt (the hinge at the waist) is untouched, and the shoulders turn with the chest. Hands are still reached to the mocap's, and the club and ball are fitted at address as before, so only the posture changes. At address with the driver the head sits about 7 cm further back and 3 cm higher.
- **Putt victory.** Golf_Putt_Victory from 2.2 s for 3.8 s (the crouch, then the arms up) is converted with the dances (it shares their file and their FK-only playback, club down) under the name `victory`, never picked at random. A putt holed from over 9 m that isn't a birdie or better gets it, with the golfer camera; birdies and better keep their fist pump or dance.
- **Not used yet:** Golf_Post_Shot and Golf_Bad_Shot (long clips with walking about; after a shot the camera follows the ball, so they'd rarely be seen), Golf_Pre-Putt, Golf_Drive_1 and Golf_Chip.

## D-60 — The Celestial club set tried as the default clubs, then put back (3 Dec 2026)

**Asked for by:** creative director, who sent `Meshy_AI_Celestial_Golf_Club_Set…zip` and chose to make it everyone's clubs (over a Pro Shop set). After a side-by-side of the test pictures (the Celestial driver read as a lumpy chrome shape up close; at game distance the irons and putter were hard to tell apart) he chose to keep the default clubs. **What stays:** the clubs' Phong material (shininess 60) for highlights, and setLie taking each club's hosel (the default clubs' is 87%) and measuring the shaft just short of it. The conversion tools stay for a more detailed set.

- **One model, fourteen clubs.** `tools/dump_mesh.mjs` unrolls the FBX; `tools/convert_clubs.py` splits it into its pieces (no shared vertices), left to right: driver, two woods, irons, wedges, putter. The game uses club 0 (driver), 6 (a middle iron), 11 (the widest wedge) and 13 (putter).
- **Into the game's club format** (one unit long, butt at 0, head at the far end, square to the shaft): each head is found by where the club first widens past a grip, turned so its long axis lies across the shaft (Meshy models them already angled, and the rig sets each head's lie for the golfer at load), sized toe to heel to 16% of the club for the driver, 12–14% for the others (keeping its shape), with its top at the club's end; the shaft stretches to meet it and the grip and shaft are thinned by half (they were bat-thick). Where each head starts is in `clubs.json`, and setLie now takes it instead of a fixed 87%. All four share one skin (`clubs.jpg`, 1024).
- **Drawn at true thickness** (the old clubs were drawn 1.2× thicker so the thin shafts read), with a Phong material (shininess 60) for highlights. The driver is now set like the irons (its head is modelled as a flat L like theirs, not as a block).
- **Open:** the models are low in detail (about 250 triangles a club). The HUD's club pictures are still the old clubs.

## D-61 — The rack clubs become the default clubs (3–4 Dec 2026)

**Asked for by:** creative director, who sent `golf-club.glb` (three clubs standing upside down in a wooden rack: a black blade putter, a white iron and a sky-blue driver, coloured grips, about 15,000 triangles) and asked to see them in game beside the default clubs. **Decided:** after the side-by-side (and the facing fix below) he chose them: "rack club looks better use them". They are everyone's clubs.

- **Picked out of the rack** by `tools/convert_rack_clubs.py`: the grips are the three tall thin pieces standing in the cups; every other piece above the cups and no wider than a head goes to the club whose shaft it lies nearest. The rack (base, post, crossbar) and the cups are left out.
- **Not mirrored.** The first try mirrored each club front to back, reasoning that its faces were on the wrong side for the rig; in game that turned every face away from the ball (he spotted it: "You have the clubs backward"). The rack's clubs are right-handed as modelled, and go in as they are.
- **Into the game's format** as D-60's converter does: squared about the head's lowest point on the shaft, sized toe to heel to 15% of the club (driver), 12–13% (the others), top at the club's end, the shaft stretched to meet it; the shaft and grip are drawn 1.4× the model's thickness so they read at game distance. Hosels in `clubs.json`; one skin, `clubs.jpg` (the model's own colour map at 1024; its normal and metal maps aren't used).
- **No wedge in the rack:** the wedge is the iron, its head a little bigger, with the putter's yellow grip.

## D-62 — Fists wrap a slanted grip off the palm; the wrist bends to the shaft (3 Dec 2026)

**Reported by:** creative director ("Hands are waaaaaaaay off"), with a picture of an open hand beside the grip. The CI hand shots showed it on every golfer since the new bodies.

- **Cause.** closeFists rolled the fingers round a centre 15% of the hand's length (about 2.5–3 cm) out from the wrist joint's palm plane. The studio's hands are about 5 cm thick, so that centre sat just inside the palm: the shaft (put through it) ran through the hand, and the fingers' inner side, given a radius near zero, collapsed. The curl's axis also lay square across the hand, while the shaft meets the hand nearly along the forearm (about 33° off it at address), and the rig only twisted the hand about the forearm, so the shaft ran down the length of the hand and out past the fingertips.
- **Grip line.** The grip's middle is now a grip's radius (9% of the hand's length, about 1.75 cm) out from the fingers' palm surface (the 95th percentile of their palm-side depth). Each finger point rolls round it at its own depth, with the angle set by the finger's middle depth ×1.4 (so the tips come back over the grip) up to 4.2 rad. The knuckle line is slanted, 0.7 m further from the wrist per metre toward the thumb, so the grip runs diagonally across the fingers, from the little finger's root toward the index finger. The fist's `thumb` direction is that slanted line.
- **Wrist.** After the twist about the forearm (half taken by the forearm, as before), holdShaft bends the hand at the wrist by the smallest turn that lays the fist's grip line along the shaft. At address that's about 20°.
- **Not done:** the thumb is still left straight (it points about 35° off the shaft, not laid along it).

## D-63 — Easter egg: fixing pitch marks (4 Dec 2026)

**Asked for by:** creative director ("if you hover over your divot you can FIX IT!").

- **What counts as the divot:** the pitch marks of D-55's hard green landings, the only marks the game leaves.
- **How:** with a mouse, passing over a mark while aiming fixes it (pointer not locked, no swing under way). A finger or pen fixes one with a tap on it, which then starts no swing. A mark counts within 16 px of its middle, or its own drawn size if larger.
- **Look:** a gold two-pronged repair tool (drawn about 2.5× life, like the hands, and lit flat gold rather than as metal, which drew dull brown without reflections) goes in at the pushed-up lip, levers back, and lifts out; the dent shrinks and fades and a gold glint ring spreads. About 1.1 s.
- **Reward:** a callout only (no score, money or XP): the first ever, then a running count for the round, lines in turn, and "HONORARY GREENKEEPER" every 25 in a lifetime (kept in this browser's storage). Presentation only; the engine and the replay never see it.
## D-64 — Landmarks: the studio's buildings and creatures, placed clear of play (4 Dec 2026)

**Asked for by:** creative director ("make the courses now better without affecting game play"), with the models he made in Meshy on 28 Nov: clubhouse, starter shack, rain shelter, stone bridge, windmill, lighthouse, medieval castle, giant volcano, Nessie, alligator, pterodactyl and UFO.

- **Presentation only** (`apps/web/src/game/landmarks.ts`). The engine, the replays and the course hashes don't change. Placement is a pure function of the course data (its holes, ponds, surfaces and id), so it is the same everywhere.
- **Never in play.** Each hole's line of play runs tee → route → green → 45 m past the green. Every landmark keeps CLEAR = 75 m plus its own radius from every line. The exceptions are the tee-side buildings, which stand behind their own tee (never ahead of it), at least 8 m plus their radius off its line, and still 75 m from every other hole. They stand only on rough or out of bounds (and on the desert's open sand), on ground that isn't steep under their plot, inside the course with a margin. Trees on a building's plot are left out of the drawing (trees don't block the ball: CourseData.trees).
- **What goes where:**
  - **Loop 0:** the clubhouse (9 m tall, about 21 m across) 32–80 m behind the first tee, facing it, and the starter's hut (4.2 m) 2–14 m behind and 12–24 m to one side.
  - **Rain shelters (4.5 m):** beside the first tee of loops 1 and 2, and beside hole 3's tee on 60% of loops.
  - **Skyline, one per loop:**
    - parkland: windmill (22 m) / castle (30 m) / windmill;
    - links: lighthouse (40 m, on its rock, out at sea 90 m past the edge) / castle / lighthouse;
    - desert: UFO (20 m across, hovering 70 m up, 260 m out) / pterodactyl (10 m span, circling 170 m round at 85 m) / UFO.

    The skyline piece on open ground goes where the most tees look toward it (180–700 m off, within 35° of the hole's way), then where it is furthest from play.
  - **Nessie (9 m):** on links, 160 m out at sea, on loop 1 and on 35% of the others. She drifts along the shore and is under for about a third of each 50 s.
  - **Alligators (3.4 m):** on up to two pond banks per course (not links), each at the bank's spot furthest from play (at least 14 m), facing the water.
  - **Desert skyline:** the volcano (280 m across, about 240 m tall) is the sixth backdrop model.
- **Models:** the GLBs (3.7 million triangles each, or so) were cut with tools/simplify_model.py to 5,000–14,000 triangles, with 1024 textures (`assets/landmarks/`, 4.8 MB in all). Every model's front looks along +z.
- **Not used yet:** the stone bridge (it needs a creek to cross, and the generator makes ponds). It will go in when water does.
- **Tests:** placement is the same every time; across 54 loops none stands in play (buildings 75 m from other holes' lines, tee-side ones off their own line, gators 14 m); at least 80% of first loops get the clubhouse and the hut, and 80% of loops a skyline piece. CI frames each landmark of the first loop of every biome (`23-<biome>-landmark-…`).

## D-65 — Toes take their foot's correction; feet measured from the address frame (4 Dec 2026)

**Reported by:** creative director ("the feet still look funny almost like pointy elf shoes"), with a picture: the front of each sneaker turned up.

- **Cause.** The A-to-T correction (fixFor) turns each of our bones' rest line onto the mocap's. Our rigs have no toe tip, so a toe's line was taken as its foot's (ankle → toe base, sloping about 34° down), and that was matched to the mocap's toe line, which is level. Every toe was turned up about 40° relative to its foot in every frame of every swing (measured from clips.json: 40–42° at address), and the shoe's front curled.
- **Toes.** A ToeBase now takes its foot's correction, so it bends from the foot only as much as the mocap's toe bends from the mocap's foot: 0–5° at address, about 30° for the trail foot in the finish of the drive and the chip. This also applies to the dances.
- **Feet in the swings.** The mocap's feet slope further down than ours (39° against 27–34°), which tipped ours onto their toes at address. In the swing clips each foot and toe is now taken relative to the clip's first frame (address), when our feet are at rest, flat. From there they move as the mocap's do.
- **Test pictures:** `05i-feet-address` and `05i-feet-finish`, the feet close up.

**Bigger (4 Dec, later):** he found the buildings small ("houses look small"), so they were made about 1.55× bigger, with their plots and search ranges grown to match:
- clubhouse 14.5 m tall (about 32 m across), 40–110 m behind the first tee;
- starter hut 6.6 m and rain shelters 7 m, 14–28 m to the side;
- windmill 34 m, castle 46 m, lighthouse 60 m.

Across 31 generated courses every first loop still gets its clubhouse, hut and skyline piece, and nearly every later loop its shelter.

**D-61 follow-up (4 Dec):** "clubs look off … same with driver". The real fault wasn't the mirror. setLie finds a head's toe by comparing the head's middle with the shaft's just below the hosel (6 cm down to 1 cm down). The rack clubs' shafts and ferrules are plain cylinders with points only at their ends, so none fell in that band. setLie then returned its default (+1) and never laid the head. Every head was held toe-toward-the-golfer, square to the shaft. The mirror had been right: the rack's faces look along +z with the toe toward -x, and held toe away from the golfer a toe-at--x head must face -z. Without it the face looked away from the target, and the wrong toe sign hid that. Now setLie looks up to 40 cm down the shaft when nothing is close, and the converter mirrors again. A test (clubs.test.ts) checks that each shipped club's toe is found (-1) and its head laid. Checked offline by emulating placeClub: from the target, the grooves and the driver's face look back; down the line, the cavity back is seen.

## D-66 — The hands' roll about the shaft set by the club face; less grip above the hands (4 Dec 2026)

**Reported by:** creative director ("hands look off again too please reference real golf hands ive sent you in the past"). The reference is his photo of a real grip, face-on: the gloved lead hand on top, its back toward the target; the trail hand directly below and touching it, its palm toward the target over the lead thumb, its thumb down the shaft; the butt just showing above the lead hand.

- **What was off.** holdShaft (D-62) turned each hand about its forearm until the fist's grip line pointed down the shaft, then bent the wrist the rest of the way. That fixed the grip line but left the hand's roll about the shaft to fall where it might. In the test pictures the two fists ended up side by side on the grip, the shaft across their fronts.
- **Now** the hand's whole turn is set at once. The fist's grip line goes along the shaft (thumb side toward the head), and its palm (the way from the hand to the shaft, now part of `Fist`) points by the club face as placeClub turns it. The lead palm points opposite the face (so the back of the lead hand looks where the face looks: at the target at address), and the trail palm points with it. Because this follows the club face, not the target, the grip stays the same through the swing. The forearm takes half of the hand's roll about it (the wrist stays where it is).
- **BUTT** (how much club runs past the middle of the lead fist) 0.1 → 0.06 m: about a finger's width shows past the hand, as in the photo, instead of about 6 cm.

## D-67 — Target Practice removed; Bullseye Drive becomes Longest Drive (4 Dec 2026)

**Asked for by:** creative director ("remove target practice its not very fun, and can we just have longest drive/no target").

- **Target Practice** (nine balls at bullseyes 75, 125 and 175 yards out) is taken out: the menu entry, its board, its rules (dailies.ts), its art and the ground-painted bullseyes. The server's `targets` kind stays in its tables, unused.
- **Longest Drive** replaces Bullseye Drive on the same hole (Mana Springs 3) and the same server kind (`drive`), so tries and boards carry on. No target is painted. The drive is aimed straight down the hole (a point 290 yards out, unseen). Score = yards the ball went (rounded) if it stops on the fairway, else 0, as in a real long-drive contest. This week's existing `drive` scores were yards plus a ring bonus of at most 50. They stay on this week's board, which resets on Monday.
- Callouts: "IN THE FAIRWAY", "BOMBED IT!" (300+), "MONSTER DRIVE!" (330+), or "<yards> YDS BUT OFF THE FAIRWAY · NO SCORE". The crowd cheers drives of 300+ and putts within 90 cm. It used to cheer any putt scoring 50 or more of 3,000, which was nearly every putt.

## D-68 — Twelve driving ranges for Longest Drive, with markers, world records, gusts and aces (4 Dec 2026)

**Asked for by:** creative director: markers of where others hit; high wind; bunkers giving a tight space; a giant hill that adds roll, with obstacles on it "almost like an obstacle course"; "12 of these … they rotate each week"; a world record "held over each session"; and "if you miss all the hazards you can hole in one". He chose one record per range, and golf hazards (not new bouncing-prop physics) for the obstacles.

- **Engine (packages/engine/src/courses/ranges.ts).** Twelve ranges built from their number alone (`driving-range-<n>`), parkland/links/desert in turn, 320 × 520 m. Each is one par 4:
  - a tight fairway (24–33 m) with bunkers framing it from 110 m to the crest;
  - a ridge across the range, its crest 130–175 m out and 14–22 m above the tee. A new `ramp` landform (an optional `landforms` list on CourseSpec; existing courses are unchanged and their golden hashes still match) gives a bell-shaped front, then an even slope of about 25% down to the valley;
  - pot bunkers (2–4) and mounds (3–6) down the slope, and on half the ranges a pond beside the green;
  - the green in the valley 280–302 m (306–330 yards) out.

  Week → range is `week % 12`.
- **Roll physics unchanged.** On fairway the ball slows at 0.2 g plus drag; even a 25% slope doesn't speed it up, it only takes most of the slowing away. A perfect still-air drive goes 272–302 yards on the ranges against 264 on Mana Springs. A sweep of 825 drives per range (aim ±3°, power 90–100%, tailwinds 0–6 m/s) found 3–6% reaching the green and one ace in 9,900: possible, legendary. About a third end in sand.
- **Scoring.** Yards if the ball stops on fairway, fringe or green; 0 elsewhere. A holed drive scores DRIVE_ACE = 700 (the server's cap; any drive is capped at 699) and shows as "ACE".
- **Wind.** The range's own wind (12–20 mph; the Wind Tunnel 24), ×0.8–1.25 for the week, then each try gusts ×0.75–1.4 (seeded by the try). Up to about 42 mph on the Wind Tunnel.
- **Server (supabase/migrations/0011_driving_ranges.sql; to be run).** `teejam_daily` gains `arena`, `spot_x` and `spot_z`. `teejam_drive_finish` records score, range and spot. `teejam_drive_board` returns this week's best per golfer with spots, the range's world record (best `drive` score on that `arena`, any week), last week's prizes, and tries left. Until 0011 is run, the game falls back to the plain board and finish: tries count, but there are no markers and no records.
- **Markers.** A light column where each of this week's top ten drives stopped, with a fixed-size tag (tag and yards): the record gold, the golfer's own green, the rest white.
- **Landmarks** (D-64) come with the range: each range's id has no loop, so it gets the first tee's clubhouse and starter's hut.

## D-69 — Skill levels three times dearer (4 Dec 2026)

**Asked for by:** creative director ("leveling up your skills really long and tough a lot of rep … to max your character you need to be very active"). He chose 3×.

- LEVEL_PRICE ×3: 3,000 / 4,500 / 6,000 / 9,000 / 12,000 / 15,000 / 19,500 / 24,000 / 30,000 for levels 2–10. That is 123,000 rep per skill and about 738,000 for all six (less the three free points). A nine-hole round earns a few hundred rep, and the weekly prizes 1,000 / 500 / 250.
- Levels already bought are kept, and so is a refund taken on the card (it returns what was paid). Shop prices and every way of earning rep are unchanged. The hole-in-one prize stays 5,000.

## D-70 — Long Putt becomes HORSE on a giant weekly green, with a rolling pot and backing bets (4 Dec 2026)

**Asked for by:** creative director: "longest putt … insane large greens with makable putts … like a game of HORSE each week the person can choose where to try and the others need to beat it … winner every week gets the game purse but maybe players can side bet rep". He chose: pick any spot; an entry pot plus backing bets.

- **The green** (packages/engine/src/courses/putting.ts): one hole a week (`putting-green-<week>`), parkland/links/desert in turn. The green ellipse is 40–46 × 34–40 m, tilted 0.6–1.4% one way, with a tier of 0.3–0.55 m. The cup is within a quarter of the radii of the middle; bunkers sit round the edge. There is green at least 120 ft from the cup. Makable: from 60–90 ft, a sweep of aims and powers holes about 1 in 300 strokes (test/putting.test.ts).
- **Spot pick:** the putt begins 40 ft out, on the side facing the hole's way in (or the nearest green spot). Up/down (W/S) move it out and in by a foot (shift: 5), left/right (A/D) round the cup by 2 ft of arc (10 with shift). A drag moves it a foot per 12 pixels; Enter, space or a tap locks it in. It never leaves the green, and never comes nearer than 10 ft. Until it is locked in, aiming and swinging are off.
- **Score:** tenths of a foot from the spot to the cup, if holed (`puttScore`); a miss scores 0. The longest holed putt wins, the first to hole it on a tie.
- **Server (supabase/migrations/0012_putt_horse.sql; to be run).** HORSE tries are `teejam_daily` rows of kind `putt` with `arena = -1` and their spot.
  - **Entries:** `teejam_putt_start` takes the try (five a day) and records a 100 rep entry in `teejam_putt_pot`.
  - **The pot:** 1,000 from the house, plus entries, plus last week's pot if it rolled over.
  - **Bets:** `teejam_putt_bet` backs a golfer who has putted this week, until day 6 of 7, with at least 10 rep and no more than the bettor's saved rep.
  - **Settling:** `teejam_putt_settle` (run by the board and the claim) settles finished weeks oldest first. The winner gets the pot. Backers of the winner get their stake back plus the losing bets, in proportion to their stakes; if nobody backed the winner, the losing bets go to the winner. On a week with no holed putt, the pot rolls over and every bet is refunded.
  - **Claiming:** `teejam_putt_claim` pays into rep, and the game adds the same on sign-in, as the weekly prizes do.
  - **No double prize:** the first HORSE try of a week marks that week's `putt` as settled for 0008's fixed top-three prize, so it isn't also paid.
- **Rep spent** (entries, bets) comes off in the game, as a shop purchase does, and is saved with the golfer's rep. A refused bet is given back at once.
- Removed: the old Long Putt (one fixed 35–65 ft putt on Mana Springs' par 3; nearest the cup wins).

## D-71 — First-time setup for new golfers (4 Dec 2026)

**Asked for by:** creative director ("when you log in for the first time you pick your initials, passcode, then sex, hand, character and then apply points … maybe explain you can earn and bet rep").

- **When:** right after a sign-in that creates the account (the server's `created`). Existing golfers, and play on a device without signing in, go straight to the card as before. Every other test path is unchanged.
- **Steps** (menus, so keyboard, mouse and touch all work):
  1. MALE / FEMALE.
  2. RIGHT- / LEFT-HANDED (saved like the L key).
  3. Pick a golfer: the free bodies of that sex, as portraits (the Pro Shop thumbnails). The pick is equipped and saved.
  4. The player card, to spend the 3 free skill points.
  5. "How rep works": earning on the course, winning in the challenges, betting (the Long Putt pot, backing bets), spending (gear; skill levels take a lot).

  Then on to the clubhouse. Escape steps back through 2–3; it does nothing on 1 and 5.
- A device that has finished setup remembers it (`teejam:setup`).

## D-72 — A daily pot and weekly backing on every challenge (4 Dec 2026)

**Asked for by:** creative director ("same rep side betting on all challenge … a daily thing meaning you're betting on your attempt for that day not the weekly but can also bet the weekly too"). He picked "Daily pot".

- **Daily pot** (per challenge, per UTC day): each golfer stakes rep on their own attempt that day (50/100/250/500/1,000, up to what they hold). When the day is over, the pot goes to the staker with the best counted attempt that day (pin: nearest; drive: longest; putt: longest holed). If no staker scored, every stake is refunded. Payouts go through `teejam_putt_payouts` and are collected at sign-in like the Long Putt pot.
- **Weekly backing**: the Long Putt side-bet rules (D-70), now also on Closest to the Pin and Longest Drive. Bets close a day before the week ends. Backers of the winner split the losing bets in proportion; if nobody backed the winner, the bets go to the winner.
- **Rep leaves the client when staked or bet** (as with Long Putt); if the server refuses, it is given back straight away.
- **Server:** migration `0013_daily_pots.sql` (`teejam_wager_stake`, `teejam_wager_back`, `teejam_wager_board`; settlement runs inside the claim). Without it the rows don't show and nothing else changes.
- **Not changed:** scoring, the challenges' own rules, the Long Putt weekly pot.

## D-73 — Skins mode for tee times (4 Dec 2026)

**Asked for by:** creative director ("same on multiplayer holes have side bet skins or a skins mode"). He picked "Skins mode".

- **Set when starting a tee time:** stroke play (unchanged) or skins at 10/25/50/100 rep a hole. It can't be changed afterwards.
- **The card:** tee times are played in each golfer's own time, so the skins card is each golfer's **first** round there. Later rounds still count for the stroke board (best round), but not for skins, so nobody can replay a hole's skin away. The card must add up to at least the round on the board.
- **The ante** (ante × holes) comes off when the card is accepted. The server checks the golfer holds it. If they can't cover it, the round plays for the board only, and they're told at the tee.
- **Each hole** is worth ante × the number of cards. The lowest score alone wins it; ties carry over. Whatever is carried past the last hole is split among those tied for lowest on it (the odd rep to the first card in). So everything anted is paid back out: the house takes nothing and adds nothing.
- **The table is live and provisional.** A later card can change who holds a hole until it's paid out.
- **Paid out** when the tee time expires (7 days), or when its starter settles it (once two cards are in). Payouts go through `teejam_putt_payouts` and are collected at sign-in. After settling, no more cards are taken.
- **Server:** migration `0014_skins.sql`. It adds `skins` and `skins_settled` to games, `card` and `card_at` to scores, and the functions `teejam_game_create_skins`, `teejam_skins_card`, `teejam_skins_close` and `teejam_skins_table`/`_settle`. It also extends `teejam_game_open` and the claim.

## D-74 — Pitch marks pay 50 rep (4 Dec 2026)

**Asked for by:** creative director ("when you fix your divots you earn tiny rep amount +50").

- **+50 rep for each pitch mark fixed**, through the normal award (so not in the challenges). There is at most one mark per shot landing on the green, so it can't be farmed beyond a few a hole, and it sits well inside the server's rep-growth cap (0006, D-44).
- **Rep for stakes and bets** is now taken when the server accepts it, not before. A refund after a sync would have been clipped by the server's "spendable rep can't grow faster than earned rep" rule.

## D-75 — More trees, from the creative director's nature packs (4 Dec 2026)

**Asked for by:** creative director ("more trees" with the Quaternius tree packs and a craftpix shrub pack, then "see what can be used").

- **Woods past the course edge (presentation only).** Parkland and desert courses get woods in a 110 m band all round the outside of the map, on a "woodland floor" strip that starts at the edge's own height and eases 3 m down. Links has none, because the sea is all round it. Trees are placed on a jittered grid from the map size alone (same course, same woods), thinning with distance; slow machines get about 40% fewer. They use the scenery level-of-detail system, so nearly all are drawn at the lightest level. They have no collision: they stand beyond the out-of-bounds line, so a ball only reaches them after it is already out of bounds.
- **Stand-ins on the course, not new plants.** The engine's plant table (what the ball meets) is unchanged, along with tree positions, heights and determinism. About half of each oak, pine, palm, saguaro and shrub slot is drawn from a new model of the same sort at the same height. `squeeze` narrows broad models to about the crown width in plants.ts, so "what you see is what you hit" holds.
- **Tee flowers (presentation only):** a few clumps round the back half of each parkland tee, just off the tee box on rough. A ball rolls through them as it would through long grass.
- **Cut-out leaves:** scenery textures in `.webp` (a family's shared atlas) are drawn with alpha test 0.5. The existing `.jpg` models are unchanged.
- **Licences:** both Quaternius packs are CC0. The craftpix pack (bushes, flowers) is under craftpix's free licence: fine in games, but check before any public release (art/source/plants/SOURCES.md).

## D-76 — Generator v6: fuller, hillier, harder courses (4 Dec 2026)

**Asked for by:** creative director ("with the course portal and … generated course make sure they look full have slopes and etc make them fun, challenging").

- **Relief:** broad relief parkland 9 → 13 m, links 6 → 8 m, desert 12 → 15 m. Fine bumps 0.9 → 1.2, 1.7 → 2.3, 0.7 → 0.9 (still damped on fairways, as before).
- **Landforms per hole (new `shapeLand`, using the existing `landforms` field):**
  - a raised tee (bell, 2.5–5.5 m over 40–55 m) on 55% of par 4s and 5s (35% on links);
  - the green on a knoll (+2 to 3.8 m, 40%) or in a bowl (−1.6 to −2.8 m, 22%). The builder still grades the green itself flat to its tilt, so only the surrounds slope;
  - 1–2 framing mounds per landing zone (1.8–3.2 m over 16–24 m; 2–3 smaller on links), crowned just off the fairway;
  - dunes along links holes (1–2 m);
  - 5–8 big hills out of play (60–110 m across and no steeper than about 1 in 5, so they read as rolling country; none on links). A first try at 40–75 m hills up to 16 m tall made walls (CI screenshot), so they were broadened and lowered.
  All are kept clear of ponds, tees, greens and bunkers.
- **Routing:** par 4 bend 8–30° → 14–42°, par 5 bends 10–28/8–26° → 12–34/10–30°. To keep three holes fitting the 720 m square, a hole that won't fit tries an ever wider spread of bearings. Per-hole and next-tee tries are doubled, and loop attempts go 40 → 80. Measured over 30 courses: mean attempts per loop fell from about 9.7 to about 7, no failures, about 2 s per course (was 1.4 s).
- **Hazards and widths:** fairways about 3 m narrower; greenside and fairway bunkers up by about one each; a dogleg-corner bunker on 70% of doglegs whose corner is 200 m or more out; ponds parkland 1–3 → 2–3, desert 0–1 → 1.
- **Greens:** tiered 50% → 65%; tilt 0.7–2% → 0.8–2.4%. The validator's limits (green ≤ 6%, pin ≤ 3.5%) are unchanged.
- **Trees:** parkland 620 → 800, desert 150 → 230.
- **Fairness is unchanged:** every loop is still played by the scratch and short-hitting scripted golfers and rejected if either struggles.
- **Determinism:** golden hash m3 (generation) regenerated. m0–m2 (physics) are unchanged.
- **Older courses:** generator v5 tee times are refused ("older version"). Vault entries rebuild under v6.

