# Boston Transit Tracker (MBTA Service Map) — handoff

Live transit map with animated vehicles: Boston (subway, bus, Commuter Rail, ferry) and Seattle (Link, bus, Washington State Ferries). Portfolio project by Mark MacKenzie (Marco).

- **Live:** https://markdmackenzie.github.io/mbta-live-map/ (current build)
- **Prototype archive:** https://markdmackenzie.github.io/mbta-live-map/v0.1/ (original canvas-only prototype; leave untouched)
- **Repo:** `markdmackenzie/mbta-live-map`, GitHub Pages serves `main` from the root. Pushing to `main` publishes (allow ~1 min).
- **Branch for current work:** `preview`. Read this file there; the copy on `main` may be older.

## Where things stand (2026-12-29 Pacific)

- **Live: Build 156**, published 2026-12-29. `preview` has nothing unpublished.
- **Next:** nothing requested. Route planning was discussed on 2026-12-28 and Marco decided it doesn't belong in this app.
- **Confirmed by Marco on 2026-12-28:** the checks that were open (splash jump, Reset swoop, iPad battery, Home Screen icons, `#seattle` tile, landscape controls, Seattle buses, map tiles on long flights, ferry line colour) and Build 154.
- **Waiting on:** a personal OneBusAway key (requested 2026-12-24, up to 20 days).

### Recent builds

- 155-156: at zoom steps 1-4 a stopped vehicle keeps its line colour, with a small lit slot for the open doors (`litSlot`), so the doors' yellow no longer hides which line it is; moving cars are solid at all four steps (156 removed the step 4 stripe).
- 153-154: the line panel lists every stop (`stopSections`, `renderLine`, `tapLineRow`): shared stops once, branches under small headings, one direction. Tapping a stop flies there and opens its board; × returns to the list at the same place (`board.list`). Where several lines share track each shows its end stops and opens to its stops, indented under its name (154); Red starts open when Mattapan is listed with it.
- 143: two-column controls on short screens: left search, favorites, locate, reset; right plus, minus, darker, lighter; eight 40px buttons, both stacks the same height. "Seattle Transit Tracker".
- 144: battery. The canvas is redrawn only as often as needed (`frameRate` at the end of `index.html`: every frame after a touch or while the map moves or builds, 8-30 a second while something moves, once a second when still). **Anything new that animates on the canvas must be counted there or call `wake()`.**
- 145-146: a detailed ferry marker drawn from a photo of the MV Wenatchee was tried and rejected (too fussy, like a photo squeezed small), then removed. Keep marker art simple.
- 147-150: Seattle has its own splash picture, favicon, Home Screen icon and name, swapped in by a script at the top of the body when the hash is `#seattle`. The icon car is the Link car's front end with windows in place of doors and no dark joint (map trains keep both). Boston's icon car has the same footprint (body top and bottom, wheel line, right edge).
- 151: Reset swoops to the starting view (`fitHome(true)`), like favorites and locate; layers and brightness still change at once.
- 152: the splash card stays hidden until its font and the screen size settle (800 ms at most), then is pinned, so it can't jump after it appears. The cause was inferred: a shortened test screen moved the old card up the same way, but the jump was never seen on a real device. See `splashLeft`.
- **Sky Clock** (`markdmackenzie/skyclock`, Marco's other app) is where the splash design came from; it had the same jump and got the same fix (its 10.12). A splash bug here probably exists there too. It has its own chats and `HANDOFF.md`: touch it only if he asks, and fetch first.
- No MBTA "T" or Sound Transit logo anywhere (trademarks; Marco asked, was advised against).

### Older history

- 138-139: the location prompt waits 30 s from opening, or comes at once from the locate button, and on iPhone the compass prompt follows on the next tap (a three-card first run was built and dropped as too heavy); 140-142: touch icon on a #bfbfbf to #f2f2f2 gradient, which iOS left alone in Dark mode at 141 where plain white turned black, and a 1.35x larger car in the icons and splash; 135: a tap on a car while the controls are faded brings them back and opens its panel; 136: the line panel lists the end stops of each branch or variation, narrowed to where the line was tapped (`lineVariants`; a Red Line trunk tap adds Mattapan); 137: riders animate wherever the full car's doors open, zoom 15.25 and closer; 122-134: favorites, and favorites/search picks swoop there; 116-121: Boston Transit Tracker name, new icon, splash, staged map build, fading controls; 114-115: Seattle boats from WSF, next stop only; 110-113: on first load `runIn()` shows up to 24 moving subway cars finishing the last few seconds of their run, landing at different times; 108-109: riders only board at the first stop and only get off at the last, and trip-view station dots sit on the chosen track.
  - 97: stops the page itself being zoomed
  - 98: Community, Pierce, Everett, Kitsap and Intercity Transit buses in Seattle, downloaded by map area (see Seattle buses below)
  - 99-100: the locate button flies to you (`swoopTo`: zoom-and-pan path, eased both ends; a touch stops it); stronger ferry lines. 99 would not load (a comment swallowed the rest of a line): syntax-check the script in `index.html`, not just the city files, and load the page after the last edit
  - 101: "Loading ferries…" beside the toggles; Seattle asks for boat positions before the ferry tracks
  - 102: every loading message waits 2 s and stays at least 1 s (see Working agreement)
  - 103: default brightness raised to Marco's screenshot setting (`LOOK.map` .75)
  - 104: darker station names (`#4A4A4A`, bus stops `#7A7A7A`)
  - 105: Boston opens (and Reset returns) to downtown at zoom 13.25, from Marco's screenshot (`home` in `cities/boston.js`)
  - 106: Seattle opens at 47.606, -122.347, zoom 11.5 (`home` in `cities/seattle.js`)
  - 107: Seattle starts with Ferry on (`startOn`). Within a session each city keeps its zoom, centre, brightness and layer toggles across city changes (`visits` / `leaveCity`, sessionStorage); a new load starts from defaults
- **Ferries (114-115), now live; published:** Seattle boats can come from WSF's vessel API (JSONP) when `WSF_CODE` in `cities/seattle.js` is filled in (Marco added it 2026-12-27). Reason: OneBusAway's ferry data failed on 2026-12-27. Boats seen loading from the real API on the preview the same day. 115: a tapped WSF boat shows only its next stop (live ETA under way; scheduled departure, then "Was due out … late", at the dock). Marco approved scheduled departure for docked boats only.

## San Francisco (discussed 2026-12-26, undecided)

He would want BART, Muni (rail and buses), cable cars and ferries; BART alone feels too weak next to Boston and Seattle, and the full thing may be too much for a labor-of-love project.

- Layers suggested (he has not agreed): BART, Muni Metro + historic streetcars, Cable Car, Bus (incl. trolley buses), Ferry (SF Bay Ferry, Golden Gate). Muni buses are part of Muni but can be their own layer. Caltrain would be the first addition later.
- Data: 511.org open data (GTFS and GTFS-Realtime, free token, https://511.org/open-data/token). Default limit 60 requests an hour per token, shared by all viewers; more by emailing transitdata@511.org.
- So it needs a relay, probably a Cloudflare Worker with a Durable Object: keeps the token as a secret, fetches only when someone is watching, serves everyone one copy. Free plan: 100,000 requests a day, 10 ms CPU per request; trimming the regional feed may need the $5/month plan (measure first).
- Suggested test before deciding: he requests the token and a higher limit; the answer decides. He has not said he will.
- Alternative offered: find a third city with live data as easy as Boston's.

## Repo layout

| File | Purpose |
|---|---|
| `index.html` | The shared app: HTML, CSS, JS |
| `cities/*.js` | One file per city, loaded only when chosen |
| `version.json` | Build number for the update check |
| `v0.1/index.html` | Original prototype (archive) |
| `favicon.svg`, `favicon-32.png`, `apple-touch-icon.png` | Boston icon: red car running off the left edge; touch icon on a #bfbfbf to #f2f2f2 gradient |
| `favicon-seattle.svg`, `favicon-seattle-32.png`, `apple-touch-icon-seattle.png` | Seattle icon: Link car, same footprint and gradient |
| `HANDOFF.md` | This file |

Marco wants nothing else in the repo: no extra version folders.

## Working agreement (Marco's preferences)

- **Never use his computer** (including its built-in browser, or anything else on it) without his explicit permission, in any chat. Use the cloud browser for live checks.
- **Loading messages (all of them, and in all his projects):** nothing for 2 s; once shown, at least 1 s. Use `waitMsg` in `index.html` (the bus/ferry spinner has its own equivalent, `loadNote`).
- Take change requests as given; keep changes targeted to what he asked. Don't add features or UI he hasn't asked for.
- **Review first:** push changes to the `preview` branch (some chats start restricted to a branch of their own: then push there, give the link, and bring `preview` up to date when publishing) and give him the link. **Publish only when he says so.**
- **Build number and date:** `const BUILD=…,BUILT='…'` in `index.html`, shown in the About panel. Bump both and `version.json` on every build and tell Marco the number.
- He tests on **iPhone Safari / home-screen app**, an iPad, and Windows/Chrome, and reports precise discrepancies, often with screenshots. Replies are often read on a phone: keep them short.
- Direct, technically concrete explanations. **No Macromedia Director/Lingo analogies.**
- Clean up temporary things once done with them (scratch files, preview copies).
- Moving to a new chat: update this file and give him a starter prompt.
- He cares about phone data use (he runs the map on an iPad over his phone's hotspot). Weigh it for anything that polls.
- He is credited as **Mark MacKenzie**.

## Architecture (`index.html`)

Leaflet 1.9.4 (from unpkg) provides the basemap, panning and zooming. Everything else is drawn on a full-screen `<canvas id="ov">` overlay by `draw()`, as often as `frameRate` asks (Build 144): lines, station dots, station names, train markers.

- **Bay Area (BART), parked:** `cities/sanfrancisco.js`, not listed in `CITIES`. Untested against the live feed (estimates positions from ETD arrival times; track shapes from OpenStreetMap via Overpass, cached 30 days). Don't remove it. It doesn't set `cars:true`, so taps, layers and alerts are off for it until that's sorted when it's revived.
- **MBTA data:** V3 API with a built-in key, polls `/vehicles` (revenue only) every 10 s (Build 69, Marco's call to save phone data; was 3 s); drops the key if it is rejected. Silver Line buses off route are drawn where they report; the app reloads itself when a newer `BUILD` is published. Route shapes and stops from `/route_patterns` at load.
- **Projection:** local metres around `LAT0/LON0` for snapping, web mercator for drawing.
- **Station dots** are snapped onto their lines (`snapStations()`); where two lines cross within 200 m, the dot sits on the crossing.
- **Doors open only when** the feed says STOPPED_AT, the train is within 150 m of one of its stations, its position hasn't moved >15 m since the last poll, and its marker isn't still gliding.
- **Car heading** uses points half a car-length behind/ahead on the track, so cars turn smoothly through bends. Cars sit on the right-hand side of travel, are mirrored (not rotated past vertical) so they stay upright.
- **Shadows:** each marker has a pre-blurred shadow image drawn offset straight down in screen space (consistent light source; canvas `shadowOffset` rotated with the car on iOS Safari).
- **Labels:** drawn before cars (trains pass over names). Positions tried right beside the dot (E, W, diagonals, N, S); never overlap other names/dots; may cross a line to stay close.

### Marker system ("Silhouette", 8 zoom steps)

`STEP_Z` (zoom thresholds), `STEP_LEN`, `STEP_H`, scaled by `CAR_SCALE = 0.75`. Steps 1–2: flat-back, round-nose shape; 3–4: + headlight (step 4 window band); 5–6: simplified car; 7–8: full car (`carSVG`). Moving = leaning with speed lines; stopped = level, open doorways lit yellow (windows stay dark). Silver Line uses an articulated bus (`busSVG`, `busMarker`), ~10% shorter, accordion joint from step 3. Line colours: Red `#DA291C`, Orange `#ED8B00`, Blue `#003DA5`, Green `#00843D`, Silver `#7C878E`.

### Current look (settled with Marco)

| Setting | Value | Where |
|---|---|---|
| Line colour (tint toward white) | 0.3 | `LOOK.tint` |
| Line width factor | 0.3 | `LOOK.lw` |
| Car shadow | 2.0 | `LOOK.shadow` |
| Basemap | CARTO Voyager, no labels; Voyager labels layer added from zoom `NAMES_Z + 3` (15.5) | `initMap()` |
| Map strength | 75% (grayscale + contrast filter on tiles) | `LOOK.map` |
| Station names appear | zoom ≥ 12.5 (`NAMES_Z`), Inter Tight 300, `#6B6B6B`, 8.5/9.5 px | `drawLabels()` |
| Station names, close up (Build 84) | from zoom 15.5: 10.5 px growing 1 px per half level to 13.5 at 17, black; weight 500 from 16 | `drawLabels()` |
| Outlined station markers | zoom ≥ 14 (`DETAIL_Z`); below that, plain white dots inside the line (min 1.4 px radius) | `draw()` |
| Max zoom | 17 | `initMap()` |

`LOOK` values can be overridden from the address bar for experiments: `?tint=.5&lw=.7&shadow=1&base=esri&map=.6` (`base`: `voyager` default, `esri`, `osm`, `positron`, `positronNL`, `voyagerNL`).

### Branch letters (Builds 78-79)

`carLetter()`, drawn in `drawCar`, from zoom 13.25 (`LETTER_Z`, Build 81; was 15.25); Inter Tight 600, a third of the car length but at least 8 px (9 px at marker step 6); `direction_id` 0 only.
- Green westbound, Government Center to Kenmore (Build 82) (E: to Copley): B/C/D/E, 2 px above the roof, turns with the car.
- Red southbound, Downtown Crossing to Savin Hill: A (Ashmont) or B (Braintree), upright, left of the car. `letterBranch()`: next stop, else trip headsign, else predictions; cached per trip.

### Riders at stops (Build 83)

Marco picked "streaks" from three mock-ups. `CROWDS`, `trackStop()`, `drawCrowd()`: head-and-body silhouettes stand in the doorway light (Build 85, Marco wants them high in the door) and become dashes that leave and enter of stopped subway, Silver Line and Commuter Rail trains, only at zoom 16+ (`CROWD_STEP`); never on buses. Commuter Rail counts depend on direction (1 = inbound) and on being at South or North Station. No extra data requests. Build 108: at the first stop of a line riders only board, at the last they only get off (`lineEnd()`, from each pattern's `stopIds`).

### Trip view (tap a car)

`tapMap` → `selectCar`: draws that trip's shape (origin to destination), dims other lines and stations, shows only cars of the same route (Red: same branch, by stop overlap), and opens the `#trip` bottom sheet with stops ahead and predicted times (Boston time), refreshed every 10 s. Added trips with no `/trips` record fall back to the route's usual path. The map does not move on tap. Close button, Escape or a tap on empty map exits.

### Line view (tap a line)

`lineAt` → `selectLine`: highlights every service of the tapped line's family that shares the track at that spot (Green B/C/D/E and Red Ashmont/Braintree count separately) and shows only their cars, at full strength, with no panel. Tap empty map or Escape to exit; tapping a car switches to the trip view. Cars win over lines when both are under the finger.

### Layers

Four independent toggles in the title panel: Subway, Bus, Commuter Rail, Ferry (cities without rail or ferries hide those). A new load starts with Subway only (Seattle: plus Ferry); choices last only for the session (see "Every load starts the same"). The Silver Line shows as part of the subway whenever Subway is on, and as ordinary buses (no lines or stations) when only Bus is on (`lookOf`).

- **Bus:** `ingestBuses`, `drawBus`. Vehicles carry `bus:true`, poll every 10 s only while on, have no preloaded shapes, never show a stopped state, and draw as dots (route-number tags from zoom 14). Tapping one opens the trip view; tapping that highlighted route switches to line view for it (`busLineAt`, `selectBusLine`): all its buses, no panel. Not done: tapping a bus route when no bus is selected (routes aren't drawn then).
- **Ferry:** see the Ferry layer section.
- **Commuter Rail:** Boston's `loadRail()` runs the first time the layer is turned on (routes of type 2, patterns with typicality 1-3 or canonical, simplified and de-duplicated per route and direction). Its trains join the normal vehicle poll, use the same markers in purple `#80276C`, and support trip and line views. Stations shared with the subway show the subway's dot while Subway is on (`stationOn`). Reset view still frames the subway.

### Stop board and bus search (Build 55)

- With a line isolated (line view or trip view), tapping a station/stop name or dot opens `openBoard`: next 5 per direction from `/predictions`, topped up from `/schedules` (marked "sched", only later than the last live time). It reuses the `#trip` sheet; × returns to what was underneath. If the sheet would cover the tapped stop, the map slides up to keep it visible (`showStop`).
- Magnifier button at the top of the left stack (`openFind`): search bus routes by number or terminal name; choosing one runs `isolateRoute`, which turns Bus on if needed, fits the map and shows both directions with stops (`loadBusRoute`). Stop names from zoom 15.

## Previewing and publishing

- Preview: push to `preview`, then give a commit-pinned link `https://raw.githack.com/markdmackenzie/mbta-live-map/<shortsha>/index.html`. raw.githack is only a proxy of this repo; nothing is uploaded to it. (GitHub Pages deploys only `main`.)
- **Seattle is live** (Build 87) on the shared `TEST` key; Marco is fine with that while only he and friends use it. Publishing `index.html` publishes every city.
- **Don't fast-forward `main` to `preview`.** On `main`: `git pull --ff-only`, `git fetch origin main`, `git diff origin/main preview --stat`, then `git checkout preview -- <every file listed>` (icons included), commit "Publish Build N", push, then merge `main` back into `preview`. `preview` has no upstream: push with `git push origin preview`.
- Verify the deploy after ~100 s by fetching `https://markdmackenzie.github.io/mbta-live-map/version.json?v=N`, or: `gh api "repos/markdmackenzie/mbta-live-map/deployments?sha=<full sha>"`, then that deployment's `/statuses` should show `success` (about 1–2 minutes).

### Stations, search and brightness (Build 57)

- Any printed station name (or its dot, at any zoom) is tappable at any time (`stationAt`, `pickStation`, `isolateStation`): isolates the lines stopping there and opens the board.
- Board: two columns, one per direction, end point on top (`column`), one section per line family.
- Bus stops on the two sides of a route are paired (`pairStops`), so either lists both directions.
- Search covers subway and commuter rail stations as well as bus lines (`showStation`).
- Brightness control in the left stack (`setStrength`, 0 to 1), not remembered between loads. Station names darken from zoom 15.5.

### On-screen UI (Marco wants only this; Build 61)

- **Title module** (top-left): "MBTA Service Map", then the layer toggles, then "N vehicles · updated N seconds ago" (only the last part changes length). No status dot. "About" sits at the right of the title row (Build 72).
- **One vertical stack under it:** search, favorites, locate, zoom (+, slider, −), brightness (gray circle, slider, white circle), reset (view and brightness). Sliders drag, and take the mouse wheel. Short screens (under 520 px) hide the sliders.
- **Never cover the tapped thing:** when a panel opens over the tapped car or stop, `uncover` slides the map up (stops: `showStop`; cars: `showCar`).
- **Focused name:** the station or stop whose arrivals are showing is one point larger and black (`hasFocus`), at any zoom.
- **Arrivals / trip panel:** bottom right; on phones it fills the width right of the stack.
- **Brightness** (`setStrength`, 0 to 1): 0 hides the basemap; 0.7 is full opacity; above that the tiles are darkened and given more contrast. Not saved between loads. Default is `LOOK.map * .7`.
- **Credits:** bottom-right.
- Hidden: Filters. City popup on the title (Build 87).

### Current location (Build 95)

Shared in `index.html` (`me`, `watchPlace`, `locate`, `drawMe`), so new cities get it with no work. Location is asked for 30 s after opening, or at once from the locate button or if already granted (Build 139); the dot (`#0A7CFF`, grows with the zoom steps, drawn last) doesn't move the map. The locate button under Search centres on it (not if more than 120 km from the city) and, where the browser requires a tap (iPhone, iPad), asks for compass access for the pointer. Position is not stored or sent. From Build 96 the first tap anywhere also asks for the compass; Marco saw the dot but no pointer on Build 95, so confirm on his device (a toast says if access is off or no reading arrives).

**Left stack (Build 96, Marco's order):** as the screen gets shorter, `fitStack()` shrinks the two sliders (min 44 px), then drops them for plus and minus only, then goes to two columns (`--side` moves the panels beside it).

### Every load starts the same (Marco's rule, Build 64)

Subway layer only (Seattle: plus Ferry), default brightness (basemap at 75%, Build 103; was 45%), and the whole subway framed as tightly as possible clear of the title panel and controls (`fitHome`), unless the city names a `home` view (Boston and Seattle). The Reset button returns to exactly this state. Do not save layers, brightness or view between sessions; within one, each city keeps its own across city changes (Build 107).

## Keys

- **CARTO basemaps key** `CARTO_KEY` in `initMap()`. Public in the page by design (client-side tile URLs). Marco accepted exposure; could restrict to `markdmackenzie.github.io` in CARTO's Basemaps dashboard or swap in a new key later (one line). Free tier 5M requests/month.
- **MBTA:** `builtInKey` in `cities/boston.js` (public in the page, shared rate limit). **BART:** BART's public key `MW9S-E7SL-26DU-VV8V`.

## Alerts, About and update check

- **Service alerts** (`pollAlerts`, every minute, for the layers switched on): one panel lists all unseen alerts; only "Dismiss" closes it; ids are kept per device in localStorage `mbtaAlertsSeen`. First pop-up is held 20 s after load (`ALERT_WAIT`), on every load. About → "Service alerts" shows all current ones at once, with "Close".
- **About panel** (link on the title row, same baseline as the title): © Mark MacKenzie 2026–2027 with help from Claude, build and date, credits, "not affiliated with the MBTA".
- **Self-update check:** on load, once an hour while on screen, and on tapping the build line in About.
- **Station boards:** where Green Line branches share a column, the line under each time is letter and final destination ("D · Riverside").
- **Reset / rotation:** `fitHome` calls `refit()` first, and `refit` runs again 400 ms after a rotation (iPhone kept a stale size).

## Testing approach

The development shell can't reach MBTA, BART, CARTO or map tiles. Testing is headless Chromium (Playwright) with mocked API responses (a simplified downtown Boston) and a locally served Leaflet (`npm pack leaflet@1.9.4`); the harness lived outside the repo, so rebuild it as needed (serve the repo through `page.route` at `https://app.test/` when geolocation matters). The icon PNGs are screenshots of the favicon SVGs at 180 and 32 px in the same Chromium, the touch icons with the gradient in place of the white square. The Boston splash art is inline in `index.html`; Seattle's is in `<template id="seaArt">`: change each together with its favicon. Fonts and tiles are blocked there, so text widths differ. Live API JSON can be viewed by opening the URL in a browser tool. Marco's iPhone is the real test.

## Known caveats / possible next items

- In very dense downtown areas when zoomed out, a few station names may be omitted rather than overlap.
- Government Center's name may cross the Blue Line to stay next to its dot.
- Cars on near-north–south track flip left/right when their heading crosses vertical (softening not yet done; mention only if it comes up).
- Zoomed all the way out on a phone, the minimum zoom may start at marker step 2 or 3.
- Not tested live: line-panel end stops for ferries, Seattle and branched rail lines.
- UI cleanup is ongoing; Marco leads it. Don't add features or UI he hasn't asked for.

## Cities (Build 88: one file per city)

- `index.html` is the shared page. Each city is a file in `cities/` that is fetched only when chosen (`loadCity`, tagged `?v=BUILD`): `boston.js`, `seattle.js`, `sanfrancisco.js` (BART, parked, not listed).
- Address picks the city: no hash is Boston, `#seattle` or `#sea` is Seattle. Tapping the title opens "Choose a city". Changing city reloads the page. Marco wants a nicer switcher once there are several cities.
- Adding a city: add `cities/<name>.js`, which calls `registerCity(adapter)`, and one line in `CITIES`. The adapter has `get()` returning MBTA V3-shaped JSON plus `id, name, cars, tz, agency, rail, subwayLabel, busMs, seenStore, dataCredit, notAffiliated, lineName, famName, tagOf, skipBus`, and optionally `letter`, `carArt`, `carSmall`, `doors`, `tinyDots`, `shortNames`. City files use the page's top-level helpers and state directly (classic scripts share them). Don't branch on a city name in shared code.
- Some Boston-only conditions remain in shared code (Red Line branches on boards, Silver and Mattapan styling); they key on route ids and do nothing elsewhere.
- Seattle: OneBusAway Puget Sound, `OBA_KEY='TEST'` (shared, throttled). Marco requested a personal key on 2026-12-24 (up to 20 days). 1 and 2 Lines side by side on shared track, Link car art after Marco's photo (no agency logos), 1/2 labels southbound Lynnwood to International District, buses every 30 s. No Sounder.
- **`version.json` must match `BUILD`** on every build (the update check reads it).

## Seattle buses (Build 98)

`AREAS` in `cities/seattle.js`: each bus agency and its bounding box (from `agencies-with-coverage`; Kitsap's east edge trimmed off the Seattle waterfront). Each 30 s poll fetches only agencies whose box meets the view; `moreBuses()` makes a map move into a new area fetch at once. Route numbers come from each reply's `references.routes`; route lists are fetched only for search, where the added agencies are named (numbers repeat).

Measured 2026-12-26, compressed, per poll: Metro 162 KB, Sound Transit 33, Community 26, Pierce 17, Intercity 14, Kitsap 10, Everett 5, Streetcar 3. About 31 MB/hour at the opening view (all but Intercity), 27 downtown.

## Ferry layer (Build 89 Boston, Build 92 Seattle)

- Fourth toggle "Ferry" (`S.ferry`). `loadExtra('Ferry',4)` fetches the routes on first use; dock names drop gate and North/South so Long Wharf is one stop. Dashed teal `#008EAA` routes; boat marker in `cities/boston.js` (`boatMarker`, through the adapter's `markers`). Boats off their drawn route are shown where they report. No riders animation.
- Built and checked with mock vehicles only; not yet seen with live boats. `boatMarker` is in `index.html`, shared.
- **Seattle (WSF, OBA agency 95):** `loadFerries()` in `cities/seattle.js`. Each direction is its own route (38), so track and docks are fetched once per crossing (19 requests, cached a day) and mirrored, busiest first, drawn as they arrive. Boats: one `vehicles-for-agency/95` request per poll, only those on a predicted trip, at their reported `location` (not `tripStatus.position`, which was kilometres off for some). That is the fallback: since Build 114 boats come from WSDOT's vessel API when `WSF_CODE` is set (it is). Boat names: `BOATS` maps WSF vessel numbers (the number in the OBA vehicle id) to names, shown in the trip panel through the adapter's `vehicleName`.
- `boatMarker` (Build 93): as long as a train at every step, a quarter taller than a train at steps 1-6 (Marco wants boats to look as large as trains).

## Vehicle movement (Build 90)

`moveAnim()` (shared): a train moves only along its track (up to 4 km, in 1.2-3 s when catching up), otherwise fades out and back in (`warp`). Off-route buses and boats glide only hops under 600 m. Marco's rule: nothing slides across the map where there are no tracks.

## Open items

- Ideas suggested to Marco when he asked what's missing (not requested): "where am I" button, ambient display mode (screen stays awake, controls fade), elevator/escalator outages, favorite stations.
- First run: decided against (Marco, 2026-12-27). Don't propose it again.
- Later cities: see the San Francisco section (BART code is parked in `cities/sanfrancisco.js`).

- **Builds 116–121** (121: splash in Inter Tight, same card layout) (120: only the city word opens the city menu; alerts 30 s after opening, later if a panel or location prompt is up; title and controls fade after 8 s, back on tap or mouse move): new app icon; splash screen in Sky Clock's card style (3 s or a tap, skipped on city change), its train swooshing in; renamed Boston Transit Tracker (tile name "BOS Transit"; Seattle is an unadvertised extra at `#seattle`); after the splash `building()` stages city, lines, stations, cars within 3 s.

- **Favorites** (Builds 122-134, spec agreed with Marco; matches Sky Clock's interaction pattern, keep it that way): heart in the trip, stop and line panels (a tapped line opens a panel; shared track lists each route with its own heart); heart button under search, filled while the list is open. List: add row for the open panel's selection, then Stations and Routes, newest first; tap swoops there (`swoopTo`, also used by search results). Long press / swipe left / right-click = edit mode (grips, red minus, Done in place of the X); drag leaves a gap and a ghost, legal drops open a space. List stops 40px above the screen bottom or 20px above an open info panel (applies even when side by side on wide screens). Other map buttons close it. `localStorage` `favs_<city id>`.
