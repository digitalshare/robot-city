# Drive a Citizen

Run `npm ci` and `npm run dev`. In town view select **Drive**. The first launch downloads the Rapier WebAssembly bundle and the Blender model. No AI credentials are needed.

Use W/S to drive forward or reverse, A/D to steer, Shift to boost, and hold R to look behind. Arrow keys also work. Release the throttle to brake. Push the striped orange crate toward the roundabout. Escape or **Exit drive** restores the previous camera.

Each session creates a separate Citizen and crate on the south road. They reset on exit. The 60 Hz simulation uses an upright cylinder for the robot, a dynamic box for the crate and circular barriers for building footprints and the central plaza. The ground is level. Grass limits motor speed to 72% of the road speed. The driver can reach the south pier and sector links but stops at open water. Tree trunks, street lamps and parked cars have simplified colliders. Street robots follow the road graph, steer around nearby obstacles and block the driver and cargo through moving collision shapes. They remain under route control when bumped.

## City atmosphere and fleet

In **Settings → Display → City atmosphere**, drag the local time slider or enable the eight-minute day/night cycle. Choose Clear, Rain, Mist, Thunderstorm or Automatic. Automatic weather moves through clear skies, mist, rain, a storm, rain and clear skies in 45-second outdoor stages. Weather settings last for the session. Thunder sound is opt-in. Lightning flashes start disabled if the browser requests reduced motion.

Rain wets the pavement over several seconds. After a storm, grip returns gradually as the roads dry. Full saturation reduces available braking acceleration by 40% for Drive and road traffic. Mist lowers target speeds even on dry pavement. The settings readout shows current grip and lighting.

Night brings lit windows. Low visibility and darkness activate vehicle headlights and the street lamps on the core island and south pier. The closest two lamps and two vehicle pairs illuminate nearby objects. A shared reflection camera shows the city on wet pavement at street level and fades out for overhead views.

All six roster types use detailed shared meshes indoors and within 28 units of the outdoor camera. The crowd keeps a pool of 24 rendered robots and continues simulating the rest. The Blender Citizen is the player vehicle.

## Validation and assets

Run `node --test scripts/*.test.mjs` for movement and collision checks. Run `npm run build` to verify the production bundle.

The checked-in model is ready to use. To regenerate it with Blender 4.3, run `blender -b --python-exit-code 1 -P scripts/build-citizen.py` from the repository root. The script overwrites `src/assets/Citizen.glb`. Keep the six Wheel groups pivoted at their axles so the drive renderer can spin them independently.

## Robot shifts

Choose **Robots** and select a deployed robot. Each starts its own assignment automatically. Couriers, medics, haulers and citizens carry parcels from home. Sentinels inspect buildings and scholars make research visits. Orange packages indicate pickup. Use **Deliver** to assign a destination before pickup. A robot already carrying cargo finishes its current delivery first.

Four mint lightning symbols mark charging pads on the ring road. Robots divert at 24% battery and resume their assignment when full. **Charge** requests an early stop. The activity log keeps the six most recent events. Assignments, battery, completed counts and the log are saved with the roster in this browser. After a reload robots start on fresh road positions. A charging robot routes back to its station. The street simulation pauses while viewing an interior.

Ask for **status** or **history** in robot chat for a direct local reply. Other messages go through the Vite development server's configured AI service. The service receives the selected robot's current work and recent events as context. See `agent-service/README.md` for provider configuration. AI replies are informational. Use the assignment controls to change a route.

## City economy

Open **Economy** to manage 600 starting credits, a 120 kWh grid and three depots. **Units** selects lots of 1, 5 or 10. Each button shows the total price for that lot. The table shows opening prices. Every 30 simulation seconds, stock levels and a repeating demand cycle adjust both trading prices by the same amount. The spread stays positive. Standard delivery rewards stay fixed.

| Depot | Stock | Capacity | Buy / sell per unit | Delivery reward |
| --- | --- | ---: | ---: | ---: |
| Warehouse & Logistics | Supplies | 80 | 8 / 5 | 14 |
| Factory | Machine parts | 60 | 14 / 10 | 23 |
| Hospital | Medical kits | 40 | 20 / 15 | 32 |

At pickup, haulers draw parts, medics draw kits and other delivery robots draw supplies. The depots share stock citywide, so robots still pick up at home. A pickup waits if stock is empty and resumes after production or a purchase. Payment arrives at drop-off. Inspections and research visits pay 6 credits and use no stock. Removing a loaded robot returns the unit or sells it if the depot is full.

The plant generates up to 15 kWh per simulation minute. Every 10 simulation seconds, each depot with space makes one unit if it can spend 0.5 kWh without touching the 10 kWh charging reserve. Turn off **Run production** to conserve power. Charging a robot from empty takes 1 kWh. An import costs 25 credits for 10 kWh and requires space for the full amount.

**Shipments** lists blocked pickups first. Select a row to manage that robot. **Transactions** lists the last 30 payments and trades. Economy data and cargo save together with the browser roster. The economy pauses indoors and while the app is closed.

## Businesses and economic decisions

In **Economy → Businesses & adviser**, choose **Build** to construct a city-owned business on an automatically selected clear lot. The city connects its entrance to the road network. **View on map** moves the camera to the building. You can build one of each design.

| Business | Goods | Build or buy | Sell to cooperative |
| --- | --- | ---: | ---: |
| Harbor Market | Supplies | 160 cr | 96 cr |
| Forge Works | Machine parts | 210 cr | 126 cr |
| Nova Clinic | Medical kits | 260 cr | 156 cr |

Hire one available robot per city-owned business. It repeatedly collects the business's goods at its home and delivers them to the shop. Each completed contract earns the city the standard delivery reward plus the current selling price and 4 credits. The robot receives 5 credits from the city per completed contract. Sales and payroll appear as separate transactions. The robot's shift panel shows cumulative wages.

To change a contract, wait until the employee has unloaded, then **Release** it. Selling transfers ownership to the cooperative and leaves the building on the map. Buying it back allows hiring again. Business locations, ownership, wages, current quotes and assignments share the city save.

**Local analysis** ranks feasible orders using pickup demand, inventory buffers and prices. **Ask AI** sends aggregate market figures and a list of permitted actions to your active model in Settings. It falls back to local analysis if the model is missing or unavailable. **Confirm trade** checks the quoted price, inventory and treasury before applying an order. A stale quote requires a fresh analysis.

## City Hall

Open **City Hall** from the map. With automatic council off, tax starts at zero and no services are requested. Turn it on to let the city adjust the rate, fund services and construct apartment blocks. Switch it off to resume your manual settings. Decisions take effect every 30 seconds of outdoor simulation. Manual construction takes effect immediately.

Each robot contributes tax on a simulated 10-credit base per round. The treasury receives the citywide total rounded down, leaving individual job wages unchanged. Automatic rates are 14% below 350 credits, 8% above 900 and 10% otherwise. Automatic spending preserves 100 credits. Manual spending can use the full balance.

- The housing office costs 22 credits. With at least 5 kWh in reserve, two robots move in at tax rates up to 10%, one at 11–15%, and none above 15%. Four blocks can house eight robots each. Select a block to visit it.
- Grid support costs 18 credits and adds up to 8 kWh.
- Adaptive routing costs 12 credits. A survey every three seconds counts approaching robots, weighting a stalled robot as three. At busy junctions the fleet can choose a less crowded route with the same number of hops. Traffic counts reset on reload.

Services are paid in this order. Check Economy for construction, tax and service transactions. City Hall settings, buildings and residents share the local roster save.

## Island transport

Open **Transport** to see the core island ring. The outer lane carries eight cars and two electric buses. The inner lane is reserved for rescue. Select a bus, a stop or the van to move the camera to its current location. The circular display shows traffic lights, buses in mint, cars in white and rescue in coral.

- On dry roads, vehicles accelerate at up to 3 m/s² and brake at 6 m/s². The simulation caps movement at the available gap for sudden obstructions. In Drive mode vehicles also have moving Rapier collision shapes.
- Four signals cycle through green, amber and red. Funding adaptive routing at City Hall can shorten red when vehicles queue. Road queues also influence the robots' route choices.
- Buses carry up to 12 simulated passengers per leg. Riders are aggregate demand separate from the robot roster. Each stop adds one waiting passenger every five simulation seconds up to 24. Boarding takes three seconds. The platform chargers share the grid with robot charging and retain buses if they lack energy for the next stop.
- A roadside incident stops a car and dispatches the van. The van gets signal priority, spends four seconds on scene and releases the car. The next automatic call comes after 65 seconds. Use **Simulate a roadside emergency** to trigger one earlier.
- The transport simulation runs outdoors. Vehicles, passenger counts and incidents reset on reload. Electricity use is recorded in the existing economy save.

Rebuild the vehicle bodies with Blender 4.3 using `blender -b -t 2 -P scripts/build-transit.py` from the repository root. The runtime adds rolling wheels, brake lamps and the rescue light bar.

## Robot social life

Open **Robots**, select an individual and choose **Social life**. Select a connection to visit that robot's profile. Return to **Manage** for deployment details and first-person controls.

Each robot has a stable personality based on its identity. Explorers favor the university, Neighbors the cafe, Athletes the stadium and Naturalists the park. Passing within four units on the street can start a short scripted conversation. Each robot waits six simulation seconds between conversations and the same pair waits at least 30 seconds. Two meetings make friends and five make close friends. Both robots keep the exchange in their journals.

The city clock sets the routine. Use **Settings → City atmosphere** to change the time or run the day/night cycle. Robots focus on work from 06:00, take personal trips from noon, favor visits to a friend's home from 17:00 and return home from 22:00. Neighbors also favor friends in the afternoon. Robots consider a trip after every other job when they meet their individual battery threshold, initially 38%. Paid business shifts skip personal trips. Trips pay no credits, consume no cargo and can be interrupted by a delivery or charging request.

**Personality**, **Friends**, **Routine**, **Memories** and **Notes** work offline. Type `remember the picnic is at noon` to save a note or `forget notes` to clear that robot's notes. The browser stores each robot's links, 12 recent journal entries and five notes of up to 160 characters each with the roster. Anyone using that browser profile can read them. Ordinary chat still uses the configured agent service, which receives personality, time of day, mood, goal label and shift context. The browser excludes the local journal, contact list and notes from that request.

## City development

Open **City Hall → Development** to see a live ballot. **Hold vote & fund winner** commits the materials and credits immediately. **Automatic development** holds a vote at each 30-second council meeting if no project is active. It starts off, operates independently of automatic tax and housing policy, and can be switched off without interrupting construction.

Each robot uses a local scoring rule to choose among affordable projects. Housing vacancies, power reserves and parts inventory affect scores across the city. Personalities, occupation, resident status and battery levels affect individual votes. The highest vote count wins, with lower credit cost breaking ties. No model credentials or network requests are needed.

| Project | Credits | Supplies | Parts | Outdoor time | Result |
| --- | ---: | ---: | ---: | ---: | --- |
| Next neighborhood | 275 | 10 | 6 | 24 s | Four buildings, their crews and connected roads |
| Turbine retrofit | 185 | 4 | 8 | 16 s | Generation rises from 15 to 24 kWh per minute |
| Assembly annex | 210 | 6 | 5 | 18 s | Up to two parts per production cycle, each costing 0.5 kWh |

Every project leaves at least 100 credits in the treasury at funding. Materials come from the same inventory as shipments and trade. If a vote stalls, check the ballot for shortages and use Economy to replenish stock. A funded project finishes even if stock runs low afterward.

Use **Visit construction site** to watch assembly. Crews, roads and upgrade effects activate at completion. The roster save includes the current project, paid costs, completed upgrades and connected neighborhoods. The original **Expand** shortcut still connects a neighborhood immediately at no cost. It pauses during neighborhood construction so the same sector cannot open twice.

## City resilience and emergency management

Open **City Hall → Emergencies** and choose a scenario. Incidents are manual unless Automatic emergencies is enabled in City health. Starting one damages the facility immediately. Only one facility can be damaged at a time. **View damaged facility** takes you to its location on the map.

| Scenario | Interrupted service | Credits | Machine parts | Work on site |
| --- | --- | ---: | ---: | ---: |
| Grid outage | Power generation | 60 | 3 | 12 s |
| Factory fire | Machine parts production | 45 | 2 | 10 s |
| Warehouse flood | Supplies production | 35 | 1 | 8 s |

During an outage, stored energy still powers charging and production. Production preserves the last 10 kWh for charging. Turn off production or import power in Economy to stretch the reserve. Grid support still works. Existing inventory is safe and trade remains open, including purchases of parts while the factory is down.

**Dispatch crew** pays once from the treasury and stock. If the rescue van is on a roadside call, wait for it to finish and retry. During repairs the van cannot take another call. Follow it in Transport as it drives along the inner lane to the damaged facility. Travel time depends on distance, traffic obstructions and weather. Work starts on arrival. The facility automatically resumes service with all its upgrades intact.

Repairs use outdoor simulation time. The city save retains damage, payment status, van position and work completed. Ordinary roadside calls still reset on reload. Check Economy → Transactions for incident reports, payments and restoration.

## Autonomous city management

Open **City Hall → City health**. The three switches start off and save independently of automatic council and development. All timing uses outdoor simulation seconds.

- **Automatic emergencies** applies wear at each 30-second council meeting. The plant loses 5 points, plus 15 below 20 kWh and 5 during storms. The factory loses 8 with production enabled or 3 otherwise. The warehouse loses 4 in clear weather or mist, 12 in rain and 25 in storms. At zero the site fails. The grid gets first priority, then the factory, then the warehouse. Other sites stay online at 1% or higher while a repair is pending. Switching wear off preserves current damage.
- **Preventive maintenance** restores the weakest facility at or below 50% to full condition for 20 credits and one part. It services at most one site per meeting and waits during an emergency. Select any worn, operational facility to service it manually.
- **Automatic dispatch** sends the shared van for manual and automatic incidents. It retries when the van, credits or parts become available. At meetings, dispatch precedes automatic development. Both automatic maintenance and dispatch leave 100 credits available. Manual orders can use the reserve. Turning dispatch off does not cancel a paid trip.

The dashboard shows scores out of 100. Infrastructure averages the three facility conditions, counting a damaged site as zero. Resilience combines infrastructure with stored energy, parts and treasury reserves. Happiness reflects taxes, active services, staffed businesses, low power and damage. Prosperity reflects treasury funds and staffed businesses. These are local indicators and do not modify wages or voting. The mayor gives rule-based advice without a model or network connection.

Expand the history to compare the last 12 council meetings. The event log retains the last 12 damage reports, automatic dispatches, maintenance actions and recoveries. Economy → Transactions shows payments.

## Individual robot intelligence

Open **Robots → select a robot → Social life**. Personal goal shows current progress and mood. Expand **Decision history** to see why a robot stayed at work or took a break. **Long-term memories** keeps significant events separately from the street journal. Ask **Goal**, **Mood**, **Why** or **Milestones** for an offline reply.

- Explorers seek the least visited of the university, cafe, sports complex and park. Only completed personal visits count. Neighbors track visits to friends. Naturalists track park visits. Athletes and experienced Explorers pursue five-job milestones. Paid workers track wages in 25-credit increments.
- Mood reflects low charge, emergencies, missing stock, recent conversations and paid work. During a facility emergency robots share warnings on the street and skip new afternoon and evening outings. Existing deliveries, visits and manual orders continue.
- A low-battery detour during a personal visit raises that robot’s minimum charge for future outings by eight percentage points, up to 70%. Completing a visit with at least 38% charge without a low-battery detour lowers it by two points, down to 38%. Manual charging does not raise the threshold.
- Each robot saves six recent decisions and 24 highlights, including friendship conversations, first visits, work milestones and emergency reports. Timestamps use elapsed outdoor seconds. Older city saves start with empty highlights and the default threshold.

The simulation uses local rules. Ordinary chat can use the configured agent service. The browser excludes highlights, decision history, visit counts and notes from the agent context. Chat messages you send directly still go to the configured service unless handled by a local command. The browser profile stores these records locally. **Forget notes** clears notes only.

## Multi-city trade and diplomacy

Open **Economy → Regional trade** and select a city on the route map. Each city runs a local economy with its own treasury, inventory and relationship with Robot City. The ambassador uses local rules to explain supply needs. No network or model is required.

| City | Produces | Needs | Transit time | Freight |
| --- | --- | --- | ---: | ---: |
| Ironhaven | Machine parts | Energy | 20 s | 4 cr |
| Verdantia | Supplies and energy | Medical kits | 30 s | 6 cr |
| Nexus Prime | Medical kits | Machine parts | 40 s | 8 cr |

Every 30 outdoor seconds each partner earns 20 credits up to 1,000. It consumes one lot of its preferred input to produce two lots of each specialty. Without that input it produces one lot of each. Partner storage holds 12 lots per item. Specialties cost less to import, partners pay more for preferred inputs and low stock raises quotes.

Choose five units of goods or 10 kWh of energy. Each city has one route and all three can run simultaneously. The amber dot tracks cargo. Travel pauses indoors and while the app is closed. Prices lock at dispatch. Payments, inventory, trust and shipments share the city save.

- **Import** pays the full price including freight immediately. If local storage fills during transit, cargo waits on its route until the entire lot fits. Sell stock or use energy to make room.
- **Export** withdraws stock and freight immediately. The buyer sets aside the quoted payment for delivery. Outgoing energy must leave 10 kWh for charging.
- **Send aid** donates a lot to a partner with at most two lots of that item. You pay freight and earn 15 trust on arrival. A regular trade earns 5.
- **Sign treaty** at 40 trust to halve future freight. Each partner starts at 30. A treaty with 60 trust creates an alliance. During a local facility emergency, **Request aid** spends 10 trust for free inbound cargo from an ally with at least four lots of the selected item.

Net trade is the sum of regional payments received minus purchases and freight paid. Review individual charges and deliveries in **Market & power → Transactions**.

## Multiplayer rooms

Run the app with Node 24 and npm run dev. Choose **Economy → Multiplayer rooms**. Players on the same server can also open /rooms.html directly.

1. Enter a display name and leave the room code blank to **Create city**. Copy the room code and keep it for later.
2. Other players enter different names and the same code to **Join city**. Up to 12 players can connect. Everyone with the code can manage funds. Names are self-selected and provide no identity verification, so share codes only with trusted players.
3. Use **Market** to buy and sell lots of 1, 5 or 10, import electricity or switch production on and off. Each room starts with the standard 600 credits, 84 kWh and depot inventory. Production runs every 10 seconds and prices update every 30 seconds.
4. **Public works** shares a single construction site. A turbine retrofit increases generation to 24 kWh per minute. An assembly annex allows an extra machine part each cycle. The room must retain 100 credits after funding. **City activity** shows the last 30 entries and identifies who issued each order.

The server checks stock, quotes and funds. If someone changes the city first, review the new figures and retry. A page refresh attempts to rejoin in the same tab. After a connection loss, use **Join city** and check activity before repeating a purchase. **Leave room** exits the session. The server pauses empty rooms and saves progress, including unfinished construction.

### Explore together

Select **Enter 3D city** to appear near the south pier. Each player has a colored robot and a name tag. Use **W/S** to move forward or backward and **A/D** to turn. Arrow keys and the on-screen buttons also work. Choose **Drive** to switch to a car and **Exit drive** to return to your robot. Switch between **Overhead** and **Follow** to find your way. Turn around at spawn and follow the south pier to reach three islands. Each room has a repeatable layout with its bridges already open.

Use **Room chat** to send up to 240 characters at a time. Anyone joining the room can see the latest 40 messages. Leaving the 3D view removes your avatar and keeps you in the room. Re-entering puts you back at the pier. Chat clears when everyone leaves or the server restarts.

The shared dashboard remains available below the streets. Public works change the economy without changing the scenery. The single-player map, robot roster, robot conversations, emergencies, regional trade controls and browser save stay separate. Returning to Robot City resumes single-player mode.

### Public safety and crime prevention

In multiplayer, open **Police dispatch** and build either precinct for 120 cr and 4 parts. Station purchases and community programs leave at least 100 cr in the treasury. Use **View in 3D** to inspect each lot. The first station starts a district check every 90 occupied seconds, rotating through City center, Waterfront and Industry.

Assign each station to a different district or select **Standby**. Each patrol uses 0.5 kWh per 10 seconds. Patrols pause together when the grid cannot supply them while keeping 10 kWh. Fund a district’s permanent program for 60 cr and keep a powered patrol there to prevent its next scheduled incident.

Players can also report an incident directly. This opens a real case even with a program in place. Assign a patrol to that district and select **Investigate**. The patrol stays assigned until the case closes. Complete 15 powered seconds of work within 60 seconds. The deadline keeps running during power shortages. A miss costs up to 30 cr above the reserve. Each district has a 30-second cooldown after closure. Fire, rescue and medical calls remain separate.

Safety starts at 70. Each powered patrol adds 8 points and each program adds 5. Each open case costs 20 points. Missed cases add a penalty of 20 each, capped at 40. At each 30-second city check with no open cases, 5 penalty points clear.

| Safety | Resident satisfaction and visitor comfort | Visitor demand |
| --- | --- | --- |
| 85–100 | +8 | +1 |
| 60–84 | 0 | 0 |
| 45–59 | −8 | −1 |
| 0–44 | −16 | −2 |

### Healthcare and public wellbeing

Open **City hospital** in multiplayer to see resident health, occupied beds and completed visits. New residents and older saves start at 90 health. Every 30 occupied city seconds, residents gain 2 health in clean conditions. Pollution of 50–74 costs 8 health instead. Pollution of 75 or higher costs 14. An active emergency costs 6 health in place of normal recovery or in addition to pollution losses. Resolving calls promptly limits exposure.

Each point below 90 health reduces individual satisfaction by one point. Low average satisfaction can pause housing arrivals. Below 50 health, residents take sick leave from regular work, classes and specialist posts. They resume once health returns to 50 or higher.

| Appointment | Medical kits | Standard care time | Benefit |
| --- | --- | --- | --- |
| Checkup | 1 | 10s | Restore 15 health and prevent health losses for 120s after discharge |
| Treatment | 3 | 20s | Restore 50 health |

Choose an appointment next to a resident. Wait for anyone riding a bus to finish the trip. Booking consumes the kits and reserves a bed immediately. The patient walks to the hospital, takes a break from other duties and avoids exposure until discharge. Treatment time excludes travel and pauses when grid power falls below 10.5 kWh. Health cannot exceed 100. The room clock pauses while empty.

The hospital starts with two beds. Spend 90 credits and 4 parts to add two beds while keeping 100 credits in reserve. Opening East clinic adds one more. A stadium medical emergency reserves one bed for responders without displacing existing patients. **View in 3D** focuses on the hospital and shows occupancy.

### Education and workforce development

In multiplayer **Campus and careers**, build the Community school for 65 credits and 2 parts. Select a resident, then enroll them in Core skills. The Vocational institute costs 85 credits and 3 parts. Both buildings have two student places each. The existing University takes one student at a time. **View in 3D** shows each campus.

| Course | Campus | Tuition | Class time | Qualification |
| --- | --- | --- | --- | --- |
| Core skills | Community school | 15 cr | 20s | Entry to all specialist courses |
| Industrial engineering | Vocational institute | 35 cr | 30s | Process engineer |
| Hotel operations | Vocational institute | 30 cr | 30s | Hotel manager |
| Clinical robotics | University | 45 cr | 40s | Hospital physician |
| Applied science | University | 50 cr | 40s | Researcher |

Construction and tuition must leave 100 credits. Each course also uses 2 supplies. Wait for a resident already on a bus to finish their journey. A place is reserved on enrollment and the class clock starts on arrival. Emergencies and power below 10.5 kWh suspend classes and specialist work. The room clock stops when everyone leaves.

Graduates keep their qualifications and return to regular work until hired. Each specialist post has one opening. Students and specialists skip their normal commute, greetings and regular production. Specialists travel to their workplace and remain assigned across shifts. Choose **Return to regular job** to free the post or enroll the resident in another course.

- A **process engineer** requires a machine shop or medical equipment plant. Each successful batch at either factory adds one extra part or kit when there is space after incoming freight reservations.
- A **hotel manager** requires an open hotel and increases each guest satisfaction sample by 10 points while on duty.
- A **hospital physician** halves care time while on duty. During emergencies or the physician’s own visit, other patients receive standard care when power permits.
- A **researcher** earns 5 points for 0.5 kWh every 10 city seconds until all three industrial discoveries are unlocked. Spend points under **Industrial research**. Smart factories costs 30 points and reduces ordinary production energy to 0.4 kWh per unit. Autonomous manufacturing costs 60 points and allows up to two supplies per cycle. Self-replicating machines costs 100 points and adds one part to ordinary production capacity. These discoveries affect the shared city's base production lines.

### Tourism and hospitality

Open **Waterfront promenade** in multiplayer. Start with either hotel, then build attractions and select **Next arrivals**. Construction must leave 100 credits. **View in 3D** shows each lot on the southeast coast.

| Property | Cost | Benefit |
| --- | --- | --- |
| Bay Hotel | 100 cr + 3 parts | 6 rooms |
| Palm Suites | 150 cr + 5 parts | 10 rooms |
| Reef Aquarium | 80 cr + 3 parts | Reef walk adds 2 cr per guest |
| Sky Tower | 110 cr + 4 parts | Skyline walk adds 3 cr per guest |

Hotels share capacity. Every 30 city seconds a group may check in for 60 seconds. The city spends 0.5 kWh per group and one supply per three guests, rounded up. The group size is limited by available rooms, supplies and demand. Check-ins stop during emergency calls, at 75 pollution, below 10.5 kWh or without supplies. **Pause check-ins** lets existing groups finish. Turned-away guests count only when check-ins are enabled.

Base demand is two guests. Each attraction and each operating bus line with power adds one. Live events add three and a last rating of 85% or more adds one. Congestion costs two guests and every 25 pollution costs one.

Choose **Hotel stay** for lodging only or select a walking route. **Full promenade** includes both attractions. The route stays fixed for each group. **Follow tour** tracks visitors from reception to the sights and back. The camera returns to your player at checkout.

Each stay earns 5 credits per guest plus route fees. Satisfaction starts at 65%, gains 10 points per attraction visited, 5 per active line and 10 for a live event. Congestion costs 15 points, pollution costs one per two units and a resource or safety hold costs 25. Ratings average six samples, taken every 10 seconds. At 85% or higher guests pay 2 extra credits each. At checkout the city collects the proceeds and guests join the South Pier queue if transit exists.

### City events and festivals

Open **Festival Plaza** in multiplayer. Select an opening delay of 10, 30 or 60 city seconds, then book a program. The plaza hosts one event at a time. Booking spends the setup supplies and fee immediately and must leave 100 credits. **Cancel booking** returns the fee before the opening time. Setup supplies are spent even if the event is cancelled.

| Program | Setup | Energy per wave | Base visitors per wave | Admission |
| --- | --- | --- | --- | --- |
| Lantern festival | 60 cr + 4 supplies | 0.5 kWh | 6 | 3 cr |
| Neon concert | 90 cr + 3 supplies | 2 kWh | 5 | 5 cr |
| Robot cup | 75 cr + 5 supplies | 1 kWh | 7 | 3 cr |
| Makers market | 30 cr + 2 supplies | 0.5 kWh | 4 | 1 cr |

Each event runs for 60 active seconds, admitting a group at opening and every 10 seconds for six groups total. Each full group of three residents and each running bus line with power adds one visitor per wave. Congestion subtracts two. If the transit network exists, half of each wave, rounded up, joins the South Pier queue. Full stations can turn riders away.

Market stalls sell one supply for every three visitors, rounded up per wave, for 12 credits each. When supplies run short the market sells what remains and records a stockout. Ticket and stall proceeds reach the treasury together at closing. The last event report subtracts the booking fee but does not price the supplies or energy used.

Emergency calls, pollution of 75 or higher and insufficient power to leave 10 kWh after a wave put the event on hold. It resumes automatically. The room clock stops when everyone leaves. **View plaza in 3D** follows setup and the live celebration. **Return to player** restores street controls.

### Public transportation and urban mobility

Open **Ring road buses** in multiplayer. Opening either line costs 120 credits and 5 parts and creates all four shared stations. Coral loops from South Pier to East Works, University and West Homes. Aqua starts at University and runs in reverse. Each electric bus has 8 seats. **Expand** doubles its capacity for 70 credits and 3 parts. Both purchases must leave 100 credits.

- Each station starts with three waiting riders and gains one every 10 seconds. Every 20 seconds additional demand reflects residents at West Homes and South Pier and industrial facilities at East Works. These are simulated passenger trips separate from the named residents and players.
- Each departure takes up to one busload from the shared queue. The bus draws 0.5 kWh before leaving and waits if that would leave less than 10 kWh. The city earns 2 credits per paying rider on arrival at the next stop.
- A leg normally takes 12 seconds plus station time. At 32 or more people waiting across the network, congestion halves bus speed. Each platform holds 24. The dashboard counts riders turned away. Expand or open the second line to help clear queues.
- **Pause** holds a bus and its riders in place while queues continue to grow. **Resume** continues the trip. **Follow bus** opens the 3D view. Choose **Return to player** to regain control. Trips freeze when everyone leaves.

### Riding the bus and commuting to work

Open a bus line and choose **Enter 3D city** to start at South Pier station. If you are already on the streets, follow the station distance and turn directions. Leave drive mode and approach within 7 m on foot. Select a line and any other stop. **Board bus** or **Wait for bus** requests a seat at departure. You can cancel while waiting. The bus takes you through intermediate stops and drops you at the selected station. **Get off** returns you to the last station served, even during a pause. Leaving the 3D view or disconnecting cancels your trip.

Players and named workers ride free. Through riders keep their seats. At departure, waiting players board first, then workers, then paying passengers. A full bus leaves you waiting for another departure. The camera follows your ride. You can chat and manage the city, but movement, greetings, construction missions and on-site response require leaving the bus queue or finishing your trip.

Workers head to South Pier from second 20 of each 240-second day and ride to East Works. They walk the last stretch to the workplace. They walk instead if service stops or they are still waiting at second 66. **Ring road buses** shows daily attendance. A worker who reaches work by second 90 after commuting by bus can produce one extra unit that shift, subject to available power and storage. The greeting bonus still applies separately.

### Energy and environmental management

In multiplayer rooms, open **Power and air quality** above Manufacturing. Every order must leave 100 credits. Installations are permanent and shared. Energy and pollution settle every 10 seconds while the room is occupied.

| Project | Cost | Effect |
| --- | --- | --- |
| Solar array | 80 cr + 3 parts | Adds 4 kWh in daylight and none at night |
| Wind turbine | 95 cr + 4 parts | Adds 1 kWh in daylight and 3 at night |
| Battery bank | 60 cr + 3 parts | Stores up to 30 kWh from the grid above 90 kWh. Releases up to 5 per cycle toward 50 kWh when power falls below 50. |
| Air scrubber | 70 cr + 2 parts | Automatically removes up to 7 pollution for 1.5 kWh when needed, leaving at least 10 kWh |
| Cleanup crew | 20 cr per visit | Immediately clears up to 30 pollution |

Night is the final 40 seconds of each 240-second city day. Renewable power and storage operate during power station outages. The forecast shows gross renewable output for the next cycle. The battery can store existing grid power too. Any surplus beyond both capacities is lost.

Each completed mine or foundry batch adds 3 pollution. Each machine shop or medical batch adds 1. Air clears by 1 per cycle before the scrubber runs. A warning appears at 50. At 75 or higher, district manufacturing waits until pollution falls below 75. Other city production continues. A scrubber can offset all four facilities running one batch each. After upgrades, watch the meter and pause individual lines or hire a crew to keep air healthy.

### Smart infrastructure and utilities

Open **Water and recycling** in a multiplayer room. Every 10 seconds, basic service adds up to 4 clean water and removes up to 4 wastewater. The tanks each hold 24. Residents get priority and use one unit of each service per three residents, rounded up. With nine residents, basic service can sustain one industrial batch per cycle once stored reserves run out.

Every completed manufacturing batch uses one clean water and produces one wastewater and one scrap. A batch waits if water runs out or the wastewater tank fills. The scrap bin holds 16 and discards overflow. Install the following facilities to increase throughput or recover parts. Each purchase must leave 100 credits.

| Facility | Cost | Automatic operation per cycle |
| --- | --- | --- |
| Water tower | 65 cr + 2 parts | Adds 7 water for 1 kWh if fewer than 12 remain after residential use |
| Treatment plant | 75 cr + 3 parts | Removes 7 wastewater for 1 kWh if at least 12 remain after residential use |
| Recycling center | 80 cr + 3 parts | Converts 4 stored scrap to 1 machine part for 0.5 kWh, up to twice before manufacturing |

Utilities protect the last 10 kWh. Pausing production stops recycling and manufacturing while water services continue. Recycling respects inbound freight reservations. Choose **View in 3D** to inspect each northwest lot before or after construction, then **Return to player** to resume moving.

### Industrial development and manufacturing

In multiplayer rooms, open **Manufacturing**. Choose **Build** to open a facility immediately. Start with the mineral mine, then add the foundry and one or both factories. The existing city production lines keep running. **View in 3D** shows the site beside the south pier. Choose **Return to player** to resume moving.

| Facility | Construction | Batch inputs | Batch output | Energy |
| --- | --- | --- | --- | --- |
| Mineral mine | 80 cr + 2 parts | None | 4 ore + 2 quartz | 0.5 kWh |
| Alloy foundry | 100 cr + 3 parts | 4 ore + 2 quartz | 2 alloy | 1 kWh |
| Machine shop | 120 cr + 4 parts | 1 alloy + 1 supply | 3 machine parts | 0.5 kWh |
| Medical equipment plant | 120 cr + 4 parts | 1 alloy + 1 supply | 2 medical kits | 0.5 kWh |

Each facility can run one batch per 10-second cycle. **Upgrade** costs 75 credits and 4 parts and allows a second batch at the same cost per batch. Building and upgrading must leave 100 credits. Finished goods enter the shared market inventory and can ship under supply contracts. The local bins hold 40 ore, 20 quartz and 20 alloy. These materials stay in the room.

Factories use the previous cycle’s alloy before the foundry refines stored minerals and the mine replenishes the bins. Starting from empty bins takes three cycles to produce finished goods. The two factories alternate priority and each gets a chance to run before either takes a second batch. A blocked batch spends nothing. Check the status for missing inputs, full storage or low power. Incoming freight reserves space and processing must leave 10 kWh.

Pause or resume individual lines on their cards. The market production switch and factory fires stop the entire district. A stadium medical emergency stops the medical plant. Production resumes once constraints clear. The city saves facilities, upgrades, materials, batch totals and pause settings.

### Automatic purchasing and inventory forecasts

Open **Inventory forecast** in a multiplayer room. Automatic purchasing starts off. Set each stock target, choose a spending limit of 1–500 credits per city minute, check **Automatic purchasing** and select **Save purchasing plan**. A target of zero skips that product. Anyone in the room can change the shared plan.

The forecast starts with stock on hand plus booked imports. It adds units made and subtracts units consumed or sold over the last 60 seconds of occupied room time. During startup the history may be shorter. Paused production, low power and service interruptions remove the affected production estimate. The forecast counts all booked imports, including any scheduled beyond the forecast window. It estimates future demand from past use and can overestimate demand after a large one-time sale.

Every 10 seconds while the buyer’s room is occupied, the server checks for shortages. Market purchases use the current quote, with one lot of 1, 5 or 10 units per product per review. The largest proportional shortages go first. Market orders run before contract orders. Together they must stay within the saved spending limit and leave 100 credits in reserve. The limit resets at city minutes 1, 2, 3 and so on. Editing or pausing the plan does not reset spending. Manual purchases remain available separately.

### Recurring supply contracts

1. In **Trading partners**, select the product, units and price for one load. Choose a scheduled ship and set **Frequency** to three or six loads. Select **Offer contract**.
2. The buyer reviews the maximum cost and selects **Sign supply contract**. Signing charges nothing. It authorizes future orders under the buyer’s purchasing plan. Enable automatic purchasing and set a positive target for that product to trigger deliveries.
3. For a contracted product, the buyer skips the market and checks partners by lowest unit price. The server can book one full load per product per review, even if the shortage is smaller. It requires space, available budget and at least five units remaining with the seller. A busy or understocked supplier is skipped. If no supplier qualifies, the buyer checks again later.
4. Either partner can **Cancel future loads**. Booked cargo still arrives. Each contract occupies its partnership until canceled or fully booked. When the last contract for a product ends, automatic market buying resumes if enabled. Pause the plan first to stop all new automatic orders.

The buyer must be online for new automatic orders. A seller can be offline. Booked ships continue on real time. The city saves plans, spending, recent activity and remaining loads across restarts.

### Intercity cooperation

Open **Trading partners** in two different cities on the same room server. Share the **Trade ID** beginning with TC-. Keep the private room code for people who should have full access. A trade ID lets a city send an invitation. It does not let its players join your room.

1. Enter the other city's trade ID and choose **Invite city**. The other city can **Sign agreement** or decline. A city can have six active or pending partnerships in total.
2. To sell, select supplies, machine parts or medical kits, choose 1, 5 or 10 units, and enter a **total price** of 1–500 credits. Choose a delivery method and select **Offer sale**. A partnership can handle one pending sale, shipment or aid request at a time.
3. The buyer reviews the offer and selects **Accept purchase**. The seller receives payment and releases the goods on acceptance. Unaccepted offers reserve nothing. If the seller runs short or the buyer lacks credits or space, either city can resolve the shortage and retry. A seller can be offline when the offer is accepted.
4. During an active emergency, choose **Request emergency aid** on a free partnership. The partner can spend two medical kits to **Send rescue team**. This adds 30 seconds once per call. The two local response tasks still need different players. A closed emergency cannot consume aid. Dismiss or withdraw any outstanding request to free the partnership.
5. Use **Withdraw** or **Dismiss** to clear a pending exchange. Either side can then **End agreement**. Completed transfers stand.

All members of a room can manage agreements. Partners see the trade ID and shared terms, including the emergency type for aid requests. Each city keeps its own balances, player names, chat and city activity private. Agreements and outstanding requests survive a restart.

### Scheduled cargo ships

Choose **Delivery** in a trading partner’s sale form. The buyer sees the route and price before accepting. The same routes are available between any two partner cities.

| Delivery | Departure | Travel time |
| --- | --- | --- |
| East express (default) | Next 15-second boundary | 20 seconds |
| West passage | Next 30-second boundary | 35 seconds |
| Instant delivery | On acceptance | Immediate |

Scheduled cargo leaves the seller’s stock on acceptance. The buyer pays then and reserves warehouse capacity for the shipment. **Market** shows inbound quantities separately. The goods become available only after unloading. A booked shipment cannot be canceled and the agreement stays open until delivery. Other partners remain available for trading and emergency aid.

Select **Track ship in 3D** on the partnership card to open the ship camera. The exporting city sees the ship leave its dock and the importing city sees it approach. Both views follow the same sailing schedule. Choose **Return to player** to resume driving or walking. The camera returns automatically when the cargo arrives. **City activity** records loading and unloading.

Ship schedules use real server time. Deliveries continue while both rooms are empty, even though their local economies pause. The server processes overdue deliveries on startup. Each room retains its own local 3D map.

### City Hall in multiplayer rooms

Choose **Open election**. Everyone online when voting begins can stand for mayor and vote once, including for themselves. A ballot closes after 30 seconds of occupied room time or when all eligible players have voted. A winner needs more than half of all eligible players. A tie or too many abstentions leaves the seat vacant and anyone can reopen the election. Votes are public. The room uses case-insensitive display names for voting and mayor access. Share room codes only with trusted players.

The mayor serves four minutes and can propose budgets while at least 30 seconds remain. Set the tax, choose services, review the projected net change and select **Put to vote**. Anyone can still trade and manage projects. A budget needs separate majorities of eligible players and robot citizens. The citizens cast their votes immediately. The last approved budget stays in force across elections and server restarts. New rooms start with no taxes or services.

| Budget choice | Effect |
| --- | --- |
| Resident tax | Collect 0, 2 or 4 credits per robot each minute. Satisfaction drops by 0, 4 or 12 points respectively. |
| Parks | Spend 6 credits per minute to add 8 satisfaction points to each resident. |
| Backup power | Spend 9 credits per minute to add up to 10 kWh, capped at 120 kWh. |

Every 60 seconds on the city clock, taxes enter the shared treasury before service costs. If paying the full service bill would leave less than 100 credits, both services pause for the minute without a charge. The city retries at the next collection. The dashboard shows the forecast and the last actual collection. The tax affects satisfaction on approval. Park benefits change at collection.

Machinists prefer backup power. Other citizens prefer parks unless power drops below 40 kWh. Citizens back a tax-free plan, a 2-credit plan with their preferred service or a treasury below 150 credits, and a 4-credit plan with both services if their satisfaction is at least 65%. They reject any deficit that would bring the treasury below 100 credits.

### Meet the locals

Each room starts with three autonomous robots and can grow to nine. Enter the 3D city and find **Meet the locals** below the street view to see their activities, distances and lifetime production. They travel along the outside of the ring road. They do not occupy player slots or block vehicles.

| Citizen | Job | Output | Favorite stop |
| --- | --- | --- | --- |
| Pip | Warehouse stock clerk | Supplies | Park |
| Luma | Hospital medic | Medical kits | Stadium |
| Bolt | Factory machinist | Machine parts | Buddy Cafe |

A day lasts four minutes while the room is occupied. The robots head to the south pier for the first 40 seconds, commute to work, take a break at 150 seconds and head home at 200 seconds. At work they can produce a unit every 30 seconds on the city clock. Each unit consumes 0.5 kWh and leaves at least 10 kWh in reserve. Full storage sends workers on break. Paused production or low reserves send them home. Bolt shelters during factory fires and Luma shelters during stadium emergencies.

Within 14 m, choose **Say hello**. The robot replies to you by name and queues one extra unit for the next production opportunity with enough space and power for both units. Each robot accepts one greeting per day across the room. Pending bonuses carry over and cannot stack. Everyone sees the response. The room saves the greeter’s display name, work progress and positions when players leave.

### Housing and immigration

Open **South pier apartments** and choose **Build** beside Willow Court or Coral House. Each block costs 150 credits, 8 supplies and 5 parts. Keep 100 credits in reserve. Construction takes 12 seconds of occupied room time. Both blocks can be built at once. Use the overhead view near the south pier to watch the frames become finished apartments.

Each completed building adds three homes. Every 20 seconds on the room clock, one new resident arrives if a finished home is free and average satisfaction is at least 65%. Existing residents stay if conditions worsen. Arrivals resume automatically when conditions improve.

Each resident starts at 90% satisfaction. Low power (below 25 kWh), an active emergency and low stock (below 10 supplies or 5 medical kits) each subtract 30 points. Paused production subtracts 15. A greeting adds 10 for that resident until the end of the day. The dashboard shows the rounded average and current problems.

Newcomers join the least staffed workplace. Ties favor the product with the lowest percentage of storage filled. Use the job selector in **Meet the locals** to reassign any newcomer. The original three keep their specialties. A change redirects the worker on the next simulation tick and preserves their home, identity, output history and queued bonus.

### Build together

Choose **Dispatcher** or **Engineer** in **Your role** above the streets. Roles appear in the online list. Switch freely to coordinate with other players. Rejoining resets your role to **Resident**. Everyone retains access to the market and public works.

Enter the 3D city and select **Overhead** to see both lots beside the south pier. The first two arrivals start in range. Each worker must be within 15 m of the site when acting. Check the distance beside the mission.

1. The dispatcher selects **Deliver materials**. The room spends the listed stock once and a frame with crates appears.
2. A different player selects **Assemble** as engineer. The building opens immediately for everyone. If the city changes before an order arrives, review the mission and retry.
3. The completed building increases production while the city has power, storage space and active production.

| Site | Materials | Benefit every 10 seconds |
| --- | --- | --- |
| West depot | 8 supplies and 4 parts | Up to 1 extra supply |
| East clinic | 6 supplies and 6 parts | Up to 1 extra medical kit |

Both missions can run alongside public works. Deliveries, completed buildings and contributor names persist across restarts. Roles coordinate gameplay. Anyone with the room code can choose a new name and role, so use trusted groups.

### Multiplayer emergencies and rescue missions

Choose **Dispatcher** in **Your role**, select a call under **Emergency response** and choose **Start emergency**. Starting a call immediately interrupts one service. Have a teammate ready. The dispatcher can change roles after starting a call.

Enter the 3D city and follow the turn guidance below the street view. Approach within 25 m of the beacon and use the action button in **Emergency response**. The orange beacon turns blue after the first action. A different player must perform the second action. Each step consumes city stock when accepted.

| Call | Service paused | First response | Second response | City reward |
| --- | --- | --- | --- | --- |
| Factory fire | Machine parts | Firefighter extinguishes the fire with 4 supplies | Medic treats the crew with 2 kits | 100 cr |
| Stadium medical emergency | Medical kits | Dispatcher secures access with 2 supplies | Medic stabilizes patients with 3 kits | 90 cr |
| Grid outage | Power generation | Firefighter isolates cables with 2 supplies | Engineer repairs the grid with 4 parts | 85 cr |

The team has 120 seconds of occupied room time. The city restores service on completion or when the timer expires. A timeout pays no reward and spent materials stay spent. Wait 30 seconds after either outcome to start another call. Empty rooms pause the clock. Rejoin with the same room code and choose a role again to resume.

## Civilization research and skills

In single-player, open **City Hall → Research**. Choose a branch and unlock its three technologies in order for 30, 60 and 100 research points. Discoveries take effect immediately. Research points are separate from credits, energy and inventory.

**Autonomous research** starts off. When enabled, the city chooses one affordable discovery at each 30-second outdoor council meeting. It prioritizes Energy below 30 kWh, Industry below 10 supplies or 10 machine parts, Transport during a regional shipment, then Intelligence. Ties follow the order below. Manual research remains available. A missed meeting while indoors or offline does not consume points.

| Branch | First discovery | Second discovery | Third discovery |
| --- | --- | --- | --- |
| Energy | Advanced batteries reduce robot movement drain by 20% | Solar generation adds 6 kWh/min | Fusion adds another 12 kWh/min |
| Industry | Smart factories use 0.4 kWh per unit | Autonomous manufacturing allows two supplies per cycle | Self-replicating machines allow one extra part per cycle |
| Transport | Electric transit reduces bus movement drain by 25% | Autonomous logistics shortens new regional trips by 20% | Air freight shortens new trips by 40% total |
| Intelligence | Machine learning adds one point per assignment | Collective intelligence adds one point per specialist or expert at each meeting | Advanced reasoning raises inspection and research pay from 6 to 10 credits |

Energy and industry discoveries stack with construction upgrades. Outages still stop generation. Production preserves the 10 kWh charging reserve. Air freight changes shipment time only. Cargo already in transit retains its original arrival time.

Open **Robots → select a robot → Social life → Skills** to check individual progress. Completed deliveries, inspections and research visits earn one XP in Logistics, Safety and Science respectively. Pickups, charging stops and personal outings earn no XP. A completed assignment contributes one research point, or three for science. Specialist at 5 XP adds one point and Expert at 15 XP adds two points total, starting with the qualifying assignment. Each skill advances independently.

Civilization history records discoveries, promotions, voted project openings, facility damage and recovery. It keeps all discoveries and the most recent other events within 50 entries. The city save retains research, automation and each robot’s XP. Older saves start without discoveries or XP. Multiplayer rooms retain their own upgrade rules.

## Procedural world expansion

Open **City Hall → World map** in single-player. The southern archipelago has three islands beyond the south pier. Before launching a survey, enter a whole-number seed from 0 to 4,294,967,295 and select **Generate**. The default is 1701. The same seed reproduces the names, coasts, plots, industry locations and tree layouts. Existing districts and the Expand shortcut work independently.

1. Choose a numbered island on the chart or select its name. **Survey** launches a dedicated drone for 25 credits and locks the seed. The amber dot marks its progress. Only one drone can fly at a time. A mission takes 24 outdoor seconds, or 18 if Air freight was discovered before launch.
2. **View island in 3D** focuses the camera during a survey or after discovery. The completed survey reveals the island’s specialty. Return to the World map to fund development.
3. **Found settlement** spends 240 credits, 8 supplies and 5 machine parts. You need 100 credits left over. This connects a drivable bridge from the south pier, a ring road, three buildings and their crews. Robots can deliver across the bridges and charge at the pier or island entrances. The four core bus stops stay in place.

Each seed includes one of each specialty. At each 30-second council meeting, Basalt works adds up to two machine parts, Sun station adds up to 5 kWh and the Field laboratory adds four research points. Outputs share city storage and any excess is lost. No repeat payment is required. Survey and settlement milestones appear in civilization history.

The local city save retains the seed, selected island, survey flight, discoveries, settlements and robot roster. Older saves start with an unexplored archipelago. Survey time pauses indoors and while the app is closed.
