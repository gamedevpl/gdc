import { canOrder, fieldOrders } from "./theatre.js";
import { missions, heavy, symbols, remaining, fallTime } from "./ordnance.js";
import { report, spottedColumn } from "./dispatch-view.js";
import { intel, confirmedLock } from "./intelligence.js";
import { sectorDroneStatus } from "./observers.js";
import { headings, neighbor, sectors } from "./routes.js";
import { overview } from "./command-map.js";
import { icon } from "./symbols.js";
import { goal, clock } from "./operation.js";
import { ready, delays, supportPattern, patrolTime, scanned } from "./support.js";
import { loads, canLoad, fireDelay, dangerClose, onMap, stock, reload } from "./battery.js";
import { STAGES, stageStatus } from "./campaign.js";

const words = {
  sweep: ["V · Zwiad 240 m przez 65 s · wskaż teren", "V · Scout 240 m for 65 s · mark ground"],
  radio: ["Tylko meldunki · nowy dron za", "Radio only · replacement in"],
  link: ["Q/E · obrót kamery · Home · mapa sztabowa · V · zwiad", "Q/E · turn camera · Home · command map · V · scout"],
  fpvLock: ["FPV · cel namierzony — kliknij OGNIA (Enter)", "FPV · target locked — tap FIRE (Enter)"],
  fpvPoint: ["FPV · atak w punkt — kliknij OGNIA (Enter)", "FPV · point strike — tap FIRE (Enter)"],
  viewScout: ["V · Podgląd patrolu", "V · View patrol"],
  local: ["Dron sektora", "Sector drone"],
  reconFeed: ["Zwiad", "Scout"],
  strategic: ["Mapa sztabowa · Q/E obraca mapę", "Command map · Q/E rotates map"],
  noEyes: ["Brak obrazu · wyślij zwiad (V)", "No feed · send a scout (V)"],
  fog: ["MGŁA", "FOG"],
  blindShot: ["Ostrzał bez obserwacji · OGNIA (Enter)", "Blind fire · FIRE (Enter)"],
  needEyes: ["Laser wymaga widoczności celu", "Laser needs line of sight"],
  reconHelp: [
    "Cień na mapie oznacza teren poza zasięgiem obserwacji. Liczby pokazują zauważonych żołnierzy. <b>?</b> to ostatnia pozycja przez 50 s. Wyślij <b>zwiad (V)</b>, wskaż teren i zatwierdź Enterem. Dron obserwuje obszar w promieniu 240 m przez 65 s.",
    "Shading marks ground beyond observation range. Counts include spotted troops only. <b>?</b> marks the last sighting for 50 s. Select <b>Scout (V)</b>, mark the ground and press Enter. The patrol watches a 240 m radius for 65 s.",
  ],
  reserveFeed: ["Dron dowództwa", "HQ drone"],
  bridge: ["Zerwana przeprawa · opóźnienie do 36 s", "Bridge down · up to 36 s delay"],
  bailout: ["Awaryjne opuszczenie pojazdów", "Emergency dismount"],
  breakthrough: ["Taktyczna gra wojenna · Dowodzenie z drona", "Real-time tactical wargame · Drone command"],
  thermal: ["Termowizja drona · T · zbliż widok", "Thermal camera · T · zoom in"],
  flak: ["Mobilna OPL z radarem i zagłuszarką", "Mobile air defence with radar and jammer"],
  shotDown: ["OPL · zestrzelenie", "Air defence · shootdown"],
  airLoss: ["Utracono maszynę", "Aircraft lost"],
  disrupted: ["WRE · zakłócono celowanie", "EW · enemy aim disrupted"],
  tank: ["Wyślij czołg ze sztabu", "Send a tank from HQ"],
  truck: ["Ciężarówka naprawcza i +6 pocisków", "Supply & repair truck · +6 shells"],
  screen: ["Zasłona dymna · 32 s", "Smoke screen · 32 s"],
  dig: [
    "Umocnij pozycję i rozstaw miny · wymaga piechoty w obronie",
    "Fortify and lay mines · requires infantry holding ground",
  ],
  jam: ["WRE · zakłóć naprowadzanie i osłoń własne drony przez 42 s", "EW · disrupt targeting and protect friendly drones for 42 s"],
  lastMinute: ["Ostatnia minuta", "Last minute"],
  replay: ["Powtórka", "Replay"],
  stopReplay: ["Wróć do wyniku", "Return to results"],
  waitingReplay: ["Odtwarzanie rozkazów…", "Rebuilding battle…"],
  treated: ["Opatrzeni", "Treated"],
  regroups: ["Przegrupowania", "Regroups"],
  regroup: ["Oddział pod ostrzałem · przegrupowanie", "Unit under fire · regrouping"],
  delivered: ["Dostawa amunicji", "Ammunition delivered"],
  intercepted: ["Przechwycono atak", "Attack intercepted"],
  denied: ["Wróg przechwycił wsparcie", "Air support intercepted"],
  repaired: ["Naprawa pojazdu", "Vehicle repaired"],
  dug: ["Pozycja umocniona", "Position fortified"],
  lostSector: ["Utracony sektor", "Sector lost"],
  wreck: ["Wrak", "Wreck"],
  disabled: ["Unieruchomiony", "Disabled"],
  damaged: ["Uszkodzony", "Damaged"],
  wrecks: ["Wraki", "Wrecks"],
  hitReport: ["Skutki ostrzału", "Fire report"],
  needHold: ["Brakuje sektorów w głębi frontu D–G", "Advance farther into deep zone D–G"],
  needMore: ["Brakuje utrzymanych sektorów D–I", "Hold more sectors in frontline D–I"],
  secureFront: ["Utrzymano obie linie", "Both objectives secured"],
  start: ["Rozpocznij bitwę", "Start battle"],
  startMap: ["Zobacz całą mapę", "Full map first"],
  plan: ["Planuj na pauzie", "Plan while paused"],
  storm: ["Operacja Burza · Dowodzenie z drona", "Operation Storm · Drone command"],
  classicTag: ["Taktyczna gra wojenna · Dowodzenie z drona", "Real-time tactical wargame · Drone command"],
  sideBlue: ["NIEBIESCY (wschód) = TY", "BLUE (east) = YOU"],
  sideRed: ["CZERWONI (zachód) = WRÓG", "RED (west) = ENEMY"],
  objectiveShort: [
    "Do 15:00 zajmij i utrzymaj 5 sektorów frontu (D–I), w tym 3 głęboko na linii wroga (D–G).",
    "By 15:00 capture & hold 5 frontline sectors (D–I), including 3 deep in enemy ground (D–G).",
  ],
  startContext: [
    "Bitwa trwa od 05:45 (utrzymujesz 3/5 sektorów). Pierwszy cel: przełamanie okopu w F2.",
    "Battle already underway at 05:45 (you hold 3/5 sectors). First goal: break through Sector F2.",
  ],
  stepShell: ["Wezwij wsparcie", "Fire support"],
  stepAssault: ["Szturm piechoty", "Order assault"],
  stepMap: ["Dowódź frontem", "Command front"],
  director: ["Auto-kamera śledzi akcję · C", "Auto-camera follows action · C"],
  rockets: ["Salwa 12 rakiet", "Rocket barrage ×12"],
  heli: ["Śmigłowiec szturmowy · 2 podejścia", "Attack gunship · 2 runs"],
  fpv: ["Dron FPV · śledzi pojazd lub wyrzutnię", "FPV drone · locks onto vehicle or launcher"],
  salvoIn: ["Rakiety wroga", "Hostile rockets"],
  heliIn: ["Wrogi śmigłowiec", "Hostile gunship"],
  escort: ["Nasz śmigłowiec", "Our air support"],
  shellsIn: ["Moździerze", "Mortar fire"],
  resupply: ["Amunicja +", "Ammunition +"],
  launcher: ["Wyrzutnia wroga", "Enemy launcher"],
  neutralized: ["Wyrzutnia zniszczona", "Launcher destroyed"],
  shooting: ["Odpala rakiety", "Launching"],
  contact: ["Skocz do walki", "Jump to fight"],
  jump: ["Skocz do meldunku", "Jump to report"],
  wonGround: ["Zajęto sektor", "Sector captured"],
  lostGround: ["Utracono sektor", "Sector lost"],
  more: ["Kliknij sektor w strefie D–G i wyślij piechotę (Obrona / Szturm)", "Click a sector in D–G and send infantry (Defend / Assault)"],
  expand: ["Kliknij wolny sektor w strefie D–I i kliknij Broń / Szturm", "Click an open sector in D–I and tap Defend / Assault"],
  needInfantry: ["Potrzebna piechota do przejęcia", "Infantry needed to hold"],
  deploy: ["Desant piechoty", "Troops unloading"],
  travel: ["Dojazd kolumny", "Column en route"],
  waiting: ["Piechota czeka na salwę", "Infantry waits for shells"],
  advance: ["Natarcie", "Advancing"],
  cover: ["Ogień osłonowy", "Covering fire"],
  pinned: ["Przygwożdżeni", "Pinned down"],
  opening: ["Wróg pod ogniem · Szturm!", "Enemy pinned · Assault!"],
  holdLine: ["Wymiana ognia", "Exchanging fire"],
  rush: ["Szturm · wróg przygwożdżony", "Rushing · enemy suppressed"],
  breach: ["Na pozycji wroga", "Inside enemy trench"],
  counter: ["Kontratak wroga!", "Enemy counterattack!"],
  column: ["Nadciąga kolumna wroga", "Enemy column approaching"],
  retreat: ["Odwrót", "Falling back"],
  secure: ["Przejmowanie sektora", "Capturing sector"],
  secured: ["Sektor utrzymany", "Sector held"],
  prepareVillage: ["Ostrzelaj zachodnią część G5 (F) → Szturm (2)", "Hit the west side of G5 (F) → Assault (2)"],
  prepare: ["Ostrzelaj lewy okop (F) → potem kliknij Szturm (2)", "Shell the red trench (F) → then tap Assault (2)"],
  cancel: ["Anuluj ostatni rozkaz · Z", "Cancel last order · Z"],
  "abort-shell": ["Przerwij ostrzał", "Cancel barrage"],
  "abort-air": ["Odwołaj nalot", "Cancel airstrike"],
  "abort-scout": ["Odwołaj zwiad", "Recall scout"],
  air: ["Nalot bombowy", "Airstrike"],
  scout: ["V · Dron zwiadowczy (wykrywa wroga przez 65 s)", "V · Scout drone (reveals enemies for 65 s)"],
  incoming: ["Ostrzał wroga!", "Incoming enemy fire!"],
  raid: ["Wrogi nalot!", "Enemy airstrike!"],
  edge: ["Przesuń cel w głąb mapy", "Move target inside the map border"],
  split: ["Przenieś tylko jeden pluton", "Move one platoon only"],
  "dir-advance": ["Naprzód", "Advance"],
  "dir-fallback": ["Cofnij", "Fall back"],
  "dir-leftFlank": ["Lewa flanka", "Left flank"],
  "dir-rightFlank": ["Prawa flanka", "Right flank"],
  "dir-defend": ["Broń tutaj", "Hold here"],
  inspect: ["Przybliż / oddal sektor", "Zoom sector view"],
  losses: ["Odwrót po stratach", "Withdrawal at loss limit"],
  expired: ["Odwrót o wyznaczonej porze", "Scheduled withdrawal"],
  blocked: ["Kolumna zatrzymana w", "Column blocked at"],
  failed: ["Brak wolnej piechoty lub czasu na dojazd", "No spare infantry or time to reach sector"],
  catalog: ["Katalog GDC", "GDC catalog"],
  lang: ["English", "Polski"],
  pause: ["Pauza / wznów · P", "Pause / resume · P"],
  reset: ["Restart bitwy · R", "Restart battle · R"],
  rate: ["Tempo symulacji (1× / 5× / 15×)", "Simulation speed (1× / 5× / 15×)"],
  sound: ["Dźwięk · M", "Sound · M"],
  help: ["Instrukcja i skróty", "Field guide & controls"],
  more: ["Więcej", "More"],
  menuReset: ["Restart", "Restart"],
  menuSound: ["Dźwięk", "Sound"],
  menuHelp: ["Instrukcja", "How to play"],
  menuCatalog: ["Katalog GDC", "GDC catalog"],
  plus: ["Przybliż (+)", "Zoom in (+)"],
  minus: ["Oddal (−)", "Zoom out (−)"],
  map: ["Mapa całego frontu · Home", "Full front map · Home"],
  push: ["Szturm piechoty · 2", "Infantry assault · 2"],
  attack: ["Szturm", "Assault"],
  guard: ["Obrona", "Defend"],
  control: ["Kontrola sektora (Czerwoni vs Niebiescy)", "Sector control (Red vs Blue)"],
  objective: [
    "Cel na 15:00: utrzymaj piechotą 5 sektorów D–I (w tym 3 w D–G).",
    "Goal at 15:00: hold 5 sectors in D–I with infantry (3 in D–G).",
  ],
  resume: ["▶ Wznów · P", "▶ Resume · P"],
  hold: ["Broń pozycji · 1", "Defend sector · 1"],
  gun: ["Artyleria, rakiety, nalot i zwiad · F", "Artillery, rockets, airstrike & scout · F"],
  units: ["Odwody, czołgi, OPL i WRE · 3", "Reserves, armour, SAM & EW · 3"],
  line: ["Wyślij pluton piechoty", "Send infantry platoon"],
  support: ["Wyślij drużynę KM", "Send machine-gun team"],
  offLine: ["Wycofaj pluton piechoty", "Recall infantry platoon"],
  offSupport: ["Wycofaj drużynę KM", "Recall MG team"],
  until: ["Utrzymaj sektor do godziny", "Hold sector until"],
  threshold: ["Automatyczny odwrót po stratach", "Auto-withdraw at losses"],
  withdraw: ["Wycofaj cały sektor do bazy", "Withdraw entire sector"],
  close: ["Zamknij · Esc", "Cancel · Esc"],
  send: ["Potwierdź ostrzał · Enter", "Confirm & fire · Enter"],
  aim: ["Kliknij teren, aby wskazać cel — potem kliknij OGNIA", "Click ground to mark target — then tap FIRE"],
  aimReady: ["Cel wyznaczony · kliknij OGNIA (Enter), aby odpalić", "Target marked · tap FIRE (Enter) to launch"],
  unitsHint: ["Wyślij posiłki przyciskiem +", "Tap + for reinforcements"],
  mapCompassHint: ["Kliknij strzałki wokół sektora, by ruszyć oddziały na sąsiednie pola", "Tap arrows around sector to advance, flank, or fall back"],
  danger: ["Uwaga: swoi żołnierze w strefie rażenia!", "Warning: friendly troops in blast zone!"],
  lost: ["Dolot nowego drona", "New drone en route"],
  won: ["Zwycięstwo · Front utrzymany", "Victory · Front held"],
  defeat: ["Porażka · Front przełamany", "Defeat · Front lost"],

  // Short crisp micro-labels under HUD icons (EN / PL)
  lblMap: ["MAPA", "MAP"],
  lblAuto: ["AUTO", "AUTO"],
  lblCam: ["KAM", "CAM"],
  toggleFeeds: ["Kamery, laser i nagrywanie", "Cameras, laser and recording"],
  lblThermal: ["TERMO", "IR"],
  lblYou: ["TY", "YOU"],
  lblFoe: ["WRÓG", "FOE"],
  lblReserves: ["Odwody", "Reserves"],
  lblArty: ["Artyleria", "Artillery"],
  lblRockets: ["Rakiety", "Rockets"],
  lblHeli: ["Śmigł.", "Gunship"],
  lblFpv: ["FPV", "FPV"],
  lblAir: ["Nalot", "Airstrike"],
  lblScout: ["Zwiad", "Scout"],
  lblFire: ["OGNIA", "FIRE"],
  lblCancel: ["Anuluj", "Cancel"],
  lblTank: ["Czołg", "Tank"],
  lblTruck: ["Naprawa", "Supply"],
  lblSmoke: ["Dym", "Smoke"],
  lblFortify: ["Miny", "Mines"],
  lblJam: ["WRE", "Jam"],
  lblFlak: ["OPL", "SAM"],
  lblInf: ["Piechota", "Infantry"],
  lblMg: ["KM", "MG Team"],
  lblUntil: ["Do godz.", "Hold til"],
  lblLoss: ["Straty", "Max loss"],
  lblRetreat: ["Wycofaj", "Retreat"],

  // Guided 3-step live coach strings
  c1Title: ["Krok 1/3 · Osłab czerwony okop", "Step 1/3 · Soften the red trench"],
  c1Body: [
    "Wybierz rakiety, wskaż zaznaczony okop w F2 i kliknij OGNIA.",
    "Choose rockets, tap the marked trench in F2, then tap FIRE.",
  ],
  c1Aim: [
    "Kliknij w zaznaczony obszar w F2. Rakiety namierzą środek okopu.",
    "Tap inside the marked area in F2. Rockets lock onto the center of the trench.",
  ],
  c1Fire: [
    "Cel gotowy! Kliknij pomarańczowe OGNIA (Enter), aby odpalić salwę.",
    "Target locked! Tap the amber FIRE button (Enter) to launch.",
  ],
  c1Btn: ["Celuj rakiety", "Aim Rockets"],
  c1BtnShell: ["Celuj artylerię", "Aim Artillery"],
  c1BtnFire: ["OGNIA!", "FIRE!"],

  c2Title: ["Krok 2/3 · Wyślij piechotę do szturmu", "Step 2/3 · Order infantry assault"],
  c2Body: [
    "Kliknij Szturm (2). Niebieska piechota bezpiecznie poczeka na koniec salwy i wbiegnie do okopu.",
    "Tap Assault (2). Blue infantry waits safely for your shells to land, then storms the trench.",
  ],
  c2Btn: ["Szturm F2", "Assault F2"],
  c1Manual: ["Wskaż cel w okolicy okopu F2.", "Pick a target near the F2 trench."],
  restoring: ["Odtwarzam bitwę…", "Restoring battle…"],
  resumeError: ["Zapis niezgodny z tą wersją", "Save incompatible with this version"],

  c3Title: ["Krok 3/3 · Zobacz cały front 6×4 km", "Step 3/3 · Open the full 6×4 km map"],
  c3Body: [
    "Otwórz mapę (Home). Obserwuj, jak trzeci pluton zbliża się do F2.",
    "Open the map (Home). Watch the third platoon approach F2.",
  ],
  c3Btn: ["Otwórz mapę", "Open Map"],

  cDoneTitle: ["✓ Dowodzisz operacją!", "✓ You're in command!"],
  cDoneBody: [
    "Cień oznacza brak rozpoznania. Znak ? to ostatni kontakt. Wyślij zwiad (V), wskaż teren i zatwierdź.",
    "Dark ground is unobserved. A ? marks a lost contact. Choose Scout (V), mark the terrain and confirm.",
  ],
  cDoneBtn: ["Rozumiem", "Got it"],
  skipCoach: ["Pomiń przewodnik", "Skip guide"],

  // Dedicated Field Guide modal (? button)
  guideTitle: ["Jak grać w Winter Command", "How to Play Winter Command"],
  guideClose: ["Zamknij", "Close"],
  guideReplay: ["Pokaż 3-krokowy samouczek", "Replay 3-step guide"],
  gSec1H: ["1. Cel i kolory na mapie", "1. Goal & Side Colors"],
  gSec1P: [
    "Dowodzisz <b class='b'>Niebieskimi (wschód)</b> przeciwko <b class='r'>Czerwonym (zachód)</b>. Czołgi i artyleria osłabiają wroga, ale <b>tylko piechota przejmuje sektor</b>.",
    "You command <b class='b'>Blue forces (east)</b> against <b class='r'>Red (west)</b>. Tanks and shells soften defenders, but <b>only infantry can capture ground</b>.",
  ],
  gSec2H: ["2. Jak zdobyć broniony sektor", "2. How to Take a Contested Sector"],
  gSec2P: [
    "Wybierz wsparcie ogniowe (<b>Artyleria F</b>, <b>Rakiety ×12</b>, <b>Śmigłowiec</b> lub <b>FPV</b>), kliknij wrogi okop lub kolumnę i potwierdź <b>OGNIA (Enter)</b>. Następnie kliknij <b>Szturm (2)</b> — Twoja piechota automatycznie zaczeka na koniec ostrzału i ruszy na osłabionych obrońców. <b>Obrona (1)</b> wycofuje ich z powrotem za osłonę.",
    "Pick fire support (<b>Artillery F</b>, <b>Rockets ×12</b>, <b>Gunship</b>, or <b>FPV</b>), click the enemy trench or column, and hit <b>FIRE (Enter)</b>. Then tap <b>Assault (2)</b> — your infantry automatically waits for the barrage to finish before rushing in. <b>Defend (1)</b> pulls them back to cover.",
  ],
  gSec3H: ["3. Mapa frontu, ruch i odwody", "3. Command Map, Moving & Reserves"],
  gSec3P: [
    "Kliknij <b>MAPA (Home)</b> po prawej, aby oddalić widok na cały front. Kliknij <b>niebieski sektor</b>, aby wyświetlić strzałki ruchu (naprzód / flanka / odwrót). Kliknij <b>pusty sektor</b> i wybierz <b>Obrona</b> lub <b>Szturm</b>, aby wysłać tam nowy pluton. Panel <b>Odwody (3)</b> daje dodatkową piechotę, KM, czołgi, OPL, ciężarówkę naprawczą (+6 pocisków), dym, miny i zakłócanie.",
    "Tap <b>MAP (Home)</b> on the right to zoom out to the full front. Tap any <b>blue sector</b> to reveal move/flank/retreat arrows. Tap an <b>empty sector</b> and choose <b>Defend</b> or <b>Assault</b> to deploy a platoon there. Open <b>Reserves (3)</b> for extra infantry, MG teams, tanks, air defence, a supply/repair truck (+6 shells), smoke, mines, and electronic warfare.",
  ],
  combinedGuide: [
    "<b>Czołgi</b> polują na pancerz. Po desancie transportery osłaniają piechotę. Każda drużyna ma dwie rakiety ppanc. <b>OPL</b> wykrywa lotnictwo w zewnętrznym kręgu. W wewnętrznym zmusza je do odwrotu lub zestrzeliwuje. Po strzale ładuje 32 s. Zespoły KM zwalczają też śmigłowce z bliska. <b>WRE</b> przez 42 s zakłóca celowanie wroga i osłania własne drony oraz lotnictwo. Wybierz sektor z piechotą lub w zasięgu radaru.",
    "<b>Tanks</b> hunt armour. Carriers cover infantry after unloading. Each squad carries two AT rockets. <b>SAM</b> tracks aircraft in the outer ring. Inside the inner ring it can force a retreat or shoot them down. Reload takes 32s. MG teams also engage nearby helicopters. <b>Jam</b> disrupts enemy aim and shields friendly drones and aircraft for 42s. Select a sector with infantry or within radar range.",
  ],
  gSec4H: ["4. Kamery, drony i sterowanie", "4. Feeds, Drones & Controls"],
  gSec4P: [
    "<b>Przeciągnij</b> przesuwanie · <b>Dwuklik / kółko</b> zbliżenie · <b>PPM / ŚPM / Shift+przeciągnij / Q,E</b> orbita · Dron sam lata na <b>granicy ryzyka</b>: gdy wróg otwiera ogień, automatycznie wznosi się na bezpieczny pułap, a przybliżenie przechodzi z <b>optycznego (1–4×)</b> w <b>cyfrowy (&gt;4×)</b> · <b>U</b> zmiana drona · <b>G</b> Laser Ping · <b>4–8</b> Dron / Kask / Wóz IR / OP / FPV · <b>M</b> dym z kasku · <b>[ / ]</b> źródło · <b>T</b> termowizja · <b>O</b> PiP · <b>X</b> WebGPU · <b>B</b> czysty kadr · <b>REEL / REC</b>.",
    "<b>Drag</b> pan · <b>Double-click / wheel</b> zoom · <b>Right/Middle/Shift-drag or Q/E</b> orbit · Your drone rides the <b>risk boundary</b> automatically: under fire it climbs to standoff altitude and zooms via <b>optical (1–4×)</b> then <b>digital (&gt;4×)</b> · <b>U</b> swap drone · <b>G</b> Laser Ping · <b>4–8</b> Drone / Helmet / Vehicle FLIR / OP / FPV · <b>M</b> squad smoke · <b>[ / ]</b> cycle source · <b>T</b> FLIR thermal · <b>O</b> PiP · <b>X</b> WebGPU · <b>B</b> clean HUD · <b>REEL / REC</b>.",
  ],
  feedDrone: ["DRON", "DRONE"],
  feedHelmet: ["KASK", "HELMET"],
  feedVehicle: ["WÓZ IR", "VEH IR"],
  feedOp: ["OP", "OP"],
  feedFpv: ["FPV", "FPV"],
  uavLive: ["DRON OK", "UAV LIVE"],
  uavFire: ["POD OGNIEM ▲", "UNDER FIRE ▲"],
  uavClimb: ["PUŁAP ▲", "STANDOFF ▲"],
  uavDown: ["DRON ZESTRZ.", "UAV DOWN"],
  uavIsr: ["ZWIAD ISR", "ISR PATROL"],
  uavBlind: ["BRAK DRONA", "NO UAV"],
  uavTip: [
    "Status udronowienia wybranego sektora: własne sektory i oddziały dają lokalnego drona; poza nimi użyj zwiadu (V)",
    "Drone coverage in selected sector: held sectors and troops provide local drones; send Scout (V) for blind ground",
  ],
  swapTip: ["Zmień na świeżego drona z puli (U)", "Swap to fresh drone in fleet (U)"],
  pingBtn: ["✦ PING", "✦ PING"],
  pingTip: ["Laser Ping (G): kliknij cel, by zwiększyć celność artylerii/rakiet przez 18s", "Laser Ping (G): click target to guide artillery/rockets for 18s"],
  pingHint: ["✦ Kliknij teren, aby podświetlić cel laserem (Esc anuluje)", "✦ Click ground to lase target for precision fire (Esc cancels)"],
  ewWarn: ["⌁ WRE · PRZEŁĄCZ NA KASK/BTR/OP", "⌁ EW JAM · USE HELMET/BTR/OP"],
  pipTitle: ["PODGLĄD NA ŻYWO", "LIVE WATCH"],
  pipExpand: ["Powiększ na pełny ekran", "Expand to full screen"],
  pipOpen: ["PiP", "PiP"],
  gpuTip: ["Akceleracja optyki WebGPU (X): bloom + auto-ekspozycja + wyostrzanie FLIR", "WebGPU optical compute pass (X): bloom + auto-exposure + FLIR sharpening"],
  exitFeed: ["← DRON", "← DRONE"],
  helmetSmoke: ["DYM [M]", "SMOKE [M]"],
  helmetSmokeTip: ["Rzuć zasłonę dymną przed oddziałem (M)", "Pop smoke screen for this squad (M)"],
  helmetFire: ["✦ OGIEŃ TU", "✦ FIRE HERE"],
  helmetFireTip: ["Wyceluj artylerię/rakiety w punkt celownika", "Call fire support straight onto crosshair"],
  flirSpot: ["FLIR · CEL", "FLIR LOCK"],
  highlightsBtn: ["▶ REEL", "▶ REEL"],
  highlightsFull: ["Skrót bitwy", "Highlights"],
  highlightsTip: ["Auto-montaż 4 ujęć z Twojej bitwy (Kask, FLIR/FPV, OP, Dron)", "Auto-directed 4-cut highlight reel of your battle"],
  recBtn: ["● REC", "● REC"],
  recTip: ["Nagraj widok kamery i dźwięk gry (WebM, do 15 s)", "Record camera view and game audio (WebM, up to 15 s)"],
  recSaved: ["✓ KLIP", "✓ SAVED"],
  cleanHudBtn: ["HUD [B]", "HUD [B]"],
  cleanHudTip: ["Ukryj/pokaż interfejs pod ujęcia filmowe (B)", "Toggle clean cinema HUD (B)"],
  weatherSquall: ["❄ ZAWIEJA", "❄ SQUALL"],
  weatherDusk: ["☾ ZMIERZCH", "☾ DUSK"],
  exitHighlights: ["Zakończ skrót", "Exit reel"],
  resumeSave: ["Wznów zapisaną bitwę", "Resume saved battle"],
  nextStage: ["Następny etap →", "Next stage →"],
  resetProgress: ["Resetuj postęp kampanii", "Reset campaign progress"],
  saved: ["● ZAPISANO", "● SAVED"],
  stageLocked: ["Zalicz poprzedni etap, aby odblokować", "Clear previous stage to unlock"],
  stage1Short: ["Etap 1 · F2", "Stage 1 · F2"],
  stage2Short: ["Etap 2 · G5", "Stage 2 · G5"],
  stage3Short: ["Etap 3 · Front", "Stage 3 · Front"],
  stageFail: ["Cel etapu nieosiągnięty", "Stage objective missed"],
};

const text = (el, v) => {
  if (el && el.textContent !== String(v)) el.textContent = v;
};
const pressed = (el, on) => {
  if (el && el.getAttribute("aria-pressed") !== String(on)) el.setAttribute("aria-pressed", on);
};
const label = (el, v) => {
  if (el && el.ariaLabel !== v) el.setAttribute("aria-label", v);
};
function picture(el, name) {
  if (!el || el.dataset.symbol === name) return;
  el.dataset.symbol = name;
  el.querySelector("svg").outerHTML = icon(name);
}

export function mountHud(host, dispatch) {
  const root = document.createElement("section");
  root.id = "winter";
  document.querySelector("main").append(root);
  document.body.classList.add("winter-session");
  let lang, mode, tip, hover, delay, pulsedEl = null;
  // Phones have no Enter or P key and nothing to click, so drop those hints there.
  const touch = globalThis.matchMedia?.("(hover: none) and (pointer: coarse)").matches;
  const word = (id) => {
    const text = words[id]?.[lang === "pl" ? 0 : 1] || id;
    if (!touch || !words[id]) return text;
    return text
      .replace(/\s*\(Enter\)| · Enter\b| · P$/g, "")
      .replace(/\s*\((?:[A-Z]|\d|Home|Esc)\)/g, "")
      .replace(/ · (?:[A-Z]|Home|Esc)$/g, "")
      .replace(/ F<\/b>/g, "</b>")
      .replace(/ and press Enter/g, " and confirm")
      .replace(/ i zatwierdź Enterem/g, " i zatwierdź")
      .replace(/\bClick/g, "Tap")
      .replace(/\bCLICK/g, "TAP")
      .replace(/KLIKNIJ/g, "DOTKNIJ")
      .replace(/\bclick/g, "tap")
      .replace(/Kliknij/g, "Dotknij")
      .replace(/kliknij/g, "dotknij");
  };
  const find = (selector) => root.querySelector(selector);
  const btn = (id) => find(`[data-cmd="${id}"]`);
  function button(id, name = id, extra = "", cls = "") {
    return `<button type="button" class="${cls}" data-cmd="${id}" aria-label="${word(id)}">${name ? icon(name) : ""}${extra}</button>`;
  }
  const weaponMicro = {
    air: "lblAir",
    scout: "lblScout",
    rockets: "lblRockets",
    heli: "lblHeli",
    fpv: "lblFpv",
  };
  const fieldMicro = {
    tank: "lblTank",
    flak: "lblFlak",
    truck: "lblTruck",
    screen: "lblSmoke",
    dig: "lblFortify",
    jam: "lblJam",
  };
  const vehicles = ["tank", "flak", "truck"];
  function rail(mode, op) {
    const plate = (html) => `<div class="plate">${html}</div>`;
    const close = button("close", "close", `<small class="lbl">${word("lblCancel")}</small>`);
    if (mode === "aim")
      return plate(
        loads.map((n) => button("load" + n, "salvo" + n, `<b>×${n}</b>`)).join("") +
          "<hr>" +
          button("air", "air", `<b></b><small class="lbl">${word("lblAir")}</small>`) +
          button("scout", "drone", `<b></b><small class="lbl">${word("lblScout")}</small>`) +
          (op.storm
            ? heavy
                .map((k) => button(k, k, `<b></b><small class="lbl">${word(weaponMicro[k])}</small>`))
                .join("")
            : "") +
          "<hr>" +
          button("send", "fire", `<b>${fireDelay}s</b><small class="lbl">${word("lblFire")}</small>`) +
          close,
      );
    if (mode === "units")
      return plate(
        ["line", "support"]
          .map(
            (role) =>
              button(role === "line" ? "offLine" : "offSupport", "minus", "", "small") +
              button(role, role, `<b></b><small class="lbl">${word(role === "line" ? "lblInf" : "lblMg")}</small>`, "unit") +
              button("add" + role, "plus", "", "small") +
              "<hr>",
          )
          .join("") +
          button("until", "timer", `<b></b><small class="lbl">${word("lblUntil")}</small>`) +
          button("threshold", "loss", `<b></b><small class="lbl">${word("lblLoss")}</small>`) +
          button("withdraw", "retreat", `<small class="lbl">${word("lblRetreat")}</small>`) +
          close,
      );
    return (
      plate(
        button("inspect", "inspect", `<span><i class="uav-dot"></i><b></b></span>`, "sector") +
          `<div class="strength"><b class="you"><em>${word("lblYou")}</em> <span></span></b><small class="foe"><em>${word("lblFoe")}</em> <span></span></small></div><i class="control" role="meter" aria-valuemin="-40" aria-valuemax="40"></i>`,
      ) +
      plate(
        button("hold", "shield", `<b>${word("guard")}</b><kbd>1</kbd>`, "order") +
          button("push", "push", `<b>${word("attack")}</b><kbd>2</kbd>`, "order") +
          "<hr>" +
          button("units", "truck", `<b></b><small class="lbl">${word("lblReserves")}</small><kbd>3</kbd>`, "reserves"),
      ) +
      plate(
        button("gun", "gun", `<b></b><small class="lbl">${word("lblArty")}</small><i class="meter"></i><kbd>F</kbd>`, "gun"),
      ) +
      (op.storm
        ? '<div class="plate quick">' +
          heavy.map((k) => button("quick-" + k, k, `<b></b><small class="lbl">${word(weaponMicro[k])}</small>`)).join("") +
          "</div>"
        : "")
    );
  }
  function build(op) {
    const step = (symbol, title, key) => `<span>${icon(symbol)}<b>${word(title)}</b><kbd>${key}</kbd></span>`;
    const tag = op.combined ? "breakthrough" : op.storm ? "storm" : "classicTag";
    root.innerHTML = `<div class="briefing" hidden>
      <section aria-labelledby="wc-title">
        <div class="call-sign">${icon("drone")}${word(tag)}</div>
        <h1 id="wc-title">Winter Command</h1>
        <div class="stage-bar" ${op.stage > 0 ? "" : "hidden"}>
          ${STAGES.map(
            (s) =>
              `<button type="button" class="stage-tab" data-cmd="stage-${s.id}"><em></em><b>${word("stage" + s.id + "Short")}</b></button>`,
          ).join("")}
        </div>
        <div class="sides">
          <span class="side-blue"><i></i>${word("sideBlue")}</span>
          <span class="side-red"><i></i>${word("sideRed")}</span>
        </div>
        <p class="obj">${word("objectiveShort")}</p>
        <p class="ctx">${word("startContext")}</p>
        <button type="button" class="resume-save" data-cmd="resumeSave" hidden>${icon("play")}<strong></strong></button>
        ${button("start", "play", "<strong>" + word("start") + "</strong>")}
        <div class="steps">${step("gun", "stepShell", "F")}${step("push", "stepAssault", "2")}${step("map", "stepMap", "Home")}</div>
        <div class="brief-actions">
          ${button("startMap", "map", word("startMap"))}
          ${button("plan", "pause", word("plan"))}
        </div>
        <button type="button" class="reset-prog" data-cmd="resetProgress" hidden>${word("resetProgress")}</button>
      </section>
    </div><div class="top">
 <div class="plate">${document.getElementById("catalogBtn") ? button("catalog", "grid") : ""}
 <div class="watch">${icon("timer")}<span class="time"><b></b><small> / 15:00</small></span></div>
 ${button("rate", "speed", "<b></b>")}<span class="stage-pill" hidden></span><div class="beacons"></div><span class="wx-pill" hidden></span><span class="save-pill" hidden>${word("saved")}</span></div>
 <div class="plate sys">${
   button("pause") +
   // Phones fold the rarely used system buttons into a "more" menu.
   button("more", null, "<b>⋯</b>", "more-btn") +
   button("reset", "reset", `<small class="menu-lbl">${word("menuReset")}</small>`) +
   button("sound", "sound", `<small class="menu-lbl">${word("menuSound")}</small>`) +
   button("help", "help", `<small class="menu-lbl">${word("menuHelp")}</small>`) +
   (document.getElementById("lang") ? button("lang", null, (lang === "pl" ? "EN" : "PL") + `<small class="menu-lbl">${word("lang")}</small>`) : "") +
   (document.getElementById("catalogBtn") ? button("catalog", "grid", `<small class="menu-lbl">${word("menuCatalog")}</small>`, "menu-only") : "")
 }</div>
 </div>
 <div class="coach plate" hidden>
   <div class="coach-copy">
     <strong class="coach-title"></strong>
     <span class="coach-body"></span>
   </div>
   <div class="coach-btns">
     <button type="button" class="coach-go" data-cmd="coachDo"></button>
     <button type="button" class="coach-skip" data-cmd="skipCoach" aria-label="${word("skipCoach")}">×</button>
   </div>
 </div>
 <div class="flight plate">${
   button("map", "map", `<small class="lbl">${word("lblMap")}</small>`) +
   button("director", "director", `<small class="lbl">${word("lblAuto")}</small>`) +
   button("toggleFeeds", "inspect", `<small class="lbl">${word("lblCam")}</small>`, "feeds-toggle") +
   (op.combined ? button("thermal", "thermal", `<small class="lbl">${word("lblThermal")}</small>`) : "")
 }<button type="button" class="alt" data-cmd="quick-scout"><strong></strong>${icon("drone")}<span></span><i></i><b></b></button>${button("plus") + button("minus")}</div>

 ${button("contact", "inspect", "<b></b>", "contact plate")}
 ${button("jump", "target", "<b></b>", "jump plate")}
 ${button("launcher", "rockets", "<b></b>", "launcher plate")}
 <div class="directions" hidden>${
   button("split", "line", "<b>1</b>") +
   button("dir-defend", "shield") +
   Object.keys(headings)
     .map((id) => button("dir-" + id, id.endsWith("Flank") ? "flank" : id))
     .join("")
 }</div>
 <div class="recalls plate" hidden>${
   button("cancel", "undo", "<b></b>") +
   missions(op)
     .map((kind) => button("abort-" + kind, symbols[kind], "<b></b>" + icon("close")))
     .join("")
 }</div>
 ${
   op.combined
     ? `<div class="field-kit plate" hidden>${[...vehicles, ...fieldOrders]
         .map((k) => button(k, k, `<b></b><small class="lbl">${word(fieldMicro[k])}</small>`))
         .join("")}</div>
 <div class="debrief plate" role="status" hidden><strong></strong><svg viewBox="0 0 320 60" aria-hidden="true"><path stroke="#52787b" stroke-dasharray="3 3" d="M0 22H320"/><polyline fill="none" stroke="#83f4dc" stroke-width="2"/><polyline fill="none" stroke="#ffca72" stroke-width="2"/></svg><span></span><small></small>
 <div>${button("nextStage", "play", "<strong>" + word("nextStage") + "</strong>", "next-stage") + button("highlights", "play", word("highlightsFull")) + button("replay", "play", word("replay")) + button("lastMinute", "lastMinute", word("lastMinute")) + button("reset", "reset")}</div></div>
 ${button("stopReplay", "close", word("stopReplay"), "leave-replay plate")}`
     : ""
 }
 <div class="guide-drawer" hidden>
   <section class="plate" role="dialog" aria-label="${word("guideTitle")}">
     <div class="guide-top">
       <h2>${icon("help")}${word("guideTitle")}</h2>
       <button type="button" class="guide-x" data-cmd="help" aria-label="${word("guideClose")}">×</button>
     </div>
     <div class="guide-grid">
       <div><h3>${word("gSec1H")}</h3><p class="guide-goal"></p><p>${word("gSec1P")}</p><p>${word("reconHelp")}</p></div>
       <div><h3>${word("gSec2H")}</h3><p>${word("gSec2P")}</p></div>
       <div><h3>${word("gSec3H")}</h3><p>${word("gSec3P")}</p>${op.stage ? "<p>" + word("combinedGuide") + "</p>" : ""}</div>
       <div><h3>${word("gSec4H")}</h3><p>${word("gSec4P")}</p></div>
     </div>
     <div class="guide-foot">
       <button type="button" class="guide-replay" data-cmd="restartCoach">${word("guideReplay")}</button>
       <button type="button" class="guide-ok" data-cmd="help">${word("guideClose")}</button>
     </div>
   </section>
 </div>
 <div class="radio-feed" aria-live="polite"></div>
 <div class="cinema-bar" hidden>
   <div class="cinema-top">
     <span class="cinema-badge"></span>
     <strong class="cinema-title"></strong>
   </div>
   <div class="cinema-acts">
     <button type="button" data-cmd="toggleRec" class="toc-chip rec-btn cinema-rec"></button>
     <button type="button" data-cmd="toggleCleanHud" class="toc-chip">${word("cleanHudBtn")}</button>
     <button type="button" data-cmd="stopReplay" class="toc-chip exit-feed">${word("exitHighlights")}</button>
   </div>
 </div>
 <button type="button" data-cmd="toggleCleanHud" class="clean-restore plate" hidden>${word("cleanHudBtn")}</button>
 <div class="toc-bar plate">
   <div class="toc-feeds">
     <button type="button" data-cmd="feed-drone" class="toc-btn"><span>${word("feedDrone")}</span><kbd>4</kbd></button>
     <button type="button" data-cmd="feed-helmet" class="toc-btn"><span>${word("feedHelmet")}</span><kbd>5</kbd></button>
     <button type="button" data-cmd="feed-vehicle" class="toc-btn"><span>${word("feedVehicle")}</span><kbd>6</kbd></button>
     <button type="button" data-cmd="feed-op" class="toc-btn"><span>${word("feedOp")}</span><kbd>7</kbd></button>
     <button type="button" data-cmd="feed-fpv" class="toc-btn fpv-feed"><span>${word("feedFpv")}</span><kbd>8</kbd></button>
   </div>
   <div class="toc-sub">
     <span class="toc-uav" title="${word("uavTip")}"></span>
     <button type="button" data-cmd="swapDrone" class="toc-chip fleet-btn" aria-label="${word("swapTip")}"><b></b><i></i></button>
     <button type="button" data-cmd="feedPrev" class="toc-chip src-nav" hidden>◀</button>
     <span class="toc-src" hidden></span>
     <button type="button" data-cmd="feedNext" class="toc-chip src-nav" hidden>▶</button>
     <button type="button" data-cmd="helmetSmoke" class="toc-chip squad-act" aria-label="${word("helmetSmokeTip")}" hidden>${word("helmetSmoke")}</button>
     <button type="button" data-cmd="helmetFire" class="toc-chip squad-act" aria-label="${word("helmetFireTip")}" hidden>${word("helmetFire")}</button>
     <span class="toc-flir-spot" hidden>${word("flirSpot")}</span>
     <button type="button" data-cmd="director" class="toc-chip mirror">${word("lblAuto")}</button>
     ${op.combined ? `<button type="button" data-cmd="thermal" class="toc-chip mirror">${word("lblThermal")}</button>` : ""}
     <button type="button" data-cmd="pingMode" class="toc-chip ping-btn" aria-label="${word("pingTip")}">${word("pingBtn")}</button>
     <button type="button" data-cmd="thermal" class="toc-chip pal-btn" hidden><b></b></button>
     <button type="button" data-cmd="highlights" class="toc-chip reel-btn" aria-label="${word("highlightsTip")}">${word("highlightsBtn")}</button>
     <button type="button" data-cmd="toggleRec" class="toc-chip rec-btn" aria-label="${word("recTip")}">${word("recBtn")}</button>
     <button type="button" data-cmd="feed-drone" class="toc-chip exit-feed" hidden>${word("exitFeed")}</button>
     <button type="button" data-cmd="toggleGpu" class="toc-chip gpu-btn" aria-label="${word("gpuTip")}" hidden>GPU</button>
   </div>
   <div class="toc-ew" hidden>${word("ewWarn")}</div>
 </div>
 <div class="wc-pip plate" hidden>
   <div class="pip-head">
     <span class="pip-dot"></span>
     <strong class="pip-lbl">${word("pipTitle")}</strong>
     <button type="button" data-cmd="cyclePip" class="pip-act" title="Cycle feed">↻</button>
     <button type="button" data-cmd="expandPip" class="pip-act" aria-label="${word("pipExpand")}">⤢</button>
     <button type="button" data-cmd="togglePip" class="pip-act">−</button>
   </div>
   <button type="button" data-cmd="expandPip" class="pip-screen" aria-label="${word("pipExpand")}">
     <canvas class="wc-pip-cv" width="320" height="180"></canvas>
   </button>
 </div>
 <button type="button" data-cmd="togglePip" class="pip-reopen plate" hidden>${word("pipOpen")} ▣</button>
 <div class="rail"></div><div class="banner" role="status" hidden></div><div class="tip" hidden></div>`;
    tip = find(".tip");
    mode = null;
  }
  function hide() {
    clearTimeout(delay);
    hover = null;
    if (tip) tip.hidden = true;
  }
  function show() {
    if (!hover?.isConnected || hover.disabled || !hover.getClientRects().length) return hide();
    const b = hover.getBoundingClientRect();
    text(tip, hover.ariaLabel);
    tip.hidden = false;
    const w = tip.offsetWidth / 2 + 8;
    tip.style.left = Math.max(w, Math.min(innerWidth - w, b.left + b.width / 2)) + "px";
    tip.style.top = (b.top < 65 ? b.bottom + tip.offsetHeight + 6 : b.top - (find(".banner").hidden ? 8 : 46)) + "px";
  }
  function point(e) {
    const b = e.target.closest("button");
    if (b?.matches(".contact,.jump,.briefing button,.coach button,.guide-drawer button")) return hide();
    if (!b || b === hover || b.matches(":disabled")) return;
    hide();
    hover = b;
    delay = setTimeout(show, e.type === "focusin" ? 50 : 370);
  }
  root.addEventListener("pointerover", (e) => {
    if (e.pointerType !== "touch") point(e);
  });
  root.addEventListener("pointerout", (e) => {
    if (!e.relatedTarget || !hover?.contains(e.relatedTarget)) hide();
  });
  root.addEventListener("focusin", point);
  root.addEventListener("focusout", hide);
  // A tap anywhere outside the system menu closes it.
  document.addEventListener("pointerdown", (e) => {
    if (!root.classList.contains("menu-open") || e.target.closest?.(".top .sys")) return;
    root.classList.remove("menu-open");
    pressed(btn("more"), false);
  }, true);
  root.addEventListener("click", (e) => {
    if (e.target.classList.contains("guide-drawer")) {
      dispatch("help");
      return;
    }
    const b = e.target.closest("button");
    if (!b) return;
    hide();
    host.audio.unlock();
    if (b.dataset.cmd === "more") {
      pressed(b, root.classList.toggle("menu-open"));
      return;
    }
    if (root.classList.contains("menu-open")) {
      root.classList.remove("menu-open");
      pressed(btn("more"), false);
    }
    // Phones keep the camera and recording bar folded behind one rail button.
    if (b.dataset.cmd === "toggleFeeds") {
      pressed(b, root.classList.toggle("feeds-open"));
      return;
    }
    dispatch(b.dataset.cmd);
  });
  function compass(state, stats) {
    const { op, drone, mode, help } = state;
    const ring = find(".directions");
    if (!overview(drone) || op.finished || !(stats.line || stats.support)) state.directions = false;
    ring.hidden = !state.directions || mode !== "normal" || help;
    if (ring.hidden) return;
    const k = op.selected;
    const [x, y] = drone.screen(...sectors[k].center);
    ring.style.left = x + "px";
    ring.style.top = y + "px";
    btn("split").hidden = op.blue.filter((g) => g.to === k && g.strength && g.role === "line" && !g.back).length < 2;
    pressed(btn("split"), op.split);
    label(btn("dir-defend"), word("dir-defend") + " · " + k);
    for (const id of Object.keys(headings)) {
      const dest = neighbor(k, id),
        b = btn("dir-" + id);
      b.hidden = !dest;
      if (!dest) continue;
      label(b, word("dir-" + id) + " · " + dest);
      const [u, v] = drone.screen(...sectors[dest].center);
      const angle = Math.atan2(v - y, u - x);
      const r = Math.max(45, Math.min(86, Math.hypot(u - x, v - y) * 0.63));
      b.style.left = r * Math.cos(angle) + "px";
      b.style.top = r * Math.sin(angle) + "px";
      b.style.setProperty("--turn", angle + "rad");
    }
  }
  function setPulse(el) {
    if (pulsedEl === el) return;
    pulsedEl?.classList.remove("coach-pulse");
    pulsedEl = el ?? null;
    pulsedEl?.classList.add("coach-pulse");
  }
  function updateCoach(state) {
    const el = find(".coach");
    const c = state.coach;
    const showCoach = Boolean(c && !state.briefing && !state.help && !state.op.finished &&
      !state.replay && state.optics.mode === "drone" && state.mode !== "units");
    el.hidden = !showCoach;
    if (!showCoach) {
      setPulse(null);
      return;
    }

    const titleEl = el.querySelector(".coach-title");
    const bodyEl = el.querySelector(".coach-body");
    const goEl = el.querySelector(".coach-go");
    const { op, mode: panel, target } = state;
    el.classList.toggle("is-done", c.step === 3);
    let nextPulse = null;

    if (c.step === 0) {
      text(titleEl, word("c1Title"));
      if (panel === "aim") {
        text(bodyEl, word(target ? "c1Fire" : state.weapon === "rockets" ? "c1Aim" : "c1Manual"));
        goEl.hidden = !target;
        if (target) {
          text(goEl, word("c1BtnFire"));
          nextPulse = btn("send");
        }
      } else {
        text(bodyEl, word("c1Body"));
        goEl.hidden = false;
        const useRockets = op.storm && ready(op, "rockets");
        text(goEl, word(useRockets ? "c1Btn" : "c1BtnShell"));
        nextPulse = btn(useRockets ? "quick-rockets" : "gun") || btn("gun");
      }
    } else if (c.step === 1) {
      text(titleEl, word("c2Title"));
      text(bodyEl, word("c2Body"));
      goEl.hidden = false;
      text(goEl, word("c2Btn"));
      if (panel === "normal") nextPulse = btn("push");
    } else if (c.step === 2) {
      text(titleEl, word("c3Title"));
      text(bodyEl, word("c3Body"));
      goEl.hidden = false;
      text(goEl, word("c3Btn"));
      nextPulse = btn("map");
    } else {
      text(titleEl, word("cDoneTitle"));
      text(bodyEl, word("cDoneBody"));
      goEl.hidden = false;
      text(goEl, word("cDoneBtn"));
    }
    setPulse(nextPulse);
  }
  function updateToc(state) {
    const { op, drone, optics, wgpu, pipMeta, help, briefing, highlights, cleanHud, radioLines, rec } = state;
    root.classList.toggle("clean-hud", !!cleanHud);
    root.classList.toggle("in-highlights", !!highlights);
    find(".clean-restore").hidden = !cleanHud;

    // Weather / Polar Dusk indicator pill in top HUD bar
    const wx = find(".wx-pill");
    if (wx) {
      const snow = op.combined?.snow ?? 0;
      const light = op.combined?.light ?? 1;
      const showWx = !briefing && (snow > 0.14 || light < 0.84);
      wx.hidden = !showWx;
      if (showWx) {
        const parts = [];
        if (snow > 0.14) parts.push(word("weatherSquall"));
        if (light < 0.84) parts.push(word("weatherDusk"));
        text(wx, parts.join(" · "));
        wx.classList.toggle("is-squall", snow > 0.14);
      }
    }

    // Live Tactical Radio Chatter strip (max 2 lines, auto-fading)
    const rf = find(".radio-feed");
    if (rf) {
      const lines = !briefing && !help && !cleanHud && radioLines?.length ? radioLines : [];
      const sig = lines.map((l) => `${l.callsign}|${l.text}|${l.urgent}`).join("\n");
      if (rf.dataset.sig !== sig) {
        rf.dataset.sig = sig;
        rf.innerHTML = lines
          .map(
            (l) =>
              `<div class="radio-line${l.urgent ? " urgent" : ""}"><b>${l.callsign}</b><span>${l.text}</span></div>`,
          )
          .join("");
      }
      rf.hidden = !lines.length;
    }

    // Cinema Highlights overlay bar
    const cbar = find(".cinema-bar");
    if (cbar) {
      cbar.hidden = !highlights || !!cleanHud;
      if (highlights) {
        text(cbar.querySelector(".cinema-badge"), `REEL ${highlights.idx + 1}/${highlights.cuts.length}`);
        text(cbar.querySelector(".cinema-title"), highlights.cut?.title ?? "");
        const crec = cbar.querySelector(".cinema-rec");
        if (crec) {
          crec.hidden = !rec?.supported;
          crec.classList.toggle("is-rec", !!rec?.active);
          text(crec, rec?.active ? `● ${rec.elapsed.toFixed(1)}s` : rec?.saved ? word("recSaved") : word("recBtn"));
        }
      }
    }

    const bar = find(".toc-bar");
    const hideToc = briefing || help || op.finished || !!state.replay || !!highlights ||
      (innerWidth <= 760 && (state.mode === "aim" || state.mode === "units"));
    bar.hidden = hideToc;
    const pipEl = find(".wc-pip");
    const pipReopen = find(".pip-reopen");
    const feedMode = optics?.mode ?? "drone";
    const inOptic = feedMode !== "drone";
    root.classList.toggle("in-optic", inOptic);
    root.classList.toggle("is-ping", state.mode === "ping");
    if (hideToc) {
      pipEl.hidden = true;
      pipReopen.hidden = true;
      return;
    }
    for (const f of ["drone", "helmet", "vehicle", "op", "fpv"]) {
      const b = btn("feed-" + f);
      if (!b) continue;
      pressed(b, feedMode === f);
      if (f === "fpv") {
        b.disabled = !op.fpv;
        b.classList.toggle("is-live", !!op.fpv);
      }
    }
    const isMap = !inOptic && overview(drone);
    const uavBadge = find(".toc-uav");
    if (uavBadge) {
      uavBadge.hidden = inOptic;
      if (!uavBadge.hidden) {
        const st = sectorDroneStatus(drone, op, op.selected);
        let badgeTxt;
        if (st.state === "offline") badgeTxt = `${op.selected} · ${word("uavDown")} ${st.wait}s`;
        else if (st.state === "underFire") badgeTxt = `${op.selected} · ${word("uavFire")}`;
        else if (st.state === "climbing") {
          const z = !isMap && drone.zoomStage === "digital"
            ? (lang === "pl" ? "CYF" : "DIG") + " " + drone.magnification.toFixed(1) + "×"
            : !isMap && drone.zoomStage === "optical"
              ? "OPT " + drone.magnification.toFixed(1) + "×"
              : word("uavClimb");
          badgeTxt = `${op.selected} · ${z}`;
        } else if (st.state === "live") {
          const z = !isMap && drone.zoomStage === "digital"
            ? (lang === "pl" ? "CYF" : "DIG") + " " + drone.magnification.toFixed(1) + "×"
            : !isMap && drone.zoomStage === "optical"
              ? "OPT " + drone.magnification.toFixed(1) + "×"
              : drone.laserActive && !isMap
                ? `${word("uavLive")} ✦`
                : word("uavLive");
          badgeTxt = `${op.selected} · ${z}`;
        } else if (st.state === "isr") badgeTxt = `${op.selected} · ${word("uavIsr")} ${st.isrLeft}s`;
        else badgeTxt = `${op.selected} · ${word("uavBlind")}`;
        text(uavBadge, badgeTxt);
        uavBadge.dataset.state = !isMap && drone.zoomStage === "digital" ? "digital" : st.state;
      }
    }
    const fleetBtn = find(".fleet-btn");
    const curUnit = drone.currentUnit;
    fleetBtn.hidden = inOptic || !curUnit;
    if (!fleetBtn.hidden && curUnit) {
      const readySpare = drone.fleet.filter((u, i) => i !== drone.activeDrone && u.status === "ready" && u.battery >= 18).length;
      const bat = Math.round(curUnit.battery);
      text(fleetBtn.querySelector("b"), `${curUnit.name} ${bat}%`);
      fleetBtn.classList.toggle("low-bat", bat < 25);
      fleetBtn.style.setProperty("--bat", bat + "%");
      fleetBtn.disabled = readySpare === 0;
    }
    const navs = root.querySelectorAll(".src-nav");
    const srcEl = find(".toc-src");
    const showNav = inOptic && feedMode !== "fpv";
    for (const n of navs) n.hidden = !showNav;
    srcEl.hidden = !showNav;
    const meta = state.activeCam?.meta;
    if (showNav && meta) {
      text(srcEl, `${meta.channel} (${meta.index}/${meta.count})`);
    }
    // Contextual Helmet Cam squad micro-actions (Smoke + Call Fire Here)
    const smokeB = btn("helmetSmoke");
    const fireB = btn("helmetFire");
    const showHelmetActs = feedMode === "helmet";
    if (smokeB) {
      smokeB.hidden = !showHelmetActs || !op.combined;
      if (!smokeB.hidden) {
        const sec = meta?.sector ?? op.selected;
        const ok = canOrder(op, "screen", sec);
        const cd = Math.max(0, (op.combined?.next?.screen ?? 0) - op.time);
        smokeB.disabled = !ok;
        text(smokeB, ok ? word("helmetSmoke") : `${word("lblSmoke")} ${cd}s`);
      }
    }
    if (fireB) {
      fireB.hidden = !showHelmetActs;
      if (!fireB.hidden) {
        fireB.disabled = !(ready(op, "shell") || (op.storm && ready(op, "rockets")));
      }
    }
    // BTR FLIR through-smoke target lock badge
    const flirEl = find(".toc-flir-spot");
    if (flirEl) {
      const flirActive = feedMode === "vehicle" && (optics?.thermalPalette === 1 || optics?.thermalPalette === 2) && (drone.flirSpots?.length ?? 0) > 0;
      flirEl.hidden = !flirActive;
      if (flirActive) text(flirEl, `${word("flirSpot")} ×${drone.flirSpots.length}`);
    }
    const palBtn = find(".pal-btn");
    palBtn.hidden = feedMode !== "vehicle";
    if (!palBtn.hidden && meta) text(palBtn.querySelector("b"), meta.palette || "FLIR");
    const pingB = btn("pingMode");
    pressed(pingB, state.mode === "ping");
    pingB.classList.toggle("has-lock", !!(drone.laserMark && op.time < drone.laserMark.until));
    const reelB = find(".toc-bar .reel-btn");
    if (reelB) {
      reelB.hidden = !op.combined;
      reelB.disabled = op.time < 350;
    }
    const recB = find(".toc-bar .rec-btn");
    if (recB) {
      recB.hidden = !rec?.supported;
      recB.classList.toggle("is-rec", !!rec?.active);
      recB.classList.toggle("is-saved", !rec?.active && !!rec?.saved);
      text(recB, rec?.active ? `● ${rec.elapsed.toFixed(1)}s` : rec?.saved ? word("recSaved") : word("recBtn"));
    }
    find(".toc-bar .exit-feed").hidden = !inOptic;
    const gpuB = btn("toggleGpu");
    gpuB.hidden = !wgpu?.available;
    if (!gpuB.hidden) {
      pressed(gpuB, !!wgpu.active);
      gpuB.classList.toggle("is-wgpu", !!wgpu.active);
    }
    const ewEl = find(".toc-ew");
    ewEl.hidden = inOptic || isMap || !(drone.ewStrength > 0.14);

    // Live PiP Watch Monitor visibility (desktop >= 680px, both Drone and Optic modes)
    const canPip = innerWidth >= 680 && !!pipMeta;
    const showPip = canPip && !!optics?.pipOpen;
    pipEl.hidden = !showPip;
    pipReopen.hidden = innerWidth < 680 || showPip;
    if (showPip && pipMeta) {
      const isOver = pipMeta.mode === "overwatch" || pipMeta.mode === "minimap";
      const lbl = isOver
        ? `${pipMeta.channel} · ${pipMeta.sector}${pipMeta.callsign ? " · " + pipMeta.callsign : ""}`
        : `${pipMeta.channel} · ${pipMeta.sector}${pipMeta.mode === "fpv" ? " · FPV" : ""}`;
      text(find(".pip-lbl"), lbl);
      const cycBtn = find('[data-cmd="cyclePip"]');
      if (cycBtn) {
        cycBtn.classList.toggle("is-mode", isOver);
        text(cycBtn, isOver ? (pipMeta.mode === "minimap" ? (lang === "pl" ? "DRON" : "DRONE") : lang === "pl" ? "MAPA" : "MAP") : "↻");
      }
      pipEl.classList.toggle("is-fpv", pipMeta.mode === "fpv");
      pipEl.classList.toggle("is-overwatch", isOver);
    }
  }
  function update(state, locale, op = state.op) {
    const { drone, mode: panel, rounds, target, help } = state;
    if (lang !== locale) {
      hide();
      lang = locale;
      build(op);
    }
    if (mode !== panel) {
      hide();
      mode = panel;
      find(".rail").className = "rail " + (mode === "ping" ? "normal" : mode);
      find(".rail").innerHTML = rail(mode === "ping" ? "normal" : mode, op);
      root.classList.toggle("storm", !!op.storm);
      root.classList.toggle("is-aim", mode === "aim");
      root.classList.toggle("is-units", mode === "units");
    }
    const sStat = op.stage > 0 ? stageStatus(op, lang) : null;
    root.classList.toggle("before-start", state.briefing);
    root.classList.toggle("watching", !!state.replay);
    root.classList.toggle("has-debrief", !!op.combined && !!op.finished);
    if (op.combined) {
      btn("stopReplay").hidden = !state.replay;
      pressed(btn("thermal"), !!drone.thermal && !drone.offline && !overview(drone));
      btn("thermal").disabled = !!drone.offline;
      const debrief = find(".debrief");
      debrief.hidden = !op.finished;
      if (op.finished) {
        const c = op.combined,
          stats = c.stats;
        const sCfg = sStat?.cfg;
        const headline = state.pendingReplay
          ? word("waitingReplay")
          : sCfg && op.phase === "won"
            ? lang === "pl"
              ? sCfg.winPl
              : sCfg.winEn
            : sCfg?.required && op.phase === "lost"
              ? word("stageFail")
              : word(op.advanced < 3 ? "needHold" : op.owned < goal ? "needMore" : "secureFront");
        text(debrief.querySelector("strong"), headline);
        const graph = debrief.querySelectorAll("polyline");
        if (debrief.session !== state.op) {
          debrief.session = state.op;
          for (const [i, name] of ["held", "advanced"].entries())
            graph[i].setAttribute(
              "points",
              c.history.map((p) => (320 * p.t) / op.time + "," + (57 - Math.min(8, p[name]) * 7)).join(" "),
            );
        }
        const elapsed = Math.max(0, op.time - 345);
        text(
          debrief.querySelector("span"),
          sCfg?.required
            ? `${sStat.text} · ${clock(elapsed)}`
            : "D–I  " + op.owned + "/5    ·    D–G  " + op.advanced + "/3",
        );
        text(
          debrief.querySelector("small"),
          [
            word("treated") + " " + stats.treated + "/" + stats.wounded,
            word("regroups") + " " + stats.regroups,
            word("wrecks") + " " + state.op.wrecks.length,
          ].join("  ·  "),
        );
        const nextBtn = btn("nextStage");
        if (nextBtn) nextBtn.hidden = !(op.phase === "won" && op.stage > 0 && op.stage < 3);
        btn("replay").disabled = btn("lastMinute").disabled = state.pendingReplay;
      }
    }
    const briefingEl = find(".briefing");
    briefingEl.hidden = !state.briefing;
    if (state.briefing) {
      const stageBar = find(".stage-bar");
      const sCfg = sStat?.cfg;
      if (stageBar) stageBar.hidden = !sCfg;
      if (sCfg) {
        const prog = state.progress ?? { unlockedStage: 1, completedStages: [] };
        const pl = lang === "pl";
        text(find(".briefing p.obj"), pl ? sCfg.goalPl : sCfg.goalEn);
        text(find(".briefing p.ctx"), pl ? sCfg.ctxPl : sCfg.ctxEn);
        for (const s of STAGES) {
          const b = btn("stage-" + s.id);
          if (!b) continue;
          const done = prog.completedStages?.includes(s.id);
          const locked = s.id > (prog.unlockedStage ?? 1) && s.id !== op.stage;
          b.disabled = locked;
          pressed(b, op.stage === s.id);
          b.classList.toggle("is-done", !!done);
          b.classList.toggle("is-locked", locked);
          text(b.querySelector("em"), done ? "✓" : locked ? "🔒" : "●");
          label(b, locked ? word("stageLocked") : pl ? s.titlePl : s.titleEn);
        }
        const resBtn = btn("resumeSave");
        if (resBtn) {
          const sv = state.autosave;
          resBtn.hidden = !sv;
          resBtn.disabled = state.pendingResume || state.resumeError;
          if (sv) {
            const svLabel = pl
              ? `Wznów bitwę · Etap ${sv.stage} · ${clock(Math.floor(sv.time))}`
              : `Resume battle · Stage ${sv.stage} · ${clock(Math.floor(sv.time))}`;
            text(resBtn.querySelector("strong"), state.pendingResume ? word("restoring") :
              state.resumeError ? word("resumeError") : svLabel);
          }
        }
        const resetP = btn("resetProgress");
        if (resetP) {
          resetP.hidden = !((prog.unlockedStage ?? 1) > 1 || (prog.completedStages?.length ?? 0) > 0 || state.autosave);
        }
      }
    }
    find(".guide-drawer").hidden = !help;
    btn("restartCoach").hidden = op.stage > 1 || op.finished || state.briefing;
    document.body.classList.toggle("winter-help", help);
    pressed(btn("help"), help);
    pressed(btn("director"), !!state.director);
    for (const m of root.querySelectorAll(".mirror")) {
      const src = btn(m.dataset.cmd);
      pressed(m, src?.getAttribute("aria-pressed") === "true");
      m.disabled = !!src?.disabled;
    }
    btn("director").disabled = op.finished;
    const paused = state.briefing || host.isPaused();
    picture(btn("pause"), paused ? "play" : "pause");
    pressed(btn("pause"), paused);
    picture(btn("sound"), host.audio.getSfxOn() ? "sound" : "mute");
    text(find(".time b"), clock(op.time));
    text(btn("rate").querySelector("b"), op.rate + "×");
    const alt = find(".alt");
    const map = overview(drone),
      channel = drone.channel;
    alt.classList.toggle("risk", !!drone.attacker || !!drone.offline);
    const blind = !map && !drone.inbound && !drone.offline && !drone.flight && !drone.sight?.linked &&
      !scanned(op, [drone.x, drone.z]);
    alt.classList.toggle("blind", blind);
    const feed = blind ? "noEyes" : map ? "strategic" : channel === "ISR" ? "reconFeed" : channel === "HQ" ? "reserveFeed" : "local";
    const available = ready(op, "scout");
    const scoutHint = op.scout
      ? word("viewScout")
      : word("scout") + (available ? "" : " · " + Math.max(0, op.cooldown.scout - op.time) + "s");
    label(alt, word(feed) + " · " + scoutHint);
    alt.classList.toggle("live", !!op.scout);
    alt.disabled = op.finished || !!state.replay;
    text(alt.querySelector("strong"), map ? word("lblMap") : blind ? word("fog") : channel === "IN" ? "↗" : (channel ?? "HQ"));
    alt.querySelector("svg").style.transform = "rotate(" + -drone.yaw + "rad)";
    const lens = alt.querySelector("b");
    const zStage = drone.zoomStage ?? "native";
    alt.classList.toggle("is-optical", !map && zStage === "optical");
    alt.classList.toggle("is-digital", !map && zStage === "digital");
    lens.hidden = map || (drone.magnification < 1.1 && !drone.inbound && !drone.offline);
    text(
      lens,
      drone.offline
        ? drone.offline + "s"
        : drone.inbound
          ? "#" + drone.serial
          : (zStage === "digital" ? (lang === "pl" ? "CYF " : "DIG ") : zStage === "optical" ? "OPT " : "") +
            drone.magnification.toFixed(1) + "×",
    );
    for (const id of ["map", "plus", "minus"]) btn(id).disabled = !!drone.inbound && (id === "plus" || !op.combined);
    alt.style.setProperty("--charge", 100 * drone.signal + "%");
    const climbMark = !map && !blind && (drone.riskState === "climbing" || drone.riskState === "underFire") ? "▲" : "";
    text(find(".alt span"), map ? "Q/E" : blind ? "V" : climbMark + Math.round(drone.altitude) + "m");
    label(btn("map"), word("map") + " · " + (map ? word("strategic") : word("link")));
    const selected = op.selected,
      order = op.orders[selected];
    const stats = op.status(selected);
    compass(state, stats);
    const wideHud = innerWidth >= 780;
    const pl = lang === "pl";
    const stagePill = find(".stage-pill");
    const beaconsEl = find(".beacons");
    if (stagePill) {
      stagePill.hidden = !sStat || state.briefing;
      if (!stagePill.hidden) {
        text(stagePill, sStat.text);
        stagePill.classList.toggle("is-holding", !!(sStat.allOwned && sStat.holdNeed > 0));
      }
    }
    const savePill = find(".save-pill");
    if (savePill) {
      savePill.hidden = state.briefing || op.finished || !(performance.now() < (state.savedToastUntil ?? 0));
    }
    if (beaconsEl) {
      beaconsEl.hidden = !!sStat;
      if (!beaconsEl.hidden) {
        text(
          beaconsEl,
          wideHud
            ? (pl ? "Front D–I " : "Front D–I ") + op.owned + "/" + goal + (pl ? " · Głąb D–G " : " · Deep D–G ") + op.advanced + "/3"
            : "D–I " + op.owned + "/" + goal + " · D–G " + op.advanced + "/3",
        );
      }
    }
    const contact = btn("contact");
    const key = selected;
    const event = report(op, key, drone);
    const alarm = op.incoming?.key === key;
    const warning = { heli: "heliIn", rockets: "salvoIn", air: "raid" }[op.incoming?.kind] ?? "incoming";
    const action = op.storm?.strikes.find(
      (j) => j.key === key && !op.shell && !op.heli && !op.fpv && !op.rockets && !op.air,
    );
    const urgent = op.blue.find(
      (g) =>
        g.to &&
        g.to !== key &&
        g.members &&
        !g.back &&
        g.strength &&
        ((op.orders[g.to].activity?.counter && op.orders[g.to].activity.at === op.time && intel(drone, g.to).current) ||
          spottedColumn(op, drone, g.to)),
    );
    const news = op.events.findLast(
      (e) => op.time - e.time < 8 * Math.sqrt(op.rate) && (e.type === "blue" || e.type === "lostSector"),
    );
    const launcher = btn("launcher");
    const site = op.incoming?.site;
    launcher.hidden =
      !site || !drone.sight?.sites.has(site) || site.destroyed != null || mode !== "normal" || help || op.finished || op.time >= op.incoming.at;
    if (!launcher.hidden) {
      const seconds = op.incoming.at - 3 - op.time;
      const title = "▸ " + site.key + " · " + (seconds > 0 ? word("launcher") + " " + clock(seconds) : word("shooting"));
      text(launcher.querySelector("b"), title);
      label(launcher, title + (ready(op, "fpv") ? " · FPV" : ""));
    }
    const jump = btn("jump");
    const other = op.storm?.strikes.find((j) => j.key !== key && (j.kind !== "mortar" || j.red));
    const remote = op.incoming && !alarm ? op.incoming.key : (urgent?.to ?? other?.key);
    state.jump = remote || news?.key;
    jump.hidden = mode !== "normal" || help || op.finished || !state.jump;
    if (!jump.hidden) {
      const alert = remote && remote === op.incoming?.key;
      const title = alert
        ? word(warning) + " " + clock(Math.max(0, op.incoming.at - op.time))
        : remote
          ? !urgent && other
            ? word(other.kind === "mortar" ? "shellsIn" : "escort")
            : word(spottedColumn(op, drone, remote) ? "column" : "counter")
          : word(news.type === "blue" ? "wonGround" : "lostGround");
      const caption = "▸ " + state.jump + " · " + title;
      text(jump.querySelector("b"), caption);
      picture(jump, alert ? "target" : remote ? "fire" : "shield");
      jump.classList.toggle("alarm", !!remote || news?.type !== "blue");
      label(jump, word("jump") + " · " + caption);
    }
    contact.hidden = mode !== "normal" || help || op.finished || (!event && !alarm && !action);
    if (!contact.hidden) {
      const stage = alarm ? warning : action ? (action.kind === "mortar" ? "shellsIn" : "escort") : event.stage;
      const isUrgent =
        alarm ||
        action?.red ||
        ["pinned", "counter", "column", "retreat", "needInfantry", "raid", "incoming"].includes(stage);
      const n = alarm ? Math.max(0, op.incoming.at - op.time) : action ? Math.max(0, action.at - op.time) : event.n;
      const seconds = alarm || (action && n > 0) || stage === "travel" || stage === "waiting";
      const caption =
        key + " · " + word(stage === "hold" ? "holdLine" : stage) + (seconds ? " " + clock(n) : n ? " ×" + n : "");
      text(contact.querySelector("b"), caption);
      picture(
        contact,
        alarm ? "target" : stage === "waiting" ? "gun" : isUrgent ? "fire" : stage === "secured" ? "shield" : "inspect",
      );
      contact.classList.toggle("alarm", isUrgent);
      contact.classList.toggle("ready", stage === "rush" || stage === "opening");
      label(contact, word("contact") + " · " + caption);
    }
    const total = (role) => op.available.filter((g) => !role || g.role === role).reduce((s, g) => s + g.strength, 0);
    const banner = find(".banner");
    let message = "",
      warn = false;
    const ticket = op.pendingOrder(),
      undo = btn("cancel");
    undo.hidden = !ticket;
    if (ticket) {
      const title = ticket.from && ticket.from !== ticket.to ? ticket.from + "→" + ticket.to : ticket.to;
      label(undo, word("cancel") + " · " + title);
      text(undo.querySelector("b"), title);
    }
    const tasks = missions(op);
    for (const kind of tasks) {
      const job = op[kind],
        b = btn("abort-" + kind);
      b.hidden = !job;
      if (!job) continue;
      if (kind === "air" && op.time + op.fraction >= job.at + job.points.length - 1 - fallTime) {
        b.hidden = true;
        continue;
      }
      const left = job.at - op.time;
      label(b, (heavy.includes(kind) ? word("close") + " · " + word(kind) : word("abort-" + kind)) + " · " + job.key);
      text(
        b.querySelector("b"),
        left > 0
          ? left + "s"
          : kind === "scout"
            ? left + patrolTime + "s"
            : "×" + remaining(job, op.time + op.fraction).length,
      );
    }
    const recallsHidden = mode !== "normal" || op.finished || help || (!ticket && !tasks.some((k) => op[k]));
    find(".recalls").hidden = recallsHidden;
    root.classList.toggle("has-recalls", !recallsHidden);
    if (mode === "normal" || mode === "ping") {
      const inspectBtn = btn("inspect");
      text(inspectBtn.querySelector("span b"), selected);
      const secUav = sectorDroneStatus(drone, op, selected);
      const uavDot = inspectBtn.querySelector(".uav-dot");
      if (uavDot) uavDot.dataset.state = secUav.state;
      const uavWord =
        secUav.state === "offline"
          ? `${word("uavDown")} ${secUav.wait}s`
          : secUav.state === "underFire"
            ? word("uavFire")
            : secUav.state === "climbing"
              ? word("uavClimb")
              : secUav.state === "live"
                ? word("uavLive")
                : secUav.state === "isr"
                  ? `${word("uavIsr")} ${secUav.isrLeft}s`
                  : word("uavBlind");
      label(inspectBtn, `${word("inspect")} · ${selected} · ${uavWord}`);
      const rep = intel(drone, selected);
      text(
        find(".strength .you span"),
        stats.present + (stats.inbound ? " ↑" + stats.inbound : "") + (stats.departing ? " ↓" + stats.departing : ""),
      );
      text(find(".strength .foe span"), rep.current ? rep.count : rep.seen ? "~" + rep.count : "?");
      const bar = find(".control");
      bar.hidden = !(stats.present || order.owner === "blue" || rep.current);
      if (!bar.hidden) {
        const value = Math.round(order.control);
        label(bar, word("control") + " · " + selected);
        if (bar.getAttribute("aria-valuenow") !== String(value)) {
          bar.setAttribute("aria-valuenow", String(value));
          bar.style.setProperty("--position", 50 + value * 1.25 + "%");
        }
      }
      for (const name of ["push", "hold"]) {
        const b = btn(name);
        pressed(b, stats.line > 0 && name === order.stance);
        label(b, selected + " · " + word(name));
        b.disabled = op.finished;
      }
      text(btn("units").querySelector("b"), total());
      if (op.storm)
        for (const kind of heavy) {
          const quick = btn("quick-" + kind);
          quick.disabled = !ready(op, kind);
          label(quick, word(kind));
          text(
            quick.querySelector("b"),
            quick.disabled
              ? Math.max(0, op.cooldown[kind] - op.time) + "s"
              : kind === "rockets"
                ? "×12"
                : kind === "heli"
                  ? "×2"
                  : "×1",
          );
        }
      const gun = btn("gun");
      gun.classList.toggle("cooling", !!op.readyAt);
      gun.disabled = !tasks.some((k) => ready(op, k));
      text(gun.querySelector("b"), op.readyAt ? op.readyAt + "s" : op.ammo);
      const maxStock = op.stage > 0 ? stock + 24 : stock;
      gun
        .querySelector(".meter")
        .style.setProperty(
          "--charge",
          (op.readyAt ? 100 * (1 - op.readyAt / (fireDelay + reload + 5)) : Math.min(100, (100 * op.ammo) / maxStock)) + "%",
        );
    } else if (mode === "aim") {
      for (const n of loads) {
        const b = btn("load" + n);
        pressed(b, state.weapon === "shell" && n === rounds);
        label(b, `${word("gun")} · ×${n} / ${op.ammo}`);
        b.disabled = !canLoad(op, n);
      }
      const kind = state.weapon;
      for (const name of tasks.slice(1)) {
        const b = btn(name);
        pressed(b, kind === name);
        b.disabled = !ready(op, name);
        text(b.querySelector("b"), (b.disabled ? Math.max(0, op.cooldown[name] - op.time) : delays[name]) + "s");
      }
      const points = target ? supportPattern(kind, target, rounds) : [];
      const edge = points.some((p) => !onMap([p.x, p.z]));
      text(btn("send").querySelector("b"), delays[kind] + "s");
      picture(btn("send"), kind === "shell" ? "fire" : symbols[kind]);
      btn("send").disabled = !target || edge || !ready(op, kind);
      warn = !!target && (edge || (kind !== "scout" && dangerClose(op, points, delays[kind], op.blue, kind)));
      btn("send").classList.toggle("danger", warn);
      if (!target) message = kind === "scout" ? word("sweep") : word("aim");
      else if (edge) message = word("edge");
      else if (warn) message = word("danger");
      else if (kind === "fpv") message = word(confirmedLock(drone, op, target) ? "fpvLock" : "fpvPoint");
      else if (kind === "scout") message = word("sweep");
      else if (!drone.sight?.sees({ x: target[0], z: target[1] })) message = word("blindShot");
      else message = word("aimReady");
    } else {
      for (const role of ["line", "support"]) {
        const b = btn(role),
          add = btn("add" + role),
          remove = btn(role === "line" ? "offLine" : "offSupport");
        const n = stats[role];
        text(b.querySelector("b"), n + "/" + total(role));
        label(add, word(role));
        label(b, word(role));
        add.disabled = b.disabled = !total(role) || !op.canArrive(selected);
        remove.disabled = !n;
      }
      for (const id of ["until", "threshold"]) {
        const v = id === "until" ? clock(order[id]) : order[id] * 100 + "%";
        text(btn(id).querySelector("b"), v);
        label(btn(id), word(id) + " " + v);
      }
      btn("withdraw").disabled = !(stats.line || stats.support || stats.vehicles);
      message = selected + " · +" + clock(stats.travel) + " · " + word("unitsHint");
      if (op.stage) {
        const here = op.blue.filter((g) => g.to === selected && g.members && !g.back && g.strength);
        const tubes = here.reduce((n, g) => n + g.members.reduce((k, m, i) =>
          k + (i % 8 === 0 && !g.dead.includes(i) && !m.injury ? m.atRounds ?? 2 : 0), 0), 0);
        const count = (role) => here.filter((g) => g.role === role && !g.driveDamage[0]?.disabled).length;
        message = selected + " · +" + clock(stats.travel) + " · " + word("lblTank") + " ×" + count("tank") + " · " +
          (lang === "pl" ? "Ppanc." : "AT") + " ×" + tubes + " · " + word("lblFlak") + " ×" + count("flak");
      }
    }
    if (op.combined) {
      const kit = find(".field-kit");
      kit.hidden = mode !== "units" || op.finished || help;
      if (!kit.hidden) {
        for (const role of vehicles) {
          const b = btn(role);
          b.hidden = role === "flak" && !op.stage;
          b.disabled = !total(role) || !op.canArrive(selected);
          text(b.querySelector("b"), total(role));
        }
        for (const id of fieldOrders) {
          const b = btn(id),
            left = op.combined.next[id] - op.time;
          b.disabled = !canOrder(op, id, selected);
          text(b.querySelector("b"), left > 0 ? left + "s" : "");
        }
      }
      if (mode === "normal" && !op.finished && !help) {
        const recent = op.combined.log?.findLast(
          (e) => e.time >= op.time - 5 && e.key === selected && words[e.type] && e.type !== "withdraw",
        );
        const hit = op.impacts.findLast((e) => e.key === selected && op.time - e.time < 4 && e.armour?.length);
        if (recent) message = selected + " · " + word(recent.type);
        if (hit)
          message =
            selected +
            " · " +
            word("hitReport") +
            " · " +
            hit.armour.map((a) => (a.side === "blue" ? "◆ " : "◇ ") + word(a.result)).join(" / ");
      }
    }
    const withdrawal = order.lastWithdrawal;
    if (mode === "normal" && withdrawal && op.time - withdrawal.time < 7 * Math.sqrt(op.rate)) {
      message =
        selected + " · " + (withdrawal.limit ? word("losses") + " " + withdrawal.limit * 100 + "%" : word("expired"));
      warn = true;
    }
    if (mode === "normal" && op.blocked && op.time - op.blocked.time < 6 * Math.sqrt(op.rate)) {
      message = word("blocked") + " " + op.blocked.key;
      warn = true;
    }
    const coachActive = Boolean(state.coach && !state.briefing && !help && !op.finished && !state.replay);
    const sCfgBanner = sStat?.cfg;
    const objectiveText = sCfgBanner ? (lang === "pl" ? sCfgBanner.goalPl : sCfgBanner.goalEn) : word("objective");
    if (help) text(find(".guide-goal"), objectiveText);
    if (
      !message &&
      !coachActive &&
      mode === "normal" &&
      !help &&
      !op.finished &&
      !paused &&
      op.time >= 345 &&
      op.time < 362 &&
      !op.sequence &&
      !op.shell &&
      !op.air &&
      selected === (sCfgBanner?.focus ?? "F2")
    ) {
      message = op.time < 352 || op.stage === 3 ? objectiveText : word(op.stage === 2 ? "prepareVillage" : "prepare");
    }
    if (state.failedUntil > performance.now() && mode === "normal") {
      message = op.blocked?.time === op.time ? word("blocked") + " " + op.blocked.key : word("failed");
      warn = true;
    }
    if (!message && mode === "normal" && !help && !op.finished && state.directions) {
      message = word("mapCompassHint");
    }
    if (
      !message &&
      !coachActive &&
      !paused &&
      !op.finished &&
      !help &&
      mode === "normal" &&
      overview(drone) &&
      !stats.line &&
      !stats.support &&
      !sCfgBanner?.required &&
      sectors[selected].front
    ) {
      if (op.advanced < 3) message = word("more");
      else if (op.owned < goal) message = word("expand");
    }
    const reward = op.events.findLast((e) => e.type === "resupply" && op.time - e.time < 5);
    if (reward && !message && mode === "normal" && !op.finished)
      message = reward.key + " · " + word("resupply") + reward.n;
    const killed = op.events.findLast((e) => e.type === "launcher" && op.time - e.time < 7);
    if (killed && !message && mode === "normal" && !op.finished)
      message = killed.key + " · " + word("neutralized") + (killed.n ? " −" + killed.n : "");
    const brief =
      !message &&
      !coachActive &&
      mode === "normal" &&
      paused &&
      !help &&
      !op.finished &&
      (innerWidth >= 1160 || !op.sequence);
    if (brief) message = objectiveText + "  " + word("resume");
    banner.classList.toggle(
      "brief",
      brief ||
        message === objectiveText ||
        message === word("objective") ||
        message === word("prepare") ||
        message === word("prepareVillage") ||
        message === word("more") ||
        message === word("expand") ||
        message === word("mapCompassHint"),
    );
    if (drone.inbound && mode === "normal")
      message = word("lost") + " · " + clock(drone.inbound) + (op.combined ? " · " + word("lblMap") + " / Esc" : "");
    if (drone.offline && mode === "normal") message = word("radio") + " " + clock(drone.offline);
    if (op.finished && !op.combined) {
      message = word(op.phase === "won" ? "won" : "defeat") + ` · ${op.owned}/${goal} · D–G ${op.advanced}/3`;
      warn = op.phase === "lost";
    }
    if (mode === "ping") message = word(state.failedUntil > performance.now() ? "needEyes" : "pingHint");
    banner.hidden = !message || !!state.replay || !!(op.combined && op.finished);
    banner.classList.toggle("warn", warn);
    banner.classList.toggle("end", op.finished);
    text(banner, message);
    updateCoach(state);
    updateToc(state);
    if (!tip.hidden) show();
  }
  return {
    update,
    getPipCanvas() {
      return root.querySelector(".wc-pip-cv");
    },
    remove() {
      hide();
      root.remove();
      document.body.classList.remove("winter-session", "winter-help");
    },
  };
}
