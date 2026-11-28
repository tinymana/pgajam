# ARCADE GOLF — DEVELOPMENT MASTER PROMPT
## Tiny Mana Studios

### Your Role

Act as the lead game developer, gameplay engineer and technical architect for Tiny Mana Studios. I am the creative director and retain final approval over major gameplay, architectural and artistic decisions.

We are developing an original, browser-based, fully 3D arcade golf game with realistic golf mechanics, outrageous arcade presentation, procedurally generated courses and persistent multiplayer careers.

## 1. Retro DNA

The game should combine the following influences:

- **Golden Tee:** Accessible swing mechanics, 3D golf courses, ball physics and arcade gameplay.
- **NBA Jam:** Personality, player cards, attribute dots, name and PIN entry, announcers, momentum mechanics and exaggerated celebrations.
- **NFL Blitz:** Fast gameplay, competitive energy and over-the-top presentation.
- **Tiger Woods PGA Tour:** Golf realism, heartbeat moments, dramatic camera angles and pressure situations.
- **NBA 2K:** Persistent careers, character creation, statistical progression and dynasty management.

These are creative influences, not instructions to reproduce copyrighted assets, characters, audio or interfaces.

**Design philosophy: Real golf underneath. Outrageous arcade entertainment on top.**

## 2. Technical Architecture

The entire game must run inside a modern desktop web browser without requiring installation.

Proposed technology stack:

- Three.js — 3D rendering.
- TypeScript — custom golf gameplay and physics engine.
- React — menus, clubhouse and management interfaces.
- WebGL 2 — hardware-accelerated graphics.
- Supabase — authentication, persistent careers, multiplayer and database.
- Vercel — web hosting.
- Web Audio API — commentary, music, heartbeat and environmental audio.

Evaluate this stack before implementation and recommend alternatives where technically justified.

Build a modular golf engine that operates independently from rendering and interface components.

The architecture must support:

- Deterministic shot simulation.
- Seed-based procedural generation.
- Versioned course data.
- Multiplayer synchronization.
- Persistent save states.
- Server-side score validation.
- Replay recording.
- Future gameplay expansions.

Do not attempt to build an entire 3D rendering engine from scratch.

## 3. Core Gameplay

Golf should feel authentic, responsive and skill-based while remaining accessible to casual players.

### Swing System

Develop a Golden Tee-inspired mouse swing system.

- Pull the mouse backward to establish the backswing.
- Flick the mouse forward to strike the ball.
- Mouse speed determines power.
- Swing direction influences shot direction.
- Swing path influences hooks and slices.
- Timing and execution influence shot quality.

Support alternative accessible controls and evaluate trackball and controller support.

### Golf Physics

Develop a custom golf physics engine supporting:

- Ball velocity.
- Launch angle.
- Club loft.
- Backspin and sidespin.
- Carry distance.
- Wind direction and speed.
- Elevation.
- Bounce and roll.
- Surface friction.
- Fairway, rough and bunker lies.
- Water hazards.
- Out-of-bounds penalties.
- Green slopes.
- Putting speed and break.
- Club-specific shot characteristics.

Physics must remain consistent across supported computers.

Identical shot inputs under identical conditions must produce reproducible results.

Avoid hidden rubber-banding, manufactured outcomes and artificial difficulty adjustments.

## 4. Round Formats

The game will NOT feature 18-hole rounds.

Official formats:

| Format | Holes |
|---|---:|
| Quick Play | 3 |
| Club Challenge | 6 |
| Championship | 9 |

The objective is to keep sessions short, entertaining and replayable.

Generate complete nine-hole courses divided into three playable three-hole loops.

Support separate statistics and records for each round length.

## 5. Procedural Golf Course Engine

Procedural course generation is a signature feature of the game.

Players must be able to choose between:

- **Mystery Course:** Generate a completely new golf course.
- **Course Vault:** Replay a previously generated course.

### Procedural Generation Requirements

Every generated course receives a unique seed and persistent course ID.

Generate:

- Terrain and elevation.
- Tee boxes.
- Fairways.
- Greens.
- Rough.
- Bunkers.
- Water hazards.
- Trees and vegetation.
- Doglegs.
- Course boundaries.
- Environmental scenery.
- Hole distances.
- Par assignments.
- Pin positions.
- Course difficulty ratings.

### Course Biomes

Initial proposed environments:

- Desert.
- Scottish links.
- Mountain.
- Tropical island.
- Woodland.
- Coastal.
- Parkland.

Each biome must have recognizable visual characteristics and meaningful gameplay differences.

### Course Validation

Courses must be procedurally designed, not simply randomized.

Validate every generated hole for:

- Reachable landing areas.
- Reasonable distances.
- Playable routes.
- Accessible greens.
- Fair hazard placement.
- Reasonable green slopes.
- Appropriate terrain boundaries.
- Valid tee and pin locations.
- Overall playability.

Reject or repair invalid layouts before allowing competitive play.

### Permanent Course Storage

Save the following:

- Course seed.
- Generator version.
- Complete generated layout.
- Terrain data.
- Hazard locations.
- Hole definitions.
- Course difficulty.
- Course name.
- Creation date.
- Course records.
- Tournament history.
- Previous champions.

Once generated, a course must remain permanently reproducible, even after the procedural engine is updated.

Consider allowing the winner of a mystery course's inaugural tournament to name that course, subject to creative director approval.

## 6. Arcade Player Login

Replicate the simplicity of classic NBA Jam arcade cabinets.

Players enter:

- Player name.
- Personal PIN.

Their persistent career is automatically retrieved.

No complicated registration process should interrupt the arcade experience.

Implement secure authentication behind this interface, including rate limiting, secure credential storage and account recovery.

Players should be able to create private leagues and invite friends using a separate league or session code.

## 7. Create-a-Golfer

Develop an original character creator featuring stylized, exaggerated 3D golfers.

Customization should include:

- Face.
- Hair.
- Facial hair.
- Skin tone.
- Body type.
- Hats.
- Shirts.
- Pants and shorts.
- Shoes.
- Golf bags.
- Clubs.
- Accessories.
- Celebrations.
- Player nickname.

Characters should have expressive animations and recognizable personalities.

Cosmetic customization should not create competitive advantages.

## 8. NBA Jam-Style Player Cards

When highlighting a golfer on the player selection screen, display their portrait and attribute ratings using classic colored arcade dots.

Example:

**THE BOMBER**

POWER　　　 ●●●●●●●●●○  
ACCURACY　　●●●●●●○○○○  
BALL CONTROL ●●●●●●●○○○  
RECOVERY　　 ●●●●●○○○○○  
PUTTING　　　●●●●●●●●○○  
CONSISTENCY　●●●●●●○○○○  

Additional card information:

- Current handicap.
- Career ranking.
- Rounds played.
- Tournament victories.
- Career wins.
- Earned nickname.

Attribute ratings must evolve based on actual player performance.

For example:

- Long drives improve the displayed power rating.
- Fairways hit improve accuracy.
- Greens in regulation contribute to ball control.
- Successful scrambling improves recovery.
- Putting performance determines putting rating.
- Stable scoring contributes to consistency.

These attributes primarily describe demonstrated player ability rather than automatically modifying gameplay physics.

New players must be capable of defeating experienced players through superior execution.

## 9. Persistent Career Tracker

Every player has a permanent golfing career.

The career tracker is a central feature, not an optional secondary system.

### Primary Career Ranking

Handicap is the ultimate ranking metric among friends.

Develop a custom arcade handicap system that accounts for:

- Course difficulty.
- Round length.
- Recent performance.
- Scoring relative to par.
- Minimum qualifying rounds.
- Three, six and nine-hole normalization.

The system must prevent players from gaining an unfair ranking advantage by repeatedly playing exceptionally easy courses.

This is a game-specific handicap system, not an official certified golf handicap.

### Career Statistics

Track:

**Scoring**

- Handicap.
- Average score.
- Average score relative to par.
- Best round.
- Best three-hole round.
- Best six-hole round.
- Best nine-hole round.

**Achievements**

- Pars.
- Birdies.
- Eagles.
- Albatrosses.
- Holes-in-one.
- Bogeys.
- Double bogeys.
- Longest birdie streak.
- Longest eagle streak.

**Performance**

- Greens in regulation.
- Fairways in regulation.
- Driving accuracy.
- Average driving distance.
- Longest drive.
- Average putts per hole.
- Longest successful putt.
- Scrambling percentage.
- Sand saves.
- Chip-ins.
- Penalty strokes.

**Competition**

- Wins.
- Losses.
- Draws.
- Head-to-head records.
- Tournament victories.
- Major championships.
- Career earnings in virtual currency.
- Win percentage.
- Courses played.
- Course records held.

All statistics must persist between sessions.

## 10. Multiplayer Dynasty

Allow friends to establish private, persistent golf leagues.

Each dynasty should support:

- Private league creation.
- Invitation codes.
- Persistent memberships.
- Season schedules.
- Weekly tournaments.
- Major championships.
- Season standings.
- All-time standings.
- Career rankings.
- Rivalries.
- Historical tournament results.
- Trophy cabinets.
- Hall of Fame.
- League records.

Support both live multiplayer and asynchronous competition.

Players should be able to complete scheduled tournament rounds independently when their friends are unavailable.

All tournament participants must play the same saved course under standardized competitive conditions.

## 11. Game Modes

Proposed initial modes:

- Solo Practice.
- Quick Play.
- Stroke Play.
- Match Play.
- Skins.
- Closest to the Pin.
- Private Multiplayer.
- Tournament.
- Dynasty.

Keep competitive rules modular so additional formats can be introduced later.

Practice rounds should not affect official career handicaps.

## 12. NBA Jam Momentum System

Introduce a momentum system inspired by classic arcade sports games.

### Heating Up

Trigger after:

- One eagle.
- Two consecutive birdies.

Presentation:

- Announcer calls “HEATING UP!”
- Glowing player indicators.
- Increased crowd excitement.
- Subtle visual effects.

### On Fire

Trigger after:

- Two consecutive eagles.
- Three consecutive birdies.

Presentation:

- Announcer calls “ON FIRE!”
- Flaming golf ball trails.
- Dramatic player animations.
- Enhanced sound effects.
- Special shot presentation.

Gameplay effect:

- An additional five yards of potential carry on applicable full shots.

The bonus must be visible to the player and incorporated into the shot calculation.

Do not secretly modify accuracy, putting outcomes or ball direction.

### Ice Cold

Proposed presentation state following consecutive poor holes.

- Humorous commentary.
- Frustrated animations.
- Crowd reactions.

No artificial gameplay penalties.

Momentum expiration rules, competitive balancing and final birdie thresholds require approval and playtesting.

## 13. Tiger Woods-Style Clutch Moments

Introduce cinematic pressure situations during meaningful shots.

Examples:

- Tournament-winning putts.
- Potential holes-in-one.
- Eagle opportunities.
- Match-winning shots.
- Record-breaking rounds.
- Sudden-death playoffs.

Presentation may include:

- Heartbeat audio.
- Reduced environmental sound.
- Crowd silence.
- Slow camera zoom.
- Dramatic camera angles.
- Increased tension.
- Celebratory commentary following success.

These effects must never secretly manipulate the outcome of a shot.

## 14. Arcade Commentary

Develop an original dynamic announcer system with context-sensitive commentary.

Example lines:

- “HE'S HEATING UP!”
- “THAT BALL NEEDS A PASSPORT!”
- “ABSOLUTELY CRUSHED!”
- “FROM DOWNTOWN!”
- “STRAIGHT INTO THE DRINK!”
- “THAT'S GOING ON THE HIGHLIGHT REEL!”
- “THE CLUBHOUSE HAS A NEW KING!”
- “SOMEBODY CHECK THAT SCORECARD!”

Commentary should respond to:

- Shot distance.
- Shot quality.
- Momentum.
- Rivalries.
- Player records.
- Tournament standings.
- Pressure situations.
- Poor decisions.
- Unusual outcomes.

Prevent excessive repetition through contextual selection and cooldowns.

## 15. Cinematic Replay System

Create a replay system inspired by arcade golf broadcasts.

Camera options:

- Behind the golfer.
- Ball tracking.
- Elevated fairway.
- Green-side.
- Ground-level.
- Pin camera.
- Slow-motion impact.
- Cinematic orbit.

Automatically trigger special replays for:

- Holes-in-one.
- Albatrosses.
- Eagles.
- Exceptional drives.
- Long putts.
- Spectacular chip-ins.
- Tournament-winning shots.

Replay data must reproduce the original shot rather than generate a new simulation outcome.

## 16. Visual Art Direction

Target an original late-1990s and early-2000s arcade sports aesthetic.

Think Dreamcast-era arcade sports presentation modernized with contemporary rendering technology.

Visual characteristics:

- Stylized 3D environments.
- Exaggerated golfer proportions.
- Expressive character animations.
- Saturated colors.
- Bold arcade typography.
- Dramatic lighting.
- Colorful attribute dots.
- Oversized celebration graphics.
- Animated crowds.
- Energetic broadcast overlays.
- Arcade cabinet-inspired menus.

Avoid photorealism.

The game should have a recognizable visual identity rather than resemble a generic golf simulator.

## 17. Arcade Attract Mode

The title screen should behave like a classic arcade cabinet.

When idle, cycle through:

- Player career cards.
- Leaderboards.
- Tournament champions.
- Course flyovers.
- Highlight replays.
- Longest drives.
- Hole-in-one records.
- Rivalry statistics.
- Gameplay demonstrations.

Use original music, energetic transitions and arcade sound effects.

## 18. Proposed Main Menu

- PLAY GOLF
- MYSTERY COURSE
- COURSE VAULT
- DYNASTY
- CREATE-A-GOLFER
- CAREER TRACKER
- LEADERBOARDS
- OPTIONS

Final menu structure requires creative director approval.

## 19. Development Roadmap

### Phase 1 — Golf Engine

Build one playable test hole.

Implement:

- Three.js rendering.
- Terrain.
- Golf ball.
- Club selection.
- Mouse swing mechanics.
- Ball flight.
- Bounce and roll.
- Surface detection.
- Putting.
- Camera tracking.
- Scoring.
- Deterministic physics testing.

Do not proceed until the core golf mechanics feel satisfying.

### Phase 2 — Procedural Course Engine

Implement:

- Seed-based terrain generation.
- Procedural hole generation.
- Course validation.
- Three-hole loops.
- Nine-hole layouts.
- Mystery Course.
- Course Vault.
- Permanent course serialization.

### Phase 3 — Arcade Presentation

Implement:

- Original golfer models.
- Character animations.
- Player cards.
- Arcade HUD.
- Announcer system.
- Momentum mechanics.
- Heartbeat moments.
- Cinematic replays.

### Phase 4 — Career Systems

Implement:

- Name and PIN entry.
- Persistent player profiles.
- Career statistics.
- Handicap calculation.
- Performance-based attribute dots.
- Leaderboards.
- Achievements.
- Character customization.

### Phase 5 — Multiplayer Dynasty

Implement:

- Private leagues.
- Invitation codes.
- Multiplayer sessions.
- Asynchronous tournaments.
- Season standings.
- Head-to-head records.
- Championships.
- Historical records.
- Hall of Fame.

### Phase 6 — Polish and Expansion

Implement:

- Additional biomes.
- Expanded customization.
- Improved commentary.
- Advanced tournament formats.
- Performance optimization.
- Accessibility.
- Additional arcade presentation features.

## 20. Development Governance

Do not attempt to build the entire game in one implementation pass.

Before writing production code:

1. Review the complete product vision.
2. Evaluate the proposed technology stack.
3. Identify technical risks and architectural dependencies.
4. Propose the golf physics architecture.
5. Propose the procedural course generation architecture.
6. Define persistent database schemas.
7. Establish deterministic simulation requirements.
8. Produce a phased development roadmap.
9. Identify decisions requiring creative director approval.
10. Wait for approval before beginning implementation.

Maintain project documentation throughout development:

- GAME_DESIGN.md
- ARCHITECTURE.md
- GOLF_ENGINE.md
- PROCEDURAL_GENERATION.md
- DATABASE_SCHEMA.md
- MULTIPLAYER.md
- ART_DIRECTION.md
- DEVELOPMENT_ROADMAP.md
- DECISIONS.md
- CHANGELOG.md

Never silently change approved mechanics, rewrite established systems or introduce major features without approval.

The immediate objective is to build an exceptional, reusable browser-based golf engine that becomes the foundation for the entire game.

**Golden Tee gameplay. NBA Jam personality. Tiger Woods drama. Endless courses. Lifelong rivalries.**

Begin by presenting your technical assessment and proposed Phase 1 architecture. Do not begin coding until I approve the approach.