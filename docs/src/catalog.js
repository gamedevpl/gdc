// Game Design Codex (GDC) catalog — playable 3D game-design mini-games from gamedev.pl.

export const CODEX_CATEGORIES = [
  { id: "all", en: "All", pl: "Wszystkie" },
  { id: "feel", en: "Game Feel & Camera", pl: "Game Feel i Kamera" },
  { id: "ai", en: "Enemy & Race AI", pl: "AI Przeciwników" },
  { id: "crowds", en: "Pathfinding & Crowds", pl: "Nawigacja i Roje" },
  { id: "systems", en: "World & Systems", pl: "Świat i Systemy" },
  { id: "physics", en: "Physics", pl: "Fizyka" },
  { id: "graphics", en: "Rendering", pl: "Rendering" },
  { id: "network", en: "Networking", pl: "Sieć" },
  { id: "economy", en: "Economy", pl: "Ekonomia" },
  { id: "generation", en: "Procedural worlds", pl: "Generowanie świata" },
];

export const CODEX_ENTRIES = [
  {
    id: "quadtree-racing", number: 55, category: "ai", accent: "#48ecd5",
    thumb: "thumbs/quadtree-racing.jpg", module: "./entries/quadtree-racing/index.js",
    title: { en: "Quadtree Racing", pl: "Wyścig z quadtree" },
    kicker: { en: "RACING AI · #55", pl: "AI WYŚCIGOWE · #55" },
    question: { en: "Can a car steer by reading one arrow?", pl: "Czy jedna strzałka wystarczy, żeby prowadzić auto?" },
    note: {
      en: "Each car reads the cell beneath it. The arrow sets the heading. Teal means fast, orange means slow. Large cells give the same instruction across a bend. Quadtree splits them where the heading changes.",
      pl: "Auto czyta pole pod sobą. Strzałka wskazuje kierunek. Turkus oznacza szybką jazdę, pomarańczowy wolną. Na dużym polu auto dostaje tę samą wskazówkę przez część zakrętu. Quadtree dzieli takie pola na mniejsze."
    },
    hint: { en: "Try Skid. Watch the orange arrows steer the car back, then follow the throttle bar as the target rises.", pl: "Wybierz Poślizg. Pomarańczowe strzałki prowadzą auto na tor. Obserwuj gaz, gdy rośnie prędkość docelowa." }
  },
  {
    id: "winter-command",
    number: 54,
    accent: "#79decf",
    category: "systems",
    usesDigitKeys: true,
    thumb: "thumbs/winter-command.jpg",
    module: "./entries/winter-command/index.js",
    title: { en: "Winter Command", pl: "Winter Command" },
    kicker: { en: "COMMAND · #54", pl: "DOWODZENIE · #54" },
    question: {
      en: "Which five sectors will you hold at 15:00?",
      pl: "Które pięć sektorów utrzymasz do 15:00?",
    },
    note: {
      en: "Command Blue forces (east) against Red (west) through a recon drone. By 15:00 hold 5 frontline sectors in D–I, including 3 deep in D–G. Soften the red trench in F2 with rockets or artillery (F), then order Assault (2) — infantry waits until shells land. Open the full map (Home) to move platoons and send reserves (3).",
      pl: "Dowódź Niebieskimi (wschód) przeciwko Czerwonym (zachód) z pokładu drona. Do 15:00 utrzymaj 5 sektorów frontu w D–I, w tym 3 głęboko w D–G. Osłab czerwony okop w F2 rakietami lub artylerią (F), potem kliknij Szturm (2) — piechota poczeka na koniec salwy. Otwórz mapę (Home), by przesuwać plutony i wysyłać odwody (3).",
    },
    hint: {
      en: "Home map · F artillery & rockets · 2 assault · 1 defend · 3 reserves · C auto-cam · P pause · ? field guide",
      pl: "Home mapa · F artyleria i rakiety · 2 szturm · 1 obrona · 3 odwody · C auto-kamera · P pauza · ? instrukcja",
    },
  },
  {
    id: "sword-control",
    number: 53,
    accent: "#48e4e0",
    category: "feel",
    usesNumpad: true,
    thumb: "thumbs/sword-control.jpg",
    module: "./entries/sword-control/index.js",
    title: { en: "Knight Arena", pl: "Arena rycerzy" },
    kicker: { en: "GAME FEEL · #53", pl: "STEROWANIE · #53" },
    question: {
      en: "What happens when the knight’s arm stops following the mouse?",
      pl: "Co się dzieje, gdy ręka rycerza przestaje słuchać gracza?",
    },
    note: {
      en: "W/S move, A/D turn, Q/E sidestep. Use the mouse or Laptop 3×3 for the arm. Shift blocks. Hold Space to crouch, release to jump and press again in the air to flip.",
      pl: "W/S to ruch, A/D obrót, Q/E krok w bok. Rękę prowadź myszą lub klawiszami 3×3. Shift blokuje. Przytrzymaj spację, żeby kucnąć. Puść, żeby skoczyć. W locie naciśnij ponownie, żeby zrobić salto.",
    },
    hint: {
      en: "C / Caps Lock · Crouch   Z / Num 0 · Reach   H · Other arm   F · Follow   R · Overhead   K · Replay",
      pl: "C / Caps Lock · Kucanie   Z / Num 0 · Zasięg   H · Druga ręka   F · Za plecami   R · Z góry   K · Powtórka",
    },
  },
  {
    id: "wfc-autotiling",
    number: 52,
    accent: "#48dbc5",
    category: "generation",
    thumb: "thumbs/wfc-autotiling.jpg",
    module: "./entries/wfc-autotiling/index.js",
    title: {
      en: "WFC + 3D Autotiling",
      pl: "WFC i autotiling 3D",
    },
    kicker: {
      en: "WAVE FUNCTION COLLAPSE · #52",
      pl: "WAVE FUNCTION COLLAPSE · #52",
    },
    question: {
      en: "How do roofs and bridges adapt to a single edit in a Townscaper-inspired harbour?",
      pl: "Jak po jednym kliknięciu zmieniają się dachy i mosty w porcie inspirowanym grą Townscaper?",
    },
    note: {
      en: "Build up from the water. Cut a floor out of a wall to open a passage. To make a skybridge, choose Link, pick a floor and then another building.",
      pl: "Klikaj wodę, by budować w górę. Użyj „Wytnij” na ścianie, by otworzyć przejście. W trybie „Łącznik” wskaż piętro i drugi budynek.",
    },
    hint: {
      en: "Drag to orbit · Wheel to zoom · WASD to pan · Right click −1",
      pl: "Obrót myszą · Rolka zbliża · WASD przesuwa · PPM −1",
    },
  },
  {
    id: "god-game-sabotage-lab",
    number: 51,
    accent: "#84cc16",
    category: "economy",
    usesDigitKeys: true,
    thumb: "thumbs/god-game-sabotage-lab.jpg",
    module: "./entries/god-game-sabotage-lab/index.js",
    title: {
      en: "God-Game Sabotage Lab: Flatness, Mana & Wait-Timers",
      pl: "Lab sabotażu god game: płaskość, mana i timery",
    },
    kicker: {
      en: "GENRE ANATOMY · PLAYABLE MINI-GAME #51",
      pl: "ANATOMIA GATUNKU · GRYWALNA MINI-GRA #51",
    },
    question: {
      en: "Change one rule at a time and observe outcomes.",
      pl: "Zmieniaj po jednej regule i obserwuj skutki.",
    },
    note: {
      en: "Flatten a hill. Change a single rule and try the power yourself. Compare population, cost and the pace of growth.",
      pl: "Spłaszcz wzgórze. Zmień jedną zasadę i samodzielnie sprawdź działanie mocy. Porównaj populację, koszt i tempo rozwoju osady.",
    },
    hint: {
      en: "Drag = Sculpt · Click = Cast · T = Restore / Sabotage All",
      pl: "Przeciągnij = Rzeźb · Klik = Moc · T = Napraw / Zepsuj wszystko",
    },
  },
  {
    id: "parallel-god-universes",
    number: 50,
    accent: "#d946ef",
    category: "economy",
    usesDigitKeys: true,
    thumb: "thumbs/parallel-god-universes.jpg",
    module: "./entries/parallel-god-universes/index.js",
    title: {
      en: "Mana costs on twin islands",
      pl: "Cena many na bliźniaczych wyspach",
    },
    kicker: {
      en: "GOD GAME ECONOMY · PLAYABLE MINI-GAME #50",
      pl: "EKONOMIA GOD GAME · GRYWALNA MINI-GRA #50",
    },
    question: {
      en: "Compare surviving settlements after each attempt.",
      pl: "Porównaj liczbę osad po każdej próbie.",
    },
    note: {
      en: "Tap three times. The next target is selected automatically. Each successful cast has identical effects on either island. Watch when mana runs out.",
      pl: "Dotknij wyspy trzy razy. Cel zmienia się automatycznie. Obie wyspy otrzymują identyczny efekt udanego użycia. Sprawdź, kiedy zaczyna brakować many.",
    },
    hint: {
      en: "Click Either Island = Mirrored Cast · T = Swap Sides",
      pl: "Klik na dowolnej wyspie = Lustrzana moc · T = Zamień strony",
    },
  },
  {
    id: "creature-mirror-mind",
    number: 49,
    accent: "#fb7185",
    category: "ai",
    usesDigitKeys: true,
    thumb: "thumbs/creature-mirror-mind.jpg",
    module: "./entries/creature-mirror-mind/index.js",
    title: {
      en: "Creature training and decision trees",
      pl: "Tresura stwora i drzewo decyzji",
    },
    kicker: {
      en: "LEARNING AI · PLAYABLE MINI-GAME #49",
      pl: "AI, KTÓRE SIĘ UCZY · GRYWALNA MINI-GRA #49",
    },
    question: {
      en: "Switch training targets and inspect the split.",
      pl: "Zmień cel treningu i sprawdź podział.",
    },
    note: {
      en: "Rate the creature at both villages. Watch for the first split. In the sandbox use Teach to select a target and try learning a different rule.",
      pl: "Oceń zachowanie stwora przy obu wioskach. Sprawdź, kiedy drzewo podzieli przykłady. Po przejściu do piaskownicy wybierz cel przyciskiem „Ucz” i zmień regułę.",
    },
    hint: {
      en: "Click Beast = Slap / Pet · Right-Drag = Orbit · T = Tree AI ON/OFF",
      pl: "Kliknij stwora = Klaps / Pogłaszcz · PPM = Kamera · T = Drzewo AI",
    },
  },
  {
    id: "viscous-mud-island",
    number: 48,
    accent: "#38bdf8",
    category: "generation",
    usesDigitKeys: true,
    thumb: "thumbs/viscous-mud-island.jpg",
    module: "./entries/viscous-mud-island/index.js",
    title: {
      en: "Viscous Mud Sediment: Smooth Rivers & Basalt Dams",
      pl: "Lepki muł: gładkie rzeki i bazaltowe tamy",
    },
    kicker: {
      en: "TERRAIN FLUIDS · WEBGPU + CPU · #48",
      pl: "SYMULACJA TERENU · WEBGPU + CPU · #48",
    },
    question: {
      en: "Compare replays on the same slope.",
      pl: "Porównaj powtórki na tym samym zboczu.",
    },
    note: {
      en: "Build a dam, carve a river and replay one stroke on both materials. Higher canyon scores mean sharper edges. Settlements use identical thresholds in both modes.",
      pl: "Usyp tamę, wyżłób rzekę i odtwórz ten sam ruch na dwóch podłożach. Wyższy wskaźnik kanionu oznacza ostrzejsze krawędzie. Osady mają te same progi w obu trybach.",
    },
    hint: {
      en: "Drag on Island = Sculpt · Right-Drag = Orbit · T = Mud vs Stone",
      pl: "Przeciągnij po wyspie = Rzeźb · PPM = Kamera · T = Muł vs Skała",
    },
  },
  {
    id: "soft-body-punch",
    number: 47,
    accent: "#f97316",
    category: "physics",
    thumb: "thumbs/soft-body-punch.jpg",
    module: "./entries/soft-body-punch/index.js",
    title: {
      en: "Soft-Body Punch",
      pl: "Cios w miękkie ciało",
    },
    kicker: {
      en: "COMBAT FEEL · PLAYABLE MINI-GAME #47",
      pl: "FEEL WALKI · GRYWALNA MINI-GRA #47",
    },
    question: {
      en: "Watch deformation in slow motion.",
      pl: "Obserwuj odkształcenie w zwolnionym tempie.",
    },
    note: {
      en: "Tap the model. Compare a canned animation with a finite-element simulation. Try X-ray and slow motion. This is an illustrative game model.",
      pl: "Dotknij modelu. Porównaj animację z symulacją siatki elementów skończonych. Włącz prześwietlenie i spowolnienie. To model poglądowy do gier.",
    },
    hint: {
      en: "T · Physics / X · X-ray / V · Speed",
      pl: "T · Fizyka / X · Prześwietlenie / V · Tempo",
    },
  },
  {
    id: "chunk-streaming",
    number: 46,
    accent: "#22c55e",
    category: "systems",
    thumb: "thumbs/chunk-streaming.jpg",
    module: "./entries/chunk-streaming/index.js",
    title: {
      en: "Chunk Streaming & Hysteresis",
      pl: "Streaming Chunków i Histereza",
    },
    kicker: {
      en: "OPEN WORLD · PLAYABLE MINI-GAME #46",
      pl: "OTWARTY ŚWIAT · GRYWALNA MINI-GRA #46",
    },
    question: {
      en: "Compare reloads along a boundary.",
      pl: "Porównaj liczbę przeładowań na granicy.",
    },
    note: {
      en: "Run the border test. Compare reloads when the eviction radius changes. Independently adjust the per-tick loading budget. The chart shows page frame intervals.",
      pl: "Włącz test granicy. Porównaj przeładowania po zmianie promienia usuwania. Osobno zmień limit ładowania na krok. Wykres pokazuje odstępy klatek strony.",
    },
    hint: {
      en: "T · Hysteresis / V · Border test / WASD · Move",
      pl: "T · Histereza / V · Test granicy / WASD · Ruch",
    },
  },
  {
    id: "structural-collapse",
    number: 45,
    accent: "#f97316",
    category: "physics",
    thumb: "thumbs/structural-collapse.jpg",
    module: "./entries/structural-collapse/index.js",
    title: {
      en: "Structural Support & Collapse Graph",
      pl: "Graf Podparcia i Zawalenia (Valheim)",
    },
    kicker: {
      en: "DESTRUCTION · PLAYABLE MINI-GAME #45",
      pl: "DESTRUKCJA · GRYWALNA MINI-GRA #45",
    },
    question: {
      en: "How building games compute structural stability from grounded foundations via BFS so knocking out one pillar collapses the roof.",
      pl: "Jak gry survivalowe liczą stabilność budowli grafem BFS od fundamentów, by wybicie filara zawaliło dach.",
    },
    note: {
      en: "Click any stone block on the watchtower bridge (or press [V] Smash Pillar) to test structural integrity! With Support Graph ON [T], a live BFS from grounded foundations recolors load hops (cyan → gold → red) and detaches unsupported wings cleanly. Toggle [T] OFF to see absurd floating Minecraft blocks hanging in mid-air.",
      pl: "Kliknij dowolny blok mostu (lub [V] Wybij Filar), by sprawdzić nośność! Z Grafem Podparcia [T] algorytm BFS od fundamentów natychmiast przelicza obciążenie (cyjan → złoto → czerwień) i zawala niepodparte skrzydło. Wyłącz [T], by zobaczyć lewitujące w powietrzu bloki.",
    },
    hint: {
      en: "Click = Smash Block · V = Knock Load-Bearing Pillar · T = Support Graph / Floating Blocks · R = Rebuild",
      pl: "Klik = Rozbij Blok · V = Wybij Filar Nośny · T = Graf Podparcia / Lewitacja · R = Odbuduj",
    },
  },
  {
    id: "snapshot-interpolation",
    number: 44,
    accent: "#38bdf8",
    category: "network",
    thumb: "thumbs/snapshot-interpolation.jpg",
    module: "./entries/snapshot-interpolation/index.js",
    title: {
      en: "Snapshot Interpolation & Jitter Buffer",
      pl: "Interpolacja Snapshotów i Bufor Jittera",
    },
    kicker: {
      en: "NETCODE · PLAYABLE MINI-GAME #44",
      pl: "NETCODE · GRYWALNA MINI-GRA #44",
    },
    question: {
      en: "How multiplayer clients turn choppy 20 Hz server packets with network jitter into silky-smooth 60 FPS remote movement.",
      pl: "Jak klienci multiplayer zamieniają rwane pakiety 20 Hz z jitterem sieciowym w jedwabiście płynny ruch 60 FPS.",
    },
    note: {
      en: "Watch 20 Hz server packet orbs arrive over a noisy connection (hit [V] for a 5-second Jitter Storm with packet drops!). With the 100ms Interpolation Buffer ON [T], the client smoothly blends buffered snapshots A → B at 60 FPS. Turn [T] OFF for Raw Packet Snapping and watch the target freeze and violently teleport.",
      pl: "Patrz na pakiety 20 Hz spływające z sieci (wciśnij [V] dla Burzy Jittera z utratą pakietów!). Z buforem interpolacji 100 ms [T] klient płynnie interpoluje stan A → B w 60 FPS. Wyłącz [T], by zobaczyć szarpanie i teleportowanie się obiektu co pakiet.",
    },
    hint: {
      en: "T = 100ms Interp Buffer / Raw Packet Snap · V = Jitter Storm · X = Toggle Packet Orbs · R = Reset",
      pl: "T = Bufor Interpolacji / Surowe Pakiety · V = Burza Jittera · X = Pakiety · R = Reset",
    },
  },
  {
    id: "rollback-netcode",
    number: 43,
    accent: "#f43f5e",
    category: "network",
    thumb: "thumbs/rollback-netcode.jpg",
    module: "./entries/rollback-netcode/index.js",
    title: {
      en: "Rollback Netcode (GGPO) vs Delay",
      pl: "Rollback Netcode (GGPO) kontra Delay",
    },
    kicker: {
      en: "FIGHTING NETCODE · PLAYABLE MINI-GAME #43",
      pl: "NETCODE BIJATYK · GRYWALNA MINI-GRA #43",
    },
    question: {
      en: "Why fighting games feel responsive at 120ms ping by predicting remote inputs and rewinding 4 frames in 1 millisecond when corrected.",
      pl: "Czemu bijatyki reagują w 0 ms przy pingu 120 ms — przewidując ruch wroga i cofając symulację o kilka klatek po korekcie.",
    },
    note: {
      en: "Throw strikes with Space / Click (A/D to step, [V] cycles 60 / 120 / 200ms RTT)! With GGPO Rollback ON [T], your attack launches on Frame 0 (0ms input lag!) while delayed remote packets flash a ghost silhouette and rewind cleanly on the frame tape. Switch [T] to Delay-Based to feel sluggish 120ms underwater controls.",
      pl: "Atakuj Spacją / Klikiem (A/D krok, [V] zmienia ping 60 / 120 / 200 ms)! Z GGPO Rollback [T] Twój cios rusza w klatce 0 (0 ms opóźnienia!), a spóźniony pakiet wroga pokazuje ducha korekty i cofa 4 klatki. Przełącz [T] na Delay-Based, by poczuć sterowanie jak pod wodą.",
    },
    hint: {
      en: "A/D = Step · Space / Click = Strike · V = Cycle Ping · T = GGPO Rollback / Delay-Based · R = Reset",
      pl: "A/D = Krok · Spacja / Klik = Cios · V = Zmień Ping · T = GGPO Rollback / Delay · R = Reset",
    },
  },
  {
    id: "jump-point-search",
    number: 42,
    accent: "#c084fc",
    category: "crowds",
    thumb: "thumbs/jump-point-search.jpg",
    module: "./entries/jump-point-search/index.js",
    title: {
      en: "Jump Point Search (JPS) vs A*",
      pl: "Jump Point Search (JPS) kontra A*",
    },
    kicker: {
      en: "FAST PATHFINDING · PLAYABLE MINI-GAME #42",
      pl: "SZYBKI PATHFINDING · GRYWALNA MINI-GRA #42",
    },
    question: {
      en: "Compare route costs and node counts.",
      pl: "Porównaj koszty tras i liczbę węzłów.",
    },
    note: {
      en: "Switch goal or layout. Compare route costs and node expansions for JPS and A*. Cells scanned within a jump are excluded from the count.",
      pl: "Zmień cel lub planszę. Porównaj koszt tras oraz liczbę rozwiniętych węzłów JPS i A*. Licznik pomija pola skanowane wewnątrz skoku.",
    },
    hint: {
      en: "Click = Move Goal & Replay Wave · V = Swap Walls · T = JPS / Classic A* · R = Reset",
      pl: "Klik = Przenieś Cel i Powtórz Falę · V = Zmień Ściany · T = JPS / Klasyczne A* · R = Reset",
    },
  },
  {
    id: "formation-slots",
    number: 41,
    accent: "#60a5fa",
    category: "crowds",
    thumb: "thumbs/formation-slots.jpg",
    module: "./entries/formation-slots/index.js",
    title: {
      en: "Formation Movement & Squad Slots",
      pl: "Szyki Bojowe i Sloty Oddziału (RTS)",
    },
    kicker: {
      en: "SQUAD TACTICS · PLAYABLE MINI-GAME #41",
      pl: "TAKTYKA ODDZIAŁU · GRYWALNA MINI-GRA #41",
    },
    question: {
      en: "How RTS squads hold Wedge/Phalanx formations, squeeze cleanly through narrow castle gates, and fan back out instead of jamming.",
      pl: "Jak oddziały w RTS utrzymują klin lub falangę, zwężają szyk w wąskiej bramie i rozkładają się za nią bez korków.",
    },
    note: {
      en: "Click either side of the fortress gate to march 10 knights across (press [V] to cycle Wedge / Phalanx / Line)! With Formation Slots ON [T], units follow virtual anchor slots that compress cleanly through the narrow stone choke and fan back out. Turn [T] OFF for Single-Point Blob pathing and watch them deadlock.",
      pl: "Kliknij po dowolnej stronie bramy, by poprowadzić 10 rycerzy ([V] przełącza Klin / Falangę / Linię)! Ze Slotami Szyku [T] oddział zwęża kolumnę w wąskim gardle i odtwarza formację za bramą. Wyłącz [T], by wszyscy ruszyli w jeden punkt i zaklinowali się w tłumie.",
    },
    hint: {
      en: "Click = March Squad · V = Cycle Wedge / Phalanx / Line · T = Formation Slots / Single-Point Blob · R = Reset",
      pl: "Klik = Marsz Oddziału · V = Zmień Szyk · T = Sloty Formacji / Kula w 1 Punkt · R = Reset",
    },
  },
  {
    id: "navmesh-funnel",
    number: 40,
    accent: "#34d399",
    category: "crowds",
    thumb: "thumbs/navmesh-funnel.jpg",
    module: "./entries/navmesh-funnel/index.js",
    title: {
      en: "NavMesh & Funnel String-Pulling",
      pl: "NavMesh i Algorytm Lejka (Funnel)",
    },
    kicker: {
      en: "MESH NAVIGATION · PLAYABLE MINI-GAME #40",
      pl: "NAWIGACJA PO SIATCE · GRYWALNA MINI-GRA #40",
    },
    question: {
      en: "Why 3D game characters glide tight around pillar corners instead of zig-zagging clumsily from triangle center to triangle center.",
      pl: "Czemu postacie w grach 3D ścinają rogi filarów po napiętej linii zamiast wężykować przez środki trójkątów siatki.",
    },
    note: {
      en: "Click any spot in the stone courtyard (or press [V] to swap corners) to watch NavMesh triangle routing live! With Funnel String-Pulling ON [T], the path pulls taut like a golden thread across green portal edges right around pillars. Toggle [T] OFF to watch naive centroid-to-centroid zig-zagging add 30% wasted distance.",
      pl: "Kliknij dowolny punkt dziedzińca (lub [V] zamień narożniki), by zobaczyć routing po trójkątach NavMesh! Z Algorytmem Lejka [T] złota ścieżka napina się jak nitka po rogach filarów. Wyłącz [T], by zobaczyć kanciaste wężykowanie po środkach trójkątów (+30% dłuższej drogi).",
    },
    hint: {
      en: "Click = Set Goal · V = Swap Corner Route · X = Toggle NavMesh · T = Funnel Smooth / Raw Centroids",
      pl: "Klik = Ustaw Cel · V = Zamień Trasę · X = Siatka NavMesh · T = Lejek / Środki Trójkątów",
    },
  },
  {
    id: "sound-propagation",
    number: 39,
    accent: "#22d3ee",
    category: "ai",
    thumb: "thumbs/sound-propagation.jpg",
    module: "./entries/sound-propagation/index.js",
    title: {
      en: "Sound Propagation & Acoustics",
      pl: "Propagacja Dźwięku i Akustyka Korytarzy",
    },
    kicker: {
      en: "STEALTH AUDIO · PLAYABLE MINI-GAME #39",
      pl: "AKUSTYKA SKRADANKI · GRYWALNA MINI-GRA #39",
    },
    question: {
      en: "How stealth games route noise waves through doorways and dampen steps on carpet instead of alerting guards behind solid brick walls.",
      pl: "Jak skradanki prowadzą falę dźwięku korytarzami i tłumią kroki na dywanie, zamiast alarmować strażników za grubym murem.",
    },
    note: {
      en: "Move with WASD and Click or press Space to emit noise inside the 3-room vault (press [V] to slam the heavy door shut)! With Corridor Acoustics ON [T], weighted BFS sound waves flow around walls and fade on the red carpet while thick stone shields Guard A. Turn [T] OFF for a naive radius circle that leaks straight through masonry.",
      pl: "Poruszaj się WASD i kliknij lub wciśnij Spację, by wywołać hałas w skarbcu ([V] zamyka ciężkie drzwi)! Z Akustyką Korytarzy [T] fala dźwięku płynie przez przejścia i tłumi się na dywanie, a mur chroni Strażnika A. Wyłącz [T], by naiwny okrąg przeszedł przez lity mur.",
    },
    hint: {
      en: "WASD = Move · Click / Space = Make Noise · V = Open/Close Door · T = Corridor Acoustics / Naive Radius",
      pl: "WASD = Ruch · Klik / Spacja = Hałas · V = Otwórz/Zamknij Drzwi · T = Akustyka / Naiwny Okrąg",
    },
  },
  {
    id: "offscreen-courtesy",
    number: 38,
    accent: "#eab308",
    category: "ai",
    thumb: "thumbs/offscreen-courtesy.jpg",
    module: "./entries/offscreen-courtesy/index.js",
    title: {
      en: "First-Shot Miss & Off-Screen AI",
      pl: "Chybiony Pierwszy Strzał i AI Poza Kadrem",
    },
    kicker: {
      en: "FAIR COMBAT AI · PLAYABLE MINI-GAME #38",
      pl: "UCZCIWE AI WALKI · GRYWALNA MINI-GRA #38",
    },
    question: {
      en: "Why BioShock and Doom enemies deliberately miss their first warning shot and wait politely when standing behind your camera.",
      pl: "Czemu wrogowie w BioShocku i Doomie celowo chybiają pierwszy strzał ostrzegawczy i czekają, gdy stoją za Twoimi plecami.",
    },
    note: {
      en: "Rotate your 72° camera FOV cone with A/D or Click (press [V] for an Ambush Volley)! With Fair Courtesy ON [T], enemies outside your view hold fire with amber warning barks, and every gunner's first shot whizzes wide as a bright tracer so you can react. Switch [T] to Realistic Aim to get insta-deleted from off-screen.",
      pl: "Obracaj stożek kamery 72° (A/D lub Klik, [V] Zasadzka)! Z Uprzejmym AI [T] wrogowie poza kadrem wstrzymują ogień i dają sygnał, a pierwszy strzał zawsze śwista tuż obok jako ostrzeżenie. Przełącz [T] na Realistyczne AI, by zginąć w sekundę zza pleców.",
    },
    hint: {
      en: "A/D / Click = Aim Camera FOV · V = Ambush Volley · T = Fair Courtesy / Realistic Aim · R = Reset",
      pl: "A/D / Klik = Obróć Kamerę · V = Salwa Zasadzki · T = Uprzejme AI / Realistyczne · R = Reset",
    },
  },
  {
    id: "influence-maps",
    number: 37,
    accent: "#f43f5e",
    category: "ai",
    thumb: "thumbs/influence-maps.jpg",
    module: "./entries/influence-maps/index.js",
    title: {
      en: "Influence Maps & Tactical Flanking",
      pl: "Mapy Wpływu i Taktyczne Flankowanie",
    },
    kicker: {
      en: "TACTICAL AI · PLAYABLE MINI-GAME #37",
      pl: "TAKTYCZNE AI · GRYWALNA MINI-GRA #37",
    },
    question: {
      en: "How enemy squads read a live 3D threat-and-cover heatmap to hug stone walls and pinch you from the flanks instead of running into bullets.",
      pl: "Jak oddziały AI czytają żywą mapę zagrożeń i osłon 3D, by kryć się za murkami i zachodzić z flanki zamiast biec pod lufę.",
    },
    note: {
      en: "Click or press A/D to aim your turret across the courtyard (watch the 3D floor heatmap update live: red threat cone, green wall cover, gold flanks)! With Influence Maps ON [T], 4 raiders score every tile to hug walls and flank behind you. Turn [T] OFF for naive straight-line charging straight into your fire cone.",
      pl: "Kliknij lub użyj A/D, by obracać wieżyczkę (mapa ciepła 3D przelicza się na żywo: czerwone zagrożenie, zielone osłony, złote flanki)! Z Mapą Wpływu [T] oddział kryje się za murkami i zachodzi od tyłu. Wyłącz [T], by wrogowie biegli prosto pod ostrzał.",
    },
    hint: {
      en: "Click / A/D = Aim Turret · V = Sweep 90° · X = Toggle Heatmap · T = Influence AI / Naive Charge",
      pl: "Klik / A/D = Celuj Wieżyczką · V = Obrót 90° · X = Mapa Ciepła · T = Mapa Wpływu / Ślepa Szarża",
    },
  },
  {
    id: "goap-planner",
    number: 36,
    accent: "#a855f7",
    category: "ai",
    thumb: "thumbs/goap-planner.jpg",
    module: "./entries/goap-planner/index.js",
    title: {
      en: "GOAP — Goal-Oriented Action Planning",
      pl: "GOAP — Planowanie Akcji Celowych (F.E.A.R.)",
    },
    kicker: {
      en: "EMERGENT AI · PLAYABLE MINI-GAME #36",
      pl: "PLANOWANIE AI · GRYWALNA MINI-GRA #36",
    },
    question: {
      en: "How F.E.A.R. soldiers dynamically chain actions together — and instantly invent a backup plan when you blow up their ammo crate.",
      pl: "Jak żołnierze z F.E.A.R. układają w locie łańcuch akcji — i natychmiast wymyślają plan B, gdy zniszczysz im skrzynię z amunicją.",
    },
    note: {
      en: "Watch the live GOAP plan chain in the top-right HUD ([Get Ammo] → [Take Cover] → [Flank Fire]) — then Click the Ammo Crate or press [V] to blow it up! With GOAP ON [T], the soldier replans in 1 tick ([Grab Grenade] → [Rush Flank]). Switch [T] to Rigid Script to watch hardcoded AI freeze at the rubble.",
      pl: "Obserwuj łańcuch GOAP w prawym górnym rogu ([Amunicja] → [Osłona] → [Ogień]), a potem kliknij skrzynię lub wciśnij [V], by ją zniszczyć! Z GOAP [T] żołnierz w 1 klatce przelicza plan B ([Granat] → [Szarża]). Wyłącz [T], by sztywny skrypt utknął na gruzach.",
    },
    hint: {
      en: "Click Crate / V = Destroy or Restore Ammo · T = GOAP Planner / Rigid Script · R = Reset",
      pl: "Klik Skrzynię / V = Zniszcz lub Odnów Amunicję · T = Planer GOAP / Sztywny Skrypt · R = Reset",
    },
  },
  {
    id: "recoil-patterns",
    number: 35,
    accent: "#fb923c",
    category: "feel",
    thumb: "thumbs/recoil-patterns.jpg",
    module: "./entries/recoil-patterns/index.js",
    title: {
      en: "Recoil Patterns & Dynamic Spread",
      pl: "Wzory Odrzutu i Dynamiczny Rozrzut",
    },
    kicker: {
      en: "GUNPLAY FEEL · PLAYABLE MINI-GAME #35",
      pl: "GUNPLAY · GRYWALNA MINI-GRA #35",
    },
    question: {
      en: "Why competitive shooters use learnable spray patterns players can counter-pull instead of pure random bullet bloom.",
      pl: "Czemu strzelanki turniejowe stosują powtarzalny wzór odrzutu do kontrowania myszką zamiast czysto losowego rozrzutu.",
    },
    note: {
      en: "Fire 14-round bursts at the illuminated range target with Space / Click (or press [V])! With Learned Spray Pattern ON [T] and Counter-Pull [X], pulling inverse to the deterministic 7-curve stacks 90%+ hits into the bullseye. Toggle [T] to Pure Random RNG Bloom to see bullets scatter uncontrollably even when compensating.",
      pl: "Oddaj 14-strzałową serię do tarczy Spacją / Klikiem (lub [V])! Ze Wzorem Odrzutu [T] i Kontrą [X] odwrócenie krzywej „7” skupia 90%+ trafień w dziesiątce. Przełącz [T] na czysty losowy rozrzut RNG, gdzie nawet idealna kontra sieje po całej ścianie.",
    },
    hint: {
      en: "Space / Click / V = Fire 14-Round Burst · X = Counter-Pull · T = Spray Pattern / Pure RNG · R = Clear",
      pl: "Spacja / Klik / V = Seria 14 Strzałów · X = Kontra Odrzutu · T = Wzór Odrzutu / Czysty RNG · R = Wyczyść",
    },
  },
  {
    id: "ledge-mantle",
    number: 34,
    accent: "#10b981",
    category: "feel",
    thumb: "thumbs/ledge-mantle.jpg",
    module: "./entries/ledge-mantle/index.js",
    title: {
      en: "Ledge Grab & Auto-Mantle",
      pl: "Łapanie Krawędzi i Auto-Mantle",
    },
    kicker: {
      en: "PARKOUR FEEL · PLAYABLE MINI-GAME #34",
      pl: "PARKOUR · GRYWALNA MINI-GRA #34",
    },
    question: {
      en: "How modern platformers and shooters turn frustrating 30cm-short jumps into heroic automatic ledge vaults using chest-vs-head probes.",
      pl: "Jak nowoczesne gry zamieniają irytujący skok krótszy o 30 cm w płynne złapanie gzymsu i podciągnięcie dzięki dwóm promieniom.",
    },
    note: {
      en: "Leap across the stepped temple canyon with A/D + Space (or press [V] Short-Jump Test right into the 30cm-short grab window)! With Auto-Mantle ON [T], dual chest-hit / head-clear probes catch the glowing green grab volume and vault smoothly up. Turn [T] OFF to bump face-first into the stone lip and plummet.",
      pl: "Skacz po tarasach kanionu (A/D + Spacja lub [V] Test Krótkiego Skoku w strefę 30 cm pod gzymsem)! Z Auto-Mantle [T] promienie klatki i głowy wykrywają krawędź i podciągają bohatera na górę. Wyłącz [T], by odbić się od ściany i spaść w przepaść.",
    },
    hint: {
      en: "A/D = Run · Space = Jump · V = Short-Jump Mantle Test · T = Auto-Mantle / Strict Capsule · R = Reset",
      pl: "A/D = Bieg · Spacja = Skok · V = Test Krótkiego Skoku · T = Auto-Mantle / Ścisła Kapsuła · R = Reset",
    },
  },
  {
    id: "fixed-timestep",
    number: 33,
    accent: "#ef4444",
    category: "physics",
    thumb: "thumbs/fixed-timestep.jpg",
    module: "./entries/fixed-timestep/index.js",
    title: {
      en: "Physics steps and collision detection",
      pl: "Krok fizyki i wykrywanie kolizji",
    },
    kicker: {
      en: "ENGINE LOOP · PLAYABLE MINI-GAME #33",
      pl: "PĘTLA SILNIKA · GRYWALNA MINI-GRA #33",
    },
    question: {
      en: "At 15 Hz compare point and segment tests.",
      pl: "Przy 15 Hz porównaj test punktu i odcinka.",
    },
    note: {
      en: "Both lanes use identical equations. Compare a fixed step with the emulated frame interval. Change collision sampling or shift the start by 15 cm.",
      pl: "Oba tory używają tych samych równań. Porównaj stały krok i krok zależny od symulowanego FPS. Zmień test kolizji lub przesuń start o 15 cm.",
    },
    hint: {
      en: "T · Step / C · Collision / V · Simulated FPS",
      pl: "T · Krok / C · Kolizja / V · Symulowane FPS",
    },
  },
  {
    id: "variable-jump",
    number: 32,
    accent: "#f59e0b",
    category: "feel",
    thumb: "thumbs/variable-jump.jpg",
    module: "./entries/variable-jump/index.js",
    title: {
      en: "Variable Jump & Apex Hang-Time",
      pl: "Zmienny Skok i Nieważkość w Szczycie",
    },
    kicker: {
      en: "PLATFORMER ARC · PLAYABLE MINI-GAME #32",
      pl: "ŁUK SKOKU · GRYWALNA MINI-GRA #32",
    },
    question: {
      en: "Why Mario and Hollow Knight cut upward speed on release, float slightly at the peak, and fall 1.9× faster instead of using textbook parabolas.",
      pl: "Czemu Mario i Hollow Knight ucinają skok po puszczeniu przycisku, dają lekki zawis na szczycie i spadają 1,9× szybciej zamiast szkolnej paraboli.",
    },
    note: {
      en: "Tap Space for a crisp short hop under the low spikes, or hold Space for a high vault across the gap (press [V] to toggle Short/Full auto-demo)! With Mario/Celeste Curve ON [T], watch the 3D trail shift cyan (rise) → gold (0.45× Apex Hang-Time) → coral (1.9× Snappy Fall). Turn [T] OFF for floaty symmetric moon-gravity.",
      pl: "Krótko stuknij Spację pod niski kolec albo przytrzymaj dla wysokiego skoku ([V] porównanie)! Z Krzywą Mario/Celeste [T] ślad 3D pokazuje wzrost (cyjan) → zawis 0,45× na szczycie (złoto) → ciężkie opadanie 1,9× (koral). Wyłącz [T] dla pływającej paraboli z podręcznika.",
    },
    hint: {
      en: "A/D = Run · Tap/Hold Space = Short/Full Jump · V = Compare Hop/Vault · T = Smart Curve / Symmetric",
      pl: "A/D = Bieg · Stuk/Przytrzymaj Spację = Krótki/Wysoki Skok · V = Porównaj · T = Krzywa / Symetryczna",
    },
  },
  {
    id: "corner-correction",
    number: 31,
    accent: "#38bdf8",
    category: "feel",
    thumb: "thumbs/corner-correction.jpg",
    module: "./entries/corner-correction/index.js",
    title: {
      en: "Corner Correction & Ceiling Nudge",
      pl: "Korekcja Narożników (Ceiling Nudge)",
    },
    kicker: {
      en: "PLATFORMER FEEL · PLAYABLE MINI-GAME #31",
      pl: "PLATFORMER FEEL · GRYWALNA MINI-GRA #31",
    },
    question: {
      en: "How Celeste and Mario secretly slide your head a few pixels sideways around a ceiling corner instead of bonking you into a pit.",
      pl: "Jak Celeste i Mario potajemnie przesuwają głowę bohatera o parę pikseli obok krawędzi sufitu zamiast odbić go w przepaść.",
    },
    note: {
      en: "Jump upward through the narrow stone chimney with A/D + Space (or press [V] Corner Graze Test right under the overhang edge)! With Corner Nudge ON [T], twin head probes detect the edge graze and slip you smoothly past the brick lip. Turn [T] OFF for Strict Collision to bonk dead-stop on a 2-pixel corner.",
      pl: "Wskocz przez wąski kamienny komin (A/D + Spacja lub [V] Test Otarcia Narożnika)! Z Korekcją Narożników [T] dwa czujniki nad głową wykrywają otarcie i gładko wsuwają postać w szczelinę. Wyłącz [T], by odbić się głową o 2-pikselowy róg.",
    },
    hint: {
      en: "A/D = Move · Space = Jump · V = Corner Graze Test · T = Corner Nudge / Strict Bonk · R = Reset",
      pl: "A/D = Ruch · Spacja = Skok · V = Test Narożnika · T = Korekcja / Ścisłe Odbicie · R = Reset",
    },
  },
  {
    id: "step-up-slopes",
    number: 30,
    accent: "#ec4899",
    category: "feel",
    thumb: "thumbs/step-up-slopes.jpg",
    module: "./entries/step-up-slopes/index.js",
    title: {
      en: "Character Controller: Step-Up & Slopes",
      pl: "Kontroler Postaci: Krawężniki i Zbocza",
    },
    kicker: {
      en: "PHYSICS FEEL · PLAYABLE MINI-GAME #30",
      pl: "FIZYKA RUCHU · GRYWALNA MINI-GRA #30",
    },
    question: {
      en: "Why heroes glide effortlessly over 28cm curbs yet slide cleanly off 58° cliffs instead of mountain-goating up walls.",
      pl: "Czemu bohater płynnie wchodzi na krawężnik 28 cm, ale zsuwa się z klifu 58° zamiast wbiegać po pionowej ścianie.",
    },
    note: {
      en: "Run across the 3-zone physics gauntlet with A/D (or press [V] for the 58° Cliff Test)! With Smart Controller ON [T], dual knee/shin rays auto-step up the 28cm curb, climb the 26° ramp smoothly, and slide cleanly off the 58° hazard cliff (>45° cap). Turn it OFF [T] to snag dead-stop on a tiny curb and horse-glitch straight up cliffs.",
      pl: "Przebiegnij 3-strefowy tor testowy (A/D lub [V] Test Klifu 58°)! Ze Smart Kontrolerem [T] postać sama pokonuje próg 28 cm, płynnie idzie pod górę 26° i blokuje się na klifie 58° (>45°). Wyłącz [T], żeby zobaczyć zablokowanie na krawężniku i glitch wspinania po pionowym murze.",
    },
    hint: {
      en: "A/D = Run Course · V = 58° Cliff Test · T = Smart Controller / Naive Capsule · R = Reset",
      pl: "A/D = Biegnij · V = Test Klifu 58° · T = Smart Kontroler / Naiwna Kapsuła · R = Reset",
    },
  },
  {
    id: "steering-avoidance",
    number: 29,
    accent: "#f97316",
    category: "crowds",
    thumb: "thumbs/steering-avoidance.jpg",
    module: "./entries/steering-avoidance/index.js",
    title: {
      en: "Steering & Obstacle Avoidance",
      pl: "Steering i Omijanie Przeszkód",
    },
    kicker: {
      en: "AGENT STEERING · PLAYABLE MINI-GAME #29",
      pl: "STEROWANIE AI · GRYWALNA MINI-GRA #29",
    },
    question: {
      en: "How AI hovercraft carve effortlessly through tight canyon pillars using 3 raycast whisker feelers instead of crashing head-first.",
      pl: "Jak pojazdy AI płynnie slalomują między skalnymi filarami dzięki 3 wąsom raycastu zamiast rozbijać się o każdą przeszkodę.",
    },
    note: {
      en: "Click anywhere in the canyon (or press [V] Flip Beacon) to send 6 hover-skiffs racing across the sandstone pillars! Watch their 3 cyan raycast whiskers flash amber on contact and push them laterally around rocks — toggle [T] to Blind Seek-Only to watch the whole squadron slam head-first into pillars.",
      pl: "Kliknij kanion (albo wciśnij [V] Przerzuć Cel), żeby puścić 6 ścigaczy przez slalom z filarów! Patrz, jak 3 cyjanowe wąsy raycastu błyskają na pomarańczowo i płynnie odbijają tor lotu — przełącz [T] na ślepy Seek, żeby zobaczyć karambole.",
    },
    hint: {
      en: "Click = Move Beacon · V = Flip Across Canyon · T = Whiskers / Blind Seek · X = Toggle Rays",
      pl: "Klik = Przenieś Cel · V = Przerzuć Cel · T = Wąsy / Ślepy Seek · X = Promienie",
    },
  },
  {
    id: "fog-of-war",
    number: 28,
    accent: "#06b6d4",
    category: "crowds",
    thumb: "thumbs/fog-of-war.jpg",
    module: "./entries/fog-of-war/index.js",
    title: {
      en: "Fog of War & RTS Vision",
      pl: "Mgła Wojny (Fog of War w RTS)",
    },
    kicker: {
      en: "RTS VISIBILITY · PLAYABLE MINI-GAME #28",
      pl: "WIDOCZNOŚĆ RTS · GRYWALNA MINI-GRA #28",
    },
    question: {
      en: "How strategy games separate Unexplored Fog, Explored Shroud memory & raycasted Live Vision behind solid stone ridges.",
      pl: "Jak gry strategiczne rozdzielają Nieodkrytą Mgłę, Szarą Pamięć (Shroud) i Aktywny Wzrok z cieniami za murami.",
    },
    note: {
      en: "Move your Hover-Scout with WASD or Click anywhere to clear the pitch-black Fog of War around stone mountain ridges! Explored tiles drop into cool-slate Shroud (remembering outposts while hiding live enemy raiders). Press [V] for an Orbital Radar Ping, or [T] for Map-Hack to expose all 5 hidden ambushers.",
      pl: "Steruj zwiadowcą (WASD lub Klik), żeby odkrywać czarną mgłę wokół skalnych grzbietów! Odkryte pola przechodzą w szary Shroud (pamiętasz budynki, ale żywi wrogowie znikają). Wciśnij [V] po Skan Radaru albo [T] (Map-Hack), żeby odsłonić wszystkie 5 zasadzek.",
    },
    hint: {
      en: "WASD / Click = Move Scout · V = Radar Scan Ping · T = Fog of War / Map-Hack · R = Reset",
      pl: "WASD / Klik = Zwiad · V = Skan Radaru · T = Mgła Wojny / Map-Hack · R = Reset",
    },
  },
  {
    id: "object-pooling",
    number: 27,
    accent: "#f59e0b",
    category: "systems",
    thumb: "thumbs/object-pooling.jpg",
    module: "./entries/object-pooling/index.js",
    title: {
      en: "Object pooling and new allocations",
      pl: "Pula obiektów i nowe alokacje",
    },
    kicker: {
      en: "MEMORY PERF · PLAYABLE MINI-GAME #27",
      pl: "WYDAJNOŚĆ PAMIĘCI · GRYWALNA MINI-GRA #27",
    },
    question: {
      en: "Compare object creation after startup.",
      pl: "Porównaj tworzenie obiektów po starcie.",
    },
    note: {
      en: "Increase the load and switch modes. Count new orb objects after pool setup. The chart measures page frame intervals. It cannot identify garbage collection.",
      pl: "Zwiększ obciążenie i zmień tryb. Liczymy obiekty kul utworzone po przygotowaniu puli. Wykres mierzy odstępy między klatkami strony. Nie wykrywa zdarzeń GC.",
    },
    hint: {
      en: "T · Pool / New objects · V · Load",
      pl: "T · Pula / Nowe obiekty · V · Obciążenie",
    },
  },
  {
    id: "behavior-trees",
    number: 26,
    accent: "#10b981",
    category: "ai",
    thumb: "thumbs/behavior-trees.jpg",
    module: "./entries/behavior-trees/index.js",
    title: {
      en: "Behavior tree and state machine",
      pl: "Drzewo zachowań i maszyna stanów",
    },
    kicker: {
      en: "HIERARCHICAL AI · PLAYABLE MINI-GAME #26",
      pl: "HIERARCHIA AI · GRYWALNA MINI-GRA #26",
    },
    question: {
      en: "Add an alarm and compare priorities.",
      pl: "Dodaj alarm i porównaj priorytety.",
    },
    note: {
      en: "Enable the alarm and compare the transition graph with the selector. Reduce health to 22% in each mode and see what takes priority.",
      pl: "Dodaj alarm. Porównaj graf przejść i selektor. W obu trybach obniż HP strażnika do 22% i sprawdź, co ma pierwszeństwo.",
    },
    hint: {
      en: "T · BT / FSM · X · Alarm · V · 22% HP",
      pl: "T · BT / FSM · X · Alarm · V · 22% HP",
    },
  },
  {
    id: "lod-billboards",
    youtubeUrl: "https://www.youtube.com/shorts/hOUrDx42y3M",
    number: 25,
    accent: "#a855f7",
    category: "graphics",
    thumb: "thumbs/lod-billboards.jpg",
    module: "./entries/lod-billboards/index.js",
    title: {
      en: "Level of Detail (LOD) & Impostors",
      pl: "Level of Detail (LOD) i Billboardy",
    },
    kicker: {
      en: "MESH OPTIMIZATION · PLAYABLE MINI-GAME #25",
      pl: "OPTYMALIZACJA SIATEK · GRYWALNA MINI-GRA #25",
    },
    question: {
      en: "Watch the valley triangle count.",
      pl: "Obserwuj liczbę trójkątów w dolinie.",
    },
    note: {
      en: "Move the camera. Watch detailed models give way to simpler meshes and billboards. The counter estimates triangles from selected assets.",
      pl: "Zmieniaj odległość kamery. Obserwuj zamianę modeli na uproszczone wersje i billboardy. Licznik szacuje liczbę trójkątów na podstawie wybranych modeli.",
    },
    hint: {
      en: "W/S / Click = Drive Camera · V = Show All 4 Tiers · T = LOD ON/OFF · X = Color-Code Tiers",
      pl: "W/S / Klik = Jedź Kamerą · V = Pokaż 4 Poziomy · T = LOD WŁ/WYŁ · X = Kolory Poziomów",
    },
  },
  {
    id: "client-prediction",
    number: 24,
    accent: "#38bdf8",
    category: "network",
    thumb: "thumbs/client-prediction.jpg",
    module: "./entries/client-prediction/index.js",
    title: {
      en: "Client-Side Prediction & Reconciliation",
      pl: "Predykcja Klienta i Rekoncyliacja",
    },
    kicker: {
      en: "MULTIPLAYER NETCODE · PLAYABLE MINI-GAME #24",
      pl: "NETCODE SIECIOWY · GRYWALNA MINI-GRA #24",
    },
    question: {
      en: "Why online movement feels 0ms instant at 200ms ping — and how servers replay buffered inputs after a rubber-band desync.",
      pl: "Czemu sterowanie w sieci reaguje w 0 ms mimo pingu 200 ms — i jak klient odtwarza bufor klawiszy po desyncu serwera.",
    },
    note: {
      en: "Steer the hover-skiff with WASD (or watch auto-slalom) while the cyan Server Ghost trails -200ms behind along your buffered input trail! Press [V] Inject Desync to watch Reconciliation snap and replay every unacked input. Switch [T] to Server-Wait OFF to feel unbearable 200ms input lag.",
      pl: "Steruj ścigaczem (WASD albo auto-slalom), podczas gdy cyjanowy duch Serwera goni -200 ms za buforem pakietów! Wciśnij [V] Test Desync, by zobaczyć snap i odtworzenie bufora. Wyłącz Predykcję [T], żeby poczuć 200 ms opóźnienia na każdym klawiszu.",
    },
    hint: {
      en: "WASD = Steer · V = Inject Desync (Reconcile!) · T = Prediction / Server-Wait · X = Cycle Ping ms",
      pl: "WASD = Steruj · V = Test Desync (Snap+Replay) · T = Predykcja / Czekaj na Serwer · X = Ping ms",
    },
  },
  {
    id: "ik-foot-placement",
    youtubeUrl: "https://www.youtube.com/shorts/zf_NC2MWcvc",
    number: 23,
    accent: "#2dd4bf",
    category: "feel",
    thumb: "thumbs/ik-foot-placement.jpg",
    module: "./entries/ik-foot-placement/index.js",
    title: {
      en: "Inverse Kinematics (IK) Foot Placement",
      pl: "Kinematyka Odwrotna (IK) na Schodach",
    },
    kicker: {
      en: "CHARACTER ANIMATION · PLAYABLE MINI-GAME #23",
      pl: "ANIMACJA POSTACI · GRYWALNA MINI-GRA #23",
    },
    question: {
      en: "How 2-Bone analytical IK raycasts down to every stone stair tread, drops the pelvis, and bends knees so boots never clip or float.",
      pl: "Jak analityczne IK 2 kości strzela raycastem w każdy stopień, obniża biodra i zgina kolana, żeby buty nigdy nie lewitowały ani nie wbijały się w schody.",
    },
    note: {
      en: "Climb the temple stairs with A/D or hit [V] Freeze on Steps and flip [T] back and forth! With Foot IK ON, Law-of-Cosines joint angles lock both boots flush onto two different stair heights while dropping the pelvis. Turn IK OFF to see rigid canned animation clip deep into stone and float in mid-air.",
      pl: "Wchodź po schodach (A/D lub [V] Pauza na Stopniach) i przełączaj [T] tam i z powrotem! Z Foot IK stopy idealnie siadają na dwóch różnych stopniach przy obniżonych biodrach. Wyłącz IK [T], a sztywna animacja wbije but w kamień i zawiesi drugą stopę w powietrzu.",
    },
    hint: {
      en: "A/D / Click = Climb Stairs · V = Freeze Straddling Steps · T = Foot IK ON/OFF · X = Raycasts",
      pl: "A/D / Klik = Chodź po Schodach · V = Pauza na Stopniach · T = Foot IK WŁ/WYŁ · X = Raycasty",
    },
  },
  {
    id: "camera-spring-arm",
    number: 22,
    accent: "#eab308",
    category: "feel",
    thumb: "thumbs/camera-spring-arm.jpg",
    module: "./entries/camera-spring-arm/index.js",
    title: {
      en: "Camera Spring Arm & Wall Occlusion",
      pl: "Ramię Kamery (Spring Arm) i Ściany",
    },
    kicker: {
      en: "CAMERA ENGINEERING · PLAYABLE MINI-GAME #22",
      pl: "KAMERA 3D · GRYWALNA MINI-GRA #22",
    },
    question: {
      en: "Why 3rd-person cameras never clip behind dungeon walls or hide your hero behind marble pillars.",
      pl: "Czemu kamera z trzeciej osoby nie wypada za ściany lochu i nie chowa bohatera za filarami.",
    },
    note: {
      en: "Walk the explorer through the cutaway temple hall with WASD (or watch auto-patrol) and watch the floating 3D camera rig + live mini-screen! With Spring Arm ON [T], raycasts smoothly retract the camera inside the walls and fade blocking pillars — switch to Rigid [T] or hit Wall-Hug [V] to see it clip straight outside the stone wall.",
      pl: "Chodź odkrywcą po świątyni (WASD lub auto-patrol) i patrz na kamerę 3D oraz podgląd ekranu gracza! Ze Spring Arm [T] raycast skraca ramię przed ścianą i rozjaśnia zasłaniające filary — przełącz na Sztywną [T] lub kliknij Test Przy Ścianie [V], żeby zobaczyć kamerę wbitą w mur.",
    },
    hint: {
      en: "WASD / Click = Walk · V = Wall-Hug Test · T = Spring Arm / Rigid · R = Reset",
      pl: "WASD / Klik = Chodź · V = Test Przy Ścianie · T = Spring Arm / Sztywna · R = Reset",
    },
  },
  {
    id: "animation-cancel",
    number: 21,
    accent: "#ec4899",
    category: "feel",
    thumb: "thumbs/animation-cancel.jpg",
    module: "./entries/animation-cancel/index.js",
    title: {
      en: "Frame Data & Animation Cancel",
      pl: "Frame Data i Anulowanie Animacji",
    },
    kicker: {
      en: "COMBAT RESPONSIVENESS · PLAYABLE MINI-GAME #21",
      pl: "RESPONSYWNOŚĆ WALKI · GRYWALNA MINI-GRA #21",
    },
    question: {
      en: "Why great action games feel snappy: Startup → Active → Recovery frames, and slicing off 400ms of Recovery with a Dodge-Cancel.",
      pl: "Czemu dobre gry akcji są tak responsywne: klatki Startup → Active → Recovery i ucinanie 400 ms Recovery unikiem.",
    },
    note: {
      en: "Press Space (or Click) to swing a Heavy Katana Slash against the Counter Automaton and watch the live 60 FPS Frame Strip (Amber Startup → Red Active → Blue Recovery). With Dodge-Cancel ON [T], hit Shift right on impact to slice off the vulnerable Blue Recovery and dodge the counter-club — turn it OFF [T] to get locked and punished!",
      pl: "Wciśnij Spację (lub Kliknij), żeby zadać ciężkie cięcie manekinowi i patrz na pasek klatek 60 FPS (Żółty Startup → Czerwony Active → Niebieski Recovery). Z Dodge-Cancel [T] wciśnij Shift po trafieniu, żeby uciąć podatne Recovery i uniknąć kontry — wyłącz [T], a dostaniesz karę!",
    },
    hint: {
      en: "Space / Click = Heavy Slash · Shift = Dodge-Cancel · V = Slow-Mo 0.32× · T = Cancel ON/OFF",
      pl: "Spacja / Klik = Cięcie · Shift = Anuluj (Dash) · V = Slow-Mo 0.32× · T = Cancel WŁ/WYŁ",
    },
  },
  {
    id: "utility-ai",
    number: 20,
    accent: "#f59e0b",
    category: "ai",
    thumb: "thumbs/utility-ai.jpg",
    module: "./entries/utility-ai/index.js",
    title: {
      en: "Utility AI and hysteresis",
      pl: "Utility AI i histereza",
    },
    kicker: {
      en: "DECISION AI · PLAYABLE MINI-GAME #20",
      pl: "AI DECYZJI · GRYWALNA MINI-GRA #20",
    },
    question: {
      en: "Compare decisions with similar needs.",
      pl: "Porównaj decyzje przy zbliżonych potrzebach.",
    },
    note: {
      en: "Raise the needs. Toggle the current action bonus without changing the needs. Watch when another score wins.",
      pl: "Zwiększ potrzeby postaci. Przełącz premię za bieżącą czynność bez zmiany potrzeb. Sprawdź, kiedy inna ocena przeważy.",
    },
    hint: {
      en: "T · Hysteresis / V · Wolf",
      pl: "T · Histereza / V · Wilk",
    },
  },
  {
    id: "quadtree-collisions",
    number: 19,
    accent: "#06b6d4",
    category: "crowds",
    thumb: "thumbs/quadtree-collisions.jpg",
    module: "./entries/quadtree-collisions/index.js",
    title: {
      en: "Quadtree and pair testing",
      pl: "Quadtree i Podział Przestrzeni",
    },
    kicker: {
      en: "PHYSICS BROADPHASE · PLAYABLE MINI-GAME #19",
      pl: "DETEKCJA KOLIZJI · GRYWALNA MINI-GRA #19",
    },
    question: {
      en: "Compare the number of pair tests.",
      pl: "Porównaj liczbę testowanych par.",
    },
    note: {
      en: "Cluster the drones. Watch density affect the number of candidate pairs. The ratio compares test counts.",
      pl: "Zbierz drony w jednym miejscu. Zobacz, jak zagęszczenie wpływa na liczbę testowanych par. Współczynnik porównuje liczby testów.",
    },
    hint: {
      en: "Click / Hold = Crowd Vortex · T = Quadtree / O(n²) · V = Vortex Pulse · X = Toggle Grid",
      pl: "Klik / Przytrzymaj = Wir Tłumu · T = Quadtree / O(n²) · V = Impuls Wiru · X = Siatka",
    },
  },
  {
    id: "frustum-culling",
    youtubeUrl: "https://www.youtube.com/shorts/l_eRN3RZUNM",
    number: 18,
    accent: "#a855f7",
    category: "graphics",
    thumb: "thumbs/frustum-culling.jpg",
    module: "./entries/frustum-culling/index.js",
    title: {
      en: "Frustum & Occlusion Culling",
      pl: "Frustum i Occlusion Culling",
    },
    kicker: {
      en: "RENDERING OPT · PLAYABLE MINI-GAME #18",
      pl: "OPTYMALIZACJA 3D · GRYWALNA MINI-GRA #18",
    },
    question: {
      en: "Compare visible object counts.",
      pl: "Porównaj liczbę widocznych obiektów.",
    },
    note: {
      en: "Rotate the camera and compare counts in the view cone and behind the wall. Ghost meshes reveal rejected objects.",
      pl: "Obróć kamerę i porównaj liczbę obiektów w polu widzenia i za murem. Przezroczyste modele pomagają sprawdzić, co odrzucono.",
    },
    hint: {
      en: "A/D or Mouse = Pan Camera · V = Wall Occlusion Test · T = Culling ON/OFF · X = Culled Ghosts",
      pl: "A/D lub Mysz = Obróć Kamerę · V = Test Ściany · T = Culling WŁ/WYŁ · X = Duchy Wyciętych",
    },
  },
  {
    id: "hitboxes-iframes",
    number: 17,
    accent: "#f43f5e",
    category: "feel",
    thumb: "thumbs/hitboxes-iframes.jpg",
    module: "./entries/hitboxes-iframes/index.js",
    title: {
      en: "Hitboxes, Hurtboxes & I-Frames",
      pl: "Hitboxy, Hurtboxy i I-Frames",
    },
    kicker: {
      en: "SOULS-LIKE FEEL · PLAYABLE MINI-GAME #17",
      pl: "FEEL WALKI · GRYWALNA MINI-GRA #17",
    },
    question: {
      en: "Why rolling straight through a giant boss halberd feels fair: fitted hitboxes & 280ms of golden Invincibility Frames vs bloated jank boxes.",
      pl: "Czemu przewrót prosto przez gigantyczną halabardę bossa działa uczciwie: dopasowany hitbox i 280 ms złotych I-Frames kontra rozdmuchany jank.",
    },
    note: {
      en: "Move with WASD and press Space (or Click) to Dodge Roll straight through the Boss's sweeping crimson halberd (press [V] for 0.28× Slow-Mo Frame Study!). In Fair Mode [T], rolling turns your green hurtbox radiant GOLD (280ms I-Frames = 0 DMG!). Switch to Jank Mode [T] to watch an oversized hitbox phantom-hit you through empty air.",
      pl: "Chodź WASD i rób przewrót Spacją (lub LPM) prosto przez zamach halabardy bossa (wciśnij [V] dla 0.28× Slow-Mo!). W trybie Fair [T] przewrót zamienia zielony hurtbox w ZŁOTY (280 ms I-Frames = 0 obrażeń!). Przełącz na Jank [T], żeby zobaczyć widmowe trafienia z powietrza.",
    },
    hint: {
      en: "WASD = Move · Space / Click = Dodge Roll · V = Slow-Mo 0.28× · T = Fair / Jank · X = X-Ray Boxes",
      pl: "WASD = Ruch · Spacja / Klik = Unik · V = Slow-Mo 0.28× · T = Fair / Jank · X = Pudła X-Ray",
    },
  },
  {
    id: "wfc-island",
    number: 16,
    accent: "#10b981",
    category: "generation",
    thumb: "thumbs/wfc-island.jpg",
    module: "./entries/wfc-island/index.js",
    title: {
      en: "Wave Function Collapse (WFC)",
      pl: "Wave Function Collapse (WFC)",
    },
    kicker: {
      en: "PROCEDURAL GEN · PLAYABLE MINI-GAME #16",
      pl: "GENERACJA ŚWIATA · GRYWALNA MINI-GRA #16",
    },
    question: {
      en: "How games like Townscaper & Bad North build seamless islands tile-by-tile using lowest-entropy constraint propagation.",
      pl: "Jak gry takie jak Townscaper czy Bad North układają spójne wyspy kafelek po kafelku propagacją ograniczeń i najniższą entropią.",
    },
    note: {
      en: "Watch the 8×8 archipelago collapse step-by-step from lowest entropy outward with zero broken coastlines — click ANY tile to pin a Town Village or Ocean block and watch neighbors re-solve live! Toggle [T] to Pure Random placement to see broken cliff-into-ocean edges light up in crimson.",
      pl: "Zobacz, jak archipelag 8×8 zapada się krok po kroku od najniższej entropii bez żadnego złamanego brzegu — kliknij DOWOLNY kafelek, żeby przypiąć Wioskę lub Ocean i przepropagować sąsiadów! Przełącz [T] na Czysty Los, a zobaczysz czerwone błędy sąsiedztwa.",
    },
    hint: {
      en: "Click Tile = Pin Town/Ocean · Space = New Island · V = Step 1 · T = WFC / Random · X = Entropy",
      pl: "Klik Kafelka = Przypnij Wioskę/Ocean · Spacja = Nowa Wyspa · V = Krok · T = WFC / Los · X = Entropia",
    },
  },
  {
    id: "lag-compensation",
    number: 15,
    accent: "#38bdf8",
    category: "network",
    thumb: "thumbs/lag-compensation.jpg",
    module: "./entries/lag-compensation/index.js",
    title: {
      en: "Lag Compensation & Server Rewind",
      pl: "Kompensacja Laga (Server Rewind)",
    },
    kicker: {
      en: "MULTIPLAYER NETCODE · PLAYABLE MINI-GAME #15",
      pl: "NETCODE SIECIOWY · GRYWALNA MINI-GRA #15",
    },
    question: {
      en: "Why sniper shots land at 180ms ping AND why you sometimes die 'behind a wall': the server rewinds hitboxes back in time.",
      pl: "Czemu snajper trafia przy pingu 180 ms ORAZ czemu czasem giniesz 'za ścianą': serwer cofa hitboxy w czasie.",
    },
    note: {
      en: "Aim with Mouse / A-D and fire with Click / Space at the sprinting Solid Runner (what YOUR screen sees) while the translucent cyan ghost shows where the Server knows he ALREADY is +180ms ahead! Hit Behind-Wall Test [V] to see why Lag Comp ON [T] rewinds time for a fair hit — and why OFF [T] misses dead-center shots.",
      pl: "Celuj Myszą / A-D i strzelaj (LPM / Spacja) w pełnego biegacza (to widzi TWÓJ ekran), podczas gdy cyjanowy duch pokazuje jego PRAWDZIWĄ pozycję na serwerze +180 ms dalej! Kliknij Test 'Za Ścianą' [V], żeby zobaczyć cofanie czasu [T] kontra pudła bez Rewindu.",
    },
    hint: {
      en: "Mouse / A-D = Aim · Click / Space = Fire · V = Behind-Wall Test · T = Rewind ON/OFF · X = Ping ms",
      pl: "Mysz / A-D = Celuj · Klik / Spacja = Strzał · V = Test Za Ścianą · T = Rewind WŁ/WYŁ · X = Ping ms",
    },
  },
  {
    id: "pity-timer",
    number: 14,
    accent: "#f59e0b",
    category: "economy",
    thumb: "thumbs/pity-timer.jpg",
    module: "./entries/pity-timer/index.js",
    title: {
      en: "Pity Timer & Pseudo-Random Drops",
      pl: "Pity Timer i Oszukany RNG",
    },
    kicker: {
      en: "LOOT SYSTEMS · PLAYABLE MINI-GAME #14",
      pl: "SYSTEMY LOOTU · GRYWALNA MINI-GRA #14",
    },
    question: {
      en: "Compare dry streaks.",
      pl: "Porównaj serie bez nagrody.",
    },
    note: {
      en: "Both chests share random draws. Compare reward frequency and dry streaks across caps. The right side averages about 14.1% with cap 12.",
      pl: "Obie skrzynie korzystają z tych samych losowań. Zmień limit i porównaj częstość nagród z długością serii. Dla limitu 12 średnia prawej skrzyni wynosi około 14,1%.",
    },
    hint: {
      en: "Space / Click = Open Both · V = Race 50× · T = Cycle Pity Cap (12 / 8 / 16) · R = Reset",
      pl: "Spacja / Klik = Otwórz Obie · V = Wyścig 50× · T = Zmień Limit Pity (12 / 8 / 16) · R = Reset",
    },
  },
  {
    id: "bsp-dungeon",
    number: 13,
    accent: "#a855f7",
    category: "generation",
    thumb: "thumbs/bsp-dungeon.jpg",
    module: "./entries/bsp-dungeon/index.js",
    title: {
      en: "BSP dungeon and corridor tree",
      pl: "Loch BSP i drzewo połączeń",
    },
    kicker: {
      en: "WORLD GEN · PLAYABLE MINI-GAME #13",
      pl: "GENERACJA ŚWIATA · GRYWALNA MINI-GRA #13",
    },
    question: {
      en: "Check whether the exit is reachable.",
      pl: "Sprawdź, czy da się dotrzeć do wyjścia.",
    },
    note: {
      en: "Generate a layout and follow BSP splits. Corridors connect sibling subtrees. Compare exit reachability with random room placement.",
      pl: "Wylosuj układ i śledź podziały BSP. Korytarze łączą sąsiednie poddrzewa. Porównaj osiągalność wyjścia z losowym rozmieszczeniem pokoi.",
    },
    hint: {
      en: "Space / Click = New Seed · WASD = Explore · T = BSP / Random · X = BSP Splits & Graph",
      pl: "Spacja / Klik = Nowy Seed · WASD = Zwiedzaj · T = BSP / Losowy · X = Drzewo BSP",
    },
  },
  {
    id: "ai-director",
    youtubeUrl: "https://www.youtube.com/shorts/67Ys3lmQm24",
    number: 12,
    accent: "#ef4444",
    category: "ai",
    thumb: "thumbs/ai-director.jpg",
    module: "./entries/ai-director/index.js",
    title: {
      en: "AI Director (L4D Pacing)",
      pl: "AI Director (Tempo Fali L4D)",
    },
    kicker: {
      en: "PACING AI · PLAYABLE MINI-GAME #12",
      pl: "AI TEMPA · GRYWALNA MINI-GRA #12",
    },
    question: {
      en: "Why you always barely survive zombie waves: Build-Up → Peak → Relax intensity curves & mercy medkits.",
      pl: "Czemu w Left 4 Dead zawsze cudem przeżywasz falę: wykres napięcia Build-Up → Peak → Relax i apteczki.",
    },
    note: {
      en: "Kite across the stormy helipad with WASD and fire your shotgun with Space / Click (or watch auto-survival!). Watch the live L4D Intensity Curve: when stress peaks, the AI Director cuts spawns to 0 (Relax) and drops Medkits — turn it OFF [T] for relentless unfair spawns.",
      pl: "Biegaj po dachu (WASD) i strzelaj Spacją / LPM (albo oglądaj auto-obronę!). Patrz na wykres stresu: gdy napięcie sięga szczytu, AI Director odcina spawn do zera (Relax) i zrzuca apteczki — wyłącz go [T], żeby zobaczyć nieuczciwy zalew.",
    },
    hint: {
      en: "WASD = Kite · Space / Click = Shotgun · T = AI Director / Constant Spawn · V = Trigger Peak Wave",
      pl: "WASD = Ruch · Spacja / LPM = Strzelba · T = AI Director / Stały Spawn · V = Wywołaj Falę",
    },
  },
  {
    id: "bullet-magnetism",
    number: 11,
    accent: "#f43f5e",
    category: "feel",
    thumb: "thumbs/bullet-magnetism.jpg",
    module: "./entries/bullet-magnetism/index.js",
    title: {
      en: "Bullet Magnetism & Aim Assist",
      pl: "Magnetyzm Pocisków (Aim Assist)",
    },
    kicker: {
      en: "SHOOTING FEEL · PLAYABLE MINI-GAME #11",
      pl: "FEEL STRZELANIA · GRYWALNA MINI-GRA #11",
    },
    question: {
      en: "Why shots in Halo & Destiny hit when you miss: ±7.5° mid-air bullet curving & reticle friction.",
      pl: "Czemu w Halo i Destiny trafiasz w głowę, choć celownik był obok: zakrzywianie pocisków ±7.5° i tarcie.",
    },
    note: {
      en: "Watch the auto-demo fire deliberate +5.2° off-target shots (or aim with Mouse / A-D and fire with Click / Space)! With Magnetism ON [T] the plasma arc visibly curves into a headshot — toggle Raw 0° [T] or press Near-Miss Test [V] to watch identical shots whiz past.",
      pl: "Obserwuj auto-demo oddające celowe strzały +5.2° obok celu (albo celuj myszką / A-D i strzelaj LPM / Spacją)! Z Magnetyzmem [T] łuk plazmy zakrzywia się w głowę — przełącz Raw 0° [T] lub wciśnij Test Pudła [V], żeby zobaczyć pudła.",
    },
    hint: {
      en: "Mouse / A-D = Aim · Click / Space = Fire · V = Near-Miss (+5.2°) Test · T = Magnetism / Raw 0° · X = Cones",
      pl: "Mysz / A-D = Celuj · Klik / Spacja = Strzał · V = Test +5.2° · T = Magnetyzm / Raw 0° · X = Stożki",
    },
  },
  {
    id: "flow-field",
    number: 10,
    accent: "#22c55e",
    category: "crowds",
    thumb: "thumbs/flow-field.jpg",
    module: "./entries/flow-field/index.js",
    title: {
      en: "Flow fields on a dynamic grid",
      pl: "Pole przepływu na zmiennej siatce",
    },
    kicker: {
      en: "CROWD PATHING · PLAYABLE MINI-GAME #10",
      pl: "NAWIGACJA TŁUMU · GRYWALNA MINI-GRA #10",
    },
    question: {
      en: "Watch how the crowd routes around walls.",
      pl: "Sprawdź, jak tłum omija ściany.",
    },
    note: {
      en: "Move the goal and watch the arrows. Compare one BFS with the sum of separate A* node expansions from agent positions at the last rebuild.",
      pl: "Przesuń cel i obserwuj strzałki. Liczniki pokazują rozwinięcia jednego BFS i sumę niezależnych A* z pozycji agentów przy ostatnim przeliczeniu.",
    },
    hint: {
      en: "Left-Drag = Paint/Erase Walls · Right-Drag = Orbit · Shift+Click / Space = Move Goal · T = Flow/Naive · V = Maze · X = Arrows",
      pl: "Przeciągnij LPM = Rysuj/Usuń ściany · PPM = Kamera · Shift+Klik / Spacja = Cel · T = Flow/Naiwny · V = Labirynt · X = Strzałki",
    },
  },
  {
    id: "boids-flocking",
    number: 9,
    accent: "#06b6d4",
    category: "crowds",
    thumb: "thumbs/boids-flocking.jpg",
    module: "./entries/boids-flocking/index.js",
    title: {
      en: "Boids & Flocking (3 Rules)",
      pl: "Boids i Rój (3 Reguły)",
    },
    kicker: {
      en: "CROWD AI · PLAYABLE MINI-GAME #09",
      pl: "AI ROJU · GRYWALNA MINI-GRA #09",
    },
    question: {
      en: "How 72 fish swim as one synchronized school with zero leader — just Separation, Alignment & Cohesion.",
      pl: "Jak 72 ryby płyną jak jedna zgrana ławica bez żadnego lidera — tylko Separacja, Zgodność i Spójność.",
    },
    note: {
      en: "Click the reef or drive with WASD to steer the Predator Shark through 72 live 3D boids! Toggle Separation [T], Alignment [L], and Cohesion [K] individually and watch the Gold Inspector Boid's live force vectors — turn Separation OFF to see the school collapse into a clump.",
      pl: "Kliknij rafę lub steruj WASD Rekinem wśród 72 boidów 3D! Wyłączaj osobno Separację [T], Zgodność [L] i Spójność [K] i obserwuj wektory sił na Złotej Rybie — wyłącz Separację, a ławica zbije się w jeden kłąb.",
    },
    hint: {
      en: "WASD / Click = Steer Shark · T = Separation · L = Alignment · K = Cohesion · F = Shark Auto · V = Preset · X = Vectors",
      pl: "WASD / Klik = Steruj Rekinem · T = Separacja · L = Zgodność · K = Spójność · F = Rekin Auto · V = Preset · X = Wektory",
    },
  },
  {
    id: "stealth-cones",
    number: 8,
    accent: "#8b5cf6",
    category: "ai",
    thumb: "thumbs/stealth-cones.jpg",
    module: "./entries/stealth-cones/index.js",
    title: {
      en: "Stealth Vision Cones (? → !)",
      pl: "Stożki Wzroku i Skradanie (? → !)",
    },
    kicker: {
      en: "STEALTH AI · PLAYABLE MINI-GAME #08",
      pl: "AI SKRADANIA · GRYWALNA MINI-GRA #08",
    },
    question: {
      en: "Why stealth guards are blind on purpose: 65° raycasted cones, ? → ! meters & distraction coins.",
      pl: "Czemu strażnicy są celowo ślepi: stożki 65° z raycastem za filarami, pasek ? → ! i moneta-wabik.",
    },
    note: {
      en: "Sneak around marble pillars with WASD + Shift (Crouch = silent & 2.2× slower spotting), steal all 3 Emerald Relics, and toss Brass Coins (E / Space / Click) to lure guards. Compare Game Stealth (65° + ? → !) vs Realistic Human Vision (140° · 0 ms instant spot — press Peek Test V!).",
      pl: "Skradaj się za marmurowymi filarami (WASD + Shift kucanie = cisza i 2.2× wolniejsze wykrywanie), ukradnij 3 szmaragdowe relikty i rzucaj monety-wabiki (E / Spacja / Klik). Porównaj Skradanie Gry (65° + ? → !) z Realistycznym Wzrokiem (140° · 0 ms — kliknij Test Wychylenia V!).",
    },
    hint: {
      en: "WASD = Move · Shift = Crouch (Silent) · E / Space / Click = Toss Coin · T = 65°/140° · V = Peek Test · X = X-Ray",
      pl: "WASD = Ruch · Shift = Kucanie (Cisza) · E / Spacja / Klik = Moneta · T = 65°/140° · V = Test Wychylenia · X = X-Ray",
    },
  },
  {
    id: "camera-deadzone",
    number: 7,
    accent: "#eab308",
    category: "feel",
    thumb: "thumbs/camera-deadzone.jpg",
    module: "./entries/camera-deadzone/index.js",
    title: {
      en: "Camera Deadzone & Look-Ahead",
      pl: "Deadzone i Look-Ahead Kamery",
    },
    kicker: {
      en: "CAMERA FEEL · PLAYABLE MINI-GAME #07",
      pl: "PRACA KAMERY · GRYWALNA MINI-GRA #07",
    },
    question: {
      en: "Sprint past spinning temple traps and feel why game cameras use Deadzone boxes & Look-Ahead.",
      pl: "Przebiegnij tor z wirującymi piłami i poczuj, czemu kamery używają strefy Deadzone i Look-Ahead.",
    },
    note: {
      en: "Run with A/D, Jump with Space, and Dash with Shift across the canyon temple gauntlet. Compare Smart Cam (Deadzone box + Look-Ahead tether) vs Rigid Locked (0 deadzone — press Wiggle Test V to feel the jitter!).",
      pl: "Biegnij (A/D), skacz (Spacja) i rób Dash (Shift) przez pustynną świątynię. Porównaj Smart Cam (pudełko Deadzone + wyprzedzanie Look-Ahead) ze Sztywną Kamerą (kliknij Test Wiggle V, żeby poczuć drgania!).",
    },
    hint: {
      en: "A/D = Run · Space / Click = Jump · Shift = Sand Dash · T = Smart/Rigid · L = Look-Ahead · X = Overlay · V = Wiggle",
      pl: "A/D = Bieg · Spacja / LPM = Skok · Shift = Dash · T = Smart/Sztywna · L = Look-Ahead · X = Siatka · V = Wiggle",
    },
  },
  {
    id: "fake-1hp",
    tiktokUrl: "https://www.tiktok.com/@plgamedev/video/7713169501717531937",
    number: 6,
    accent: "#ec4899",
    category: "feel",
    thumb: "thumbs/fake-1hp.jpg",
    module: "./entries/fake-1hp/index.js",
    title: {
      en: "Fake 1 HP & Death's Door",
      pl: "Oszukane 1 HP (Death's Door)",
    },
    kicker: {
      en: "SURVIVAL MATH · PLAYABLE MINI-GAME #06",
      pl: "MATEMATYKA PRZETRWANIA · GRYWALNA MINI-GRA #06",
    },
    question: {
      en: "Why you always survive on 1 pixel of red health: hidden HP, 1 HP clamps & mercy aim scatter.",
      pl: "Czemu tak często przeżywasz na 1 pikselu HP: ukryty pasek życia, tarcza 1 HP i rozrzut laserów AI.",
    },
    note: {
      en: "Weave through drone lasers with WASD + Shift Dash and shoot back with Space / Click. Watch the X-Ray HUD: the bottom 20% of your red bar secretly holds 50% of your REAL HP, lethal hits clamp to 1 HP, and enemy cones flare to ±27°!",
      pl: "Omijaj lasery dronów (WASD + Shift Dash) i strzelaj Spacją / LPM. Zobacz pasek X-Ray: dolne 20% czerwonego paska kryje aż 50% prawdziwego HP, śmiertelny strzał zatrzymuje się na 1 HP, a stożki celowania dronów rozszerzają się do ±27°!",
    },
    hint: {
      en: "WASD = Move · Space / Click = Shoot · Shift = Dash · T = Fake 1 HP / Honest · X = X-Ray · H = Big Hit",
      pl: "WASD = Ruch · Spacja / LPM = Strzał · Shift = Dash · T = Triki 1 HP / Uczciwe · X = X-Ray · H = Mocny cios",
    },
  },
  {
    id: "hitstop",
    youtubeUrl: "https://www.youtube.com/shorts/WS8PTV8YxUg",
    tiktokUrl: "https://www.tiktok.com/@plgamedev/video/7713227660360535329",
    number: 5,
    accent: "#f97316",
    category: "feel",
    thumb: "thumbs/hitstop.jpg",
    module: "./entries/hitstop/index.js",
    title: {
      en: "Hitstop & Game Juice",
      pl: "Hitstop i Game Juice",
    },
    kicker: {
      en: "COMBAT FEEL · PLAYABLE MINI-GAME #05",
      pl: "FEEL WALKI · GRYWALNA MINI-GRA #05",
    },
    question: {
      en: "Smash stone golems with a giant warhammer and feel why a 60 ms freeze makes hits heavier.",
      pl: "Rozbijaj kamienne golemy wielkim młotem i poczuj, czemu 60 ms zamrożenia daje cięższe ciosy.",
    },
    note: {
      en: "Stride around the forge with WASD and swing your Runed Warhammer with Space or Click (3rd hit = Overhead Anvil Crush!). Toggle Full Juice vs Raw (0 ms), cycle Hitstop (0 / 60 / 115 ms), and watch the live 60 FPS Frame Strip freeze in gold.",
      pl: "Chodź po kuźni (WASD) i uderzaj wielkim młotem Spacją lub LPM (3. cios = ciężkie uderzenie znad głowy!). Przełączaj Full Juice vs Raw (0 ms), zmieniaj Hitstop (0 / 60 / 115 ms) i patrz na pasek klatek 60 FPS.",
    },
    hint: {
      en: "WASD = Move · Space / Click = 3-Hit Hammer Combo · Shift = Dash Slam · T = Juice · H = Hitstop ms · K = Flash/Kick",
      pl: "WASD = Ruch · Spacja / LPM = 3-ciosowe Combo · Shift = Doskok · T = Juice · H = Hitstop ms · K = Błysk/Odrzut",
    },
  },
  {
    id: "coyote-time",
    youtubeUrl: "https://www.youtube.com/shorts/RsNwNSZVkN4",
    number: 4,
    accent: "#2dd4bf",
    category: "feel",
    thumb: "thumbs/coyote-time.jpg",
    module: "./entries/coyote-time/index.js",
    title: {
      en: "Coyote Time & Buffering",
      pl: "Coyote Time i Bufor Skoku",
    },
    kicker: {
      en: "PLATFORMER FEEL · PLAYABLE MINI-GAME #04",
      pl: "FEEL PLATFORMÓWEK · GRYWALNA MINI-GRA #04",
    },
    question: {
      en: "Leap floating sky-islands and feel how 115ms invisible ledges & jump buffers make jumps feel fair.",
      pl: "Skacz po latających wyspach 3D i poczuj, jak 115 ms niewidzialnej półki i bufor skoku ratują kontrolę.",
    },
    note: {
      en: "Run across 6 floating islands with A/D (or Arrows) and jump with Space (hold for higher jumps). Switch between Forgiving (115 ms Coyote Ledge + 125 ms Jump Buffer) and Strict (0 ms) while watching the live millisecond timing bar.",
      pl: "Biegnij po 6 latających wyspach (A/D lub Strzałki) i skacz Spacją (przytrzymaj dla wyższego skoku). Przełączaj tryb Fair (115 ms Coyote + 125 ms Bufor) vs Strict (0 ms) i patrz na licznik milisekund.",
    },
    hint: {
      en: "A/D or Arrows = Run · Space / W / Click = Jump · T = Strict/Fair · C = Cam · M/B = Audio",
      pl: "A/D lub Strzałki = Bieg · Spacja / W / LPM = Skok · T = Strict/Fair · C = Kamera · M/B = Dźwięk",
    },
  },
  {
    id: "rubber-banding",
    tiktokUrl: "https://www.tiktok.com/@plgamedev/video/7712763365185047841",
    number: 3,
    accent: "#f59e0b",
    category: "ai",
    thumb: "thumbs/rubber-banding.jpg",
    module: "./entries/rubber-banding/index.js",
    title: {
      en: "Rubber Banding",
      pl: "Rubber Banding (Gumka)",
    },
    kicker: {
      en: "RACING AI · PLAYABLE MINI-GAME #03",
      pl: "AI WYŚCIGOWE · GRYWALNA MINI-GRA #03",
    },
    question: {
      en: "Drive the GP circuit in Follow-Cam and feel AI speed stretch like a rubber band.",
      pl: "Przejedź tor GP z kamerą Follow-Cam i poczuj, jak gumka rozciąga tempo AI.",
    },
    note: {
      en: "Drive the 3D Figure-8 overpass circuit with WASD / Arrows and Space for Nitro (C toggles Follow vs Overview). Stay on the dark tarmac — grinding barriers slows you down, and cars collide cleanly on the same bridge level.",
      pl: "Jedź po 3D ósemce z wiaduktem (WASD / Strzałki, Spacja = Nitro, C = kamera Follow/Ósemka). Trzymaj się asfaltu — ocieranie o bandy wyraźnie hamuje, a na tym samym poziomie zderzasz się z rywalami.",
    },
    hint: {
      en: "WASD / Arrows = Drive · Space = Nitro · C = Follow/Figure-8 Cam · X = Spinout · M/B = Audio",
      pl: "WASD / Strzałki = Jazda · Spacja = Nitro · C = Kamera Follow/Ósemka · X = Poślizg · M/B = Dźwięk",
    },
  },
  {
    id: "attack-tokens",
    tiktokUrl: "https://www.tiktok.com/@plgamedev/video/7712387575897476385",
    number: 2,
    accent: "#10b981",
    category: "ai",
    thumb: "thumbs/attack-tokens.jpg",
    module: "./entries/attack-tokens/index.js",
    title: {
      en: "Attack Tokens",
      pl: "Tokeny Ataku (Attack Tokens)",
    },
    kicker: {
      en: "COMBAT AI · PLAYABLE MINI-GAME #02",
      pl: "AI WALKI · GRYWALNA MINI-GRA #02",
    },
    question: {
      en: "Fight 5 skeletons with 3-hit combos, parries & dodge rolls: fair with 1 token, chaos with OFF.",
      pl: "Walcz z 5 szkieletami (3-ciosowe combo, parowanie, unik): fair z 1 tokenem, chaos bez tokenów.",
    },
    note: {
      en: "Move with WASD, press Space or Left-Click for a 3-hit combo, hold Right-Click / E when you see '! PARRY NOW !' for a Perfect Parry, and Shift to Dodge Roll. Try 1 Token vs Tokens OFF.",
      pl: "Chodź WASD, Spacja lub LPM robi 3-ciosowe combo, PPM / E przy błysku '! PARRY NOW !' daje Perfect Parry, a Shift robi unik. Porównaj 1 Token vs Bez tokenów.",
    },
    hint: {
      en: "WASD = Move · Space / Click = 3-Hit Combo · Right-Click / E = Block & Parry · Shift = Dodge · M/B = Audio",
      pl: "WASD = Ruch · Spacja / LPM = 3-ciosowe Combo · PPM / E = Blok/Parowanie · Shift = Unik · M/B = Dźwięk",
    },
  },
  {
    id: "astar",
    tiktokUrl: "https://www.tiktok.com/@plgamedev/video/7712035543835479335",
    number: 1,
    accent: "#38bdf8",
    category: "crowds",
    thumb: "thumbs/astar.jpg",
    module: "./entries/astar/index.js",
    title: {
      en: "A*, BFS and Dijkstra",
      pl: "A*, BFS i Dijkstra",
    },
    kicker: {
      en: "PATHFINDING · PLAYABLE MINI-GAME #01",
      pl: "PATHFINDING · GRYWALNA MINI-GRA #01",
    },
    question: {
      en: "Compare expanded tiles.",
      pl: "Porównaj liczbę rozwiniętych pól.",
    },
    note: {
      en: "Draw walls and switch searches. Tiles show cost g from the start. Point to a tile to see the estimate h and priority f = g + h.",
      pl: "Rysuj ściany i zmieniaj algorytm. Liczby na polach to koszt g od startu. Wskaż pole, aby dodać do g szacunek h i odczytać priorytet f.",
    },
    hint: {
      en: "T · Algorithm / Space · Replay / WASD · Move",
      pl: "T · Algorytm / Spacja · Powtórz / WASD · Ruch",
    },
  },
];

export function getEntryMeta(id) {
  return CODEX_ENTRIES.find(e => e.id === id) || CODEX_ENTRIES[0];
}
