/**
 * 2D Pixel-Art Karakter Tasarımı & Animasyon Motoru
 * Üç fotoğraftaki kızlardan esinlenerek hazırlanmış 32x42 piksel tabanlı 2D sprite çizici.
 */
(function (global) {
  const SPRITE_W = 32;
  const SPRITE_H = 42;
  const OUTLINE = '#17141f';

  const CHARACTERS = [
    {
      id: 'curly',
      name: 'Kıvırcık & Gözlüklü',
      subtitle: 'Kahve ceket, yuvarlak gözlük, kablolu kulaklık, bol kot & gri spor ayakkabı',
      perk: '🎧 Ritim Odağı (+%15 İçecek Puanı)',
      accent: '#a78bfa',
      homeTheme: 0,
      coinBonus: 1.15,
      jumpMultiplier: 1.0,
      shieldStart: false,
      palette: {
        skin: '#f2cbb5',
        skinShadow: '#ddb099',
        cheek: '#ee9a96',
        hair: '#1e1922',
        hairHi: '#393142',
        jacket: '#3b241d',
        jacketShadow: '#281712',
        inner: '#1a1a22',
        pants: '#4b7399',
        pantsShadow: '#375878',
        shoe: '#a8adb7',
        shoeDark: '#69707d',
        sole: '#f1f5f9',
        glasses: '#cbd5e1',
        earphone: '#f8fafc',
        bottle: '#7dd3fc',
        bottleCap: '#0284c7'
      }
    },
    {
      id: 'denim',
      name: 'Kot Ceketli Poz',
      subtitle: 'Kumral yarı toplu saç, lacivert kot ceket, krem sweat, siyah omuz çantası',
      perk: '👜 Çevik Adım (+%5 Zıplama Yüksekliği)',
      accent: '#38bdf8',
      homeTheme: 1,
      coinBonus: 1.0,
      jumpMultiplier: 1.05,
      shieldStart: false,
      palette: {
        skin: '#f4cbb4',
        skinShadow: '#deae94',
        cheek: '#f09290',
        tongue: '#e75470',
        hair: '#7c5d41',
        hairHi: '#9b7654',
        jacket: '#1e325c',
        jacketShadow: '#142240',
        button: '#d4a34a',
        sweat: '#e7dfd1',
        sweatShadow: '#cfc5b4',
        undershirt: '#ffffff',
        pants: '#4a759c',
        pantsShadow: '#35597a',
        bag: '#1c1d24',
        bagHi: '#323542',
        shoe: '#b8763c',
        shoeStripe: '#f8fafc',
        sole: '#8c5325'
      }
    },
    {
      id: 'puffer',
      name: 'Sahil & Şişme Mont',
      subtitle: 'Uzun düz koyu saç, siyah şişme mont, bordo bluz, siyah bol pantolon & bot',
      perk: '🧥 Rüzgar Kalkanı (1 Kalkanla Başlar)',
      accent: '#fb7185',
      homeTheme: 2,
      coinBonus: 1.0,
      jumpMultiplier: 1.0,
      shieldStart: true,
      palette: {
        skin: '#f3cbb6',
        skinShadow: '#deb19a',
        cheek: '#ec9696',
        hair: '#1f181c',
        hairHi: '#3d3038',
        jacket: '#1e2028',
        jacketHi: '#333745',
        jacketLine: '#101116',
        inner: '#6e1d2b',
        innerShadow: '#50131e',
        pants: '#171920',
        pantsHi: '#272b36',
        shoe: '#111217',
        sole: '#2c303a'
      }
    }
  ];

  // Offscreen piksel kanvas havuzu (performans için her karakter+poz önbelleğe alınır)
  const spriteCache = new Map();

  function p(ctx, x, y, w, h, color) {
    ctx.fillStyle = color;
    ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
  }

  function drawOutlinedRect(ctx, x, y, w, h, fill, outline = OUTLINE) {
    p(ctx, x - 1, y, w + 2, h, outline);
    p(ctx, x, y - 1, w, h + 2, outline);
    p(ctx, x, y, w, h, fill);
  }

  function drawCharacterToOffscreen(char, pose, frameTick) {
    const c = document.createElement('canvas');
    c.width = SPRITE_W;
    c.height = SPRITE_H;
    const ctx = c.getContext('2d');
    ctx.imageSmoothingEnabled = false;

    const pal = char.palette;
    const isDuck = pose === 'duck';
    const isJump = pose === 'jump';
    const isFall = pose === 'fall';
    const isHit = pose === 'hit';

    // Koşu döngüsü (4 adım)
    let bobY = 0;
    let legL = 0;
    let legR = 0;
    let armSwing = 0;
    let hairBounce = 0;

    if (pose === 'run') {
      const f = frameTick % 4;
      if (f === 0) {
        bobY = -1;
        legL = -3;
        legR = 3;
        armSwing = 2;
        hairBounce = -1;
      } else if (f === 1) {
        bobY = 0;
        legL = -1;
        legR = 1;
        armSwing = 0;
        hairBounce = 0;
      } else if (f === 2) {
        bobY = -1;
        legL = 3;
        legR = -3;
        armSwing = -2;
        hairBounce = -1;
      } else {
        bobY = 0;
        legL = 1;
        legR = -1;
        armSwing = 0;
        hairBounce = 0;
      }
    } else if (pose === 'idle') {
      bobY = frameTick % 2 === 0 ? 0 : -1;
      hairBounce = bobY;
    } else if (isJump) {
      bobY = -1;
      legL = -2;
      legR = 2;
      armSwing = -3;
      hairBounce = -2;
    } else if (isFall) {
      bobY = 0;
      legL = 2;
      legR = -1;
      armSwing = -2;
      hairBounce = -2;
    } else if (isDuck) {
      bobY = 9;
      legL = -2;
      legR = 3;
      armSwing = 2;
      hairBounce = 1;
    }

    const cx = 16; // Merkez X
    const headY = 4 + bobY;
    const torsoY = isDuck ? 15 + bobY - 1 : 15 + bobY;
    const hipY = isDuck ? 24 + bobY - 2 : 26 + bobY;

    // 1. ARKA SAÇ KATMANI (kafa arkasından sarkan kısım)
    if (char.id === 'curly') {
      // Kabarık kıvırcık arka saç kümesi
      drawOutlinedRect(ctx, cx - 7, headY + 1 + hairBounce, 14, 12, pal.hair);
      p(ctx, cx - 8, headY + 3 + hairBounce, 2, 7, pal.hair);
      p(ctx, cx + 6, headY + 3 + hairBounce, 2, 6, pal.hair);
      // Kıvırcık doku vurguları
      p(ctx, cx - 7, headY + 4 + hairBounce, 1, 2, pal.hairHi);
      p(ctx, cx - 5, headY + 11 + hairBounce, 2, 2, pal.hair);
    } else if (char.id === 'denim') {
      // Yarım toplu kumral arka saç / atkuyruğu ucu
      drawOutlinedRect(ctx, cx - 6, headY + 1, 11, 9, pal.hair);
      drawOutlinedRect(ctx, cx - 8, headY + 5 + hairBounce, 4, 7, pal.hair);
      p(ctx, cx - 7, headY + 6 + hairBounce, 2, 4, pal.hairHi);
    } else if (char.id === 'puffer') {
      // Uzun düz koyu saç (rüzgarda arkaya savrulur)
      const tailShift = isDuck ? -3 : (pose === 'run' || isJump ? -2 : 0);
      drawOutlinedRect(ctx, cx - 6, headY + 1, 12, 11, pal.hair);
      drawOutlinedRect(ctx, cx - 7 + tailShift, headY + 9 + hairBounce, 5, 13, pal.hair);
      p(ctx, cx - 6 + tailShift, headY + 11 + hairBounce, 2, 8, pal.hairHi);
    }

    // 2. ARKA KOL (Koşarken vücut arkasında kalan kol)
    const backArmX = cx - 5 - Math.floor(armSwing / 2);
    const backArmY = torsoY + 1 + (isJump ? -2 : 0);
    if (char.id === 'puffer') {
      drawOutlinedRect(ctx, backArmX, backArmY, 3, 7, pal.jacket);
    } else {
      drawOutlinedRect(ctx, backArmX, backArmY, 3, 7, pal.jacket);
    }
    p(ctx, backArmX, backArmY + 7, 2, 2, pal.skin);

    // 3. BACAKLAR VE AYAKKABILAR
    if (isDuck) {
      // Eğilme/kayma pozisyonunda bacaklar
      drawOutlinedRect(ctx, cx - 5, hipY, 5, 5, pal.pants);
      drawOutlinedRect(ctx, cx + 1, hipY + 1, 6, 4, pal.pantsShadow);
      // Ayakkabılar
      drawOutlinedRect(ctx, cx - 6, hipY + 5, 5, 3, pal.shoe);
      p(ctx, cx - 6, hipY + 7, 5, 1, pal.sole);
      drawOutlinedRect(ctx, cx + 3, hipY + 4, 5, 3, pal.shoe);
      p(ctx, cx + 3, hipY + 6, 5, 1, pal.sole);
    } else {
      // Normal / koşu / zıplama bacakları
      const leftHipX = cx - 4 + Math.round(legL * 0.6);
      const rightHipX = cx + 1 + Math.round(legR * 0.6);
      const leftKneeLift = legL < -1 ? -2 : 0;
      const rightKneeLift = legR < -1 ? -2 : 0;

      // Arka bacak (sol bacak)
      drawOutlinedRect(ctx, leftHipX, hipY, 4, 8 + leftKneeLift, pal.pantsShadow);
      // Ön bacak (sağ bacak)
      drawOutlinedRect(ctx, rightHipX, hipY, 4, 8 + rightKneeLift, pal.pants);

      // Kot dikiş/katlama detayı
      if (char.id === 'denim') {
        p(ctx, rightHipX, hipY + 6 + rightKneeLift, 4, 2, '#6c92b6');
      }

      // Ayakkabılar
      const shoeLY = hipY + 8 + leftKneeLift;
      const shoeRY = hipY + 8 + rightKneeLift;

      drawOutlinedRect(ctx, leftHipX - 1, shoeLY, 5, 3, pal.shoeDark || pal.shoe);
      p(ctx, leftHipX - 1, shoeLY + 2, 5, 1, pal.sole);

      drawOutlinedRect(ctx, rightHipX, shoeRY, 6, 3, pal.shoe);
      p(ctx, rightHipX, shoeRY + 2, 6, 1, pal.sole);
      if (char.id === 'denim') {
        p(ctx, rightHipX + 2, shoeRY + 1, 2, 1, pal.shoeStripe);
      } else if (char.id === 'curly') {
        p(ctx, rightHipX + 2, shoeRY + 1, 1, 1, '#f8fafc');
      }
    }

    // 4. GÖVDE VE KIYAFETLER
    if (char.id === 'curly') {
      // Siyah iç tişört + açık kahverengi düğmeli overshirt
      drawOutlinedRect(ctx, cx - 4, torsoY, 8, 10, pal.inner);
      // Ceket ön panelleri
      drawOutlinedRect(ctx, cx - 5, torsoY, 4, 11, pal.jacket);
      drawOutlinedRect(ctx, cx + 2, torsoY, 4, 11, pal.jacket);
      // Yaka ve küçük düğmeler
      p(ctx, cx - 3, torsoY + 2, 1, 1, '#9ca3af');
      p(ctx, cx - 3, torsoY + 5, 1, 1, '#9ca3af');
      // Beyaz kablolu kulaklık gövdeden aşağı sarkar!
      p(ctx, cx + 1, torsoY, 1, 6, pal.earphone);
      p(ctx, cx, torsoY + 6, 1, 3, pal.earphone);
    } else if (char.id === 'denim') {
      // Krem sweatshirt + beyaz iç tişört ucu + lacivert kot ceket
      drawOutlinedRect(ctx, cx - 4, torsoY, 8, 10, pal.sweat);
      p(ctx, cx - 4, torsoY + 9, 8, 1, pal.undershirt); // alttan beyaz tişört detayı
      // Lacivert kot ceket kanatları
      drawOutlinedRect(ctx, cx - 5, torsoY, 3, 10, pal.jacket);
      drawOutlinedRect(ctx, cx + 2, torsoY, 4, 10, pal.jacket);
      p(ctx, cx + 2, torsoY + 2, 1, 1, pal.button);
      p(ctx, cx + 2, torsoY + 5, 1, 1, pal.button);
      p(ctx, cx + 2, torsoY + 8, 1, 1, pal.button);
      // Siyah omuz çantası askısı ve gövdesi
      p(ctx, cx - 3, torsoY, 2, 8, pal.bag);
      drawOutlinedRect(ctx, cx - 7, torsoY + 5, 5, 7, pal.bag);
      p(ctx, cx - 6, torsoY + 6, 3, 2, pal.bagHi);
    } else if (char.id === 'puffer') {
      // Bordo iç bluz + siyah şişme mont (kapitone bölmeli)
      drawOutlinedRect(ctx, cx - 4, torsoY, 8, 10, pal.inner);
      // Puffer yan kısımları (biraz daha dolgun)
      drawOutlinedRect(ctx, cx - 6, torsoY, 4, 9, pal.jacket);
      drawOutlinedRect(ctx, cx + 2, torsoY, 5, 9, pal.jacket);
      // Kapitone yatay çizgiler ve parlama
      p(ctx, cx - 5, torsoY + 3, 3, 1, pal.jacketLine);
      p(ctx, cx - 5, torsoY + 6, 3, 1, pal.jacketLine);
      p(ctx, cx + 3, torsoY + 3, 3, 1, pal.jacketLine);
      p(ctx, cx + 3, torsoY + 6, 3, 1, pal.jacketLine);
      p(ctx, cx + 3, torsoY + 1, 2, 1, pal.jacketHi);
    }

    // 5. ÖN KOL VE AKSESUAR
    const frontArmX = cx - 1 + Math.floor(armSwing * 0.7);
    const frontArmY = torsoY + 1 + (isJump ? -2 : 0);
    drawOutlinedRect(ctx, frontArmX, frontArmY, 3, 7, char.id === 'puffer' ? pal.jacket : pal.jacket);
    p(ctx, frontArmX, frontArmY + 7, 3, 2, pal.skin);

    if (char.id === 'curly') {
      // Elinde küçük mavi kapaklı su şişesi
      drawOutlinedRect(ctx, frontArmX + 2, frontArmY + 6, 2, 4, pal.bottle);
      p(ctx, frontArmX + 2, frontArmY + 5, 2, 1, pal.bottleCap);
    }

    // 6. KAFA VE YÜZ (Sağa doğru koşu profili / yarı profil)
    drawOutlinedRect(ctx, cx - 4, headY + 2, 9, 9, pal.skin);
    // Yüz gölgesi
    p(ctx, cx - 4, headY + 9, 8, 2, pal.skinShadow);
    // Yanak allığı
    p(ctx, cx + 1, headY + 7, 2, 1, pal.cheek);

    // Gözler
    if (isHit) {
      // X şeklinde göz
      p(ctx, cx + 1, headY + 5, 1, 1, OUTLINE);
      p(ctx, cx + 3, headY + 5, 1, 1, OUTLINE);
      p(ctx, cx + 2, headY + 6, 1, 1, OUTLINE);
    } else {
      p(ctx, cx + 1, headY + 5, 1, 2, OUTLINE);
      p(ctx, cx + 3, headY + 5, 1, 2, OUTLINE);
    }

    // Ağız / İfade
    if (char.id === 'denim' && !isHit) {
      // Asansör fotoğrafındaki neşeli dil çıkarma pozu!
      p(ctx, cx + 2, headY + 9, 2, 1, pal.tongue);
    } else if (isHit) {
      p(ctx, cx + 2, headY + 9, 2, 1, OUTLINE);
    } else {
      p(ctx, cx + 2, headY + 9, 2, 1, '#b86b66');
    }

    // Karakter-özel yüz & üst saç detayları
    if (char.id === 'curly') {
      // Kıvırcık ön perçem & tepe bukleleri
      drawOutlinedRect(ctx, cx - 5, headY - 1, 11, 4, pal.hair);
      p(ctx, cx + 3, headY + 2, 3, 2, pal.hair);
      p(ctx, cx - 3, headY, 2, 1, pal.hairHi);
      p(ctx, cx + 1, headY, 2, 1, pal.hairHi);
      // İnce yuvarlak gözlük çerçevesi
      p(ctx, cx, headY + 4, 5, 1, pal.glasses);
      p(ctx, cx, headY + 7, 5, 1, pal.glasses);
      p(ctx, cx + 2, headY + 5, 1, 2, pal.glasses);
      // Kulak içi kulaklık
      p(ctx, cx - 1, headY + 7, 1, 3, pal.earphone);
    } else if (char.id === 'denim') {
      // Ortadan ayrılmış kumral ön saç
      drawOutlinedRect(ctx, cx - 5, headY, 10, 3, pal.hair);
      p(ctx, cx + 3, headY + 2, 2, 2, pal.hair);
      p(ctx, cx - 2, headY + 1, 4, 1, pal.hairHi);
    } else if (char.id === 'puffer') {
      // Düz siyah saç üstü ve yan tutam
      drawOutlinedRect(ctx, cx - 5, headY, 10, 3, pal.hair);
      p(ctx, cx - 4, headY + 2, 2, 6, pal.hair);
      p(ctx, cx - 2, headY + 1, 5, 1, pal.hairHi);
    }

    return c;
  }

  function getSprite(charId, pose, frameTick) {
    const key = `${charId}_${pose}_${pose === 'run' || pose === 'idle' ? frameTick : 0}`;
    if (spriteCache.has(key)) {
      return spriteCache.get(key);
    }
    const char = CHARACTERS.find((c) => c.id === charId) || CHARACTERS[0];
    const sprite = drawCharacterToOffscreen(char, pose, frameTick);
    spriteCache.set(key, sprite);
    return sprite;
  }

  function drawCharacter(ctx, charId, x, y, w, h, pose, frameTick) {
    const sprite = getSprite(charId, pose, frameTick);
    const prevSmooth = ctx.imageSmoothingEnabled;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(sprite, Math.round(x), Math.round(y), Math.round(w), Math.round(h));
    ctx.imageSmoothingEnabled = prevSmooth;
  }

  global.GirlSprites = {
    CHARACTERS,
    SPRITE_W,
    SPRITE_H,
    drawCharacter
  };
})(window);
