
(function () {
  "use strict";

  /* =========================================================================
   * 1. CONSTANTES DEL MUNDO, BLOQUES Y AJUSTES (128x32x128 = 0.5 MB)
   * ========================================================================= */
  var WORLD_W = 128;
  var WORLD_H = 32;
  var WORLD_D = 128;
  var CHUNK_SIZE = 16;
  var CHUNKS_X = WORLD_W / CHUNK_SIZE; // 8 chunks
  var CHUNKS_Z = WORLD_D / CHUNK_SIZE; // 8 chunks
  var WATER_LEVEL = 11;
  var WATER_TOP_OFFSET = 0.875; // Nivel visual estatico del agua dentro del bloque

  // IDs de bloques (11 bloques jugables + aire)
  var BLK_AIR = 0;
  var BLK_GRASS = 1;
  var BLK_DIRT = 2;
  var BLK_STONE = 3;
  var BLK_SAND = 4;
  var BLK_WATER = 5;
  var BLK_WOOD = 6;
  var BLK_LEAVES = 7;
  var BLK_COBBLE = 8;
  var BLK_PLANKS = 9;
  var BLK_GLASS = 10;
  var BLK_TORCH = 11;

  // Indices de tiles en el atlas procedural de 64x32 px (8 cols x 4 filas de 8x8 px)
  var ATLAS_COLS = 8;
  var ATLAS_ROWS = 4;
  var TILE_SIZE = 8;
  var ATLAS_W = ATLAS_COLS * TILE_SIZE; // 64
  var ATLAS_H = ATLAS_ROWS * TILE_SIZE; // 32

  var TILE_GRASS_TOP = 0;
  var TILE_GRASS_SIDE = 1;
  var TILE_DIRT = 2;
  var TILE_STONE = 3;
  var TILE_SAND = 4;
  var TILE_WATER = 5;
  var TILE_WOOD_SIDE = 6;
  var TILE_WOOD_TOP = 7;
  var TILE_LEAVES = 8;
  var TILE_COBBLE = 9;
  var TILE_PLANKS = 10;
  var TILE_GLASS = 11;
  var TILE_TORCH = 12;
  var TILE_TORCH_STICK = 13;
  var TILE_TORCH_FLAME = 14;
  var TILE_SKIN = 15;
  var TILE_SLEEVE = 16;

  var BLOCK_DEFS = [
    null,
    { id: BLK_GRASS,  name: "Pasto",    solid: true,  liquid: false, top: TILE_GRASS_TOP, bottom: TILE_DIRT,        side: TILE_GRASS_SIDE },
    { id: BLK_DIRT,   name: "Tierra",   solid: true,  liquid: false, top: TILE_DIRT,      bottom: TILE_DIRT,        side: TILE_DIRT },
    { id: BLK_STONE,  name: "Piedra",   solid: true,  liquid: false, top: TILE_STONE,     bottom: TILE_STONE,       side: TILE_STONE },
    { id: BLK_SAND,   name: "Arena",    solid: true,  liquid: false, top: TILE_SAND,      bottom: TILE_SAND,        side: TILE_SAND },
    { id: BLK_WATER,  name: "Agua",     solid: false, liquid: true,  top: TILE_WATER,     bottom: TILE_WATER,       side: TILE_WATER },
    { id: BLK_WOOD,   name: "Madera",   solid: true,  liquid: false, top: TILE_WOOD_TOP,  bottom: TILE_WOOD_TOP,    side: TILE_WOOD_SIDE },
    { id: BLK_LEAVES, name: "Hojas",    solid: true,  liquid: false, top: TILE_LEAVES,    bottom: TILE_LEAVES,      side: TILE_LEAVES },
    { id: BLK_COBBLE, name: "Adoquin",  solid: true,  liquid: false, top: TILE_COBBLE,    bottom: TILE_COBBLE,      side: TILE_COBBLE },
    { id: BLK_PLANKS, name: "Tablones", solid: true,  liquid: false, top: TILE_PLANKS,    bottom: TILE_PLANKS,      side: TILE_PLANKS },
    { id: BLK_GLASS,  name: "Cristal",  solid: true,  liquid: false, top: TILE_GLASS,     bottom: TILE_GLASS,       side: TILE_GLASS },
    { id: BLK_TORCH,  name: "Antorcha", solid: false, liquid: false, top: TILE_TORCH,     bottom: TILE_TORCH_STICK, side: TILE_TORCH_STICK }
  ];

  // Almacenamiento principal del mundo (524,288 bytes exactos)
  var world = new Uint8Array(WORLD_W * WORLD_H * WORLD_D);
  var modifiedBlocks = {};
  var torches = {};
  var TORCH_RADIUS = 7;
  var worldSeed = 202504;

  // Estado de juego y ajustes optimizados para KaiOS 2.5
  var gameMode = "title"; // "title", "playing", "menu", "help"
  var previousMode = "title";
  var renderDist = 1;      // 1 = bajo (~16m), 2 = medio (~32m), 3 = alto (~48m)
  var timeMode = 0;        // 0 = dia, 1 = tarde, 2 = noche
  var kbMode = 0;          // 0 = auto, 1 = T9/PC, 2 = QWERTY
  var lookSensitivity = 1; // 0 = baja, 1 = media, 2 = alta
  var touchMode = 0;       // 0 = auto, 1 = mostrar, 2 = ocultar
  var showPaperDoll = true;
  var soundEnabled = true;
  var selectedSlot = 0;    // 0..10 -> bloque id = selectedSlot + 1
  var isTouchDevice = ("ontouchstart" in window) || (navigator.maxTouchPoints > 0);
  var saveKey = "kaicraft_25_save_v1";

  // Configuracion atmosferica por momento del dia [r, g, b, ambient]
  var TIME_PRESETS = [
    { sky: [0.49, 0.75, 0.93], ambient: 0.96 }, // Dia
    { sky: [0.85, 0.50, 0.30], ambient: 0.62 }, // Tarde
    { sky: [0.07, 0.10, 0.19], ambient: 0.28 }  // Noche
  ];

  // Sistema ligero de idioma ES/EN (espanol por defecto)
  var lang = "es";
  var langKey = "kaicraft_25_lang";
  var I18N = {
    es: {
      blocks: ["", "Pasto", "Tierra", "Piedra", "Arena", "Agua", "Madera", "Hojas", "Adoquín", "Tablones", "Cristal", "Antorcha"],
      crouch: "AGACHADO",
      touchCrouch: "AGACH",
      touchBreak: "ROMP",
      touchPlace: "PONER",
      touchDown: "BAJAR",
      touchJump: "SALTO",
      softLeft: "Menú",
      softCenter: "Romper",
      softRight: "Poner",
      titleSub: "Edición ligera para KaiOS & WebGL 1.0",
      badgeBlocks: "11 Bloques",
      badgeTex: "Texturas 8×8 px",
      badgeWorld: "0.5 MB Mundo",
      play: "JUGAR",
      loadStart: "Cargar Guardado",
      controls: "Controles",
      newSeedStart: "Generar Nuevo Mundo",
      seed: "Semilla: ",
      menuTitle: "MENÚ",
      resume: "Reanudar Juego",
      langBtn: "Idioma: Español",
      renderLabel: "Renderizado: ",
      renderNames: ["", "Bajo (1)", "Medio (2)", "Alto (3)"],
      renderToastPost: " chunk(s)",
      lightLabel: "Luz: ",
      lightNames: ["Día", "Tarde", "Noche"],
      kbLabel: "Teclado: ",
      kbAuto: "Auto",
      sensLabel: "Sensibilidad: ",
      sensNames: ["Baja", "Media", "Alta"],
      touchLabel: "Táctil: ",
      touchNames: ["Auto", "Mostrar", "Ocultar"],
      dollLabel: "Muñeco: ",
      soundLabel: "Sonido 8-bit: ",
      yes: "Sí",
      no: "No",
      saveBtn: "Guardar Mundo",
      loadBtn: "Cargar Mundo",
      helpMenuBtn: "Ver Controles",
      respawnBtn: "Volver al Inicio",
      newWorldBtn: "Nuevo Mundo (Perlin)",
      helpTitle: "CONTROLES",
      closeHelp: "Entendido",
      errorTitle: "Error de inicio",
      errorDefault: "Este navegador o emulador no pudo inicializar WebGL 1.0 necesario para renderizar el mundo 3D.",
      errorStart: "No se pudo iniciar: ",
      bedrock: "Capa base indestructible",
      torchWater: "No puedes poner antorchas bajo el agua",
      savedPre: "Guardado (",
      savedPost: " cambios)",
      saveErr: "Error al guardar en almacenamiento",
      noSave: "No hay mundo guardado",
      badSave: "Guardado no válido",
      loadedPre: "Mundo cargado (",
      loadedPost: " cambios)",
      loadErr: "No se pudo cargar el mundo",
      newSeedToast: "Nueva semilla: ",
      newWorldToast: "Mundo nuevo: ",
      langToast: "Idioma: Español"
    },
    en: {
      blocks: ["", "Grass", "Dirt", "Stone", "Sand", "Water", "Wood", "Leaves", "Cobblestone", "Planks", "Glass", "Torch"],
      crouch: "CROUCHING",
      touchCrouch: "CROUCH",
      touchBreak: "BREAK",
      touchPlace: "PLACE",
      touchDown: "DOWN",
      touchJump: "JUMP",
      softLeft: "Menu",
      softCenter: "Break",
      softRight: "Place",
      titleSub: "Lightweight edition for KaiOS & WebGL 1.0",
      badgeBlocks: "11 Blocks",
      badgeTex: "8×8 px Textures",
      badgeWorld: "0.5 MB World",
      play: "PLAY",
      loadStart: "Load Save",
      controls: "Controls",
      newSeedStart: "Generate New World",
      seed: "Seed: ",
      menuTitle: "MENU",
      resume: "Resume Game",
      langBtn: "Language: English",
      renderLabel: "Render: ",
      renderNames: ["", "Low (1)", "Medium (2)", "High (3)"],
      renderToastPost: " chunk(s)",
      lightLabel: "Light: ",
      lightNames: ["Day", "Sunset", "Night"],
      kbLabel: "Keyboard: ",
      kbAuto: "Auto",
      sensLabel: "Sensitivity: ",
      sensNames: ["Low", "Medium", "High"],
      touchLabel: "Touch: ",
      touchNames: ["Auto", "Show", "Hide"],
      dollLabel: "Paper Doll: ",
      soundLabel: "8-bit Sound: ",
      yes: "Yes",
      no: "No",
      saveBtn: "Save World",
      loadBtn: "Load World",
      helpMenuBtn: "View Controls",
      respawnBtn: "Respawn",
      newWorldBtn: "New World (Perlin)",
      helpTitle: "CONTROLS",
      closeHelp: "Got it",
      errorTitle: "Startup error",
      errorDefault: "This browser or emulator could not initialize WebGL 1.0 needed to render the 3D world.",
      errorStart: "Could not start: ",
      bedrock: "Base layer is unbreakable",
      torchWater: "Can't place torches underwater",
      savedPre: "Saved (",
      savedPost: " changes)",
      saveErr: "Error saving to storage",
      noSave: "No saved world found",
      badSave: "Invalid save data",
      loadedPre: "World loaded (",
      loadedPost: " changes)",
      loadErr: "Could not load world",
      newSeedToast: "New seed: ",
      newWorldToast: "New world: ",
      langToast: "Language: English"
    }
  };

  var helpHtmlEn = [
    '<h4>KaiOS 2.5 Keypad (T9)</h4>',
    '<div><span class="key-cap">&uarr;</span> <span class="key-cap">&darr;</span> Walk &bull; <span class="key-cap">&larr;</span> <span class="key-cap">&rarr;</span> Turn camera</div>',
    '<div><span class="key-cap">2</span> / <span class="key-cap">8</span> Look up / down</div>',
    '<div><span class="key-cap">4</span> / <span class="key-cap">6</span> Strafe left / right</div>',
    '<div><span class="key-cap">5</span> Jump / Swim up &bull; <span class="key-cap">0</span> Crouch / Dive</div>',
    '<div><span class="key-cap">1</span> or <span class="key-cap">OK</span> Break &bull; <span class="key-cap">3</span> Place block</div>',
    '<div><span class="key-cap">7</span> / <span class="key-cap">9</span> or <span class="key-cap">*</span> / <span class="key-cap">#</span> Switch block</div>',
    '<div><span class="key-cap">SoftLeft</span> Menu &bull; <span class="key-cap">SoftRight</span> Place</div>',
    '<h4>KaiOS QWERTY Keypad</h4>',
    '<div><span class="key-cap">W</span><span class="key-cap">A</span><span class="key-cap">S</span><span class="key-cap">D</span> Move &bull; <span class="key-cap">I</span><span class="key-cap">J</span><span class="key-cap">K</span><span class="key-cap">L</span> Look camera</div>',
    '<div><span class="key-cap">U</span> or <span class="key-cap">OK</span> Break &bull; <span class="key-cap">O</span> or <span class="key-cap">SoftRight</span> Place</div>',
    '<div><span class="key-cap">Q</span> / <span class="key-cap">E</span> or <span class="key-cap">1-0</span> Switch block &bull; <span class="key-cap">N</span> Light</div>',
    '<div><span class="key-cap">Space</span> Jump/Swim &bull; <span class="key-cap">Z</span>/<span class="key-cap">C</span> Crouch &bull; <span class="key-cap">X</span>/Shift Dive</div>',
    '<div><span class="key-cap">M</span> / <span class="key-cap">SoftLeft</span> / <span class="key-cap">Back</span> Menu</div>',
    '<h4>PC / Desktop</h4>',
    '<div><span class="key-cap">W</span><span class="key-cap">A</span><span class="key-cap">S</span><span class="key-cap">D</span> Move &bull; Drag mouse: look</div>',
    '<div><span class="key-cap">Space</span> Jump/Swim &bull; <span class="key-cap">Shift / C</span> Crouch / Down</div>',
    '<div><span class="key-cap">Left Click / J</span> Break &bull; <span class="key-cap">Right Click / K</span> Place</div>',
    '<div><span class="key-cap">Q</span>/<span class="key-cap">E</span>, <span class="key-cap">1-9</span> or Wheel: block &bull; <span class="key-cap">L</span>/<span class="key-cap">N</span> Light &bull; <span class="key-cap">M / Esc</span> Menu</div>',
    '<h4>Swimmable Water</h4>',
    '<div>When entering water you float gently. Hold <span class="key-cap">5</span> or <span class="key-cap">Space</span> to swim up and <span class="key-cap">0</span> / <span class="key-cap">X</span> / <span class="key-cap">Shift</span> to dive.</div>'
  ].join("");

  var phoneyLegendHtmlEn = [
    '<div class="lg-row"><span class="lg-swatch lg-red"></span><b>&uarr;/&darr;</b> Walk</div>',
    '<div class="lg-row"><span class="lg-swatch lg-green"></span><b>&larr;/&rarr;</b> Turn camera</div>',
    '<div class="lg-row"><span class="lg-swatch lg-blue"></span><b>OK</b> Break block</div>',
    '<div class="lg-row"><svg class="lg-svg pixel-art" viewBox="0 0 7 7" shape-rendering="crispEdges"><path d="M3 1h1v1h1v1h1v3H4V4H3v2H1V3h1V2h1z" fill="#c2ccce"/></svg><b>SoftLeft</b> Menu</div>',
    '<div class="lg-row"><svg class="lg-svg pixel-art" viewBox="0 0 7 7" shape-rendering="crispEdges"><path d="M4 0h1v1H4zm2 1h1v1H6zM1 2h2v2h2v2H4v1H2V6H1z" fill="#c2ccce"/></svg><b>SoftRight</b> Place block</div>',
    '<div class="lg-row"><span class="lg-chip">2/8</span>Look up / down</div>',
    '<div class="lg-row"><span class="lg-chip">4/6</span>Strafe left / right</div>',
    '<div class="lg-row"><span class="lg-chip">5</span>Jump / Swim up</div>',
    '<div class="lg-row"><span class="lg-chip">0</span>Crouch / Dive</div>'
  ].join("");

  /* =========================================================================
   * 2. REFERENCIAS DOM Y HELPERS DE IDIOMA
   * ========================================================================= */
  var canvas = document.getElementById("gameCanvas");
  var elWaterOverlay = document.getElementById("waterOverlay");
  var elDamageFlash = document.getElementById("damageFlash");
  var elCrosshair = document.getElementById("crosshair");
  var elTopHud = document.getElementById("topHud");
  var elPaperDollWrap = document.getElementById("paperDollWrap");
  var elPaperDollCanvas = document.getElementById("paperDollCanvas");
  var dollCtx = elPaperDollCanvas ? elPaperDollCanvas.getContext("2d") : null;
  var elHudFps = document.getElementById("hudFps");
  var elHudPos = document.getElementById("hudPos");
  var elHudRender = document.getElementById("hudRender");
  var elHudCrouch = document.getElementById("hudCrouch");
  var elOxygenWrap = document.getElementById("oxygenBarWrap");
  var elOxygenBar = document.getElementById("oxygenBar");
  var elToast = document.getElementById("toast");
  var elTouchControls = document.getElementById("touchControls");
  var elBtnTouchCrouch = document.getElementById("btnTouchCrouch");
  var elBottomHud = document.getElementById("bottomHud");
  var elSelectedLabel = document.getElementById("selectedLabel");
  var elHotbar = document.getElementById("hotbar");
  var elTitleOverlay = document.getElementById("titleOverlay");
  var elMenuOverlay = document.getElementById("menuOverlay");
  var elHelpOverlay = document.getElementById("helpOverlay");
  var elErrorOverlay = document.getElementById("errorOverlay");
  var elSeedLabel = document.getElementById("seedLabel");

  var elPhoneyCanvas = document.getElementById("phoneyCanvas");
  var elPhoneyLegend = document.getElementById("phoneyLegend");
  var elHelpBox = document.getElementById("helpBox");

  // Guardar HTML original en espanol para no duplicarlo en memoria
  var defaultPhoneyLegendHtml = elPhoneyLegend ? elPhoneyLegend.innerHTML : "";
  var defaultHelpHtml = elHelpBox ? elHelpBox.innerHTML : "";
  var toastTimer = null;

  function tr(key) {
    var dict = I18N[lang] || I18N.es;
    if (dict[key] !== undefined) return dict[key];
    return I18N.es[key] !== undefined ? I18N.es[key] : key;
  }

  function getBlockName(blockId) {
    var arr = tr("blocks");
    if (arr && arr[blockId]) return arr[blockId];
    return BLOCK_DEFS[blockId] ? BLOCK_DEFS[blockId].name : "";
  }

  function setText(id, text) {
    var el = document.getElementById(id);
    if (el) el.textContent = text;
  }

  function showToast(msg, ms) {
    if (!elToast) return;
    elToast.textContent = msg;
    elToast.style.display = "block";
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      elToast.style.display = "none";
    }, ms || 1900);
  }

  function loadLangPref() {
    try {
      var saved = window.localStorage.getItem(langKey);
      if (saved === "en" || saved === "es") lang = saved;
    } catch (e) {}
  }

  function saveLangPref() {
    try {
      window.localStorage.setItem(langKey, lang);
    } catch (e) {}
  }

  function updateMenuLabels() {
    var yesNoDoll = showPaperDoll ? tr("yes") : tr("no");
    var yesNoSnd = soundEnabled ? tr("yes") : tr("no");
    var kbText = kbMode === 0 ? tr("kbAuto") : (kbMode === 1 ? "T9 / PC" : "QWERTY");

    setText("btnLangStart", tr("langBtn"));
    setText("btnLangMenu", tr("langBtn"));
    setText("btnRenderDist", tr("renderLabel") + tr("renderNames")[renderDist]);
    setText("btnDayNight", tr("lightLabel") + tr("lightNames")[timeMode]);
    setText("btnKbMode", tr("kbLabel") + kbText);
    setText("btnSensitivity", tr("sensLabel") + tr("sensNames")[lookSensitivity]);
    setText("btnTouchMode", tr("touchLabel") + tr("touchNames")[touchMode]);
    setText("btnDoll", tr("dollLabel") + yesNoDoll);
    setText("btnSound", tr("soundLabel") + yesNoSnd);
    setText("hudRender", (cpuCanvas ? "CPU R" : "GL R") + renderDist);
    setText("titleSub", "KaiOS 2.5 · " + (cpuCanvas ? "Canvas 2D (CPU)" : "WebGL 1.0"));
    if (elSeedLabel) elSeedLabel.textContent = tr("seed") + worldSeed;
    setText("btnAuto", lang==="es" ? "Cargar autoguardado" : "Load autosave");
  }

  function applyLanguage() {
    document.documentElement.lang = lang;
    setText("titleSub", tr("titleSub"));
    setText("badgeBlocks", tr("badgeBlocks"));
    setText("badgeTex", tr("badgeTex"));
    setText("badgeWorld", tr("badgeWorld"));
    setText("btnPlay", tr("play"));
    setText("btnLoadStart", tr("loadStart"));
    setText("btnHelpStart", tr("controls"));
    setText("btnNewSeedStart", tr("newSeedStart"));
    setText("menuTitle", tr("menuTitle"));
    setText("btnResume", tr("resume"));
    setText("btnSave", tr("saveBtn"));
    setText("btnLoad", tr("loadBtn"));
    setText("btnHelpMenu", tr("helpMenuBtn"));
    setText("btnRespawn", tr("respawnBtn"));
    setText("btnNewWorld", tr("newWorldBtn"));
    setText("helpTitle", tr("helpTitle"));
    if (elPhoneyLegend) {
      elPhoneyLegend.innerHTML = (lang === "en") ? phoneyLegendHtmlEn : defaultPhoneyLegendHtml;
    }
    if (elHelpBox) {
      elHelpBox.innerHTML = (lang === "en") ?
        "<h4>Graphics</h4>GL uses WebGL. CPU uses simplified graphics. Buf. estimates known buffers only. Page shows browser-reported page memory. Neither is total system RAM.<br>" + helpHtmlEn :
        "<h4>Gráficos</h4>GL usa WebGL. CPU usa gráficos simplificados. Buf. estima solo los buffers conocidos. Pág. indica la memoria de la página según el navegador. Ninguna cifra incluye toda la RAM del sistema.<br>" + defaultHelpHtml;
    }
    setText("btnCloseHelp", tr("closeHelp"));
    setText("hudCrouch", tr("crouch"));
    setText("btnTouchCrouch", tr("touchCrouch"));
    setText("btnTouchBreak", tr("touchBreak"));
    setText("btnTouchPlace", tr("touchPlace"));
    setText("btnTouchDown", tr("touchDown"));
    setText("btnTouchJump", tr("touchJump"));
    setText("btnSoftLeft", tr("softLeft"));
    setText("btnSoftCenter", tr("softCenter"));
    setText("btnSoftRight", tr("softRight"));
    if (elSelectedLabel) elSelectedLabel.textContent = getBlockName(selectedSlot + 1);
    updateMenuLabels();
  }

  /* =========================================================================
   * 3. AUDIO 8-BIT LIGERO (Web Audio API sin archivos externos)
   * ========================================================================= */
  var audioCtx = null;

  function ensureAudio() {
    if (!soundEnabled) return null;
    if (!audioCtx) {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (AC) {
        try {
          audioCtx = new AC();
        } catch (e) {
          audioCtx = null;
        }
      }
    }
    if (audioCtx && audioCtx.state === "suspended" && audioCtx.resume) {
      try { audioCtx.resume(); } catch (e2) {}
    }
    return audioCtx;
  }

  function playTone(freqStart, freqEnd, duration, type, vol) {
    var ctx = ensureAudio();
    if (!ctx) return;
    try {
      var now = ctx.currentTime;
      var osc = ctx.createOscillator();
      var gain = ctx.createGain();
      osc.type = type || "square";
      osc.frequency.setValueAtTime(freqStart, now);
      if (freqEnd !== freqStart) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(30, freqEnd), now + duration);
      }
      gain.gain.setValueAtTime(vol || 0.06, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + duration + 0.01);
    } catch (e) {}
  }

  /* =========================================================================
   * 4. GENERADOR DE TEXTURAS PROCEDURALES 8x8 PX (ATLAS 64x32)
   * ========================================================================= */
  var atlasCanvas = null;

  function hash2(x, y, s, vegetation) {
    var n = (x * 374761393 + y * 668265263 + s * 1442695041) | 0;
    n = (n ^ (n >> 13)) | 0;
    n = Math.imul ? Math.imul(n, 1274126177) : ((n * 1274126177) | 0);
    // Mantener la paleta de las texturas antiguas. Para la vegetación se
    // necesitan los 32 bits sin signo y un resultado en [0,1).
    if (vegetation) return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
    return ((n ^ (n >> 16)) >>> 0) / 4294967295;
  }

  function createAtlasCanvas() {
    var c = document.createElement("canvas");
    c.width = ATLAS_W;
    c.height = ATLAS_H;
    var ctx = c.getContext("2d");
    var img = ctx.createImageData(ATLAS_W, ATLAS_H);
    var d = img.data;

    function putPx(tileIdx, lx, ly, r, g, b, a) {
      var tx = (tileIdx % ATLAS_COLS) * TILE_SIZE;
      var ty = Math.floor(tileIdx / ATLAS_COLS) * TILE_SIZE;
      var idx = ((ty + ly) * ATLAS_W + (tx + lx)) * 4;
      d[idx] = Math.max(0, Math.min(255, r | 0));
      d[idx + 1] = Math.max(0, Math.min(255, g | 0));
      d[idx + 2] = Math.max(0, Math.min(255, b | 0));
      d[idx + 3] = (a === undefined) ? 255 : (a | 0);
    }

    var x, y, n, v;
    for (y = 0; y < 8; y++) {
      for (x = 0; x < 8; x++) {
        // 0: Pasto arriba
        n = hash2(x, y, 1);
        putPx(TILE_GRASS_TOP, x, y, 74 + n * 34, 152 + n * 44, 48 + n * 24, 255);

        // 1: Pasto lateral
        var edge = 1 + ((hash2(x, 0, 2) > 0.45) ? 1 : 0) + ((x % 3 === 1) ? 1 : 0);
        if (y < edge) {
          n = hash2(x, y, 3);
          putPx(TILE_GRASS_SIDE, x, y, 72 + n * 30, 148 + n * 40, 44 + n * 22, 255);
        } else {
          n = hash2(x, y, 4);
          putPx(TILE_GRASS_SIDE, x, y, 118 + n * 34, 78 + n * 24, 46 + n * 18, 255);
        }

        // 2: Tierra
        n = hash2(x, y, 5);
        v = (hash2(x, y, 6) > 0.86) ? -22 : 0;
        putPx(TILE_DIRT, x, y, 122 + n * 34 + v, 80 + n * 26 + v, 46 + n * 18 + v, 255);

        // 3: Piedra
        n = hash2(x, y, 7);
        v = (y % 4 === 0 && (x === 2 || x === 6)) ? -20 : 0;
        var st = 122 + n * 36 + v;
        putPx(TILE_STONE, x, y, st, st + 2, st + 5, 255);

        // 4: Arena
        n = hash2(x, y, 8);
        putPx(TILE_SAND, x, y, 212 + n * 28, 194 + n * 26, 130 + n * 24, 255);

        // 5: Agua translucida estatica (con brillo sutil)
        n = hash2(x, y, 9);
        var wave = ((y === 2 && x >= 1 && x <= 4) || (y === 5 && x >= 4 && x <= 6)) ? 28 : 0;
        putPx(TILE_WATER, x, y, 38 + wave + n * 12, 116 + wave + n * 18, 198 + wave * 0.7 + n * 22, 174);

        // 6: Madera lateral (corteza vertical)
        n = hash2(x, y, 10);
        var bark = (x === 0 || x === 3 || x === 6) ? -20 : ((x === 2 || x === 5) ? 12 : 0);
        putPx(TILE_WOOD_SIDE, x, y, 98 + bark + n * 18, 66 + bark * 0.7 + n * 14, 38 + bark * 0.5 + n * 10, 255);

        // 7: Madera arriba (anillos concentricos)
        var ring = Math.max(Math.abs(x - 3.5), Math.abs(y - 3.5));
        n = hash2(x, y, 11);
        if (ring > 2.8) {
          putPx(TILE_WOOD_TOP, x, y, 82 + n * 18, 56 + n * 12, 32 + n * 10, 255);
        } else if (ring > 1.7) {
          putPx(TILE_WOOD_TOP, x, y, 176 + n * 18, 134 + n * 14, 82 + n * 12, 255);
        } else {
          putPx(TILE_WOOD_TOP, x, y, 138 + n * 16, 98 + n * 14, 58 + n * 10, 255);
        }

        // 8: Hojas (con manchas oscuras simulando profundidad)
        n = hash2(x, y, 12);
        var dark = (hash2(x, y, 13) > 0.74) ? -34 : ((hash2(x, y, 14) > 0.85) ? 20 : 0);
        putPx(TILE_LEAVES, x, y, 38 + dark + n * 22, 112 + dark + n * 38, 30 + dark + n * 18, 255);

        // 9: Adoquin (juntas oscuras)
        n = hash2(x, y, 15);
        var mortar = (y === 0 || y === 4 || (y < 4 && (x === 0 || x === 4)) || (y >= 4 && (x === 2 || x === 6)));
        var cb = mortar ? (64 + n * 16) : (126 + n * 44);
        putPx(TILE_COBBLE, x, y, cb, cb + 1, cb + 3, 255);

        // 10: Tablones horizontales
        n = hash2(x, y, 16);
        var seam = (y === 0 || y === 4 || (y < 4 && x === 5) || (y >= 4 && x === 2));
        if (seam) {
          putPx(TILE_PLANKS, x, y, 108 + n * 14, 76 + n * 10, 42 + n * 8, 255);
        } else {
          putPx(TILE_PLANKS, x, y, 174 + n * 22, 130 + n * 18, 76 + n * 14, 255);
        }

        // 11: Cristal (borde nitido, reflejos diagonales, interior translucido)
        var isBorder = (x === 0 || x === 7 || y === 0 || y === 7);
        var isGlare = ((x === 2 && y === 2) || (x === 3 && y === 1) || (x === 5 && y === 5) || (x === 6 && y === 4));
        if (isBorder) {
          putPx(TILE_GLASS, x, y, 188, 224, 240, 236);
        } else if (isGlare) {
          putPx(TILE_GLASS, x, y, 235, 250, 255, 198);
        } else {
          putPx(TILE_GLASS, x, y, 165, 212, 232, 56);
        }

        // 12: Icono de antorcha (con transparencia para hotbar y muneco)
        if ((x === 3 || x === 4) && y >= 3 && y <= 7) {
          n = hash2(x, y, 17);
          putPx(TILE_TORCH, x, y, 136 + n * 24, 92 + n * 18, 48 + n * 12, 255);
        } else if ((x === 3 || x === 4) && y >= 1 && y <= 2) {
          putPx(TILE_TORCH, x, y, 255, (y === 1 ? 236 : 168), (y === 1 ? 110 : 32), 255);
        } else if (x === 3 && y === 0) {
          putPx(TILE_TORCH, x, y, 255, 250, 170, 255);
        } else {
          putPx(TILE_TORCH, x, y, 0, 0, 0, 0);
        }

        // 13: Palo de antorcha 3D (opaco)
        n = hash2(x, y, 18);
        putPx(TILE_TORCH_STICK, x, y, 134 + n * 28, 92 + n * 20, 48 + n * 12, 255);

        // 14: Llama de antorcha 3D (opaca brillante)
        if (y <= 2) {
          putPx(TILE_TORCH_FLAME, x, y, 255, 244, 150, 255);
        } else if (y <= 5) {
          putPx(TILE_TORCH_FLAME, x, y, 255, 196, 58, 255);
        } else {
          putPx(TILE_TORCH_FLAME, x, y, 232, 112, 24, 255);
        }

        // 15: Piel para la mano en primera persona
        n = hash2(x, y, 19);
        putPx(TILE_SKIN, x, y, 196 + n * 22, 146 + n * 18, 110 + n * 14, 255);

        // 16: Manga verde-turquesa
        n = hash2(x, y, 20);
        var stripe = (y >= 6) ? -18 : 0;
        putPx(TILE_SLEEVE, x, y, 36 + stripe + n * 16, 138 + stripe + n * 24, 128 + stripe + n * 22, 255);
      }
    }

    ctx.putImageData(img, 0, 0);
    return c;
  }

  /* =========================================================================
   * 5. ACCESO AL MUNDO, RUIDO PERLIN 2D Y GENERACION DE ARBOLES/LAGOS
   * ========================================================================= */
  function worldIndex(x, y, z) {
    return (y * WORLD_D + z) * WORLD_W + x;
  }

  function inBounds(x, y, z) {
    return x >= 0 && x < WORLD_W && y >= 0 && y < WORLD_H && z >= 0 && z < WORLD_D;
  }

  function getBlock(x, y, z) {
    if (y < 0) return BLK_STONE;
    if (x < 0 || x >= WORLD_W || y >= WORLD_H || z < 0 || z >= WORLD_D) return BLK_AIR;
    return world[(y * WORLD_D + z) * WORLD_W + x];
  }

  function isSolid(id) {
    var d = BLOCK_DEFS[id];
    return d ? d.solid : false;
  }

  function isOpaque(id) {
    return id !== BLK_AIR && id !== BLK_WATER && id !== BLK_GLASS && id !== BLK_TORCH;
  }

  function blockKey(x, y, z) {
    return x + "," + y + "," + z;
  }

  function clearAllChunks() {
    for (var i = 0; i < chunks.length; i++) {
      disposeChunk(chunks[i]);
    }
    chunks = [];
    for (var cz = 0; cz < CHUNKS_Z; cz++) {
      for (var cx = 0; cx < CHUNKS_X; cx++) {
        chunks.push({
          cx: cx,
          cz: cz,
          dirty: true,
          solidBuf: null, solidCount: 0,
          glassBuf: null, glassCount: 0,
          waterBuf: null, waterCount: 0
        });
      }
    }
  }

  function markChunkDirtyAt(wx, wz) {
    var cx = Math.floor(wx / CHUNK_SIZE);
    var cz = Math.floor(wz / CHUNK_SIZE);
    if (cx < 0 || cx >= CHUNKS_X || cz < 0 || cz >= CHUNKS_Z) return;
    chunks[cz * CHUNKS_X + cx].dirty = true;
    var lx = wx - cx * CHUNK_SIZE;
    var lz = wz - cz * CHUNK_SIZE;
    if (lx === 0 && cx > 0) chunks[cz * CHUNKS_X + (cx - 1)].dirty = true;
    if (lx === CHUNK_SIZE - 1 && cx < CHUNKS_X - 1) chunks[cz * CHUNKS_X + (cx + 1)].dirty = true;
    // La oclusión ambiental también cruza las esquinas de los chunks.
    if ((lx===0 || lx===CHUNK_SIZE-1) && (lz===0 || lz===CHUNK_SIZE-1)) {
      var nx=cx+(lx===0 ? -1 : 1), nz=cz+(lz===0 ? -1 : 1);
      if (nx>=0 && nz>=0 && nx<CHUNKS_X && nz<CHUNKS_Z) chunks[nz*CHUNKS_X+nx].dirty=true;
    }
    if (lz === 0 && cz > 0) chunks[(cz - 1) * CHUNKS_X + cx].dirty = true;
    if (lz === CHUNK_SIZE - 1 && cz < CHUNKS_Z - 1) chunks[(cz + 1) * CHUNKS_X + cx].dirty = true;
  }

  function markTorchAreaDirty(wx, wz) {
    var minCx = Math.max(0, Math.floor((wx - TORCH_RADIUS) / CHUNK_SIZE));
    var maxCx = Math.min(CHUNKS_X - 1, Math.floor((wx + TORCH_RADIUS) / CHUNK_SIZE));
    var minCz = Math.max(0, Math.floor((wz - TORCH_RADIUS) / CHUNK_SIZE));
    var maxCz = Math.min(CHUNKS_Z - 1, Math.floor((wz + TORCH_RADIUS) / CHUNK_SIZE));
    for (var cz = minCz; cz <= maxCz; cz++) {
      for (var cx = minCx; cx <= maxCx; cx++) {
        chunks[cz * CHUNKS_X + cx].dirty = true;
      }
    }
  }

  function setBlock(x, y, z, id, record) {
    if (!inBounds(x, y, z)) return;
    var idx = worldIndex(x, y, z);
    var prev = world[idx];
    if (prev === id) return;
    world[idx] = id;

    var key = blockKey(x, y, z);
    if (record) { modifiedBlocks[key] = id; edits++; }

    var torchChanged = false;
    if (prev === BLK_TORCH) {
      delete torches[key];
      torchChanged = true;
    }
    if (id === BLK_TORCH) {
      torches[key] = [x, y, z];
      torchChanged = true;
    }

    if (torchChanged) markTorchAreaDirty(x, z);
    else markChunkDirtyAt(x, z);
  }

  // Ruido Perlin 2D determinista
  var perm = new Uint8Array(512);
  var gradX = [1, -1, 1, -1, 1, -1, 0, 0];
  var gradZ = [1, 1, -1, -1, 0, 0, 1, -1];

  function seededRand(state) {
    var s = (state * 1664525 + 1013904223) | 0;
    return s;
  }

  function initPerlin(seed) {
    var p = [];
    var i, j, tmp;
    for (i = 0; i < 256; i++) p[i] = i;
    var s = seed | 0;
    for (i = 255; i > 0; i--) {
      s = seededRand(s);
      j = (s >>> 0) % (i + 1);
      tmp = p[i];
      p[i] = p[j];
      p[j] = tmp;
    }
    for (i = 0; i < 512; i++) perm[i] = p[i & 255];
  }

  function fade(t) {
    return t * t * t * (t * (t * 6 - 15) + 10);
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function grad2(hash, x, z) {
    var h = hash & 7;
    return gradX[h] * x + gradZ[h] * z;
  }

  function perlin2D(x, z) {
    var xi = Math.floor(x) & 255;
    var zi = Math.floor(z) & 255;
    var xf = x - Math.floor(x);
    var zf = z - Math.floor(z);
    var u = fade(xf);
    var v = fade(zf);

    var aa = perm[perm[xi] + zi];
    var ab = perm[perm[xi] + zi + 1];
    var ba = perm[perm[xi + 1] + zi];
    var bb = perm[perm[xi + 1] + zi + 1];

    var x1 = lerp(grad2(aa, xf, zf), grad2(ba, xf - 1, zf), u);
    var x2 = lerp(grad2(ab, xf, zf - 1), grad2(bb, xf - 1, zf - 1), u);
    return lerp(x1, x2, v);
  }

  function fbm(x, z) {
    var total = 0;
    var amp = 1.0;
    var freq = 1.0;
    var norm = 0;
    for (var i = 0; i < 4; i++) {
      total += perlin2D(x * freq, z * freq) * amp;
      norm += amp;
      amp *= 0.48;
      freq *= 2.04;
    }
    return total / norm;
  }

  function placeTree(tx, baseY, tz, h) {
    var y, dx, dz, r;
    if (baseY + h + 2 >= WORLD_H) return;
    // Tronco
    for (y = 0; y < h; y++) {
      world[worldIndex(tx, baseY + y, tz)] = BLK_WOOD;
    }
    // Copa frondosa
    for (y = h - 2; y <= h + 1; y++) {
      r = (y === h + 1) ? 1 : 2;
      for (dz = -r; dz <= r; dz++) {
        for (dx = -r; dx <= r; dx++) {
          if (Math.abs(dx) === r && Math.abs(dz) === r && (y === h || y === h + 1 || hash2(tx + dx, tz + dz, worldSeed + y, true) > 0.45)) {
            continue;
          }
          var lx = tx + dx;
          var ly = baseY + y;
          var lz = tz + dz;
          if (inBounds(lx, ly, lz) && world[worldIndex(lx, ly, lz)] === BLK_AIR) {
            world[worldIndex(lx, ly, lz)] = BLK_LEAVES;
          }
        }
      }
    }
  }

  function findSurfaceY(x, z) {
    for (var y = WORLD_H - 1; y >= 1; y--) {
      var id = getBlock(x, y, z);
      if (id !== BLK_AIR && id !== BLK_WATER && id !== BLK_TORCH) return y;
    }
    return WATER_LEVEL;
  }

  function resetPlayerToSpawn() {
    var sx = 64;
    var sz = 64;
    var bestX = sx;
    var bestZ = sz;
    var found = false;

    // Buscar terreno seco cerca del centro
    for (var r = 0; r < 24 && !found; r++) {
      for (var dz = -r; dz <= r && !found; dz++) {
        for (var dx = -r; dx <= r && !found; dx++) {
          var tx = sx + dx;
          var tz = sz + dz;
          if (tx < 8 || tx >= WORLD_W - 8 || tz < 8 || tz >= WORLD_D - 8) continue;
          var sy = findSurfaceY(tx, tz);
          if (sy >= WATER_LEVEL + 1 && getBlock(tx, sy, tz) === BLK_GRASS) {
            bestX = tx;
            bestZ = tz;
            found = true;
          }
        }
      }
    }

    var groundY = findSurfaceY(bestX, bestZ);
    player.x = bestX + 0.5;
    player.y = Math.max(WATER_LEVEL + 1, groundY + 1) + 0.05;
    player.z = bestZ + 0.5;
    player.vx = 0;
    player.vy = 0;
    player.vz = 0;
    player.yaw = 0;
    player.pitch = -0.14;
    player.onGround = false;
    player.inWater = false;
    player.headInWater = false;
    player.crouching = false;
    player.eyeCurrent = STAND_EYE;
    player.crouchToggle = false;
    player.oxygen = 10.0;
    return { x: bestX, y: Math.max(WATER_LEVEL + 1, groundY + 1), z: bestZ };
  }

  // Las partidas anteriores a 1.1.1 carecían de árboles. Al migrarlas,
  // reservar espacio para las construcciones y para la posición del jugador.
  // Solo persistir las coordenadas de los árboles omitidos, no la máscara.
  var treeGaps = {};
  function protectedColumns(saved) {
    if (!saved || saved.treeGaps) return null;
    var mask = new Uint8Array(WORLD_W * WORLD_D);
    function reserve(x,z) {
      for (var dz=-3; dz<=3; dz++) {
        for (var dx=-3; dx<=3; dx++) {
          if (inBounds(x+dx,0,z+dz)) mask[(z+dz)*WORLD_W+x+dx]=1;
        }
      }
    }
    reserve(Math.floor(saved.p[0]), Math.floor(saved.p[2]));
    var changes=saved.m || {};
    for (var key in changes) {
      if (!Object.prototype.hasOwnProperty.call(changes,key)) continue;
      var parts=key.split(",");
      if (parts.length===3) reserve(parseInt(parts[0],10),parseInt(parts[2],10));
    }
    return mask;
  }

  function generateWorld(seed, saved) {
    cpuTitleReady=false;
    worldSeed = seed | 0;
    initPerlin(worldSeed);
    modifiedBlocks = {};
    torches = {};

    // Limpiar array (0.5 MB)
    for (var i = 0; i < world.length; i++) world[i] = BLK_AIR;

    var heights = new Uint8Array(WORLD_W * WORLD_D);
    var x, y, z, hVal, h;

    for (z = 0; z < WORLD_D; z++) {
      for (x = 0; x < WORLD_W; x++) {
        hVal = fbm(x * 0.032 + 13.7, z * 0.032 + 9.2);
        h = Math.floor(13 + hVal * 11);
        // Anadir pequeñas depresiones para lagos naturales
        var lake = perlin2D(x * 0.022 + 41.3, z * 0.022 - 17.5);
        if (lake < -0.28) h -= 4;
        if (h < 4) h = 4;
        if (h > 25) h = 25;
        heights[z * WORLD_W + x] = h;

        for (y = 0; y <= h; y++) {
          var id = BLK_STONE;
          if (y === 0) id = BLK_STONE;
          else if (y === h) {
            id = (h <= WATER_LEVEL + 1) ? BLK_SAND : BLK_GRASS;
          } else if (y >= h - 3) {
            id = (h <= WATER_LEVEL + 1) ? BLK_SAND : BLK_DIRT;
          }
          world[worldIndex(x, y, z)] = id;
        }

        // Rellenar agua estatica hasta WATER_LEVEL
        if (h < WATER_LEVEL) {
          for (y = h + 1; y <= WATER_LEVEL; y++) {
            world[worldIndex(x, y, z)] = BLK_WATER;
          }
        }
      }
    }

    var sp = resetPlayerToSpawn();

    // Colocar 2 antorchas de bienvenida cerca del inicio para mostrar la iluminacion por vertice
    var offsets = [[2, -2], [-2, -2]];
    for (var t = 0; t < offsets.length; t++) {
      var ax = sp.x + offsets[t][0];
      var az = sp.z + offsets[t][1];
      if (inBounds(ax, 1, az)) {
        var ay = findSurfaceY(ax, az) + 1;
        if (ay > WATER_LEVEL && ay < WORLD_H - 1 && getBlock(ax, ay, az) === BLK_AIR && isSolid(getBlock(ax, ay - 1, az))) {
          world[worldIndex(ax, ay, az)] = BLK_TORCH;
          torches[blockKey(ax, ay, az)] = [ax, ay, az];
        }
      }
    }

    // Conservar el punto de inicio y las antorchas de la semilla original.
    treeGaps = (saved && saved.treeGaps && typeof saved.treeGaps==="object") ? saved.treeGaps : {};
    var reserved = protectedColumns(saved);
    for (z = 4; z < WORLD_D - 4; z += 4) {
      for (x = 4; x < WORLD_W - 4; x += 4) {
        var r = hash2(x, z, worldSeed + 77, true);
        if (r > 0.68) {
          var ox = Math.floor(hash2(x, z, worldSeed + 88, true) * 3) - 1;
          var oz = Math.floor(hash2(x, z, worldSeed + 99, true) * 3) - 1;
          var tx = x + ox;
          var tz = z + oz;
          if (Math.abs(tx-sp.x)<=3 && Math.abs(tz-sp.z)<=3) continue;
          var column = tz * WORLD_W + tx;
          if (reserved && reserved[column]) treeGaps[column]=1;
          if (treeGaps[column]) continue;
          var th = heights[column];
          if (th > WATER_LEVEL + 1 && getBlock(tx, th, tz) === BLK_GRASS && getBlock(tx, th + 1, tz) === BLK_AIR) {
            var treeH = 4 + (hash2(tx, tz, worldSeed + 111, true) > 0.5 ? 1 : 0);
            placeTree(tx, th + 1, tz, treeH);
          }
        }
      }
    }

    clearAllChunks();
    if (elSeedLabel) elSeedLabel.textContent = tr("seed") + worldSeed;
  }

  /* =========================================================================
   * 6. MATEMATICAS MAT4 (COLUMNA MAYOR, ES5 PURO)
   * ========================================================================= */
  function mat4Identity(out) {
    out[0] = 1; out[1] = 0; out[2] = 0; out[3] = 0;
    out[4] = 0; out[5] = 1; out[6] = 0; out[7] = 0;
    out[8] = 0; out[9] = 0; out[10] = 1; out[11] = 0;
    out[12] = 0; out[13] = 0; out[14] = 0; out[15] = 1;
    return out;
  }

  function mat4Perspective(out, fovYRad, aspect, near, far) {
    var f = 1.0 / Math.tan(fovYRad * 0.5);
    var nf = 1.0 / (near - far);
    out[0] = f / aspect; out[1] = 0; out[2] = 0; out[3] = 0;
    out[4] = 0; out[5] = f; out[6] = 0; out[7] = 0;
    out[8] = 0; out[9] = 0; out[10] = (far + near) * nf; out[11] = -1;
    out[12] = 0; out[13] = 0; out[14] = (2 * far * near) * nf; out[15] = 0;
    return out;
  }

  function mat4Multiply(out, a, b) {
    var a00 = a[0], a01 = a[1], a02 = a[2], a03 = a[3];
    var a10 = a[4], a11 = a[5], a12 = a[6], a13 = a[7];
    var a20 = a[8], a21 = a[9], a22 = a[10], a23 = a[11];
    var a30 = a[12], a31 = a[13], a32 = a[14], a33 = a[15];
    var b0, b1, b2, b3;

    b0 = b[0]; b1 = b[1]; b2 = b[2]; b3 = b[3];
    out[0] = b0 * a00 + b1 * a10 + b2 * a20 + b3 * a30;
    out[1] = b0 * a01 + b1 * a11 + b2 * a21 + b3 * a31;
    out[2] = b0 * a02 + b1 * a12 + b2 * a22 + b3 * a32;
    out[3] = b0 * a03 + b1 * a13 + b2 * a23 + b3 * a33;

    b0 = b[4]; b1 = b[5]; b2 = b[6]; b3 = b[7];
    out[4] = b0 * a00 + b1 * a10 + b2 * a20 + b3 * a30;
    out[5] = b0 * a01 + b1 * a11 + b2 * a21 + b3 * a31;
    out[6] = b0 * a02 + b1 * a12 + b2 * a22 + b3 * a32;
    out[7] = b0 * a03 + b1 * a13 + b2 * a23 + b3 * a33;

    b0 = b[8]; b1 = b[9]; b2 = b[10]; b3 = b[11];
    out[8] = b0 * a00 + b1 * a10 + b2 * a20 + b3 * a30;
    out[9] = b0 * a01 + b1 * a11 + b2 * a21 + b3 * a31;
    out[10] = b0 * a02 + b1 * a12 + b2 * a22 + b3 * a32;
    out[11] = b0 * a03 + b1 * a13 + b2 * a23 + b3 * a33;

    b0 = b[12]; b1 = b[13]; b2 = b[14]; b3 = b[15];
    out[12] = b0 * a00 + b1 * a10 + b2 * a20 + b3 * a30;
    out[13] = b0 * a01 + b1 * a11 + b2 * a21 + b3 * a31;
    out[14] = b0 * a02 + b1 * a12 + b2 * a22 + b3 * a32;
    out[15] = b0 * a03 + b1 * a13 + b2 * a23 + b3 * a33;
    return out;
  }

  function mat4Translate(out, x, y, z) {
    out[12] = out[0] * x + out[4] * y + out[8] * z + out[12];
    out[13] = out[1] * x + out[5] * y + out[9] * z + out[13];
    out[14] = out[2] * x + out[6] * y + out[10] * z + out[14];
    out[15] = out[3] * x + out[7] * y + out[11] * z + out[15];
    return out;
  }

  function mat4RotateX(out, rad) {
    var s = Math.sin(rad), c = Math.cos(rad);
    var a10 = out[4], a11 = out[5], a12 = out[6], a13 = out[7];
    var a20 = out[8], a21 = out[9], a22 = out[10], a23 = out[11];
    out[4] = a10 * c + a20 * s;
    out[5] = a11 * c + a21 * s;
    out[6] = a12 * c + a22 * s;
    out[7] = a13 * c + a23 * s;
    out[8] = a20 * c - a10 * s;
    out[9] = a21 * c - a11 * s;
    out[10] = a22 * c - a12 * s;
    out[11] = a23 * c - a13 * s;
    return out;
  }

  function mat4RotateY(out, rad) {
    var s = Math.sin(rad), c = Math.cos(rad);
    var a00 = out[0], a01 = out[1], a02 = out[2], a03 = out[3];
    var a20 = out[8], a21 = out[9], a22 = out[10], a23 = out[11];
    out[0] = a00 * c - a20 * s;
    out[1] = a01 * c - a21 * s;
    out[2] = a02 * c - a22 * s;
    out[3] = a03 * c - a23 * s;
    out[8] = a00 * s + a20 * c;
    out[9] = a01 * s + a21 * c;
    out[10] = a02 * s + a22 * c;
    out[11] = a03 * s + a23 * c;
    return out;
  }

  function mat4RotateZ(out, rad) {
    var s = Math.sin(rad), c = Math.cos(rad);
    var a00 = out[0], a01 = out[1], a02 = out[2], a03 = out[3];
    var a10 = out[4], a11 = out[5], a12 = out[6], a13 = out[7];
    out[0] = a00 * c + a10 * s;
    out[1] = a01 * c + a11 * s;
    out[2] = a02 * c + a12 * s;
    out[3] = a03 * c + a13 * s;
    out[4] = a10 * c - a00 * s;
    out[5] = a11 * c - a01 * s;
    out[6] = a12 * c - a02 * s;
    out[7] = a13 * c - a03 * s;
    return out;
  }

  function mat4LookAt(out, ex, ey, ez, cx, cy, cz, ux, uy, uz) {
    var zx = ex - cx, zy = ey - cy, zz = ez - cz;
    var len = Math.sqrt(zx * zx + zy * zy + zz * zz);
    if (len < 0.00001) { zz = 1; len = 1; }
    zx /= len; zy /= len; zz /= len;

    var xx = uy * zz - uz * zy;
    var xy = uz * zx - ux * zz;
    var xz = ux * zy - uy * zx;
    len = Math.sqrt(xx * xx + xy * xy + xz * xz);
    if (len < 0.00001) { xx = 1; xy = 0; xz = 0; }
    else { xx /= len; xy /= len; xz /= len; }

    var yx = zy * xz - zz * xy;
    var yy = zz * xx - zx * xz;
    var yz = zx * xy - zy * xx;

    out[0] = xx; out[1] = yx; out[2] = zx; out[3] = 0;
    out[4] = xy; out[5] = yy; out[6] = zy; out[7] = 0;
    out[8] = xz; out[9] = yz; out[10] = zz; out[11] = 0;
    out[12] = -(xx * ex + xy * ey + xz * ez);
    out[13] = -(yx * ex + yy * ey + yz * ez);
    out[14] = -(zx * ex + zy * ey + zz * ez);
    out[15] = 1;
    return out;
  }

  /* =========================================================================
   * 7. MOTOR WEBGL 1.0, SHADERS, CHUNKS, MANO 3D Y CONTORNO
   * ========================================================================= */
  var gl = null;
  var chunks = [];
  var worldProg = null;
  var lineProg = null;
  var atlasTex = null;
  var outlineBuf = null;
  var handBuf = null;
  var handVertCount = 0;
  var lastHandBlock = -1;

  // Ubicaciones de atributos/uniforms
  var wLoc = {};
  var lLoc = {};

  var projMat = new Float32Array(16);
  var viewMat = new Float32Array(16);
  var mvpMat = new Float32Array(16);
  var handProjMat = new Float32Array(16);
  var handModelMat = new Float32Array(16);
  var handMvpMat = new Float32Array(16);

  var VS_WORLD = [
    "attribute vec3 aPos;",
    "attribute vec2 aUv;",
    "attribute float aShade;",
    "attribute float aTorch;",
    "uniform mat4 uMVP;",
    "uniform vec3 uCamPos;",
    "uniform float uFogStart;",
    "uniform float uFogEnd;",
    "uniform float uAmbient;",
    "varying vec2 vUv;",
    "varying float vFog;",
    "varying vec3 vLight;",
    "void main(void) {",
    "  gl_Position = uMVP * vec4(aPos, 1.0);",
    "  vUv = aUv;",
    "  float d = length(aPos - uCamPos);",
    "  vFog = clamp((d - uFogStart) / max(0.001, (uFogEnd - uFogStart)), 0.0, 1.0);",
    "  float base = aShade * uAmbient;",
    "  vec3 warm = vec3(1.0, 0.72, 0.34) * (aTorch * 0.96);",
    "  vLight = min(vec3(1.12, 1.08, 1.02), vec3(base, base, base) + warm);",
    "}"
  ].join("\n");

  var FS_WORLD = [
    "precision mediump float;",
    "uniform sampler2D uTex;",
    "uniform vec3 uFogColor;",
    "varying vec2 vUv;",
    "varying float vFog;",
    "varying vec3 vLight;",
    "void main(void) {",
    "  vec4 tex = texture2D(uTex, vUv);",
    "  vec3 col = tex.rgb * vLight;",
    "  col = mix(col, uFogColor, vFog);",
    "  gl_FragColor = vec4(col, tex.a);",
    "}"
  ].join("\n");

  var VS_LINE = [
    "attribute vec3 aPos;",
    "uniform mat4 uMVP;",
    "void main(void) {",
    "  gl_Position = uMVP * vec4(aPos, 1.0);",
    "}"
  ].join("\n");

  var FS_LINE = [
    "precision mediump float;",
    "uniform vec4 uColor;",
    "void main(void) {",
    "  gl_FragColor = uColor;",
    "}"
  ].join("\n");

  function compileShader(type, src) {
    var s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
      var err = gl.getShaderInfoLog(s);
      gl.deleteShader(s);
      throw new Error("Shader error: " + err);
    }
    return s;
  }

  function createProgram(vsSrc, fsSrc) {
    var vs = compileShader(gl.VERTEX_SHADER, vsSrc);
    var fs = compileShader(gl.FRAGMENT_SHADER, fsSrc);
    var p = gl.createProgram();
    gl.attachShader(p, vs);
    gl.attachShader(p, fs);
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
      var err = gl.getProgramInfoLog(p);
      gl.deleteProgram(p);
      throw new Error("Program link error: " + err);
    }
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    return p;
  }

  function initWebGL() {
    var opts = { antialias: false, alpha: false, depth: true, preserveDrawingBuffer: false };
    gl = canvas.getContext("webgl", opts) ||
         canvas.getContext("experimental-webgl", opts) ||
         canvas.getContext("webgl") ||
         canvas.getContext("experimental-webgl");

    if (!gl) {
      throw new Error("WebGL unavailable");
    }

    worldProg = createProgram(VS_WORLD, FS_WORLD);
    wLoc.aPos = gl.getAttribLocation(worldProg, "aPos");
    wLoc.aUv = gl.getAttribLocation(worldProg, "aUv");
    wLoc.aShade = gl.getAttribLocation(worldProg, "aShade");
    wLoc.aTorch = gl.getAttribLocation(worldProg, "aTorch");
    wLoc.uMVP = gl.getUniformLocation(worldProg, "uMVP");
    wLoc.uCamPos = gl.getUniformLocation(worldProg, "uCamPos");
    wLoc.uFogStart = gl.getUniformLocation(worldProg, "uFogStart");
    wLoc.uFogEnd = gl.getUniformLocation(worldProg, "uFogEnd");
    wLoc.uAmbient = gl.getUniformLocation(worldProg, "uAmbient");
    wLoc.uFogColor = gl.getUniformLocation(worldProg, "uFogColor");
    wLoc.uTex = gl.getUniformLocation(worldProg, "uTex");

    lineProg = createProgram(VS_LINE, FS_LINE);
    lLoc.aPos = gl.getAttribLocation(lineProg, "aPos");
    lLoc.uMVP = gl.getUniformLocation(lineProg, "uMVP");
    lLoc.uColor = gl.getUniformLocation(lineProg, "uColor");


    atlasTex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, atlasTex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, atlasCanvas);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

    outlineBuf = gl.createBuffer();
    var boxVerts = new Float32Array([
      0,0,0, 1,0,0,  1,0,0, 1,0,1,  1,0,1, 0,0,1,  0,0,1, 0,0,0,
      0,1,0, 1,1,0,  1,1,0, 1,1,1,  1,1,1, 0,1,1,  0,1,1, 0,1,0,
      0,0,0, 0,1,0,  1,0,0, 1,1,0,  1,0,1, 1,1,1,  0,0,1, 0,1,1
    ]);
    gl.bindBuffer(gl.ARRAY_BUFFER, outlineBuf);
    gl.bufferData(gl.ARRAY_BUFFER, boxVerts, gl.STATIC_DRAW);

    handBuf = gl.createBuffer();

    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.CULL_FACE);
    gl.cullFace(gl.BACK);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
  }

  function resizeCanvas() {
    if (cpuCanvas) {
      canvas.width = canvas.height = 1;
      var ratio = 128 / Math.max(window.innerWidth, window.innerHeight, 1);
      cpuCanvas.width = Math.max(1, Math.round(window.innerWidth*ratio));
      cpuCanvas.height = Math.max(1, Math.round(window.innerHeight*ratio));
      cpuTitleReady=false;
      pixels = cpuCtx.createImageData(cpuCanvas.width, cpuCanvas.height);
      return;
    }
    var dpr = window.devicePixelRatio || 1;
    // Limitar DPR a 1.5 para ahorrar fill-rate en GPUs moviles de KaiOS
    if (dpr > 1.5) dpr = 1.5;
    var w = Math.max(1, Math.floor((window.innerWidth || 240) * dpr));
    var h = Math.max(1, Math.floor((window.innerHeight || 320) * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    if (gl) gl.viewport(0, 0, w, h);
  }

  function disposeChunk(ch) {
    if (!gl) return;
    if (ch.solidBuf) { gl.deleteBuffer(ch.solidBuf); ch.solidBuf = null; ch.solidCount = 0; }
    if (ch.glassBuf) { gl.deleteBuffer(ch.glassBuf); ch.glassBuf = null; ch.glassCount = 0; }
    if (ch.waterBuf) { gl.deleteBuffer(ch.waterBuf); ch.waterBuf = null; ch.waterCount = 0; }
  }

  // Calcular coordenadas UV de un tile 8x8 con margen interno anti-bleeding
  var tileCache = [];
  function getTileUV(tileIdx) {
    if (tileCache[tileIdx]) return tileCache[tileIdx];
    var col = tileIdx % ATLAS_COLS;
    var row = Math.floor(tileIdx / ATLAS_COLS);
    var epsU = 0.08 / ATLAS_W;
    var epsV = 0.08 / ATLAS_H;
    var u0 = col / ATLAS_COLS + epsU;
    var v0 = row / ATLAS_ROWS + epsV;
    var u1 = (col + 1) / ATLAS_COLS - epsU;
    var v1 = (row + 1) / ATLAS_ROWS - epsV;
    return tileCache[tileIdx] = [u0, v0, u1, v1];
  }

  function pushVert(arr, x, y, z, u, v, shade, torch) {
    arr.push(x, y, z, u, v, shade, torch);
  }

  function pushQuad(arr, v0, v1, v2, v3, uv, s0, s1, s2, s3, t0, t1, t2, t3) {
    // Flip diagonal para evitar artefactos de interpolacion AO
    if (s0 + s2 < s1 + s3) {
      pushVert(arr, v1[0], v1[1], v1[2], uv[0], uv[3], s1, t1);
      pushVert(arr, v2[0], v2[1], v2[2], uv[2], uv[3], s2, t2);
      pushVert(arr, v3[0], v3[1], v3[2], uv[2], uv[1], s3, t3);

      pushVert(arr, v1[0], v1[1], v1[2], uv[0], uv[3], s1, t1);
      pushVert(arr, v3[0], v3[1], v3[2], uv[2], uv[1], s3, t3);
      pushVert(arr, v0[0], v0[1], v0[2], uv[0], uv[1], s0, t0);
    } else {
      pushVert(arr, v0[0], v0[1], v0[2], uv[0], uv[1], s0, t0);
      pushVert(arr, v1[0], v1[1], v1[2], uv[0], uv[3], s1, t1);
      pushVert(arr, v2[0], v2[1], v2[2], uv[2], uv[3], s2, t2);

      pushVert(arr, v0[0], v0[1], v0[2], uv[0], uv[1], s0, t0);
      pushVert(arr, v2[0], v2[1], v2[2], uv[2], uv[3], s2, t2);
      pushVert(arr, v3[0], v3[1], v3[2], uv[2], uv[1], s3, t3);
    }
  }

  function vertexAO(side1, side2, corner) {
    if (side1 && side2) return 0.56;
    var occ = (side1 ? 1 : 0) + (side2 ? 1 : 0) + (corner ? 1 : 0);
    if (occ === 0) return 1.0;
    if (occ === 1) return 0.84;
    if (occ === 2) return 0.70;
    return 0.56;
  }

  function collectNearbyTorches(minX, maxX, minZ, maxZ) {
    var list = [];
    for (var k in torches) {
      if (!torches.hasOwnProperty(k)) continue;
      var t = torches[k];
      if (t[0] >= minX - TORCH_RADIUS && t[0] <= maxX + TORCH_RADIUS &&
          t[2] >= minZ - TORCH_RADIUS && t[2] <= maxZ + TORCH_RADIUS) {
        list.push(t[0] + 0.5, t[1] + 0.6, t[2] + 0.5);
      }
    }
    return list;
  }

  function sampleTorch(list, wx, wy, wz) {
    var len = list.length;
    if (len === 0) return 0.0;
    var best = 0.0;
    for (var i = 0; i < len; i += 3) {
      var dx = wx - list[i];
      var dy = wy - list[i + 1];
      var dz = wz - list[i + 2];
      var d = Math.abs(dx) + Math.abs(dy) + Math.abs(dz);
      if (d < TORCH_RADIUS) {
        var val = 1.0 - (d / TORCH_RADIUS);
        val = val * val * 0.35 + val * 0.65;
        if (val > best) best = val;
      }
    }
    return best;
  }

  function samplePlayerTorch(wx, wy, wz) {
    var best = 0.0;
    for (var k in torches) {
      if (!torches.hasOwnProperty(k)) continue;
      var t = torches[k];
      var d = Math.abs(wx - (t[0] + 0.5)) + Math.abs(wy - (t[1] + 0.6)) + Math.abs(wz - (t[2] + 0.5));
      if (d < TORCH_RADIUS) {
        var val = 1.0 - (d / TORCH_RADIUS);
        if (val > best) best = val;
      }
    }
    return best;
  }

  function pushBox(arr, x0, y0, z0, x1, y1, z1, tileTop, tileBot, tileSide, tLight) {
    var uvT = getTileUV(tileTop);
    var uvB = getTileUV(tileBot);
    var uvS = getTileUV(tileSide);
    // +Y
    pushQuad(arr, [x0,y1,z0], [x0,y1,z1], [x1,y1,z1], [x1,y1,z0], uvT, 1.0,1.0,1.0,1.0, tLight,tLight,tLight,tLight);
    // -Y
    pushQuad(arr, [x0,y0,z1], [x0,y0,z0], [x1,y0,z0], [x1,y0,z1], uvB, 0.64,0.64,0.64,0.64, tLight,tLight,tLight,tLight);
    // -Z
    pushQuad(arr, [x1,y1,z0], [x1,y0,z0], [x0,y0,z0], [x0,y1,z0], uvS, 0.86,0.86,0.86,0.86, tLight,tLight,tLight,tLight);
    // +Z
    pushQuad(arr, [x0,y1,z1], [x0,y0,z1], [x1,y0,z1], [x1,y1,z1], uvS, 0.86,0.86,0.86,0.86, tLight,tLight,tLight,tLight);
    // -X
    pushQuad(arr, [x0,y1,z0], [x0,y0,z0], [x0,y0,z1], [x0,y1,z1], uvS, 0.76,0.76,0.76,0.76, tLight,tLight,tLight,tLight);
    // +X
    pushQuad(arr, [x1,y1,z1], [x1,y0,z1], [x1,y0,z0], [x1,y1,z0], uvS, 0.76,0.76,0.76,0.76, tLight,tLight,tLight,tLight);
  }

  // Reutilizar la memoria de escritura entre reconstrucciones.
  var meshPool = [];
  function Mesh(size) {
    this.data = new Float32Array(size);
    this.length = 0;
  }
  Mesh.prototype.push = function(x,y,z,u,v,shade,torch) {
    var n=this.length;
    if (n+7 > this.data.length) {
      var bigger = new Float32Array(this.data.length*2);
      bigger.set(this.data);
      this.data=bigger;
    }
    var a=this.data;
    a[n++]=x; a[n++]=y; a[n++]=z; a[n++]=u; a[n++]=v;
    a[n++]=shade; a[n++]=torch;
    this.length=n;
  };

  function rebuildChunk(ch) {
    if (!meshPool.length) meshPool=[new Mesh(32768),new Mesh(256),new Mesh(1024)];
    var solidArr=meshPool[0], glassArr=meshPool[1], waterArr=meshPool[2];
    solidArr.length=glassArr.length=waterArr.length=0;

    var xStart = ch.cx * CHUNK_SIZE;
    var zStart = ch.cz * CHUNK_SIZE;
    var xEnd = xStart + CHUNK_SIZE;
    var zEnd = zStart + CHUNK_SIZE;

    var tList = collectNearbyTorches(xStart, xEnd, zStart, zEnd);
    var x, y, z, id, def, uv;
    var v0, v1, v2, v3, s0, s1, s2, s3, tl0, tl1, tl2, tl3;

    for (y = 0; y < WORLD_H; y++) {
      for (z = zStart; z < zEnd; z++) {
        for (x = xStart; x < xEnd; x++) {
          id = world[worldIndex(x, y, z)];
          if (id === BLK_AIR) continue;
          def = BLOCK_DEFS[id];
          if (!def) continue;

          // Caso especial: Antorcha 3D (palo opaco + llama brillante)
          if (id === BLK_TORCH) {
            pushBox(solidArr, x + 0.43, y, z + 0.43, x + 0.57, y + 0.50, z + 0.57, TILE_TORCH_STICK, TILE_TORCH_STICK, TILE_TORCH_STICK, 0.45);
            pushBox(solidArr, x + 0.41, y + 0.50, z + 0.41, x + 0.59, y + 0.68, z + 0.59, TILE_TORCH_FLAME, TILE_TORCH_FLAME, TILE_TORCH_FLAME, 1.0);
            continue;
          }

          // Caso especial: Agua estatica translucida (cara superior ligeramente baja)
          if (id === BLK_WATER) {
            var above = getBlock(x, y + 1, z);
            if (above !== BLK_WATER && !isOpaque(above)) {
              uv = getTileUV(TILE_WATER);
              var wyTop = y + WATER_TOP_OFFSET;
              tl0 = sampleTorch(tList, x, wyTop + 0.15, z);
              tl1 = sampleTorch(tList, x, wyTop + 0.15, z + 1);
              tl2 = sampleTorch(tList, x + 1, wyTop + 0.15, z + 1);
              tl3 = sampleTorch(tList, x + 1, wyTop + 0.15, z);
              pushQuad(waterArr,
                [x, wyTop, z], [x, wyTop, z + 1], [x + 1, wyTop, z + 1], [x + 1, wyTop, z],
                uv, 0.96, 0.96, 0.96, 0.96, tl0, tl1, tl2, tl3);
            }
            continue;
          }

          var isGlass = (id === BLK_GLASS);
          var dst = isGlass ? glassArr : solidArr;
          var uvTop = getTileUV(def.top);
          var uvBot = getTileUV(def.bottom);
          var uvSide = getTileUV(def.side);

          // +Y (arriba)
          var nTop = getBlock(x, y + 1, z);
          if (isGlass ? (nTop !== BLK_GLASS && !isOpaque(nTop)) : !isOpaque(nTop)) {
            if (isGlass) {
              s0 = s1 = s2 = s3 = 1.0;
            } else {
              s0 = vertexAO(isOpaque(getBlock(x-1,y+1,z)), isOpaque(getBlock(x,y+1,z-1)), isOpaque(getBlock(x-1,y+1,z-1)));
              s1 = vertexAO(isOpaque(getBlock(x-1,y+1,z)), isOpaque(getBlock(x,y+1,z+1)), isOpaque(getBlock(x-1,y+1,z+1)));
              s2 = vertexAO(isOpaque(getBlock(x+1,y+1,z)), isOpaque(getBlock(x,y+1,z+1)), isOpaque(getBlock(x+1,y+1,z+1)));
              s3 = vertexAO(isOpaque(getBlock(x+1,y+1,z)), isOpaque(getBlock(x,y+1,z-1)), isOpaque(getBlock(x+1,y+1,z-1)));
            }
            tl0 = sampleTorch(tList, x, y + 1.2, z);
            tl1 = sampleTorch(tList, x, y + 1.2, z + 1);
            tl2 = sampleTorch(tList, x + 1, y + 1.2, z + 1);
            tl3 = sampleTorch(tList, x + 1, y + 1.2, z);
            pushQuad(dst, [x,y+1,z], [x,y+1,z+1], [x+1,y+1,z+1], [x+1,y+1,z], uvTop, s0, s1, s2, s3, tl0, tl1, tl2, tl3);
          }

          // -Y (abajo)
          var nBot = getBlock(x, y - 1, z);
          if (isGlass ? (nBot !== BLK_GLASS && !isOpaque(nBot)) : !isOpaque(nBot)) {
            s0 = s1 = s2 = s3 = 0.62;
            tl0 = sampleTorch(tList, x, y - 0.2, z + 1);
            tl1 = sampleTorch(tList, x, y - 0.2, z);
            tl2 = sampleTorch(tList, x + 1, y - 0.2, z);
            tl3 = sampleTorch(tList, x + 1, y - 0.2, z + 1);
            pushQuad(dst, [x,y,z+1], [x,y,z], [x+1,y,z], [x+1,y,z+1], uvBot, s0, s1, s2, s3, tl0, tl1, tl2, tl3);
          }

          // -Z (norte)
          var nN = getBlock(x, y, z - 1);
          if (isGlass ? (nN !== BLK_GLASS && !isOpaque(nN)) : !isOpaque(nN)) {
            s0 = s1 = s2 = s3 = 0.86;
            if (!isGlass) {
              s0 *= vertexAO(isOpaque(getBlock(x+1,y,z-1)), isOpaque(getBlock(x,y+1,z-1)), isOpaque(getBlock(x+1,y+1,z-1)));
              s1 *= vertexAO(isOpaque(getBlock(x+1,y,z-1)), isOpaque(getBlock(x,y-1,z-1)), isOpaque(getBlock(x+1,y-1,z-1)));
              s2 *= vertexAO(isOpaque(getBlock(x-1,y,z-1)), isOpaque(getBlock(x,y-1,z-1)), isOpaque(getBlock(x-1,y-1,z-1)));
              s3 *= vertexAO(isOpaque(getBlock(x-1,y,z-1)), isOpaque(getBlock(x,y+1,z-1)), isOpaque(getBlock(x-1,y+1,z-1)));
            }
            tl0 = sampleTorch(tList, x + 1, y + 1, z - 0.25);
            tl1 = sampleTorch(tList, x + 1, y, z - 0.25);
            tl2 = sampleTorch(tList, x, y, z - 0.25);
            tl3 = sampleTorch(tList, x, y + 1, z - 0.25);
            pushQuad(dst, [x+1,y+1,z], [x+1,y,z], [x,y,z], [x,y+1,z], uvSide, s0, s1, s2, s3, tl0, tl1, tl2, tl3);
          }

          // +Z (sur)
          var nS = getBlock(x, y, z + 1);
          if (isGlass ? (nS !== BLK_GLASS && !isOpaque(nS)) : !isOpaque(nS)) {
            s0 = s1 = s2 = s3 = 0.86;
            if (!isGlass) {
              s0 *= vertexAO(isOpaque(getBlock(x-1,y,z+1)), isOpaque(getBlock(x,y+1,z+1)), isOpaque(getBlock(x-1,y+1,z+1)));
              s1 *= vertexAO(isOpaque(getBlock(x-1,y,z+1)), isOpaque(getBlock(x,y-1,z+1)), isOpaque(getBlock(x-1,y-1,z+1)));
              s2 *= vertexAO(isOpaque(getBlock(x+1,y,z+1)), isOpaque(getBlock(x,y-1,z+1)), isOpaque(getBlock(x+1,y-1,z+1)));
              s3 *= vertexAO(isOpaque(getBlock(x+1,y,z+1)), isOpaque(getBlock(x,y+1,z+1)), isOpaque(getBlock(x+1,y+1,z+1)));
            }
            tl0 = sampleTorch(tList, x, y + 1, z + 1.25);
            tl1 = sampleTorch(tList, x, y, z + 1.25);
            tl2 = sampleTorch(tList, x + 1, y, z + 1.25);
            tl3 = sampleTorch(tList, x + 1, y + 1, z + 1.25);
            pushQuad(dst, [x,y+1,z+1], [x,y,z+1], [x+1,y,z+1], [x+1,y+1,z+1], uvSide, s0, s1, s2, s3, tl0, tl1, tl2, tl3);
          }

          // -X (oeste)
          var nW = getBlock(x - 1, y, z);
          if (isGlass ? (nW !== BLK_GLASS && !isOpaque(nW)) : !isOpaque(nW)) {
            s0 = s1 = s2 = s3 = 0.76;
            if (!isGlass) {
              s0 *= vertexAO(isOpaque(getBlock(x-1,y,z-1)), isOpaque(getBlock(x-1,y+1,z)), isOpaque(getBlock(x-1,y+1,z-1)));
              s1 *= vertexAO(isOpaque(getBlock(x-1,y,z-1)), isOpaque(getBlock(x-1,y-1,z)), isOpaque(getBlock(x-1,y-1,z-1)));
              s2 *= vertexAO(isOpaque(getBlock(x-1,y,z+1)), isOpaque(getBlock(x-1,y-1,z)), isOpaque(getBlock(x-1,y-1,z+1)));
              s3 *= vertexAO(isOpaque(getBlock(x-1,y,z+1)), isOpaque(getBlock(x-1,y+1,z)), isOpaque(getBlock(x-1,y+1,z+1)));
            }
            tl0 = sampleTorch(tList, x - 0.25, y + 1, z);
            tl1 = sampleTorch(tList, x - 0.25, y, z);
            tl2 = sampleTorch(tList, x - 0.25, y, z + 1);
            tl3 = sampleTorch(tList, x - 0.25, y + 1, z + 1);
            pushQuad(dst, [x,y+1,z], [x,y,z], [x,y,z+1], [x,y+1,z+1], uvSide, s0, s1, s2, s3, tl0, tl1, tl2, tl3);
          }

          // +X (este)
          var nE = getBlock(x + 1, y, z);
          if (isGlass ? (nE !== BLK_GLASS && !isOpaque(nE)) : !isOpaque(nE)) {
            s0 = s1 = s2 = s3 = 0.76;
            if (!isGlass) {
              s0 *= vertexAO(isOpaque(getBlock(x+1,y,z+1)), isOpaque(getBlock(x+1,y+1,z)), isOpaque(getBlock(x+1,y+1,z+1)));
              s1 *= vertexAO(isOpaque(getBlock(x+1,y,z+1)), isOpaque(getBlock(x+1,y-1,z)), isOpaque(getBlock(x+1,y-1,z+1)));
              s2 *= vertexAO(isOpaque(getBlock(x+1,y,z-1)), isOpaque(getBlock(x+1,y-1,z)), isOpaque(getBlock(x+1,y-1,z-1)));
              s3 *= vertexAO(isOpaque(getBlock(x+1,y,z-1)), isOpaque(getBlock(x+1,y+1,z)), isOpaque(getBlock(x+1,y+1,z-1)));
            }
            tl0 = sampleTorch(tList, x + 1.25, y + 1, z + 1);
            tl1 = sampleTorch(tList, x + 1.25, y, z + 1);
            tl2 = sampleTorch(tList, x + 1.25, y, z);
            tl3 = sampleTorch(tList, x + 1.25, y + 1, z);
            pushQuad(dst, [x+1,y+1,z+1], [x+1,y,z+1], [x+1,y,z], [x+1,y+1,z], uvSide, s0, s1, s2, s3, tl0, tl1, tl2, tl3);
          }
        }
      }
    }

    uploadBuffer(ch, "solidBuf", "solidCount", solidArr);
    uploadBuffer(ch, "glassBuf", "glassCount", glassArr);
    uploadBuffer(ch, "waterBuf", "waterCount", waterArr);
    ch.dirty = false;
  }

  function uploadBuffer(ch, bufKey, countKey, arr) {
    if (arr.length === 0) {
      if (ch[bufKey]) {
        gl.deleteBuffer(ch[bufKey]);
        ch[bufKey] = null;
      }
      ch[countKey] = 0;
      return;
    }
    if (!ch[bufKey]) ch[bufKey] = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, ch[bufKey]);
    gl.bufferData(gl.ARRAY_BUFFER, arr.data.subarray(0,arr.length), gl.STATIC_DRAW);
    ch[countKey] = arr.length / 7;
  }

  function rebuildHandGeometry(blockId) {
    if (lastHandBlock === blockId && handVertCount > 0) return;
    lastHandBlock = blockId;
    var arr = [];

    // Antebrazo derecho (piel + manga)
    pushBox(arr, -0.09, -0.18, -0.20, 0.09, 0.14, -0.02, TILE_SKIN, TILE_SKIN, TILE_SKIN, 0.0);
    pushBox(arr, -0.10, -0.34, -0.21, 0.10, -0.14, -0.01, TILE_SLEEVE, TILE_SLEEVE, TILE_SLEEVE, 0.0);

    // Bloque o antorcha equipada en la mano
    var def = BLOCK_DEFS[blockId];
    if (def) {
      if (blockId === BLK_TORCH) {
        pushBox(arr, -0.03, 0.08, -0.18, 0.03, 0.30, -0.12, TILE_TORCH_STICK, TILE_TORCH_STICK, TILE_TORCH_STICK, 0.35);
        pushBox(arr, -0.04, 0.30, -0.19, 0.04, 0.38, -0.11, TILE_TORCH_FLAME, TILE_TORCH_FLAME, TILE_TORCH_FLAME, 1.0);
      } else {
        pushBox(arr, -0.14, 0.06, -0.30, 0.14, 0.34, -0.02, def.top, def.bottom, def.side, 0.0);
      }
    }

    gl.bindBuffer(gl.ARRAY_BUFFER, handBuf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(arr), gl.STATIC_DRAW);
    handVertCount = arr.length / 7;
  }

  /* =========================================================================
   * 8. JUGADOR, FISICA, AGUA NADABLE, AGACHARSE Y RAYCAST
   * ========================================================================= */
  var player = {
    x: 64.5, y: 18, z: 64.5,
    vx: 0, vy: 0, vz: 0,
    yaw: 0, pitch: -0.12,
    onGround: false,
    inWater: false,
    headInWater: false,
    crouching: false,
    crouchToggle: false,
    eyeCurrent: 1.62,
    oxygen: 10.0,
    walkPhase: 0,
    walkSpeed: 0,
    swingTime: 0,
    switchDip: 0
  };

  var PLAYER_RADIUS = 0.30;
  var STAND_HEIGHT = 1.80;
  var CROUCH_HEIGHT = 1.45;
  var STAND_EYE = 1.62;
  var CROUCH_EYE = 1.28;

  var held = {
    forward: false,
    backward: false,
    left: false,
    right: false,
    jump: false,
    down: false,
    crouchHold: false,
    turnLeft: false,
    turnRight: false,
    lookUp: false,
    lookDown: false
  };

  var targetHit = null;

  function aabbHitsSolid(px, py, pz, h) {
    var minX = Math.floor(px - PLAYER_RADIUS);
    var maxX = Math.floor(px + PLAYER_RADIUS);
    var minY = Math.floor(py);
    var maxY = Math.floor(py + h - 0.01);
    var minZ = Math.floor(pz - PLAYER_RADIUS);
    var maxZ = Math.floor(pz + PLAYER_RADIUS);
    for (var y = minY; y <= maxY; y++) {
      for (var z = minZ; z <= maxZ; z++) {
        for (var x = minX; x <= maxX; x++) {
          if (isSolid(getBlock(x, y, z))) return true;
        }
      }
    }
    return false;
  }

  function hasSupportAt(px, py, pz) {
    var minX = Math.floor(px - PLAYER_RADIUS * 0.9);
    var maxX = Math.floor(px + PLAYER_RADIUS * 0.9);
    var minZ = Math.floor(pz - PLAYER_RADIUS * 0.9);
    var maxZ = Math.floor(pz + PLAYER_RADIUS * 0.9);
    var fy = Math.floor(py - 0.08);
    for (var z = minZ; z <= maxZ; z++) {
      for (var x = minX; x <= maxX; x++) {
        if (isSolid(getBlock(x, fy, z))) return true;
      }
    }
    return false;
  }

  function isBodyInWater(px, py, pz) {
    var bFeet = getBlock(Math.floor(px), Math.floor(py + 0.08), Math.floor(pz));
    var bWaist = getBlock(Math.floor(px), Math.floor(py + 0.72), Math.floor(pz));
    if (bWaist === BLK_WATER) return true;
    if (bFeet === BLK_WATER) {
      var topY = Math.floor(py + 0.08) + WATER_TOP_OFFSET;
      return (py + 0.12) <= topY;
    }
    return false;
  }

  function getForwardVec() {
    var cp = Math.cos(player.pitch);
    return [
      -Math.sin(player.yaw) * cp,
      Math.sin(player.pitch),
      -Math.cos(player.yaw) * cp
    ];
  }

  function raycastBlock() {
    var eyeX = player.x;
    var eyeY = player.y + player.eyeCurrent;
    var eyeZ = player.z;
    var dir = getForwardVec();
    var dx = dir[0], dy = dir[1], dz = dir[2];
    var step = 0.06;
    var maxDist = 5.5;
    var prevX = Math.floor(eyeX);
    var prevY = Math.floor(eyeY);
    var prevZ = Math.floor(eyeZ);

    for (var t = 0.08; t <= maxDist; t += step) {
      var wx = eyeX + dx * t;
      var wy = eyeY + dy * t;
      var wz = eyeZ + dz * t;
      var bx = Math.floor(wx);
      var by = Math.floor(wy);
      var bz = Math.floor(wz);
      var id = getBlock(bx, by, bz);
      if (id !== BLK_AIR && id !== BLK_WATER) {
        return {
          x: bx, y: by, z: bz,
          px: prevX, py: prevY, pz: prevZ,
          id: id
        };
      }
      prevX = bx;
      prevY = by;
      prevZ = bz;
    }
    return null;
  }

  function updatePhysics(dt) {
    // Giro y cabeceo con teclado (T9 / QWERTY)
    var sensScale = (lookSensitivity === 0) ? 0.65 : ((lookSensitivity === 2) ? 1.45 : 1.0);
    var turnSpeed = 2.0 * sensScale;
    var pitchSpeed = 1.6 * sensScale;
    if (held.turnLeft) player.yaw += turnSpeed * dt;
    if (held.turnRight) player.yaw -= turnSpeed * dt;
    if (held.lookUp) player.pitch += pitchSpeed * dt;
    if (held.lookDown) player.pitch -= pitchSpeed * dt;
    if (player.pitch > 1.48) player.pitch = 1.48;
    if (player.pitch < -1.48) player.pitch = -1.48;

    var wasInWater = player.inWater;
    player.inWater = isBodyInWater(player.x, player.y, player.z);
    if (player.inWater && !wasInWater && player.vy < -3.0) {
      playTone(210, 90, 0.14, "sine", 0.08);
    }

    // Estado de agachado (en el agua down/Shift sirve para bucear)
    var wantCrouch = !player.inWater && (held.crouchHold || player.crouchToggle);
    if (wantCrouch) {
      player.crouching = true;
    } else if (player.crouching) {
      if (!aabbHitsSolid(player.x, player.y, player.z, STAND_HEIGHT)) {
        player.crouching = false;
      }
    }

    var targetEye = player.crouching ? CROUCH_EYE : STAND_EYE;
    player.eyeCurrent += (targetEye - player.eyeCurrent) * Math.min(1.0, dt * 14.0);
    var curHeight = player.crouching ? CROUCH_HEIGHT : STAND_HEIGHT;

    // Direccion horizontal de movimiento
    var moveF = (held.forward ? 1 : 0) - (held.backward ? 1 : 0);
    var moveR = (held.right ? 1 : 0) - (held.left ? 1 : 0);
    var fx = -Math.sin(player.yaw);
    var fz = -Math.cos(player.yaw);
    var rx = Math.cos(player.yaw);
    var rz = -Math.sin(player.yaw);

    var mx = fx * moveF + rx * moveR;
    var mz = fz * moveF + rz * moveR;
    var mLen = Math.sqrt(mx * mx + mz * mz);
    if (mLen > 0.001) {
      mx /= mLen;
      mz /= mLen;
    }

    var maxSpeed = player.inWater ? 3.2 : (player.crouching ? 2.1 : 4.5);
    player.vx = mx * maxSpeed;
    player.vz = mz * maxSpeed;

    // Resolucion horizontal X con proteccion de bordes al agacharse
    var nextX = player.x + player.vx * dt;
    var blockedHoriz = false;
    if (!aabbHitsSolid(nextX, player.y, player.z, curHeight)) {
      if (player.crouching && player.onGround && !hasSupportAt(nextX, player.y, player.z)) {
        player.vx = 0;
      } else {
        player.x = nextX;
      }
    } else {
      blockedHoriz = true;
      player.vx = 0;
    }

    // Resolucion horizontal Z con proteccion de bordes al agacharse
    var nextZ = player.z + player.vz * dt;
    if (!aabbHitsSolid(player.x, player.y, nextZ, curHeight)) {
      if (player.crouching && player.onGround && !hasSupportAt(player.x, player.y, nextZ)) {
        player.vz = 0;
      } else {
        player.z = nextZ;
      }
    } else {
      blockedHoriz = true;
      player.vz = 0;
    }

    // Fisica vertical (agua nadable con salida fluida vs gravedad en tierra)
    if (player.inWater) {
      if (held.jump) {
        // Si toca la orilla intentando salir, impulso extra estilo Minecraft
        player.vy = blockedHoriz ? 7.8 : 5.4;
      } else if (held.down || held.crouchHold) {
        player.vy = -3.6;
      } else {
        // Flotacion suave neutra
        player.vy -= 4.2 * dt;
        if (player.vy < -1.1) player.vy = -1.1;
        if (blockedHoriz && mLen > 0.1 && player.vy < 4.5) {
          // Permitir subir suavemente orillas bajas al nadar hacia ellas
          player.vy = 4.6;
        }
      }
      player.onGround = false;
    } else {
      if (held.jump && player.onGround) {
        player.vy = 7.9;
        player.onGround = false;
        playTone(180, 320, 0.09, "triangle", 0.05);
      }
      player.vy -= 21.0 * dt;
      if (player.vy < -22.0) player.vy = -22.0;
    }

    // Resolucion vertical y aterrizaje exacto en el piso
    var nextY = player.y + player.vy * dt;
    if (player.vy <= 0) {
      if (aabbHitsSolid(player.x, nextY, player.z, curHeight)) {
        player.y = Math.floor(nextY) + 1.0;
        player.vy = 0;
        player.onGround = true;
      } else {
        player.y = nextY;
        player.onGround = false;
      }
    } else {
      if (aabbHitsSolid(player.x, nextY, player.z, curHeight)) {
        var topBlock = Math.floor(nextY + curHeight - 0.01);
        player.y = topBlock - curHeight;
        player.vy = 0;
      } else {
        player.y = nextY;
        player.onGround = false;
      }
    }

    // Limites del mundo y seguridad si cae al vacio
    if (player.x < 1.0) player.x = 1.0;
    if (player.x > WORLD_W - 1.0) player.x = WORLD_W - 1.0;
    if (player.z < 1.0) player.z = 1.0;
    if (player.z > WORLD_D - 1.0) player.z = WORLD_D - 1.0;
    if (player.y < -4.0) resetPlayerToSpawn();

    // Animacion de caminata, mano y muneco
    var hSpeed = Math.sqrt(player.vx * player.vx + player.vz * player.vz);
    player.walkSpeed = hSpeed;
    if (hSpeed > 0.25 && (player.onGround || player.inWater)) {
      player.walkPhase += dt * (player.inWater ? 5.5 : (player.crouching ? 5.0 : 9.2));
    }
    if (player.swingTime > 0) player.swingTime = Math.max(0, player.swingTime - dt * 4.5);
    if (player.switchDip > 0) player.switchDip = Math.max(0, player.switchDip - dt * 5.0);

    // Indicador de agachado
    if (elHudCrouch) {
      elHudCrouch.style.display = player.crouching ? "inline-block" : "none";
    }
    if (elBtnTouchCrouch) {
      if (player.crouchToggle || held.crouchHold) elBtnTouchCrouch.className = "t-btn wide accent-crouch pressed";
      else elBtnTouchCrouch.className = "t-btn wide accent-crouch";
    }

    // Comprobar si la camara/ojos estan sumergidos bajo la superficie real del agua
    var eyeWorldY = player.y + player.eyeCurrent;
    var eyeBX = Math.floor(player.x);
    var eyeBY = Math.floor(eyeWorldY);
    var eyeBZ = Math.floor(player.z);
    var eyeBlk = getBlock(eyeBX, eyeBY, eyeBZ);
    player.headInWater = (eyeBlk === BLK_WATER && eyeWorldY <= (eyeBY + WATER_TOP_OFFSET));

    if (elWaterOverlay) elWaterOverlay.style.display = player.headInWater ? "block" : "none";
    if (player.headInWater) {
      player.oxygen = Math.max(0, player.oxygen - dt * 0.72);
      if (elOxygenWrap) elOxygenWrap.style.display = "block";
      updateOxygenUI();
      if (player.oxygen <= 0.01) {
        if (elDamageFlash) elDamageFlash.style.display = (Math.floor(performance.now ? performance.now() : Date.now()) % 700 < 220) ? "block" : "none";
      } else if (elDamageFlash) {
        elDamageFlash.style.display = "none";
      }
    } else {
      player.oxygen = Math.min(10.0, player.oxygen + dt * 3.0);
      if (elOxygenWrap) elOxygenWrap.style.display = "none";
      if (elDamageFlash) elDamageFlash.style.display = "none";
    }

    targetHit = raycastBlock();
  }

  function updateOxygenUI() {
    if (!elOxygenBar) return;
    var full = Math.ceil(player.oxygen);
    if (elOxygenBar.getAttribute("data-full") === String(full)) return;
    elOxygenBar.setAttribute("data-full", String(full));
    var html = "";
    for (var i = 0; i < 10; i++) {
      html += (i < full) ? '<span class="bubble"></span>' : '<span class="bubble empty"></span>';
    }
    elOxygenBar.innerHTML = html;
  }

  /* =========================================================================
   * 9. ACCIONES: ROMPER, COLOCAR Y GUARDADO / CARGA
   * ========================================================================= */
  function actionBreakBlock() {
    player.swingTime = 1.0;
    targetHit = raycastBlock();
    if (!targetHit) return;
    var hx = targetHit.x;
    var hy = targetHit.y;
    var hz = targetHit.z;

    if (hy === 0) {
      showToast(tr("bedrock"), 1200);
      return;
    }

    // Si hay agua alrededor, el hueco se llena automaticamente
    var replacement = BLK_AIR;
    if (getBlock(hx + 1, hy, hz) === BLK_WATER ||
        getBlock(hx - 1, hy, hz) === BLK_WATER ||
        getBlock(hx, hy, hz + 1) === BLK_WATER ||
        getBlock(hx, hy, hz - 1) === BLK_WATER ||
        getBlock(hx, hy + 1, hz) === BLK_WATER) {
      replacement = BLK_WATER;
    }

    setBlock(hx, hy, hz, replacement, true);
    playTone(170, 75, 0.08, "square", 0.07);
    targetHit = raycastBlock();
  }

  function actionPlaceBlock() {
    player.swingTime = 1.0;
    targetHit = raycastBlock();
    if (!targetHit) return;
    var px = targetHit.px;
    var py = targetHit.py;
    var pz = targetHit.pz;
    if (!inBounds(px, py, pz)) return;

    var curId = getBlock(px, py, pz);
    if (curId !== BLK_AIR && curId !== BLK_WATER) return;
    var blockId = selectedSlot + 1;

    if (blockId === BLK_TORCH && curId === BLK_WATER) {
      showToast(tr("torchWater"), 1400);
      return;
    }

    // Evitar colocar un bloque solido encima del cuerpo del jugador
    if (isSolid(blockId)) {
      var curHeight = player.crouching ? CROUCH_HEIGHT : STAND_HEIGHT;
      var overlapX = (player.x + PLAYER_RADIUS > px) && (player.x - PLAYER_RADIUS < px + 1);
      var overlapY = (player.y + curHeight > py) && (player.y < py + 1);
      var overlapZ = (player.z + PLAYER_RADIUS > pz) && (player.z - PLAYER_RADIUS < pz + 1);
      if (overlapX && overlapY && overlapZ) return;
    }

    setBlock(px, py, pz, blockId, true);
    playTone(260, 390, 0.07, "triangle", 0.06);
    targetHit = raycastBlock();
  }

  function countChanges() {
    var c = 0;
    for (var k in modifiedBlocks) {
      if (modifiedBlocks.hasOwnProperty(k)) c++;
    }
    return c;
  }

  var autoBaseline = "", edits = 0;
  function progressKey() {
    return [edits,worldSeed,Math.round(player.x*100),Math.round(player.y*100),Math.round(player.z*100),
      Math.round(player.yaw*1000),Math.round(player.pitch*1000),player.crouching,selectedSlot,renderDist,timeMode,kbMode,lang].join("/");
  }
  var autoKey = saveKey + "_auto", activeWorld = false, lastSaveAt = 0;
  function saveWorld(auto) {
    if (auto === true && !activeWorld) return;
    if (auto===true) {
      lastSaveAt=Date.now();
      if (autoBaseline===progressKey()) return;
    }
    try {
      var payload = {
        s: worldSeed,
        p: [
          Math.round(player.x * 100) / 100,
          Math.round(player.y * 100) / 100,
          Math.round(player.z * 100) / 100,
          Math.round(player.yaw * 1000) / 1000,
          Math.round(player.pitch * 1000) / 1000
        ],
        r: renderDist,
        tm: timeMode,
        kb: kbMode,
        sl: selectedSlot,
        crouch: player.crouching,
        lg: lang,
        treeGaps: treeGaps,
        m: modifiedBlocks
      };
      window.localStorage.setItem(auto === true ? autoKey : saveKey, JSON.stringify(payload));
      if (auto === true) { autoBaseline=progressKey(); return; }
      showToast(tr("savedPre") + countChanges() + tr("savedPost"), 1800);
      playTone(440, 660, 0.09, "triangle", 0.05);
    } catch (e) {
      showToast(tr("saveErr"), 2200);
    }
  }

  function loadWorld(auto) {
    try {
      var raw = window.localStorage.getItem(auto === true ? autoKey : saveKey);
      if (!raw) {
        showToast(tr("noSave"), 1800);
        return false;
      }
      var data = JSON.parse(raw);
      if (!data || typeof data.s !== "number" || !isFinite(data.s) ||
          !Array.isArray(data.p) || data.p.length < 5 ||
          !data.p.every(function(v){ return typeof v === "number" && isFinite(v); }) ||
          data.p[0]<0 || data.p[0]>=WORLD_W || data.p[2]<0 || data.p[2]>=WORLD_D ||
          data.p[1]<0 || data.p[1]>WORLD_H+10 || Math.abs(data.p[4])>1.5 ||
          (data.m && typeof data.m !== "object")) {
        showToast(tr("badSave"), 1800);
        return false;
      }
      if (data.lg === "en" || data.lg === "es") {
        lang = data.lg;
        saveLangPref();
      }
      if (data.r === (data.r|0) && data.r >= 1 && data.r <= 3) renderDist = data.r;
      if (data.tm === (data.tm|0) && data.tm >= 0 && data.tm <= 2) timeMode = data.tm;
      if (data.kb === (data.kb|0) && data.kb >= 0 && data.kb <= 2) kbMode = data.kb;
      if (data.sl === (data.sl|0) && data.sl >= 0 && data.sl < 11) selectedSlot = data.sl;

      generateWorld(data.s, data);
      var changes = 0;
      if (data.m) {
        for (var k in data.m) {
          if (!Object.prototype.hasOwnProperty.call(data.m,k)) continue;
          var parts = k.split(",");
          if (parts.length !== 3) continue;
          var x = parseInt(parts[0], 10);
          var y = parseInt(parts[1], 10);
          var z = parseInt(parts[2], 10);
          var id = parseInt(data.m[k], 10);
          if (inBounds(x, y, z) && id >= 0 && id <= BLK_TORCH) {
            setBlock(x, y, z, id, true);
            changes++;
          }
        }
      }

      if (data.p && data.p.length >= 5) {
        player.x = data.p[0];
        player.y = data.p[1];
        player.z = data.p[2];
        player.yaw = data.p[3];
        player.pitch = data.p[4];
        player.crouchToggle = player.crouching = !!data.crouch ||
          aabbHitsSolid(player.x,player.y,player.z,STAND_HEIGHT);
        player.eyeCurrent = player.crouching ? CROUCH_EYE : STAND_EYE;
        if (aabbHitsSolid(player.x,player.y,player.z,CROUCH_HEIGHT)) resetPlayerToSpawn();
      }

      applyLanguage();
      selectSlot(selectedSlot);
      autoBaseline=progressKey();
      showToast(tr("loadedPre") + changes + tr("loadedPost"), 1900);
      return true;
    } catch (e) {
      showToast(tr("loadErr"), 2000);
      return false;
    }
  }

  /* =========================================================================
   * 10. RENDERIZACION WEBGL 1.0 (OPACOS, CRISTAL, AGUA, CONTORNO Y MANO 3D)
   * ========================================================================= */
  function bindWorldAttribs() {
    var stride = 7 * 4;
    gl.enableVertexAttribArray(wLoc.aPos);
    gl.enableVertexAttribArray(wLoc.aUv);
    gl.enableVertexAttribArray(wLoc.aShade);
    gl.enableVertexAttribArray(wLoc.aTorch);
    gl.vertexAttribPointer(wLoc.aPos, 3, gl.FLOAT, false, stride, 0);
    gl.vertexAttribPointer(wLoc.aUv, 2, gl.FLOAT, false, stride, 12);
    gl.vertexAttribPointer(wLoc.aShade, 1, gl.FLOAT, false, stride, 20);
    gl.vertexAttribPointer(wLoc.aTorch, 1, gl.FLOAT, false, stride, 24);
  }

  function drawTargetOutline() {
    if (!targetHit || gameMode !== "playing") return;
    gl.useProgram(lineProg);
    gl.disableVertexAttribArray(wLoc.aUv);
    gl.disableVertexAttribArray(wLoc.aShade);
    gl.disableVertexAttribArray(wLoc.aTorch);

    var m = handModelMat;
    mat4Identity(m);
    if (targetHit.id === BLK_TORCH) {
      mat4Translate(m, targetHit.x + 0.38, targetHit.y - 0.01, targetHit.z + 0.38);
      m[0] = 0.24; m[5] = 0.72; m[10] = 0.24;
    } else {
      mat4Translate(m, targetHit.x - 0.005, targetHit.y - 0.005, targetHit.z - 0.005);
      m[0] = 1.01; m[5] = 1.01; m[10] = 1.01;
    }
    mat4Multiply(handMvpMat, mvpMat, m);

    gl.uniformMatrix4fv(lLoc.uMVP, false, handMvpMat);
    gl.uniform4f(lLoc.uColor, 0.05, 0.05, 0.05, 0.85);
    gl.bindBuffer(gl.ARRAY_BUFFER, outlineBuf);
    gl.enableVertexAttribArray(lLoc.aPos);
    gl.vertexAttribPointer(lLoc.aPos, 3, gl.FLOAT, false, 0, 0);
    gl.drawArrays(gl.LINES, 0, 24);
  }

  function drawFirstPersonHand(ambient, fogR, fogG, fogB) {
    if (gameMode !== "playing") return;
    var blockId = selectedSlot + 1;
    rebuildHandGeometry(blockId);
    if (handVertCount === 0) return;

    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.useProgram(worldProg);
    gl.disable(gl.BLEND);
    gl.enable(gl.CULL_FACE);

    var aspect = canvas.width / Math.max(1, canvas.height);
    mat4Perspective(handProjMat, 60 * Math.PI / 180, aspect, 0.05, 10.0);

    var bobAmp = Math.min(1.0, player.walkSpeed / 4.5);
    var bobX = Math.cos(player.walkPhase) * 0.028 * bobAmp;
    var bobY = Math.abs(Math.sin(player.walkPhase)) * 0.032 * bobAmp;
    var swing = Math.sin(player.swingTime * Math.PI);
    var xBase = (aspect < 0.9) ? 0.34 : 0.44;
    var yBase = (aspect < 0.9) ? -0.36 : -0.32;
    if (player.crouching) yBase -= 0.04;

    mat4Identity(handModelMat);
    mat4Translate(handModelMat, xBase + bobX - swing * 0.08, yBase - bobY - player.switchDip * 0.22 + swing * 0.06, -0.78 - swing * 0.14);
    mat4RotateY(handModelMat, -0.45 - swing * 0.35);
    mat4RotateX(handModelMat, 0.38 - swing * 0.85);
    mat4RotateZ(handModelMat, 0.08);
    mat4Multiply(handMvpMat, handProjMat, handModelMat);

    var pTorch = samplePlayerTorch(player.x, player.y + player.eyeCurrent, player.z);
    if (blockId === BLK_TORCH) pTorch = Math.max(pTorch, 0.45);
    var handAmb = Math.min(1.0, ambient + pTorch * 0.6);

    gl.uniformMatrix4fv(wLoc.uMVP, false, handMvpMat);
    gl.uniform3f(wLoc.uCamPos, 0.0, 0.0, 0.0);
    gl.uniform1f(wLoc.uFogStart, 50.0);
    gl.uniform1f(wLoc.uFogEnd, 100.0);
    gl.uniform1f(wLoc.uAmbient, handAmb);
    gl.uniform3f(wLoc.uFogColor, fogR, fogG, fogB);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, atlasTex);
    gl.uniform1i(wLoc.uTex, 0);

    gl.bindBuffer(gl.ARRAY_BUFFER, handBuf);
    bindWorldAttribs();
    gl.drawArrays(gl.TRIANGLES, 0, handVertCount);
  }

  // Planos del volumen visible en coordenadas del mundo. Matriz por columnas.
  var planes = new Float32Array(24);
  function extractPlanes(m) {
    for (var p = 0; p < 6; p++) {
      var axis = p >> 1, sign = (p & 1) ? -1 : 1;
      for (var j = 0; j < 4; j++) {
        planes[p*4+j] = m[j*4+3] + sign*m[j*4+axis];
      }
    }
  }

  function inFrustum(ch) {
    var x = ch.cx * CHUNK_SIZE, z = ch.cz * CHUNK_SIZE;
    // Solo descartar si hasta el vértice más favorable queda fuera del plano.
    for (var i = 0; i < 24; i += 4) {
      var a = planes[i], b = planes[i+1], c = planes[i+2];
      if (a*(a > 0 ? x+CHUNK_SIZE : x) + (b > 0 ? b*WORLD_H : 0) +
          c*(c > 0 ? z+CHUNK_SIZE : z) + planes[i+3] < -0.001) return false;
    }
    return true;
  }

  // Canvas 2D independiente. El canvas original sigue recibiendo los eventos.
  var cpuCanvas = null, cpuCtx, pixels, texels, cpuTitleReady=false;
  function useCPU(reason) {
    if (cpuCanvas) return;
    console.warn("KaiCraft: Canvas 2D", String(reason));
    if (gl && !gl.isContextLost()) {
      for (var i = 0; i < chunks.length; i++) disposeChunk(chunks[i]);
      var ext = gl.getExtension("WEBGL_lose_context");
      if (ext) ext.loseContext();
    }
    gl = null;
    worldProg = lineProg = atlasTex = outlineBuf = handBuf = null;
    wLoc = {}; lLoc = {};
    meshPool = [];
    clearAllChunks();
    cpuCanvas = document.createElement("canvas");
    cpuCanvas.id = "cpuView";
    cpuCanvas.className = "pixel-art";
    cpuCanvas.style.pointerEvents = "none";
    canvas.parentNode.insertBefore(cpuCanvas, canvas.nextSibling);
    cpuCtx = cpuCanvas.getContext("2d", {alpha:false});
    if (!cpuCtx) throw new Error("Canvas 2D");
    texels = atlasCanvas.getContext("2d").getImageData(0,0,ATLAS_W,ATLAS_H).data;
    resizeCanvas();
    updateMenuLabels();
    updateMemory();
  }

  // Recorrido DDA de la cuadrícula. Una muestra por píxel, sin malla ni GPU 3D.
  function renderCPU() {
    var w = pixels.width, h = pixels.height, out = pixels.data;
    var ex = player.x, ey = player.y + player.eyeCurrent, ez = player.z;
    var sy = Math.sin(player.yaw), cy = Math.cos(player.yaw);
    var sp = Math.sin(player.pitch), cp = Math.cos(player.pitch);
    var preset = TIME_PRESETS[timeMode], ambient = preset.ambient;
    var sr = preset.sky[0]*255, sg = preset.sky[1]*255, sb = preset.sky[2]*255;
    var limit = 14 + renderDist*6, scale = 2*Math.tan(34*Math.PI/180)/h;
    var ix = Math.floor(ex), iy = Math.floor(ey), iz = Math.floor(ez);
    for (var row = 0, k = 0; row < h; row++) {
      var up = (h*0.5-row-0.5)*scale;
      var f = cp-up*sp, dy = sp+up*cp;
      for (var col = 0; col < w; col++) {
        var right = (col+0.5-w*0.5)*scale;
        var dx = cy*right-sy*f, dz = -sy*right-cy*f;
        var x = ix, y = iy, z = iz;
        var ax = dx < 0 ? -1 : 1, ay = dy < 0 ? -1 : 1, az = dz < 0 ? -1 : 1;
        var sx = 1/Math.max(1e-9,Math.abs(dx)), syStep = 1/Math.max(1e-9,Math.abs(dy));
        var sz = 1/Math.max(1e-9,Math.abs(dz));
        var tx = (ax > 0 ? x+1-ex : ex-x)*sx, ty = (ay > 0 ? y+1-ey : ey-y)*syStep;
        var tz = (az > 0 ? z+1-ez : ez-z)*sz;
        var t, face, r = sr, g = sg, b = sb, water = false, glass = false;
        while (true) {
          if (tx < ty && tx < tz) { t=tx; tx+=sx; x+=ax; face=0; }
          else if (ty < tz) { t=ty; ty+=syStep; y+=ay; face=1; }
          else { t=tz; tz+=sz; z+=az; face=2; }
          if (t > limit || x<0 || z<0 || x>=WORLD_W || z>=WORLD_D || y<0) break;
          if (y>=WORLD_H) { if (ay>0) break; continue; }
          var id = world[(y*WORLD_D+z)*WORLD_W+x];
          if (!id) continue;
          if (id === BLK_WATER) { water=true; continue; }
          var u = Math.floor((face===0 ? ez+dz*t : ex+dx*t)*8)&7;
          var v = Math.floor((face===1 ? ez+dz*t : -ey-dy*t)*8)&7;
          if (id===BLK_GLASS && u>0 && u<7 && v>0 && v<7) { glass=true; continue; }
          var def = BLOCK_DEFS[id];
          var tile = face===1 ? (ay<0 ? def.top : def.bottom) : def.side;
          var light = ambient*(face===1 ? (ay<0 ? 1 : 0.55) : (face===0 ? 0.7 : 0.84));
          if (id===BLK_TORCH) {
            if (u<3 || u>4 || v<2) continue;
            tile = v<4 ? TILE_TORCH_FLAME : TILE_TORCH_STICK;
            light = 1;
          }
          var offset = 4*(((tile>>3)*8+v)*ATLAS_W+(tile&7)*8+u);
          var fog = Math.max(0, (t/limit-0.56)/0.44);
          light *= 1-fog;
          r = texels[offset]*light+sr*fog;
          g = texels[offset+1]*light+sg*fog;
          b = texels[offset+2]*light+sb*fog;
          break;
        }
        if (water) { r=r*0.45+9; g=g*0.55+39; b=b*0.48+108; }
        if (glass) { r=r*0.8+26; g=g*0.8+41; b=b*0.8+47; }
        out[k++]=r; out[k++]=g; out[k++]=b; out[k++]=255;
      }
    }
    cpuCtx.putImageData(pixels,0,0);
    if (gameMode==="playing") drawCPUItem(w,h);
  }

  // Proyectar las tres caras del objeto en mano con el atlas compartido.
  function drawCPUItem(w,h) {
    var block = BLOCK_DEFS[selectedSlot+1], size=Math.min(w,h)*0.19;
    var swing=Math.sin(player.swingTime*Math.PI);
    var x=w-size*(0.8+swing*0.6), y=h*0.65+size*(player.switchDip-swing*0.6);
    y+=Math.abs(Math.sin(player.walkPhase))*Math.min(1,player.walkSpeed/4)*1.5;
    cpuCtx.save();
    cpuCtx.imageSmoothingEnabled=false;
    cpuCtx.mozImageSmoothingEnabled=false;
    function facet(tile, a,b,c,d,ox,oy,shade) {
      cpuCtx.setTransform(a*size,b*size,c*size,d*size,x+ox*size,y+oy*size);
      cpuCtx.drawImage(atlasCanvas,(tile&7)*8,(tile>>3)*8,8,8,0,0,1,1);
      if (shade) {
        cpuCtx.fillStyle="rgba(0,0,0,"+shade+")";
        cpuCtx.fillRect(0,0,1,1);
      }
    }
    if (block.id===BLK_TORCH) facet(TILE_TORCH,1.45,-0.2,0.35,1.65,-0.7,-0.55,0);
    else {
      facet(block.top,1,0.16,-0.45,0.38,0,-0.45,0);
      facet(block.side,1,0.16,0.1,1,-0.45,-0.07,0.14);
      facet(block.side,0.45,-0.38,0.1,1,0.55,0.09,0.34);
    }
    cpuCtx.restore();
  }

  // Estimación parcial de datos y superficies conocidos. No sumar el heap JS
  // porque algunos motores ya contabilizan los ArrayBuffer en esa cifra.
  function knownBytes() {
    var n = world.byteLength + perm.byteLength + planes.byteLength + 6*64;
    n += ATLAS_W*ATLAS_H*4;
    var surfaces=document.getElementsByTagName("canvas");
    for (var s=0;s<surfaces.length;s++) {
      var surface=surfaces[s];
      if (surface!==cpuCanvas && surface!==canvas) n += surface.width*surface.height*4;
    }
    if (gl) {
      n += ATLAS_W*ATLAS_H*4 + canvas.width*canvas.height*6 + handVertCount*28 + 288;
      for (var i=0; i<chunks.length; i++) {
        var ch=chunks[i];
        n += (ch.solidCount+ch.waterCount+ch.glassCount)*28;
      }
      for (var j=0; j<meshPool.length; j++) n += meshPool[j].data.byteLength;
    } else if (pixels) n += pixels.data.byteLength*2 + texels.byteLength;
    return n;
  }

  var pageBytes = 0, nextMeasure = 0, measuring = false;
  function updateMemory() {
    var perf = window.performance;
    if (window.crossOriginIsolated && perf && perf.measureUserAgentSpecificMemory &&
        !measuring && Date.now() >= nextMeasure) {
      measuring = true;
      nextMeasure = Date.now()+60000;
      try {
        perf.measureUserAgentSpecificMemory().then(function(result) {
          pageBytes = result.bytes; measuring = false;
        }, function() { pageBytes=0; measuring=false; });
      } catch (e) { measuring=false; pageBytes=0; }
    }
    setText("hudMem", (pageBytes ? (lang==="es" ? "Pág. " : "Page ") : "Buf. ~") +
      ((pageBytes || knownBytes())/1048576).toFixed(2) + " MiB");
  }

  function renderFrame() {
    if (cpuCanvas) {
      if (gameMode==="playing" || !cpuTitleReady) {
        renderCPU();
        cpuTitleReady=gameMode==="title";
      }
      return;
    }

    var preset = TIME_PRESETS[timeMode] || TIME_PRESETS[0];
    var skyR = preset.sky[0], skyG = preset.sky[1], skyB = preset.sky[2];
    var ambient = preset.ambient;

    if (player.headInWater) {
      skyR = 0.08; skyG = 0.32; skyB = 0.56;
      ambient *= 0.78;
    }

    gl.clearColor(skyR, skyG, skyB, 1.0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    var aspect = canvas.width / Math.max(1, canvas.height);
    var fov = (gameMode === "title") ? 65 : 68;
    var farDist = (renderDist + 1.5) * CHUNK_SIZE + 8.0;
    mat4Perspective(projMat, fov * Math.PI / 180, aspect, 0.1, farDist);

    var eyeX = player.x;
    var eyeY = player.y + player.eyeCurrent;
    var eyeZ = player.z;
    var dir = getForwardVec();

    if (gameMode === "title") {
      var angle = (Date.now() * 0.00006);
      eyeX = 64 + Math.cos(angle) * 20;
      eyeZ = 64 + Math.sin(angle) * 20;
      eyeY = 25;
      mat4LookAt(viewMat, eyeX, eyeY, eyeZ, 64, 14, 64, 0, 1, 0);
    } else {
      mat4LookAt(viewMat, eyeX, eyeY, eyeZ, eyeX + dir[0], eyeY + dir[1], eyeZ + dir[2], 0, 1, 0);
    }
    mat4Multiply(mvpMat, projMat, viewMat);

    var fogEnd = player.headInWater ? 14.0 : (renderDist * CHUNK_SIZE + 10.0);
    var fogStart = player.headInWater ? 2.5 : Math.max(8.0, fogEnd * 0.45);

    var pCx = Math.floor(eyeX / CHUNK_SIZE);
    var pCz = Math.floor(eyeZ / CHUNK_SIZE);
    var visible = [];
    extractPlanes(mvpMat);
    var nextChunk = null, bestDistance = Infinity;

    for (var i = 0; i < chunks.length; i++) {
      var ch = chunks[i];
      var dx = ch.cx - pCx;
      var dz = ch.cz - pCz;
      var distChunks = Math.max(Math.abs(dx), Math.abs(dz));
      if (distChunks <= renderDist) {
        if (!inFrustum(ch)) continue;
        if (ch.dirty) {
          var d2 = dx*dx + dz*dz;
          if (d2 < bestDistance) { nextChunk = ch; bestDistance = d2; }
        }
        visible.push(ch);
      } else if (distChunks > renderDist + 1) {
        // Liberar GPU buffers fuera de rango para cuidar la RAM de KaiOS
        disposeChunk(ch);
        ch.dirty = true;
      }
    }

    if (nextChunk) rebuildChunk(nextChunk);
    gl.useProgram(worldProg);
    gl.uniformMatrix4fv(wLoc.uMVP, false, mvpMat);
    gl.uniform3f(wLoc.uCamPos, eyeX, eyeY, eyeZ);
    gl.uniform1f(wLoc.uFogStart, fogStart);
    gl.uniform1f(wLoc.uFogEnd, fogEnd);
    gl.uniform1f(wLoc.uAmbient, ambient);
    gl.uniform3f(wLoc.uFogColor, skyR, skyG, skyB);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, atlasTex);
    gl.uniform1i(wLoc.uTex, 0);

    // 1. Pasada opaca (solidos + antorchas 3D)
    gl.disable(gl.BLEND);
    gl.enable(gl.CULL_FACE);
    gl.depthMask(true);
    for (var s = 0; s < visible.length; s++) {
      var cs = visible[s];
      if (cs.solidBuf && cs.solidCount > 0) {
        gl.bindBuffer(gl.ARRAY_BUFFER, cs.solidBuf);
        bindWorldAttribs();
        gl.drawArrays(gl.TRIANGLES, 0, cs.solidCount);
      }
    }

    // 2. Contorno de bloque seleccionado
    drawTargetOutline();

    // 3. Pasada translucida de Cristal
    gl.useProgram(worldProg);
    gl.enable(gl.BLEND);
    gl.depthMask(true);
    gl.enable(gl.CULL_FACE);
    for (var g = 0; g < visible.length; g++) {
      var cg = visible[g];
      if (cg.glassBuf && cg.glassCount > 0) {
        gl.bindBuffer(gl.ARRAY_BUFFER, cg.glassBuf);
        bindWorldAttribs();
        gl.drawArrays(gl.TRIANGLES, 0, cg.glassCount);
      }
    }

    // 4. Pasada translucida de Agua (sin culling para ver superficie desde abajo)
    gl.disable(gl.CULL_FACE);
    gl.depthMask(false);
    for (var w = 0; w < visible.length; w++) {
      var cw = visible[w];
      if (cw.waterBuf && cw.waterCount > 0) {
        gl.bindBuffer(gl.ARRAY_BUFFER, cw.waterBuf);
        bindWorldAttribs();
        gl.drawArrays(gl.TRIANGLES, 0, cw.waterCount);
      }
    }
    gl.depthMask(true);
    gl.enable(gl.CULL_FACE);
    gl.disable(gl.BLEND);

    // 5. Mano en primera persona
    drawFirstPersonHand(ambient, skyR, skyG, skyB);
  }

  /* =========================================================================
   * 11. MUNECO DE PAPEL Y RESPALDO PIXEL ART DE Phoney_2.png
   * ========================================================================= */
  function drawPaperDoll() {
    if (!dollCtx || !showPaperDoll || gameMode !== "playing") return;
    dollCtx.imageSmoothingEnabled = false;
    dollCtx.clearRect(0, 0, 48, 60);

    var swing = Math.sin(player.walkPhase) * Math.min(1.0, player.walkSpeed / 4.2);
    var armHit = Math.sin(player.swingTime * Math.PI) * 10;
    var crouchOff = player.crouching ? 5 : 0;
    var headTilt = Math.max(-3, Math.min(3, -player.pitch * 3.0));
    var yawTurn = Math.sin(player.yaw * 0.5) * 1.5;

    dollCtx.save();
    dollCtx.translate(24, 10 + crouchOff);

    // Pierna izquierda
    dollCtx.fillStyle = "#2d4c8c";
    dollCtx.fillRect(-5, 28 - swing * 4, 4, 16);
    dollCtx.fillStyle = "#3f4654";
    dollCtx.fillRect(-5, 42 - swing * 4, 4, 3);

    // Pierna derecha
    dollCtx.fillStyle = "#243d73";
    dollCtx.fillRect(1, 28 + swing * 4, 4, 16);
    dollCtx.fillStyle = "#323845";
    dollCtx.fillRect(1, 42 + swing * 4, 4, 3);

    // Torso (camisa verde-turquesa)
    dollCtx.fillStyle = "#248a80";
    dollCtx.fillRect(-6, 13, 12, 16);
    dollCtx.fillStyle = "#1b6e66";
    dollCtx.fillRect(-6, 25, 12, 4);

    // Brazo izquierdo
    dollCtx.save();
    dollCtx.translate(-8, 14);
    dollCtx.fillStyle = "#248a80";
    dollCtx.fillRect(-2, 0 + swing * 2, 4, 7);
    dollCtx.fillStyle = "#c4926e";
    dollCtx.fillRect(-2, 7 + swing * 2, 4, 8);
    dollCtx.restore();

    // Brazo derecho + bloque/antorcha equipada
    dollCtx.save();
    dollCtx.translate(8, 14);
    var rY = -swing * 2 - armHit * 0.6;
    dollCtx.fillStyle = "#1f7a72";
    dollCtx.fillRect(-2, rY, 4, 7);
    dollCtx.fillStyle = "#b5835f";
    dollCtx.fillRect(-2, rY + 7, 4, 8);

    // Mini icono del bloque en la mano derecha
    var bId = selectedSlot + 1;
    if (atlasCanvas && BLOCK_DEFS[bId]) {
      var tIdx = (bId === BLK_TORCH) ? TILE_TORCH : BLOCK_DEFS[bId].side;
      var tx = (tIdx % ATLAS_COLS) * TILE_SIZE;
      var ty = Math.floor(tIdx / ATLAS_COLS) * TILE_SIZE;
      dollCtx.drawImage(atlasCanvas, tx, ty, 8, 8, -2, rY + 10, 7, 7);
    }
    dollCtx.restore();

    // Cabeza
    dollCtx.save();
    dollCtx.translate(yawTurn, headTilt);
    dollCtx.fillStyle = "#c99672";
    dollCtx.fillRect(-6, 0, 12, 13);
    // Cabello
    dollCtx.fillStyle = "#4d321f";
    dollCtx.fillRect(-6, 0, 12, 4);
    dollCtx.fillRect(-6, 4, 2, 2);
    dollCtx.fillRect(4, 4, 2, 2);
    // Ojos
    dollCtx.fillStyle = "#ffffff";
    dollCtx.fillRect(-4, 6, 3, 2);
    dollCtx.fillRect(1, 6, 3, 2);
    dollCtx.fillStyle = "#2b4d91";
    dollCtx.fillRect(-3, 6, 2, 2);
    dollCtx.fillRect(1, 6, 2, 2);
    // Boca
    dollCtx.fillStyle = "#8a5a3c";
    dollCtx.fillRect(-2, 10, 4, 1);
    dollCtx.restore();

    dollCtx.restore();
  }

  /* Respaldo pixel art exacto de Phoney_2.png sin suavizado (64x128 px) */
  function drawPhoneyFallback() {
    if (!elPhoneyCanvas) return;
    var ctx = elPhoneyCanvas.getContext("2d");
    if (!ctx) return;

    ctx.imageSmoothingEnabled = false;
    ctx.mozImageSmoothingEnabled = false;
    ctx.webkitImageSmoothingEnabled = false;
    ctx.clearRect(0, 0, 64, 128);

    function pxRound(x, y, w, h, cuts, color) {
      ctx.fillStyle = color;
      for (var i = 0; i < h; i++) {
        var cut = 0;
        if (i < cuts.length) cut = cuts[i];
        else if (h - 1 - i < cuts.length) cut = cuts[h - 1 - i];
        ctx.fillRect(x + cut, y + i, w - cut * 2, 1);
      }
    }

    function pxCapsule(x0, y0, x1, y1, r, mainColor, shadeColor) {
      var dx = x1 - x0;
      var dy = y1 - y0;
      var len2 = dx * dx + dy * dy;
      var minX = Math.floor(Math.min(x0, x1) - r - 1);
      var maxX = Math.ceil(Math.max(x0, x1) + r + 1);
      var minY = Math.floor(Math.min(y0, y1) - r - 1);
      var maxY = Math.ceil(Math.max(y0, y1) + r + 1);
      var r2 = r * r;
      for (var py = minY; py <= maxY; py++) {
        for (var px = minX; px <= maxX; px++) {
          var t = len2 > 0 ? ((px - x0) * dx + (py - y0) * dy) / len2 : 0;
          if (t < 0) t = 0;
          else if (t > 1) t = 1;
          var cx = x0 + t * dx;
          var cy = y0 + t * dy;
          var ex = px - cx;
          var ey = py - cy;
          if (ex * ex + ey * ey <= r2) {
            ctx.fillStyle = (px >= cx + 0.5) ? shadeColor : mainColor;
            ctx.fillRect(px, py, 1, 1);
          }
        }
      }
    }

    function drawKeyBtn(x, y, w, h) {
      pxRound(x, y, w, h, [1], "#6b7376");
      pxRound(x, y, w, h - 1, [1], "#8e989b");
      ctx.fillStyle = "#a0aaad";
      ctx.fillRect(x + 1, y, w - 2, 1);
    }

    function drawSprite(x, y, rows, color) {
      ctx.fillStyle = color;
      for (var ry = 0; ry < rows.length; ry++) {
        var row = rows[ry];
        for (var rx = 0; rx < row.length; rx++) {
          if (row.charAt(rx) === "#") {
            ctx.fillRect(x + rx, y + ry, 1, 1);
          }
        }
      }
    }

    // Chasis del telefono KaiOS (borde exterior, cuerpo y ranura interior)
    pxRound(0, 0, 64, 128, [5, 3, 2, 1, 1], "#4e5152");
    pxRound(1, 1, 62, 126, [4, 2, 1, 1], "#777a7b");
    pxRound(3, 3, 58, 122, [3, 1, 1], "#595c5d");
    pxRound(4, 4, 56, 120, [2, 1], "#777a7b");

    // Pantalla oscura + logo purpura estilo "k"
    pxRound(5, 6, 54, 56, [3, 1, 1], "#2e3030");
    pxRound(6, 7, 52, 54, [2, 1], "#3e3f3f");
    pxCapsule(19, 19, 19, 48, 5.0, "#75149c", "#620f84");
    pxCapsule(42, 19, 42, 19, 4.9, "#75149c", "#620f84");
    pxCapsule(34, 35, 46, 48, 4.6, "#75149c", "#620f84");

    // Botones laterales superiores (SoftIzq, Llamada, SoftDer, Colgar)
    drawKeyBtn(4, 65, 19, 8);
    drawKeyBtn(4, 74, 19, 8);
    drawKeyBtn(41, 65, 19, 8);
    drawKeyBtn(41, 74, 19, 8);

    // D-Pad central codificado por color (rojo: caminar, verde: girar, azul: OK)
    pxRound(24, 65, 16, 17, [1], "#3f2c2a");
    for (var i = 0; i < 3; i++) {
      ctx.fillStyle = (i === 0) ? "#b5665d" : "#a3554d";
      ctx.fillRect(24 + i, 65 + i, 16 - i * 2, 1);
      ctx.fillStyle = (i === 2) ? "#75352f" : "#8f453e";
      ctx.fillRect(24 + (2 - i), 79 + i, 12 + i * 2, 1);
      ctx.fillStyle = (i === 0) ? "#4eb55b" : "#3f9a4b";
      ctx.fillRect(24 + i, 66 + i, 1, 15 - i * 2);
      ctx.fillStyle = (i === 2) ? "#2e7538" : "#3a9045";
      ctx.fillRect(39 - i, 66 + i, 1, 15 - i * 2);
    }
    // Boton azul central OK
    ctx.fillStyle = "#293f78";
    ctx.fillRect(27, 68, 10, 11);
    ctx.fillStyle = "#4f73c2";
    ctx.fillRect(28, 69, 8, 9);
    ctx.fillStyle = "#6c92e6";
    ctx.fillRect(28, 69, 8, 1);
    ctx.fillStyle = "#3857a3";
    ctx.fillRect(28, 76, 8, 2);

    // Teclado numerico 4x3 (1-9, *, 0, #)
    for (var row = 0; row < 4; row++) {
      var by = 83 + row * 10;
      drawKeyBtn(4, by, 18, 9);
      drawKeyBtn(23, by, 18, 9);
      drawKeyBtn(42, by, 18, 9);
    }

    // Iconos pixel art grabados en las teclas activas
    var icCol = "#c2ccce";
    // Casa (SoftIzq -> Menu)
    drawSprite(11, 66, [
      "..#..",
      ".###.",
      "#####",
      "#.#.#",
      "#.#.#"
    ], icCol);
    // Raton clic derecho (SoftDer -> Poner bloque)
    drawSprite(47, 66, [
      "...#.#",
      ".##...",
      "###.##",
      "####..",
      ".##..."
    ], icCol);
    // Tecla 2 (mirar arriba)
    drawSprite(29, 85, [
      ".###.",
      "#...#",
      "#...#",
      "#...#",
      "#...#"
    ], icCol);
    // Tecla 4 (paso izquierda)
    drawSprite(10, 95, [
      ".####",
      "#....",
      "#....",
      "#....",
      ".####"
    ], icCol);
    // Tecla 5 (saltar / nadar arriba)
    drawSprite(29, 94, [
      "..##.",
      "..##.",
      "#####",
      "..#..",
      ".#.#.",
      "#...#"
    ], icCol);
    // Tecla 6 (paso derecha)
    drawSprite(48, 95, [
      "####.",
      "....#",
      "....#",
      "....#",
      "####."
    ], icCol);
    // Tecla 8 (mirar abajo)
    drawSprite(29, 105, [
      "#...#",
      "#...#",
      "#...#",
      "#...#",
      ".###."
    ], icCol);
    // Tecla 0 (agacharse / bucear)
    drawSprite(29, 115, [
      "...##.",
      "..##..",
      ".#..#.",
      "#.#.#.",
      "..#..."
    ], icCol);
  }

  /* =========================================================================
   * 12. INTERFAZ, MODOS, MENU, EVENTOS Y CONTROLES (T9 / QWERTY / PC / TACTIL)
   * ========================================================================= */
  function buildHotbar() {
    if (!elHotbar || !atlasCanvas) return;
    elHotbar.innerHTML = "";
    for (var i = 0; i < 11; i++) {
      var bId = i + 1;
      var def = BLOCK_DEFS[bId];
      var slot = document.createElement("div");
      slot.className = "slot" + (i === selectedSlot ? " active" : "");
      slot.setAttribute("data-slot", String(i));

      var ic = document.createElement("canvas");
      ic.width = 8;
      ic.height = 8;
      ic.className = "pixel-art";
      var ictx = ic.getContext("2d");
      ictx.imageSmoothingEnabled = false;
      var tileIdx = (bId === BLK_TORCH) ? TILE_TORCH : def.side;
      var sx = (tileIdx % ATLAS_COLS) * TILE_SIZE;
      var sy = Math.floor(tileIdx / ATLAS_COLS) * TILE_SIZE;
      ictx.drawImage(atlasCanvas, sx, sy, 8, 8, 0, 0, 8, 8);
      slot.appendChild(ic);

      var num = document.createElement("span");
      num.className = "slot-num";
      num.textContent = (i < 9) ? String(i + 1) : (i === 9 ? "0" : "A");
      slot.appendChild(num);

      (function (idx) {
        slot.addEventListener("click", function () {
          selectSlot(idx);
        }, false);
      })(i);

      elHotbar.appendChild(slot);
    }
    selectSlot(selectedSlot);
  }

  function selectSlot(idx, silent) {
    var total = 11;
    selectedSlot = ((idx % total) + total) % total;
    var nodes = elHotbar ? elHotbar.querySelectorAll(".slot") : [];
    for (var i = 0; i < nodes.length; i++) {
      if (i === selectedSlot) {
        nodes[i].className = "slot active";
        // Auto-desplazar hotbar en pantallas estrechas
        if (elHotbar && nodes[i].offsetLeft !== undefined) {
          var left = nodes[i].getBoundingClientRect().left - elHotbar.getBoundingClientRect().left + elHotbar.scrollLeft;
          var right = left + nodes[i].offsetWidth;
          if (left < elHotbar.scrollLeft) elHotbar.scrollLeft = Math.max(0, left - 4);
          else if (right > elHotbar.scrollLeft + elHotbar.clientWidth) {
            elHotbar.scrollLeft = right - elHotbar.clientWidth + 4;
          }
        }
      } else {
        nodes[i].className = "slot";
      }
    }
    if (elSelectedLabel) elSelectedLabel.textContent = getBlockName(selectedSlot + 1);
    if (silent) return;
    player.switchDip = 1.0;
    if (gameMode==="playing") playTone(320, 420, 0.03, "square", 0.03);
  }

  function updateTouchVisibility() {
    if (!elTouchControls) return;
    var show = (touchMode === 1) || (touchMode === 0 && isTouchDevice);
    elTouchControls.style.display = (show && gameMode === "playing") ? "block" : "none";
  }

  function setMode(mode) {
    if (gameMode !== mode) {
      previousMode = gameMode;
      gameMode = mode;
    }
    clearHeldKeys();

    if (elTitleOverlay) elTitleOverlay.style.display = (mode === "title") ? "block" : "none";
    if (elMenuOverlay) elMenuOverlay.style.display = (mode === "menu") ? "block" : "none";
    if (elHelpOverlay) elHelpOverlay.style.display = (mode === "help") ? "block" : "none";
    if (elTopHud) elTopHud.style.display = (mode === "playing") ? "block" : "none";
    if (elBottomHud) elBottomHud.style.display = (mode === "playing") ? "block" : "none";
    if (elCrosshair) elCrosshair.style.display = (mode === "playing") ? "block" : "none";
    if (elPaperDollWrap) elPaperDollWrap.style.display = (mode === "playing" && showPaperDoll) ? "block" : "none";
    lastTime=0; fpsFrames=fpsAccum=0;
    if (mode === "playing") {
      if (!activeWorld) lastSaveAt=Date.now();
      activeWorld=true;
      updateMemory();
      if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    }
    if (mode==="playing") {
      // Recalcular el desplazamiento de la barra cuando ya está visible.
      selectSlot(selectedSlot, true);
    }
    if (mode === "title" || mode === "menu") {
      var panel = mode==="title" ? elTitleOverlay : elMenuOverlay;
      panel.querySelector(".menu-btn").focus();
      panel.scrollTop=0;
    }
    if (mode === "help") {
      drawPhoneyFallback();
      elHelpOverlay.scrollTop=0;
    }
    updateTouchVisibility();
    updateMenuLabels();
  }

  function isQwertyActive() {
    if (kbMode === 2) return true;
    if (kbMode === 1) return false;
    // Auto: pantalla horizontal compacta no tactil (ej. JioPhone 2 320x240)
    return (!isTouchDevice && window.innerWidth > window.innerHeight && window.innerHeight <= 300);
  }

  function clearHeldKeys() {
    for (var k in held) {
      if (held.hasOwnProperty(k)) held[k] = false;
    }
  }

  function toggleLightMode() {
    timeMode = (timeMode + 1) % 3;
    updateMenuLabels();
    showToast(tr("lightLabel") + tr("lightNames")[timeMode], 1200);
    playTone(500, 620, 0.05, "triangle", 0.04);
  }

  function navigateOverlay(overlayEl, dir) {
    if (!overlayEl) return;
    if (overlayEl===elHelpOverlay) {
      overlayEl.scrollTop += dir*Math.max(40,Math.floor(overlayEl.clientHeight*0.65));
      return;
    }
    var btns = overlayEl.querySelectorAll(".menu-btn:not([hidden])");
    if (!btns || btns.length === 0) return;
    var idx = -1;
    for (var i = 0; i < btns.length; i++) {
      if (document.activeElement === btns[i]) { idx = i; break; }
    }
    var next = (idx < 0) ? 0 : (idx + dir + btns.length) % btns.length;
    btns[next].focus();
  }

  function bindClick(id, fn) {
    var el = document.getElementById(id);
    if (el) el.addEventListener("click", fn, false);
  }

  function bindEvents() {
    // Botones de inicio
    try {
      document.getElementById("btnAuto").hidden = !window.localStorage.getItem(autoKey);
    } catch (ignored) {}
    bindClick("btnAuto", function() {
      ensureAudio();
      if (loadWorld(true)) setMode("playing");
    });
    bindClick("btnPlay", function () { ensureAudio(); setMode("playing"); });
    bindClick("btnLoadStart", function () {
      ensureAudio();
      if (loadWorld()) setMode("playing");
    });
    bindClick("btnHelpStart", function () { setMode("help"); });
    bindClick("btnNewSeedStart", function () {
      var s = Math.floor(Math.random() * 999999) + 1;
      generateWorld(s);
      showToast(tr("newSeedToast") + s, 1600);
      updateMenuLabels();
    });
    bindClick("btnLangStart", function () {
      lang = (lang === "es") ? "en" : "es";
      saveLangPref();
      applyLanguage();
      showToast(tr("langToast"), 1200);
    });

    // Botones de menu
    bindClick("btnResume", function () { setMode("playing"); });
    bindClick("btnLangMenu", function () {
      lang = (lang === "es") ? "en" : "es";
      saveLangPref();
      applyLanguage();
      showToast(tr("langToast"), 1200);
    });
    bindClick("btnRenderDist", function () {
      renderDist = (renderDist % 3) + 1;
      updateMenuLabels();
      showToast(tr("renderLabel") + tr("renderNames")[renderDist] + tr("renderToastPost"), 1400);
    });
    bindClick("btnDayNight", toggleLightMode);
    bindClick("btnKbMode", function () {
      kbMode = (kbMode + 1) % 3;
      updateMenuLabels();
    });
    bindClick("btnSensitivity", function () {
      lookSensitivity = (lookSensitivity + 1) % 3;
      updateMenuLabels();
    });
    bindClick("btnTouchMode", function () {
      touchMode = (touchMode + 1) % 3;
      updateMenuLabels();
      updateTouchVisibility();
    });
    bindClick("btnDoll", function () {
      showPaperDoll = !showPaperDoll;
      updateMenuLabels();
      if (elPaperDollWrap) elPaperDollWrap.style.display = (gameMode === "playing" && showPaperDoll) ? "block" : "none";
    });
    bindClick("btnSound", function () {
      soundEnabled = !soundEnabled;
      updateMenuLabels();
    });
    bindClick("btnSave", saveWorld);
    bindClick("btnLoad", function () {
      if (loadWorld()) setMode("playing");
    });
    bindClick("btnHelpMenu", function () { setMode("help"); });
    bindClick("btnRespawn", function () {
      resetPlayerToSpawn();
      setMode("playing");
    });
    var confirmUntil = 0;
    bindClick("btnNewWorld", function () {
      if (Date.now() > confirmUntil) {
        confirmUntil = Date.now()+4000;
        showToast(lang==="es" ? "Pulsa otra vez para cambiar de mundo" : "Press again for a new world", 3500);
        return;
      }
      confirmUntil = 0;
      saveWorld(true);
      var s = Math.floor(Math.random() * 999999) + 1;
      generateWorld(s);
      updateMenuLabels();
      showToast(tr("newWorldToast") + s, 1600);
      setMode("playing");
    });
    bindClick("btnCloseHelp", function () {
      setMode(previousMode === "menu" ? "menu" : (previousMode === "playing" ? "playing" : "title"));
    });

    // Softkeys inferiores KaiOS
    bindClick("btnSoftLeft", function () { setMode("menu"); });
    bindClick("btnSoftCenter", actionBreakBlock);
    bindClick("btnSoftRight", actionPlaceBlock);

    // Controles tactiles en pantalla
    var touchBtns = elTouchControls ? elTouchControls.querySelectorAll(".t-btn") : [];
    for (var i = 0; i < touchBtns.length; i++) {
      (function (btn) {
        var hKey = btn.getAttribute("data-hold");
        var act = btn.getAttribute("data-action");
        var tog = btn.getAttribute("data-toggle");

        if (hKey) {
          btn.addEventListener("touchstart", function (e) { e.preventDefault(); held[hKey] = true; btn.classList.add("pressed"); }, false);
          btn.addEventListener("touchend", function (e) { e.preventDefault(); held[hKey] = false; btn.classList.remove("pressed"); }, false);
          btn.addEventListener("touchcancel", function () { held[hKey] = false; btn.classList.remove("pressed"); }, false);
          btn.addEventListener("mousedown", function () { held[hKey] = true; btn.classList.add("pressed"); }, false);
          btn.addEventListener("mouseup", function () { held[hKey] = false; btn.classList.remove("pressed"); }, false);
          btn.addEventListener("mouseleave", function () { held[hKey] = false; btn.classList.remove("pressed"); }, false);
        }
        if (act === "break") {
          btn.addEventListener("touchstart", function (e) { e.preventDefault(); actionBreakBlock(); }, false);
          btn.addEventListener("mousedown", function (e) { e.preventDefault(); actionBreakBlock(); }, false);
        }
        if (act === "place") {
          btn.addEventListener("touchstart", function (e) { e.preventDefault(); actionPlaceBlock(); }, false);
          btn.addEventListener("mousedown", function (e) { e.preventDefault(); actionPlaceBlock(); }, false);
        }
        if (tog === "crouch") {
          btn.addEventListener("touchstart", function (e) { e.preventDefault(); player.crouchToggle = !player.crouchToggle; }, false);
          btn.addEventListener("mousedown", function (e) { e.preventDefault(); player.crouchToggle = !player.crouchToggle; }, false);
        }
      })(touchBtns[i]);
    }

    // Teclado (KaiOS T9 / KaiOS QWERTY / PC)
    window.addEventListener("keydown", function (ev) {
      var k = ev.key || "";
      var code = ev.keyCode || ({ArrowUp:38,ArrowDown:40,ArrowLeft:37,ArrowRight:39})[k] || 0;
      if ((!k || k==="Unidentified") && code>=48 && code<=57) k=String.fromCharCode(code);
      var kl = k.toLowerCase();

      if (gameMode !== "playing") {
        var ov = (gameMode === "title") ? elTitleOverlay : (gameMode === "menu" ? elMenuOverlay : elHelpOverlay);
        if (k === "Enter" || code === 13) {
          ev.preventDefault();
          if (!ev.repeat) {
            if (gameMode==="help") document.getElementById("btnCloseHelp").click();
            else if (ov.contains(document.activeElement) && document.activeElement.tagName==="BUTTON") document.activeElement.click();
          }
        } else if (k === "ArrowDown" || code === 40 || kl === "s" || kl === "k") {
          ev.preventDefault();
          navigateOverlay(ov, 1);
        } else if (k === "ArrowUp" || code === 38 || kl === "w" || kl === "i") {
          ev.preventDefault();
          navigateOverlay(ov, -1);
        } else if (k === "SoftLeft" || k === "Escape" || code === 27 || k === "Backspace" || code === 8) {
          if (gameMode==="title") return;
          ev.preventDefault();
          if (ev.repeat) return;
          if (gameMode === "menu") setMode("playing");
          else if (gameMode === "help") setMode(previousMode === "menu" ? "menu" : "title");
        }
        return;
      }

      var qwerty = isQwertyActive();

      // Prevenir scroll y salida accidental con Backspace en KaiOS
      if (code === 32 || code === 37 || code === 38 || code === 39 || code === 40 || code === 8 || k === "SoftLeft" || k === "SoftRight") {
        ev.preventDefault();
      }

      // Softkeys / Menu
      if (k === "SoftLeft" || kl === "m" || code === 27 || k === "Backspace" || code === 8) {
        if (!ev.repeat) setMode("menu");
        return;
      }
      if (k === "SoftRight") {
        actionPlaceBlock();
        return;
      }
      if (k === "Enter" || code === 13) {
        ev.preventDefault();
        actionBreakBlock();
        return;
      }

      // Controles compartidos y por modo
      if (kl === "w" || (code === 38)) { held.forward = true; }
      else if (kl === "s" || (code === 40)) { held.backward = true; }
      else if (kl === "a") { held.left = true; }
      else if (kl === "d") { held.right = true; }
      else if (code === 37) { held.turnLeft = true; }
      else if (code === 39) { held.turnRight = true; }
      else if (code === 32 || (!qwerty && k === "5")) { held.jump = true; }
      else if (code === 16 || kl === "x") { held.crouchHold = true; held.down = true; }
      else if (kl === "z" || kl === "c") {
        if (!ev.repeat) player.crouchToggle = !player.crouchToggle;
      }
      else if (kl === "q" || (!qwerty && k === "7") || k === "*") {
        if (!ev.repeat) selectSlot(selectedSlot - 1);
      }
      else if (kl === "e" || (!qwerty && k === "9") || k === "#") {
        if (!ev.repeat) selectSlot(selectedSlot + 1);
      }
      else if (kl === "n" || (!qwerty && kl === "l")) {
        if (!ev.repeat) toggleLightMode();
      }

      if (qwerty) {
        if (kl === "i") held.lookUp = true;
        else if (kl === "k") held.lookDown = true;
        else if (kl === "j") held.turnLeft = true;
        else if (kl === "l") held.turnRight = true;
        else if (kl === "u") { if (!ev.repeat) actionBreakBlock(); }
        else if (kl === "o") { if (!ev.repeat) actionPlaceBlock(); }
        else if (k >= "1" && k <= "9") selectSlot(parseInt(k, 10) - 1);
        else if (k === "0") selectSlot(9);
      } else {
        if (k === "2") held.lookUp = true;
        else if (k === "8") held.lookDown = true;
        else if (k === "4") held.left = true;
        else if (k === "6") held.right = true;
        else if (k === "1" || kl === "j") { if (!ev.repeat) actionBreakBlock(); }
        else if (k === "3" || kl === "k") { if (!ev.repeat) actionPlaceBlock(); }
        else if (k === "0") {
          if (player.inWater) {
            held.down = true;
          } else if (!ev.repeat) {
            player.crouchToggle = !player.crouchToggle;
          }
        }
      }
    }, false);

    window.addEventListener("keyup", function (ev) {
      var k = ev.key || "";
      var code = ev.keyCode || ({ArrowUp:38,ArrowDown:40,ArrowLeft:37,ArrowRight:39})[k] || 0;
      if ((!k || k==="Unidentified") && code>=48 && code<=57) k=String.fromCharCode(code);
      var kl = k.toLowerCase();
      var qwerty = isQwertyActive();

      if (kl === "w" || code === 38) held.forward = false;
      if (kl === "s" || code === 40) held.backward = false;
      if (kl === "a") held.left = false;
      if (kl === "d") held.right = false;
      if (code === 37) held.turnLeft = false;
      if (code === 39) held.turnRight = false;
      if (code === 32 || (!qwerty && k === "5")) held.jump = false;
      if (code === 16 || kl === "x") { held.crouchHold = false; held.down = false; }

      if (qwerty) {
        if (kl === "i") held.lookUp = false;
        if (kl === "k") held.lookDown = false;
        if (kl === "j") held.turnLeft = false;
        if (kl === "l") held.turnRight = false;
      } else {
        if (k === "2") held.lookUp = false;
        if (k === "8") held.lookDown = false;
        if (k === "4") held.left = false;
        if (k === "6") held.right = false;
        if (k === "0") held.down = false;
      }
    }, false);

    window.addEventListener("blur", function(){
      clearHeldKeys();
      dragging = tLooking = false;
      if (gameMode==="playing") setMode("menu");
    }, false);
    document.addEventListener("visibilitychange", function(){
      lastTime=0;
      if (document.hidden) {
        if (gameMode==="playing") setMode("menu");
        saveWorld(true);
      }
    }, false);
    window.addEventListener("pagehide",function(){ saveWorld(true); },false);

    // Raton (arrastrar camara + click romper/poner + rueda para bloques)
    var dragging = false;
    var dragMoved = false;
    var lastX = 0, lastY = 0;

    canvas.addEventListener("mousedown", function (e) {
      if (gameMode !== "playing") return;
      dragging = true;
      dragMoved = false;
      lastX = e.clientX;
      lastY = e.clientY;
    }, false);

    window.addEventListener("mousemove", function (e) {
      if (!dragging || gameMode !== "playing") return;
      var dx = e.clientX - lastX;
      var dy = e.clientY - lastY;
      if (Math.abs(dx) > 2 || Math.abs(dy) > 2) dragMoved = true;
      var s = (lookSensitivity === 0) ? 0.004 : ((lookSensitivity === 2) ? 0.009 : 0.006);
      player.yaw -= dx * s;
      player.pitch -= dy * s;
      if (player.pitch > 1.48) player.pitch = 1.48;
      if (player.pitch < -1.48) player.pitch = -1.48;
      lastX = e.clientX;
      lastY = e.clientY;
    }, false);

    window.addEventListener("mouseup", function (e) {
      if (!dragging) return;
      dragging = false;
      if (gameMode !== "playing") return;
      if (!dragMoved) {
        if (e.button === 2) actionPlaceBlock();
        else if (e.button === 0) actionBreakBlock();
      }
    }, false);

    canvas.addEventListener("contextmenu", function (e) {
      e.preventDefault();
    }, false);

    canvas.addEventListener("wheel", function (e) {
      if (gameMode !== "playing") return;
      selectSlot(selectedSlot + (e.deltaY > 0 ? 1 : -1));
    }, false);

    // Arrastre tactil sobre el canvas para girar la camara
    var tLooking = false;
    var tLastX = 0, tLastY = 0;
    canvas.addEventListener("touchstart", function (e) {
      if (gameMode !== "playing" || e.touches.length === 0) return;
      tLooking = true;
      tLastX = e.touches[0].clientX;
      tLastY = e.touches[0].clientY;
    }, false);
    canvas.addEventListener("touchmove", function (e) {
      if (!tLooking || gameMode !== "playing" || e.touches.length === 0) return;
      e.preventDefault();
      var tx = e.touches[0].clientX;
      var ty = e.touches[0].clientY;
      var s = (lookSensitivity === 0) ? 0.005 : ((lookSensitivity === 2) ? 0.011 : 0.0075);
      player.yaw -= (tx - tLastX) * s;
      player.pitch -= (ty - tLastY) * s;
      if (player.pitch > 1.48) player.pitch = 1.48;
      if (player.pitch < -1.48) player.pitch = -1.48;
      tLastX = tx;
      tLastY = ty;
    }, false);
    canvas.addEventListener("touchend", function () { tLooking = false; }, false);
    canvas.addEventListener("touchcancel", function () { tLooking = false; }, false);

    window.addEventListener("resize", resizeCanvas, false);
  }

  /* =========================================================================
   * 13. BUCLE PRINCIPAL Y ARRANQUE
   * ========================================================================= */
  var lastTime = 0;
  var fpsAccum = 0;
  var fpsFrames = 0;
  var dollAccum = 0;

  function gameLoop(now) {
    if (document.hidden || gameMode==="menu" || gameMode==="help") {
      lastTime=0;
      setTimeout(function(){ gameLoop(0); },150);
      return;
    }
    var t = window.performance && window.performance.now ? window.performance.now() : Date.now();
    var elapsed = lastTime ? (t-lastTime)/1000 : 0;

    lastTime=t;
    var dt = Math.min(0.08, elapsed > 0 ? elapsed : 0.016);
    if (gameMode === "playing") {
      if (Date.now()-lastSaveAt>60000) saveWorld(true);
      // El desplazamiento máximo de caída debe ser menor de un bloque.
      var steps=Math.ceil(dt/0.04);
      for (var step=0;step<steps;step++) updatePhysics(dt/steps);
      dollAccum += dt;
      if (dollAccum >= 0.033) {
        dollAccum = 0;
        drawPaperDoll();
      }
    }

    renderFrame();

    if (elapsed>0) fpsFrames++;
    fpsAccum += elapsed;
    if (fpsAccum >= 0.5) {
      updateMemory();
      var fps = Math.round(fpsFrames / fpsAccum);
      if (elHudFps) elHudFps.textContent = fps + " FPS";
      if (elHudPos) {
        elHudPos.textContent = "X:" + Math.floor(player.x) + " Y:" + Math.floor(player.y) + " Z:" + Math.floor(player.z);
      }
      fpsFrames = 0;
      fpsAccum = 0;
    }

    var raf = window.requestAnimationFrame ||
              window.mozRequestAnimationFrame ||
              window.webkitRequestAnimationFrame;
    if (raf) {
      if (gameMode==="title") setTimeout(function(){gameLoop(0);},205);
      else raf.call(window,gameLoop);
    } else {
      setTimeout(function () { gameLoop(Date.now()); }, 16);
    }
  }

  window.onload = function () {
    try {
      loadLangPref();
      applyLanguage();
      drawPhoneyFallback();
      resizeCanvas();
      atlasCanvas = createAtlasCanvas();
      canvas.addEventListener("webglcontextlost", function(e) {
        e.preventDefault();
        if (!cpuCanvas) useCPU("webglcontextlost");
      }, false);
      try {
        if (/[?&]cpu=1(&|$)/.test(location.search)) throw new Error("CPU");
        initWebGL();
        if (gl.isContextLost() || gl.getError() !== gl.NO_ERROR) throw new Error("WebGL");
      } catch (err) { useCPU(err); }
      generateWorld(worldSeed);
      buildHotbar();
      bindEvents();
      setMode("title");
      gameLoop(Date.now());
    } catch (e) {
      if (elErrorOverlay) {
        setText("errorTitle", tr("errorTitle"));
        setText("errorText", tr("errorStart") + (e && e.message ? e.message : String(e)));
        elErrorOverlay.style.display = "block";
      }
      if (elTitleOverlay) elTitleOverlay.style.display = "none";
    }
  };
})();
