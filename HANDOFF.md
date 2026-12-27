# Robot City handoff after Milestone 36

Start from the latest `main` of `digitalshare/robot-city`. Milestones 1–36 are implemented. The handoff does not include a running server, browser saves or provider credentials.

## Start a fresh session

Use Node 24 (tested with 24.22.3). From the repository root run these commands.

```sh
npm ci
node --test scripts/*.test.mjs
npm run build
npm run dev
```

Vite uses port 5173 with strict port selection. If needed, use `npm run dev -- --port 5174`. See [DRIVE.md](DRIVE.md) for controls, simulation rules, resource costs, and Blender 4.3 asset regeneration. Both GLB models are checked in. See [API.md](API.md) for the command interface and [agent-service/README.md](agent-service/README.md) for optional remote chat. Keep provider secrets on the server. The local simulation, votes and scripted social features work offline.

## Where to continue

- `src/main.js` owns the Three.js scene, outdoor tick, scene transitions, sector mounting and UI callbacks. The outdoor clock pauses in interiors. Use simulation time for timers.
- `src/town/drive-physics.js`, `drive.js`, `crowd.js`, `jobs.js` and `routing.js` handle Rapier driving, robot movement, jobs and congestion. `transit.js` models the island loop, buses and roadside rescue. `transit-view.js` renders them.
- `economy.js`, `business.js` and `governance.js` share treasury, inventory, energy and services. `development.js` runs local utility-based resident votes. `construction.js` animates sites. Completion activates road links, crews or upgrades. Automatic development and automatic council are independent and opt-in.
- `weather.js`, `atmosphere.js` and `wet-roads.js` control storms, lighting, traction and reflections. `society.js` handles contact history and personal visits. Robot chat is routed by `src/ai/robotAgent.js` and `scripts/robot-agent-plugin.js`.
- `src/town/robots.js` writes one localStorage record under `robotTown.robots.v1`. Restore sectors before filtering robot homes. Keep new fields optional for old saves. Test reloads during and after construction. Changing browser origin or port gives a separate save. Roadside incidents, weather and camera state reset on reload.

## Verification and known limits

The handoff run passed all 54 Node tests, the production build and Python syntax checks. Vite warned about large chunks, particularly the Rapier drive bundle. Targeted Chromium checks covered social memories, weather, transit, and mid-project and completed-sector reloads. The East Quay test grew from 56 to 72 robots and retained crew identities. Automatic voting then opened the assembly annex.

The full `npm run verify` Playwright suite was not rerun. It launches its own servers on 5173, 5198 and 5199, needs Playwright Chromium and writes tracked files under `shots/`. Review screenshot changes before committing. Live AI provider calls and audible thunder were not verified. Browser saves are local to the user. The existing free Expand shortcut remains available outside active district construction.

## Milestone 11 — City resilience and emergency management

City Hall → Emergencies offers an opt-in grid outage, factory fire and warehouse flood. See DRIVE.md for costs and effects. Scenario definitions and save validation live in src/town/emergencies.js. The economy stores a single damaged site and suspends its output. The transit simulation shares one van between roadside and repair calls. On reload, resumeRepair reconstructs the paid trip after restoreRoster without repeating the debit. The outdoor loop saves recovery.

Run node --test scripts/emergencies.test.mjs for the five focused regression checks. Only one facility incident can be active at a time.

## Milestone 12 — Autonomous city management

City Hall → City health adds three independent opt-in switches, facility maintenance, local mayor recommendations and a rolling score history. See DRIVE.md for rules and costs. src/town/management.js manages condition, inspections, scoring and automatic response. src/ui/dashboard.js renders the controls. src/town/robots.js saves management with the roster. Missing fields default to healthy facilities and manual control.

src/main.js inspects after council decisions and retries dispatch outdoors. A successful repair resets condition. Run node --test scripts/management.test.mjs to exercise risk, dispatch contention, priority, reserves, persistence and scores.

## Milestone 13 — Individual robot intelligence

src/town/intelligence.js stores bounded highlights, decision history, visit counts and the learned break threshold under social.mind. src/town/society.js restores these fields and chooses personal visits. jobs.js records outcomes and management.js broadcasts facility events. Social life shows the resulting profile. Keep the full society object out of optional agent requests.

Run node --test scripts/intelligence.test.mjs for the seven focused tests. All 73 Node tests and the production build passed. Chromium checked the Social life goal response and outage memory across reload. Live provider calls and the full screenshot suite were not run.

## Milestone 14 — Multi-city trade and diplomacy

Economy → Regional trade connects Robot City to three simulated cities. See DRIVE.md for trade and aid terms. src/town/goods.js defines shared goods and capacity. src/town/region.js updates partner stocks, quotes, treaties and shipments. tickEconomy advances shipments and runs the 30-second regional market. The economy save includes region data and defaults to fresh partners for older saves. src/ui/region.js renders the interactive route map and trade controls.

Run node --test scripts/region.test.mjs for seven regional tests. All 80 Node tests and the production build passed. Chromium tested an Ironhaven import across two reloads using an accelerated economy tick. The full screenshot suite was not run.

## Milestone 15 — Multiplayer foundations

Node 24 provides node:sqlite. Run npm ci after pulling the ws dependency. Vite dev and preview attach scripts/rooms.js at /__rooms through scripts/rooms-plugin.js. The second build entry is rooms.html. Serving dist alone supports single-player, but multiplayer requires the room server. Use one server per database. A reverse proxy must forward WebSocket upgrades and preserve the browser Host for the same-origin check.

SQLite data lives outside the checkout at ../.robot-city-data/rooms.sqlite. The server needs a writable parent directory. Retain that directory across restarts and use persistent storage when redeploying. A room code grants full management access. There are no player accounts, administrative access controls, quotas or public hosting protections. Keep this development server on a trusted network.

The room server owns one economy per active room. It validates commands against the current revision and updates SQLite before broadcasting. It advances the economy once per second while occupied. Shared projects reuse src/town/plans.js. The browser keeps a tab-local rejoin hint and never uploads the single-player save.

Run node --test scripts/rooms.test.mjs for WebSocket concurrency, room isolation, invalid orders and restart recovery. All 83 Node tests and the multi-page build passed. Two Chromium clients checked trading, live updates, rejoining, reload and project completion. The full screenshot suite was not run.

## Milestone 16 — Civilization research foundations

City Hall → Research provides four branches and 12 discoveries. src/town/research.js defines prerequisites, skill training, city history and council priorities. jobs.js awards XP at completed assignments. main.js invokes researchMeeting once after convene. economy.research and robot skills are saved with the roster. Keep the output and freight displays consistent with economy.js and region.js when tuning discovery effects.

Run node --test scripts/research.test.mjs for progression, autonomous priorities, all four branches, old saves, shipment timing and history retention. This milestone applies to the single-player city. Organizations and cultural development remain future work.

## Milestone 17 — Procedural world expansion

City Hall → World map controls the single-player archipelago. src/town/frontier.js owns seed generation, surveys, settlement costs and council output. src/town/frontier-view.js creates terrain on demand, coastal rocks, the drone and bridge supports. src/ui/atlas.js renders the chart. mountIsland in main.js reuses district roads, buildings and vegetation without consuming a predefined expansion. Island charging pads are separate from the four bus stops.

Treat the generator and stable island indices as part of the save format. Version or migrate them before changing how an existing seed maps to buildings. restoreRoster mounts settlements before validating home IDs. Only newly founded settlements receive fresh crews.

Run node --test scripts/frontier.test.mjs for generation across 200 seeds, flight and roster restoration, costs, benefits, geometry, charging and connected routes. All 98 Node tests and the production build passed. Chromium checked reloads during a survey and after settlement with accelerated simulation time. The full screenshot suite was not run.

## Milestone 18 — Shared 3D streets

The rooms page loads src/room-world.js on demand. Each room code determines a repeatable three-island layout with all bridges open. The scene reuses city models and roads. It has no single-player save, survey progression or live construction visuals. The shared economy and public works remain on the dashboard.

src/room-controls.js sends steering inputs and renders chat as text. scripts/room-motion.js advances players on the server every 50 ms, expires stale input after 600 ms and checks land, buildings and other players. Driving uses simplified planar motion. Trees and other decorative props have no collision. scripts/rooms.js sends position updates to street participants independently of economic revisions. Avatars and the most recent 40 chat messages live in memory only. Emptying the room clears both.

Run node --test scripts/room*.test.mjs for movement, terrain, chat, isolation, trades and recovery. All 103 Node tests and the production build passed with a bundle size warning. Two Chromium clients verified visible avatars, chat delivery, remote driving updates, leaving the street and trading. The full screenshot suite was not run.

## Milestone 19 — Cooperative city building

Two south pier missions use src/room-sites.js for costs, lot coordinates and eligibility. scripts/rooms.js assigns session roles and validates mission commands against the socket name, server position, role, city revision and inventory. Each delivery and opening uses the existing SQLite transaction and activity log. Older cities omit city.sites until the first delivery. Roles reset to Resident on join. Distinct names are a gameplay check only. A room code still grants access to shared funds.

src/room-buildings.js renders empty lots, frames and finished buildings. The lots exclude trees and block movement in every stage. src/town/economy.js applies depot and clinic benefits through the existing production limits. Public works remain independently available.

Run node --test scripts/room*.test.mjs to check roles, simultaneous deliveries, invalid contributions, site collisions, production rewards, isolation and restart recovery.

All 107 Node tests and the production build passed. Vite flagged large bundles. Two Chromium clients completed both buildings and verified reload persistence twice after an initial timeout. The full screenshot suite was not run.

## Milestone 20 — Multiplayer emergencies and rescue missions

src/room-rescue.js defines the shared roles, three calls, costs, building positions and response checks. scripts/room-rescue.js handles dispatch, two distinct responders, automatic recovery, rewards and cooldown. scripts/rooms.js runs these commands through its SQLite revision check. The room stores incident, lastCall and nextCall on the economy snapshot. Room incidents use a simulation deadline and first responder name. Keep them separate from the single-player rescue van save format. Existing rooms need no migration.

Run node --test scripts/room-rescue.test.mjs scripts/rooms.test.mjs for service interruptions, role and proximity checks, timeout recovery, duplicate orders and a restart between responders. All 112 Node tests passed. The production build passed with the large chunk warning. Two Chromium clients navigated to the stadium, completed both steps and verified the reward and names after reload. Fire and grid calls were tested in Node. The full screenshot suite was not run.

## Milestone 21 — Autonomous city life

src/room-citizens.js defines the three workers, shared positions and greeting rules. scripts/room-citizens.js runs local rule-based decisions once per simulation second. The room server initializes older cities on load and saves citizens with the existing SQLite snapshot. Citizen output lands on the 30-second economy boundary. Greetings use server positions, room names and the current city revision.

src/room-world.js interpolates the workers separately from player avatars. They use nonblocking stops on the ring sidewalk near their destinations. They stay outdoors. No external AI service is required.

All 116 Node tests and the production build passed. Vite flagged large bundles. Run node --test scripts/room-citizens.test.mjs scripts/rooms.test.mjs for shifts, resource limits, concurrent greetings and restart recovery. Two Chromium clients saw the shared greeting and commute, and a reload preserved the bonus. The full screenshot suite was not run.

## Milestone 22 — Dynamic population and housing

scripts/room-housing.js handles shared funding, construction deadlines, immigration and job changes. src/room-citizens.js defines apartment lots, newcomer identities, workforce profiles and satisfaction. Existing rooms start with no funded blocks. SQLite stores city.housing and the expanded citizen roster with the economy. Capacity is nine including the three founders. Immigration pauses at low satisfaction. Residents stay in the city.

src/room-apartments.js renders reserved lots, frames and completed blocks. The room server reserves both footprints before construction. Residents use outdoor stops near their homes and jobs. Player slots remain separate. Run node --test scripts/room-housing.test.mjs scripts/rooms.test.mjs to check funding, demand, service recovery, route clearance, assignments and restart persistence.

All 121 Node tests passed. The production build passed with the large chunk warning. Two Chromium clients verified apartment construction, a shared arrival and reassignment after reload. The full screenshot suite was not run.

## Milestone 23 — Multiplayer city governance

src/room-hall.js renders the room dashboard using src/room-government.js for forecasts and ballot summaries. scripts/room-government.js manages elections, terms, autonomous citizen votes and minute collections. Government state is initialized on the first election. The existing SQLite snapshot stores ballots, the current policy, the latest result and service payments. Ordinary orders still check city revisions. Votes check the open ballot ID and the socket's membership in a fixed electorate so simultaneous votes can both count.

Display names are self-selected. The mayor's budget permission is a game mechanic for trusted rooms. This does not authenticate returning officeholders or prevent one person from joining under multiple names. See DRIVE.md for rules and thresholds.

All 125 Node tests passed, including simultaneous voting, restart recovery, citizen rejection and reserve protection. The production build passed with the existing large chunk warning. Two Chromium clients elected a mayor, approved a budget and verified the first collection after reload. The full screenshot suite was not run.

## Milestone 24 — Intercity cooperation and trade

scripts/room-exchange.js registers independent public trade IDs in the trade_ids table on first join. Preserve the entire SQLite database when migrating. A city's links store peer trade IDs, agreement state and pending terms. src/room-partners.js renders invitations, sales, partner aid and withdrawals. The feature works across rooms on one server. It does not connect separate deployments.

Both snapshots are cloned and conditionally written in one SQLite transaction before updating memory and broadcasting. Offline partner snapshots can change without advancing their clock. A sale checks current inventory, capacity and credits when accepted. Aid checks the original incident site and deadline and adds 30 seconds once. Expired requests can be dismissed by either partner.

All 129 Node tests passed. scripts/rooms.test.mjs includes restart recovery, rejection of duplicate purchases, cross-room isolation, aid and a forced failure on the second database write followed by a successful retry. The production build passed with the existing chunk size warning. Two Chromium clients verified a sale across reload and an emergency extension. The full screenshot suite was not run.

## Milestone 25 — Regional transportation and logistics

src/room-freight.js defines the east and west timetables. src/room-partners.js shows terms, countdowns and tracking. src/room-ships.js renders the local leg of each voyage on the appropriate coast. The seller and buyer share a schedule and shipment ID. Each map has its own berth assignments. Instant delivery remains available and older offers retain their original behavior.

scripts/room-exchange.js commits payment, loading, both manifests and a sailings row together. src/town/goods.js subtracts inbound reservations from usable warehouse capacity for purchases and production. The server checks real-time deadlines on startup and each tick independently of occupancy. Unloading credits buyer inventory, updates both snapshots and deletes the sailing in one SQLite transaction. Keep the entire database across deployments.

All 132 Node tests and the production build passed with the existing chunk size warning. Run node --test scripts/room-freight.test.mjs scripts/rooms.test.mjs for scheduling, capacity, settlement and restart coverage. Two Chromium clients verified the east route, reload, 3D tracking, automatic camera return and both arrival logs. The west route was tested in Node. The full screenshot suite was not run.

## Milestone 26 — Autonomous logistics and supply chains

src/room-logistics.js shares the 60-second forecast, spending allowance and defaults with src/room-purchasing.js. scripts/room-logistics.js aggregates withdrawals and production by simulation second and buys market lots every ten seconds. scripts/room-exchange.js handles both parties’ contract consent and server-initiated freight. Each automated booking commits the spending counter, remaining loads, inventory, payment and sailing in the existing paired transaction.

Automation is rule-based and off by default. No model credentials or schema migration are required. Existing sales stay one-off. Plans and flow history live in the room snapshot. The buyer’s simulation clock drives purchasing. Freight remains on server wall time. See DRIVE.md for priority, limits, forecast assumptions and cancellation behavior.

All 138 Node tests and the production build passed with the existing bundle size warning. Two Chromium clients verified signing, automatic booking, reload, cancellation and final unloading. Run node --test scripts/room-logistics.test.mjs scripts/rooms.test.mjs for caps, forecasting, supplier selection, exhaustion and recovery. The full screenshot suite was not run.

## Milestone 27 — Industrial development and manufacturing

src/room-industry.js defines lots, prices, recipes, storage and readiness checks. scripts/room-industry.js validates build, upgrade and toggle commands and runs downstream factories before the foundry and mine. The optional city.industry field is created on first build. The room server measures industrial inputs and outputs separately from ordinary production before the automatic purchasing review. Finished goods respect freight reservations. Raw material bins are local.

src/room-production.js renders the manufacturing dashboard. src/room-industrial-view.js builds four inspection sites with visible level-two additions. Server movement reserves the lots. The inspection camera shares the freight camera controls.

All 144 Node tests and the production build passed with the existing bundle size warning. Two Chromium clients verified construction, upgrades, production and persisted pauses. All four inspection views were checked. Run node --test scripts/room-industry.test.mjs scripts/rooms.test.mjs for production and restart checks. The full screenshot suite was not run.

## Milestone 28 — Energy and environmental management

Multiplayer rooms store optional city.environment data in the existing SQLite snapshot. src/room-environment.js shares prices, order checks and forecasts between the dashboard and server. scripts/room-environment.js settles renewables and battery transfers before runIndustry, then applies emissions from completed batches, natural recovery and powered filtration. Old industrial rooms start monitoring on their next cycle. Other rooms initialize on first installation. The dashboard uses the citizen clock and keeps base generation separate. Projects have no 3D models.

All 150 Node tests and the production build passed with the existing chunk size warning. Run node --test scripts/room-environment.test.mjs scripts/rooms.test.mjs for outage, storage, pollution, funding and restart coverage. Two Chromium clients verified installations, cleanup, charging and rejoining at desktop and phone widths. The full screenshot suite was not run.

## Milestone 29 — Smart infrastructure and utilities

Multiplayer rooms create city.utilities on first utility purchase or the next industrial cycle. src/room-utilities.js holds prices, lots and service limits. scripts/room-utilities.js handles purchases, household demand, powered facilities and per-batch consumption. runIndustry services utilities after battery transfers and before manufacturing. Recycling feeds the existing parts forecast. No schema migration is needed. src/room-industrial-view.js renders the three northwest lots and shares industrial camera controls. Server movement reserves all three footprints.

All 155 Node tests and the production build passed with the existing chunk size warning. Run node --test scripts/room-utilities.test.mjs scripts/rooms.test.mjs for capacity, recovery, concurrent orders and restart coverage. Two Chromium clients verified shared construction, rejoining and panel widths. All three 3D views were inspected. The full screenshot suite was not run.

## Milestone 30 — Public transportation and urban mobility

The first transit order adds city.transit to the room snapshot. scripts/room-transit.js handles shared funding, demand, boarding, speed, energy and fares on the occupied room clock. src/room-transit.js shares line geometry and status with src/room-transit-panel.js and src/room-bus-view.js. Each leg spans 24 simulation units. The client interpolates server distance without advancing the simulation. Congestion uses total platform queues as a proxy for traffic. Riders are aggregate trips. Bus meshes and shelters have no player collision bodies.

All 160 Node tests passed. Run node --test scripts/room-transit.test.mjs scripts/rooms.test.mjs for funding, power, rider counts, service and restart coverage. Production build passed with the existing chunk size warning. Two Chromium clients verified shared orders, reload, fare payments, camera tracking and pause state at desktop and mobile widths. The full screenshot suite was not run.

## Milestone 31 — Interactive public transit and commuting

scripts/room-rides.js validates station requests and places avatars on disembarkation. Player trips are street-session state. scripts/rooms.js stages trip changes until SQLite commits the city tick and sends occupied player seats separately from persistent city data. Exiting the streets or disconnecting releases the seat. scripts/room-transit.js allocates free seats to players and named workers before boarding paying passengers. scripts/room-citizens.js stores worker journeys, daily attendance and bonus use in the existing citizen snapshot. src/room-ride-panel.js provides guidance, boarding, destination selection and early exit. See DRIVE.md for timing and priority.

All 165 Node tests passed. Run node --test scripts/room-rides.test.mjs scripts/room-transit.test.mjs scripts/rooms.test.mjs for boarding, shared occupancy, disconnects, worker fallback and accounting. The production build passed with the existing chunk size warning. Chromium verified a two-stop ride, shared seat counts, worker attendance, mobile controls and cancellation. The full screenshot suite was not run.

## Milestone 32 — Dynamic city events and festivals

src/room-events.js shares programs, turnout, booking limits and safety checks. scripts/room-events.js manages one optional city.event and the latest city.lastEvent in the room snapshot. tickEvent runs after transit and manufacturing, before automatic purchasing. The server measures market withdrawals separately so simultaneous production remains visible in the forecast. The event clock counts active room seconds. The closing tick posts gross receipts once and clears the booking.

src/room-event-panel.js displays the booking schedule, holds and closing report. src/room-event-view.js renders a walkable plaza and four temporary sets. The crowd depicts up to 18 visitors. Stage and match animations are visual only. The concert is silent. syncWorld now takes the city snapshot.

All 170 Node tests and the production build passed with the existing chunk size warning. Run node --test scripts/room-events.test.mjs scripts/rooms.test.mjs for safety, settlement, concurrent orders and restart checks. Two Chromium clients exercised bookings, cancellation, all four celebrations and a live reload with an accelerated room clock. The full screenshot suite was not run.

## Milestone 33 — Tourism and hospitality

The first hotel adds city.tourism to the room snapshot. src/room-tourism.js defines lots, pricing, paths and demand. scripts/room-tourism.js processes checkouts before arrivals on 30-second boundaries and samples satisfaction every 10 seconds after events, before purchasing. Supply withdrawals are measured separately from production. Group routes persist through changes and restarts. The state retains two concurrent groups at most, totals and the last receipt.

src/room-tourism-panel.js manages construction, route selection and check-in controls. src/room-tourism-view.js renders the promenade and up to six representative robots per walking group. Hotel-only guests are counted indoors. Groups keep their lane and camera identity by check-in time. The four lots reserve movement footprints before construction.

All 175 Node tests passed. Run node --test scripts/room-tourism.test.mjs scripts/rooms.test.mjs for operating limits, concurrency, saved groups and revenue. Production build passed with the existing bundle size warning. Two Chromium clients using an accelerated room clock verified shared construction, desktop and phone widths, reload, tours, paused check-ins and camera return after checkout. The full screenshot suite was not run.

## Milestone 34 — Education and workforce development

src/room-education.js defines campuses, courses, seats and specialist requirements. scripts/room-education.js validates funding, enrollment, specialist appointments and industrial discovery orders. tickEducation runs before the resident commute and replaces regular work during study or employment. Shared school funding lives in city.education. Resident records keep study progress, qualifications and career assignments. Discoveries use the existing city.research state and Industry branch. Specialist output respects freight reservations and hotel ratings are sampled on the existing tourism clock.

src/room-education-panel.js renders the campus dashboard. src/room-campus-view.js builds the school and institute on reserved northern lots. The university uses the original core building. The room inspection camera covers all three campuses.

All 180 Node tests passed, including simultaneous enrollment and a server restart during class. Run node --test scripts/room-education.test.mjs scripts/rooms.test.mjs for focused checks. The production build passed with the existing bundle size warning. Two Chromium clients using an accelerated room clock verified funding, enrollment, reload, graduation, hiring, industrial research, release, desktop and mobile panel widths and the three campus views. The full screenshot suite was not run.

## Milestone 35 — Healthcare and public wellbeing

src/room-health.js defines appointment, bed, protection and exposure rules. scripts/room-health.js reserves medicine and beds, samples health every 30 occupied seconds and handles travel and recovery before class, commute or work logic. Optional resident fields store health, visit and protectedUntil. city.healthcare stores ward expansion and discharge totals. Older snapshots default to 90 health. Existing East clinic service adds capacity. The university’s Clinical robotics qualification unlocks a physician post. The hospital camera uses the existing hospital model. Expansion changes capacity only.

All 186 Node tests passed, including competing bookings and restart during care. Run node --test scripts/room-health.test.mjs scripts/rooms.test.mjs for focused checks. Production build passed with the existing bundle size warning. Two Chromium clients using an accelerated clock verified capacity, expansion, reload, preventive protection, physician hiring, mobile and desktop widths and hospital inspection. The full screenshot suite was not run.

## Milestone 36 — Public safety and crime prevention

Multiplayer rooms initialize city.safety on the first precinct purchase. src/room-safety.js shares eligibility, coverage and rating rules with the dashboard. scripts/room-safety.js processes revision-checked orders and advances district cases on occupied seconds. Each investigation binds to a case ID and locks its patrol. Scheduled checks rotate every 90 seconds. The emergency call slot remains independent. Resident satisfaction and visitor demand and comfort use the same rating bands.

src/room-safety-panel.js renders dispatch controls. src/room-station-view.js builds both precincts on the west coast. Patrols are represented by assignments and station lights. The room motion and vegetation systems reserve both lots.

All 191 Node tests passed, including concurrent purchases, restart during investigation, emergency coexistence, battery reserve, prevention and economic effects. Run node --test scripts/room-safety.test.mjs scripts/rooms.test.mjs for focused checks. The production build passed with the existing bundle size warning. Two Chromium clients on an accelerated room clock verified assignments, program funding, reporting, reload, resolution, desktop and mobile widths and both station views. The full screenshot suite was not run.
