/**
 * Kızlar Koşusu - 2D Engel Atlama Oyun Motoru
 * 3 karakter, 3 sahne teması (Şehir Sokağı, Asansör Lobisi, Dalgalı Sahil),
 * çift zıplama, eğilme, kalkan, toplanabilir öğeler ve Web Audio efektleri.
 */
(function () {
  const { CHARACTERS, drawCharacter } = window.GirlSprites;

  const canvas = document.getElementById('gameCanvas');
  const ctx = canvas.getContext('2d');
  const W = canvas.width;
  const H = canvas.height;
  const GROUND_Y = 418;

  // UI Elementleri
  const menuOverlay = document.getElementById('menuOverlay');
  const pauseOverlay = document.getElementById('pauseOverlay');
  const gameOverOverlay = document.getElementById('gameOverOverlay');
  const characterGrid = document.getElementById('characterGrid');
  const scoreValueEl = document.getElementById('scoreValue');
  const bestValueEl = document.getElementById('bestValue');
  const stageNameEl = document.getElementById('stageName');
  const soundBtn = document.getElementById('soundBtn');

  const finalScoreEl = document.getElementById('finalScore');
  const finalBestEl = document.getElementById('finalBest');
  const finalCoinsEl = document.getElementById('finalCoins');
  const gameOverSubtitleEl = document.getElementById('gameOverSubtitle');
  const gameOverAvatarCanvas = document.getElementById('gameOverAvatar');

  const THEMES = [
    {
      name: 'Şehir Sokağı',
      skyTop: '#8ec5fc',
      skyBottom: '#e0ecff',
      horizonColor: '#b7d4f5',
      groundTop: '#565d6d',
      groundPattern: '#e8c456',
      grassColor: '#4c9a3d',
      buildingA: '#d4cfc7',
      buildingB: '#b9b4ac'
    },
    {
      name: 'Asansör Lobisi',
      skyTop: '#29303d',
      skyBottom: '#4d5768',
      horizonColor: '#69758a',
      groundTop: '#3e4452',
      groundPattern: '#9ca3af',
      grassColor: '#64748b',
      buildingA: '#7a8494',
      buildingB: '#5a6373'
    },
    {
      name: 'Dalgalı Sahil',
      skyTop: '#6b7785',
      skyBottom: '#aeb8c2',
      horizonColor: '#fde68a',
      groundTop: '#c4b89b',
      groundPattern: '#a6987b',
      grassColor: '#695354',
      buildingA: '#4e6773',
      buildingB: '#3e545e'
    }
  ];

  // Ses Motoru (Web Audio API)
  const SoundFX = {
    enabled: true,
    ctx: null,
    init() {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx) this.ctx = new AudioCtx();
      }
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume();
      }
    },
    beep(freq, endFreq, duration, type = 'square', gainVal = 0.08) {
      if (!this.enabled) return;
      this.init();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + duration);
      gain.gain.setValueAtTime(gainVal, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + duration);
    },
    jump(isDouble) {
      this.beep(isDouble ? 480 : 340, isDouble ? 780 : 610, 0.14, 'triangle', 0.12);
    },
    coin() {
      this.beep(660, 990, 0.1, 'sine', 0.1);
    },
    shield() {
      this.beep(420, 840, 0.22, 'triangle', 0.11);
    },
    hit() {
      this.beep(210, 65, 0.28, 'sawtooth', 0.12);
    }
  };

  function safeStorageGet(key, fallback) {
    try {
      const val = localStorage.getItem(key);
      return val !== null ? val : fallback;
    } catch {
      return fallback;
    }
  }

  function safeStorageSet(key, value) {
    try {
      localStorage.setItem(key, value);
    } catch {
      // file:// veya kısıtlı ortamlarda sessizce yoksay
    }
  }

  // Oyun Durumu
  const state = {
    mode: 'menu', // 'menu' | 'playing' | 'paused' | 'gameover'
    selectedCharId: safeStorageGet('kizlar_char', CHARACTERS[0].id),
    bestScore: Number(safeStorageGet('kizlar_best', '0')),
    score: 0,
    coins: 0,
    speed: 370,
    distance: 0,
    themeIndex: 0,
    spawnTimer: 0.9,
    collectTimer: 1.8,
    bgScroll: 0,
    lastTime: 0,
    previewTick: 0,
    shakeTimer: 0,
    flashMessage: '',
    flashTimer: 0,
    obstacles: [],
    collectibles: [],
    particles: [],
    clouds: Array.from({ length: 6 }, (_, i) => ({
      x: i * 190 + 30,
      y: 45 + (i % 3) * 38,
      w: 64 + (i % 3) * 24,
      speed: 22 + (i % 3) * 10
    }))
  };

  const player = {
    x: 120,
    y: GROUND_Y - 112,
    w: 84,
    h: 112,
    vy: 0,
    jumpsLeft: 2,
    isGrounded: true,
    isDucking: false,
    hasShield: false,
    invulnTimer: 0,
    animTimer: 0,
    frameTick: 0
  };

  bestValueEl.textContent = String(state.bestScore);

  function getSelectedChar() {
    return CHARACTERS.find((c) => c.id === state.selectedCharId) || CHARACTERS[0];
  }

  // Karakter Seçim Kartlarını Oluştur
  const previewCanvases = [];

  function buildCharacterCards() {
    characterGrid.innerHTML = '';
    previewCanvases.length = 0;

    CHARACTERS.forEach((char) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `char-card ${char.id === state.selectedCharId ? 'selected' : ''}`;
      btn.dataset.charId = char.id;
      btn.setAttribute('role', 'radio');
      btn.setAttribute('aria-checked', String(char.id === state.selectedCharId));

      const badge = document.createElement('span');
      badge.className = 'char-badge';
      badge.textContent = 'SEÇİLİ';

      const previewBox = document.createElement('div');
      previewBox.className = 'char-preview-box';
      const pCanvas = document.createElement('canvas');
      pCanvas.width = 80;
      pCanvas.height = 104;
      previewBox.appendChild(pCanvas);
      previewCanvases.push({ charId: char.id, canvas: pCanvas });

      const textWrap = document.createElement('div');
      textWrap.style.display = 'flex';
      textWrap.style.flexDirection = 'column';
      textWrap.style.gap = '4px';
      textWrap.style.alignItems = 'center';

      const nameEl = document.createElement('div');
      nameEl.className = 'char-name';
      nameEl.textContent = char.name;

      const descEl = document.createElement('div');
      descEl.className = 'char-desc';
      descEl.textContent = char.subtitle;

      const perkEl = document.createElement('div');
      perkEl.className = 'char-perk';
      perkEl.textContent = char.perk;

      textWrap.append(nameEl, descEl, perkEl);
      btn.append(badge, previewBox, textWrap);

      btn.addEventListener('click', () => {
        state.selectedCharId = char.id;
        safeStorageSet('kizlar_char', char.id);
        document.querySelectorAll('.char-card').forEach((card) => {
          const active = card.dataset.charId === char.id;
          card.classList.toggle('selected', active);
          card.setAttribute('aria-checked', String(active));
        });
        SoundFX.coin();
      });

      characterGrid.appendChild(btn);
    });
  }

  function renderPreviewAvatars(tick) {
    previewCanvases.forEach(({ charId, canvas: pCanvas }) => {
      const pCtx = pCanvas.getContext('2d');
      pCtx.clearRect(0, 0, pCanvas.width, pCanvas.height);
      const isSelected = charId === state.selectedCharId;
      drawCharacter(
        pCtx,
        charId,
        4,
        4,
        72,
        96,
        isSelected ? 'run' : 'idle',
        tick % 4
      );
    });
  }

  // Oyunu Başlat / Sıfırla
  function startGame() {
    const char = getSelectedChar();
    state.mode = 'playing';
    state.score = 0;
    state.coins = 0;
    state.distance = 0;
    state.speed = 380;
    state.themeIndex = char.homeTheme;
    state.spawnTimer = 0.85;
    state.collectTimer = 1.4;
    state.obstacles = [];
    state.collectibles = [];
    state.particles = [];
    state.shakeTimer = 0;
    state.flashMessage = `${char.name} koşuda!`;
    state.flashTimer = 1.6;

    player.y = GROUND_Y - player.h;
    player.vy = 0;
    player.jumpsLeft = 2;
    player.isGrounded = true;
    player.isDucking = false;
    player.hasShield = char.shieldStart;
    player.invulnTimer = 0;
    player.animTimer = 0;
    player.frameTick = 0;

    menuOverlay.classList.remove('visible');
    pauseOverlay.classList.remove('visible');
    gameOverOverlay.classList.remove('visible');

    stageNameEl.textContent = THEMES[state.themeIndex].name;
    scoreValueEl.textContent = '0';
    SoundFX.init();
  }

  function togglePause() {
    if (state.mode === 'playing') {
      state.mode = 'paused';
      pauseOverlay.classList.add('visible');
    } else if (state.mode === 'paused') {
      state.mode = 'playing';
      pauseOverlay.classList.remove('visible');
      state.lastTime = performance.now();
    }
  }

  function openMenu() {
    state.mode = 'menu';
    pauseOverlay.classList.remove('visible');
    gameOverOverlay.classList.remove('visible');
    menuOverlay.classList.add('visible');
  }

  function triggerGameOver() {
    state.mode = 'gameover';
    SoundFX.hit();
    const finalScore = Math.floor(state.score);
    if (finalScore > state.bestScore) {
      state.bestScore = finalScore;
      safeStorageSet('kizlar_best', String(state.bestScore));
      bestValueEl.textContent = String(state.bestScore);
      gameOverSubtitleEl.textContent = 'Yeni Rekor Kırdın! 🎉';
    } else {
      gameOverSubtitleEl.textContent = 'Harika bir koşuydu, tekrar dene!';
    }

    finalScoreEl.textContent = String(finalScore);
    finalBestEl.textContent = String(state.bestScore);
    finalCoinsEl.textContent = String(state.coins);

    const gCtx = gameOverAvatarCanvas.getContext('2d');
    gCtx.clearRect(0, 0, gameOverAvatarCanvas.width, gameOverAvatarCanvas.height);
    drawCharacter(gCtx, state.selectedCharId, 6, 8, 84, 110, 'hit', 0);

    gameOverOverlay.classList.add('visible');
  }

  // Zıplama & Eğilme
  function doJump() {
    if (state.mode !== 'playing') return;
    if (player.jumpsLeft <= 0) return;

    const char = getSelectedChar();
    const isDouble = !player.isGrounded;
    const baseImpulse = isDouble ? -640 : -720;
    player.vy = baseImpulse * char.jumpMultiplier;
    player.isGrounded = false;
    player.isDucking = false;
    player.jumpsLeft -= 1;

    SoundFX.jump(isDouble);
    spawnBurst(player.x + player.w * 0.45, player.y + player.h - 6, isDouble ? '#5eead4' : '#ffffff', 8);
  }

  function setDuck(active) {
    if (state.mode !== 'playing') return;
    player.isDucking = active;
    if (active && !player.isGrounded && player.vy < 360) {
      player.vy = 360; // Havadayken hızlı iniş
    }
  }

  function spawnBurst(x, y, color, count = 10) {
    for (let i = 0; i < count; i++) {
      state.particles.push({
        x,
        y,
        vx: (Math.random() - 0.5) * 210,
        vy: -Math.random() * 180 - 30,
        size: 3 + Math.random() * 4,
        life: 0.45 + Math.random() * 0.25,
        maxLife: 0.7,
        color
      });
    }
  }

  // Engel Oluşturucu
  function spawnObstacle() {
    const roll = Math.random();
    const theme = state.themeIndex;
    let obs;

    if (roll < 0.26) {
      // Yüksekte uçan engel (eğilerek veya zamanlı zıplamayla geçilir)
      const kind = theme === 2 ? 'seagull' : 'drone';
      obs = {
        kind,
        x: W + 40,
        y: GROUND_Y - 122,
        w: 52,
        h: 34,
        bobPhase: Math.random() * Math.PI * 2
      };
    } else if (roll < 0.52) {
      // Trafik dubası / sahil kayası / metal bariyer
      obs = {
        kind: theme === 2 ? 'rock' : 'cone',
        x: W + 40,
        y: GROUND_Y - 54,
        w: 44,
        h: 54
      };
    } else if (roll < 0.78) {
      // Çift duba veya geniş çalı/valiz
      obs = {
        kind: theme === 0 ? 'bush' : theme === 1 ? 'baggage' : 'doubleRock',
        x: W + 40,
        y: GROUND_Y - 52,
        w: 68,
        h: 52
      };
    } else {
      // Yüksek bariyer (çift zıplama veya tam zıplama ister)
      obs = {
        kind: 'barrier',
        x: W + 40,
        y: GROUND_Y - 78,
        w: 46,
        h: 78
      };
    }

    state.obstacles.push(obs);
  }

  function spawnCollectible() {
    const isShield = !player.hasShield && Math.random() < 0.14;
    const high = Math.random() < 0.55;
    state.collectibles.push({
      kind: isShield ? 'shield' : Math.random() < 0.5 ? 'water' : 'coffee',
      x: W + 40,
      y: high ? GROUND_Y - 155 : GROUND_Y - 75,
      w: 30,
      h: 34,
      phase: Math.random() * Math.PI * 2
    });
  }

  // Çarpışma Yardımcıları
  function getPlayerHitbox() {
    if (player.isDucking && player.isGrounded) {
      return {
        x: player.x + 20,
        y: GROUND_Y - 62,
        w: 44,
        h: 56
      };
    }
    return {
      x: player.x + 24,
      y: player.y + 18,
      w: 36,
      h: player.h - 24
    };
  }

  function rectsOverlap(a, b) {
    return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  }

  // Güncelleme Döngüsü
  function update(dt) {
    if (state.mode !== 'playing') return;

    const char = getSelectedChar();

    // Hız ve skor artışı
    state.speed = Math.min(760, state.speed + dt * 8.5);
    state.distance += state.speed * dt;
    state.score += dt * 16 * (state.speed / 380);
    scoreValueEl.textContent = String(Math.floor(state.score));

    // Skor arttıkça 3 fotoğraf teması arasında sahne geçişi
    const newTheme = Math.floor(state.score / 250) % THEMES.length;
    if (newTheme !== state.themeIndex) {
      state.themeIndex = newTheme;
      stageNameEl.textContent = THEMES[newTheme].name;
      state.flashMessage = `Yeni Bölge: ${THEMES[newTheme].name}!`;
      state.flashTimer = 2.0;
    }

    if (state.flashTimer > 0) state.flashTimer -= dt;
    if (state.shakeTimer > 0) state.shakeTimer -= dt;
    if (player.invulnTimer > 0) player.invulnTimer -= dt;

    // Arka plan kaydırma
    state.bgScroll = (state.bgScroll + state.speed * dt) % 960;
    state.clouds.forEach((c) => {
      c.x -= c.speed * dt;
      if (c.x + c.w < -20) c.x = W + 40;
    });

    // Oyuncu fiziği
    const gravity = 2050;
    player.vy += gravity * dt;
    player.y += player.vy * dt;

    const floorTop = GROUND_Y - player.h;
    if (player.y >= floorTop) {
      player.y = floorTop;
      player.vy = 0;
      player.isGrounded = true;
      player.jumpsLeft = 2;
    }

    // Sprite animasyon kareleri
    player.animTimer += dt * (state.speed / 360);
    if (player.animTimer >= 0.1) {
      player.animTimer = 0;
      player.frameTick = (player.frameTick + 1) % 4;
    }

    // Engel üretimi
    state.spawnTimer -= dt;
    if (state.spawnTimer <= 0) {
      spawnObstacle();
      const minGap = Math.max(0.68, 1.32 - (state.speed - 380) / 700);
      state.spawnTimer = minGap + Math.random() * 0.65;
    }

    // Toplanabilir öğe üretimi
    state.collectTimer -= dt;
    if (state.collectTimer <= 0) {
      spawnCollectible();
      state.collectTimer = 1.4 + Math.random() * 1.4;
    }

    const pBox = getPlayerHitbox();

    // Engelleri hareket ettir ve çarpışma kontrolü yap
    for (let i = state.obstacles.length - 1; i >= 0; i--) {
      const obs = state.obstacles[i];
      obs.x -= state.speed * dt;
      if (obs.bobPhase !== undefined) {
        obs.bobPhase += dt * 5;
      }

      const obsBox = {
        x: obs.x + 6,
        y: obs.y + 6 + (obs.bobPhase !== undefined ? Math.sin(obs.bobPhase) * 6 : 0),
        w: obs.w - 12,
        h: obs.h - 10
      };

      if (player.invulnTimer <= 0 && rectsOverlap(pBox, obsBox)) {
        if (player.hasShield) {
          player.hasShield = false;
          player.invulnTimer = 1.2;
          state.shakeTimer = 0.25;
          state.flashMessage = 'Kalkan Seni Korudu!';
          state.flashTimer = 1.4;
          spawnBurst(player.x + 42, player.y + 50, '#5eead4', 18);
          SoundFX.shield();
          state.obstacles.splice(i, 1);
          continue;
        } else {
          state.shakeTimer = 0.35;
          spawnBurst(player.x + 42, player.y + 50, '#fb7185', 22);
          triggerGameOver();
          return;
        }
      }

      if (obs.x + obs.w < -60) {
        state.obstacles.splice(i, 1);
      }
    }

    // Toplanabilirler
    for (let i = state.collectibles.length - 1; i >= 0; i--) {
      const item = state.collectibles[i];
      item.x -= state.speed * dt;
      item.phase += dt * 4.5;
      const iy = item.y + Math.sin(item.phase) * 6;
      const iBox = { x: item.x, y: iy, w: item.w, h: item.h };

      if (rectsOverlap(pBox, iBox)) {
        if (item.kind === 'shield') {
          player.hasShield = true;
          state.flashMessage = 'Rüzgar Kalkanı Aktif!';
          state.flashTimer = 1.4;
          spawnBurst(item.x + 15, iy + 15, '#5eead4', 14);
          SoundFX.shield();
        } else {
          state.coins += 1;
          const pts = Math.round(25 * char.coinBonus);
          state.score += pts;
          state.flashMessage = `+${pts} Puan!`;
          state.flashTimer = 0.8;
          spawnBurst(item.x + 15, iy + 15, '#fbbf24', 12);
          SoundFX.coin();
        }
        state.collectibles.splice(i, 1);
        continue;
      }

      if (item.x + item.w < -40) {
        state.collectibles.splice(i, 1);
      }
    }

    // Parçacıklar
    for (let i = state.particles.length - 1; i >= 0; i--) {
      const pt = state.particles[i];
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vy += 460 * dt;
      pt.life -= dt;
      if (pt.life <= 0) state.particles.splice(i, 1);
    }
  }

  // Sahne ve Obje Çizimi
  function drawBackground() {
    const theme = THEMES[state.themeIndex];
    const grad = ctx.createLinearGradient(0, 0, 0, GROUND_Y);
    grad.addColorStop(0, theme.skyTop);
    grad.addColorStop(1, theme.skyBottom);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, GROUND_Y);

    // Sahil temasında ufuktaki altın gün ışığı şeridi ve deniz dalgaları
    if (state.themeIndex === 2) {
      ctx.fillStyle = theme.horizonColor;
      ctx.fillRect(0, 222, W, 12);
      ctx.fillStyle = '#4e6773';
      ctx.fillRect(0, 234, W, 128);
      // Dalga çizgileri
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      for (let i = 0; i < 12; i++) {
        const wx = ((i * 110 - state.bgScroll * 0.45) % (W + 120) + (W + 120)) % (W + 120) - 60;
        ctx.fillRect(wx, 255 + (i % 3) * 28, 48, 4);
      }
      // Sahil kayalıkları
      for (let i = 0; i < 14; i++) {
        const rx = ((i * 88 - state.bgScroll * 0.7) % (W + 120) + (W + 120)) % (W + 120) - 60;
        ctx.fillStyle = i % 2 === 0 ? '#5c4b4d' : '#4a3d3f';
        ctx.fillRect(rx, GROUND_Y - 46 - (i % 3) * 12, 74, 48 + (i % 3) * 12);
      }
    } else if (state.themeIndex === 1) {
      // Asansör / modern bina metal panelleri & dikey ışık şeritleri
      for (let i = 0; i < 10; i++) {
        const px = ((i * 120 - state.bgScroll * 0.5) % (W + 140) + (W + 140)) % (W + 140) - 70;
        ctx.fillStyle = i % 2 === 0 ? '#3f4756' : '#353c4a';
        ctx.fillRect(px, 40, 108, GROUND_Y - 40);
        ctx.fillStyle = 'rgba(255,255,255,0.18)';
        ctx.fillRect(px + 96, 40, 6, GROUND_Y - 40);
        // Küçük beyaz uyarı/kat kağıdı detayı
        if (i % 2 === 0) {
          ctx.fillStyle = '#e5e7eb';
          ctx.fillRect(px + 28, 175, 24, 34);
        }
      }
    } else {
      // Şehir sokağı binaları ve pencereler
      for (let i = 0; i < 8; i++) {
        const bx = ((i * 150 - state.bgScroll * 0.35) % (W + 180) + (W + 180)) % (W + 180) - 90;
        const bh = 190 + (i % 3) * 35;
        ctx.fillStyle = i % 2 === 0 ? theme.buildingA : theme.buildingB;
        ctx.fillRect(bx, GROUND_Y - 26 - bh, 128, bh);
        ctx.fillStyle = '#475569';
        for (let wy = GROUND_Y - bh; wy < GROUND_Y - 60; wy += 44) {
          ctx.fillRect(bx + 18, wy, 24, 28);
          ctx.fillRect(bx + 56, wy, 24, 28);
          ctx.fillRect(bx + 94, wy, 20, 28);
        }
      }
      // Yeşil çim şeridi
      ctx.fillStyle = theme.grassColor;
      ctx.fillRect(0, GROUND_Y - 28, W, 28);
    }

    // Bulutlar (Şehir ve Sahil sahnelerinde)
    if (state.themeIndex !== 1) {
      ctx.fillStyle = state.themeIndex === 2 ? 'rgba(235, 240, 245, 0.45)' : 'rgba(255, 255, 255, 0.78)';
      state.clouds.forEach((c) => {
        ctx.fillRect(c.x, c.y, c.w, 20);
        ctx.fillRect(c.x + 12, c.y - 10, c.w - 24, 12);
      });
    }

    // Zemin
    ctx.fillStyle = theme.groundTop;
    ctx.fillRect(0, GROUND_Y, W, H - GROUND_Y);

    // Kaldırım / dokulu şerit deseni
    ctx.fillStyle = theme.groundPattern;
    for (let i = 0; i < 20; i++) {
      const gx = ((i * 64 - state.bgScroll) % (W + 80) + (W + 80)) % (W + 80) - 40;
      ctx.fillRect(gx, GROUND_Y + 12, 34, 8);
    }
    ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
    ctx.fillRect(0, GROUND_Y, W, 4);
  }

  function drawObstacle(obs) {
    const x = Math.round(obs.x);
    const y = Math.round(obs.y + (obs.bobPhase !== undefined ? Math.sin(obs.bobPhase) * 6 : 0));

    if (obs.kind === 'cone') {
      // Turuncu trafik dubası
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(x + 4, y + 44, 36, 10);
      ctx.fillStyle = '#f97316';
      ctx.fillRect(x + 10, y + 12, 24, 34);
      ctx.fillRect(x + 15, y, 14, 14);
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(x + 12, y + 22, 20, 7);
    } else if (obs.kind === 'rock' || obs.kind === 'doubleRock') {
      ctx.fillStyle = '#4a3d40';
      ctx.fillRect(x + 4, y + 14, obs.w - 8, obs.h - 14);
      ctx.fillStyle = '#6b585c';
      ctx.fillRect(x + 10, y + 4, obs.w - 20, obs.h - 14);
      ctx.fillStyle = '#8b7479';
      ctx.fillRect(x + 14, y + 8, obs.w - 32, 8);
    } else if (obs.kind === 'bush') {
      ctx.fillStyle = '#2f6e27';
      ctx.fillRect(x + 4, y + 12, obs.w - 8, obs.h - 12);
      ctx.fillStyle = '#459439';
      ctx.fillRect(x + 10, y + 2, obs.w - 20, obs.h - 12);
      ctx.fillStyle = '#facc15';
      ctx.fillRect(x + 16, y + 14, 6, 6);
      ctx.fillRect(x + 40, y + 20, 6, 6);
    } else if (obs.kind === 'baggage') {
      // Valiz / seyahat çantası
      ctx.fillStyle = '#1f2937';
      ctx.fillRect(x + 22, y - 6, 22, 8);
      ctx.fillStyle = '#6366f1';
      ctx.fillRect(x + 6, y + 4, obs.w - 12, obs.h - 8);
      ctx.fillStyle = '#4338ca';
      ctx.fillRect(x + 12, y + 12, obs.w - 24, 10);
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(x + 12, y + obs.h - 6, 8, 6);
      ctx.fillRect(x + obs.w - 20, y + obs.h - 6, 8, 6);
    } else if (obs.kind === 'barrier') {
      // Yüksek bariyer
      ctx.fillStyle = '#334155';
      ctx.fillRect(x + 6, y + 6, 8, obs.h - 6);
      ctx.fillRect(x + obs.w - 14, y + 6, 8, obs.h - 6);
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(x, y + 8, obs.w, 18);
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(x + 8, y + 8, 10, 18);
      ctx.fillRect(x + 28, y + 8, 10, 18);
    } else if (obs.kind === 'seagull') {
      // Uçan martı
      const wingUp = Math.sin(obs.bobPhase * 2) > 0;
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(x + 10, y + 14, 30, 12);
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(x + 18, wingUp ? y + 2 : y + 20, 16, 12);
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(x + 2, y + 16, 10, 5);
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(x + 14, y + 17, 3, 3);
    } else {
      // Uçan dron / tabela
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(x + 8, y + 12, 36, 14);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(x + 18, y + 16, 16, 6);
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(x, y + 6, 18, 4);
      ctx.fillRect(x + 34, y + 6, 18, 4);
    }
  }

  function drawCollectible(item) {
    const x = Math.round(item.x);
    const y = Math.round(item.y + Math.sin(item.phase) * 6);

    if (item.kind === 'shield') {
      ctx.fillStyle = 'rgba(94, 234, 212, 0.25)';
      ctx.beginPath();
      ctx.arc(x + 15, y + 17, 20, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#14b8a6';
      ctx.fillRect(x + 5, y + 5, 20, 22);
      ctx.fillStyle = '#ccfbf1';
      ctx.fillRect(x + 11, y + 10, 8, 12);
    } else if (item.kind === 'water') {
      // Su şişesi
      ctx.fillStyle = '#0284c7';
      ctx.fillRect(x + 10, y + 2, 10, 5);
      ctx.fillStyle = '#7dd3fc';
      ctx.fillRect(x + 7, y + 7, 16, 24);
      ctx.fillStyle = '#e0f2fe';
      ctx.fillRect(x + 9, y + 14, 12, 7);
    } else {
      // Kahve bardağı
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(x + 6, y + 4, 18, 5);
      ctx.fillStyle = '#d97706';
      ctx.fillRect(x + 8, y + 9, 14, 22);
      ctx.fillStyle = '#78350f';
      ctx.fillRect(x + 8, y + 15, 14, 8);
    }
  }

  function draw() {
    ctx.save();
    if (state.shakeTimer > 0) {
      const mag = state.shakeTimer * 18;
      ctx.translate((Math.random() - 0.5) * mag, (Math.random() - 0.5) * mag);
    }

    drawBackground();

    // Öğeler & engeller
    state.collectibles.forEach(drawCollectible);
    state.obstacles.forEach(drawObstacle);

    // Oyuncu gölgesi
    const distFromGround = Math.max(0, GROUND_Y - (player.y + player.h));
    const shadowScale = Math.max(0.4, 1 - distFromGround / 220);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.26)';
    ctx.beginPath();
    ctx.ellipse(
      player.x + player.w * 0.48,
      GROUND_Y + 4,
      26 * shadowScale,
      7 * shadowScale,
      0,
      0,
      Math.PI * 2
    );
    ctx.fill();

    // Kalkan halosu
    if (player.hasShield) {
      ctx.strokeStyle = 'rgba(94, 234, 212, 0.85)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(
        player.x + player.w * 0.5,
        player.y + player.h * 0.54,
        36,
        player.isDucking ? 34 : 56,
        0,
        0,
        Math.PI * 2
      );
      ctx.stroke();
    }

    // Oyuncu karakteri
    const blinkHide = player.invulnTimer > 0 && Math.floor(player.invulnTimer * 16) % 2 === 0;
    if (!blinkHide) {
      let pose = 'run';
      if (state.mode === 'menu') pose = 'idle';
      else if (state.mode === 'gameover') pose = 'hit';
      else if (player.isDucking && player.isGrounded) pose = 'duck';
      else if (!player.isGrounded) pose = player.vy < 0 ? 'jump' : 'fall';

      drawCharacter(
        ctx,
        state.selectedCharId,
        player.x,
        player.y,
        player.w,
        player.h,
        pose,
        player.frameTick
      );
    }

    // Parçacıklar
    state.particles.forEach((pt) => {
      ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
      ctx.fillStyle = pt.color;
      ctx.fillRect(pt.x, pt.y, pt.size, pt.size);
    });
    ctx.globalAlpha = 1;

    // Anlık bildirim yazısı
    if (state.flashTimer > 0 && state.flashMessage) {
      ctx.globalAlpha = Math.min(1, state.flashTimer * 1.4);
      ctx.font = '800 22px "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#0f172a';
      ctx.fillText(state.flashMessage, W / 2 + 2, 66 + 2);
      ctx.fillStyle = '#fde047';
      ctx.fillText(state.flashMessage, W / 2, 66);
      ctx.globalAlpha = 1;
    }

    ctx.restore();
  }

  // Ana Oyun Döngüsü
  function loop(now) {
    const dt = Math.min(0.05, (now - state.lastTime) / 1000 || 0.016);
    state.lastTime = now;

    if (state.mode === 'menu') {
      state.previewTick += dt * 7;
      renderPreviewAvatars(Math.floor(state.previewTick));
      state.bgScroll = (state.bgScroll + 60 * dt) % 960;
    } else {
      update(dt);
    }

    draw();
    requestAnimationFrame(loop);
  }

  // Klavye Kontrolleri
  window.addEventListener('keydown', (e) => {
    if (['Space', 'ArrowUp', 'ArrowDown'].includes(e.code)) {
      e.preventDefault();
    }

    if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') {
      if (state.mode === 'playing') {
        doJump();
      } else if (state.mode === 'gameover') {
        startGame();
      }
    } else if (e.code === 'ArrowDown' || e.code === 'KeyS') {
      setDuck(true);
    } else if (e.code === 'KeyP' || e.code === 'Escape') {
      if (state.mode === 'playing' || state.mode === 'paused') {
        togglePause();
      }
    }
  });

  window.addEventListener('keyup', (e) => {
    if (e.code === 'ArrowDown' || e.code === 'KeyS') {
      setDuck(false);
    }
  });

  // Canvas & Dokunmatik Kontroller
  canvas.addEventListener('pointerdown', () => {
    if (state.mode === 'playing') doJump();
  });

  const jumpTouchBtn = document.getElementById('jumpTouchBtn');
  const duckTouchBtn = document.getElementById('duckTouchBtn');

  jumpTouchBtn.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    doJump();
  });

  duckTouchBtn.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    setDuck(true);
  });
  duckTouchBtn.addEventListener('pointerup', () => setDuck(false));
  duckTouchBtn.addEventListener('pointerleave', () => setDuck(false));

  // Menü Butonları
  document.getElementById('startBtn').addEventListener('click', startGame);
  document.getElementById('restartBtn').addEventListener('click', startGame);
  document.getElementById('changeCharBtn').addEventListener('click', openMenu);
  document.getElementById('resumeBtn').addEventListener('click', togglePause);
  document.getElementById('pauseMenuBtn').addEventListener('click', openMenu);

  soundBtn.addEventListener('click', () => {
    SoundFX.enabled = !SoundFX.enabled;
    soundBtn.textContent = SoundFX.enabled ? '🔊' : '🔇';
  });

  buildCharacterCards();
  renderPreviewAvatars(0);
  state.lastTime = performance.now();
  requestAnimationFrame(loop);
})();
