/** Bunki Sky, seventh engine: THE WORLD UNDER THE HAND.
 *
 * This file is Star Sky 6's world (../star6/sky-world.js) with one thing changed at its root and what follows from
 * it. It is loaded in that file's place, with Star Sky 6's own renderer (../star6/sky.js: the printed dome, the sea
 * of clouds, the moon, the eleven looks), its own web of words (../star6/sky-web.js), its own stars, river of kana
 * and radical masks, and the wall of every kanji beside it (./wall.js). `diff ../star6/sky-world.js sky-world.js`
 * shows every change; each is marked "(star7)" where it stands.
 * SINCE 27 NOVEMBER 2026 THIS FILE IS ITS OWN SOURCE AND IS EDITED DIRECTLY. Until then it was generated from Star Sky
 * 6's world by 22 patch files of string replacements (kept as history outside the repo); one stray line comment in
 * one patch kept four orders dead for 18 hours. Many statements here share one line: a note added inside a line is a
 * block comment, never a line comment, or it swallows the rest of that line.
 *
 * WHAT CHANGED, AND WHY (John, 26 November 2026: "spread my fingers and squeeze into that one kanji ... very 3D";
 * the note of that night: keep everything Star Sky 6 looks like, give it the exact hand, real stages of nearness):
 *   No lens. Star Sky 6 drew the family in the middle of the view large and the others small, and changed that as
 *     the eye turned and for a third of a second after the hand had stopped. Here every family is one body of one
 *     size with a real place in the sky (respace, famPlace, starStand): what is nearer is larger for that reason
 *     alone. What is left of the lens is LIGHT: the family he faces, or points at, is lit (starLens).
 *   The hand is exact. A pinch makes what is held larger by exactly as much as the fingers spread and keeps it
 *     under them, solved in the frame the fingers moved in (zoomSolve); two fingers carry what they took as far as
 *     they go; Option and two fingers swing the view about what is held (orbitAbout); when the hand stops,
 *     everything stops. A character is as large as it is near, one to one (starSize).
 *   Nearness has stages. Far: the whole ring round the zenith. Then families as figures; then their kanji and
 *     words. A kanji brought past 112 px is framed where it stands, with its reading, its meaning, what it is made
 *     of and its words (starSelHere: Star Sky 6's own framing, reached without a flight). No kanji is drawn larger
 *     than 320 px: past that the fingers' spread opens the kanji itself, paper from it and the kanji in ink on the
 *     paper, and then its page (starDive, diveDraw). The eye does not move: closing the page returns to the place.
 * Measured by tools/sky7-hand-probe.mjs on what is drawn, frame by frame.
 *
 * What follows is Star Sky 6's own head. */
/* 宙 — the words in the sky: data, text atlases, the drifting field, the camera, and the hand.
 * Loaded after sky.js; sky.js calls BunkiSkyWorld(api, options) once the graphics context exists.
 * The constellation (a word opened into its characters) lives in sky-web.js and hooks in through W.web. */
(function () {
  'use strict';
  const T = window.BunkiSky.tools, clamp = T.clamp, lerp = T.lerp, smooth = T.smooth, spring = T.spring;

  /* depth by level: front = the learner's own words, then common words near, rare words deep */
  const ZR = { f: [330, 520], 5: [640, 860], 4: [900, 1120], 3: [1180, 1520], 2: [1640, 2100], 1: [2250, 3000], 0: [1640, 3000] };
  const RE = 2546;                  // radius of the circle the eye travels, inside the ring of words (= one turn of the data's order)
  const YS = 1.7;                   // the ring is taller than the old sheet: more above and below to look at
  const WS = 12.85;                 // a word's letter height in world units
  const BASE_PX = 18;               // far words: one sheet of every deep word at this size (device pixels)
  const BUCKETS = [26, 34, 44, 58, 76, 100, 132, 176];
  const FONT_W = (px) => `800 ${px}px "Shippori Mincho B1", "Noto Serif JP", serif`;
  const FONT_K = (px) => `400 ${px}px "Yuji Syuku", "Shippori Mincho B1", "Noto Serif JP", serif`;
  const FONT_E = (px) => `italic 400 ${px}px "Noto Serif", "Shippori Mincho B1", serif`;
  /* a radical written in its side form is the same radical: 氵 is 水 */
  const VARIANT = { '灬': '火', '氵': '水', '氺': '水', '忄': '心', '⺗': '心', '扌': '手', '亻': '人', '刂': '刀', '犭': '犬', '礻': '示', '衤': '衣', '飠': '食', '艹': '艸', '辶': '辵', '罒': '网', '⺮': '竹', '糹': '糸', '訁': '言', '釒': '金', '牜': '牛' };

  /* ------------------------------------------------------------------ the radicals, in the order of the ring (部)
   * A radical is the part a dictionary files a character under; it usually hints at what the character is about.
   * In the 部 order the ring runs realm by realm in the order written here, and inside a realm from left to right,
   * so neighbours belong together. Each radical is written in its full form, as the data stores it; its side forms
   * (VARIANT above: 氵 is 水) stand with it and carry one name. `|` only groups a line for the reader.
   * A radical the data uses that is missing here goes to the end of the last realm (W.mOrder.unlisted names it). */
  const REALMS = [
    { mark: '人', en: 'people and the body', ja: '人と体', rads: '人 儿 女 子 父 毋 老 士 臣 氏 己 自 | 身 尸 肉 骨 血 歹 疒 | 足 止 走 立 尢 癶 夂 夊 舛 | 頁 首 面 目 見 耳 鼻 髟 齒 舌' },
    { mark: '言', en: 'speech, heart and mind', ja: '言葉と心', rads: '口 欠 言 曰 音 文 | 心 | 示 鬼 卜' },
    { mark: '手', en: 'the hand and what it does', ja: '手とその働き', rads: '手 又 寸 廾 爪 勹 支 攵 聿 力' },
    { mark: '水', en: 'water, fire, earth, sky and colours', ja: '水・火・土・空・色', rads: '水 冫 巛 雨 气 風 | 火 | 土 田 山 石 厂 阜 谷 穴 金 玉 | 日 月 夕 | 白 赤 靑 黃 黑 玄 色' },
    { mark: '木', en: 'plants and animals', ja: '草木と生き物', rads: '生 木 片 竹 艸 | 牛 羊 馬 犬 豕 鹿 虍 鼠 | 鳥 隹 飛 羽 | 魚 貝 虫 | 角 彐 毛 皮' },
    { mark: '糸', en: 'thread, cloth and food', ja: '糸・布・食べ物', rads: '革 糸 幺 麻 巾 衣 疋 | 禾 米 麥 豆 食 酉 甘 辛 香 鹵 鬯' },
    { mark: '宀', en: 'houses, tools, weapons and roads', ja: '家・道具・武器・道', rads: '皿 缶 瓦 臼 斗 匕 | 工 用 耒 网 鼓 卩 | 斤 刀 弓 矢 弋 戈 矛 殳 | 宀 冖 襾 亠 广 戶 門 囗 冂 匸 凵 几 | 車 舟 | 行 彳 辵 廴 方 邑 里' },
    { mark: '一', en: 'numbers, strokes, sizes and other marks', ja: '数・線・大きさ・しるし', rads: '一 二 八 十 | 丨 丶 丿 乙 亅 厶 彡 | 小 大 長 高 | 比 齊 非 无 而 釆 | 入 至 干 辰 艮' },
  ];
  /* What a sign says where the stored words fall short. also: the side form the characters carry when the data files
   * them under the full form only (狭 carries 犭, filed under 犬); full: the characters of the group that are written
   * with the full form all the same. en: a plain meaning where the data has none or a misleading one. jn: the Japanese
   * name of the radical where the stored one misleads (夕 is stored as た, the name of 田). ja: a plain hint for a
   * radical whose Japanese name does not say what it is about. */
  const RAD_SAY = {
    '毋': { en: 'mother, do not' }, '老': { also: '耂', full: '老', en: 'old' }, '士': { en: 'samurai, scholar' }, '身': { en: 'body' }, '尸': { en: 'body lying down (corpse)', jn: 'しかばね' }, '肉': { also: '月', full: '肉腐', en: 'flesh', jn: 'にくづき', ja: '体' }, '骨': { en: 'bone' }, '疒': { ja: '病気' },
    '足': { en: 'foot, leg' }, '立': { en: 'stand' }, '尢': { en: 'bent leg' }, '夊': { en: 'go slowly' }, '舛': { en: 'feet turned apart' }, '儿': { ja: '人の足' },
    '頁': { ja: '頭' }, '首': { en: 'head, neck' }, '面': { en: 'face' }, '髟': { en: 'long hair' }, '欠': { en: 'yawn, lack' }, '言': { en: 'speech', jn: 'ごんべん' }, '文': { en: 'writing, pattern' },
    '又': { en: 'right hand, again' }, '寸': { en: 'thumb, inch' }, '爪': { en: 'claw, grasping hand' }, '攵': { ja: '打つ' },
    '冫': { ja: '氷' }, '气': { en: 'air, steam' }, '土': { en: 'earth' }, '阜': { also: '阝', en: 'hill (阝 on the left)', jn: 'こざとへん', ja: '丘 · 左の阝' }, '穴': { en: 'hole, cave' }, '玉': { also: '王', full: '玉' },
    '日': { en: 'sun, day' }, '月': { en: 'moon' }, '夕': { jn: 'ゆうべ' }, '靑': { en: 'blue, green' }, '黃': { en: 'yellow' }, '玄': { en: 'dark, mysterious' },
    '片': { en: 'slice of wood' }, '竹': { also: '⺮', full: '竹' }, '艸': { ja: '草' }, '犬': { also: '犭', full: '犬状献獣', en: 'dog, beast' }, '隹': { en: 'small bird', ja: '鳥' },
    '貝': { en: 'shell, money', ja: 'お金' }, '角': { en: 'horn, angle' }, '毛': { en: 'hair, fur' }, '皮': { en: 'skin' },
    '巾': { en: 'cloth', ja: '布' }, '疋': { en: 'roll of cloth' }, '禾': { ja: '穀物' }, '麥': { en: 'wheat' }, '食': { en: 'food, eat' }, '酉': { ja: '酒' }, '甘': { jn: 'あまい' }, '香': { en: 'fragrance' },
    '缶': { en: 'jar' }, '斗': { en: 'ladle, measure' }, '匕': { en: 'spoon (a person turned round)', jn: 'さじのひ' }, '工': { en: 'work, craft', jn: 'たくみ' }, '用': { en: 'use' }, '卩': { en: 'seal, stamp' }, '矢': { en: 'arrow' }, '戈': { jn: 'ほこづくり' }, '矛': { en: 'spear', jn: 'ほこへん' }, '弋': { en: 'arrow on a cord' },
    '宀': { ja: '屋根' }, '襾': { en: 'cover, west' }, '广': { ja: '建物' }, '戶': { en: 'door' }, '囗': { ja: '囲い' }, '冂': { en: 'frame' }, '匸': { en: 'hiding place' },
    '車': { en: 'cart, car' }, '行': { en: 'go, crossroads' }, '彳': { ja: '道を行く' }, '辵': { en: 'walk, road', ja: '道を行く' }, '邑': { also: '阝', en: 'town (阝 on the right)', ja: '村・町 · 右の阝' }, '里': { en: 'village' },
    '乙': { en: 'second, bent' }, '彡': { en: 'hair strokes, pattern' }, '小': { also: '⺌', full: '小少尖営厳' }, '非': { en: 'not' }, '齊': { en: 'even, alike' }, '至': { en: 'arrive' }, '干': { en: 'dry, shield' }, '艮': { en: 'stop, northeast' },
  };
  /* THE RADICAL CORRECTIONS. The data files these 32 characters under a radical that neither the Kangxi tradition nor
   * Kanjipedia gives them (it follows Nelson's dictionary or the old form). Until the data is corrected at its source,
   * the sky files each under the radical written here: the form the character carries, as the data names that part.
   * (冒 単 巣: Kanjipedia gives 曰 ⺍ ⺍; the Kangxi radical is taken, because ⺍ is not a radical of this table.) */
  const RAD_FIX = { '酒': '酉', '鳴': '鳥', '順': '頁', '頼': '頁', '頃': '頁', '疑': '疋', '改': '攵', '攻': '攵', '帰': '巾', '邪': '邑', '州': '巛', '再': '冂', '歪': '止', '兎': '儿', '及': '又', '眉': '目', '嘗': '口', '煎': '灬', '匙': '匕', '粥': '米', '斡': '斗', '壮': '士', '壬': '士', '壷': '士', '蛋': '虫', '蜜': '虫', '処': '几', '為': '灬', '争': '亅', '冒': '冂', '単': '十', '巣': '巛' };

  /* (star7) the threshold: paper opening from the kanji that is entered, and that kanji in ink on it (see diveDraw) */
  window.BunkiSky.css(`
  .dive7 { position: absolute; inset: 0; z-index: 6; pointer-events: none; display: none; }
  .dive7 canvas { position: absolute; display: block; }
  `);
  window.BunkiSkyWorld = function (api, opt) {
    const { S, gl, P, wrap, canvas } = api;
    let OPEN_IN = 'star';   // the order the sky opens in: 星, the stars (lead, 2026-11-12 18:23); 形 where the file of the stars is missing. 'mean' is the key of the radical groups 部
    const W = api.W = { ready: false, D: null, n: 0, nk: 0, opt, lens: OPEN_IN };
    /* (level-up, 27 Nov 2026) THE NEXT LOOK AND MOVEMENT stand behind a switch while they are a study: ?look=next turns them on for this tab (kept in the tab's own session
     * storage), any other ?look= turns them off again. Without the switch not one line of them runs and the sky is the trunk's own. */
    const NEXT = (() => { try { const q = new URLSearchParams(location.search).get('look'); if (q === 'next') sessionStorage.setItem('bunki-sky-look', 'next'); else if (q != null) sessionStorage.removeItem('bunki-sky-look'); return sessionStorage.getItem('bunki-sky-look') === 'next'; } catch (err) { return false; } })();
    W.next = NEXT; if (NEXT) wrap.classList.add('next7');
    { let q = null; try { q = new URLSearchParams(location.search); } catch (err) { q = null; } const num = (k, d) => { const v = q ? parseFloat(q.get(k)) : NaN; return isFinite(v) ? v : d; }, two = (q && q.get('inkn') ? q.get('inkn') : '').split(',').map(parseFloat); W.inkK7 = num('ink', 0.72); W.inkW7 = num('inkw', 0.115); W.inkN7 = two.length === 2 && isFinite(two[0]) && isFinite(two[1]) ? two : [64, 122]; }   /* (the next look's ink: how deep the red is taken, how heavy the brush is against the family's size, and between which sizes it thins away) */   /* (the page elements over the sky read this class: see sky-web.js) */

    const wrapX = (dx, L) => { dx %= L; if (dx > L / 2) dx -= L; else if (dx < -L / 2) dx += L; return dx; };

    /* ------------------------------------------------------------ text atlases */
    const scratch = document.createElement('canvas'); scratch.width = 4096; scratch.height = 1024;   /* (star7: tall enough to cut a kanji at the end of the way in, 320 px on a screen of two device pixels to one; Star Sky 6 never cut one taller than 104) */
    const sx2 = scratch.getContext('2d', { willReadFrequently: true });
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    const maxTex = gl.getParameter(gl.MAX_TEXTURE_SIZE);
    const BASE_N = maxTex >= 4096 ? 4096 : 2048;
    const tBase = api.mkTex(BASE_N, BASE_N, gl.R8, gl.RED, gl.UNSIGNED_BYTE, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAX_LEVEL, 3);
    const tGhost = api.mkTex(2048, 2048, gl.R8, gl.RED, gl.UNSIGNED_BYTE, gl.LINEAR_MIPMAP_LINEAR);
    const tRad = api.mkTex(2048, 2048, gl.R8, gl.RED, gl.UNSIGNED_BYTE, gl.LINEAR_MIPMAP_LINEAR), RAD_CELL = 128;   // every radical group's own glyph, small: the sky writes it in light behind its family (see lightFamilies and FS_SKY)
    const NEAR_N = 2048;
    const near = [0, 1].map(() => ({ tex: api.mkTex(NEAR_N, NEAR_N, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, gl.LINEAR_MIPMAP_LINEAR), gen: 1, shelves: [], y: 0, dirty: false }));
    for (const pg of near) { gl.bindTexture(gl.TEXTURE_2D, pg.tex); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAX_LEVEL, 4); gl.generateMipmap(gl.TEXTURE_2D); }
    let cur = 0;
    const sprites = new Map();       // key -> { page, gen, x, y, w, h, px, used }
    const wanted = [];               // sprite requests for this frame: [priority, key, text, fontKind, px, marks]

    function alloc(w, h) {
      for (let pass = 0; pass < 2; pass += 1) {
        const pg = near[cur];
        for (const sh of pg.shelves) if (sh.h === h && sh.x + w <= NEAR_N) { const x = sh.x; sh.x += w; return { page: cur, gen: pg.gen, x, y: sh.y }; }
        if (pg.y + h <= NEAR_N) { const sh = { y: pg.y, h, x: w }; pg.shelves.push(sh); pg.y += h; return { page: cur, gen: pg.gen, x: 0, y: sh.y }; }
        cur = 1 - cur; const fresh = near[cur]; fresh.gen += 1; fresh.shelves = []; fresh.y = 0; W.sheetTurns = (W.sheetTurns || 0) + 1;   // the other sheet starts again; this one stays readable (star6: counted, so a check can tell when it happened)
      }
      return null;
    }
    /* (2026-11-24) THE RADICAL INSIDE THE CHARACTER. sky-radmask.json (W.radM, built by tools/build_sky_radical_masks.py from KanjiVG's own groups) says, for each kanji, which part of its
     * box belongs to the radical its constellation is named for. A kanji cut with the mark ['r' + k] has that part in the green channel and the rest in the red one, so the label that
     * writes it can give the radical its own colour (pushLabel's mark): the figure's vermilion, in the family that leads and in a touched star. The map is laid over the box of the ink
     * as it was printed, so it fits whatever face the character is cut in. Without the file every character is in one colour, as before. */
    const radCache = new Map(), radMk = [];
    const radMarks = (k) => (W.radM && W.radM[k] ? radMk[k] || (radMk[k] = ['r' + k]) : null);
    W.radMarks = radMarks;
    /* (2026-11-25) Two looks write the figure in the shell white of their own characters (朱, 板). A radical cannot be told by its colour there, so the rest of the character steps back and the radical
     * is its lit part. radNear: 1 where the figure's colour is the text's own, 0 where it is clearly another colour (the nine looks with a red figure: nothing changes in them). */
    let radNearPal = null, radNearK = 0;
    const radNear = () => { const p = S.pal; if (p && p !== radNearPal) { radNearPal = p; radNearK = 1 - smooth(0.16, 0.42, Math.hypot(p.cord[0] - p.text[0], p.cord[1] - p.text[1], p.cord[2] - p.text[2])); } return radNearK; };
    W.radNear = radNear;
    const bodC = [1, 1, 1], anD = [1, 1, 1], anE = [1, 1, 1];   // (for the opened family, sky-web.js: every character of a radical's family shows the part it shares)
    function radGrid(k) {
      const M = W.radM; if (!M || !M[k]) return null; if (M[k] === '1') return 1; let g = radCache.get(k); if (g) return g;
      const G = W.radG, bin = atob(M[k]); g = new Uint8Array(G * G); for (let i = 0; i < G * G; i += 1) g[i] = (bin.charCodeAt(i >> 3) >> (7 - (i & 7))) & 1; radCache.set(k, g); return g;
    }
    function radSplit(img, w, h, g) {
      const p = img.data; if (g === 1) { for (let i = 0; i < p.length; i += 4) { p[i + 1] = p[i]; p[i] = 0; } return; }   // the character is the radical itself: all of it
      let x0 = w, y0 = h, x1 = -1, y1 = -1; for (let y = 0; y < h; y += 1) for (let x = 0, i = y * w * 4; x < w; x += 1, i += 4) if (p[i] > 40) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
      if (x1 <= x0 || y1 <= y0) return; const G = W.radG, kx = G / (x1 - x0 + 1), ky = G / (y1 - y0 + 1), at = (cx, cy) => g[Math.min(G - 1, Math.max(0, cy)) * G + Math.min(G - 1, Math.max(0, cx))];
      for (let y = y0; y <= y1; y += 1) { const fy = (y - y0 + 0.5) * ky - 0.5, iy = Math.floor(fy), ty = fy - iy;
        for (let x = x0, i = (y * w + x0) * 4; x <= x1; x += 1, i += 4) { const v = p[i]; if (!v) continue; const fx = (x - x0 + 0.5) * kx - 0.5, ix = Math.floor(fx), tx = fx - ix;
          let m = (at(ix, iy) * (1 - tx) + at(ix + 1, iy) * tx) * (1 - ty) + (at(ix, iy + 1) * (1 - tx) + at(ix + 1, iy + 1) * tx) * ty; m = m <= 0.3 ? 0 : m >= 0.7 ? 1 : (m - 0.3) / 0.4; m = m * m * (3 - 2 * m);   // (the border between the two inks is narrower than a cell of the map)
          p[i + 1] = Math.round(v * m); p[i] = Math.round(v * (1 - m)); } }
    }
    /** Draw one label into the near atlas. marks: indices of characters drawn into the green channel; or ['r' + k]: the one kanji k, its radical's part in the green channel (see above). */
    function makeSprite(key, text, kind, px, marks) {
      const pad = 12, font = kind === 'k' ? FONT_K(px) : kind === 'e' ? FONT_E(px) : FONT_W(px);
      sx2.font = font; sx2.textBaseline = 'alphabetic';
      const tw = Math.ceil(sx2.measureText(text).width);
      const w = Math.min(scratch.width, tw + pad * 2), h = Math.min(scratch.height, Math.ceil(px * 1.30) + pad * 2);
      const slot = alloc(w, h); if (!slot) return null;
      sx2.globalCompositeOperation = 'source-over'; sx2.fillStyle = '#000'; sx2.fillRect(0, 0, w, h);
      sx2.globalCompositeOperation = 'lighter'; sx2.font = font;
      const by = pad + px * 1.02;
      const rk = marks && marks.length === 1 && typeof marks[0] === 'string' ? +marks[0].slice(1) : -1;
      if (rk >= 0) { sx2.fillStyle = '#ff0000'; sx2.fillText(text, pad, by); }
      else if (marks && marks.length) { let x = pad; const chars = Array.from(text); for (let i = 0; i < chars.length; i += 1) { sx2.fillStyle = marks.includes(i) ? '#00ff00' : '#ff0000'; sx2.fillText(chars[i], x, by); x += sx2.measureText(chars[i]).width; } }
      else { sx2.fillStyle = '#ff0000'; sx2.fillText(text, pad, by); }
      const img = sx2.getImageData(0, 0, w, h); if (rk >= 0) { const g = radGrid(rk); if (g) radSplit(img, w, h, g); }
      gl.bindTexture(gl.TEXTURE_2D, near[slot.page].tex); gl.texSubImage2D(gl.TEXTURE_2D, 0, slot.x, slot.y, gl.RGBA, gl.UNSIGNED_BYTE, img);
      near[slot.page].dirty = true;
      const sp = { page: slot.page, gen: slot.gen, x: slot.x, y: slot.y, w, h, px, tw, used: S.frame };
      sprites.set(key, sp); return sp;
    }
    const CUT_MAX = Math.floor((scratch.height - 24) / 1.3) - 2;   // (star7) the tallest type the scratch canvas holds whole
    const alive = (sp) => sp && near[sp.page].gen === sp.gen;
    const bucketFor = (devPx) => { for (const b of BUCKETS) if (b >= devPx * 0.97) return b; return BUCKETS[BUCKETS.length - 1]; };
    /** The sprite for a label at this size, or the best one that exists; asks for the right one if it is missing.
     * exact: cut at exactly this size (for the few labels that stand still and must be perfectly sharp); exact = 2: and cut
     * at once if it is missing (the name of the family the eye faces: when the sheet of labels starts again, it does not miss a frame). */
    const latest = new Map(), rescue = { f: -1, n: 0, t: 0 };
    function spriteFor(id, text, kind, devPx, marks, prio, exact) {
      const b = exact ? Math.max(8, Math.round(devPx)) : bucketFor(devPx), mk = marks && marks.length ? marks.join('.') : '';
      const key = kind + id + ':' + (exact ? 'e' : '') + b + ':' + mk + (faceGen ? '~' + faceGen : ''); const sp = sprites.get(key);
      if (alive(sp)) { sp.used = S.frame; latest.set(kind + id + ':' + mk, sp); return sp; }
      if (exact === 2 && W.fonts) { const made = makeSprite(key, text, kind, b, marks); if (made) { latest.set(kind + id + ':' + mk, made); return made; } }
      /* (star6) Writing that stood in the last frame and has just lost its cut of type, because the sheet it was on has started again, is cut again at once (at most 30 pieces and 7 ms a frame):
       * it does not miss a frame. It used to wait its turn in the queue, so a title or a ring of words could drop out for some frames whenever a sheet filled; an open word, which asks for
       * some forty cuts of type, fills a sheet sooner. */
      if (sp && W.fonts && sp.used >= S.frame - 2) { if (rescue.f !== S.frame) { rescue.f = S.frame; rescue.n = 0; rescue.t = performance.now(); } if (rescue.n < 30 && performance.now() - rescue.t < 7) { rescue.n += 1; const made = makeSprite(key, text, kind, b, marks); if (made) { latest.set(kind + id + ':' + mk, made); W.sheetSaved = (W.sheetSaved || 0) + 1; return made; } } }
      wanted.push([prio || devPx, key, text, kind, b, marks]);
      const alt = latest.get(kind + id + ':' + mk) || latest.get(kind + id + ':'); return alive(alt) ? alt : null;
    }
    function serveSprites() {
      if (!wanted.length || !W.fonts) { wanted.length = 0; for (const pg of near) if (pg.dirty) { gl.bindTexture(gl.TEXTURE_2D, pg.tex); gl.generateMipmap(gl.TEXTURE_2D); pg.dirty = false; } return; }
      wanted.sort((a, b) => b[0] - a[0]); const t0 = performance.now(); const done = new Set();
      for (const [, key, text, kind, px, marks] of wanted) { if (done.has(key)) continue; done.add(key); if (alive(sprites.get(key))) continue; const made = makeSprite(key, text, kind, px, marks); if (made) { const mk2 = marks && marks.length ? marks.join('.') : ''; const idKey = key.slice(0, key.indexOf(':')) + ':' + mk2; if (!alive(latest.get(idKey)) || latest.get(idKey).px < made.px) latest.set(idKey, made); } if (performance.now() - t0 > 3.2) break; }
      wanted.length = 0;
      for (const pg of near) if (pg.dirty) { gl.bindTexture(gl.TEXTURE_2D, pg.tex); gl.generateMipmap(gl.TEXTURE_2D); pg.dirty = false; }
    }

    /* the base sheet: every deep word once, small; built a few rows per frame after the fonts are in */
    const base = { rects: null, rows: [], row: 0, done: false, alpha: { x: 0, v: 0 } };
    function planBase() {
      const D = W.D, n = W.n; base.rects = new Float32Array(n * 4);
      sx2.font = FONT_W(BASE_PX); const pad = 5, rh = Math.ceil(BASE_PX * 1.28) + pad * 2; let x = 0, y = 0, row = [];
      for (let i = 0; i < n; i += 1) { if (W.lvl[i] > 3) continue; const w = Math.ceil(sx2.measureText(D.words[i][0]).width) + pad * 2;
        if (x + w > BASE_N) { base.rows.push({ y, items: row }); row = []; x = 0; y += rh; if (y + rh > BASE_N) break; }
        row.push([i, x, w]); base.rects[i * 4] = x; base.rects[i * 4 + 1] = y; base.rects[i * 4 + 2] = w; base.rects[i * 4 + 3] = rh; x += w; }
      if (row.length) base.rows.push({ y, items: row }); base.rh = rh; base.pad = pad;
    }
    function buildBaseStep() {
      if ((base.done && !base.again) || !base.rects) return; const t0 = performance.now(); const D = W.D;
      while (base.row < base.rows.length && performance.now() - t0 < 7) {
        const take = base.rows.slice(base.row, base.row + 4), h = take.length * base.rh, y0 = take[0].y;
        sx2.globalCompositeOperation = 'source-over'; sx2.fillStyle = '#000'; sx2.fillRect(0, 0, BASE_N, h); sx2.fillStyle = '#fff'; sx2.font = FONT_W(BASE_PX); sx2.textBaseline = 'alphabetic';
        for (const r of take) for (const [i, x] of r.items) sx2.fillText(D.words[i][0], x + base.pad, r.y - y0 + base.pad + BASE_PX * 1.02);
        const img = sx2.getImageData(0, 0, BASE_N, h).data, out = new Uint8Array(BASE_N * h); for (let k = 0, j = 0; k < out.length; k += 1, j += 4) out[k] = img[j];
        gl.bindTexture(gl.TEXTURE_2D, tBase); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, y0, BASE_N, h, gl.RED, gl.UNSIGNED_BYTE, out); base.row += take.length;
      }
      if (base.row >= base.rows.length) { gl.bindTexture(gl.TEXTURE_2D, tBase); gl.generateMipmap(gl.TEXTURE_2D); base.done = true; base.again = false; }
    }
    /* giant tone-on-tone characters behind everything: the 64 characters with the largest families */
    const ghost = { list: [], done: false };
    function buildGhosts() {
      const D = W.D, top = D.kanji.map((k, i) => [k[9] || 0, i]).sort((a, b) => b[0] - a[0]).slice(0, 40), cell = 256, KANA = Array.from('あかさたなはまやらわ'); ghost.kana = [];
      for (let r = 0; r < 8; r += 1) {
        sx2.globalCompositeOperation = 'source-over'; sx2.fillStyle = '#000'; sx2.fillRect(0, 0, 2048, cell); sx2.fillStyle = '#fff'; sx2.font = FONT_K(208); sx2.textBaseline = 'alphabetic'; sx2.textAlign = 'center';
        for (let c = 0; c < 8; c += 1) { const q = r * 8 + c, it = top[q]; if (it) { sx2.fillText(D.kanji[it[1]][0], c * cell + cell / 2, 200); ghost.list.push({ k: it[1], u: c * cell, v: r * cell }); } else if (q - 40 >= 0 && q - 40 < KANA.length) { sx2.fillText(KANA[q - 40], c * cell + cell / 2, 200); ghost.kana.push({ k: -1 - (q - 40), ch: KANA[q - 40], u: c * cell, v: r * cell }); } }
        sx2.textAlign = 'start';
        const img = sx2.getImageData(0, 0, 2048, cell).data, out = new Uint8Array(2048 * cell); for (let k = 0, j = 0; k < out.length; k += 1, j += 4) out[k] = img[j];
        gl.bindTexture(gl.TEXTURE_2D, tGhost); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, r * cell, 2048, cell, gl.RED, gl.UNSIGNED_BYTE, out);
      }
      gl.bindTexture(gl.TEXTURE_2D, tGhost); gl.generateMipmap(gl.TEXTURE_2D);
      /* the radical of every group that holds a word, in the brush hand, sixteen to a row: read blurred by the sky, never as a sharp sign */
      { const live = radicalOrder().groups.filter((g) => g.words.length && !g.none), per = 2048 / RAD_CELL;
        for (let row = 0; row * per < live.length && row < per; row += 1) { sx2.globalCompositeOperation = 'source-over'; sx2.fillStyle = '#000'; sx2.fillRect(0, 0, 2048, RAD_CELL); sx2.fillStyle = '#fff'; sx2.font = FONT_K(96); sx2.textBaseline = 'alphabetic'; sx2.textAlign = 'center';
          for (let c = 0; c < per; c += 1) { const g = live[row * per + c]; if (g) { sx2.fillText(g.ch, c * RAD_CELL + RAD_CELL / 2, 99); g.cell = [c * RAD_CELL / 2048, row * RAD_CELL / 2048]; } }
          sx2.textAlign = 'start'; const img = sx2.getImageData(0, 0, 2048, RAD_CELL).data, out = new Uint8Array(2048 * RAD_CELL); for (let k = 0, j = 0; k < out.length; k += 1, j += 4) out[k] = img[j];
          gl.bindTexture(gl.TEXTURE_2D, tRad); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, row * RAD_CELL, 2048, RAD_CELL, gl.RED, gl.UNSIGNED_BYTE, out); }
        gl.bindTexture(gl.TEXTURE_2D, tRad); gl.generateMipmap(gl.TEXTURE_2D); S.radTex = tRad; }
      /* keep only giants that stand clear of each other: largest families first, at least 1,150 units apart */
      const kx = (k) => D.pos.k[k * 3], kept = []; for (const g of ghost.list) { if (kept.every((o) => Math.abs(wrapX(W.thOf(kx(g.k)) - W.thOf(kx(o.k)), Math.PI * 2)) >= 0.40)) { const th = W.thOf(kx(g.k)), R = RE + 5200; g.x = R * Math.sin(th); g.y = (kept.length % 2 ? 250 : -130) + 40; g.z = R * Math.cos(th); kept.push(g); } } ghost.list = kept; placeKana(); ghost.done = true;
    }

    /** (star6) Every sheet of type is cut again: the labels, the far words, the giant characters and radicals, the kanji of the stars. Nothing else changes: what is written, and where, is not decided by a sheet. */
    let faceGen = 0;   // how many times the sheets have been cut again (0 on every ordinary start); it is part of a label's key, so a label cut before is not taken for one cut after
    function recutType() {
      faceGen += 1; base.row = 0; base.again = true; ghost.list = []; ghost.done = false; W.recut = faceGen; if (W.recutStars) W.recutStars();   // (each sheet stays in use while it is cut again, and a label keeps its old cut until the new one is made: nothing blinks)
    }
    W.recutType = recutType;

    /* ------------------------------------------------------------ label and line buffers */
    const MAXL = 11000, LSTR = 20; const lab = new Float32Array(MAXL * LSTR); let nLab = 0;
    const MAXK = 1800, kno = new Float32Array(MAXK * LSTR); let nKno = 0;   // the margins of sky round what is written among the stars (see pushKno): drawn after the lines, before the labels
    const vaoLab = gl.createVertexArray(); gl.bindVertexArray(vaoLab);
    const bQuad = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, bQuad); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
    { const l = gl.getAttribLocation(P.lab.p, 'aQ'); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, 2, gl.FLOAT, false, 0, 0); }
    const bLab = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, bLab); gl.bufferData(gl.ARRAY_BUFFER, lab.byteLength, gl.DYNAMIC_DRAW);
    ['aRect', 'aUv', 'aCol', 'aMark', 'aMisc'].forEach((name, i) => { const l = gl.getAttribLocation(P.lab.p, name); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, 4, gl.FLOAT, false, LSTR * 4, i * 16); gl.vertexAttribDivisor(l, 1); });
    gl.bindVertexArray(null);
    /* (a straight line is one piece, see pushLine: the sheet holds 16,000 pieces and the fullest frame uses a small part of it) */
    const MAXV = 96000, VSTR = 10; const lin = new Float32Array(MAXV * VSTR); let nLin = 0;
    const vaoLin = gl.createVertexArray(); gl.bindVertexArray(vaoLin);
    const bLin = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, bLin); gl.bufferData(gl.ARRAY_BUFFER, lin.byteLength, gl.DYNAMIC_DRAW);
    [['aP', 4, 0], ['aCol', 4, 16], ['aTp', 2, 32]].forEach(([name, size, off]) => { const l = gl.getAttribLocation(P.line.p, name); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, size, gl.FLOAT, false, VSTR * 4, off); });
    gl.bindVertexArray(null);
    /* (level-up, the next look) THE RADICAL OF THE FAMILY ONE FACES, WRITTEN ONCE, IN INK. A family's figure is its radical, drawn through its commonest kanji from KanjiVG's own
     * strokes (sky-stars.json). The family in front had it as a red line three to seven px heavy (John, 27 Nov: "thin red lines for main kanji in the unvierse looks childesih, lacking
     * profesionaleism, and clarity and smoothness"; 24 Nov: "more impactful with more depth and artistic bolness"). Here that one family's radical is WRITTEN: every stroke of it, two
     * and a half times as heavy, with a firm edge, in the radical's own red taken down to the depth of ink so that the kanji and words standing on it stay the brightest things, the
     * hairs of the brush parting only where a stroke is swept off, and a shade of the sky's own dark round it so that it stands off the sky. Every other family keeps the fine line it
     * had, and the whole ring keeps its fine figures exactly (round 1 of this study wrote every family with a broad pale brush: three critics of three model families called the
     * strokes tape and the ring a loss; study/critics-1/DIGEST.md). It is a thing of one distance: it thins away as the eye comes nearer than the figure is large, and it is not there
     * behind a framed kanji or an open word.
     * Every stroke is laid into a sheet of its own first (the screen's own size) with the blend "greater of the two", so strokes that cross or bend over themselves leave no seam, and
     * the sheet is then printed onto the sky under everything written. Channels of the sheet: R the ink, G its shade, B the ink again times how warm (kept for a family that is
     * coming to the front). */
    const wash = NEXT ? (() => {
      const MAXW = 90000, buf = new Float32Array(MAXW * VSTR); let n = 0, tw = 0, th = 0;
      const mk = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error('sky wash shader: ' + gl.getShaderInfoLog(s)); return s; };
      const prog = (vs, fs) => { const p = gl.createProgram(); gl.attachShader(p, mk(gl.VERTEX_SHADER, vs)); gl.attachShader(p, mk(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('sky wash program: ' + gl.getProgramInfoLog(p)); return p; };
      const NOISE = 'float h1(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7)))*43758.5453); } float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h1(i), h1(i+vec2(1.,0.)), f.x), mix(h1(i+vec2(0.,1.)), h1(i+vec2(1.,1.)), f.x), f.y); }';
      let pRib = null, pOut = null;
      try {
        pRib = prog('#version 300 es\nin vec4 aP; in vec4 aCol; in vec2 aTp; uniform vec2 uRes; out vec4 vC; out vec3 vS; out float vHw;\nvoid main(){ vC = aCol; vS = vec3(aP.z, aTp); vHw = aP.w; gl_Position = vec4(aP.x/uRes.x*2.-1., 1.-aP.y/uRes.y*2., 0., 1.); }',
          '#version 300 es\nprecision highp float; in vec4 vC; in vec3 vS; in float vHw; out vec4 o; ' + NOISE + `
void main(){
  float hw = max(vHw, 0.75), SK = (hw*1.7 + 1.5)/hw;                  /* the ribbon is laid wider than the ink (1.7 times and 1.5 px): the rest is the shade */
  float xi = abs(vS.x)*SK, s = vS.y, len = vC.r, kind = floor(vC.g/100.), seed = mod(vC.g, 100.), lit = vC.b, a = vC.a;
  float along = s*len, de0 = along/hw, de1 = (1. - s)*len/hw;        /* how far from the stroke's head and from its end, in half-widths of the brush there */
  float sweep = (kind == 1. || kind == 2. || kind == 4.) ? 1. : 0.;
  float cx = length(vec2(xi, max(0., 1. - de0))); cx = length(vec2(cx, max(0., 1. - de1)));   /* no end is cut square: the brush is set down and lifted (the breadth itself is the stroke's own, see washStroke) */
  float lane = vS.x*SK*3.1 + seed*13.1;
  float hair = vn(vec2(lane*2.2, along*0.012 + seed*5.3)), fine = vn(vec2(lane*6.5, along*0.04 + seed)), wob = vn(vec2(along*0.022 + seed*2.3, seed));
  float aa = clamp(1.1/hw, 0.02, 0.6);
  float edge = cx + (0.05*(wob - .5) + 0.03*(fine - .5))*step(2.5, hw);   /* the edge is firm and not ruled: it wanders by a twentieth of the brush */
  float body = 1. - smoothstep(1. - aa, 1. + aa*0.35, edge);              /* one px of softening and no more */
  float dry = clamp(smoothstep(mix(0.84, 0.50, sweep), 1.0, s)*mix(0.30, 1.0, sweep), 0., 1.)*step(3., hw);   /* toward the end of a swept stroke the hairs part and the sky shows between them */
  float gap = mix(1., smoothstep(0.30, 0.62, hair*0.65 + fine*0.35), dry);
  float tip = 1. - smoothstep(vS.z - 0.06, vS.z, s);
  float ink = min(1., body*gap*(0.90 + 0.10*hair)*tip*a);
  float sh = (1. - smoothstep(0.80, min(SK, 1.5), cx))*tip*a;        /* the shade: a soft under-edge of two or three px, not a halo */
  float lk = clamp(vS.x*SK*lit*1.3, -1., 1.);                          /* which side of the stroke this is, toward the light (+) or away from it (-) */
  float shoulder = smoothstep(0.05, 0.45, lk)*(1. - smoothstep(0.74, 0.97, lk));   /* the lit shoulder: inside the edge, which stays dark */
  float under = smoothstep(0.20, 0.9, -lk) + 0.6*smoothstep(0.80, 0.98, abs(vS.x*SK));   /* the far side, and the rim all round */
  o = vec4(ink, min(1., sh), ink*clamp(0.5 + 0.5*shoulder - 0.26*min(under, 1.), 0., 1.), 1.);
}`);
        pOut = prog('#version 300 es\nin vec2 aP; void main(){ gl_Position = vec4(aP, 0., 1.); }',
          '#version 300 es\nprecision highp float; uniform sampler2D uW; uniform vec2 uRes; uniform vec3 uInk; uniform vec3 uWarm; uniform float uK; uniform float uSh; uniform float uDpr; out vec4 o; ' + NOISE + `
void main(){
  vec4 w = texture(uW, gl_FragCoord.xy/uRes); if (max(w.r, w.g) < 0.004) discard;
  vec2 p = gl_FragCoord.xy/uDpr;
  float fib = vn(vec2(p.x*0.045, p.y*0.52))*0.6 + vn(vec2(p.x*0.11, p.y*1.3 + 7.))*0.4;   /* (the paper's long fibres: the ink is a twentieth lighter and darker along them, at any size) */
  float lit = clamp(w.b/max(w.r, 0.004), 0., 1.);
  float a = clamp(w.r*uK*(0.94 + 0.12*(fib - .5)), 0., 1.);
  float sh = w.g*uSh*(1. - a);
  vec3 col = lit < 0.5 ? uInk*mix(0.62, 1., lit*2.) : mix(uInk, uWarm, smoothstep(0.5, 1., lit));   /* the ink; darker on the side away from the light, the radical's own red on the shoulder toward it */
  o = vec4(col*a, a + sh);                         /* the ink over the sky, and round it a shade of the sky's own dark */
}`);
      } catch (err) { if (window.console) console.warn('the next look\'s brush could not be made: ' + err); return null; }
      const uRib = gl.getUniformLocation(pRib, 'uRes'), uO = {}; for (const k of ['uW', 'uRes', 'uInk', 'uWarm', 'uK', 'uSh', 'uDpr']) uO[k] = gl.getUniformLocation(pOut, k);
      const vao = gl.createVertexArray(); gl.bindVertexArray(vao); const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, buf.byteLength, gl.DYNAMIC_DRAW);
      [['aP', 4, 0], ['aCol', 4, 16], ['aTp', 2, 32]].forEach(([name, size, off]) => { const l = gl.getAttribLocation(pRib, name); if (l < 0) return; gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, size, gl.FLOAT, false, VSTR * 4, off); });
      const vaoQ = gl.createVertexArray(); gl.bindVertexArray(vaoQ); const bq = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, bq); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      { const l = gl.getAttribLocation(pOut, 'aP'); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, 2, gl.FLOAT, false, 0, 0); }
      gl.bindVertexArray(null);
      const tex = gl.createTexture(), fbo = gl.createFramebuffer();
      const size = (w2, h2) => { if (w2 === tw && h2 === th) return; tw = w2; th = h2; gl.bindTexture(gl.TEXTURE_2D, tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, tw, th, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0); gl.bindFramebuffer(gl.FRAMEBUFFER, null); };
      const X = new Float32Array(1600), Y = new Float32Array(1600), Wd = new Float32Array(1600), Sv = new Float32Array(1600), Av = new Float32Array(1600), NL = new Float32Array(1600); let m = 0;
      return {
        get n() { return n; }, reset() { n = 0; m = 0; },
        /** One point of the stroke now being written: where it is (CSS px), how wide the brush is there, how far along the stroke (0..1), how strong. */
        pt(x, y, w, s, a) { if (m >= 1600) return; X[m] = x; Y[m] = y; Wd[m] = w; Sv[m] = s; Av[m] = a; m += 1; },
        /** The stroke is done: one unbroken ribbon through its points, each joint sharing one edge with the next (no fan of seams on a bend). len: its length in px; seed: its own number; lit 0..1; written 0..1. */
        end(len, seed, lit, written) { const k = m; m = 0; if (k < 2 || n + (k - 1) * 6 > MAXW) return; const d = S.dpr; let pax = 0, pay = 0, pbx = 0, pby = 0;
          for (let i = 0; i < k; i += 1) { const i0 = Math.max(0, i - 1), i1 = Math.min(k - 1, i + 1); let tx = X[i1] - X[i0], ty = Y[i1] - Y[i0]; const tl = Math.hypot(tx, ty) || 1; tx /= tl; ty /= tl; const hw = Math.max(Wd[i], 0.75) * 1.7 + 1.5, ax = X[i] - ty * hw, ay = Y[i] + tx * hw, bx = X[i] + ty * hw, by = Y[i] - tx * hw; NL[i] = 0.55 * ty - 0.83 * tx;   /* (how far the stroke's first side faces the light, which comes from the upper left: the other side faces it as much the other way) */
            if (i > 0) { const v = (x2, y2, side, j) => { const o = n * VSTR; buf[o] = x2 * d; buf[o + 1] = y2 * d; buf[o + 2] = side; buf[o + 3] = Wd[j]; buf[o + 4] = len; buf[o + 5] = seed; buf[o + 6] = NL[j]; buf[o + 7] = Av[j]; buf[o + 8] = Sv[j]; buf[o + 9] = written; n += 1; };
              v(pax, pay, 1, i - 1); v(pbx, pby, -1, i - 1); v(ax, ay, 1, i); v(pbx, pby, -1, i - 1); v(bx, by, -1, i); v(ax, ay, 1, i); }
            pax = ax; pay = ay; pbx = bx; pby = by; } },
        /** Print the sheet onto the sky: called once a frame, before anything written is drawn. rw, rh: the canvas in device px. */
        draw(rw, rh, ink, warm, strength, shade) { if (!n) return; size(Math.max(2, Math.round(S.W)), Math.max(2, Math.round(S.H)));
          gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.viewport(0, 0, tw, th); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.enable(gl.BLEND); gl.blendEquation(gl.MAX); gl.blendFunc(gl.ONE, gl.ONE);
          gl.useProgram(pRib); gl.uniform2f(uRib, rw, rh); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferSubData(gl.ARRAY_BUFFER, 0, buf.subarray(0, n * VSTR)); gl.drawArrays(gl.TRIANGLES, 0, n);
          gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, rw, rh); gl.blendEquation(gl.FUNC_ADD); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
          gl.useProgram(pOut); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex); gl.uniform1i(uO.uW, 0); gl.uniform2f(uO.uRes, rw, rh); gl.uniform3f(uO.uInk, ink[0], ink[1], ink[2]); gl.uniform3f(uO.uWarm, warm[0], warm[1], warm[2]); gl.uniform1f(uO.uK, strength); gl.uniform1f(uO.uSh, shade); gl.uniform1f(uO.uDpr, S.dpr);
          gl.bindVertexArray(vaoQ); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.bindVertexArray(null); },
      };
    })() : null;
    /* the dust of the stars' order: round points of light, all in one draw (see pushPt; VS_PT in sky.js) */
    const MAXP = 24000, PSTR = 8, pts = new Float32Array(MAXP * PSTR); let nPts = 0, glowFrom = -1;   // (glowFrom: from here on the points are wide glows, drawn after the margins of sky and before the writing)
    const vaoPt = gl.createVertexArray(); gl.bindVertexArray(vaoPt);
    const bPt = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, bPt); gl.bufferData(gl.ARRAY_BUFFER, pts.byteLength, gl.DYNAMIC_DRAW);
    [['aP', 0], ['aCol', 16]].forEach(([name, off]) => { const l = gl.getAttribLocation(P.pt.p, name); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, 4, gl.FLOAT, false, PSTR * 4, off); });
    gl.bindVertexArray(null);
    /** Queue one point of light. x, y = centre in CSS px; size = as a DOT label's size (the point is twice as wide); glint: 0, or his own word's fine glint. */
    function pushPt(x, y, size, col, a, glint) {
      if (nPts >= MAXP || a < 0.012) return; const d = S.dpr, o = nPts * PSTR; pts[o] = x * d; pts[o + 1] = y * d; pts[o + 2] = Math.max(1.5, size * 2 * d); pts[o + 3] = glint || 0; pts[o + 4] = col[0]; pts[o + 5] = col[1]; pts[o + 6] = col[2]; pts[o + 7] = Math.min(1, a); nPts += 1;
    }

    /** Queue one label. x, y = centre in CSS px; size = letter height in CSS px; sp = sprite or null for the base sheet. */
    function pushLabel(x, y, size, sp, baseIdx, col, a, mark, markA, blur, ghostCell, snap) {
      if (nLab >= MAXL) { W.labCut += 1; return null; } const d = S.dpr, o = nLab * LSTR; let w, h, u0, v0, u1, v1, tex, texN, srcPx;
      if (ghostCell && ghostCell.st) { srcPx = SA.px; w = size / SA.px * SA.cell; h = w; u0 = ghostCell.u; v0 = ghostCell.v; u1 = u0 + SA.cell; v1 = v0 + SA.cell; tex = 5; texN = SA.N; }   // a star's character, from the sheet of the stars
      else if (ghostCell && ghostCell.ink) { srcPx = size * d; w = ghostCell.w; h = ghostCell.h; u0 = 0; v0 = 0; u1 = 1; v1 = 1; tex = 6; texN = 1; }   // (star6) a ground of ink under lit writing: see inkUnder; mark carries how much light the writing can bear and how wide its soft edges are
      else if (ghostCell && ghostCell.k == null) { srcPx = size * d; w = size * 2; h = w; u0 = 0; v0 = 0; u1 = 1; v1 = 1; tex = 4; texN = 1; }   // a point of light
      else if (ghostCell) { srcPx = 208; w = size / 208 * 256; h = w; u0 = ghostCell.u; v0 = ghostCell.v; u1 = u0 + 256; v1 = v0 + 256; tex = 3; texN = 2048; }
      else if (sp) { srcPx = sp.px; const k = size / sp.px; w = sp.w * k; h = sp.h * k; u0 = sp.x; v0 = sp.y; u1 = sp.x + sp.w; v1 = sp.y + sp.h; tex = 1 + sp.page; texN = NEAR_N; }
      else { const r = base.rects; srcPx = BASE_PX; const k = size / BASE_PX; w = r[baseIdx * 4 + 2] * k; h = r[baseIdx * 4 + 3] * k; u0 = r[baseIdx * 4]; v0 = r[baseIdx * 4 + 1]; u1 = u0 + r[baseIdx * 4 + 2]; v1 = v0 + r[baseIdx * 4 + 3]; tex = 0; texN = BASE_N; }
      const lod = Math.max(0, Math.log2(srcPx / (size * d)) - 0.55) + (blur || 0);
      let X = x * d, Y = y * d; const wd = w * d, hd = h * d; if (snap) { X = Math.round(X - wd / 2) + wd / 2; Y = Math.round(Y - hd / 2) + hd / 2; }
      lab[o] = X; lab[o + 1] = Y; lab[o + 2] = wd; lab[o + 3] = hd;
      lab[o + 4] = u0 / texN; lab[o + 5] = v0 / texN; lab[o + 6] = u1 / texN; lab[o + 7] = v1 / texN;
      lab[o + 8] = col[0]; lab[o + 9] = col[1]; lab[o + 10] = col[2]; lab[o + 11] = a;
      lab[o + 12] = mark[0]; lab[o + 13] = mark[1]; lab[o + 14] = mark[2]; lab[o + 15] = markA;
      lab[o + 16] = lod; lab[o + 17] = tex; lab[o + 18] = 1 / texN; lab[o + 19] = 1 / texN;
      nLab += 1; return { w, h };
    }
    /** Queue one thread from (x0,y0) to (x1,y1) in CSS px, bowed by `bow` px; prog 0..1 draws it on from its start. */
    function pushLine(x0, y0, x1, y1, bow, width, col, a, prog, brush, s0, s1, w0) {   // brush (2026-11-24): the piece is part of a stroke of the brush (see FS_LINE in sky.js): brush = the stroke's own number, s0..s1 the stretch of the whole stroke it covers, w0 the width at its start (width is then the width at its end)
      const d = S.dpr, dx = x1 - x0, dy = y1 - y0, len = Math.hypot(dx, dy); if (len < (brush ? 0.4 : 2) || a <= 0.004) return;
      const nx = -dy / len, ny = dx / len, cx = (x0 + x1) / 2 + nx * bow, cy = (y0 + y1) / 2 + ny * bow, seg = bow ? clamp(Math.ceil(len / 22), 4, 28) : 1, hw = Math.max(0.9, width) * 0.5 + 0.7;
      let px = 0, py = 0, pnx = 0, pny = 0;
      for (let i = 0; i <= seg; i += 1) { const t = i / seg, mt = 1 - t; const X = mt * mt * x0 + 2 * mt * t * cx + t * t * x1, Y = mt * mt * y0 + 2 * mt * t * cy + t * t * y1;
        const tx = 2 * mt * (cx - x0) + 2 * t * (x1 - cx), ty = 2 * mt * (cy - y0) + 2 * t * (y1 - cy); const tl = Math.hypot(tx, ty) || 1; const NX = -ty / tl, NY = tx / tl;
        if (i > 0) { if (nLin + 6 > MAXV) { W.lineCut += 1; return; } const t0 = (i - 1) / seg;   // (counted, so a check can tell when the sheet of lines is full)
          const hwA = brush ? Math.max(0.9, w0 == null ? width : w0) * 0.5 + 0.7 : hw, ribW = (hh) => (brush ? Math.floor(brush) + Math.min(0.99, hh * d / 64) : 0);
          const v = (X2, Y2, side, tt, hh) => { const o = nLin * VSTR; lin[o] = X2 * d; lin[o + 1] = Y2 * d; lin[o + 2] = side; lin[o + 3] = ribW(hh); lin[o + 4] = col[0]; lin[o + 5] = col[1]; lin[o + 6] = col[2]; lin[o + 7] = a; lin[o + 8] = brush ? s0 + (s1 - s0) * tt : tt; lin[o + 9] = prog * 1.07; nLin += 1; };
          const ax = px + pnx * hwA, ay = py + pny * hwA, ex = px - pnx * hwA, ey = py - pny * hwA, cx2 = X + NX * hw, cy2 = Y + NY * hw, dx2 = X - NX * hw, dy2 = Y - NY * hw;
          v(ax, ay, 1, t0, hwA); v(ex, ey, -1, t0, hwA); v(cx2, cy2, 1, t, hw); v(ex, ey, -1, t0, hwA); v(dx2, dy2, -1, t, hw); v(cx2, cy2, 1, t, hw); }
        px = X; py = Y; pnx = NX; pny = NY; }
    }
    W.pushLabel = pushLabel; W.pushLine = pushLine; W.spriteFor = spriteFor; W.FONT_W = FONT_W; W.FONT_K = FONT_K; W.hasBase = (i) => base.done && W.lvl[i] <= 3 && base.rects[i * 4 + 2] > 0;

    /* ------------------------------------------------------------ data: a ring of words
     * The words stand in a great ring round an empty middle. Round the ring runs the order of the lens (form:
     * families of characters); out from the middle runs depth by level; up and down runs height. The eye travels
     * a circle inside the ring, looking outward, so the ring passes from right to left and nearer words pass faster. */
    const TAU = Math.PI * 2;
    const cam = { a: 0, aTo: null, yaw: { x: 0, v: 0 }, pitch: { x: 0, v: 0 }, offY: { x: 0, v: 0 }, offZ: { x: 0, v: 0 }, ov: { x: 0, v: 0 }, phi: { x: 0.60, v: 0 } };
    function setData(D, J) {
      W.D = D; const n = W.n = D.words.length, nk = W.nk = D.kanji.length; W.L = D.world.L; if (!(J && J.stars && J.constellations)) OPEN_IN = 'form';
      W.P = new Float32Array(n * 3); W.Pa = new Float32Array(n * 3); W.Pb = new Float32Array(n * 3); W.stg = new Float32Array(n);
      W.lvl = new Uint8Array(n); W.front = new Uint8Array(n);
      W.vis = new Float32Array(n * 5); W.visAt = new Int32Array(n).fill(-9);     // screen x, y, size, alpha, width — as drawn in the latest frame
      const rndS = T.mulberry(4242); for (let i = 0; i < n; i += 1) { W.lvl[i] = D.words[i][3] | 0; W.stg[i] = rndS(); }
      W.len = new Uint8Array(n); for (let i = 0; i < n; i += 1) W.len[i] = Array.from(D.words[i][0]).length;
      W.byWord = new Map(D.words.map((w, i) => [w[0], i])); W.byKanji = new Map(D.kanji.map((k, i) => [k[0], i]));
      /* the radical of every character: the stored one, or the corrected one (RAD_FIX); -1 where the data names none */
      W.byPart = new Map(); D.parts.forEach((p, i) => { if (!W.byPart.has(p[0])) W.byPart.set(p[0], i); });
      W.radPart = new Int32Array(nk); for (let k = 0; k < nk; k += 1) { const fix = RAD_FIX[D.kanji[k][0]], p = fix != null && W.byPart.has(fix) ? W.byPart.get(fix) : D.kanji[k][8]; W.radPart[k] = p != null && p >= 0 && D.parts[p] ? p : -1; }
      W.candAt = new Int32Array(n).fill(-9); W.candX = new Float32Array(n); W.candY = new Float32Array(n); W.candS = new Float32Array(n);   // where each word that is near enough to be printed stood in the latest frame, whether or not it had room
      W.fam = Array.from({ length: nk }, () => []); for (let i = 0; i < n; i += 1) for (const k of D.words[i][4]) W.fam[k].push(i);
      const rank = (i) => (W.lvl[i] === 0 ? 9 : 6 - W.lvl[i]) * 100 + Array.from(D.words[i][0]).length * 10;
      for (const f of W.fam) f.sort((a, b) => rank(a) - rank(b) || a - b);
      const kana = (ch) => { const c = ch.charCodeAt(0); return c >= 0x30a1 && c <= 0x30f6 ? String.fromCharCode(c - 0x60) : ch; }, isKana = (ch) => /[ぁ-ゖァ-ヶ]/.test(ch);
      W.rd = D.words.map((w) => { const last = w[0][w[0].length - 1], r = w[1] || ''; return isKana(last) && r && kana(r[r.length - 1]) !== kana(last) ? '' : r; });
      W.rdS = W.rd; W.rdRead = null;   // (round 2) the reading that is SHOWN for each word: the stored one until the table of the stars is read (see readShown, setStars)
      W.byReading = new Map(); for (let i = 0; i < n; i += 1) { const r = W.rd[i]; if (!r) continue; const a = W.byReading.get(r); if (a) a.push(i); else W.byReading.set(r, [i]); }
      W.sameSound = (i) => !!W.rd[i] && W.rdS[i] === W.rd[i];   // (truth repair, 11-14) a word shares a sound by its stored reading only where that is the reading the sky shows: 世々 is shown よよ (the lead's ruling) and stored せいせい, so it is not "the same sound" as 生成
      W.sem = new Map(); for (const [a, b, rel, note] of D.sem) { for (const [x, y] of [[a, b], [b, a]]) { const arr = W.sem.get(x) || []; if (!arr.some((e) => e.w === y)) arr.push({ w: y, rel, note, head: x === a }); W.sem.set(x, arr); } }
      W.soundOf = new Map(); D.sound.forEach((row, si) => { for (const k of row[2]) if (!W.soundOf.has(k)) W.soundOf.set(k, si); });
      { const pairs = [], seenPair = new Set(), L = D.world.L;
        for (let k = 0; k < nk; k += 1) { const f = W.fam[k]; if (f.length < 2 || f.length > 90) continue;
          for (const a of f) { let best = -1, bd = 300 * 300; for (const b of f) { if (b === a || W.lvl[b] !== W.lvl[a]) continue; const dx = wrapX(D.pos.w[a * 3] - D.pos.w[b * 3], L), dy = D.pos.w[a * 3 + 1] - D.pos.w[b * 3 + 1], d2 = dx * dx + dy * dy; if (d2 < bd) { bd = d2; best = b; } }
            if (best >= 0) { const key = a < best ? a * 8192 + best : best * 8192 + a; if (!seenPair.has(key)) { seenPair.add(key); pairs.push(a, best); } } } }
        W.pairs = Int32Array.from(pairs); }
      /* the data's order round the ring is kept, but its crowding is evened out (three parts even, one part as stored),
       * so no side of the ring is nearly empty and the busiest families still read as the bright arm of the wheel */
      { const xs = Float32Array.from({ length: n }, (_, i) => D.pos.w[i * 3]).sort(), L = D.world.L;
        W.thOf = (x) => { let lo = 0, hi = n; while (lo < hi) { const mid = (lo + hi) >> 1; if (xs[mid] < x) lo = mid + 1; else hi = mid; } return (0.75 * lo / n + 0.25 * x / L) * TAU; }; }
      W.frontList = []; W.lens = OPEN_IN; W.prevLens = OPEN_IN; W.layout = { form: layoutForm, sound: layoutSound, mean: layoutMean }; if (OPEN_IN === 'star') { setStars(J); W.layout.star = layoutStar; } if (W.lensReady) { W.lensReady('sound'); W.lensReady('mean'); if (star.ok) W.lensReady('star'); } if (W.onLens) W.onLens(W.lens);
      if (W.lens === 'mean') { const g0 = radicalOrder().groups.find((g) => g.words.length); if (g0) cam.a = g0.mid; }   // the eye opens facing the first group
      setFront(opt.front || []);
      if (W.lens === 'star') { star.k.x = 1; star.kk = 1; starHome(); }
      W.ready = true; planBase(); if (W.web && W.web.onData) W.web.onData(); S.maskDirty = true;
    }
    const depthOf = (i) => { const D = W.D, l = W.lvl[i], r = D.world.zOf[l] || D.world.zOf[0], t = clamp((D.pos.w[i * 3 + 2] - r[0]) / Math.max(1, r[1] - r[0]), 0, 1), zr = ZR[l] || ZR[0]; return lerp(zr[0], zr[1], t); };
    /** Form: round the ring by families of characters (the data's own order), height as stored. */
    function layoutForm(out) {
      const D = W.D; for (let i = 0; i < W.n; i += 1) { if (W.front[i]) continue; const th = W.thOf(D.pos.w[i * 3]), r = RE + depthOf(i); out[i * 3] = r * Math.sin(th); out[i * 3 + 1] = D.pos.w[i * 3 + 1] * YS; out[i * 3 + 2] = r * Math.cos(th); }
    }
    /** Sound: round the ring in the order of the kana (あ … ん), a great dictionary; words that sound the same stand together. */
    const ROWS = { 'あ': 'あいうえおぁぃぅぇぉゔ', 'か': 'かきくけこがぎぐげご', 'さ': 'さしすせそざじずぜぞ', 'た': 'たちつてとだぢづでどっ', 'な': 'なにぬねの', 'は': 'はひふへほばびぶべぼぱぴぷぺぽ', 'ま': 'まみむめも', 'や': 'やゆよゃゅょ', 'ら': 'らりるれろ', 'わ': 'わをんゎ' };
    const hira = (str) => Array.from(str || '').map((ch) => { const c = ch.charCodeAt(0); return c >= 0x30a1 && c <= 0x30f6 ? String.fromCharCode(c - 0x60) : ch; }).join('');
    function soundOrder() {
      if (W.sOrder) return W.sOrder; const D = W.D, n = W.n, key = D.words.map((w) => hira(w[1])), coll = new Intl.Collator('ja'), idx = Array.from({ length: n }, (_, i) => i).sort((a, b) => coll.compare(key[a], key[b]) || a - b);
      const rank = new Int32Array(n); idx.forEach((i, r) => { rank[i] = r; }); const rowAt = {}; idx.forEach((i, r) => { const c0 = key[i][0]; for (const head of Object.keys(ROWS)) if (rowAt[head] == null && ROWS[head].includes(c0)) rowAt[head] = r; });
      const pairs = []; for (let r = 1; r < n; r += 1) if (key[idx[r]] && key[idx[r]] === key[idx[r - 1]] && W.sameSound(idx[r]) && W.sameSound(idx[r - 1])) pairs.push(idx[r - 1], idx[r]);   /* (truth repair: W.sameSound) */
      W.sOrder = { rank, rowAt, pairs: Int32Array.from(pairs) }; return W.sOrder;
    }
    function layoutSound(out) {
      const so = soundOrder(), n = W.n; for (let i = 0; i < n; i += 1) { if (W.front[i]) continue; const r = so.rank[i], th = (r + 0.5) / n * TAU, rad = RE + depthOf(i); out[i * 3] = rad * Math.sin(th); out[i * 3 + 1] = (((r * 0.6180339887) % 1) - 0.5) * 1640; out[i * 3 + 2] = rad * Math.cos(th); }
    }
    function placeKana() { const so = soundOrder(), R = RE + 5200; ghost.kana.forEach((g, q) => { const th = ((so.rowAt[g.ch] || 0) + 0.5) / W.n * TAU + 0.012; g.x = R * Math.sin(th); g.y = (q % 2 ? 250 : -130) + 40; g.z = R * Math.cos(th); }); }
    /** Read: round the ring by the articles of the app, easiest first; each word stands with the article where it is most
     * its own; words no article holds yet stand together in the last part of the ring, in the order of form. */
    function readOrder() {
      if (W.rOrder) return W.rOrder; const C = W.ctx, n = W.n, home = new Int32Array(n).fill(-1), rk = new Int32Array(n).fill(1e6), LV = { N5: 0, N4: 1, N3: 2, N2: 3, N1: 4 };
      C.articleWords.forEach((list, a) => list.forEach((wi, q) => { if (q < rk[wi]) { rk[wi] = q; home[wi] = a; } }));
      const arts = C.articles.map((r, a) => a).filter((a) => C.articleWords[a] && C.articleWords[a].some((wi) => home[wi] === a)).sort((a, b) => (LV[C.articles[a][3]] ?? 5) - (LV[C.articles[b][3]] ?? 5) || a - b);
      const members = new Map(arts.map((a) => [a, []])); let rest = []; for (let i = 0; i < n; i += 1) { if (home[i] >= 0 && members.has(home[i])) members.get(home[i]).push(i); else rest.push(i); }
      rest.sort((x, y) => W.thOf(W.D.pos.w[x * 3]) - W.thOf(W.D.pos.w[y * 3]));
      const th = new Float32Array(n), yv = new Float32Array(n), total = n + arts.length * 6, signs = [], pairs = []; let at = 0, ai = 0;
      /* an article is a group: its words hang together at the article's own height, tied by threads, under its title */
      for (const a of arts) { const m = members.get(a); m.sort((x, y) => rk[x] - rk[y]); const cnt = m.length, span = (cnt + 6) / total * TAU, yA = (((ai * 0.6180339887) % 1) - 0.5) * 880, rF = clamp(56 + 30 * Math.sqrt(cnt), 80, 320); ai += 1;
        m.forEach((wi, q) => { th[wi] = at + (q + 3.5) / (cnt + 6) * span; yv[wi] = yA + (((0.5 + q * 0.7548776662466927) % 1) - 0.5) * 2 * rF; });
        const byY = m.slice().sort((x, y) => yv[x] - yv[y]); for (let j = 1; j < cnt; j += 1) pairs.push(byY[j - 1], byY[j]);
        signs.push({ a, th: at + span / 2, th0: at, n: cnt, y: yA + rF + 80 }); at += span; }
      const restStart = at; rest.forEach((wi, q) => { th[wi] = at + (q + 0.5) / rest.length * (TAU - at); yv[wi] = (((wi * 0.6180339887) % 1) - 0.5) * 1560; });
      if (rest.length) for (let t = restStart + 0.16; t < TAU - 0.1; t += 0.42) signs.push({ a: -1, th: t, th0: t, n: 0 });   // the words no article holds yet carry a heading too, all along their part of the ring
      W.rOrder = { th, yv, home, signs, pairs: Int32Array.from(pairs), restStart, rest: rest.length }; return W.rOrder;
    }
    function layoutRead(out) {
      const ro = readOrder(), n = W.n; for (let i = 0; i < n; i += 1) { if (W.front[i]) continue; const t = ro.th[i], rad = RE + depthOf(i); out[i * 3] = rad * Math.sin(t); out[i * 3 + 1] = ro.yv[i]; out[i * 3 + 2] = rad * Math.cos(t); }
    }
    /** 部, the radical groups: the order the sky opens in. Round the ring every radical group is one unbroken arc, and
     * the arcs run in the order of the table REALMS: by what the radical is about, so neighbours belong together. A
     * group's arc is as wide as its words are many (with a floor, so a small group can still be found); a lane of empty
     * sky stands before each group, a wide one before a group of ten characters or more and before each realm. A group
     * is also a band of its own in height, and neighbouring groups stand at different heights, so each is an island
     * with open sky round it. Height here is height in the view: a word twice as far stands twice as high, so near
     * and far words of one group share one patch of the sky as the eye sees it (depth is still the word's level). Inside a group the full form stands before its side forms; characters that share a sound
     * part stand side by side (a cluster where its commonest member would stand, and the clusters common first); the
     * words of one character hang together at that character's own height, under the character itself (its head). */
    /** The home rule, in one place: the character whose radical group a word stands in. Now: its first character.
     * -1 = the word has no character (it then stands in a last arc of its own). */
    function radicalHomeOf(wi) { const ks = W.D.words[wi][4]; return ks && ks.length ? ks[0] : -1; }
    const FACE0 = 0.2;                                          // the first group begins this far left of where the eye first looks
    /* what the two numbers on a group's name count: its characters, and the words that stand in its arc (those whose first character is one of them) */
    const radCount = (c, w) => (opt.lang === 'ja' ? c + '字 · ここに立つ言葉 ' + w + '語' : c + (c === 1 ? ' character · ' : ' characters · ') + w + (w === 1 ? ' word begins here' : ' words begin here'));
    /* A family is a place you face. Seen from the eye's circle a word twice as near stands twice as far to the side,
     * so an arc of the ring would fan out about five times wider among its near words than among its far ones, and
     * what filled the view would be the neighbours. So a word's angle is drawn in toward the middle of its own group
     * by its depth: fanK(depth, fan) = 1 at the rim (3,000 deep), fan for the nearest words (640 deep), evenly between.
     * A fan of 0.37 would make a group a column of exactly one width from N5 to N1. Each group keeps a fan of its own
     * (g.fan, see radicalOrder), as a road is wider where one stands on it: a large group so little that, faced, it
     * still lies within the middle of the view; a small group as much as the lanes beside it allow (never into a
     * neighbour's arc, at any depth), so its few near words have room to be read. */
    const RIM_D = 3000, K0 = RIM_D / (RE + RIM_D), NEAR_M = (RE + 640) / 640;
    const fanK = (dp, fan) => 1 + ((W.fan != null ? W.fan : fan) - 1) * clamp((RIM_D - dp) / 2360, 0, 1);
    function radicalOrder() {
      if (W.mOrder) return W.mOrder; const D = W.D, n = W.n, nk = W.nk, ja = opt.lang === 'ja';
      /* the groups: every character is filed under its stored radical; side forms join their full form */
      const byKey = new Map(), groupOfK = new Int32Array(nk);
      for (let k = 0; k < nk; k += 1) { const p = W.radPart[k], ch = p >= 0 ? D.parts[p][0] : '', key = VARIANT[ch] || ch; let g = byKey.get(key); if (!g) { g = { key, forms: new Map(), chars: [], words: [], carry: 0 }; byKey.set(key, g); } g.chars.push(k); if (p >= 0) g.forms.set(p, (g.forms.get(p) || 0) + 1); }
      const groups = [], unlisted = [], lost = byKey.get('') || null;   // (lost: characters the data gives no radical; they share the last arc with the words that have no character)
      REALMS.forEach((rm, ri) => { for (const key of rm.rads.split(/[\s|]+/)) { const g = byKey.get(key); if (g && g.realm == null) { g.realm = ri; groups.push(g); } } });
      for (const g of byKey.values()) if (g.realm == null && g !== lost) { g.realm = REALMS.length - 1; groups.push(g); unlisted.push(g.key); }
      if (lost) { lost.none = true; lost.realm = REALMS.length - 1; groups.push(lost); }
      groups.forEach((g, gi) => { g.i = gi; for (const k of g.chars) groupOfK[k] = gi; });
      /* a character's level: the easiest level among the words that carry it (N5 = 5 ... N1 = 1; 0 = none of its words has a level) */
      const kLvl = new Uint8Array(nk); for (let k = 0; k < nk; k += 1) { let m = 0; for (const wi of W.fam[k]) if (W.lvl[wi] > m) m = W.lvl[wi]; kLvl[k] = m; }
      const common = (a, b) => kLvl[b] - kLvl[a] || W.fam[b].length - W.fam[a].length || a - b;
      /* each word goes home; and each group counts the words that carry any of its characters */
      const homeK = new Int32Array(n), none = [];
      for (let i = 0; i < n; i += 1) { const hk = radicalHomeOf(i); homeK[i] = hk; if (hk < 0) none.push(i); else groups[groupOfK[hk]].words.push(i); const met = []; for (const k of D.words[i][4]) { const gi = groupOfK[k]; if (!met.includes(gi)) { met.push(gi); groups[gi].carry += 1; } } }
      if (none.length) { if (lost) { for (const i of none) lost.words.push(i); lost.carry += none.length; } else groups.push({ key: '', i: groups.length, none: true, realm: REALMS.length - 1, forms: new Map(), chars: [], words: none, carry: none.length }); }
      for (const g of groups) { const say = RAD_SAY[g.key] || {}; let best = -1, bn = -1; for (const [p, c] of g.forms) if (c > bn) { bn = c; best = p; }
        g.formIds = [...g.forms.keys()].sort((a, b) => (D.parts[b][0] === g.key) - (D.parts[a][0] === g.key) || g.forms.get(b) - g.forms.get(a));   // the full form first, then its side forms
        if (g.none) g.chars.sort(common); else { const mates = (x, y) => (D.kanji[x][7] < D.kanji[y][7] ? -1 : D.kanji[x][7] > D.kanji[y][7] ? 1 : 0) || common(x, y);   // (kanji field 6: the stored sound part, -1 = none stored and the character stands alone; field 7: the reading it gives)
          const runs = g.formIds.map((p) => { const cl = new Map(); for (const k of g.chars.filter((x) => W.radPart[x] === p).sort(common)) { const sp = D.kanji[k][6], key = sp >= 0 ? 's' + sp : 'k' + k, a = cl.get(key); if (a) a.push(k); else cl.set(key, [k]); } for (const a of cl.values()) a.sort(mates); return cl; });
          /* a sound part shared across two forms of one radical (忘 under 心, 忙 under 忄): its characters meet where the two runs meet */
          for (let q = 0; q + 1 < runs.length; q += 1) for (const key of [...runs[q].keys()]) { if (key[0] !== 's' || !runs[q + 1].has(key)) continue; const here = runs[q].get(key), next = runs[q + 1].get(key), rest = [...runs[q + 1].entries()].filter((e) => e[0] !== key); runs[q].delete(key); runs[q].set(key, here); runs[q + 1].clear(); runs[q + 1].set(key, next); for (const [k2, v2] of rest) runs[q + 1].set(k2, v2); }
          g.chars = runs.flatMap((cl) => [...cl.values()].flat()); }
        g.ch = g.none ? '…' : D.parts[best][0]; g.label = g.none ? '…' : g.formIds.map((p) => D.parts[p][0]).concat(say.also ? [say.also] : []).join(' ');
        g.nameJa = g.none ? (g.chars.length ? '部首のない字' : '字のない言葉') : say.jn || D.parts[best][1] || ''; g.gloss = g.none ? (g.chars.length ? 'characters with no radical' : 'words with no character') : say.en || D.parts[best][2] || ''; g.hintJa = say.ja || ''; g.also = say.also || ''; g.full = say.full || '';
        g.name = ja ? g.nameJa + (g.hintJa ? '（' + g.hintJa + '）' : '') : g.gloss; g.big = g.chars.length >= 10; g.count = g.none && !g.chars.length ? '' : radCount(g.chars.length, g.words.length); }
      /* the arcs: FLOOR = the least width of a group, in words; LANE, SLIT, REALM_GAP = the empty sky before a group of ten characters or more, a smaller group, a realm.
       * the bands: a group of n characters is BAND0 + BAND1 * sqrt(n) high, and BAND_AT says how high in the sky one group after another stands (1 = the top, -1 = the foot) */
      const FLOOR = 12, LANE = 60, SLIT = 10, REALM_GAP = 70, BAND0 = 90, BAND1 = 30, BAND_AT = [0.85, -0.2, 0.3, -0.55], BAND_HALF = 410, BAND_MID = 60; let total = 0, prev = -1;   // (heights are written for a word 1,500 deep: see coneOf)
      for (const g of groups) { if (!g.words.length) { g.lead = 0; g.wt = 0; continue; } g.lead = g.realm !== prev ? REALM_GAP : g.big ? LANE : SLIT; prev = g.realm; g.wt = Math.max(g.words.length, FLOOR); total += g.lead + g.wt; }
      const unit = TAU / total, th = new Float32Array(n), yv = new Float32Array(n), realmOf = new Int32Array(n), pairs = [], heads = []; let at = 0, begun = false, isle = 0;
      for (const g of groups) { if (!g.words.length) { g.th0 = at * unit - FACE0; g.span = 0; g.mid = g.th0; continue; } if (!begun) { begun = true; at = -g.lead; }   // the first group begins a little left of where the eye first looks (its own gap closes the ring behind it)
        at += g.lead; g.th0 = at * unit - FACE0; g.span = g.wt * unit; g.mid = g.th0 + g.span / 2; const stretch = g.wt / g.words.length, byK = new Map(); let q = 0;
        for (const i of g.words) { const a = byK.get(homeK[i]); if (a) a.push(i); else byK.set(homeK[i], [i]); }
        const fams = g.none ? [...byK.entries()] : g.chars.filter((k) => byK.has(k)).map((k) => [k, byK.get(k)]);
        const high = Math.min(2 * BAND_HALF, BAND0 + BAND1 * Math.sqrt(fams.length)), yC = BAND_MID + BAND_AT[isle % BAND_AT.length] * (BAND_HALF - high / 2) * clamp(1.3 - fams.length / 60, 0.3, 1), tight = Math.sqrt(high / 1240); isle += 1; g.yC = yC; g.high = high; { const dps = g.words.map(depthOf).sort((x, y) => x - y); g.d5 = dps[Math.min(dps.length - 1, 4)]; }   // (a large group is wide enough to be a place by its width alone: it stands near the middle height)
        fams.forEach(([k, ws], fi) => { ws.sort((x, y) => (W.lvl[y] || 0) - (W.lvl[x] || 0) || x - y); const m = ws.length, yF = yC + (((fi * 0.6180339887) % 1) - 0.5) * high, rF = m < 2 ? 0 : clamp(70 + 38 * Math.sqrt(m), 90, 400) * tight, q0 = q; let near = 1e9;   // one character's family hangs together at its own height
          ws.forEach((wi, j) => { th[wi] = (at + (q + 0.5) * stretch) * unit - FACE0; yv[wi] = yF + (((0.5 + j * 0.7548776662466927) % 1) - 0.5) * 2 * rF; realmOf[wi] = g.i; q += 1; const dp = depthOf(wi); if (dp < near) near = dp; });
          const byY = ws.slice().sort((x, y) => yv[x] - yv[y]); for (let j = 1; j < m; j += 1) pairs.push(byY[j - 1], byY[j]);   // a thread ties two words that share their home character
          /* the head: the character itself, just over its commonest word (which stands at the family's own height: the 24 is the room a head and a word need so that neither covers the other) and a little nearer than it (a character with one word needs none: that word is its head) */
          /* (where one of those words is the bare character itself, that word is the head: no second glyph is drawn over it, see drawHeads) */
          if (m > 1 && k >= 0) { const t = (at + (q0 + m / 2) * stretch) * unit - FACE0, ch = D.kanji[k][0], bare = ws.find((wi) => D.words[wi][0] === ch); heads.push({ k, gi: g.i, t, dp: near - 30, x: 0, y: yF * coneOf(near - 30) + 24, z: 0, words: ws, bare: bare == null ? -1 : bare, a: 0, seen: -9 }); } });
        at += g.wt; }
      /* each group's fan (see fanK): its nearest words may spread as far as half the narrower lane beside it (they never reach a neighbour), and no wider than three tenths of a radian either side of the eye's line */
      { const lv = groups.filter((g) => g.words.length); lv.forEach((g, q) => { const lane = Math.min(g.lead, lv[(q + 1) % lv.length].lead) * unit; g.fan = clamp(Math.min(1 + lane / g.span, 0.30 / (g.span / 2 * NEAR_M)), 1 / (NEAR_M * K0), 3); }); }
      /* the realms, as stretches of the ring: each begins in the middle of the gap before its first group */
      const realms = REALMS.map((rm, ri) => ({ i: ri, mark: rm.mark, name: ja ? rm.ja : rm.en, th0: null, span: 0, words: 0, groups: 0 }));
      for (const g of groups) { if (!g.words.length) continue; const rm = realms[g.realm]; if (rm.th0 == null) rm.th0 = g.th0 - g.lead * unit / 2; rm.span = g.th0 + g.span - rm.th0; rm.words += g.words.length; rm.groups += 1; }
      for (const rm of realms) rm.mid = rm.th0 == null ? 0 : rm.th0 + rm.span / 2;
      W.mOrder = { th, realmOf, yv, groups, litG: new Float32Array(groups.length), live: groups.filter((g) => g.words.length), realms, heads, groupOfK, kLvl, homeK, common, unlisted, unit, pairs: Int32Array.from(pairs) }; return W.mOrder;
    }
    W.radicalOrder = radicalOrder; W.radicalHomeOf = radicalHomeOf; W.depthOf = depthOf; W.fanK = fanK;
    /** The radical form a character carries: 月 for the flesh characters (all but 肉 and 腐), 阝 犭 ⺮ 王 耂 ⺌ where the
     * data files the character under the full form only. One radical, one glyph, wherever it is drawn. */
    W.radForm = (k) => { const p = W.radPart[k]; if (p < 0) return ''; const stored = W.D.parts[p][0], key = VARIANT[stored] || stored, say = RAD_SAY[key], ch = W.D.kanji[k][0]; return say && say.also && stored === key && ch !== key && !(say.full || '').includes(ch) ? say.also : stored; };
    const coneOf = (dp) => clamp(dp / 1500, 0.45, 1.9);   // height in the view: what stands at height y for a word 1,500 deep stands at y * coneOf(depth) for a nearer or a farther one
    function layoutMean(out) {
      const mo = radicalOrder(), n = W.n, gs = mo.groups; for (let i = 0; i < n; i += 1) { if (W.front[i]) continue; const g = gs[mo.realmOf[i]], dp = depthOf(i), t = g.mid + (mo.th[i] - g.mid) * fanK(dp, g.fan), rad = RE + dp; out[i * 3] = rad * Math.sin(t); out[i * 3 + 1] = mo.yv[i] * coneOf(dp); out[i * 3 + 2] = rad * Math.cos(t); }
      for (const h of mo.heads) { const g = gs[h.gi], t = g.mid + (h.t - g.mid) * fanK(h.dp, g.fan), rr = RE + h.dp; h.x = rr * Math.sin(t); h.z = rr * Math.cos(t); }   // a head stands with its words
    }
    /** Turn the eye to face a group: the middle of its arc. Its words then stand in the middle of the view at every depth. */
    function faceGroup(g) { const a = g.mid; if (S.reduced) { cam.a = a; cam.aTo = null; } else cam.aTo = a; }
    /** Go to a radical group's place in the sky: the 部 order, the eye inside the ring at its resting height, facing the group. A family of common
     * characters is read from the eye's own circle; toward a family of rarer ones the eye goes in a little (by what its fifth-nearest word lies
     * deeper than the common ones, at most 360: never so far that the nearest words of its neighbours pass the eye large and blurred). */
    W.goRadical = (gi) => { const g = radicalOrder().groups[gi]; if (!g || !g.words.length) return false; if (W.lens !== 'mean') setLens('mean'); if (tgt.ov > 0.5) setOver(false); tgt.yaw = 0; tgt.pitch = clamp(g.yC / 1500 * 0.45, -0.055, 0.045); tgt.offY = 0; tgt.offZ = clamp(g.d5 - 760, 0, 360); vel.a = vel.yaw = vel.pitch = 0; faceGroup(g); return true; };   // (the eye also looks a little toward the height the family stands at)
    /** What stands where round the ring in the present order: the names a chart of this sky carries on its rim.
     * th = where the name stands; th0 = where its part of the ring begins (a tick is drawn there); w = its weight. */
    function sectors() {
      const D = W.D, key = W.lens; if (W.secCache && W.secCache.key === key) return W.secCache.list; const list = [], ja = opt.lang === 'ja';
      if (key === 'form') { const SL = 18, best = new Array(SL).fill(-1); for (let k = 0; k < W.nk; k += 1) { const m = W.fam[k].length; if (m < 6) continue; const sl = Math.min(SL - 1, Math.floor(W.thOf(D.pos.k[k * 3]) / TAU * SL)); if (best[sl] < 0 || m > W.fam[best[sl]].length) best[sl] = k; }   // the largest family in each eighteenth of the ring
        for (const ki of best) { if (ki < 0) continue; const k = D.kanji[ki], ks = kanjiSay(ki); list.push({ ki, th: W.thOf(D.pos.k[ki * 3]), name: k[0], sub: ja ? (ks ? ks.rd.split('・')[0] : k[2][0] || k[3][0] || '') : ks ? ks.gl1 : k[1] || '', subFont: ja ? 'w' : 'e', w: W.fam[ki].length }); } }   // (truth round: as the kanji's line says it, see kanjiSay)
      else if (key === 'sound') { const so = soundOrder(), heads = Object.keys(ROWS); heads.forEach((h, q) => { const a0 = (so.rowAt[h] || 0) / W.n * TAU, a1 = (q + 1 < heads.length ? so.rowAt[heads[q + 1]] : W.n) / W.n * TAU; list.push({ th: (a0 + a1) / 2, th0: a0, name: h, sub: '', w: 100 }); }); }
      else if (key === 'read') { if (!W.rOrder) return list; const C = W.ctx, sg = W.rOrder.signs.filter((s) => s.a >= 0); let cur = null; sg.forEach((s) => { const lv = C.articles[s.a][3] || ''; if (!cur || cur.lv !== lv) { if (cur) cur.th1 = s.th0; cur = { lv, th0: s.th0, th1: W.rOrder.restStart, n: 0 }; list.push(cur); } cur.n += 1; });
        for (const c of list) { c.th = (c.th0 + c.th1) / 2; c.name = c.lv || '?'; c.sub = ja ? c.n + ' 記事' : c.n + ' articles'; c.subFont = ja ? 'w' : 'e'; c.nameFont = 'w'; c.w = 100; }
        if (W.rOrder.rest) list.push({ th: (W.rOrder.restStart + TAU) / 2, th0: W.rOrder.restStart, name: '…', nameFont: 'w', sub: ja ? 'まだ記事にない言葉' : 'not yet in an article', subFont: ja ? 'w' : 'e', w: 90 }); }
      else if (key === 'mean') { let tier = 0; for (const g of radicalOrder().groups) { if (!g.words.length) continue;   // every group that holds a word carries its name on the rim: no word lies in a stretch without one
          list.push({ th: g.mid, th0: g.th0, span: g.span, name: g.ch, nameFont: g.none ? 'w' : 'k', sub: g.name, subFont: ja ? 'w' : 'e', w: g.words.length, gi: g.i, g, small: !g.big, tier: g.big ? 0 : (tier += 1) % 3 }); } }
      W.secCache = { key, list }; return list;
    }
    W.sectors = sectors;
    /** The titles of the articles stand beyond their words like signs along a road, in three rows so neighbours do not touch. */
    let dtSign = 0.016;
    function drawSigns() {
      const isRad = W.lens === 'mean' && !!W.mOrder, signs = W.lens === 'read' && W.rOrder ? W.rOrder.signs : null;   // reading: the titles of articles; the radical groups: their scale (below)
      W.sHits = W.sHits || []; W.sHits.length = 0; W.hHits = W.hHits || []; W.hHits.length = 0; S.poolK.fill(0); S.glyphs.fill(0); W.faceG = -1; if (W.mOrder) W.mOrder.litG.fill(0);
      if (!(signs || isRad) || !W.fonts) return; const late = W.morphAt != null ? smooth(1.4, 2.0, S.t - W.morphAt) : 1, a0 = base.alpha.x * late * (1 - Math.min(1, 1.3 * S.dim.x)) * (1 - view.over); if (a0 < 0.03) return;   // (while a word is open the titles leave altogether: nothing stands behind its notes)   // after a re-forming the titles come last, when every word has landed
      if (isRad) { drawHorizon(a0 * (S.small ? 1 - (W.famK || 0) : 1)); lightFamilies(a0); drawHeads(a0 * (1 - (W.famK || 0))); return; }   // (a whole family opened: its characters take the heads' place; on a narrow screen they need the horizon's room too, and the family's name stands over them)
      const C = W.ctx, E = view.eye, f = view.fwd, r = view.right, u = view.up, R = RE + 2900, isRead = W.lens === 'read', maxC = S.small ? 13 : 22, maxS = S.small ? 16 : 22;
      /* only signs with room: the ones nearest the middle of the view first; the others wait, fading, until there is room */
      const cand = []; signs.forEach((sg, q) => { const dx = R * Math.sin(sg.th) - E[0], dy = (sg.y != null ? sg.y : [-250, 60, 370][q % 3]) - E[1], dz = R * Math.cos(sg.th) - E[2], z2 = dx * f[0] + dy * f[1] + dz * f[2]; if (z2 < 300 || z2 > 5200) return;
        const sc = S.F / z2, x = S.px + (dx * r[0] + dy * r[1] + dz * r[2]) * sc; if (x < -260 || x > S.W + 260) return; const y = S.py - (dx * u[0] + dy * u[1] + dz * u[2]) * sc; if (y < 20 || y > S.H * 0.74) return;
        const row = sg.a >= 0 && C ? C.articles[sg.a] : null, chars = Array.from(sg.title != null ? sg.title : row ? row[1] || '' : (opt.lang === 'ja' ? 'まだ記事にない言葉' : 'not yet in an article')), title = chars.length > maxC ? chars.slice(0, maxC - 1).join('') + '…' : chars.join(''), size = clamp(20 * 3000 / z2, 13, maxS);
        cand.push({ sg, x, y, z2, title, size, hw: Math.min(maxC, chars.length) * size * (row ? 0.53 : 0.34) + 14, hh: size * 0.8 + 8 }); });
      const near = (c) => Math.abs(c.x - S.px) - (c.sg.fade && c.sg.fade.x > 0.5 ? 150 : 0);   // a title that is showing keeps its place until another is clearly nearer the middle
      cand.sort((p1, p2) => near(p1) - near(p2)); const shown = [], most = S.small ? 3 : 6, turn = (a, b) => Math.abs(((a - b + 9.42477796) % 6.2831853) - 3.14159265);
      const fr = W.frontList, fv = W.vis, fa = W.visAt, fnow = S.frame;
      const tie = (c, box, al) => { const list = C && C.articleWords ? C.articleWords[c.sg.a] : null; if (!list) return; const home = W.rOrder.home, uy = c.y + c.size * 0.76, best = [];   // a hairline from a title to the five nearest of its own words: whose words these are is drawn, not guessed
        for (const wi of list) { if (home[wi] !== c.sg.a || fa[wi] < fnow - 2) continue; const o = wi * 5, wx = fv[o], wy = fv[o + 1]; if (fv[o + 3] < 0.2 || Math.abs(wy - c.y) < c.hh + 8) continue; const d = Math.hypot(wx - c.x, (wy - uy) * 1.3); if (d < 470) best.push([d, wx, wy, fv[o + 2]]); }
        best.sort((p1, p2) => p1[0] - p2[0]); for (const b of best.slice(0, 5)) { const below = b[2] > uy, x0 = clamp(b[1], c.x - box.w / 2 + 12, c.x + box.w / 2 - 12); pushLine(x0, below ? uy + 3 : c.y - c.size * 0.62, b[1], b[2] + (below ? -1 : 1) * b[3] * 0.64, 0, 0.7, S.pal.mark, 0.32 * al, 1); } };
      for (const c of cand) { if (c.sg.seen !== S.frame - 1 && c.sg.fade) { c.sg.fade.x = 0; c.sg.fade.v = 0; } c.sg.seen = S.frame;
        let free = shown.length < most && c.z2 < 4500 && c.x - c.hw > 16 && c.x + c.hw < S.W - (S.small ? 56 : 72) && !shown.some((o) => (Math.abs(c.x - o.x) < c.hw + o.hw + 12 && Math.abs(c.y - o.y) < c.hh + o.hh + 6) || (isRead && turn(c.sg.th, o.sg.th) < 0.52));   // a title shows only where the whole of it fits, and in the reading order one to every twelfth of the ring
        if (free) for (const wi of fr) { if (fa[wi] < fnow - 2) continue; const o = wi * 5; if (Math.abs(c.x - fv[o]) < c.hw + fv[o + 4] / 2 + 34 && Math.abs(c.y - fv[o + 1]) < c.hh + fv[o + 2] * 0.62 + 14) { free = false; break; } }   // a sign steps aside before one of his own words reaches it
        if (free) shown.push(c); const st = c.sg.fade || (c.sg.fade = { x: 0, v: 0 }); spring(st, free ? 1 : 0, 9, dtSign);
        if (st.x < 0.03) continue; const sp = spriteFor('sign' + (c.sg.key || c.sg.a), c.title, c.sg.a >= 0 || c.sg.title != null || opt.lang === 'ja' ? 'w' : 'e', c.size * S.dpr, null, 500, false);
        if (sp) { const al = (c.sg.a >= 0 || c.sg.title != null ? 0.92 : 0.72) * a0 * st.x, box = pushLabel(c.x, c.y, c.size, sp, 0, S.pal.mark, al, S.pal.mark, 0, 0); if (box) { pushLine(c.x - box.w / 2 + 10, c.y + c.size * 0.76, c.x + box.w / 2 - 10, c.y + c.size * 0.76, 0, 0.8, S.pal.mark, 0.5 * al, 1); W.sHits.push({ a: c.sg.a, x: c.x, y: c.y, w: box.w, s: c.size }); if (isRead && c.sg.a >= 0 && st.x > 0.4) tie(c, box, al); } } }
    }
    /** The horizon of the radical groups: the rim of the wheel seen edge-on, engraved like the scale of an instrument.
     * The rim is the far edge of the ring of words (3,000 deep). It is drawn as one hairline just above the sea of
     * clouds, at one height under eye level whatever the eye's depth or height, and it stays in view when the eye
     * looks up or down (it then rests along the lower or the upper edge of the view). On it: a stronger stretch
     * where each group's arc lies and a tick where it begins (189); a taller tick and the realm's name where a realm
     * begins (8); under each stretch the group's radical, with its name where the stretch is long enough; and the
     * full name and counts of the family the eye faces, under the middle of the part of its stretch that is in view.
     * A family's far words stand straight above its stretch; when it is faced, all of its words do. Every name is a
     * door to the whole family. Nothing here steps aside or fades by itself: the faced family is always named. */
    const BAND_E = 0.215, RIM = RE + RIM_D, band = { hold: -1, at: -9, a0: 0, yaw0: 0, z0: 0, y: 1e9 }, bandC = [0, 0, 0];
    const wideOf = (str, sz, lat) => { let w = 0; for (const ch of str) w += ch === ' ' ? sz * 0.3 : ch.charCodeAt(0) > 0x2e7f ? sz : sz * lat; return w; };   // how wide a line will print, near enough to keep its room
    function drawHorizon(a0) {
      const mo = W.mOrder, live = mo.live, E = view.eye, f = view.fwd, r = view.right, u = view.up, d = S.dpr, ja = opt.lang === 'ja', sm = S.small, mkc = S.pal.mark, txc = S.pal.text, lnc = S.pal.line, fnow = S.frame;
      const s1 = sm ? 16 : 19, s2 = sm ? 12.5 : 15, s3 = 12, g1 = sm ? 13 : 15, n1 = sm ? 11 : 12, g0 = sm ? 11.5 : 12.5, right = S.W - (sm ? 50 : 66), left = sm ? 10 : 20, ce = Math.sqrt(1 - BAND_E * BAND_E);
      /* where the rim at ring angle th is seen: the direction from the eye to that point of the rim, lowered to the band's own height under eye level */
      const raw = (th) => { const dx = RIM * Math.sin(th) - E[0], dz = RIM * Math.cos(th) - E[2], h = Math.hypot(dx, dz) || 1, X = dx / h * ce, Z = dz / h * ce, z2 = X * f[0] - BAND_E * f[1] + Z * f[2]; if (z2 < 0.1) return null; return [S.px + S.F * (X * r[0] - BAND_E * r[1] + Z * r[2]) / z2, S.py - S.F * (X * u[0] - BAND_E * u[1] + Z * u[2]) / z2]; };
      /* the ring angle that stands at a place across the screen: found by halving, from the angle straight ahead */
      const fh = Math.hypot(f[0], f[2]) || 1, ux = f[0] / fh, uz = f[2] / fh, bq = E[0] * ux + E[2] * uz, tt = -bq + Math.sqrt(Math.max(0, bq * bq - (E[0] * E[0] + E[2] * E[2] - RIM * RIM))), thF = Math.atan2(E[0] + ux * tt, E[2] + uz * tt);
      const ringAt = (x) => { let lo = thF - 1.5, hi = thF + 1.5; for (let q = 0; q < 18; q += 1) { const mid = (lo + hi) / 2, p = raw(mid); if (p ? p[0] < x : mid < thF) lo = mid; else hi = mid; } return (lo + hi) / 2; };
      const thL = ringAt(-40), thC = ringAt(S.px), thR = ringAt(S.W + 40), pc = raw(thC); if (!pc || !(thR > thL)) return;
      const yb = clamp(pc[1], sm ? 86 : 72, S.H - S.foot - (sm ? 64 : 60)), at = (th) => { const p = raw(th); return p ? [p[0], yb + clamp(p[1] - pc[1], -10, 46)] : null; };
      const un = (th) => thC + wrapA(th - thC);   // an angle of the ring, as the one nearest the middle of the view
      band.y = yb;
      const run = (t0, t1, w, col, a) => { const n = Math.max(1, Math.ceil((t1 - t0) / (thR - thL) * 28)); let p0 = at(t0); for (let q = 1; q <= n; q += 1) { const p1 = at(t0 + (t1 - t0) * q / n); if (p0 && p1) pushLine(p0[0], p0[1], p1[0], p1[1], 0, w, col, a, 1); p0 = p1; } };
      run(thL, thR, 0.7, lnc, 0.30 * a0);   // the rim itself: one continuous hairline
      /* the family the eye faces: the group whose stretch holds the middle of the view (in a lane: the nearer of its neighbours).
       * While the sky only drifts, the faced family keeps its name until its stretch is 150 px from the middle; any move of the hand names the middle again at once */
      let pick = null, pd = 9; const inView = [];
      for (const g of live) { const t0 = un(g.th0), t1 = t0 + g.span, dd = thC < t0 ? t0 - thC : thC > t1 ? thC - t1 : 0; if (dd < pd) { pd = dd; pick = g; } if (t1 >= thL && t0 <= thR) inView.push([g, t0, t1]); }
      const moving = grabbed || cam.aTo != null || band.at !== fnow - 1 || Math.abs(wrapA(cam.a - band.a0) - (W.driftStep || 0)) > 1e-6 || Math.abs(cam.yaw.x - band.yaw0) > 1e-5 || Math.abs(cam.offZ.x - band.z0) > 0.02; band.a0 = cam.a; band.yaw0 = cam.yaw.x; band.z0 = cam.offZ.x;   // (moved by anything but the sky's own drift)
      let hold = band.hold >= 0 && !moving ? mo.groups[band.hold] : null; if (hold) { const t0 = un(hold.th0), pa = at(clamp(thC, t0, t0 + hold.span)); if (!pa || Math.abs(pa[0] - S.px) > 150) hold = null; }
      const face = hold || pick; band.hold = face ? face.i : -1; band.at = fnow; W.faceG = band.hold;
      const hotI = W.hoverKey && W.hoverKey.slice(0, 2) === 'r:' ? +W.hoverKey.slice(2) : W.signFocus != null && W.signFocus >= 0 ? W.signFocus : -1;
      const fr = W.frontList;
      const st = (g, k, to) => { const m = g.sg || (g.sg = {}), s = m[k] || (m[k] = { x: 0, v: 0 }); if (g.sgSeen !== fnow - 1 && g.sgSeen !== fnow) { s.x = k === 'lit' ? 0 : to; s.v = 0; } spring(s, to, k === 'lit' ? 7 : 10, dtSign); if (Math.abs(s.x - to) < 0.02 && Math.abs(s.v) < 0.3) { s.x = to; s.v = 0; } return s.x; };   // (a group that comes into view at the edge carries its sign already; only the light of the faced family is eased)
      const fullW = (g) => Math.max(wideOf(g.label, s1, 0.5) + (g.name ? 9 + wideOf(g.name, s2, 0.5) : 0), wideOf(g.count, s3, 0.52));
      const rows = [], boxes = [];
      for (const [g, t0, t1] of inView) { const pa = at(Math.max(t0, thL)), pb = at(Math.min(t1, thR)); if (!pa || !pb) continue; const xa = Math.max(pa[0], left), xb = Math.min(pb[0], right), c = { g, t0, t1, pa, pb, xm: (xa + xb) / 2, room: xb - xa, full: g === face || g.i === hotI }; rows.push(c);
        if (c.full) { const wA = fullW(g); c.cx = clamp(c.xm, left + wA / 2 + 6, Math.max(left + wA / 2 + 6, right - wA / 2 - 6)); boxes.push({ g, x0: c.cx - wA / 2, x1: c.cx + wA / 2 }); } }
      for (const c of rows) { const g = c.g, lit = mo.litG[g.i] = st(g, 'lit', g === face ? 1 : 0), kF = st(g, 'full', c.full ? 1 : 0), hot = g.i === hotI;
        /* its stretch of the rim and the tick where it begins; the faced family's stretch is drawn stronger and closed at both ends */
        bandC[0] = lerp(lnc[0], mkc[0], lit); bandC[1] = lerp(lnc[1], mkc[1], lit); bandC[2] = lerp(lnc[2], mkc[2], lit);
        run(Math.max(c.t0, thL), Math.min(c.t1, thR), lerp(0.9, 1.5, lit), bandC, lerp(g.big ? 0.62 : 0.5, 1, lit) * a0);
        if (c.t0 >= thL) { const p = at(c.t0); if (p) pushLine(p[0], p[1] - lerp(g.big ? 7 : 4.5, 10, lit), p[0], p[1] + 0.5, 0, 0.9, bandC, lerp(0.62, 1, lit) * a0, 1); }
        if (lit > 0.02 && c.t1 <= thR) { const p = at(c.t1); if (p) pushLine(p[0], p[1] - 10 * lit, p[0], p[1] + 0.5, 0, 0.9, bandC, lit * a0, 1); }
        /* the small sign: the radical under its own stretch, with its name where the stretch is long enough. It gives way to a full sign and to one of his own words */
        const w0 = g.big ? wideOf(g.label, g1, 0.5) : g0, wn = wideOf(g.name, n1, 0.5), form = !g.big ? (c.room >= g0 + 1 ? 1 : 0) : c.room >= w0 + 8 + wn + 12 ? 3 : c.room >= w0 + 6 ? 2 : c.room >= g1 + 1 ? 1 : 0;
        const wS = form === 3 ? w0 + 8 + wn : form === 2 ? w0 : form === 1 ? (g.big ? g1 : g0) : 0, yl = c.pa[1] + (c.pb[1] - c.pa[1]) * (c.pb[0] > c.pa[0] + 1 ? clamp((c.xm - c.pa[0]) / (c.pb[0] - c.pa[0]), 0, 1) : 0), ys = yl + (g.big ? 16 : 13.5);
        let free = form > 0 && !c.full && !boxes.some((b) => b.g !== g && c.xm + wS / 2 + 10 > b.x0 && c.xm - wS / 2 - 10 < b.x1);
        if (free) for (const wi of fr) { if (W.candAt[wi] < fnow - 1) continue; const fx = W.candX[wi], fy = W.candY[wi], hw = W.len[wi] * W.candS[wi] * 0.52 + (g.sg && g.sg.on && g.sg.on.x > 0.5 ? 14 : 18), hh = W.candS[wi] * 0.62 + 4; if (fx + hw > c.xm - wS / 2 && fx - hw < c.xm + wS / 2 && fy + hh > ys - 9 && fy - hh < ys + 9) { free = false; break; } }   // (where his word stands, not where its float has carried it; a sign that shows keeps showing until it is clearly covered)
        const kS = st(g, 'on', free ? 1 : 0), kN = st(g, 'name', free && form === 3 ? 1 : 0);
        if (kS > 0.03 && form > 0) { const sz = g.big ? g1 : g0, sa = spriteFor('bd' + (form >= 2 ? 'L' : 'c') + (g.big ? 'B' : 'S') + g.i, form >= 2 ? g.label : g.ch, g.none ? 'w' : 'k', sz * d, null, 500, true);
          if (sa) { const wa = sa.w * sz / sa.px, pa2 = 12 * sz / sa.px, x0 = c.xm - wS / 2; pushLabel(x0 - pa2 + wa / 2, ys, sz, sa, 0, txc, (g.big ? 0.86 : 0.66) * a0 * kS, mkc, 0, 0);
            if (kN > 0.03) { const sb = spriteFor('bdN' + g.i, g.name, ja ? 'w' : 'e', n1 * d, null, 495, true); if (sb) { const wb = sb.w * n1 / sb.px, pb2 = 12 * n1 / sb.px; pushLabel(x0 + w0 + 8 - pb2 + wb / 2, ys + (sz - n1) * 0.3, n1, sb, 0, txc, 0.7 * a0 * kS * kN, mkc, 0, 0); } }
            W.sHits.push({ a: -2, gi: g.i, x: c.xm, y: ys, w: wS + 8, s: sz, b: 0, on: kS > 0.5, big: form === 3, nd: !!g.none }); } }
        /* the full sign of the faced family (and of one under the pointer or reached by the keyboard): radical, name, and what its two numbers count */
        if (kF > 0.03) { const wA = fullW(g), cx = c.cx != null ? c.cx : c.xm, pl = at(ringAt(cx)), y1 = (pl ? pl[1] : yl) + 19, al = a0 * kF, wl = wideOf(g.label, s1, 0.5), xs = cx - (wl + (g.name ? 9 + wideOf(g.name, s2, 0.5) : 0)) / 2;
          const sa = spriteFor('bdF' + g.i, g.label, g.none ? 'w' : 'k', s1 * d, null, 520, 2);
          if (sa) { const wa = sa.w * s1 / sa.px, pa2 = 12 * s1 / sa.px; pushLabel(xs - pa2 + wa / 2, y1, s1, sa, 0, txc, (hot ? 1 : 0.96) * al, mkc, 0, 0);
            if (g.name) { const sb = spriteFor('bdG' + g.i, g.name, ja ? 'w' : 'e', s2 * d, null, 515, 2); if (sb) { const wb = sb.w * s2 / sb.px, pb2 = 12 * s2 / sb.px; pushLabel(xs + wl + 9 - pb2 + wb / 2, y1 + (s1 - s2) * 0.37, s2, sb, 0, txc, 0.92 * al, mkc, 0, 0); } }
            if (g.count) { const sc2 = spriteFor('bdC' + g.i, g.count, 'w', s3 * d, null, 510, 2); if (sc2) pushLabel(cx, y1 + s1 * 0.62 + 5 + s3 * 0.6, s3, sc2, 0, txc, 0.76 * al, mkc, 0, 0); }
            if (hot) pushLine(cx - wA / 2, y1 + s1 * 0.62 + 1, cx + wA / 2, y1 + s1 * 0.62 + 1, 0, 1.0, mkc, 0.8 * al, 1);   // under the pointer: underlined, as every door is
            W.sHits.push({ a: -2, gi: g.i, x: cx, y: y1, w: wA + 12, s: s1, b: g.count ? s3 * 1.5 + 6 : 0, on: kF > 0.5, big: true, nd: !!g.none }); } }
        g.sgSeen = fnow; }
      /* where a realm begins: a taller tick, and the realm's name beside it above the rim */
      for (const rm of mo.realms) { if (rm.th0 == null) continue; const t = un(rm.th0); if (t < thL || t > thR) continue; const p = at(t); if (!p || p[0] < left || p[0] > right) continue; pushLine(p[0], p[1] - 21, p[0], p[1] + 0.5, 0, 1.1, lnc, 0.9 * a0, 1);
        const sz = sm ? 11 : 11.5, w = wideOf(rm.name, sz, 0.5); if (p[0] + 8 + w > right) continue; const sp = spriteFor('bdR' + rm.i, rm.name, ja ? 'w' : 'e', sz * d, null, 490, true);
        if (sp) { const wb = sp.w * sz / sp.px, pb2 = 12 * sz / sp.px; pushLabel(p[0] + 7 - pb2 + wb / 2, p[1] - 21, sz, sp, 0, txc, 0.6 * a0, mkc, 0, 0); W.sHits.push({ a: -2, gi: null, x: p[0] + 7 + w / 2, y: p[1] - 21, w: w + 6, s: sz, b: 0, on: false, big: false, nd: true }); } }   // (the name stands at the head of the tall tick, above the ticks of the groups)
    }
    /** Light and mist carry the families. Each group that holds words has a soft pool of light in the sky where its
     * words stand (FS_SKY adds it to the clouds and to the river of heaven), brighter for a larger group and a step
     * brighter for the family the eye faces; the lanes between groups stay dark. In the widest pools, and always in
     * the faced one, the group's radical is written in the same light, large and soft: mist, not a sign. Both belong
     * to the sky's own depth: they stand where the group's middle words stand (1,500 deep) and pass with them. */
    const lightC = [];
    function lightFamilies(a0) {
      const mo = W.mOrder, E = view.eye, f = view.fwd, r = view.right, u = view.up, fnow = S.frame, DREF = 1500, cand = lightC; cand.length = 0;
      const prj = (th, y) => { const R = RE + DREF, dx = R * Math.sin(th) - E[0], dy = y - E[1], dz = R * Math.cos(th) - E[2], z2 = dx * f[0] + dy * f[1] + dz * f[2]; if (z2 < 240) return null; const sc = S.F / z2; return [S.px + (dx * r[0] + dy * r[1] + dz * r[2]) * sc, S.py - (dx * u[0] + dy * u[1] + dz * u[2]) * sc]; };
      for (const g of mo.live) { if (Math.abs(wrapA(g.mid - cam.a)) > 1.0) continue; const lit = g.sgSeen === fnow && g.sg && g.sg.lit ? g.sg.lit.x : 0, c = prj(g.mid, g.yC); let x, y, rx, ry, wide = 0;
        if (c) { const e = prj(g.mid + g.span * fanK(DREF, g.fan) / 2, g.yC), t = prj(g.mid, g.yC + g.high / 2 + 60); x = c[0]; y = c[1]; wide = e ? Math.abs(e[0] - x) : 60; rx = Math.max(46, wide * 1.2 + 30); ry = Math.max(46, (t ? Math.abs(t[1] - y) : 60) * 1.05 + 24); }
        else if (lit > 0.3) { x = S.px; y = S.py; rx = S.W * 0.42; ry = S.H * 0.36; }   // flown in past its middle depth: the family's light is all round the eye
        else continue;
        if (x + 2.4 * rx < 0 || x - 2.4 * rx > S.W || y + 2.4 * ry < 0 || y - 2.4 * ry > S.H) continue;
        cand.push({ g, x, y, rx, ry, lit, k: a0 * (0.14 + 0.26 * Math.sqrt(Math.min(1, g.words.length / 420))) * (1 + 0.85 * lit), ga: c && g.cell ? a0 * (0.11 * smooth(50, 130, wide) + 0.25 * lit) * smooth(S.W * 0.62, S.W * 0.30, Math.abs(x - S.px)) : 0 }); }
      cand.sort((p, q) => q.lit - p.lit || q.k * q.rx * q.ry - p.k * p.rx * p.ry);
      const pl = S.pools, pk = S.poolK, n = Math.min(pk.length, cand.length); for (let q = 0; q < n; q += 1) { const c = cand[q]; pl[q * 4] = c.x; pl[q * 4 + 1] = c.y; pl[q * 4 + 2] = c.rx; pl[q * 4 + 3] = c.ry; pk[q] = c.k; }
      cand.sort((p, q) => q.ga - p.ga); const gl2 = S.glyphs, gc = S.glyphC;
      for (let m = 0; m < 4 && m < cand.length; m += 1) { const c = cand[m]; if (c.ga < 0.004) break; gl2[m * 4] = c.x; gl2[m * 4 + 1] = c.y; gl2[m * 4 + 2] = clamp(Math.min(1.9 * c.ry, 2.6 * c.rx), 90, S.H * 0.56); gl2[m * 4 + 3] = c.ga; gc[m * 4] = c.g.cell[0]; gc[m * 4 + 1] = c.g.cell[1]; gc[m * 4 + 2] = RAD_CELL / 2048; gc[m * 4 + 3] = 2.7; }   // (read from the third level of the sheet: strokes as soft as brushed mist)
    }
    /** The heads. In the radical order every character that begins two words or more stands over its own words, in the
     * brush hand and the colour of the shared character, a little nearer than the nearest of them: the visible head
     * of its family, tied by a hairline to the nearest of its words in print. Characters that share a sound part are
     * neighbours on the ring, so their heads are neighbours too. A head is a door to its character. Far heads are
     * left out: out there their words are points of light. A head stands only while one of its own words is in print
     * beside it, and steps aside for a nearer head, for a name on the horizon and for one of his own words. Gold is
     * his own words and nothing else: a head is written in the look's ink; only its hairline is in the accent. */
    function drawHeads(a0) {
      const D = W.D, E = view.eye, f = view.fwd, r = view.right, u = view.up, F = S.F, d = S.dpr, mk = S.pal.mark, fr = W.frontList, fv = W.vis, fa = W.visAt, fnow = S.frame, ease = Math.min(1, dtSign * 9), top = S.H * 0.74, cand = headC; cand.length = 0;
      const gs = W.mOrder.groups, cAt = W.candAt, cX = W.candX, cY = W.candY, cS = W.candS, tx = S.pal.text; headCol[0] = lerp(tx[0], mk[0], 0.2); headCol[1] = lerp(tx[1], mk[1], 0.2); headCol[2] = lerp(tx[2], mk[2], 0.2);   // one hue, one meaning: gold is his own words; a head is the look's ink in the brush hand, warmed a fifth of the way, and only its hairline is in the accent
      for (const h of W.mOrder.heads) { if (h.bare >= 0 && !W.front[h.bare]) continue; const dx = h.x - E[0], dy = h.y - E[1], dz = h.z - E[2], z2 = dx * f[0] + dy * f[1] + dz * f[2]; if (z2 < 150 || z2 > 2400) continue;
        const g = gs[h.gi], lit = g.sgSeen === fnow && g.sg && g.sg.lit ? g.sg.lit.x : 0, sc = F / z2, size = Math.min(40, WS * 1.2 * sc) * (0.74 + 0.26 * lit) /* full size in the family the eye faces, three quarters elsewhere */; if (size < 11) continue; h.lit = lit; const x = S.px + (dx * r[0] + dy * r[1] + dz * r[2]) * sc; if (x < -30 || x > S.W + 30) continue; const y = S.py - (dx * u[0] + dy * u[1] + dz * u[2]) * sc; if (y < 34 || y > top) continue;
        const deck = 1 - smooth(0.245, 0.315, -dy / Math.sqrt(dx * dx + dy * dy + dz * dz)); if (deck < 0.05) continue; h.px = x; h.py = y; h.ps = size; h.pz = z2; h.pd = deck; cand.push(h); }
      cand.sort((p, q) => p.pz - q.pz);   // the nearest first: a head that would stand on a nearer head, on a sign or on one of his own words steps aside
      const put = [];
      for (const h of cand) { const x = h.px, y = h.py, size = h.ps, z2 = h.pz;
        const hy = h.a > 0.5 ? 5 : 0;   // a head that stands keeps standing until it is clearly covered: none comes and goes on the small float of a word
        let free = maskAt(x, y) > 0.45 && !put.some((o) => Math.abs(x - o.px) < (size + o.ps) * 0.56 + 4 - hy && Math.abs(y - o.py) < (size + o.ps) * 0.6 + 3 - hy) && !W.sHits.some((g) => Math.abs(x - g.x) < g.w / 2 + size * 0.6 + 5 - hy && y > g.y - g.s * 0.8 - size * 0.62 - 4 + hy && y < g.y + g.s * 0.8 + g.b + size * 0.62 + 4 - hy);
        if (free) for (const wi of fr) { if (cAt[wi] < fnow - 1) continue; if (Math.abs(x - cX[wi]) < size * 0.6 + W.len[wi] * cS[wi] * 0.52 + 22 - hy && Math.abs(y - cY[wi]) < size * 0.62 + cS[wi] * 0.62 + 6 - hy) { free = false; break; } }   // (one of his own words, where it stands: its float never decides a head)
        /* a head stands only where one of its own words stands clear of it, near enough to be printed. This is decided from where the words are (a frame ago), never from
         * how strongly one is printed just now: a head's own room must not be what hides the word it stands for (and such a word does not step back from its head: see drawField) */
        let stand = false; if (free) for (const wi of h.words) { if (cAt[wi] < fnow - 1 || W.front[wi] || cS[wi] < 7) continue; const ax = Math.abs(cX[wi] - x), ay = Math.abs(cY[wi] - y); if ((ax > size * 0.6 + W.len[wi] * cS[wi] * 0.52 + 3 - hy || ay > size * 0.6 + cS[wi] * 0.62 + 2 - hy) && ax * ax + ay * ay < (236 + 2 * hy) * (236 + 2 * hy)) { stand = true; break; } }
        if (!stand) free = false;
        /* the tie: to its nearest own word that is in print (where it was a frame ago) */
        let best = -1, bd = 240; if (free) for (const wi of h.words) { if (fa[wi] < fnow - 1 || W.front[wi]) continue; const o = wi * 5; if (fv[o + 3] < 0.3 || fv[o + 1] > band.y - 8) continue; const dd = Math.hypot(fv[o] - x, fv[o + 1] - y); if (dd < bd && dd > size * 0.7) { bd = dd; best = wi; } }   // (never to a word that is sinking into the mist)
        if (free) put.push(h); if (h.seen !== fnow - 1) h.a = 0; h.seen = fnow; h.a += ((free ? 1 : 0) - h.a) * ease; if (h.a < 0.03) continue;
        const hot = W.hoverKey === 'h:' + h.k, al = a0 * h.a * h.pd * (hot ? 1 : lerp(0.92, 0.5, smooth(800, 2300, z2)) * (0.78 + 0.22 * h.lit)) * smooth(11, 13.5, size), sp = spriteFor('hd' + h.k, D.kanji[h.k][0], 'k', size * d, null, 470 + size); if (!sp) continue;
        pushLabel(x, y + size * 0.015, size * 1.035, sp, 0, S.pal.c[0], 0.6 * al, mk, 0, 3.0); pushLabel(x, y, size, sp, 0, hot ? tx : headCol, al, mk, 0, 0);
        if (best >= 0) { const o = best * 5, wx = fv[o], wy = fv[o + 1], ddx = wx - x, ddy = wy - y, k0 = 1 / Math.max(Math.abs(ddx) / (size * 0.56 + 3), Math.abs(ddy) / (size * 0.62 + 3), 1e-6), k1 = 1 / Math.max(Math.abs(ddx) / (fv[o + 4] / 2 + 3), Math.abs(ddy) / (fv[o + 2] * 0.6 + 3), 1e-6); if (k0 + k1 < 0.92) pushLine(x + ddx * k0, y + ddy * k0, wx - ddx * k1, wy - ddy * k1, 0, 0.8, mk, 0.34 * al, 1); }
        W.hHits.push({ k: h.k, x, y, s: size, on: h.a > 0.5 }); }
    }
    const headC = [], headCol = [0, 0, 0];
    /** The learner's own words do not belong to one place on the ring: they keep him company. They stand in a small
     * ring of their own round the eye's place on its circle and turn slowly, so they too pass from right to left,
     * nearest and fastest, and a dozen are always in view whichever way he looks. */
    const mine = { turn: 0, ang: null, dist: null, y: null };
    function placeFront(out) {
      const rnd = T.mulberry(77), m = W.frontList.length; mine.ang = new Float32Array(m); mine.dist = new Float32Array(m); mine.y = new Float32Array(m);
      const placed = [];
      W.frontList.forEach((i, j) => { const dist = lerp(ZR.f[0], ZR.f[1], rnd()), a0 = ((0.5 + j * 0.7548776662466927) % 1) * TAU, y0 = lerp(-62, 118, (0.5 + j * 0.5698402909980532) % 1), hw = (W.len[i] * 0.52 * WS + 15) / dist + 0.012, hh = (0.62 * WS + 8) / dist;
        /* its own place if that is free; else the nearest free place round the ring, trying the other heights too */
        let ang = a0, y = y0, ok = false; const clash = (a2, y2) => placed.some((o) => Math.abs(wrapA(a2 - o.a)) < hw + o.hw && Math.abs(y2 / dist - o.y / o.d) < hh + o.hh);
        for (let t = 0; t < 90 && !ok; t += 1) { const da = (t === 0 ? 0 : Math.ceil(t / 2) * 0.05 * (t % 2 ? 1 : -1)); for (const yy of (t === 0 ? [y0] : [y0, -30, 30, 90, -62, 118])) { if (!clash(a0 + da, yy)) { ang = a0 + da; y = yy; ok = true; break; } } }
        placed.push({ a: ang, y, d: dist, hw, hh }); mine.ang[j] = ang; mine.dist[j] = dist; mine.y[j] = y; });
      moveFront(out);
    }
    function moveFront(out) {
      const ax = Math.sin(cam.a) * RE, az = Math.cos(cam.a) * RE; W.frontList.forEach((i, j) => { const b = mine.ang[j] - mine.turn; out[i * 3] = ax + mine.dist[j] * Math.sin(b); out[i * 3 + 1] = mine.y[j]; out[i * 3 + 2] = az + mine.dist[j] * Math.cos(b); });
    }
    function setFront(list) {
      if (!W.D) { opt.front = list; return; }
      const idx = []; for (const it of list) { const w = Array.isArray(it) ? it[0] : it; const i = W.byWord.get(w); if (i != null && !idx.includes(i)) idx.push(i); }
      W.front.fill(0); W.frontList = idx; for (const i of idx) W.front[i] = 1;
      W.layout[W.lens](W.P); placeFront(W.P); W.Pb.set(W.P); W.morph = { x: 1, v: 0 };
    }
    api.setFront = setFront;
    /** Re-form the whole sky by another order: every word flies to its new place, a few at a time. */
    function setLens(name) {
      if (!W.ready || !W.layout[name] || name === W.lens) return;
      if (name === 'star') { if (tgt.ov > 0.5) setOver(false); if (!star.home) starHome(); cam.aTo = null; }
      else if (W.lens === 'star') { nearby = null; star.fly = null; cam.a += cam.yaw.x; tgt.yaw = 0; cam.yaw.x = 0; cam.yaw.v = 0; tgt.pitch = 0; vel.a = vel.yaw = vel.pitch = 0; if (star.far) { star.far = false; if (W.onOver) W.onOver(false); } }   // leaving the stars: the eye goes back to its circle, facing the way it faced
      W.prevLens = W.lens; W.lens = name; W.secCache = null; W.Pa.set(W.P); W.layout[name](W.Pb); placeFront(W.Pb); W.morph = { x: S.reduced ? 1 : 0, v: 0 }; W.morphAt = S.reduced ? S.t - 9 : S.t; if (S.reduced) W.P.set(W.Pb);
      /* choosing the order of reading turns the eye to the nearest article, so what he sees first is a group with its title */
      if (name === 'read' && W.rOrder) { const a = ((cam.a % TAU) + TAU) % TAU, rs = W.rOrder.restStart; if (rs > 1 && (a > rs - 0.5 || a < 0.5)) cam.aTo = a - rs < TAU - a && a > rs - 0.5 ? rs - 0.6 : 0.6; }
      /* choosing the radical groups turns the eye to the nearest large group: what he sees first is one whole family in the middle of the view, with its name under it */
      if (name === 'mean') { let best = null, bd = 9; for (const g of radicalOrder().groups) { if (g.span < 0.09) continue; const d = Math.abs(wrapA(g.mid - cam.a)); if (d < bd) { bd = d; best = g; } } if (best) faceGroup(best); }
      if (W.onLens) W.onLens(name);
    }
    api.setLens = setLens; W.setLens = setLens;

    /* ------------------------------------------------------------ the eye
     * a = where the eye stands on its circle; yaw and pitch = where it looks, from straight outward; offY, offZ =
     * how far it has risen and flown outward; ov = 0 inside the ring, 1 high above it looking down on the whole. */
    const tgt = { yaw: 0, pitch: 0, offY: 0, offZ: 0, ov: 0, phi: 0.60 }, vel = { a: 0, yaw: 0, pitch: 0 };
    const arrive = { x: S.reduced ? 0 : 1, v: 0 };   // the first seconds: the eye comes down and forward into the ring, once
    const awake = new Map();    // word index -> spring, for words that have been touched
    let hover = -1, hoverKind = '', grabbed = false, pullBack = 0; const openK = { x: 0, v: 0 }, famS = { x: 0, v: 0 };
    const pinch = { ids: new Map(), d0: 0, mx: null, my: null, fresh: false, anc: null };
    const hand = { anc: null, kind: '', gx: 0, gy: 0, px: 0, py: 0, rx: 0, ry: 0, t: 0, va: 0, vp: 0, sp: 0, free: 0 };   // (the hold, 2026-11-25) what the hand has taken hold of among the stars; where that must stand in this frame (gx, gy); for two fingers on a trackpad the pointer's place (px, py), how far the fingers have gone that the eye has not yet shown (rx, ry) and how fast the sky passes under the pointer (sp, px a second); when the hand last moved; how fast the eye is being turned and tilted (va, vp); free: frames in which the planes may be decided although the hand holds
    const wh = { t: 0, kind: '', anc: null, po: 0, pp: 0, m: 0, fresh: true, mute: false, gs: 1, at: -1e9 };   // (the hand, 2026-11-24) the stream of the wheel: when its last step came, what sends it, what it holds, how large the last step was
    const view = S.view = { eye: [0, 0, RE], fwd: [0, 0, 1], right: [1, 0, 0], up: [0, 1, 0], over: 0 };
    W.cam = cam; W.tgt = tgt;
    W.famLift = () => (S.small ? 0.15 : 0.105);   // a whole family opened: the eye looks up this much, so the family stands in the sky above the horizon and the sea of clouds, not in them
    const wrapA = (a) => { a %= TAU; if (a > Math.PI) a -= TAU; else if (a < -Math.PI) a += TAU; return a; };
    S.update = (dt) => {
      const web = W.web, isOpen = !!(web && web.isOpen()), over = tgt.ov > 0.5, inStar = W.lens === 'star' && star.ok;
      if (S.reduced) { S.driftK.x = 0; S.driftK.v = 0; } else spring(S.driftK, isOpen || grabbed || over || W.kbFocus || inStar ? 0 : hover >= 0 ? 0.12 : 1, 3.2, dt);   // (the stars stand still until his hand moves them)
      if (W.fonts && arrive.x > 0.0005) spring(arrive, 0, 1.55, dt);
      /* a word or a character opened: the sky steps back (dim). A whole family opened: the sky stays as it is, lit, and the words fall back to points of light (famK) */
      const fam = isOpen && !!(web.famOpen && web.famOpen()); spring(S.dim, isOpen && !fam ? 1 : 0, 4.2, dt); spring(famS, fam ? 1 : 0, 4.2, dt); W.famK = famS.x < 0.004 ? 0 : famS.x; spring(openK, isOpen && !fam ? 1 : 0, 4.0, dt);
      if (!grabbed) { if (inStar) starOrbit(vel.a * dt); else cam.a += vel.a * dt; tgt.yaw += vel.yaw * dt; tgt.pitch += vel.pitch * dt; const f = Math.exp(-dt * (inStar ? 9 : 2.6)); vel.a *= f; vel.yaw *= f; vel.pitch *= f; if (inStar) { if (Math.abs(vel.a) < 2e-4) vel.a = 0; if (Math.abs(vel.pitch) < 2e-4) vel.pitch = 0; } }   // (among the stars a push glides on and comes to rest in under half a second)
      W.driftStep = (S.drift / RE) * S.driftK.x * dt; cam.a += W.driftStep; mine.turn += (S.drift / 420) * S.driftK.x * dt;
      if (cam.aTo != null) { const da = wrapA(cam.aTo - cam.a); cam.a += da * Math.min(1, dt * 3.4); if (Math.abs(da) < 0.002) cam.aTo = null; }
      if (inStar) { wh.oa = 0; wh.op = 0; } else if (wh.oa || wh.op) { const k = S.reduced ? 1 : 1 - Math.exp(-dt * 60), a = Math.abs(wh.oa) < 2e-6 ? wh.oa : wh.oa * k, b = Math.abs(wh.op) < 2e-6 ? wh.op : wh.op * k; wh.oa -= a; wh.op -= b; cam.a += a; tgt.pitch += b; }   // (two fingers in the other orders: their steps reach the eye over about one frame, so two that arrive together and a frame without one do not show)
      tgt.pitch = inStar ? clamp(tgt.pitch, -0.5, 1.15) : clamp(tgt.pitch, -1.15, 0.95); tgt.offZ = clamp(tgt.offZ, -240, 2300); tgt.offY = clamp(tgt.offY, -240, 520);
      starStep(dt, inStar);
      /* (2026-11-25) In the other orders the eye followed the hand through a spring ("with a little weight"): measured on a drag at 720 px a second it stood 107 px behind the hand sideways
       * and 44 px up and down in the middle frame, and a two-finger stroke of 180 px trailed by up to 103 px. While the hand has the sky (a drag, two fingers, the glide of a throw)
       * the eye now stands where the hand has put it; the spring carries only what moves the eye without a hand. */
      if (!inStar && (grabbed || S.t - (wh.at || -9) < 0.14 || Math.abs(vel.yaw) + Math.abs(vel.pitch) > 2e-3)) { cam.yaw.x = tgt.yaw; cam.yaw.v = 0; cam.pitch.x = tgt.pitch; cam.pitch.v = 0; } else { spring(cam.yaw, tgt.yaw, 9, dt); spring(cam.pitch, tgt.pitch, inStar ? 30 : 9, dt); } spring(cam.offY, tgt.offY, 6, dt); spring(cam.offZ, tgt.offZ, 5, dt); if (S.reduced) { cam.ov.x = tgt.ov; cam.ov.v = 0; } else spring(cam.ov, tgt.ov, 2.4, dt);
      spring(cam.phi, tgt.phi, 7, dt);
      eyeView();
      if (hand.anc) handStep(dt);   // (the hold: what the hand has taken stands under it in this very frame, see handSolve)
      if (W.morph && W.morph.x < 1) { spring(W.morph, 1.02, 1.9, dt); const m = Math.min(1, W.morph.x), P = W.P, A = W.Pa, B = W.Pb, st = W.stg; for (let i = 0; i < W.n; i += 1) { let k = clamp(m * 1.7 - st[i] * 0.7, 0, 1); k = k * k * (3 - 2 * k); const o = i * 3; P[o] = A[o] + (B[o] - A[o]) * k; P[o + 1] = A[o + 1] + (B[o + 1] - A[o + 1]) * k; P[o + 2] = A[o + 2] + (B[o + 2] - A[o + 2]) * k; } if (m >= 1) { W.P.set(W.Pb); W.morph.x = 1; } if (mine.ang) moveFront(W.P); }
      if (mine.ang && !(W.morph && W.morph.x < 1)) moveFront(W.P);
      for (const [i, s] of awake) { spring(s, i === hover && hoverKind === 'w' ? 1 : 0, 9, dt); if (s.x < 0.004 && i !== hover) awake.delete(i); }
      if (web) web.update(dt);
    };
    // On a short phone the family at the centre of a fold can dip under
    // the return button before the field of view has widened. Open the
    // lens first, then tip toward the zenith. The eye and every projected
    // point (including the picking ray) share this reversible angle.
    function foldPitch(t, small, height, foot) {
      if (!small || !(t > 0 && t < 1)) return t;
      const room = Math.max(0, Math.min(1, (height - foot - 650) / 280));
      const lead = 1 - room * room * (3 - 2 * room);
      return t - lead * t * (1 - t);
    }
    /** Where the eye stands and how it looks, from where the hand and the clocks have set it. No clock runs in here: it may be asked again within one frame (the hold does). */
    function eyeView() {
      const e = cam.ov.x <= 0 ? 0 : cam.ov.x >= 1 ? 1 : cam.ov.x * cam.ov.x * (3 - 2 * cam.ov.x), sa = Math.sin(cam.a), ca = Math.cos(cam.a);
      const rIn = RE + cam.offZ.x + openK.x * 90 - arrive.x * 230, px = S.parS.x.x, py = S.parS.y.x;
      const ex = sa * rIn + ca * px, ey = cam.offY.x + py + arrive.x * 170, ez = ca * rIn - sa * px;            // inside: on the circle, looking out
      const ok = Math.max(1, (5900 / (S.W / (2 * S.F))) / 12580) * (1 + 1.25 * S.foot / Math.max(1, S.H)), ph = cam.phi.x, tk = smooth(0.60, 1.30, ph), Dv = 12397 * ok * lerp(1, 1.70, tk), back = lerp(-222, 1040, tk) - Dv * Math.cos(ph), ox = sa * back, oy = Dv * Math.sin(ph), oz = ca * back;   // above: the eye circles the hub at the tilt the hand gave it; straighter down it stands farther off, so the whole wheel and its names still fit
      view.eye[0] = lerp(ex, ox, e); view.eye[1] = lerp(ey, oy, e); view.eye[2] = lerp(ez, oz, e); view.over = e;
      const yaw = cam.a + cam.yaw.x * (1 - e), pitch = lerp(lerp(cam.pitch.x - arrive.x * 0.055 * (1 - star.kk) + famS.x * W.famLift(), -cam.phi.x, e), Math.PI / 2, foldPitch(star.fzS, S.small, S.H, S.foot) * star.kk), sy = Math.sin(yaw), cy = Math.cos(yaw), sp = Math.sin(pitch), cp = Math.cos(pitch);
      view.fwd[0] = sy * cp; view.fwd[1] = sp; view.fwd[2] = cy * cp; view.right[0] = cy; view.right[1] = 0; view.right[2] = -sy; view.up[0] = -sy * sp; view.up[1] = cp; view.up[2] = -cy * sp;
      if (star.kk > 0) { const k = star.kk, sE = star.E;   // among the stars the eye stands where his hand has carried it (the pointer still shifts it a little: the near layer of stars passes the deeper one)
        const pk = clamp((STAR_R - (sE[0].x * sy + sE[2].x * cy)) / 2720, 0.06, 2.6) * lerp(2.2, 1, clamp(star.selS.x, 0, 1)), qx = px * pk, qy = py * pk; W.sway = [qx, qy]; W.swayMax = [16 * pk, 9 * pk];   /* (builder 4: the pointer no longer moves the eye itself. It carries what is drawn, plane by plane, after everything has been decided where it rests: see LENS.bx and swX. So nothing can come or go because the pointer moved) */   // (2.2: the pointer carries the eye far enough for the layers of the sky to part plainly, see LENS; with a star touched it carries it as little as before, so the touched star stays in the middle)   // (in proportion to how far off the wall of stars is: the wall shifts by the same few px at every distance, and what the pointer rests on stays under it while the eye comes nearer)
        const zk = 1 - star.fzS;   // (the farthest view: the eye stands at the hub and looks straight up, and the whole ring of constellations lies round the zenith)
        view.eye[0] = lerp(view.eye[0], sE[0].x * zk, k); view.eye[1] = lerp(view.eye[1], lerp(12 * star.u, sE[1].x, zk), k); view.eye[2] = lerp(view.eye[2], sE[2].x * zk, k); }
    }
    /** Fly along the line of sight: forward is wherever the eye is looking. */
    function fly(dist) {
      const yaw = cam.yaw.x, pitch = cam.pitch.x, cp = Math.cos(pitch), r = Math.max(400, RE + cam.offZ.x);
      cam.a += Math.sin(yaw) * cp * dist / r; tgt.offY += Math.sin(pitch) * dist; tgt.offZ += Math.cos(yaw) * cp * dist;
    }
    function resetView() { if (W.lens === 'star' && star.ok) { W.starLetGo(true); const a = cam.a + cam.yaw.x, re = STAR_R - star.u * S.F / HOME_U; starFlyTo([re * Math.sin(a), 12 * star.u, re * Math.cos(a)], a, 0.02, Math.log(S.F)); return; }   // among the stars: back to the resting distance, level, facing the way he faces
      tgt.yaw = 0; tgt.pitch = 0; tgt.offY = 0; tgt.offZ = 0; tgt.ov = 0; vel.a = vel.yaw = vel.pitch = 0; }
    function setOver(on) { if (W.lens === 'star' && star.ok && tgt.ov < 0.5) { starFar(!!on); return; }   // among the stars the far view is the whole ring of constellations
      tgt.ov = on ? 1 : 0; tgt.yaw = 0; tgt.pitch = 0; tgt.offY = 0; tgt.offZ = 0; if (on) { tgt.phi = 0.60; cam.phi.x = 0.60; cam.phi.v = 0; } vel.a = vel.yaw = vel.pitch = 0; if (on && W.web && W.web.isOpen()) W.web.close(); pullBack = 0; if (W.onOver) W.onOver(!!on); }
    api.overview = setOver; api.resetView = resetView; W.setOver = setOver; W.resetView = resetView;
    W.lookUp = () => { if (tgt.ov > 0.5) setOver(false); if (W.web && W.web.isOpen()) W.web.close(); tgt.pitch = tgt.pitch > 0.45 ? 0 : 0.66; vel.pitch = 0; };

    /** Where word i is on screen right now (CSS px), or null if it is behind the eye. */
    function project(i) {
      const E = view.eye, o = i * 3, dx = W.P[o] - E[0], dy = W.P[o + 1] - E[1], dz = W.P[o + 2] - E[2], f = view.fwd, r = view.right, u = view.up;
      if (star.kk > 0.5) { let k0 = -1; for (const k of W.D.words[i][4]) if (star.con[k] >= 0) { k0 = k; break; } if (k0 < 0 || !sproj(star.P, k0 * 3, sp3)) return null; { const c = star.cons[star.con[k0]]; if (c.ok) lpt(c, sp3, layOf(k0)); } return { x: sp3[0], y: sp3[1], sc: sp3[2], z2: S.Fz / sp3[2], size: WS * sp3[2] }; }   // among the stars a word is at its first star
      const z2 = dx * f[0] + dy * f[1] + dz * f[2]; if (z2 < 40) return null; const sc = S.F / z2;
      return { x: S.px + (dx * r[0] + dy * r[1] + dz * r[2]) * sc, y: S.py - (dx * u[0] + dy * u[1] + dz * u[2]) * sc, sc, z2, size: WS * sc };
    }
    W.project = project; W.WS = WS; W.awake = awake; W.wrapX = wrapX; W.fieldAlpha = () => base.alpha.x;

    /* ------------------------------------------------------------ the field */
    const hits = []; W.hits = hits;
    /* tidy sky: a word that would sit on top of a nearer word steps back, so no two words print over each other */
    const CW = 18, CH = 11; let occ = new Uint8Array(1), oc = 0, orw = 0, occH = new Int16Array(1), hOf = new Int16Array(1);
    let cI = new Int32Array(1), cX = new Float32Array(1), cY = new Float32Array(1), cS = new Float32Array(1), cZ = new Float32Array(1), cD = new Float32Array(1), cR = new Float32Array(1), cP = new Float32Array(1), ord = [];
    const DOT = { u: 0, v: 0 }, ptc = [0, 0, 0], hubc = [0, 0, 0];
    /* a far word is a point of light: by level, index 0 = no level, 5 = N5. Common words bright, large and warm; rare ones small and cool */
    const PT_A = [0.26, 0.32, 0.38, 0.48, 0.60, 0.72], PT_S = [2.0, 2.1, 2.4, 2.8, 3.3, 3.8], PT_C = [1, 1, 0.85, 0.62, 0.34, 0.10];
    function maskAt(x, y) { let m = smooth(0, 28, x) * smooth(0, S.small ? 18 : 28, S.W - x); const list = S.mask; if (list) for (const b of list) { const qx = Math.abs(x - b[0]) - b[2], qy = Math.abs(y - b[1]) - b[3], d = Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0); m *= 1 - b[5] * (1 - smooth(0, b[4], d)); } return m; }
    function drawField(dt) {
      const D = W.D, pal = S.pal, n = W.n, F = S.F, Wd = S.W, Hd = S.H, dpr = S.dpr, P = W.P;
      const E = view.eye, f = view.fwd, r = view.right, u = view.up, over = view.over, dim = S.dim.x, web = W.web;
      const fieldA = base.alpha.x, tc = pal.text, tf = pal.textFar, mk = pal.mark, tNow = S.t, E0 = E[0], E1 = E[1], E2 = E[2];
      hits.length = 0;
      const cols = Math.ceil(Wd / CW) + 2, rows = Math.ceil(Hd / CH) + 2; if (oc !== cols || orw !== rows) { oc = cols; orw = rows; occ = new Uint8Array(cols * rows); } else occ.fill(0);
      for (const h of W.gHits) { const c0 = Math.max(0, ((h.x - h.w / 2 - 6) / CW) | 0), c1 = Math.min(cols - 1, ((h.x + h.w / 2 + 6) / CW) | 0), r0 = Math.max(0, ((h.y - h.s * 0.8) / CH) | 0), r1 = Math.min(rows - 1, ((h.y + h.s * 0.8) / CH) | 0); for (let rr = r0; rr <= r1; rr += 1) for (let cc = c0; cc <= c1; cc += 1) occ[rr * cols + cc] = 2; }   // a pattern of grammar keeps its room too
      /* a touched word keeps room for its reading above and its meaning below: its neighbours step back while it is touched */
      for (const [wi, sw] of awake) { if (sw.x < 0.3 || W.visAt[wi] < S.frame - 2) continue; const o = wi * 5, hw = W.vis[o + 4] / 2 + 16, hh = W.vis[o + 2] * 0.62 + 26, c0 = Math.max(0, ((W.vis[o] - hw) / CW) | 0), c1 = Math.min(cols - 1, ((W.vis[o] + hw) / CW) | 0), r0 = Math.max(0, ((W.vis[o + 1] - hh) / CH) | 0), r1 = Math.min(rows - 1, ((W.vis[o + 1] + hh) / CH) | 0); for (let rr = r0; rr <= r1; rr += 1) for (let cc = c0; cc <= c1; cc += 1) occ[rr * cols + cc] = 3; }
      if ((W.lens === 'read' || W.lens === 'mean') && W.sHits) for (const h of W.sHits) { const c0 = Math.max(0, ((h.x - h.w / 2 - 10) / CW) | 0), c1 = Math.min(cols - 1, ((h.x + h.w / 2 + 10) / CW) | 0), r0 = Math.max(0, ((h.y - h.s * 0.7 - 10) / CH) | 0), r1 = Math.min(rows - 1, ((h.y + h.s * 1.0 + 10 + (h.b || 0)) / CH) | 0); for (let rr = r0; rr <= r1; rr += 1) for (let cc = c0; cc <= c1; cc += 1) occ[rr * cols + cc] = 2; }   // a title keeps its room: far words step back from it
      const isMean = W.lens === 'mean' && !!W.mOrder && !!W.hHits, homeK = isMean ? W.mOrder.homeK : null, rOf = isMean ? W.mOrder.realmOf : null, litG = isMean ? W.mOrder.litG : null, famK = W.famK || 0, famG = isMean && W.famG != null ? W.famG : -1;
      const kb = W.ovBoxes || [], inKeep = (x, y) => { for (let q = 0; q < kb.length; q += 1) if (Math.abs(x - kb[q][0]) < kb[q][2] && Math.abs(y - kb[q][1]) < kb[q][3]) return true; return false; };   // from above, in the radical order: the names of the levels, which no point of light may cover
      if (isMean) { if (occH.length !== occ.length) occH = new Int16Array(occ.length); else occH.fill(0); if (hOf.length < W.nk) hOf = new Int16Array(W.nk);   // a head keeps its room too; its cells remember whose they are, so a word of its own that stands clear of its glyph need not step back from it
        W.hHits.forEach((h, q) => { hOf[h.k] = q + 1; const c0 = Math.max(0, ((h.x - h.s * 0.6 - 3) / CW) | 0), c1 = Math.min(cols - 1, ((h.x + h.s * 0.6 + 3) / CW) | 0), r0 = Math.max(0, ((h.y - h.s * 0.6) / CH) | 0), r1 = Math.min(rows - 1, ((h.y + h.s * 0.6) / CH) | 0); for (let rr = r0; rr <= r1; rr += 1) for (let cc = c0; cc <= c1; cc += 1) { const o2 = rr * cols + cc; if (occ[o2] === 0) { occ[o2] = 2; occH[o2] = q + 1; } } }); }
      if (cI.length < n) { cI = new Int32Array(n); cX = new Float32Array(n); cY = new Float32Array(n); cS = new Float32Array(n); cZ = new Float32Array(n); cD = new Float32Array(n); cR = new Float32Array(n); cP = new Float32Array(n); W.clr = new Float32Array(n).fill(1); W.hid = new Uint8Array(n); }
      const clr = W.clr, hid = W.hid, ease = Math.min(1, dt * 10);
      /* giant characters, far beyond the ring: tone on tone */
      const mph = W.morph ? Math.min(1, W.morph.x) : 1, giantsOf = (lens) => (lens === 'form' ? ghost.list : lens === 'sound' ? ghost.kana : [])   /* (the radical order has no giants of this kind: there the sky itself writes each family's radical in light, see lightFamilies) */;
      if (ghost.done) for (const g of giantsOf(mph > 0.5 ? W.lens : W.prevLens)) { const gw = Math.abs(mph - 0.5) * 2; const dx = g.x - E0, dy = g.y - E1, dz = g.z - E2, z2 = dx * f[0] + dy * f[1] + dz * f[2]; if (z2 < 400) continue; const sc = F / z2, x = S.px + (dx * r[0] + dy * r[1] + dz * r[2]) * sc; if (x < -500 || x > Wd + 500) continue;
        const y = S.py - (dx * u[0] + dy * u[1] + dz * u[2]) * sc, size = 880 * sc, dep = -dy / Math.hypot(dx, dy, dz);
        const fade = (1 - smooth(0.17, 0.27, dep)) * (1 - smooth(0, 0.6, over)) * fieldA; if (fade < 0.01 || y < -size || y > Hd + size) continue; const ga = (W.lens === 'form' && mph > 0.5 ? 0.32 : 0.44) * fade * gw * (1 - dim); pushLabel(x, y, size, null, 0, pal.ghost, ga, mk, 0, 0.3, g);   // (while a word is open the landmarks withdraw altogether)   // from above the rim of the chart names them instead
        if (W.fonts && ga > 0.12 && size > 60) { const ks = g.nm == null && g.k >= 0 ? kanjiSay(g.k) : null, nm = g.nm != null ? g.nm : g.k >= 0 ? (opt.lang === 'ja' ? (ks ? ks.rd.split('・')[0] : D.kanji[g.k][2][0] || D.kanji[g.k][3][0] || '') : ks ? ks.gl1 : D.kanji[g.k][1] || '') : '' /* (truth round: as the kanji's line says it, see kanjiSay) */; if (nm) { const sp = spriteFor('gn' + nm, nm, opt.lang === 'ja' ? 'w' : 'e', 14 * dpr, null, 620, true); if (sp) pushLabel(x, y + size * 0.47 + 12, 14, sp, 0, mk, Math.min(0.85, ga * 1.9), mk, 0, 0, null, true); } } }
      const taken = web ? web.taken : null, kinSet = W.kin, kinK = W.kinK || 0;
      /* pass 0: where is each word; far ones are points of light, near ones are candidates for print */
      let nc = 0;
      for (let i = 0; i < n; i += 1) {
        if (taken && taken.has(i)) continue;
        const o = i * 3, dx = P[o] - E0, dy = P[o + 1] - E1, dz = P[o + 2] - E2, z2 = dx * f[0] + dy * f[1] + dz * f[2]; if (z2 < 70) continue;
        const sc = F / z2, x = S.px + (dx * r[0] + dy * r[1] + dz * r[2]) * sc; if (x < -160 || x > Wd + 160) continue;
        let y = S.py - (dx * u[0] + dy * u[1] + dz * u[2]) * sc; if (y < -40 || y > Hd + 40) continue;
        const size = WS * sc, dep = -dy / Math.sqrt(dx * dx + dy * dy + dz * dz), deck = (1 - smooth(0.245, 0.315, dep)) * (1 - over) + over; if (deck < 0.02) continue;
        if (size < 7) {   // a point of light; it turns into writing as it comes near
          const l = W.lvl[i], isF = W.front[i] === 1, k = 1 - smooth(5.2, 7, size), a = Math.min(0.80, (isF ? 0.95 : PT_A[l]) * lerp(1, 0.5, smooth(4000, 16000, z2)) * (1 + 0.55 * over)) * k * deck * fieldA * (1 - 0.8 * dim) * (famK > 0 && !isF && !(famG >= 0 && rOf[i] === famG) ? 1 - 0.45 * famK : 1);   // (a whole family opened: the points of other families step back a little)
          if (a > 0.02 && !(kb.length && inKeep(x, y))) { const w2 = PT_C[l]; ptc[0] = tc[0] + (tf[0] - tc[0]) * w2; ptc[1] = tc[1] + (tf[1] - tc[1]) * w2; ptc[2] = tc[2] + (tf[2] - tc[2]) * w2; pushLabel(x, y, (isF ? 3.6 : PT_S[l]) * lerp(1, 0.72, smooth(4000, 16000, z2)) * (1 + 0.30 * over) * lerp(1, W.overScale || 1, over), null, 0, isF ? mk : ptc, a, mk, 0, 0, DOT); }
          if (size < 5.2) continue;
        }
        W.candAt[i] = S.frame; W.candX[i] = x; W.candY[i] = y; W.candS[i] = size;   // near enough to be printed: where it stands, for the heads (before its float, so that a head's standing never rides on it)
        if (famK > 0.01 && size >= 7) {   // a whole family opened: every word falls back to a point of light, the family's own a little brighter, his own in their gold
          const l = W.lvl[i], isF = W.front[i] === 1, own = famG >= 0 && rOf[i] === famG, a = Math.min(0.9, isF ? 0.95 : PT_A[l] * (own ? 1.3 : 0.62)) * famK * deck * fieldA;
          if (a > 0.02) { const w2 = PT_C[l]; ptc[0] = tc[0] + (tf[0] - tc[0]) * w2; ptc[1] = tc[1] + (tf[1] - tc[1]) * w2; ptc[2] = tc[2] + (tf[2] - tc[2]) * w2; pushLabel(x, y, (isF ? 3.6 : PT_S[l]) * (own ? 1.2 : 1), null, 0, isF ? mk : ptc, a, mk, 0, 0, DOT); }
          if (famK > 0.985) continue; }
        if (!S.reduced) y += Math.sin(tNow * (0.55 + (i % 7) * 0.045) + i * 1.7) * size * 0.055;   // each word floats a little on its own
        cI[nc] = i; cX[nc] = x; cY[nc] = y; cS[nc] = size; cZ[nc] = z2; cD[nc] = deck; cR[nc] = Math.sqrt(dx * dx + dy * dy + dz * dz); cP[nc] = isMean && W.front[i] !== 1 ? z2 * (1 - 0.42 * litG[rOf[i]]) : z2; nc += 1;   // (cP: the order in which words claim their room: nearest first; in the radical order the words of the family the eye faces come before nearer words of its neighbours)
      }
      ord.length = nc; for (let q = 0; q < nc; q += 1) ord[q] = q; ord.sort((a, b) => cP[a] - cP[b]);
      /* pass 1, near to far: claim room */
      for (let q = 0; q < nc; q += 1) {
        const c = ord[q], i = cI[c], x = cX[c], y = isMean ? W.candY[i] : cY[c] /* (the radical order: room is claimed where a word stands, not where its small float has carried it, so no word yields and returns by itself) */, size = cS[c], isF = W.front[i] === 1, len = W.len[i], nearK = cZ[c] < 350 ? 0.22 * size : 0, hw = len * size * 0.52 + (isF ? 10 : 3) + nearK, hh = size * 0.62 + (isF ? 6 : 2) + nearK * 0.5;
        const c0 = Math.max(0, ((x - hw) / CW) | 0), c1 = Math.min(cols - 1, ((x + hw) / CW) | 0), r0 = Math.max(0, ((y - hh) / CH) | 0), r1 = Math.min(rows - 1, ((y + hh) / CH) | 0);
        let hq = 0; if (isMean && !isF) { const q2 = hOf[homeK[i]]; if (q2) { const H = W.hHits[q2 - 1], m = hid[i] ? 2 : -3; if (Math.abs(x - H.x) > H.s * 0.6 + hw + m || Math.abs(y - H.y) > H.s * 0.6 + hh + m) hq = q2; } }   // a word that stands clear of its own head's glyph does not count that head's room (the coarse cells would otherwise hide the very word the head stands for)
        let hit = 0, tot = 0, h4 = 0; for (let rr = r0; rr <= r1; rr += 1) { const ro = rr * cols; for (let cc = c0; cc <= c1; cc += 1) { tot += 1; const v = occ[ro + cc]; if (v === 4) h4 += 1; if (v === 1 || v === 3 || v === 4 || (v === 2 && !isF && !(hq && occH[ro + cc] === hq))) hit += 1; } }
        const ratio = tot === 0 ? 0 : hit / tot, free = h4 < 2 && (awake.has(i) || (hid[i] ? ratio < 0.03 : ratio < 0.20)); hid[i] = free ? 0 : 1;
        if (free) for (let rr = r0; rr <= r1; rr += 1) { const ro = rr * cols; for (let cc = c0; cc <= c1; cc += 1) if (occ[ro + cc] !== 4) occ[ro + cc] = 1; }
        clr[i] += ((free ? 1 : 0) - clr[i]) * ease;
        /* the radical groups: a word that has no room is a point of light where it stands, not a gap: the family's far words are its stars, and resolve into writing as the eye flies in */
        if (isMean && !isF && clr[i] < 0.96 && size >= 7 && famK < 0.5 && occ[Math.min(rows - 1, Math.max(0, (y / CH) | 0)) * cols + Math.min(cols - 1, Math.max(0, (x / CW) | 0))] === 0) { const l = W.lvl[i], a = (1 - clr[i]) * PT_A[l] * cD[c] * fieldA * (1 - 0.8 * dim) * (1 - famK);
          if (a > 0.02) { const w2 = PT_C[l]; ptc[0] = tc[0] + (tf[0] - tc[0]) * w2; ptc[1] = tc[1] + (tf[1] - tc[1]) * w2; ptc[2] = tc[2] + (tf[2] - tc[2]) * w2; pushLabel(x, y, PT_S[l], null, 0, ptc, a, mk, 0, 0, DOT); } }
      }
      if (isMean) for (const h of W.hHits) hOf[h.k] = 0;
      const tr = W.morphAt != null ? 1 - smooth(1.9, 2.5, S.t - W.morphAt) : 0;   // 1 while the sky is re-forming: nothing passes blurred, and a word that would pass very large steps back instead
      /* pass 2, far to near: print */
      for (let q = nc - 1; q >= 0; q -= 1) {
        const c = ord[q], i = cI[c]; if (clr[i] < 0.02) continue; const x = cX[c], y = cY[c], size = cS[c], z2 = cZ[c], isF = W.front[i] === 1;
        const rd = cR[c]; let a = (isF ? 1 : lerp(0.82, 0.27, smooth(700, 2900, z2)) * lerp(1, 0.5, smooth(3200, 8000, z2))) * smooth(90, 250, rd) * smooth(70, 150, z2) * cD[c] * smooth(-30, 26, y) * clr[i] * smooth(5.2, 7, size);
        if (isMean && !isF) a = Math.min(1, a * (0.84 + 0.40 * litG[rOf[i]]));   // light carries the families: the words of the family the eye faces are the brightest in the sky
        const far = smooth(700, 2600, z2); let blur = (1 - tr) * (2.6 * (1 - smooth(110, 290, rd)) + (isF ? 0 : 0.30 * far));   // (a word on its way to a new place is never blurred)
        a *= 1 - tr * smooth(40, 58, size);   // (the sides and the buttons are a mask in the shader now: a word slides under it, see FS_LAB)
        const aw = awake.get(i), wk = aw ? aw.x : 0, kin = kinSet && kinSet.has(i) ? kinK : 0, lit = Math.max(wk, kin);
        a *= fieldA * (1 - 0.88 * dim * (1 - wk)) * (1 - famK); blur += 2.3 * dim; if (a < 0.02) continue;
        const devPx = Math.max(size, kin > 0.01 ? 14 : 0) * dpr; let sp = null;
        if (devPx > BASE_PX * 1.14 || W.lvl[i] > 3 || !base.done) { sp = spriteFor(i, D.words[i][0], 'w', devPx, null, devPx + (isF ? 400 : 0)); if (!sp && (W.lvl[i] > 3 || !base.done)) continue; }
        const ownK = isF ? 0.52 : 0, r0 = lerp(lerp(tc[0], tf[0], far), mk[0], ownK), g0 = lerp(lerp(tc[1], tf[1], far), mk[1], ownK), b0 = lerp(lerp(tc[2], tf[2], far), mk[2], ownK);
        const col = lit > 0.01 ? [lerp(r0, lerp(tc[0], mk[0], kin), lit), lerp(g0, lerp(tc[1], mk[1], kin), lit), lerp(b0, lerp(tc[2], mk[2], kin), lit)] : [r0, g0, b0];
        const s2 = lerp(size * (1 + 0.07 * wk), Math.max(size, 14), kin);
        if (s2 >= 15 && sp) pushLabel(x, y + s2 * 0.015, s2 * 1.035, sp, i, pal.c[0], 0.66 * a * smooth(15, 24, s2), mk, 0, blur + 3.0);   // a soft ground of the sky's own ink directly under the letters (no offset shadow: this is a print)
        const box = pushLabel(x, y, s2, sp, i, col, Math.min(1, a + 0.6 * lit), mk, 0, blur * (1 - lit));
        if (box) { const o = i * 5; W.vis[o] = x; W.vis[o + 1] = y; W.vis[o + 2] = s2; W.vis[o + 3] = a; W.vis[o + 4] = box.w; W.visAt[i] = S.frame; if (size >= 8.5 && a > 0.12 && maskAt(x, y) > 0.45) hits.push(i); }
      }
    }
    const RINGS = [ZR.f[0] - 60, ZR[5][0] - 40, ZR[4][0] - 20, ZR[3][0] - 30, ZR[2][0] - 60, ZR[1][0] - 75, ZR[1][1] + 60];
    const R_OUT = RE + RINGS[RINGS.length - 1], R_IN = RE + RINGS[0];
    /** From above the sky is a chart: the rings of the levels, a rim that carries a tick and a name wherever a part of
     * the present order begins, the place the eye stood and the wedge it was looking at, the sign of the order at the
     * hub, and under the pointer the place he would come down. Every mark counts something; nothing is ornament. */
    function drawRings() {
      const over = view.over; W.overHot = -1; W.ovBoxes = W.ovBoxes || []; W.ovBoxes.length = 0; if (over < 0.03) return; const E = view.eye, f = view.fwd, r = view.right, u = view.up, col = S.pal.line, a0 = over * base.alpha.x, N = 144;
      const prj = (X, Z) => { const dx = X - E[0], dy = -E[1], dz = Z - E[2], z2 = dx * f[0] + dy * f[1] + dz * f[2]; if (z2 < 200) return null; const sc = S.F / z2; return [S.px + (dx * r[0] + dy * r[1] + dz * r[2]) * sc, S.py - (dx * u[0] + dy * u[1] + dz * u[2]) * sc]; };
      const circle = (R, w, a, c) => { let p0 = null; for (let q = 0; q <= N; q += 1) { const th = q / N * TAU, p1 = prj(R * Math.sin(th), R * Math.cos(th)); if (p1 && p0) pushLine(p0[0], p0[1], p1[0], p1[1], 0, w, c || col, a, 1); p0 = p1; } };
      const radial = (th, R0, R1, w, a, c) => { const p0 = prj(R0 * Math.sin(th), R0 * Math.cos(th)), p1 = prj(R1 * Math.sin(th), R1 * Math.cos(th)); if (p0 && p1) pushLine(p0[0], p0[1], p1[0], p1[1], 0, w, c || col, a, 1); };
      RINGS.forEach((dz, q) => { const edge = q === 0 || q === RINGS.length - 1; circle(RE + dz, edge ? 1.1 : 0.7, (edge ? 0.50 : 0.22) * a0); });
      circle(R_OUT + 95, 0.7, 0.30 * a0);   // the rim is a double line, as on an instrument
      /* where the pointer rests on the ring: the place he would come down */
      const pt = S.pointer; let hot = null; if (pt.inside && !pt.down && over > 0.6) { const d0 = f[0] * S.F + r[0] * (pt.x - S.px) + u[0] * (S.py - pt.y), d1 = f[1] * S.F + r[1] * (pt.x - S.px) + u[1] * (S.py - pt.y), d2 = f[2] * S.F + r[2] * (pt.x - S.px) + u[2] * (S.py - pt.y);
        if (d1 < -1e-3) { const t = -E[1] / d1, hx = E[0] + d0 * t, hz = E[2] + d2 * t, rr = Math.hypot(hx, hz); if (rr > 1500 && rr < 7600) hot = { x: hx, z: hz, th: Math.atan2(hx, hz) }; } }
      wrap.classList.toggle('on-ring', !!hot);
      /* the rim: a tick where a part of the order begins (or where a family stands), a faint line across the ring, and its name */
      const secs = sectors(), mph = W.morph ? Math.min(1, W.morph.x) : 1, sa = a0 * smooth(0.55, 1, mph);
      let hotI = -1; if (hot && secs.length) { let bd = 9; secs.forEach((sc2, q) => { let inside; if (sc2.span != null) inside = (((hot.th - sc2.th0) % TAU) + TAU) % TAU < sc2.span + 0.003 ? 0 : 9; else if (sc2.th0 != null) { const nx = secs[q + 1] && secs[q + 1].th0 != null ? secs[q + 1].th0 : TAU; const t = ((hot.th % TAU) + TAU) % TAU; inside = t >= sc2.th0 && t < nx ? 0 : 9; } else inside = Math.abs(wrapA(hot.th - sc2.th)); if (inside < bd && inside < 0.22) { bd = inside; hotI = q; } }); }
      W.overHot = hotI;
      for (const sc2 of secs) { if (sc2.small) radial(sc2.th0, R_OUT, R_OUT + 95, 0.7, 0.42 * sa);   // a small group: a short tick on the rim where it begins
        else if (sc2.th0 != null) { radial(sc2.th0, R_OUT, R_OUT + 230, 0.9, 0.55 * sa); radial(sc2.th0, R_IN, R_OUT, 0.6, 0.11 * sa); } else { radial(sc2.th, R_OUT, R_OUT + 150, 0.8, 0.45 * sa); radial(sc2.th, R_IN, R_OUT, 0.6, 0.08 * sa); } }
      const realms = W.lens === 'mean' && W.mOrder ? W.mOrder.realms.filter((rm) => rm.th0 != null) : null;
      if (realms) for (const rm of realms) radial(rm.th0, R_IN - 330, R_OUT + 95, 1.1, 0.46 * sa);   // a realm begins: one stronger line from inside the hub to the rim
      { const pl = prj(R_IN * Math.sin(cam.a + Math.PI / 2), R_IN * Math.cos(cam.a + Math.PI / 2)), pr2 = prj(R_IN * Math.sin(cam.a - Math.PI / 2), R_IN * Math.cos(cam.a - Math.PI / 2)); W.overScale = clamp((pl && pr2 ? Math.abs(pl[0] - pr2[0]) : 600) / 620, 0.42, 1); }
      W.rimHits = W.rimHits || []; W.rimHits.length = 0;
      if (over > 0.5 && W.fonts) { const an = (over - 0.5) * 2 * smooth(0.55, 1, mph), shown = [], focI = W.overFocus != null && W.overFocus >= 0 ? secs.findIndex((s) => s.gi === W.overFocus) : -1, eyeI = realms ? secs.findIndex((s) => (((cam.a - s.th0) % TAU) + TAU) % TAU < s.span + 0.003) : -1, first = (q) => (q === hotI || q === focI ? 2 : q === eyeI ? 1 : 0), /* (the radical groups: the group the eye stands at is always named, so turning the wheel names every group in its turn) */ order = secs.map((sc2, q) => q).sort((x, y) => first(y) - first(x) || secs[y].w - secs[x].w);
        for (const q of order) { const sc2 = secs[q], pa = prj((R_OUT + 95) * Math.sin(sc2.th), (R_OUT + 95) * Math.cos(sc2.th)), pb = prj((R_OUT + 900) * Math.sin(sc2.th), (R_OUT + 900) * Math.cos(sc2.th)); if (!pa || !pb) continue; const isHot = q === hotI || q === focI, sm = !!sc2.small && !isHot, size = sm ? 13.5 : isHot ? 25 : 21, sub = sm ? '' : sc2.sub, subW = sub ? Array.from(sub).length * 6.2 : 0, hw = Math.max(size * 0.62, subW / 2) + (sm ? 3 : 7), hh = size * 0.6 + (sub ? 17 : sm ? 2 : 4);   // a small group: its radical alone, small; touched or reached by the keyboard it is named in full like the others
          let ux = pb[0] - pa[0], uy = pb[1] - pa[1]; const ul = Math.hypot(ux, uy) || 1; ux /= ul; uy /= ul; const off = (sm ? 9 + sc2.tier * 17 : 16) + Math.abs(ux) * hw + Math.abs(uy) * hh, p1 = [pa[0] + ux * off, pa[1] + uy * off - (sub ? 6 : 0)];   // clear of the rim by 16 px on the screen, whichever way the rim runs there (small names stand in three rows, so neighbours do not touch)
          if (p1[0] < hw + 6 || p1[0] > S.W - hw - 56 || p1[1] < 58 || p1[1] > S.H - hh - S.foot - 4) continue; if (shown.some((o) => Math.abs(p1[0] - o[0]) < hw + o[2] && Math.abs(p1[1] - o[1]) < hh + o[3])) continue; shown.push([p1[0], p1[1], hw, hh]);
          const sp = spriteFor('sec' + sc2.name, sc2.name, sc2.nameFont || 'k', size * S.dpr, null, 950, true); if (sp) pushLabel(p1[0], p1[1], size, sp, 0, S.pal.mark, (isHot ? 1 : sm ? 0.8 : 0.9) * an * a0, S.pal.mark, 0, 0, null, true);
          if (sub) { const sp2 = spriteFor('secs' + sub, sub, sc2.subFont || 'w', 11.5 * S.dpr, null, 940, true); if (sp2) pushLabel(p1[0], p1[1] + size * 0.6 + 9, 11.5, sp2, 0, S.pal.text, (isHot ? 0.95 : 0.66) * an * a0, S.pal.mark, 0, 0, null, true); }
          if (sc2.g && an > 0.5) { const bx = { gi: sc2.gi, x: p1[0], y: p1[1] + (sub ? 8 : 0), w: 2 * hw, h: 2 * hh + (sub ? 4 : 6), f: S.frame }; sc2.g.box = bx; if (!sc2.g.none) W.rimHits.push(bx); }   // the name of a radical group on the rim is a door to its whole family
          else if (sc2.ki != null && an > 0.5 && star.ok && star.con[sc2.ki] >= 0) W.rimHits.push({ ki: sc2.ki, x: p1[0], y: p1[1] + (sub ? 8 : 0), w: 2 * hw, h: 2 * hh + (sub ? 4 : 6), f: S.frame }); } }   // a character on the rim is a door to its star: the touch arrives at that character, in the order of the stars
      const onName = pt.inside && !pt.down ? W.rimHits.find((b) => Math.abs(pt.x - b.x) <= b.w / 2 + 4 && Math.abs(pt.y - b.y) <= b.h / 2 + 4) : null; W.rimHot = onName && onName.gi != null ? onName.gi : -1;
      if (onName) pushLine(onName.x - onName.w / 2 + 3, onName.y + onName.h / 2 + 1, onName.x + onName.w / 2 - 3, onName.y + onName.h / 2 + 1, 0, 1.2, S.pal.mark, 0.9 * a0, 1);   // the pointer on a group's name: the name is underlined, a touch opens its whole family (the ring itself is where to come down)
      else if (hot) { let p0 = null; for (let q = 0; q <= 28; q += 1) { const t = q / 28 * TAU, p1 = prj(hot.x + 170 * Math.sin(t), hot.z + 170 * Math.cos(t)); if (p1 && p0) pushLine(p0[0], p0[1], p1[0], p1[1], 0, 1.1, S.pal.mark, 0.9 * a0, 1); p0 = p1; } }
      /* here the eye stood, and this is the wedge of the ring it was looking at */
      { const a = cam.a, ex = RE * Math.sin(a), ez = RE * Math.cos(a), p0 = prj(ex, ez); if (p0) { pushLabel(p0[0], p0[1], 4.6, null, 0, S.pal.cord, Math.min(1, 1.1 * a0), S.pal.cord, 0, 0, DOT);
          const half = Math.atan(S.W / (2 * S.F)); for (const sg of [-1, 1]) { const dir = a + sg * half, dx = Math.sin(dir), dz = Math.cos(dir), bq = ex * dx + ez * dz, t = -bq + Math.sqrt(Math.max(0, bq * bq - (RE * RE - R_OUT * R_OUT))), p1 = prj(ex + dx * t, ez + dz * t); if (p1) pushLine(p0[0], p0[1], p1[0], p1[1], 0, 0.9, S.pal.cord, 0.46 * a0, 1); } } }
      const innerW0 = () => { const pl = prj(R_IN * Math.sin(cam.a + Math.PI / 2), R_IN * Math.cos(cam.a + Math.PI / 2)), pr2 = prj(R_IN * Math.sin(cam.a - Math.PI / 2), R_IN * Math.cos(cam.a - Math.PI / 2)); return pl && pr2 ? Math.abs(pl[0] - pr2[0]) : 600; };
      /* the rings named, along the radius nearest the eye, like the scale of an instrument */
      if (over > 0.5 && W.fonts) { const names = [opt.lang === 'ja' ? 'あなたの言葉' : 'your words', 'N5', 'N4', 'N3', 'N2', 'N1'], th = cam.a + Math.PI, a = (over - 0.5) * 2;
        let lastY = -99; if (innerW0() > 300) names.forEach((name, q) => { const R = q === 0 ? RE - 560 : RE + (RINGS[q] + RINGS[q + 1]) / 2, tq = q === 0 ? cam.a : th, p1 = prj(R * Math.sin(tq), R * Math.cos(tq)); if (!p1) return; if (q > 0) { if (Math.abs(p1[1] - lastY) < 21) return; lastY = p1[1]; }   // a level's name is left out where the rings stand too close to carry it
          const size = q === 0 ? 12 : 13, sp = spriteFor('ring' + q, name, 'w', size * S.dpr, null, 900, true); if (sp) { pushLabel(p1[0], p1[1], size, sp, 0, q === 0 ? S.pal.mark : S.pal.text, 0.86 * a, S.pal.mark, 0, 0, null, true); if (q > 0 && W.lens === 'mean') W.ovBoxes.push([p1[0], p1[1], 21, 10]); } });   // (the radical order: the points of light keep clear of a level's name, see drawField)
        /* the hub is not a hole: the sign of the present order stands there, with one line that says what the order is */
        const pc = prj(0, 0), pl = prj(R_IN * Math.sin(cam.a + Math.PI / 2), R_IN * Math.cos(cam.a + Math.PI / 2)), pr2 = prj(R_IN * Math.sin(cam.a - Math.PI / 2), R_IN * Math.cos(cam.a - Math.PI / 2)), innerW = pl && pr2 ? Math.abs(pl[0] - pr2[0]) : 600;
        if (pc) { const g = { form: '形', sound: '音', read: '読', mean: '部' }[W.lens], size = clamp(innerW * 0.17, 22, 112), sp = spriteFor('hub' + g, g, 'k', size * S.dpr, null, 960, true); if (sp) { const gh = S.pal.ghost, tf2 = S.pal.textFar; hubc[0] = gh[0] + (tf2[0] - gh[0]) * 0.34; hubc[1] = gh[1] + (tf2[1] - gh[1]) * 0.34; hubc[2] = gh[2] + (tf2[2] - gh[2]) * 0.34; pushLabel(pc[0], pc[1] - size * 0.16, size, sp, 0, hubc, 0.85 * a * a0 * smooth(0.5, 1, mph), S.pal.mark, 0, 0, null, true); }   // the look's own tone, lifted a third toward its far text so it reads in the darkest looks
          const cap = W.lensCaption && innerW > 460 ? W.lensCaption(W.lens) : '', caps = cap ? (realms && W.hubLines ? W.hubLines(W.lens) : null) || [cap] : [];   // (the radical groups: two short lines, so the names of the realms have room beside them)
          caps.forEach((line, q) => { const sp2 = spriteFor('hubcap' + W.lens + q, line, 'w', 12.5 * S.dpr, null, 955, true); if (sp2) pushLabel(pc[0], pc[1] + size * 0.5 + 6 + q * 18, 12.5, sp2, 0, S.pal.mark, 0.86 * a * a0 * smooth(0.5, 1, mph), S.pal.mark, 0, 0, null, true); });
          /* the radical groups: the eight realms are named inside the ring, each beside its own stretch, so all eight can be read at once
           * however the wheel is turned. A name keeps clear of the sign at the hub, of the line under it and of the place the eye stood. */
          if (realms) { const ja = opt.lang === 'ja', named = innerW > 520, al = a * a0 * smooth(0.5, 1, mph), taken = [[pc[0], pc[1] - size * 0.16, size * 0.52, size * 0.56]];
            caps.forEach((line, q) => taken.push([pc[0], pc[1] + size * 0.5 + 6 + q * 18, wideOf(line, 12.5, 0.52) / 2 + 6, 8]));
            const hard = taken.slice(); hard[0] = [pc[0], pc[1] - size * 0.16, size * 0.46, size * 0.46]; { const pe = prj(RE * Math.sin(cam.a), RE * Math.cos(cam.a)), pw = prj((RE - 560) * Math.sin(cam.a), (RE - 560) * Math.cos(cam.a)), k = W.overScale || 1; if (pe) { taken.push([pe[0], pe[1], 66 * k, 30 * k]); hard.push([pe[0], pe[1], named ? 8 : 3, named ? 8 : 3]); } if (pw && innerW > 300) { taken.push([pw[0], pw[1], 52, 10]); hard.push([pw[0], pw[1], 52, 8]); } }   // (hard: what even a lone sign must keep clear of; the points of his own words round the place he stood are not among them)
            /* a name must also lie wholly inside the ring: each corner of its room, carried back to the ground, is nearer the hub than the innermost ring */
            const inside = (x, y) => { const d0 = f[0] * S.F + r[0] * (x - S.px) + u[0] * (S.py - y), d1 = f[1] * S.F + r[1] * (x - S.px) + u[1] * (S.py - y), d2 = f[2] * S.F + r[2] * (x - S.px) + u[2] * (S.py - y); if (d1 > -1e-3) return false; const t = -E[1] / d1; return Math.hypot(E[0] + d0 * t, E[2] + d2 * t) < R_IN - 90; };
            for (const rm of realms) { const nameW = named ? Array.from(rm.name).reduce((w, ch) => w + (ch.charCodeAt(0) > 0x2e7f ? 11.5 : 5.9), 0) : 0, lim = Math.max(0, rm.span / 2 - 0.03), tries = rm.at ? [rm.at] : [];
              for (const R of [R_IN - 600, R_IN - 900, R_IN - 1230]) for (let s = 0; s <= 10; s += 1) for (const sg of s ? [1, -1] : [1]) { const off = sg * s * 0.06; if (Math.abs(off) <= lim) tries.push([R, off]); }
              const seek = (hw, hh, list) => { for (const t of tries) { const p1 = prj(t[0] * Math.sin(rm.mid + t[1]), t[0] * Math.cos(rm.mid + t[1])); if (!p1) continue; if (!(inside(p1[0] - hw, p1[1] - hh) && inside(p1[0] + hw, p1[1] - hh) && inside(p1[0] - hw, p1[1] + hh) && inside(p1[0] + hw, p1[1] + hh))) continue; if (!list.some((o) => Math.abs(p1[0] - o[0]) < hw + o[2] + 6 && Math.abs(p1[1] - o[1]) < hh + o[3] + 6)) return [p1, t]; } return null; };
              /* its sign and its name. Where the name finds no room (a small chart; or the realm the eye stands in, when it is a narrow one),
               * its sign alone, set just inside the innermost ring beside its own stretch: that needs so little room that it is always found */
              const lh = named ? 8 : 7, lone = () => { for (let q = 0; q <= 2 * Math.floor(rm.span / 2 / 0.03); q += 1) { const th = rm.mid + (q % 2 ? 1 : -1) * Math.ceil(q / 2) * 0.03, pr = prj(R_IN * Math.sin(th), R_IN * Math.cos(th)); if (!pr) continue; const dx = pc[0] - pr[0], dy = pc[1] - pr[1], dl = Math.hypot(dx, dy) || 1, p1 = [pr[0] + dx / dl * (lh + (named ? 6 : 2)), pr[1] + dy / dl * (lh + (named ? 6 : 2))]; if (!hard.some((o) => Math.abs(p1[0] - o[0]) < lh + 1 + o[2] + 2 && Math.abs(p1[1] - o[1]) < lh + o[3] + 1)) return [p1, null]; } return null; };
              let got = named ? seek(Math.max(13, nameW / 2) + 5, 19, taken) : null; const whole = !!got; if (!got && !named) got = lone();   // (where the other realms carry their names, a realm whose name finds no room this turn of the wheel shows nothing rather than a bare sign: turning the wheel names it)
              rm.box = null; rm.at = whole ? got[1] : null; if (!got) continue; const put = got[0], hw = whole ? Math.max(13, nameW / 2) + 5 : lh + 1, hh = whole ? 19 : lh, ms = whole ? 19 : named ? 14 : 12.5; taken.push([put[0], put[1], hw, hh]); hard.push([put[0], put[1], hw, hh]);   // (a name stays where it stood last frame for as long as that place is free: it does not hop while the wheel turns)
              const sp3 = spriteFor('realm' + rm.mark, rm.mark, 'k', ms * S.dpr, null, 952, true); if (sp3) pushLabel(put[0], put[1] - (whole ? 8 : 0), ms, sp3, 0, S.pal.mark, 0.96 * al, S.pal.mark, 0, 0, null, true);
              if (whole) { const sp4 = spriteFor('realmN' + rm.i, rm.name, ja ? 'w' : 'e', 11.5 * S.dpr, null, 951, true); if (sp4) pushLabel(put[0], put[1] + 12, 11.5, sp4, 0, S.pal.text, 0.84 * al, S.pal.mark, 0, 0, null, true); }
              rm.box = { x: put[0], y: put[1], w: 2 * hw, h: 2 * hh, f: S.frame }; } } } }
    }
    /** The third file: sentences from the app's own articles, and its grammar patterns. Grammar stands overhead as
     * fixed stars on the dome, one constellation per level; it turns with the sky and never comes nearer. */
    function setContext(C) {
      const wrapA = (a) => { a %= TAU; if (a > Math.PI) a -= TAU; else if (a < -Math.PI) a += TAU; return a; };
      W.ctx = C; if (C.articleWords && C.articles) { W.layout.read = layoutRead; if (W.lensReady) W.lensReady('read'); }
      const LV = { N5: 5, N4: 4, N3: 3, N2: 2, N1: 1 }, tw = C.grammarTwin || [], g = (C.grammar || []).map((r, i) => ({ i, id: r[0], p: r[1], lv: LV[r[2]] || 0, lvName: r[2] || '', mEn: r[3] || '', mJa: r[4] || '', form: r[5] || '', ex: r[6] || [], words: r[7] || [] })).filter((x) => !(tw[x.i] >= 0));   // a pattern stored twice is shown once
      g.sort((a, b) => b.lv - a.lv || (a.id < b.id ? -1 : 1));
      /* three belts overhead, the easiest lowest: N5 to N3, then N2, then N1 nearest the top of the sky; inside a belt the
       * patterns are scattered evenly (no two close), so a look upward shows a sky of grammar that can be read */
      const belts = [[(x) => x.lv >= 3, 0.44, 0.60], [(x) => x.lv === 2, 0.62, 0.95], [(x) => x.lv <= 1, 0.97, 1.30]];
      for (const [pick, e0, e1] of belts) { const list = g.filter(pick), m = list.length, s0 = Math.sin(e0), s1 = Math.sin(e1);
        const placed = [];
        list.forEach((x, q) => { x.sz = x.lv >= 3 ? 19 : x.lv === 2 ? 17 : 16; const hw = (Array.from(x.p).length * x.sz * 0.56 + 20) / 1438, hh = (x.sz * 0.8 + 9) / 1438; let az = 0, el = 0;
          for (let t = 0; t < 140; t += 1) { const k = q + t * m; az = ((0.5 + k * 0.7548776662466927) % 1) * TAU; el = Math.asin(s0 + (s1 - s0) * ((0.5 + k * 0.5698402909980532) % 1)); const ce = Math.cos(el);
            if (!placed.some((o) => Math.abs(wrapA(az - o.az)) * ce < hw + o.hw && Math.abs(el - o.el) < hh + o.hh)) break; }   // take the first free place: no two patterns print over each other
          placed.push({ az, el, hw, hh }); x.dir = [Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)]; x.q = q; }); }
      W.gram = g; W.gramById = new Map(g.map((x) => [x.i, x])); if (W.onContext) W.onContext(C); S.maskDirty = true;
    }
    api.setContext = setContext; W.gHits = [];
    function drawGrammar() {
      const g = W.gram; W.gHits.length = 0; if (!g || !g.length || !W.fonts) return; const f = view.fwd, r = view.right, u = view.up, a0 = base.alpha.x * (1 - view.over) * (1 - 0.85 * S.dim.x) * (1 - (W.famK || 0)); if (a0 < 0.02) return;   // (a whole family opened: the eye looks up a little, and the grammar overhead steps back for the family)
      const taken = W.web && W.web.takenG; let prev = null;
      if (f[1] > 0.12) { const k0 = smooth(0.12, 0.34, f[1]), yawC = Math.atan2(f[0], f[2]), BANDS = [[0.425, 'N5 · N4 · N3'], [0.612, 'N2'], [0.962, 'N1']];
        const dirOf = (az, el) => [Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)], scr = (d) => { const z2 = d[0] * f[0] + d[1] * f[1] + d[2] * f[2]; return z2 < 0.2 ? null : [S.px + S.F * (d[0] * r[0] + d[1] * r[1] + d[2] * r[2]) / z2, S.py - S.F * (d[0] * u[0] + d[1] * u[1] + d[2] * u[2]) / z2]; };
        for (const [el, name] of BANDS) { let p0 = null; for (let q = -28; q <= 28; q += 1) { const p1 = scr(dirOf(yawC + q * 0.05, el)); if (p1 && p0 && p1[1] < S.H * 0.76 && p0[1] < S.H * 0.76) pushLine(p0[0], p0[1], p1[0], p1[1], 0, 0.7, S.pal.line, 0.20 * a0 * k0, 1); p0 = p1; }
          for (let q = Math.floor((yawC - 1.3) / 0.7); q <= Math.ceil((yawC + 1.3) / 0.7); q += 1) { const p1 = scr(dirOf(q * 0.7 + 0.35, el + 0.030)); if (!p1 || p1[0] < 40 || p1[0] > S.W - 80 || p1[1] < 50 || p1[1] > S.H * 0.72) continue; const sp = spriteFor('band' + name, name, 'w', 12.5 * S.dpr, null, 610, true); if (sp) { const bx = pushLabel(p1[0], p1[1], 12.5, sp, 0, S.pal.text, 0.80 * a0 * k0, S.pal.mark, 0, 0, null, true); if (bx) W.gHits.push({ i: -1, x: p1[0], y: p1[1], w: bx.w + 16, s: 14 }); } } } }   // each band's name stands inside the band it names, just above its line
      for (const x of g) { const d = x.dir, z2 = d[0] * f[0] + d[1] * f[1] + d[2] * f[2]; if (z2 < 0.25) continue;
        const X = S.px + S.F * (d[0] * r[0] + d[1] * r[1] + d[2] * r[2]) / z2, Y = S.py - S.F * (d[0] * u[0] + d[1] * u[1] + d[2] * u[2]) / z2, on = X > -200 && X < S.W + 200 && Y > -60 && Y < S.H * 0.74;
        const cur = on ? { x: X, y: Y, lv: x.lv, w: 0, s: x.sz } : null;
        if (cur && !(taken && taken.has(x.i))) { const size = x.sz, sp = spriteFor('gram' + x.i, x.p, 'w', size * S.dpr, null, 600, false), fade = smooth(S.H * 0.74, S.H * 0.60, Y) * smooth(-40, 30, Y);
          if (sp) { const box = pushLabel(X, Y, size, sp, 0, S.pal.mark, (x.lv >= 3 ? 0.94 : x.lv === 2 ? 0.76 : 0.62) * a0 * fade, S.pal.mark, 0, 2.6 * S.dim.x); if (box) { cur.w = box.w; W.gHits.push({ i: x.i, x: X, y: Y, w: box.w, s: size }); } } }   // the lowest band reads first, the highest last; behind an opened pattern the others go soft
        prev = cur; }
    }
    const thrC = new Float32Array(5 * 4000);   // the ties found in one frame of the radical order: alpha, x0, y0, x1, y1
    function drawThreads() {
      const pr = W.lens === 'sound' ? soundOrder().pairs : W.lens === 'mean' ? radicalOrder().pairs : W.lens === 'read' ? (W.rOrder ? W.rOrder.pairs : null) : W.pairs, f = S.frame, vis = W.vis, at = W.visAt, col = S.pal.line, dim = S.dim.x; W.thr = null; if (!pr || dim > 0.97 || (W.morph && W.morph.x < 1)) return; let n = 0;
      if (W.lens === 'mean') {   // the radical groups: every tie that can be drawn is found first; if there are more than a frame may carry, the faintest (the farthest words) are left out, never the ties of whichever group comes last in the list
        const CAP = 420, c = thrC; let m = 0;
        for (let q = 0; q < pr.length; q += 2) { const a = pr[q], b = pr[q + 1]; if (at[a] !== f || at[b] !== f || W.front[a] || W.front[b]) continue;
          const oa = a * 5, ob = b * 5, ax = vis[oa], ay = vis[oa + 1], bx = vis[ob], by = vis[ob + 1], dx = bx - ax, dy = by - ay, len = Math.hypot(dx, dy); if (len < 24 || len > 260) continue;
          const al = Math.min(vis[oa + 3], vis[ob + 3]); if (al < 0.16) continue;
          const k0 = 1 / Math.max(Math.abs(dx) / (vis[oa + 4] / 2 + 3), Math.abs(dy) / (vis[oa + 2] * 0.6 + 3), 1e-6), k1 = 1 / Math.max(Math.abs(dx) / (vis[ob + 4] / 2 + 3), Math.abs(dy) / (vis[ob + 2] * 0.6 + 3), 1e-6); if (k0 + k1 >= 0.92) continue;
          if (m + 5 > c.length) break; c[m] = al; c[m + 1] = ax + dx * k0; c[m + 2] = ay + dy * k0; c[m + 3] = bx - dx * k1; c[m + 4] = by - dy * k1; m += 5; }
        let floor = 0; if (m / 5 > CAP) { const als = []; for (let q = 0; q < m; q += 5) als.push(c[q]); als.sort((x, y) => y - x); floor = als[CAP - 1]; }
        for (let q = 0; q < m && n < CAP; q += 5) { if (c[q] < floor) continue; pushLine(c[q + 1], c[q + 2], c[q + 3], c[q + 4], 0, 0.8, col, 0.22 * c[q] * (1 - dim) * base.alpha.x, 1); n += 1; }
        W.thr = { want: m / 5, drawn: n, cap: CAP }; return; }
      for (let q = 0; q < pr.length && n < 220; q += 2) { const a = pr[q], b = pr[q + 1]; if (at[a] !== f || at[b] !== f || W.front[a] || W.front[b]) continue;
        const oa = a * 5, ob = b * 5, ax = vis[oa], ay = vis[oa + 1], bx = vis[ob], by = vis[ob + 1], dx = bx - ax, dy = by - ay, len = Math.hypot(dx, dy); if (len < 24 || len > (W.lens === 'mean' || W.lens === 'read' ? 260 : 400)) continue;
        const al = Math.min(vis[oa + 3], vis[ob + 3]); if (al < 0.16) continue;
        const k0 = 1 / Math.max(Math.abs(dx) / (vis[oa + 4] / 2 + 3), Math.abs(dy) / (vis[oa + 2] * 0.6 + 3), 1e-6), k1 = 1 / Math.max(Math.abs(dx) / (vis[ob + 4] / 2 + 3), Math.abs(dy) / (vis[ob + 2] * 0.6 + 3), 1e-6); if (k0 + k1 >= 0.92) continue;
        pushLine(ax + dx * k0, ay + dy * k0, bx - dx * k1, by - dy * k1, 0, 0.8, col, 0.22 * al * (1 - dim) * base.alpha.x, 1); n += 1; }
    }
    // The chart is inside this shadow root, beyond the host's clear().
    // Read its bar and caption on change or on the existing clearance pass.
    const headingBounds = [];
    let headingOwner, headingW, headingH, headingTrail, headingRaised, headingFont, headingPass;
    function reserveHeading(list) {
      const owner = W.lens === 'star' && W.nightChart?.heading;
      if (!owner) {
        headingOwner = null;
        headingBounds.length = 0;
        return;
      }
      if (!headingTrail?.isConnected) headingTrail = wrap.querySelector('.trail');
      const raised = !!headingTrail?.classList.contains('on');
      if (headingOwner !== owner || headingPass !== S.maskBoxes || raised !== headingRaised ||
          headingW !== S.W || headingH !== S.H || headingFont !== W.fonts) {
        const origin = wrap.getBoundingClientRect();
        headingBounds.length = 0;
        for (const part of [owner.bar, owner.caption]) {
          if (!part || part.hidden || !part.isConnected) continue;
          const box = part.getBoundingClientRect();
          if (box.width > 0 && box.height > 0) headingBounds.push([
            box.left - origin.left + box.width / 2, box.top - origin.top + box.height / 2,
            box.width / 2, box.height / 2, 5, 1
          ]);
        }
        headingOwner = owner;
        headingPass = S.maskBoxes;
        headingRaised = raised;
        headingW = S.W;
        headingH = S.H;
        headingFont = W.fonts;
      }
      list.push(...headingBounds);
    }
    // Typography arrives between animation frames. Publish it alongside the
    // projected ink and its touch map, never against the previous empty frame.
    let typeArrived = false, edgeRail = null;
    S.drawWorld = (dt) => {
      if (!W.ready) return;
      if (typeArrived && !W.fonts) W.fonts = true;
      W.nightChart?.sync();
      if (W.fonts) { if (!ghost.done) buildGhosts(); else buildBaseStep(); }
      spring(base.alpha, W.fonts ? 1 : 0, 1.6, dt);
      relief.reset(); nLab = 0; nLin = 0; nKno = 0; nPts = 0; glowFrom = -1; W.lineCut = 0; W.labCut = 0; if (wash) wash.reset();
      { const tb = S.toolsBox, away = !tb || !S.toolsEl || S.toolsEl.classList.contains('away'), k0 = W.toolsK == null ? (away ? 0 : 1) : W.toolsK; W.toolsK = k0 + ((away ? 0 : 1) - k0) * Math.min(1, dt * 7);   // the seals' room goes with the seals
        const list = (S.maskBoxes || []).slice();
        edgeRail = null;
        if (tb && W.toolsK > 0.01) {
          const compact = W.lens === 'star' && S.W <= 600 && tb[2] <= 25.5;
          const rail = [tb[0], tb[1], tb[2], tb[3], compact ? 3 : tb[4], W.toolsK];
          list.push(rail);
          if (compact) edgeRail = rail;
        }
        // The shader has six slots. Keep their order. Other visible host controls
        // still own their space for type placement and hit admission.
        if (W.lens === 'star' && S.clear) {
          for (let i = S.maskBoxes?.length ?? 0; i < S.clear.length; i++) {
            const [x, y, w, h] = S.clear[i];
            if (w > 0 && h > 0) list.push([x + w / 2, y + h / 2, w / 2, h / 2, 8, 1]);
          }
        }
        reserveHeading(list);
        S.mask = list;
      }
      let fieldCount = 0; const sk = star.kk;
      if (sk < 0.995) { const keep = base.alpha.x; base.alpha.x = keep * (1 - sk); dtSign = dt; drawRings(); drawGrammar(); drawSigns(); drawField(dt); fieldCount = nLab; drawThreads(); base.alpha.x = keep; }
      else { hits.length = 0; W.gHits.length = 0; if (W.sHits) W.sHits.length = 0; if (W.hHits) W.hHits.length = 0; if (W.rimHits) W.rimHits.length = 0; S.poolK.fill(0); S.glyphs.fill(0); W.faceG = -1; }   // among the stars the other orders are not drawn at all
      if (sk > 0.005) { buildStarStep(); drawStars(dt, sk * base.alpha.x); } else S.moonH = 0;
      if (W.drawPath) W.drawPath();
      if (W.drawWake) W.drawWake(dt);
      if (W.web) W.web.draw(dt);
      serveSprites();
      const rw = canvas.width, rh = canvas.height;
      relief.draw(rw, rh);
      if (wash && wash.n) { const pl = S.pal, ik = W.inkK7, red = [pl.cord[0] * ik, pl.cord[1] * ik, pl.cord[2] * ik]; wash.draw(rw, rh, red, [Math.min(1, pl.cord[0] * 1.02), pl.cord[1] * 1.0, pl.cord[2] * 0.98], 0.96 * sk * base.alpha.x, 0.26); }   /* (level-up, the next look: the radical of the family one faces, in ink, under everything written) */
      if (nLin) { gl.useProgram(P.line.p); gl.uniform2f(P.line.u.uRes, rw, rh); gl.bindVertexArray(vaoLin); gl.bindBuffer(gl.ARRAY_BUFFER, bLin); gl.bufferSubData(gl.ARRAY_BUFFER, 0, lin.subarray(0, nLin * VSTR)); gl.drawArrays(gl.TRIANGLES, 0, nLin); }
      const nGlow = glowFrom >= 0 ? nPts - glowFrom : 0, nDust = nPts - nGlow;
      if (nPts) { gl.useProgram(P.pt.p); gl.uniform2f(P.pt.u.uRes, rw, rh); gl.bindVertexArray(vaoPt); gl.bindBuffer(gl.ARRAY_BUFFER, bPt); gl.bufferSubData(gl.ARRAY_BUFFER, 0, pts.subarray(0, nPts * PSTR)); if (nDust) gl.drawArrays(gl.POINTS, 0, nDust); if (nGlow && !nKno) gl.drawArrays(gl.POINTS, nDust, nGlow); }   // the dust of the stars' order: over the lines, under every margin and everything written
      if (nLab || nKno) { const uu = P.lab.u; gl.useProgram(P.lab.p); gl.uniform2f(uu.uRes, rw, rh);
        gl.uniform3fv(uu.uMoon, S.moon.dir); gl.uniform1f(uu.uMoonR, S.moon.r); gl.uniform3fv(uu.uInk, S.pal.moonInk || S.pal.ink); gl.uniform3fv(uu.uFwd, view.fwd); gl.uniform3fv(uu.uRight, view.right); gl.uniform3fv(uu.uUp, view.up);
        gl.uniform2f(uu.uPP, S.px * S.dpr, S.py * S.dpr); gl.uniform1f(uu.uF, S.F * S.dpr); gl.uniform1f(uu.uResH, rh); gl.uniform1f(uu.uMoonOn, (1 - view.over) * (1 - S.dim.x) * (1 - (S.moonH || 0)) * (1 - star.kk));   // (among the stars nothing is written on the moon: the moon hides what is behind it, see moonK)
        { const d = S.dpr, bx = W.mBx || (W.mBx = new Float32Array(24)), br = W.mBr || (W.mBr = new Float32Array(6)), bk = W.mBk || (W.mBk = new Float32Array(6)), list = S.mask || []; bx.fill(0); br.fill(0); bk.fill(0);
          for (let q = 0; q < Math.min(6, list.length); q += 1) { const b = list[q]; bx[q * 4] = b[0] * d; bx[q * 4 + 1] = b[1] * d; bx[q * 4 + 2] = b[2] * d; bx[q * 4 + 3] = b[3] * d; br[q] = b[4] * d; bk[q] = b[5]; }
          gl.uniform4fv(uu.uBx, bx); gl.uniform1fv(uu.uBr, br); gl.uniform1fv(uu.uBk, bk); gl.uniform2f(uu.uEdgeM, 28 * d, (S.small ? 18 : 28) * d); gl.uniform1f(uu.uResW, rw); }
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tBase); gl.uniform1i(uu.uBase, 0); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, near[0].tex); gl.uniform1i(uu.uNearA, 1);
        gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, near[1].tex); gl.uniform1i(uu.uNearB, 2); gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, tGhost); gl.uniform1i(uu.uGhost, 3);
        gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, tStar); gl.uniform1i(uu.uStarT, 4); gl.uniform1f(uu.uStereo, S.stereo); gl.uniform1f(uu.uFs, S.Fz * S.dpr);
        gl.activeTexture(gl.TEXTURE5); gl.bindTexture(gl.TEXTURE_2D, S.skyTex || tStar); gl.uniform1i(uu.uSkyT, 5);
        gl.bindVertexArray(vaoLab); gl.bindBuffer(gl.ARRAY_BUFFER, bLab);
        if (nKno) { gl.bufferSubData(gl.ARRAY_BUFFER, 0, kno.subarray(0, nKno * LSTR)); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, nKno);
          if (nGlow) { gl.useProgram(P.pt.p); gl.bindVertexArray(vaoPt); gl.drawArrays(gl.POINTS, nDust, nGlow); gl.useProgram(P.lab.p); gl.bindVertexArray(vaoLab); gl.bindBuffer(gl.ARRAY_BUFFER, bLab); } }   // (the river's milk lies over the margins of sky and under the writing)
        if (nLab) { gl.bufferSubData(gl.ARRAY_BUFFER, 0, lab.subarray(0, nLab * LSTR)); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, nLab); } gl.activeTexture(gl.TEXTURE0); }
      W.stats = { reliefFaces: relief.faces, reliefSpan: relief.width, reliefSkipped: relief.skipped, reliefSlices: relief.slices, labels: nLab, points: nPts, field: fieldCount, lines: (nLin / 6) | 0, sprites: sprites.size, lineCut: W.lineCut, labCut: W.labCut, threads: W.thr || null };
    };

    /* ------------------------------------------------------------ 星, the order of the stars
     * Stars are kanji, all of them. A constellation is a radical family: its figure is its radical, drawn through its
     * commonest kanji in writing order; the rarer kanji are field stars round it, deeper. Words are the lines between
     * stars. Every place, figure and list of words is read from sky-stars.json: this engine invents none of them.
     *   The band of the file is wrapped round the ring: x runs round it, y is height above the horizon, one unit is
     * the same length both ways. Figure stars stand on the wall of the ring (STAR_R from the hub); field stars stand
     * deeper, each by its own depth, so the two layers pass each other whenever the eye moves.
     *   The eye is free inside the ring: star.E (where it stands), the yaw and pitch of every order (where it looks)
     * and a wide-angle focal length (star.lf). Coming nearer is real travel toward what is under the pointer; only
     * past the far limit does the view widen instead. Nothing here appears or leaves by itself.
     *   THE HAND AND THE TOUCH (builder 4, 2026-11-13). Stillness: everything that decides what is written reads resting places and the eye's place only. The pointer's sway and every float are added
     * afterwards, to what is drawn (swX, swY, st.dx, c.fx): moving the pointer changes nothing that is written. A word is written from 10 px or it is a point (W_MIN).
     *   A touched kanji (starGo, starLayout, starAnat): one eased movement of the eye (starFlyTo with o.tr) brings it to the middle, never more than about 1.6 times nearer; on that one clock (star.pIn,
     * star.pOut, star.selS, see starStep) the kanji grows to its one size in gold, its family comes forward and every other kanji falls to 30% light and loses its words. Its own words stand round it on
     * open arcs in steps (8, then 10 a touch), each with its reading, the kanji gold inside it, and a fine gold line that runs on to the partner kanji written just past the word and fades.
     *   Flying along a word (W.starAlong): an arc. The eye stays on the line from the hub through the thread, which is lit under it the whole way, draws back and comes near again so that the sky never
     * passes the middle of the view faster than V_FLY; between the two stars only they and the thread are written. Escape and the trail step back one place at a time (star.places, star.rest) and
     * restore exactly the eye's place and the steps that were open. Two kinds of line and no third: red, a radical's own stroke; gold, a word joining two kanji. */
    const HOLD7 = 0.28;   /* (level-up, the next look) how long the fingers rest before a new spread may go on into a kanji they have just framed: see starZoom */
    const HOME_U = 34;   // the resting distance: where one unit of the band is this many px (near enough that the words under the figure stars can be read at the first glance)
    const SPREAD = [1.4, 1.3], RIVER_UP = 2.6, RIVER_FAR = 1.6, ZERO3 = [0, 0, 0];   // (star7) how much longer and taller the band of constellations is than the file draws it: see respace
    const STAR_R = RE + 1500, STAR_DR = 620 / SPREAD[0] * 0.31;   // (star7: a family's own depth, front to back, is what Star Sky 6 showed of it in the family that led: a body that stands forward is seen from 0.31 of the wall's distance, and its field stars would otherwise fall to points behind its figure)   // (the field stars stand up to about 430 beyond the wall: enough for the two layers to pass each other when the eye moves, not so much that a family's field leaves its figure when the eye is near)
    const star = { ok: false, home: false, k: { x: 0, v: 0 }, kk: 0, orb: 0, lb: 0, U: 1, u: 1, P: null, mag: null, dep: null, con: null, role: null, pm: null, cons: [], words: null, order: [], realms: [],
      E: [{ x: 0, v: 0 }, { x: 700, v: 0 }, { x: 0, v: 0 }], Eto: [0, 700, 0], lf: { x: 7, v: 0 }, lfTo: 7, sel: -1, selA: 0, prev: null, lay: null, why: -1, glide: null, bandCi: -1, conOrder: [], fHits: [], word: -1, wordS: { x: 0, v: 0 }, moonS: { x: 0, v: 0 }, fz: { x: 0, v: 0 }, fzTo: 0, fzS: 0, stepA: 0.06, selS: { x: 0, v: 0 }, trail: [], face: -1, con1: -1, far: false,
      sx: null, sy: null, ss: null, cs: null, hits: [], nHits: [], wHits: [], oHits: [], fly: null, unit: 26, lines: 0 };
    /* (builder 4) the touch. places: the stars he has gone to, in order, each with what was open there and where the eye stood (Escape and the trail step back through them, exactly); rest: where the eye stood
     * before the first touch; pIn: how far the touched star has come in (0..1, on the clock of the eye's own movement); pOut, ank: how far the star let go has gone back; dim0: the light of the others when
     * the movement began; thread: the word the eye is flying along, lit from star to star for the whole flight; pHits: the partner kanji written past each word of a touched star. */
    star.places = []; star.rest = null; star.pIn = 0; star.pOut = 1; star.ank = null; star.dim0 = 0; star.thread = null; star.pHits = []; star.aHits = []; star.ownK = new Uint8Array(4096); star.hold1 = 0; star.hold0 = 0; star.wish = -1; star.selX = 0; star.selY = 0;
    star.wv = null; star.wvOut = null; star.wvK = 0; star.wvP = false; star.wpK = 0; star.vHits = [];   // (star6) the word's own view: the word that is open, the one that is leaving, how much of either is there (0..1), and what can be touched in it (see wordOpen)
    W.star = star; W.figRed = true;   // the figure lines: fine vermilion (the sky's own seal red), as on the ceiling of the Kitora tomb; false = the sky's pale line colour. Judged live in 藍: red separates a figure from a word's gold line at once
    /* (star7) THE FAMILIES STAND APART, AND EACH HAS ONE PLACE. Star Sky 6 laid the families edge to edge and drew them through a lens: the family in the middle of the view large, the
     * others small and pushed aside, and all of that changed as the eye turned and for a third of a second after the hand had stopped. Here nothing is drawn through a lens. Every family is
     * a body of one size with a real place in the sky; what is nearer is larger for that reason and for no other, and a body moves only when the eye does.
     *   respace: the band is made longer and taller (SPREAD), once, on the file as it arrives. Each family keeps its own measure (its stars stand as far from its middle as the file says);
     * only the middles move apart, so a family that stands forward covers none of its neighbours.
     *   famPlace: a family is carried, whole, to where it stands (off, from where the file puts it): its stars, its figure, its name and the words that live with its stars.
     *   starStand: at the resting place three families stand forward of the wall of the sky, toward the eye as it rests: the one the eye opens on (as near as Star Sky 6 drew its leading
     * family) and the great family on either side of it (as near as its middle plane). They stand there for good: turning, coming nearer and going back leave every family where it is. */
    function respace(J) { if (J.spread7) return; J.spread7 = true; const LX = SPREAD[0], LY = SPREAD[1], cs = J.constellations, mv = cs.map((c) => [c.at[0] * (LX - 1), (c.at[1] - 12) * (LY - 1)]);
      cs.forEach((c, i) => { const dx = mv[i][0], dy = mv[i][1]; c.at = [c.at[0] + dx, c.at[1] + dy]; for (const row of c.figure || []) for (const pt of row) { pt[0] += dx; pt[1] += dy; } });
      for (const s of J.stars) { if (!s || !mv[s[0]]) continue; s[2] += mv[s[0]][0]; s[3] += mv[s[0]][1]; }
      for (const r of J.realms || []) { r.from *= LX; r.to *= LX; }
      J.unitsAround *= LX; }
    function famPlace(c, off) { const st = star, o0 = c.off || (c.off = [0, 0, 0]), dx = off[0] - o0[0], dy = off[1] - o0[1], dz = off[2] - o0[2]; if (!dx && !dy && !dz) return;
      const mv = (A, o) => { A[o] += dx; A[o + 1] += dy; A[o + 2] += dz; };
      for (const k of c.members) { mv(st.P, k * 3); if (st.homed && st.wP) for (const wi of st.homed[k]) mv(st.wP, wi * 3); }
      mv(c.C, 0); mv(c.N, 0); mv(c.N2, 0); if (c.NF) mv(c.NF, 0); for (const pts of c.fig) for (let q = 0; q < pts.length; q += 3) mv(pts, q);
      o0[0] = off[0]; o0[1] = off[1]; o0[2] = off[2]; }
    const planeM = () => { const MF = S.small ? 0.72 : 0.62, MN = S.small ? 1.5 : 2.0; return [MF, Math.max(MF, 0.66 * MN), MN]; };   // how large a body of the wall, of the middle plane and of the nearest plane is drawn at the resting distance, against the file's measure (Star Sky 6's three planes)
    function starStand(E, lead, mids) { const st = star, PM = planeM(), want = new Map();
      const set = (c, m) => { if (!c) return; const o = c.off || ZERO3, f = PM[0] / m, b = [c.C[0] - o[0], c.C[1] - o[1], c.C[2] - o[2]], w0 = c.C0w || b; want.set(c, [E[0] + (w0[0] - E[0]) * f - b[0], E[1] + (w0[1] - E[1]) * f - b[1], E[2] + (w0[2] - E[2]) * f - b[2]]); };   // (measured from where the file put the family on the wall, whatever its own depth: the three stand as near as Star Sky 6 drew its planes)
      set(lead, PM[2]); for (const c of mids) set(c, PM[1]);
      st.standYaw = cam.a + cam.yaw.x; for (const c of st.cons) { famPlace(c, ZERO3); c.at7 = false; c.m7 = c === lead ? PM[2] : mids.indexOf(c) >= 0 ? PM[1] : 0; c.mm7 = c.m7 || PM[0]; c.off7 = c.m7 ? wallOff7(c, 1) : null; c.o7 = c.off7 ? [c.off7[0], c.off7[1], c.off7[2]] : [0, 0, 0]; famPlace(c, c.o7); }   // (star7, 27 Nov: the three stand forward as Star Sky 6's planes did: on the wall itself, where the file has them, and drawn larger there; not as nearer bodies: see below)
      st.stood = (lead ? [lead.i] : []).concat(mids.map((c) => c.i)); st.stoodK = 1; st.act7 = st.stood.slice(); st.panned7 = false; st.zoomed7 = false; st.recheck7 = 0; st.wasFar7 = false; }
    /* (star7) THE FAMILY YOU COME TO STANDS FORWARD. Star Sky 6 always drew the family in the middle of the view large and the two beside it larger than the rest: wherever the sky was
     * turned there was something to read. The unified sky first made that real depth, and only once, for the three families of the resting place: carried sideways past them, the eye
     * looked at the far wall alone, a few 15 px kanji and points (seen on 27 November in pictures taken after carrying the sky 1,200 px: two thirds of the view empty; no measure
     * had looked there). Now, whenever the sky has been carried and has come to rest, it is decided anew who stands forward (standPick), and those left behind go back.
     *   HOW THEY STAND FORWARD. Not as nearer bodies. A body three times nearer travels three times faster under the fingers than the sky behind it: the family was carried off while
     * its place on the wall hardly moved, and when it went back to the wall it came back into the middle of the view (tried on the same night: he pushes a family away and it
     * returns). A family that stands forward is drawn larger about its own middle, where it is, as Star Sky 6 drew its planes (mm7: 2.0 the leading one, 1.5 the two beside it,
     * 0.62 the rest; a third of a second, eased). So two fingers carry the whole sky as one, whatever they took hold of, and where a family is seen is where it is. The depth of the
     * sky is the wall's own: every family at its own distance (see setStars), near ones passing before far ones.
     *   Nothing changes while a hand holds the sky: a pinch and a carry stay exact, and what comes forward does so when the hand has let go and the glide has ended. Carrying asks
     * for it (two fingers, a drag, the swing, the arrow keys, coming down from the farthest view). A pinch alone asks for less: nothing while the family that led is still on the stage
     * (coming nearer in several spreads is one straight way in); when it has left the stage (he has gone somewhere else by drawing back and coming nearer), the family he has come
     * to steps forward to reading size and no further. A hand that takes hold takes the sky as it stands. Near the wall less comes forward (nothing from 200 px to the unit). Not
     * while a kanji is framed, a word is open or the eye flies. */
    const STAND_T = 0.2;
    /* where a family stands while it stands forward: on the wall itself, at the place the file gives it (C0w), not at its own depth before or behind the wall. So it is seen exactly where the
     * wall has it and exactly as large as its plane says, from wherever the eye looks, and by whatever way the eye came. Left behind, it goes back to its own depth. (off: against its own place) */
    const wallOff7 = (c, kf) => { const o = c.off || ZERO3, w = c.C0w; return w ? [(w[0] - (c.C[0] - o[0])) / kf, (w[1] - (c.C[1] - o[1])) / kf, (w[2] - (c.C[2] - o[2])) / kf] : [0, 0, 0]; };
    /* who stands forward for the eye as it stands now: Star Sky 6's own rule, and what it did not need. The leading family is the one nearest the middle of the view, counted in its own size (a large
     * body leads from farther off the middle than a small one, so the family he is looking at keeps the lead until the middle has clearly left it); any family may lead, also one of two kanji:
     * where the eye stops, what is there comes to meet it. Beside it there is a place on either side (two fifths of the view away, on the stage, clear of the seals): the family on the stage
     * that stands nearest that place takes it where it stands (great families before small ones, one that stands already before a newcomer, never one that would stand in the leading
     * family's body); where none is near, the nearest great family round the ring on that side comes over into the place.
     *   The ring has stretches with no family at all, and places where only a family of one or two kanji is near. Where the eye stops there, the next great family the way he is going
     * comes into the middle (see below). The order round the ring is never changed: who is next stays next, only the empty way between is not walked. */
    function standPick(even) { const st = star, Wd = S.W, Hb = S.H - S.foot, PM = planeM(), ab0 = Math.max(1, st.unit * PM[0]), tb = S.toolsBox;   /* (even, level-up: asked while the sky is carried. The family that stands in front then holds the lead only a little longer than its place gives it; at rest it holds it by its size, as before) */
      const rad = (c, m) => 0.6 * (c.figR || st.u) / st.u * st.unit * m, azOf = (c) => { const w = c.C0w || c.C; return Math.atan2(w[0], w[2]); };
      const onSt = (c) => { if (!c.ok || !(c.figN > 0)) return false; const in0 = c.m7 ? 0.5 * rad(c, PM[1]) : 0; return c.qx + in0 > 0.03 * Wd && c.qx - in0 < 0.97 * Wd && c.qy > 0.04 * Hb && c.qy < 0.96 * Hb; };   // (on the stage: one that stands already, as long as a good part of its body is)
      const place = (c, x) => { const r = rad(c, PM[1]), xl = Math.max(0.14 * Wd, r + 20), xr = Math.min(0.86 * Wd, (tb ? tb[0] - tb[2] : Wd) - 14 - r); return clamp(x, xl, Math.max(xl, xr)); }, high = (c) => clamp(c.ok ? c.qy : S.py, 0.25 * Hb, 0.7 * Hb);
      const great = (az, side, far) => { let gc = null, gd = far; for (const c of st.cons) { if (c.tier > 2 || c.figN < 3) continue; const da = wrapA(azOf(c) - az) * side; if (da > 0.02 && da < gd) { gd = da; gc = c; } } return gc ? { c: gc, da: gd } : null; };
      let lead = null, bs = 1e9;
      for (const c of st.cons) { if (!c.ok || c.figN < 3 || c.qx < 0.06 * Wd || c.qx > 0.94 * Wd || c.qy < 0.05 * Hb || c.qy > 0.95 * Hb) continue; const sc = even ? (Math.max(0, Math.hypot(c.qx - S.px, c.qy - S.py) - 0.6 * (c.figR || st.u) / st.u * c.uc * PM[1]) + 0.04 * Wd) * (1 + 0.12 * (c.tier - 1)) * (st.stood && st.stood[0] === c.i ? 0.8 : 1) : c.dq * Math.pow(ab0 / Math.max(4, c.ab), 0.7) * (1 + 0.12 * (c.tier - 1)); if (sc < bs) { bs = sc; lead = c; } }   // (a family with a figure of its own: one of one or two kanji does not lead, it may stand beside)
      if (lead && bs < 0.28 * Wd && Math.abs(lead.qx - S.px) < 0.26 * Wd) { const rl = rad(lead, PM[2]), az = azOf(lead), mids = [];   // (it leads only from somewhere about the middle: a large body at the edge of the view does not; then the eye is between two, see below)
        for (const side of [-1, 1]) { const xs = lead.qx + side * 0.4 * Wd; let bc = null, bd = 0.42 * Wd;
          for (const c of st.cons) { if (c === lead || !onSt(c)) continue; const dx = c.qx - lead.qx; if (dx * side <= 0) continue; const rc = rad(c, PM[1]); if (Math.hypot(dx, (c.qy - lead.qy) * 1.3) < rl + rc) continue;
            const sc = Math.hypot(c.qx - place(c, xs), (c.qy - lead.qy) * 1.3) * (1 + 0.3 * (c.tier - 1)) - (c.m7 ? 0.12 * Wd : 0) + (c.figN < 3 ? 0.2 * Wd : 0); if (sc < bd) { bd = sc; bc = c; } }
          if (bc) { mids.push({ c: bc }); continue; }
          const g = great(az, side, 0.9); if (g) { const sx = place(g.c, xs); if (Math.abs(sx - lead.qx) >= 0.9 * (rl + rad(g.c, PM[1]))) mids.push({ c: g.c, sx, sy: high(g.c) }); } }   // (also one that is on the stage but far from the place, low by the clouds for one: it comes up into the place)
        const ly = clamp(lead.qy, 0.3 * Hb, 0.6 * Hb);   // (a leading family whose place is low by the clouds, or high under the frame, comes up or down into the view: half of it was hidden there)
        return { lead, leadAt: Math.abs(ly - lead.qy) > 0.06 * Hb ? { c: lead, sx: lead.qx, sy: ly, lift: true } : null, mids }; }
      /* nothing about the middle. The next great family THE WAY HE IS GOING comes into the middle and leads; the one he came from stays where it stands while it is on the stage (it is never fetched
       * back: what he has carried away stays away); the one after the next stands at the side ahead. Without a way (the first look, a landing from the farthest view): the nearer side. */
      const av = cam.a + cam.yaw.x, d0 = st.standYaw == null ? 0 : wrapA(av - st.standYaw), L = great(av, -1, 1.3), R = great(av, 1, 1.3);
      if (!L && !R) return lead ? { lead, mids: [] } : null;
      const ts = Math.abs(d0) > 0.03 ? (d0 > 0 ? 1 : -1) : !R || (L && L.da <= R.da) ? -1 : 1, ahead = ts > 0 ? R || L : L || R, behind = ahead === R ? L : R, mx = place(ahead.c, 0.5 * Wd), rl = rad(ahead.c, PM[2]);
      const a1 = onSt(ahead.c) && Math.abs(ahead.c.qx - mx) < 0.22 * Wd ? { c: ahead.c } : { c: ahead.c, sx: mx, sy: high(ahead.c) }, lx = a1.sx != null ? a1.sx : ahead.c.qx, mids = [];
      if (behind && behind.c !== ahead.c && onSt(behind.c) && Math.abs(behind.c.qx - lx) >= rl + rad(behind.c, PM[1])) mids.push({ c: behind.c });
      const nx = great(azOf(ahead.c), ts, 0.9); if (nx && nx.c !== ahead.c && !(behind && nx.c === behind.c)) { const sx = place(nx.c, lx + ts * 0.4 * Wd); if (Math.abs(sx - lx) >= 0.9 * (rl + rad(nx.c, PM[1]))) mids.push(onSt(nx.c) && Math.abs(nx.c.qx - sx) < 0.3 * Wd ? { c: nx.c } : { c: nx.c, sx, sy: high(nx.c) }); }
      return { lead: a1.c, leadAt: a1.sx != null ? a1 : null, mids }; }
    function standAgain(pinched) { const st = star, carry = pinched === 'carry'; if (carry) pinched = false;
      /* (level-up, the next look) WHILE THE SKY IS CARRIED. Who stands forward was decided only when the sky had come to rest, so every carry ended twice: the sky stopped, and then the
       * family in the middle swelled, the one that had led shrank and the picture shifted (census U3; every critic of round 1: "after the drag ends ... recoil ... balloons"). Called
       * with 'carry' (from the stars' clock, while two fingers carry the sky and the family nearest the middle is no longer the one that stands in front), the families change their
       * rank in the middle of the movement, where they stand: nobody is fetched from round the ring and nobody is sent to another place under a moving hand. What is still to be
       * fetched (a neighbour for an empty side) comes when the sky rests, as before. */
      if (carry) { const pick = standPick(true); if (!pick || (pick.leadAt && !pick.leadAt.lift)) return false; const was0 = st.stood && st.stood.length ? st.stood[0] : -1; if (pick.lead.i === was0) return false; st.carryPick7 = pick; }
      st.panned7 = false; st.zoomed7 = false; const pick = carry ? st.carryPick7 : standPick(); if (carry) { st.carryPick7 = null; pick.leadAt = null; pick.mids = pick.mids.filter((q) => q.sx == null); st.panned7 = true; } else st.standYaw = cam.a + cam.yaw.x; if (!pick) return;
      /* after a pinch alone (no carry): only if the family that led has left the stage (he has travelled by coming nearer somewhere else), nobody is fetched from round the ring, and what comes forward comes to reading size only */
      if (pinched) { const l0 = st.stood && st.stood.length ? st.cons[st.stood[0]] : null; if (l0 && (l0 === pick.lead || (l0.ok && l0.qx > 0.04 * S.W && l0.qx < 0.96 * S.W && l0.qy > 0.04 * (S.H - S.foot) && l0.qy < 0.96 * (S.H - S.foot)))) return; if (pick.leadAt && !pick.leadAt.lift) return; pick.mids = pick.mids.filter((q) => q.sx == null); }
      const now = [pick.lead.i].concat(pick.mids.map((q) => q.c.i)), was = st.stood || [], PM = planeM(), K = 1 - smooth(60, 200, st.unit), E = view.eye, gone = new Set(was), kf = st.stoodK > 0.05 ? st.stoodK : 1;
      const aim = (c, m) => { const full = lerp(PM[0], m, K); return pinched ? Math.max(c.mm7 || PM[0], Math.min(full, 34 * m / Math.max(1, st.unit))) : full; };   // (reading size: as large as it stands at the resting place, 34 px to the wall's unit there)
      if (!pinched && !pick.leadAt && pick.mids.every((q) => q.sx == null) && now.length === was.length && now[0] === was[0] && now.every((v) => was.indexOf(v) >= 0)) { const off = (c, m) => Math.abs((c.mm7 || PM[0]) / aim(c, m) - 1); if (off(pick.lead, PM[2]) < 0.08 && pick.mids.every((q) => off(q.c, PM[1]) < 0.12)) return; }   // (the same three, led by the same one, each as large as it should be: they stand as they stand. One that a hand stopped on its way goes on.)
      const stand = (c, m) => { c.m7 = aim(c, m); if (!c.mm7) c.mm7 = PM[0]; if (!c.o7) { const o = c.off || ZERO3; c.o7 = [o[0] / kf, o[1] / kf, o[2] / kf]; } if (!c.at7 || !c.off7) c.off7 = wallOff7(c, kf); gone.delete(c.i); };   // (on the wall itself; one that has come over keeps the place it came to for as long as it stands; a new place, for one that comes over now, is given after)
      const slot = (c, sx, sy) => { sray(sx, sy, sv); stc[0] = E[0] + sv[0] * 1000; stc[1] = E[1] + sv[1] * 1000; stc[2] = E[2] + sv[2] * 1000; if (!sproj(stc, 0, sp4)) return; const o = c.off || ZERO3, d = 1000 * sp4[2] * st.u / Math.max(1, st.unit);   // (to a place on the stage, as far off as the wall stands there)
        c.off7 = [(E[0] + sv[0] * d - (c.C[0] - o[0])) / kf, (E[1] + sv[1] * d - (c.C[1] - o[1])) / kf, (E[2] + sv[2] * d - (c.C[2] - o[2])) / kf]; if (!c.o7) c.o7 = [o[0] / kf, o[1] / kf, o[2] / kf]; c.at7 = true; };
      st.sa7 = 0;   /* (the next look: a new standing sets off gently, see the stars' clock. Only here, where one really begins: set where the choice is merely looked at, it held back a standing already under way, and the landing from the whole ring took a second longer than the trunk's) */
      stand(pick.lead, PM[2]); if (pick.leadAt) slot(pick.lead, pick.leadAt.sx, pick.leadAt.sy); for (const q of pick.mids) { stand(q.c, PM[1]); if (q.sx != null) slot(q.c, q.sx, q.sy); }
      for (const ci of gone) { const c = st.cons[ci]; if (c) { c.m7 = 0; c.off7 = null; c.at7 = false; } }   // (those left behind: back to the wall's own measure, and one that had come over, back to its place)
      st.stood = now; const act = st.act7 || (st.act7 = []); for (const ci of now.concat(Array.from(gone))) if (act.indexOf(ci) < 0) act.push(ci); }

    // Four angular moments of the actual family centres before the nearest
    // bodies move forward. Every populated family contributes once, irrespective
    // of study state, name, size or rank. Pair order is sin, cos.
    function familyMoments(families) {
      if (!Array.isArray(families)) return null;
      const out = new Float32Array(8);
      let count = 0;
      for (const family of families) {
        if (!family?.members?.length) continue;
        const p = family.C;
        if (!p || !Number.isFinite(p[0]) || !Number.isFinite(p[2]) || !(p[0] || p[2])) return null;
        const az = Math.atan2(p[0], p[2]);
        for (let j = 1; j <= 4; j++) {
          out[2 * j - 2] += Math.sin(j * az);
          out[2 * j - 1] += Math.cos(j * az);
        }
        count++;
      }
      if (!count) return null;
      for (let i = 0; i < out.length; i++) out[i] /= count;
      return out;
    }
    function setStars(J) {
      respace(J);
      const nk = W.nk, U = TAU / J.unitsAround, u = STAR_R * U, ja = opt.lang === 'ja'; star.U = U; star.u = u;
      star.P = new Float32Array(nk * 3); star.mag = new Float32Array(nk); star.dep = new Float32Array(nk); star.con = new Int16Array(nk).fill(-1); star.role = new Uint8Array(nk); star.pm = new Int32Array(nk).fill(-9);
      const put = (x, y, dep, out, o, rho) => { const R = (STAR_R + Math.max(0, dep - 0.3) * STAR_DR) * (rho || 1), az = x * U; out[o] = R * Math.sin(az); out[o + 1] = (12 + (y - 12) * R / STAR_R) * u; out[o + 2] = R * Math.cos(az); };   // (a deeper star stands farther from the middle height of the band by the same measure, so from the hub, at that height, every layer lies where the file drew it)
      const rj = T.mulberry(9113), FT = (J.familyTitles && J.familyTitles.rows) || {}; star.bx = new Float32Array(nk); star.by = new Float32Array(nk);
      J.stars.forEach((s, k) => { if (!s || k >= nk || !J.constellations[s[0]]) return; star.con[k] = s[0]; star.role[k] = s[1];
        const f = s[1] ? 1 : 0, bx = s[2] + (rj() - 0.5) * 0.7 * f, by = s[3] + (rj() - 0.5) * 0.7 * f, dep = s[1] ? Math.max(0.38, s[4] + (rj() - 0.5) * 0.3) : s[4];   // (a field star stands a little off the file's even rings, and at its own depth: the eye should not see a pattern, and the layers part when it moves. The figure stars stand exactly where the file puts them)
        star.bx[k] = bx; star.by[k] = by; put(bx, by, dep, star.P, k * 3); star.dep[k] = dep; star.mag[k] = s[5]; });
      star.cons = J.constellations.map((c) => { const C = [0, 0, 0], N = [0, 0, 0], N2 = [0, 0, 0]; put(c.at[0], c.at[1], 0.3, C, 0); put(c.at[0], c.at[1] - c.r - 0.6, 0.3, N, 0); put(c.at[0], c.at[1] + c.r + 0.9, 0.3, N2, 0);
        const ft = FT[c.i] && FT[c.i].key === c.key ? FT[c.i] : null;   // (truth round) the family's corrected title, sky-stars.json familyTitles (tools/truth/titles.mjs): sign, carry, rd. A family whose sign names an old form its kanji do not carry is written in the modern form (歯), and its title names the old one after it (（齒）): see starTitle
        return { i: c.i, key: c.key, ch: ft && ft.sign ? Array.from(ft.sign)[0] : c.fig || c.key, ft, sign: ft && ft.sign ? ft.sign : '', label: c.label || c.key, name: (ja ? c.nameJa : c.gloss) || '', nameJa: c.nameJa || '', gloss: c.gloss || '', cnt: c.n, realm: c.realm | 0, n: c.n, tier: c.tier || 4, r: c.r * u, C, N, N2, nUp: false, figR: 0, members: [], lit: { x: 0, v: 0 }, vis: false, na: 0, naAt: -9,
          fig: (c.figure || []).map((row) => { const pts = new Float32Array(row.length * 3); row.forEach((p, q) => put(p[0], p[1], 0.3, pts, q * 3)); return pts; }), figK: (c.figure || []).map((row) => Int32Array.from(row, (p) => (p[2] >= 0 && p[2] < nk ? p[2] : -1))) }; });
      for (let k = 0; k < nk; k += 1) { const c = star.cons[star.con[k]]; if (c) c.members.push(k); }
      star.moments = familyMoments(star.cons);
      star.conOrder = star.cons.slice().sort((p, q) => p.tier - q.tier || q.n - p.n || p.i - q.i);
      for (const c of star.cons) { c.members.sort((p, q) => star.role[p] - star.role[q] || star.mag[q] - star.mag[p] || p - q); c.figN = c.members.filter((k) => star.role[k] === 0).length; for (const pts of c.fig) for (let q = 0; q < pts.length; q += 3) c.figR = Math.max(c.figR, Math.hypot(pts[q] - c.C[0], pts[q + 1] - c.C[1], pts[q + 2] - c.C[2]));
        const az = Math.atan2(c.C[0], c.C[2]); c.w1 = TAU / (25 + 35 * rj()); c.w2 = TAU / (25 + 35 * rj()); c.p1 = az * 5 + (rj() - 0.5) * 1.2; c.p2 = az * 5 + 1.3 + (rj() - 0.5) * 1.2; c.fx = 0; c.fy = 0; }   // (how the family floats: periods of 25 to 60 s; its phase follows its place round the ring, with a little of its own)   // (a family's stars in the order of rank; how many of them stand on its figure)
      { const hid = new Set(J.hide || []); star.hid = hid; star.words = (J.wordsOf || W.fam).map((l) => { const seen = new Set(), o = []; for (const wi of l || []) if (!hid.has(wi) && !seen.has(wi)) { seen.add(wi); o.push(wi); } return o; }); }   // (builder 4: a row the file marks as no word ("hide") is never drawn and never counted, anywhere among the stars; every word once)
      W.readIn = J.readIn || null; W.glossFix = J.gloss || null;   // (lead, 2026-11-12: how each kanji is read in each word, and corrected glosses, for a true line under a touched word)
      W.sentSkip = (J.sentSkip && J.sentSkip.rows) || null;   // (lead, 11-14) sentences left out of a word's list because they read the written form otherwise: see sentenceBlock in sky-web.js
      W.kLine = J.kanjiLine && Array.isArray(J.kanjiLine.line) && J.kanjiLine.line.length === nk ? J.kanjiLine.line : null;   // (truth round) the line under a touched kanji, one row per kanji: see kanjiSay
      W.rdRead = new Array(W.n).fill(null); W.rdS = W.rd.map((r, wi) => readShown(wi).whole);   // (round 2) the reading that is shown for every word, wherever a reading is written among the stars: see readShown
      star.order = Array.from({ length: nk }, (_, k) => k).filter((k) => star.con[k] >= 0).sort((a, b) => star.role[a] - star.role[b] || star.mag[b] - star.mag[a]);   // the order in which stars take their room: the figure stars first, then the field stars, the brightest first
      star.realms = (J.realms || []).map((r) => { const M = [0, 0, 0]; put((r.from + r.to) / 2, 45 + 1.2 * RIVER_UP, 0.3, M, 0); return { i: r.i, name: ja && REALMS[r.i] ? REALMS[r.i].ja : r.name, ja: REALMS[r.i] ? REALMS[r.i].ja : r.name, en: REALMS[r.i] ? r.name : '', az: (r.from - 1.5) * U, M }; });   // (M: where a realm is named in the farthest view, well inside the ring, toward the zenith)
      /* Every word has a home: the kanji in whose list it stands earliest (a tie: the kanji that comes first in the word).
       * Round its home star the words stand in the order of that list, on a seed-head spiral: the commonest nearest the
       * star and nearest the eye, the rarer farther out and deeper. That field of lights is the whole language at rest. */
      { const D = W.D, n = W.n, best = new Int32Array(n).fill(1e9), home = new Int32Array(n).fill(-1), rnd = T.mulberry(7717);
        for (let k = 0; k < nk; k += 1) { if (star.con[k] < 0) continue; const l = star.words[k] || []; for (let r = 0; r < l.length; r += 1) { const wi = l[r]; if (r < best[wi] || (r === best[wi] && D.words[wi][4].indexOf(k) < D.words[wi][4].indexOf(home[wi]))) { best[wi] = r; home[wi] = k; } } }
        star.homed = Array.from({ length: nk }, () => []); for (let wi = 0; wi < n; wi += 1) if (home[wi] >= 0) star.homed[home[wi]].push(wi); for (const l of star.homed) l.sort((p, q) => best[p] - best[q] || p - q);
        star.wHome = home; star.wP = new Float32Array(n * 3); star.wC = new Float32Array(n); star.layMark = new Uint8Array(n); star.wph = new Float32Array(n * 2); star.ph = new Float32Array(nk * 2); star.dx = new Float32Array(nk); star.dy = new Float32Array(nk);
        for (let q = 0; q < n * 2; q += 1) star.wph[q] = rnd(); for (let q = 0; q < nk * 2; q += 1) star.ph[q] = rnd();
        for (let k = 0; k < nk; k += 1) { const l = star.homed[k], s = J.stars[k]; for (let j = 0; j < l.length; j += 1) { const wi = l[j], ang = j * 2.39996 + star.ph[k * 2] * TAU, rho = 0.5 + 0.36 * Math.sqrt(j + 0.6), lv = W.lvl[wi];
            put(star.bx[k] + rho * Math.cos(ang), star.by[k] + rho * Math.sin(ang) * 0.82, Math.min(1.3, star.dep[k] + 0.08 + 0.55 * j / (j + 5)), star.wP, wi * 3); star.wC[wi] = 0.6 * Math.max(0, 1 - j / 7) + 0.4 * (lv >= 1 ? lv / 5 : 0); } } }
      star.sx = new Float32Array(nk); star.sy = new Float32Array(nk); star.ss = new Float32Array(nk); star.cs = new Float32Array(nk); star.ca = new Float32Array(nk); star.caAt = new Int32Array(nk).fill(-9); star.capW = new Float32Array(nk); star.capAt = new Int32Array(nk).fill(-9); star.shown = new Int32Array(nk); star.nShown = 0; star.wa = new Float32Array(W.n); star.waAt = new Int32Array(W.n).fill(-9);
      /* depth. rf: how large a figure star is written beside the two commonest of its figure (they lead; the rest step down by rank, each a little off the step, so no two in a row are alike);
       * rn: how far out in its family a star stands (0 the middle, 1 the rim): the outer ones stay points longest, so a family has a body and a thinning tail;
       * on: whether a star's character (st.on) or a word (st.won) is written just now: a thing is written or it is a point, it never rests between;
       * NF: where a family's name stands, just under its figure, so it goes with the figure when the family comes forward. */
      star.rf = new Float32Array(nk).fill(1); star.rn = new Float32Array(nk); star.on = new Uint8Array(nk); star.won = new Uint8Array(W.n);
      for (const c of star.cons) { const J0 = J.constellations[c.i]; let q = 0, lo = 1e9, fx = 0, fn = 0; c.m = 1; c.n = 0; c.qx = 0; c.qy = 0; c.lx = 0; c.ly = 0; c.uc = 0; c.lead = 0; c.swx = 0; c.swy = 0; c.jx = 1; c.jy = 1; c.dmx = 0; c.dmy = 0; c.rc = 1; c.rs = 0; c.ok = false; c.nOn = 0; c.lw = 0; c.fall = 1; c.cool = 0;
        for (const k of c.members) { star.rn[k] = clamp(Math.hypot(star.bx[k] - J0.at[0], star.by[k] - J0.at[1]) / Math.max(1, J0.r), 0, 1); if (star.role[k] !== 0) continue; star.rf[k] = (q < 2 ? 1 : q < 5 ? 0.8 : q < 9 ? 0.65 : 0.52) * (0.95 + 0.1 * rj()); q += 1; lo = Math.min(lo, star.by[k]); fx += star.bx[k]; fn += 1; }
        for (const row of J0.figure || []) for (const p of row) lo = Math.min(lo, p[1]);
        c.NF = [0, 0, 0]; put(fn ? fx / fn : J0.at[0], (lo < 1e8 ? lo : J0.at[1]) - 1.45, 0.3, c.NF, 0); c.fq = [0, 0]; }
      /* the planes (see starLens): ld, how far a family leads (1 the one leader, by rank); md, how far it stands in the middle plane (the leader and the two next it).
       * A figure's strokes: sOn, sA: whether each is drawn just now, and how much of it; a stroke's two ends: which stand on a bare joint (they close on a point of light).
       * df: how far a field star stands from the nearest stroke of its family's figure, in units of the band (the field is graded by it as the eye comes nearer). */
      star.bearingCi = -1; star.leadCi = -1; star.midA = -1; star.midB = -1; star.df = new Float32Array(nk);
      for (const c of star.cons) { const J0 = J.constellations[c.i], rows = J0.figure || []; c.ld = { x: 0, v: 0 }; c.md = { x: 0, v: 0 }; c.sOn = new Uint8Array(c.fig.length).fill(1); c.sA = new Float32Array(c.fig.length).fill(1); c.sAt = -9; c.pl = 0;
        for (const k of c.members) { if (star.role[k] === 0) continue; let best = 1e9; const px = star.bx[k], py = star.by[k];
          for (const row of rows) for (let q = 0; q + 1 < row.length; q += 1) { const ax = row[q][0], ay = row[q][1], bx = row[q + 1][0] - ax, by = row[q + 1][1] - ay, l2 = bx * bx + by * by || 1e-6, t = clamp(((px - ax) * bx + (py - ay) * by) / l2, 0, 1), d = Math.hypot(px - ax - bx * t, py - ay - by * t); if (d < best) best = d; }
          if (best > 1e8) for (const k2 of c.members) if (star.role[k2] === 0) best = Math.min(best, Math.hypot(px - star.bx[k2], py - star.by[k2]));
          star.df[k] = best > 1e8 ? 3 : best; } }
      /* what a word shows where it floats: its own text, cut at the first ';' of a row that lists two spellings; and a word that is nothing but its home kanji shows its reading in kana
       * there instead (体 からだ): a kanji is not repeated as its own word beneath itself, and the reading is what a learner needs. say: that text where it differs; wl: its length */
      { const D = W.D, cut = (s) => String(s || '').split(/[;；、(（]/)[0].trim(); star.say = new Array(W.n).fill(''); star.wl = new Uint8Array(W.n);
        for (let wi = 0; wi < W.n; wi += 1) { const t0 = D.words[wi][0], t1 = cut(t0) || t0, hk = star.wHome[wi], rd = W.rdS[wi] /* (round 2: the reading that is shown, see readShown) */, tx = hk >= 0 && t1 === D.kanji[hk][0] && rd ? rd : t1; if (tx !== t0) star.say[wi] = tx; star.wl[wi] = Array.from(tx).length; } }
      /* (star7) DEPTH EVERYWHERE. A wall with three families before it is still a wall. Every family has its own depth: the great ones stand a little nearer on the whole, the
       * small ones a little farther, each by its own measure (fixed for good: the same sky every time), from 0.41 of the resting distance nearer to 0.36 farther. So wherever the hand
       * carries the sky, near families pass before far ones, and a flight inward goes through layers. C0w: where the file put a family, on the wall (starStand measures from there). */
      { const Dref = 35.3 * u, frac = (v) => v - Math.floor(v);
        for (const c of star.cons) { c.C0w = [c.C[0], c.C[1], c.C[2]]; const h = frac(Math.sin(c.i * 12.9898 + 4.1) * 43758.5453), near = ([0.2, 0.07, -0.05, -0.15][c.tier - 1] || -0.15) + (h - 0.5) * 0.42, rr = Math.hypot(c.C[0], c.C[2]) || 1, d = -near * Dref;
          c.deep7 = near; c.b7n0 = c.C[0] / rr; c.b7n2 = c.C[2] / rr; c.b7t0 = c.b7n2; c.b7t2 = -c.b7n0; famPlace(c, [c.C[0] / rr * d, 0, c.C[2] / rr * d]); c.off = [0, 0, 0]; } }
      star.put = put; star.ok = true;
    }
    /* ------------------------------------------------------------ 天の川, the river of kana
     * The words written only in kana (sky-kana.json: 500 of them, each with its place) are a river above the constellations, once
     * round the sky: hiragana on the lower bank, katakana on the upper. It is the far plane of the sky: a soft band of fine lights
     * (each word a light, with a little foam of nameless specks round it, which belong to the river and to no word); a word is
     * written where the river passes the middle of the view or the eye has come near. Places are the file's; none is invented for a word. */
    const river = { ok: false, n: 0, P: null, S: null, w: [], br: null, kind: null, on: null, a: null, aAt: null, ph: null, hits: [], sel: -1, names: [], x: null, y: null, nm: { a: 0, at: -9, on: 0 } };
    W.river = river;
    // Mean positions in the existing sky, in star.put's world units. Both banks
    // need tagged words. No threshold on height can determine a word's script.
    function kanaBanks(words, points, hub) {
      if (!Array.isArray(words) || !points || points.length !== 3 * words.length ||
          !Number.isFinite(hub)) return null;
      let h = 0, k = 0, n = 0, m = 0, radius = 0;
      for (let i = 0; i < words.length; i++) {
        const p = 3 * i, tag = words[i]?.[2], y = points[p + 1] - hub;
        const r = Math.hypot(points[p], y, points[p + 2]);
        if (!Number.isFinite(r) || r <= 0) return null;
        if (tag === 'h') { h += y / r; n++; }
        else if (tag === 'k') { k += y / r; m++; }
        else return null;
        radius += r;
      }
      if (!n || !m || !(h / n < k / m)) return null;
      return new Float32Array([hub, (n + m) / radius, h / n, k / m]);
    }
    function setKana(K) {
      if (!K || !K.words || !star.ok) return; const n = K.words.length, rnd = T.mulberry(4177), lo = K.riverFrom || 24.2, hi = K.riverTo || 32; river.n = n; river.P = new Float32Array(n * 3); river.S = new Float32Array(n * 4 * 3); river.br = new Float32Array(n); river.kind = new Uint8Array(n); river.on = new Uint8Array(n); river.a = new Float32Array(n); river.aAt = new Int32Array(n).fill(-9); river.ph = new Float32Array(n * 2); river.x = new Float32Array(n); river.y = new Float32Array(n); river.sc = new Float32Array(n); river.len = new Uint8Array(n);
      river.w = K.words.map((w) => [w[0], w[1]]);
      K.words.forEach((w, i) => { star.put(w[5] * SPREAD[0], w[6] + RIVER_UP, 0.3 + 0.9 * w[7], river.P, i * 3, RIVER_FAR); river.br[i] = w[8]; river.kind[i] = w[2] === 'k' ? 1 : 0; river.len[i] = Array.from(w[0]).length; river.ph[i * 2] = rnd(); river.ph[i * 2 + 1] = rnd();
        for (let q = 0; q < 4; q += 1) star.put(w[5] * SPREAD[0] + (rnd() - 0.5) * 3.4, clamp(w[6] + (rnd() - 0.5) * 2.6, lo - 0.5, hi + 0.5) + RIVER_UP, 0.5 + 0.9 * w[7] + 0.3 * rnd(), river.S, (i * 4 + q) * 3, RIVER_FAR); });
      /* where the river is named: eight places round the sky, on its lower bank; only the one nearest the middle of the view is written, quietly */
      const ua = (K.unitsAround || 431.363) * SPREAD[0]; for (let q = 0; q < 8; q += 1) { const M = [0, 0, 0]; star.put(1.5 + q * ua / 8, lo + 1.5 + RIVER_UP, 0.75, M, 0, RIVER_FAR); river.names.push(M); }
      river.banks = kanaBanks(K.words, river.P, 12 * star.u);
      river.ok = true;
    }
    /* the sheet of every kanji in the print face, cut once (a few rows a frame): the stars are written from it */
    const SA = { N: BASE_N, cell: BASE_N >= 4096 ? 64 : 44, row: 0, done: false }; SA.cols = Math.floor(SA.N / SA.cell); SA.px = Math.round(SA.cell * 0.72);
    const tStar = api.mkTex(SA.N, SA.N, gl.R8, gl.RED, gl.UNSIGNED_BYTE, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAX_LEVEL, 3);
    function buildStarStep() {
      if ((SA.done && !SA.again) || !star.ok || !W.fonts) return; const D = W.D, t0 = performance.now(), rows = Math.ceil(W.nk / SA.cols), w = SA.cols * SA.cell;   // (star6: like every other sheet it waits for the faces; it used to be cut from the first frame, in whatever face was there)
      while (SA.row < rows && performance.now() - t0 < 6) { sx2.globalCompositeOperation = 'source-over'; sx2.fillStyle = '#000'; sx2.fillRect(0, 0, w, SA.cell); sx2.fillStyle = '#fff'; sx2.font = FONT_W(SA.px); sx2.textBaseline = 'alphabetic'; sx2.textAlign = 'center';
        for (let c = 0; c < SA.cols; c += 1) { const k = SA.row * SA.cols + c; if (k < W.nk) sx2.fillText(D.kanji[k][0], c * SA.cell + SA.cell / 2, SA.cell * 0.5 + SA.px * 0.36); }
        sx2.textAlign = 'start'; const img = sx2.getImageData(0, 0, w, SA.cell).data, out = new Uint8Array(w * SA.cell); for (let q = 0, j = 0; q < out.length; q += 1, j += 4) out[q] = img[j];
        gl.bindTexture(gl.TEXTURE_2D, tStar); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, SA.row * SA.cell, w, SA.cell, gl.RED, gl.UNSIGNED_BYTE, out); SA.row += 1; }
      if (SA.row >= rows) { gl.bindTexture(gl.TEXTURE_2D, tStar); gl.generateMipmap(gl.TEXTURE_2D); SA.done = true; SA.again = false; }
    }
    W.recutStars = () => { SA.row = 0; SA.again = true; };
    /** Where a point of the world is seen by the stars' wide-angle eye. out = [x, y, px to one unit of the world there]. */
    function sproj(P, o, out) {
      const E = view.eye, dx = P[o] - E[0], dy = P[o + 1] - E[1], dz = P[o + 2] - E[2], f = view.fwd, dist = Math.sqrt(dx * dx + dy * dy + dz * dz); if (dist < 30) return false; const c = (dx * f[0] + dy * f[1] + dz * f[2]) / dist; if (c < -0.4) return false;
      const k = 2 * S.Fz / (1 + c) / dist, r = view.right, u = view.up; out[0] = S.px + k * (dx * r[0] + dy * r[1] + dz * r[2]); out[1] = S.py - k * (dx * u[0] + dy * u[1] + dz * u[2]); out[2] = k; out.P7 = P; out.o7 = o; return true;
    }
    /** The direction the stars' eye sees at a place on the screen. */
    function sray(x, y, out) {
      const F2 = 2 * S.Fz, qx = (x - S.px) / F2, qy = (S.py - y) / F2, a = 1 - qx * qx - qy * qy, f = view.fwd, r = view.right, u = view.up, X = f[0] * a + (r[0] * qx + u[0] * qy) * 2, Y = f[1] * a + (r[1] * qx + u[1] * qy) * 2, Z = f[2] * a + (r[2] * qx + u[2] * qy) * 2, l = Math.hypot(X, Y, Z) || 1;
      out[0] = X / l; out[1] = Y / l; out[2] = Z / l; return out;
    }
    const hueC = Array.from({ length: 8 }, () => [1, 1, 1]), STC = { st: true, u: 0, v: 0 }, sp3 = [0, 0, 0], sp4 = [0, 0, 0], stc = [0, 0, 0], sv = [0, 0, 0], starCol = [0, 0, 0];
    /* ------------------------------------------------------------ depth: what the eye faces comes forward
     * The sky of the stars is deep. Each family is one body. The family that stands in the middle of the view comes
     * forward: it is larger (its stars stand farther apart and are written larger), in full light, and it passes the
     * hand faster; the families round it fall back, smaller, dimmer and cooler, down to a radical and a dust of points
     * at the edge of the view. How far forward a family stands (c.n: 1 in the middle, toward 0 at the edge) is read
     * from where its middle lies on the screen and from nothing else: it changes only while the eye moves, never with
     * time. A body is never bent: a figure keeps the shape of its radical at every depth.
     *   c.m: how many times larger the family is drawn than the file's measure; (c.lx, c.ly): where its middle is seen
     * (the middle of the view spreads, the edge closes up: a dome that swells toward the eye); c.jx, c.jy, c.dmx,
     * c.dmy: how fast that place and that size change as the sky turns (the hand uses them to hold what it touched).
     *   The depth goes in the farthest view, and little by little as the eye comes near on its own feet. LENS.K is how
     * much of it is in force. (Since builder 4 a touch keeps the depth: the touched star's family leads, see starLens.)
     *   Under the pointer the layers part (LENS.bx, by: how far the wall of figure stars is carried for the pointer's
     * place, in px): a body that stands forward is carried more than the wall, one that has fallen back less, and inside
     * a body the figure most, the field stars less the deeper they stand, the dust of words least. This is added to what
     * is drawn, after everything is decided (swF, swX, swY); the room between things of different planes is kept wider by
     * as much as they can part (ygFree), so nothing slides onto anything. */
    const LENS = { K: 0, mN: 1, mF: 1, r0: 245, swx: 0, swy: 0, mx: 0, my: 0, mr: 0, mk: 1 };
    /* how near the eye is: the length of one unit of the band on the wall straight ahead, in px (far: under 10; mid; near: over 55) */
    function starUnit() { const st = star, a = cam.a + cam.yaw.x; stc[0] = STAR_R * Math.sin(a); stc[1] = 12 * st.u; stc[2] = STAR_R * Math.cos(a); if (sproj(stc, 0, sp4)) st.unit = st.u * sp4[2]; }
    /* again: the planes stand as they were decided, and no clock runs: true = every family is set out anew for the eye as it stands now, a family = that one alone (the hold asks many times a frame).
     * While a drag holds the sky no family changes plane: what is in the hand does not change size in it, and nothing answers the hand by swelling under it. Under two fingers the planes
     * stand while the sky passes fast (PLANE_V px a second and more under the pointer: a family would come forward only after it had gone by) and are decided as always while it passes
     * slowly, so a slow stroke still brings forward what it faces, and a glide settles into its planes as it slows. */
    const PLANE_V = 420;
    function starLens(dt, again) {
      /* (star7) No lens. A family is drawn where it stands and as large as it is near (c.m: the one measure every body is drawn at, against the file's). What is left of Star Sky 6's
       * planes is LIGHT: the family the eye faces is lit (its figure in the red, its title written, the radical red in its kanji), the two next it are named. Light passes from family to
       * family as the sky turns; nothing changes place or size with it. c.ab: px to one unit of the family's own body, which is how near it is. */
      const only = again && again !== true ? again : null, st = star, sm = S.small, unit = st.unit, PM = planeM(), MF = PM[0], MN = PM[2], Wd = S.W, Hb = S.H - S.foot;
      const K = LENS.K = 1 - st.fzS; LENS.mN = MN; LENS.mF = MF; const r0 = LENS.r0 = clamp(Math.min(S.W, 1.6 * Hb) * 0.17, 104, 285), ir2 = 1 / (r0 * r0); st.lensK = K;
      { const sway = W.sway || [0, 0], smx = W.swayMax || [0, 0], kp = unit / st.u; LENS.bx = -sway[0] * kp; LENS.by = sway[1] * kp; LENS.swx = LENS.bx * K; LENS.swy = LENS.by * K; LENS.pX = 0.6 * smx[0] * kp; LENS.pY = 0.6 * smx[1] * kp; }
      LENS.mr = 0; { const md = S.moon.dir, E = view.eye; stc[0] = E[0] + md[0] * 20000; stc[1] = E[1] + md[1] * 20000; stc[2] = E[2] + md[2] * 20000; if ((1 - view.over) > 0.5 && sproj(stc, 0, sp4) && sp4[0] > -300 && sp4[0] < S.W + 300 && sp4[1] > -300 && sp4[1] < S.H + 300) { LENS.mx = sp4[0]; LENS.my = sp4[1]; LENS.mr = S.moon.r * 20000 * sp4[2]; } }
      LENS.mk = 1 - clamp(st.moonS.x, 0, 1);
      const seaL = st.seaY > 0 ? st.seaY : 1e9, ab0 = HOME_U * MF;
      /* (star7) a pointer that has moved over the sky in the last few seconds and rests inside a family's body gives that family the light: he looks where he points. Without a pointer (glass), or with one that has not moved since he arrived, the family nearest the middle of the view has it. */
      const pt7 = S.pointer, hov = pt7 && pt7.inside && !pt7.down && S.t - (pt7.hoverAt == null ? -99 : pt7.hoverAt) < 8;
      let bestL = null, bL = 1e9;
      for (const c of st.cons) { if (only && c !== only) continue; if (!sproj(c.C, 0, sp3)) { c.ok = false; if (again) continue; c.m = MF; c.n = 0; c.lead = 0; c.rc = 1; c.rs = 0; c.fall = 1; c.cool = 0; c.pl = 0; c.ld.x = 0; c.ld.v = 0; c.md.x = 0; c.md.v = 0; continue; }
        const qx = sp3[0], qy = sp3[1], dx = qx - S.px, dy = (qy - S.py) * 1.3, r2 = dx * dx + dy * dy;
        c.ok = true; c.qx = qx; c.qy = qy; c.uc = st.u * sp3[2]; c.b7k = sp3[2]; { const E7 = view.eye, ex = E7[0] - c.C[0], ez = E7[2] - c.C[2]; c.b7u = ex * c.b7t0 + ez * c.b7t2; c.b7v = E7[1] - c.C[1]; c.b7D = Math.max(30, Math.abs(ex * c.b7n0 + ez * c.b7n2)); } c.ab = c.uc * (c.mm7 || MF); c.n = 1 / (1 + r2 * ir2); c.lx = qx; c.ly = qy; c.dq = Math.max(0, Math.sqrt(r2) - 0.6 * c.figR / st.u * c.ab); c.ddx = 0; c.ddy = 0; c.jx = 1; c.jy = 1; c.dmx = 0; c.dmy = 0;
        /* upright: a body always stands upright on the screen, also where the wide eye, or the farthest view, would turn it on its side */
        c.rc = 1; c.rs = 0; { stc[0] = c.C[0]; stc[1] = c.C[1] + 60; stc[2] = c.C[2]; if (sproj(stc, 0, sp4)) { const vx = sp4[0] - qx, vy = sp4[1] - qy, vl = Math.hypot(vx, vy); if (vl > 1e-3) { const ph = Math.atan2(vx, -vy); c.rc = Math.cos(ph); c.rs = Math.sin(ph); } } }
        /* who is faced: the family nearest the middle of the view, counted in its own size (a large near body leads from farther off the middle than a small far one); the one that leads keeps the light until another is clearly nearer */
        if (!again && c.figN >= 3 && st.fzS < 0.5 && qx > -0.1 * Wd && qx < 1.1 * Wd && qy > -0.1 * Hb && qy < Math.min(1.05 * Hb, seaL + 40)) { const pen = LENS.mr > 0 && LENS.mk > 0.5 && Math.hypot(qx - LENS.mx, qy - LENS.my) < LENS.mr * 2 + c.figR / st.u * c.ab * 0.8 ? 260 : 0, hd = hov ? Math.hypot(qx - pt7.x, qy - pt7.y) : 1e9, sc = hov && hd < 0.7 * c.r / st.u * c.ab ? -1e6 + hd / Math.max(4, c.ab) : (c.dq + pen) * Math.pow(ab0 / Math.max(4, c.ab), 0.7) - (c.i === st.leadCi ? 60 : 0); if (sc < bL) { bL = sc; bestL = c; } }
      }
      if (st.sel >= 0) { const cS = st.cons[st.con[st.sel]]; bestL = cS && cS.ok ? cS : null; }   // (a star is touched: its family has the light)
      let mA = -1, mB = -1; if (again) { mA = st.midA; mB = st.midB; } else if (st.sel < 0 && st.fzS < 0.5) { let sA = 1e9, sB = 1e9; const ok2 = (c) => c.ok && c !== bestL && c.figN >= 3 && c.qx > 0.02 * Wd && c.qx < 0.98 * Wd && c.qy > 0.05 * Hb && c.qy < Math.min(0.9 * Hb, seaL);
        for (const c of st.cons) { if (!ok2(c)) continue; const sc = c.dq * Math.pow(ab0 / Math.max(4, c.ab), 0.7) - (c.i === st.midA || c.i === st.midB ? 50 : 0); if (sc < sA) { sA = sc; mA = c.i; } }
        if (mA >= 0) { const cx = bestL ? bestL.qx : S.px, sideA = st.cons[mA].qx < cx ? -1 : 1; for (const c of st.cons) { if (!ok2(c) || c.i === mA) continue; const sc = c.dq * Math.pow(ab0 / Math.max(4, c.ab), 0.7) - (c.i === st.midA || c.i === st.midB ? 50 : 0) + ((c.qx < cx ? -1 : 1) === sideA ? 150 : 0); if (sc < sB) { sB = sc; mB = c.i; } } } }
      /* (level-up, the next look) THE FAMILY ONE CAME FROM KEEPS THE LIGHT IN THE WHOLE RING. Folded into the ring no family was faced, so the one a learner had just left looked like every
       * other and the way back in could not be found (all three critics, severity 1: "Nothing marks 言 ... as the family you left"). Its light stays on it there: its figure and its
       * name in the radical's red, as when it is faced. from7: the family last faced below the fold. */
      if (NEXT && !again && bestL && st.fzS < 0.3) st.from7 = bestL.i;
      const lead = again ? st.leadCi : bestL ? bestL.i : NEXT && st.fzS >= 0.5 && st.sel < 0 && st.from7 >= 0 && st.cons[st.from7] && st.cons[st.from7].ok ? st.from7 : -1, atOnce = !again && (S.reduced || st.leadAt !== S.frame - 1 || (st.leadCi < 0 && lead >= 0 && st.leadSeen !== true)); if (!again) { st.leadAt = S.frame; if (lead >= 0) st.leadSeen = true; st.leadCi = lead; st.midA = mA; st.midB = mB; }
      for (const c of st.cons) { if (only && c !== only) continue; if (!c.ok) continue; const tl = c.i === lead ? 1 : 0, tm = tl || c.i === mA || c.i === mB ? 1 : 0;
        if (again) { /* the light stands as it stood */ } else if (atOnce) { c.ld.x = tl; c.ld.v = 0; c.md.x = tm; c.md.v = 0; } else { spring(c.ld, tl, 12, dt); spring(c.md, tm, 12, dt); if (Math.abs(c.ld.x - tl) < 0.004) { c.ld.x = tl; c.ld.v = 0; } if (Math.abs(c.md.x - tm) < 0.004) { c.md.x = tm; c.md.v = 0; } }
        const l = clamp(c.ld.x, 0, 1), md = clamp(c.md.x, 0, 1);
        c.m = c.mm7 || MF; c.lead = l; c.pl = md;   // (star7: mm7, how far forward this family stands just now: see standAgain)
        { const nl = Math.pow(clamp((c.ab / ab0 - 1) / (MN / MF - 1), 0, 1), 0.6); c.fall = lerp(1, lerp(0.58, 1, nl), K); c.cool = (1 - nl) * K; }   // (fall: how much light a family keeps where it stands far off; cool: how far its colour goes toward the sky's far blue. Both by how near it is, and by nothing else)
        c.capE = 1;   // (the first words of a family's figure stars stand beneath them at every distance: written when they are large enough to read, points of light before)
        c.mD = Math.max(c.m, lerp(c.m, 1, 0.9)); c.mS = lerp(c.m, c.mD, 0.55);   // (mD: how far a family's dust of words is spread, mS: its field stars: the sky between the families is not left empty)
        if (st.fzS > 0.002) { const z = st.fzS, mz = (c.tier === 1 ? 1.62 : c.tier === 2 ? 1.25 : 1) * SPREAD[0]; c.m = lerp(c.m, mz, z); c.mD = Math.max(c.m, c.mD); c.mS = lerp(c.m, c.mD, 0.55); }   // the farthest view: the larger families' figures are drawn larger than the ring's own measure, so each can be read as its radical
      }
      st.hold1 = st.sel >= 0 ? st.pIn : 0; st.hold0 = st.ank ? st.ank.e0 * (1 - st.pOut) : 0;
    }
    /* a place of family c, as the file has it (o = what sproj gave), seen at the family's depth. lay: 1 the figure, less for what stands deeper inside the family */
    /* (builder 4) These give the RESTING place: the pointer's sway is not in them. What is drawn is carried by the pointer afterwards, by swX and swY: a thing of family c at layer lay is carried swF wall-shifts
     * (a body that stands forward more than the wall, one that has fallen back less; inside a body the figure most, the dust least). Everything that decides what is written reads the resting place only. */
    const swF = (c, lay) => (1 + LENS.K * (c.m * 1.15 * lay - 1)) * (1 + LENS.K * (clamp(c.ab / Math.max(1, star.unit * LENS.mF), 0.3, 3.3) - 1)),   /* (star7: a body that stands nearer is carried farther by the pointer than the wall, by as much as it is nearer; never farther than Star Sky 6 carried its leading family, so a kanji he reaches for does not slide away under the pointer) */ swX = (c, lay) => LENS.bx * swF(c, lay), swY = (c, lay) => LENS.by * swF(c, lay);
    /* (star7) A BODY ALWAYS FACES THE EYE. A point of a family is drawn from the body's own measure, not from where the eye happens to see it: (u, v) its place in the body's plane (along the
     * ring and up), d how deep it stands behind that plane. So a figure keeps the shape of its radical from every side (seen from the side it used to flatten, and its kanji ran into
     * each other), and it is never bent. What is deeper is smaller and nearer the middle, as from straight in front, and slides toward the side the eye stands on as the eye moves: the
     * layers of a body pass each other. bb: (u, v, d) -> the px from the body's middle before its measure m, and the px to one unit of the world there. */
    const bb = [0, 0, 0];
    const bbOf = (c, o) => { const P = o.P7, q = o.o7, ax = P[q] - c.C[0], ay = P[q + 1] - c.C[1], az = P[q + 2] - c.C[2], u = ax * c.b7t0 + az * c.b7t2, d = Math.max(-0.6 * c.b7D, ax * c.b7n0 + az * c.b7n2), pk = c.b7D / (c.b7D + d), sl = d / (c.b7D + d); bb[0] = (u * pk + c.b7u * sl) * c.b7k; bb[1] = -(ay * pk + c.b7v * sl) * c.b7k; bb[2] = c.b7k * pk; };
    const lpt = (c, o, lay) => { const m = c.m; bbOf(c, o); o[0] = c.lx + bb[0] * m; o[1] = c.ly + bb[1] * m; o[2] = bb[2] * m; };   // (rc, rs: a body always stands upright on the screen, also where the wide eye, or the farthest view, would turn it on its side)
    const lptD = (c, o, lay, md) => { bbOf(c, o); o[0] = c.lx + bb[0] * md; o[1] = c.ly + bb[1] * md; o[2] = bb[2] * c.m; };   // (the same for what stands deeper in the family, its field stars and its dust: spread by md, sized by the family's own depth)
    const layOf = (k) => (star.role[k] === 0 ? 1 : 1 - 0.42 * clamp((star.dep[k] - 0.3) / 0.7, 0, 1));
    /* how much of a thing of half-size r is left at (x, y): nothing behind the moon, all of it a short margin outside the disc; and the same toward the edges of the view, where writing thins out before the frame */
    const moonK = (x, y, r) => (LENS.mr > 0 ? 1 - LENS.mk * (1 - smooth(LENS.mr + 3 + r * 0.4, LENS.mr + 27 + r, Math.hypot(x - LENS.mx, y - LENS.my))) : 1);
    const edgeK = (x, y) => (S.small ? smooth(8, 34, x) * smooth(8, 34, S.W - x) * smooth(38, 64, y) : smooth(12, 46, x) * smooth(12, 46, S.W - x) * smooth(26, 56, y));   // (a short margin: what would stand half in it is not written at all, see the room taken for the frame's edges in drawStars)
    /* what stands under a place on the screen, as a place in a family's own body: the hand holds it there while the eye comes nearer or the sky is turned */
    function starAnchor(x, y) {
      const st = star; let best = null, bd = 1e9; for (const k of st.hits) { const d2 = Math.min(Math.pow(x - st.sx[k] - st.dx[k], 2) + Math.pow(y - st.sy[k] - st.dy[k], 2), Math.pow(x - st.sx[k], 2) + Math.pow(y - st.sy[k], 2)); if (d2 < bd) { bd = d2; best = st.cons[st.con[k]]; } }
      if (bd > 46 * 46) { best = null; bd = 1e9; for (const c of st.cons) { if (!c.ok) continue; const d = Math.hypot(x - c.lx, y - c.ly) / Math.max(30, c.r / st.u * c.uc * c.m); if (d < bd) { bd = d; best = c; } } }
      if (!best || !best.ok || !(best.uc > 0)) return null; return { ci: best.i, ax: (x - best.lx - swX(best, 1)) / (best.m * best.uc), ay: (y - best.ly - swY(best, 1)) / (best.m * best.uc), x, y, t: S.t };
    }
    /* where that place is seen now, and how fast it moves as the sky turns (out = [x, y, jx, jy]) */
    function anchorNow(h, out) { const c = star.cons[h.ci]; if (!c || !c.ok) return false; out[0] = c.lx + h.ax * c.m * c.uc + swX(c, 1); out[1] = c.ly + h.ay * c.m * c.uc + swY(c, 1); out[2] = Math.max(0.4, c.jx + h.ax * c.uc * c.dmx); out[3] = Math.max(0.4, c.jy + h.ay * c.uc * c.dmy); return true; }
    const anc4 = [0, 0, 1, 1];
    /* a point on the wall between two stars: az, height and distance from the hub each run evenly from a to b; the
     * line bows a little to one side (arc: +1 up, -1 down, about a twentieth of its length), so that the lines of
     * one star part from each other like threads and do not lie on one another */
    function starMid(a, b, t, out, arc) { const P = star.P, oa = a * 3, ob = b * 3, ra = Math.hypot(P[oa], P[oa + 2]), za = Math.atan2(P[oa], P[oa + 2]), span = wrapA(Math.atan2(P[ob], P[ob + 2]) - za), az = za + span * t, R = ra + (Math.hypot(P[ob], P[ob + 2]) - ra) * t;
      out[0] = R * Math.sin(az); out[1] = P[oa + 1] + (P[ob + 1] - P[oa + 1]) * t + (arc || 0) * 0.05 * Math.min(2600, Math.hypot(STAR_R * span, P[ob + 1] - P[oa + 1])) * Math.sin(Math.PI * t); out[2] = R * Math.cos(az); return out; }
    /* that point as the eye sees it: at star a it stands at the depth of a's family, at star b at the depth of b's, and passes evenly from one to the other between them (so a thread always leaves its star and always arrives) */
    function lmid(a, b, t, arc, out) {
      if (!sproj(starMid(a, b, t, stc, arc), 0, out)) return false;
      const st = star, ca = st.cons[st.con[a]], cb = st.cons[st.con[b]], s = t * t * (3 - 2 * t), x = out[0], y = out[1]; let xa = x, ya = y, ma = 1, xb = x, yb = y, mb = 1;
      const k0 = out[2]; if (ca && ca.ok) { const fg = st.role[a] === 0, ly = fg ? 1 : layOf(a); if (fg) lpt(ca, out, 1); else lptD(ca, out, ly, ca.mS); xa = out[0] + swX(ca, ly) + ca.fx * (fg ? 1 : 0.62); ya = out[1] + swY(ca, ly) + ca.fy * (fg ? 1 : 0.62); ma = ca.m; out[0] = x; out[1] = y; out[2] = k0; }
      if (cb && cb.ok) { const fg = st.role[b] === 0, ly = fg ? 1 : layOf(b); if (fg) lpt(cb, out, 1); else lptD(cb, out, ly, cb.mS); xb = out[0] + swX(cb, ly) + cb.fx * (fg ? 1 : 0.62); yb = out[1] + swY(cb, ly) + cb.fy * (fg ? 1 : 0.62); mb = cb.m; }   // (a thread goes with its stars: carried by the pointer and floating with the family at each end)
      out[0] = xa + (xb - xa) * s; out[1] = ya + (yb - ya) * s; out[2] = k0 * (ma + (mb - ma) * s); return true;
    }
    /** A word as a line from star a to star b, along the wall of the ring: a thread. It is brightest (a0) at a and
     * falls away along its length to a1, which it keeps all the way to b: it always reaches its partner. */
    function starLine(a, b, col, a0, a1, w, arc, fade) {   // fade: the length, in units of the world, over which it falls from a0 toward a1
      const P = star.P, span = Math.abs(wrapA(Math.atan2(P[b * 3], P[b * 3 + 2]) - Math.atan2(P[a * 3], P[a * 3 + 2]))), L = Math.hypot(STAR_R * span, P[b * 3 + 1] - P[a * 3 + 1]), n = clamp(Math.ceil(span / 0.03) + 3, 4, 52); let ok0 = lmid(a, b, 0, arc, sp3), x0 = sp3[0], y0 = sp3[1], t0 = 0;
      for (let q = 1; q <= n; q += 1) { const t1 = Math.pow(q / n, 1.7), ok1 = lmid(a, b, t1, arc, sp4), x1 = sp4[0], y1 = sp4[1];   // (the pieces are short near the star, where the thread fades fastest)
        if (ok0 && ok1 && Math.max(x0, x1) > -60 && Math.min(x0, x1) < S.W + 60 && Math.max(y0, y1) > -60 && Math.min(y0, y1) < S.H + 60) { pushLine(x0, y0, x1, y1, 0, w, col, a1 + (a0 - a1) * Math.exp(-(t0 + t1) * 0.5 * L / (fade || 520)), 1); star.lines += 1; } ok0 = ok1; x0 = x1; y0 = y1; t0 = t1; }
    }
    /* Room on the screen, by rank. Whatever is written (a name, a star's character, a word) is entered here in one fixed
     * order: names, the touched star, the stars from the brightest down, the touched star's words in the order of the
     * file, his own words. A thing reads how much of its place is free of those ranked above it: 1 where it stands
     * clear, falling smoothly to 0 where it would lie on one of them. So what is written is a continuous function of
     * where the eye is; nothing is settled by who came first in a frame, and nothing flickers at a threshold. */
    const YG = { cell: 44, cols: 0, rows: 0, head: null, nx: new Int32Array(12000), it: new Int32Array(12000), nn: 0, x: new Float32Array(4000), y: new Float32Array(4000), hw: new Float32Array(4000), hh: new Float32Array(4000), a: new Float32Array(4000), f: new Float32Array(4000), seen: new Int32Array(4000), n: 0, q: 0 };   // (f: how far the pointer carries the thing, in wall-shifts, see swF; 0 = it stands still: the moon, the seals, the frame. Between two things carried differently the room is kept wider by that difference)
    function ygReset() { const cols = Math.ceil(S.W / YG.cell) + 3, rows = Math.ceil(S.H / YG.cell) + 3; if (cols !== YG.cols || rows !== YG.rows) { YG.cols = cols; YG.rows = rows; YG.head = new Int32Array(cols * rows); } YG.head.fill(-1); YG.nn = 0; YG.n = 0; }
    function ygAdd(x, y, hw, hh, a, f) {
      if (a < 0.02 || YG.n >= 4000) return; const id = YG.n; YG.n += 1; YG.x[id] = x; YG.y[id] = y; YG.hw[id] = hw; YG.hh[id] = hh; YG.a[id] = Math.min(1, a); YG.f[id] = f || 0; YG.seen[id] = -1;
      const c0 = clamp(Math.floor((x - hw * 1.25) / YG.cell) + 1, 0, YG.cols - 1), c1 = clamp(Math.floor((x + hw * 1.25) / YG.cell) + 1, 0, YG.cols - 1), r0 = clamp(Math.floor((y - hh * 1.25) / YG.cell) + 1, 0, YG.rows - 1), r1 = clamp(Math.floor((y + hh * 1.25) / YG.cell) + 1, 0, YG.rows - 1);
      for (let r = r0; r <= r1; r += 1) for (let c = c0; c <= c1; c += 1) { if (YG.nn >= 12000) return; const cell = r * YG.cols + c; YG.it[YG.nn] = id; YG.nx[YG.nn] = YG.head[cell]; YG.head[cell] = YG.nn; YG.nn += 1; }
    }
    function ygFree(x, y, hw, hh, f) {
      const ex = 2.4 * LENS.pX, ey = 2.4 * LENS.pY, f0 = f || 0, pX = LENS.pX, pY = LENS.pY, c0 = clamp(Math.floor((x - hw * 1.25 - ex) / YG.cell) + 1, 0, YG.cols - 1), c1 = clamp(Math.floor((x + hw * 1.25 + ex) / YG.cell) + 1, 0, YG.cols - 1), r0 = clamp(Math.floor((y - hh * 1.25 - ey) / YG.cell) + 1, 0, YG.rows - 1), r1 = clamp(Math.floor((y + hh * 1.25 + ey) / YG.cell) + 1, 0, YG.rows - 1); let free = 1; YG.q += 1;
      for (let r = r0; r <= r1; r += 1) for (let c = c0; c <= c1; c += 1) for (let e = YG.head[r * YG.cols + c]; e >= 0; e = YG.nx[e]) { const id = YG.it[e]; if (YG.seen[id] === YG.q) continue; YG.seen[id] = YG.q;
        const pd = Math.abs(f0 - YG.f[id]), nd = Math.max(Math.abs(x - YG.x[id]) / (hw + YG.hw[id] + pd * pX), Math.abs(y - YG.y[id]) / (hh + YG.hh[id] + pd * pY)); if (nd < 1.05) { free *= 1 - YG.a[id] * (1 - smooth(1.03, 1.05, nd)); if (free < 0.012) return 0; } }   // (all but a step from hidden to clear: a character or a word half under another reads as a smudge. What comes or goes still takes a quarter of a second over it: see fadeTo)
      return free;
    }
    /* how large a star's character is written where one unit of the band is `up` px; and the touched star's size */
    /* (star7) fld7: how large a family's small kanji (its field stars) are written, by Star Sky 6's own law. There they grew with the 0.3rd power of how far forward a family stood (its
     * plane: 2.0, 1.32, 0.62). A kanji here is as large as it is near, one to one, so the plane's share is taken out again: the -0.7th power of the plane (0.615 for the leading family, as
     * before; 0.75 for the two beside it; 1.4 on the wall). A family's plane does not change while a hand holds the sky, so under the fingers a small kanji still grows by exactly their
     * spread. (One number for every plane, 0.615, left the families beside the leading one a quarter smaller than Star Sky 6 wrote them and their small kanji were points: seen by the
     * critic on 27 November. 0.72 for all then wrote three times Star Sky 6's small kanji round the leading family and dimmed the learner's own word there.) */
    const fld7 = (m) => Math.pow(m > 0 ? m : planeM()[0], -0.7);
    const starSize = (k, up, m) => (star.role[k] === 0 ? 24 * star.rf[k] * (up / 34) : (5 + 4.2 * star.mag[k]) * (up / 26) * fld7(m) * (1 - 0.4 * star.rn[k] * star.rn[k])) /* (star7: a character is as large as it is near, one to one: twice as near, twice as large, so a pinch that spreads the fingers to twice their distance makes it twice as large. Star Sky 6's measure, kept at the resting distance: the leading family's two commonest about 48 px.) (up: px to one unit where the star is seen, the family's depth included; m: how far forward its family stands. A figure star is written as large as its family stands forward, and by its rank in the figure: the leading family's two commonest about 48 px at the resting distance, a family at the edge of the view a quarter of that. The field stars are points, the brightest and innermost of them small characters; they grow into characters as the eye comes nearer) */, starSel = (cs) => clamp(cs * 2.15, S.small ? 54 : 68, 116);
    /** The places of a touched star's words, decided once, at the touch, for the view that frames the star, in the order
     * of the file (the most telling words first). A word is written on its own line, just clear of it, where the line
     * leaves the family's ground; if that place is taken, at the nearest place along the line that is free of every
     * star's character, of the names, and of the words placed before it. A word of that one kanji alone stands round
     * the star. After the touch a word keeps its place on its line: it is never moved to make room. */
    /* NOT CALLED since builder 4 (2026-11-13): the touched star's words are now set round it on open arcs, see starLayout and starAnat below. Kept, like starBand, so the next builder can see what was there. */
    function starLayout0(k, E1, yaw) {
      const st = star, D = W.D, c = st.cons[st.con[k]], list = st.words[k] || [], lay = { k, up0: 26, cs0: 68, items: [], has: [false, false, false, false, false, false], open: 2 };
      const keep = [view.eye[0], view.eye[1], view.eye[2], view.fwd[0], view.fwd[1], view.fwd[2], view.right[0], view.right[1], view.right[2], view.up[0], view.up[1], view.up[2], S.Fz], sy = Math.sin(yaw), cy = Math.cos(yaw);
      view.eye[0] = E1[0]; view.eye[1] = E1[1]; view.eye[2] = E1[2]; view.fwd[0] = sy; view.fwd[1] = 0; view.fwd[2] = cy; view.right[0] = cy; view.right[1] = 0; view.right[2] = -sy; view.up[0] = 0; view.up[1] = 1; view.up[2] = 0; S.Fz = S.F;
      const box = [], hit = (x, y, hw, hh) => { for (let q = 0; q < box.length; q += 4) if (Math.abs(x - box[q]) < hw + box[q + 2] && Math.abs(y - box[q + 1]) < hh + box[q + 3]) return true; return false; };
      const top = S.small ? 104 : 92, bot = S.H - S.foot - (S.small ? 150 : 128), lft = 10, rgt = S.W - (S.small ? 52 : 76);
      if (sproj(st.P, k * 3, sp3)) { const x0 = sp3[0], y0 = sp3[1]; lay.up0 = st.u * sp3[2]; lay.cs0 = starSel(starSize(k, lay.up0)); const cs0 = lay.cs0; box.push(x0, y0, cs0 * 0.56, cs0 * 0.6);
        for (const k2 of st.order) { if (k2 === k || !sproj(st.P, k2 * 3, sp4)) continue; const x = sp4[0], y = sp4[1]; if (x < -30 || x > S.W + 30 || y < -30 || y > S.H + 30) continue; const cs = starSize(k2, st.u * sp4[2]); if (cs >= 11) box.push(x, y, cs * 0.54, cs * 0.58); else box.push(x, y, 3, 3); }
        for (const c2 of st.cons) if (sproj(c2.N, 0, sp4)) box.push(sp4[0], sp4[1] + 8, 20 + (c2.name ? wideOf(c2.name, 13, 0.5) / 2 : 0), 12);
        let lone = 0; const tx = new Float32Array(50), px = new Float32Array(50), py = new Float32Array(50), sl = new Float32Array(50);
        /* the layers, nearest first: 0 the kanji's own words (it alone, or with kana); 1 its commonest compounds (N5, N4); 2 N3; 3 N2; 4 N1; 5 the rest. Within a layer the order of the file. Every word once. */
        const seen = new Set(), pre = []; list.forEach((wi, rank) => { if (seen.has(wi)) return; seen.add(wi); let mate = -1; for (const k2 of D.words[wi][4]) if (k2 !== k && st.con[k2] >= 0) { mate = k2; break; } const lv = W.lvl[wi]; pre.push({ wi, rank, mate, layer: mate < 0 ? 0 : lv >= 4 ? 1 : lv === 3 ? 2 : lv === 2 ? 3 : lv === 1 ? 4 : 5 }); });
        pre.sort((p, q) => p.layer - q.layer || p.rank - q.rank);
        /* the steps in which they come: step 0, at the touch, is the first two layers, but never more than twelve words and never fewer than six (the next of the file's list are taken until there are six); then a step for each further layer */
        { let n0 = 0; for (const p of pre) { p.step = p.layer < 2 && n0 < 12 ? 0 : Math.max(1, p.layer - 1); if (!p.step) n0 += 1; } if (n0 < 6) for (const p of pre.slice().sort((a, b) => a.rank - b.rank)) { if (n0 >= 6) break; if (p.step) { p.step = 0; n0 += 1; } } for (const p of pre) lay.has[p.step] = true; lay.open = 1; }
        pre.forEach(({ wi, mate, layer, step: stp }) => { const tier = layer < 2 ? 2 : 0, size = [17.5, 17.5, 15, 13.5, 12.5, 11.5][layer], hw = W.len[wi] * size * 0.52 + 4, hh = size * 0.62 + 2;
          const it = { wi, mate, layer, step: stp, tier, arc: lay.items.length % 2 ? -1 : 1, wt: [1, 1, 0.84, 0.7, 0.58, 0.48][layer], size, hw, hh, t: 0.3, side: 1, dx: 0, dy: 0, placed: false, a: 0, la: 0 }; lay.items.push(it);
          if (mate < 0) {   // a word of this one kanji: round the star, the first place that is free
            for (let ring = 0; ring < 4 && !it.placed; ring += 1) for (let m = 0; m < 12 && !it.placed; m += 1) { const ang = -Math.PI / 2 + ((lone + m) % 12) * (Math.PI / 6), rr = cs0 * 0.6 + 8 + ring * (size * 1.5 + 4), ca = Math.cos(ang), sa = Math.sin(ang), cx = x0 + ca * (rr + hw * Math.abs(ca)), cy2 = y0 + sa * (rr + hh * Math.abs(sa));
              if (cx - hw < lft || cx + hw > rgt || cy2 - hh < top || cy2 + hh > bot || hit(cx, cy2, hw, hh)) continue; it.dx = cx - x0; it.dy = cy2 - y0; it.placed = true; box.push(cx, cy2, hw, hh); }
            if (!it.placed) { const ang = -Math.PI / 2 + lone * 2.39996, rr = cs0 * 0.6 + 8 + 4 * (size * 1.5 + 4); it.dx = Math.cos(ang) * (rr + hw); it.dy = Math.sin(ang) * rr; } lone += 1; return; }
          /* the line as it runs on the screen from the star, as far as it stays in view */
          let n = 0, sPref = -1; const N = 48; for (let q = 0; q <= N; q += 1) { const t = Math.pow(q / N, 2.2); starMid(k, mate, t, stc, it.arc); if (!sproj(stc, 0, sp4)) break; const x = sp4[0], y = sp4[1]; if (q > 0 && (x < lft - 40 || x > rgt + 40 || y < top - 40 || y > bot + 40)) break;
            tx[n] = t; px[n] = x; py[n] = y; sl[n] = n ? sl[n - 1] + Math.hypot(x - px[n - 1], y - py[n - 1]) : 0; if (sPref < 0 && Math.hypot(stc[0] - c.C[0], stc[1] - c.C[1], stc[2] - c.C[2]) > c.r * 1.04) sPref = sl[n]; n += 1; }
          if (n < 2) return; const sA = cs0 * 0.6 + 8, sB = sl[n - 1] - (tx[n - 1] >= 0.999 ? 16 : 0), step = size * 1.15 + 5; if (sPref < 0) sPref = (sA + sB) / 2; sPref = clamp(sPref + 6, sA, Math.max(sA, sB));
          const at = (s, out) => { let q = 1; while (q < n - 1 && sl[q] < s) q += 1; const f2 = clamp((s - sl[q - 1]) / Math.max(1e-3, sl[q] - sl[q - 1]), 0, 1), dx = px[q] - px[q - 1], dy = py[q] - py[q - 1], dl = Math.hypot(dx, dy) || 1; out.t = tx[q - 1] + (tx[q] - tx[q - 1]) * f2; out.x = px[q - 1] + dx * f2; out.y = py[q - 1] + dy * f2; out.ux = dx / dl; out.uy = dy / dl; return out; }, o = {};
          for (const off of [0, 1, 2, -1, 3, -2, 4, 5, -3, 6, 7, -4, 8]) { const s = sPref + off * step; if (s < sA || s > sB) continue; at(s, o);
            for (const side of (o.ux >= 0 ? [1, -1] : [-1, 1])) { const nx = o.uy * side, ny = -o.ux * side, off2 = hw * Math.abs(nx) + hh * Math.abs(ny) + 2, cx = o.x + nx * off2, cy2 = o.y + ny * off2;   // (first the upper side of the line)
              if (cx - hw < lft || cx + hw > rgt || cy2 - hh < top || cy2 + hh > bot || hit(cx, cy2, hw, hh)) continue; it.t = o.t; it.side = side; it.placed = true; box.push(cx, cy2, hw, hh); break; }
            if (it.placed) break; }
          if (!it.placed) { at(sPref, o); it.t = o.t; it.side = o.ux >= 0 ? 1 : -1; } });
      }
      view.eye[0] = keep[0]; view.eye[1] = keep[1]; view.eye[2] = keep[2]; view.fwd[0] = keep[3]; view.fwd[1] = keep[4]; view.fwd[2] = keep[5]; view.right[0] = keep[6]; view.right[1] = keep[7]; view.right[2] = keep[8]; view.up[0] = keep[9]; view.up[1] = keep[10]; view.up[2] = keep[11]; S.Fz = keep[12];
      return lay;
    }
    /* ------------------------------------------------------------ (builder 4, 2026-11-13) a touched star: its own words, set round it
     * What a touch must teach: this kanji, how it is read, what it means, and the words that hold it, commonest first (the order of the file's wordsOf).
     *   The kanji stands in the middle of the view, large, in the leader's warm gold. Directly under it one quiet line: its readings and its meaning.
     *   Its words stand round it on open arcs, in steps: the first touch shows the first 8 (all of them where there are 9 or fewer) at 25 px on the nearest arc; each further touch adds
     * at most 10 on the next arc out, a little smaller and a little quieter (20 px, 16 px, then 15 and 14: never smaller). A word that begins with the kanji stands to its right, one that
     * ends with it to its left (so 火事 火山 read outward from 火, and 花火 噴火 lead in to it); the others go to the side that holds fewer. The kanji is gold inside each word, the
     * word's reading stands small above it, and just past the word its partner kanji are written small: a fine gold line runs from the kanji to the word, on to the partner, and fades.
     * So a line always joins two kanji, and no line leaves the ring. A word of this one kanji stands nearest, above it, with no line.
     *   No word is ever dropped because its place is taken: it takes the next free place on its arc (the angles nearest the level first), then the next arc out. The places are decided
     * once, at the touch, for the view in which the star stands in the middle; they are offsets from the star, so the ring travels with it. hx, hy: how much sky the ring takes, step by
     * step: every other kanji inside it is a point of light (see drawStars).   Every place, word, reading and order is the file's; nothing is invented. */
    const AN = { size: [25, 20, 16, 15, 14], rd: [12, 10.5, 10, 10, 10], mate: [18, 17, 15, 14, 14], wt: [1, 0.9, 0.8, 0.74, 0.7], R: [172, 246, 312, 372, 430], lone: [-90, -52, -128, 128, 52] }, anAt = (a, s) => a[Math.min(s, a.length - 1)], anC = [1, 1, 1], anK = [1, 1, 1];
    const cutT = (s) => String(s || '').split(/[;；、(（]/)[0].trim(), spW = (sp, size) => sp.tw * size / sp.px;
    function starLayout(k, via, at) {
      const st = star, D = W.D, sm = S.small, kj = D.kanji[k], ch = kj[0], cs = sm ? 70 : 104, zs = sm ? 0.8 : 1, l0 = st.words[k] || [], list = via >= 0 && l0.indexOf(via) > 0 ? [via].concat(l0.filter((w) => w !== via)) : l0;
      const lay = { k, cs, items: [], open: 1, steps: 1, hx: [], hy: [], rdT: '', glT: '', ry: 0 };
      /* the room, as offsets from the star in the middle of the view: clear of the frame, the seals, the trail, and the sea of clouds (cream type on white cloud cannot be read) */
      const cx7 = at ? at[0] : S.px, cy7 = at ? at[1] : S.py, xa = (sm ? 8 : 34) - cx7, xb = S.W - (sm ? 50 : 84) - cx7, ya = (sm ? 104 : 92) - cy7, yb = Math.min(S.H - S.foot - (sm ? 96 : 70), S.py + 2 * S.F * Math.tan(0.1125) - 4) - cy7;
      const box = [0, 0, cs * 0.56 + 3, cs * 0.58 + 2], hit = (x, y, hw, hh) => { for (let q = 0; q < box.length; q += 4) if (Math.abs(x - box[q]) < hw + box[q + 2] && Math.abs(y - box[q + 1]) < hh + box[q + 3]) return true; return false; };
      { const kun = (kj[3] || []).slice(0, 2).map((r) => String(r).replace(/[.\-]/g, '')), on = (kj[2] || []).slice(0, 2), ks = kanjiSay(k), rd0 = kun.concat(on).filter((r, q, a) => r && a.indexOf(r) === q).join('・'), gl0 = opt.lang === 'ja' ? '' : cutT(kj[1]), lw = (rd, gl) => wideOf(rd, 14, 0.6) + (gl ? 16 + wideOf(gl, 14.5, 0.5) : 0);
        lay.rdT = ks ? ks.rd : rd0; lay.glT = opt.lang === 'ja' ? '' : ks ? ks.gl : gl0;   // (truth round) what the table says, see kanjiSay
        lay.ry = cs * 0.58 + 17; box.push(0, lay.ry, Math.max(lw(lay.rdT, lay.glT), lw(rd0, gl0)) / 2 + 8, 13); }   // (truth round: the room the line keeps clear of the words is never less than it was, so a ring is laid out as before wherever the true line is no wider; where it is wider, the words make room for it)
      /* (2026-11-24) WHAT IT IS MADE OF. Under the line of its readings a touched kanji names its parts as the data lists them (言 say ＋ 売 sell); the part that is its radical is written in
       * the figure's red, the same red as that part of the large character above it. A kanji with fewer than two listed parts says nothing. The words keep clear of this line as of the first. */
      { const cq = st.cons[st.con[k]], key = cq ? cq.key : '', ps = (kj[5] || []).map((p) => D.parts[p]).filter((p) => p && p[0] && p[0] !== ch).slice(0, 4);
        if (ps.length >= 2) { lay.pts = ps.map((p) => ({ ch: p[0], gl: opt.lang === 'ja' ? '' : cutT(p[2] || ''), rad: (VARIANT[p[0]] || p[0]) === key })); let w = (lay.pts.length - 1) * 30; for (const p of lay.pts) w += wideOf(p.ch, 15, 0.6) + (p.gl ? 6 + wideOf(p.gl, 13.5, 0.5) : 0); lay.py = lay.ry + 24; box.push(0, lay.py, w / 2 + 8, 12); } }
      const n0 = list.length <= 9 ? list.length : 8, sideN = [0, 0], rays = []; let maxStep = 0;
      const segBox = (x0, y0, x1, y1, cx, cy, hw, hh) => { let t0 = 0, t1 = 1; const dx = x1 - x0, dy = y1 - y0; for (const [p, q] of [[-dx, x0 - (cx - hw)], [dx, cx + hw - x0], [-dy, y0 - (cy - hh)], [dy, cy + hh - y0]]) { if (Math.abs(p) < 1e-9) { if (q < 0) return false; } else { const r = q / p; if (p < 0) { if (r > t1) return false; if (r > t0) t0 = r; } else { if (r < t0) return false; if (r < t1) t1 = r; } } } return true; };   // does the straight piece cross the box
      list.forEach((wi, r) => { const w = D.words[wi], text = cutT(w[0]) || String(w[0]), chars = Array.from(text), marks = [], mates = []; chars.forEach((c2, q) => { if (c2 === ch) marks.push(q); });
        for (const k2 of w[4]) if (k2 !== k && st.con[k2] >= 0 && mates.indexOf(k2) < 0) mates.push(k2);
        const stp = r < n0 ? 0 : 1 + Math.floor((r - n0) / 10), size = Math.max(18, anAt(AN.size, stp) * zs), rs = Math.max(10, anAt(AN.rd, stp) * zs), ms = Math.max(18, anAt(AN.mate, stp) * zs), rd0 = W.rdS[wi] /* (round 2: the reading that is shown, see readShown; it used to fall back to the stored reading of an inflected form, おとし over 落とす) */, rdT = rd0 && rd0 !== text ? rd0 : '', ww = wideOf(text, size, 0.6) * 1.03, rw = rdT ? wideOf(rdT, rs, 0.6) : 0, rowW = ww + (mates.length ? 7 + mates.length * (ms + 4) : 0);
        const it = { wi, step: stp, text, marks, mates, size, rs, ms, rdT, ww, rowW, ax: 0, ay: 0, d: 0, placed: false, la: 0, bx: 0, by: 0, bw: 0, bh: 0 }; lay.items.push(it); if (stp > maxStep) maxStep = stp;
        const top = size * 0.62 + (rdT ? rs * 1.2 : 0) + 1, bot = size * 0.64, bh = (top + bot) / 2 + 2, over = Math.max(0, rw - ww);
        /* mode 0: place it here if the place is free and no line would cross a word (this word's own line, from the kanji's rim to its near end, must clear every box placed before it, and its box must
         * clear every line drawn before it); 1: only say how many such crossings there would be (-1: the place is taken); 2: place it here whatever the crossings (a line then passes behind a word) */
        const put = (ax, ay, d, mode) => { const cx = d ? ax + d * rowW / 2 : ax, bw = (rowW + over) / 2 + 4, cy = ay + (bot - top) / 2; if (cx - bw < xa || cx + bw > xb || cy - bh < ya || cy + bh > yb || hit(cx, cy, bw, bh)) return -1;
          const hasLine = d && mates.length, th = Math.atan2(ay, ax), lx = cs * 0.6 * Math.cos(th), ly = cs * 0.6 * Math.sin(th); let cross = 0; if (hasLine) for (let q = 4; q < box.length; q += 4) if (segBox(lx, ly, ax, ay, box[q], box[q + 1], box[q + 2] + 6, box[q + 3] + 6)) { cross += 1; if (!mode) return -1; }
          for (let q = 0; q < rays.length; q += 4) if (segBox(rays[q], rays[q + 1], rays[q + 2], rays[q + 3], cx, cy, bw + 6, bh + 6)) { cross += 1; if (!mode) return -1; }
          if (mode === 1) return cross;
          it.ax = ax; it.ay = ay; it.d = d; it.placed = true; it.bx = cx; it.by = cy; it.bw = bw; it.bh = bh; box.push(cx, cy, bw, bh); if (hasLine) rays.push(lx, ly, ax - d * 3, ay); return cross; };
        if (!mates.length) { const R0 = cs * 0.58 + 7 + bot; for (let ring = 0; ring < 5 && !it.placed; ring += 1) for (const dg of AN.lone) { const a = dg * Math.PI / 180, R = R0 + ring * (top + bot + 7); if (put(R * Math.cos(a) * 2.25, R * Math.sin(a), 0, 0) >= 0) break; } }   // a word of this one kanji: nearest the star, above it first
        if (!it.placed) { const first = marks.length && marks[0] === 0, last = marks.length && marks[marks.length - 1] === chars.length - 1, d0 = mates.length && first && !last ? 1 : mates.length && last && !first ? -1 : sideN[0] <= sideN[1] ? 1 : -1;
          const Rb = anAt(AN.R, stp) * (sm ? 0.6 : 1) + Math.max(0, stp - AN.R.length + 1) * 56, pitch = top + bot + 7, amax = (sm ? 86 : 70) * Math.PI / 180;
          /* first, strictly: its own side, arc after arc outward, then the other side; no line crosses a word. That holds every kanji's first steps. A kanji with very many words has not the sky for it:
           * then a later word takes the nearest free place, on whichever side, where its line crosses the fewest words (it passes behind them), and never straight along another word's line */
          for (const dd of [d0, -d0]) { for (let ring = 0, nr = stp < 2 ? 9 : 4; ring < nr && !it.placed; ring += 1) { const R = Rb + ring * 44, da = Math.asin(Math.min(0.95, pitch / R)), off = (stp + ring) % 2 ? 0.5 : 0;
              for (let n = 0; n < 90 && !it.placed; n += 1) { const j = Math.floor(n / 2) * 0.5; if (!off && !j && n) continue; const a = (off + j) * da * (n % 2 ? 1 : -1); if (Math.abs(a) > amax) break; put(dd * R * Math.cos(a), R * Math.sin(a), dd, 0); } }   // (the angles nearest the level first, in half steps of a row)
            if (it.placed) break; }
          for (let ring = 0; ring < 20 && !it.placed; ring += 1) { const R = Rb + ring * 44, da = Math.asin(Math.min(0.95, pitch / R)), off = (stp + ring) % 2 ? 0.5 : 0; let best = null, bc = 1e9;
            for (const dd of [d0, -d0]) for (let n = 0; n < 90 && bc > 0; n += 1) { const j = Math.floor(n / 2) * 0.5; if (!off && !j && n) continue; const a = (off + j) * da * (n % 2 ? 1 : -1); if (Math.abs(a) > amax) break; const ax = dd * R * Math.cos(a), ay = R * Math.sin(a), c = put(ax, ay, dd, 1); if (c >= 0 && c < bc && !(c > 0 && Math.abs(a) < 0.12)) { bc = c; best = [ax, ay, dd]; } }
            if (best) put(best[0], best[1], best[2], 2); }
          if (it.placed) sideN[it.d > 0 ? 0 : 1] += 1; } });
      for (let s = 0; s <= maxStep; s += 1) { let hx = cs * 0.95, hy = cs * 0.95; for (const it of lay.items) if (it.placed && it.step <= s) { hx = Math.max(hx, Math.abs(it.bx) + it.bw + 24); hy = Math.max(hy, Math.abs(it.by) + it.bh + 20); } lay.hx.push(hx); lay.hy.push(hy); }
      lay.steps = maxStep + 1; return lay;
    }
    /** The touched star's ring (cur), or that of the star just let go while it leaves (not cur). labels 0: the fine lines (they lie under everything written); 1: the line under the kanji, the words,
     * their readings, their partner kanji. e: how far the star has come in (the eye's own clock, see starStep): the lines grow outward from the star between a third and five sixths of
     * the way, the words come in over the second half; so nothing is shown at a place meant for a view the eye has not reached. A further step comes in a quarter of a second after his touch. */
    function starAnat(k, lay, e, A, labels, cur) {
      const st = star, pal = S.pal, mk = pal.mark, tc = pal.text, tf = pal.textFar, d = S.dpr, fnow = S.frame; if (e < 0.01 || !lay || !(st.ss[k] > 0)) return;
      const X0 = st.sx[k] + st.dx[k], Y0 = st.sy[k] + st.dy[k], cs = lay.cs, sgT = Math.max(1, st.cs[k] / lay.cs), out7 = ringOut(st.cs[k], lay.cs), up7 = lay.cs * 0.58 * (sgT - 1), diveK = cur ? 1 - smooth(0.02, 0.5, (st.diveZ || 0) / DIVE_Z) : 1, gA = diveK * A * (1 - clamp(S.dim.x, 0, 1)) * (1 - smooth(0, 0.5, st.fzS)) * (cur ? 1 : e), lineIn = cur ? smooth(0.3, 0.86, e) : 1, wordIn = cur ? smooth(0.5, 0.97, e) : 1;   // (while the page of a character or a word is open over the sky, the ring leaves the sky to it)
      litCol[0] = lerp(tc[0], mk[0], 0.55); litCol[1] = lerp(tc[1], mk[1], 0.55); litCol[2] = lerp(tc[2], mk[2], 0.55); anC[0] = lerp(tc[0], tf[0], 0.3); anC[1] = lerp(tc[1], tf[1], 0.3); anC[2] = lerp(tc[2], tf[2], 0.3);
      if (labels && W.fonts && lay.rdT) heldLine(k, lay, X0, Y0 + lay.ry + up7, 0.96 * gA * wordIn);
      if (labels && W.fonts && lay.pts) heldParts(k, lay, X0, Y0 + lay.py + up7, 0.96 * gA * wordIn);
      if (cur && W.nightChart?.fanned?.lay === lay) { lay.hadFan = true; return; }   // (star7: the live word group is this ring, so its native words and hit boxes stand down)
      if (!cur && lay.hadFan) return;   // (a ring that had the live group gives way as it leaves, not drawn again behind it)
      for (let r = 0; r < lay.items.length; r += 1) { const it = lay.items[r]; if (!it.placed) continue; const wi = it.wi, away = !cur && !!st.wv && st.wv.wi === wi && !!st.wv.from;   // (star6: away: the word he has just opened from this ring is on its way to the middle; it is not written twice. Its reading, its line and its partner kanji fade with the ring)
        if (cur && !labels) it.la = fadeTo(it.la, it.step < lay.open ? 1 : 0, st.stepA);
        const al0 = gA * it.la; if (al0 < 0.012) continue; let al = al0; const held = cur && wi === st.why, own = W.front[wi] === 1, wt = anAt(AN.wt, it.step), rr7 = Math.hypot(it.ax, it.ay) || 1, dd = it.d, tb7 = S.toolsBox, row7 = dd ? (it.mates.length ? (it.rowW || it.ww) + 30 : it.ww) : it.ww / 2; let o7 = out7, ax = X0 + it.ax * (1 + o7 / rr7), ay = Y0 + it.ay * (1 + o7 / rr7);
        { const lim = (yy) => (tb7 && Math.abs(yy - tb7[1]) < tb7[3] + it.size ? tb7[0] - tb7[2] - 8 : S.W - 4), cx7 = Math.abs(it.ax) / rr7, over = dd >= 0 ? ax + row7 + 22 - lim(ay) : 26 + row7 - ax; if (over > 0 && o7 > 0 && cx7 > 0.2) { o7 = Math.max(0, o7 - over / cx7); ax = X0 + it.ax * (1 + o7 / rr7); ay = Y0 + it.ay * (1 + o7 / rr7); } }   // (the kanji has grown and pushed this word toward the frame: it gives way inward, at most as far as it was pushed)
        const wxe = dd ? ax + dd * it.ww / 2 : ax, right7 = tb7 && Math.abs(ay - tb7[1]) < tb7[3] + it.size ? tb7[0] - tb7[2] - 8 : S.W - 4, x0b = dd ? Math.min(ax, ax + dd * row7) : ax - row7, x1b = dd ? Math.max(ax, ax + dd * row7) : ax + row7, edge7 = smooth(0, 22, Math.min(x0b - 4, right7 - x1b, ay - it.size * 1.5 - 30, S.H - S.foot - ay - it.size)); if (edge7 < 0.02) continue; al *= edge7;   /* (star7: nor where it would be cut by the frame, or stand on the seals and their names) */
        if (!labels) { if (!it.mates.length || !dd) continue;   // its line: from the kanji to the word, under the word to its partner, and a little past, fading
          const th = Math.atan2(it.ay, it.ax), r0 = cs * 0.6 * sgT, x0 = X0 + r0 * Math.cos(th), y0 = Y0 + r0 * Math.sin(th), col = own ? mk : litCol, w = held ? 1.6 : 1.05, la = Math.min(1, (held ? 1 : 0.6 * wt) * al), len = Math.hypot(ax - x0, ay - y0), x1 = ax + dd * it.rowW, g1 = clamp(lineIn / 0.62, 0, 1), g2 = clamp((lineIn - 0.62) / 0.38, 0, 1);
          pushLine(x0, y0, ax, ay, Math.min(0.07 * len, 12) * dd * (it.ay < 0 ? 1 : -1), w, col, la, g1);   // (bowed a little toward the level, so it comes in to the word along the word's own line)
          if (g2 > 0) { pushLine(ax, ay, x1, ay, 0, w, col, la * 0.9, Math.min(1, g2 / 0.6)); if (g2 > 0.6) { const ta = la * 0.9 * (g2 - 0.6) / 0.4; for (let q = 0; q < 4; q += 1) pushLine(x1 + dd * q * 7, ay, x1 + dd * (q + 1) * 7, ay, 0, w, col, ta * (1 - (q + 0.5) / 4), 1); } }
          if (cur) for (const k2 of it.mates) st.pm[k2] = fnow; continue; }
        const size = it.size, la = al * wordIn; if (la < 0.02 || !W.fonts) continue; const wx = dd ? ax + dd * it.ww / 2 : ax, sp = spriteFor('an' + wi, it.text, 'w', size * d, it.marks, 720 - r, true); if (!sp) continue;
        const wa = Math.min(1, la * (held ? 1.15 : wt)); if (!away) pushKno(wx, ay, size, sp, null, la, 0, true); if (cur) { const hr = it.rdT ? it.rs * 1.25 : 0; inkUnder(wx, ay - hr / 2, it.ww, size * 1.2 + hr, size * 1.1, it.rdT ? anC : own ? mk : tc, it.rdT ? 0.84 * wa : wa); }   /* (star6) see inkUnder */
        if (!away) pushLabel(wx, ay, size, sp, 0, own ? mk : tc, wa, mk, it.marks.length ? 1 : 0, 0);
        if (it.rdT) { const sr = spriteFor('ar' + wi, it.rdT, 'w', it.rs * d, null, 560 - r, true); if (sr) pushLabel(wx, ay - size * 0.62 - it.rs * 0.6, it.rs, sr, 0, anC, 0.84 * wa, mk, 0, 0); }
        if (SA.done) for (let q = 0; q < it.mates.length; q += 1) { const k2 = it.mates[q], mx = ax + dd * (it.ww + 7 + q * (it.ms + 4) + it.ms / 2), my = ay + (size - it.ms) * 0.1; STC.u = (k2 % SA.cols) * SA.cell; STC.v = Math.floor(k2 / SA.cols) * SA.cell;
          pushKno(mx, my, it.ms, null, STC, la); pushLabel(mx, my, it.ms, null, 0, tc, 0.92 * la, mk, 0, 0, STC);   /* (round 2: it was written at 60%, 2.4 to 2.8 to 1 in every look, and it is something he touches) */ if (cur) st.pHits.push({ wi, k: k2, x: mx, y: my, w: it.ms + 4, h: it.ms * 1.3 }); }
        if (cur) st.wHits.push({ wi, k: it.mates.length ? it.mates[0] : -1, x: wx, y: ay - (it.rdT ? it.rs * 0.5 : 0), w: it.ww + 6, h: size * 1.3 + (it.rdT ? it.rs : 0) }); }
    }
    /* ------------------------------------------------------------ (star6) THE WORD'S OWN VIEW (his note 77, 2026-11-13)
     * One touch on a word (on a touched kanji's ring, floating in the sky, or beside another word in this view) opens that word in the middle of the screen, and it stays there. The eye does
     * not travel: the word itself comes from where it was touched to the middle in one eased movement (star.wv.a; half a second to nine tenths, by how far it has to come), and everything else steps back to points of light on the
     * same clock (star.selS, as for a touched kanji; while a word is open no kanji, no name and no stroke of a figure is written anywhere, so no line passes behind its writing). The moon
     * and the foot of the sky keep their light; only where the moon would stand under the writing does it step back, by the rule of a touched kanji.
     *   What is written (wordLayout decides it once, at the touch; wordDraw draws it each frame): the word, large, in the print face; its reading over it, by the one rule of readShown (round 2): composed from the
     * checked table (W.readIn) and set over each kanji where the table has a piece for every kanji, one reading across the whole word where it is read as a whole, and none where there is
     * nothing true to show; each of its kanji named beside the word with the reading it takes in this word and its own meaning, and under that name the other words the kanji makes,
     * in the file's order (the commonest first), the first five or six, each with its reading and its meaning; a fine line leads from the kanji in the word to that group. A row the file
     * hides is never opened and never listed. The word's meaning, its level, the line that says how it is made, a sentence and the door to the app's page are type outside the canvas
     * (sky-web.js, .wvcap), as the foot line and the trail are.
     *   The way he came: star.places holds the kanji he went to and the words he opened ({ w: the word, view: where the eye stood }). Escape, the trail and a touch on the empty sky step
     * back one place (starBack). A touch on the NAME of one of the word's kanji, beside the word, goes to that kanji (starGo: the one flight that is left); a touch on a neighbouring word opens that word.
     *   (round 2) The large word itself is no door, and neither is its reading or the type under it: a click there does nothing. A second click never closes the word: see wordHeld. */
    const HANC = /[㐀-鿿豈-﫿]/, hiraOf = (s) => String(s).replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60)), ease5 = (x) => { x = clamp(x, 0, 1); return x * x * x * (x * (6 * x - 15) + 10); };
    const WVG = [104, 104, 104, 92, 78, 66], wvC = [1, 1, 1], wvD = [1, 1, 1], wvL = [1, 1, 1];
    const trailOf = () => star.places.map((p) => (p.w != null ? { w: p.w } : p.k));   // the way he came, for the trail: a kanji is its number, a word is { w }
    /** (round 2) THE READING THAT IS SHOWN, by one rule, wherever a word's reading is written among the stars (over the open word, over a word on a ring or in a group, where a word
     * floats as its reading, in the foot line and under the pointer: W.rdS holds the whole reading, W.rdRead the cut over its kanji).
     *   1. Where the table (W.readIn) gives a piece for every kanji of the word, the reading is COMPOSED: each kanji takes the kana of its piece and the kana written in the word are
     *      themselves (落とす: お over 落, とす is itself: おとす; 下 in 下る is くだ). The stored reading is not asked: 57 of them are those of an inflected form (おとし) and the
     *      engine blanks them, and others are simply wrong (社会人 is stored as しゃかいにん). Where the two agree apart from the wave of an ending (～円, 来 らい～), the stored one
     *      stands as it is written.
     *   2. Where the table has no such pieces (a word read as a whole: 大人; a row with none: お腹), the stored reading is shown, unless the engine has blanked it. Then none.
     *   3. A composed reading was held against the checked cuts the lead keeps (design/data1/out/sky-furigana.json, by tools/readings_table.mjs, which prints both lists below). Where
     *      that file gives the word ANOTHER reading (下る: the table says くだる, the file さがる) nobody here decides who is right: NO reading is shown (RD_HOLD). Where it gives the
     *      same reading but does not cut it over the kanji as the table does (日本: にっぽん as one), the reading is shown across the whole word and no cut is claimed (RD_ACROSS).
     * kind 'split': per = [{ i: which character, text: the kana it takes }]; 'whole': read as a whole, one reading across the word under one fine line; 'plain': one reading across the
     * word, no cut claimed; 'none'. The lists are by the word as the file writes it, so they hold if the rows are numbered anew; tools/word_view_check.mjs holds all 7,692 against the table. */
    const RD_HOLD = new Set(''.split(' ').filter(Boolean)) /* (lead, 11-14) ruled: 下る くだる, 下す くだす, 反る そる, 戸口 とぐち, 世々 よよ: the table's reading is the reading of the written form; nothing is held */, RD_FIX = new Map([['阿礼', 'あれ'], ['何', 'なに']]) /* (lead, 11-14) 稗田阿礼 is ひえだのあれ; the stored あれい is wrong. (lead, 11-14 16:55) 何 is shown なに, the form a dictionary heads it with (なん is its sound before some words) */, RD_ACROSS = new Set('日本 天皇'.split(' ')), noWave = (t) => hiraOf(String(t).replace(/[～〜]/g, ''));
    function readShown(wi) {
      const got = W.rdRead && W.rdRead[wi]; if (got) return got;
      if (RD_FIX.has(W.D.words[wi][0])) { const fx = { kind: 'plain', whole: RD_FIX.get(W.D.words[wi][0]), per: [], fixed: true }; if (W.rdRead) W.rdRead[wi] = fx; return fx; }   // (fixed: the table's pieces do not give this reading, so its account of how the word is made is not printed either: see whyLine)
      const w = W.D.words[wi], text = cutT(w[0]) || String(w[0]), chars = Array.from(text), ri = W.readIn && W.readIn[wi], pcs = ri ? ri[1] || [] : [], stored = cutT(W.rd[wi] || ''), whole = !!ri && (ri[0] === 'word' || pcs.some((x) => x[2] === 'whole')); let out = null;
      if (ri && !whole && pcs.length) { const per = []; let q = 0, acc = '', prev = '', ok = true;
        for (let i = 0; i < chars.length && ok; i += 1) { const c = chars[i], rep = c === '々' && prev;
          if (HANC.test(c) || rep) { const x = pcs[q]; if (!x || !x[3] || (rep ? x[0] !== prev && x[0] !== c : x[0] !== c)) ok = false; else { per.push({ i, text: x[3] }); acc += x[3]; q += 1; if (!rep) prev = c; } }
          else if (/[ぁ-ゖァ-ヶー～〜]/.test(c)) acc += c; else ok = false; }
        if (ok && q === pcs.length && per.length) { const say = stored && noWave(stored) === noWave(acc) ? stored : acc; out = RD_HOLD.has(w[0]) ? { kind: 'none', whole: '', per: [], held: true } : RD_ACROSS.has(w[0]) ? { kind: 'plain', whole: say, per: [] } : { kind: 'split', whole: say, per }; } }
      if (!out) out = stored ? { kind: whole ? 'whole' : 'plain', whole: stored, per: [] } : { kind: 'none', whole: '', per: [] };
      if (W.rdRead) W.rdRead[wi] = out; return out;
    }
    W.readShown = readShown;
    /** (truth round, 2026-11-14) THE LINE OF A KANJI, by one table, wherever a kanji's readings or meaning are written (under a touched kanji, beside an open word, under the pointer, in the
     * foot line, to a screen reader, in the other orders): sky-stars.json kanjiLine.line[k] = [heard, listed, meaning] (tools/truth/kanjiline.mjs). rd: the readings its own words here
     * carry, most used first (where they carry none, the one listed reading); gl: its meaning ('' = none); gl1: the whole of today's meaning where the table keeps today's first clause (for
     * the places that printed the whole), else the table's. null where the file has no table: each place then prints what it printed before. */
    function kanjiSay(k) { const ln = W.kLine && W.kLine[k], kj = W.D.kanji[k]; if (!ln || !kj) return null; return { rd: ln[0] || ln[1] || '', gl: ln[2], gl1: ln[2] === cutT(kj[1]) ? kj[1] || '' : ln[2] }; }
    W.kanjiSay = kanjiSay;
    W.wordGloss = (wi, size, room) => wordGloss(wi, size, room); W.spW = (sp, size) => spW(sp, size); W.pushKno = (x, y, size, sp, a) => pushKno(x, y, size, sp, null, a, 0, true);   /* (20 Dec) for the page layer's word view: the same cut of a meaning, the same measure of type, the same ground under small type */
    /** How the open word is read, over which of its characters: a copy of readShown (wordLayout may give up the cut where the kana would be too small to read). */
    function wordRead(wi) { const r = readShown(wi); return { kind: r.kind, whole: r.whole, per: r.per }; }
    /* a meaning cut to the room it has: whole senses first, then the first sense cut short */
    function wordGloss(wi, size, room) {
      const g = String((W.glossFix && W.glossFix[wi]) || W.D.words[wi][2] || '').trim(); if (!g || wideOf(g, size, 0.5) <= room) return g;
      const parts = g.split(/\s*[,;]\s*/); let out = ''; for (const p of parts) { const t = out ? out + ', ' + p : p; if (wideOf(t, size, 0.5) > room) break; out = t; }
      if (out) return out; let t = parts[0]; while (t.length > 3 && wideOf(t + '…', size, 0.5) > room) t = t.slice(0, -1); return t + '…';
    }
    /** Where everything of an open word stands, in px of the view, decided once at the touch (and again if the window changes). */
    function wordLayout(wi) {
      const st = star, D = W.D, ja = opt.lang === 'ja', nar = S.W < 900, w = D.words[wi], text = cutT(w[0]) || String(w[0]), chars = Array.from(text), n = chars.length, cx = nar ? (S.W - 24) / 2 : S.px;
      const u = nar ? clamp(S.W / 620, 0.58, 1) : clamp(Math.min(S.W / 1728, (S.H - S.foot) / 1024), 0.66, 1.08);
      let G = WVG[Math.min(n, 6) - 1] * (n > 6 ? 6 / n : 1) * u; if (nar) G = Math.min(G, (S.W - 120) / (n * 1.03));
      const pitch = G * 1.03, ya = S.small ? 104 : 92, yb = Math.min(S.H - S.foot - (S.small ? 96 : 70), (st.seaY > 0 && st.seaY < S.H ? st.seaY : S.H) - 12), wy = nar ? ya + 30 * u + G * 0.62 : S.py - 58 * u;
      const lay = { wi, text, n, G, pitch, cx, wy, u, nar, own: W.front[wi] === 1, W: S.W, H: S.H, glyphs: [], groups: [], rd: null, rs: 0, rdY: 0, capY: wy + G * 0.6 + 12 * u, capW: Math.min(500 * u, nar ? S.W - 120 : S.W - 28), capS: nar ? 1 : clamp(u, 0.78, 1) };   // (capS: in a smaller window the type under the word is set smaller by the same measure, down to 78%)
      chars.forEach((ch, i) => { lay.glyphs.push({ ch, k: HANC.test(ch) && W.byKanji.has(ch) ? W.byKanji.get(ch) : -1, x: cx + (i - (n - 1) / 2) * pitch }); });
      /* its reading: over each kanji, as small as it must be for two neighbours not to touch; if that would be too small to read, one reading across the whole word */
      const rd = lay.rd = wordRead(wi), rs0 = clamp(G * 0.2, 13, 21); let rs = rs0;
      if (rd.kind === 'split') { let f = 1; for (let q = 0; q + 1 < rd.per.length; q += 1) { const a = rd.per[q], b = rd.per[q + 1], need = (a.text.length + b.text.length) * rs / 2, room = (b.i - a.i) * pitch - 6; if (need > room) f = Math.min(f, room / need); } rs *= f; if (rs < 11.5) { rd.kind = 'plain'; rs = rs0; } }
      lay.rs = rs; lay.rdY = wy - G * 0.58 - rs * 0.74;
      /* its kanji, each once, in the order they stand in the word; where each one's group stands: beside the word on the left and on the right, and above those for a third and a fourth */
      const U = []; lay.glyphs.forEach((g, i) => { if (g.k < 0) return; const e = U.find((x) => x.k === g.k); if (e) e.last = i; else U.push({ k: g.k, ch: g.ch, first: i, last: i }); });
      const nu = U.length, slot = new Array(nu).fill('');
      if (nar) { for (let q = 0; q < Math.min(nu, 3); q += 1) slot[q] = 'N'; }
      else if (nu === 1) slot[0] = U[0].first === 0 && U[0].last < n - 1 ? 'L' : 'R';
      else if (nu >= 2) { slot[0] = 'L'; slot[nu - 1] = 'R'; if (nu >= 3) slot[1] = 'UL'; if (nu >= 4) slot[nu - 2] = 'UR'; }
      const hs = nar ? 30 : 40 * u, hts = lay.hts = nar ? 12 : 14 * u, xr = cx + Math.max(n * pitch / 2 + 136 * u, 286 * u), xl = 2 * cx - xr, xa = S.small ? 10 : 36, xb = S.W - (S.small ? 52 : 86), top = rd.kind === 'none' ? wy - G * 0.56 - 4 : lay.rdY - rs * 0.8 - 5, hyU = Math.max(ya + 26 * u, wy - 290 * u);
      if (nu === 3 && !nar && LENS.mr > 0 && LENS.mk > 0.5) { const hitM = (x0, x1) => LENS.mx + LENS.mr + 14 > x0 && LENS.mx - LENS.mr - 14 < x1 && LENS.my + LENS.mr + 14 > hyU - 30 && LENS.my - LENS.mr - 14 < wy - 44 * u; if (hitM(xl - 330 * u, xl) && !hitM(xr, xr + 330 * u)) slot[1] = 'UR'; }   // (the group above stands on the side where the moon is not)
      const nN = Math.min(nu, 3), colW = (xb - 12) / Math.max(1, nN); let qN = 0;   // (a narrow view, a phone held upright: the groups stand side by side under the type that is under the word, clear of the seals)
      U.forEach((x, q) => { const sl = slot[q]; if (!sl) return; const kj = D.kanji[x.k], up = sl[0] === 'U', right = sl === 'R' || sl === 'UR' || sl === 'N', all = (st.words[x.k] || []).filter((o) => o !== wi);
        const rdT = rd.kind === 'split' ? rd.per.filter((p) => chars[p.i] === x.ch).map((p) => p.text).filter((t, i2, a) => a.indexOf(t) === i2).join('・') : '', glT = ja ? '' : kanjiSay(x.k) ? kanjiSay(x.k).gl : cutT(kj[1]);   // (truth round: the kanji's meaning as its line says it, see kanjiSay)
        let edge = sl === 'N' ? 12 + colW * qN + 4 : right ? xr : xl; if (up && LENS.mr > 0) { const m = LENS.mr + 20, hitM = (x0, x1) => LENS.mx + m > x0 && LENS.mx - m < x1 && LENS.my + m > hyU - hs * 0.6 && LENS.my - m < wy - hs * 0.6, e2 = right ? LENS.mx + m + 6 : LENS.mx - m - 6; if (hitM(right ? edge : edge - 300 * u, right ? edge + 300 * u : edge) && (right ? e2 > edge && e2 + 250 * u < xb : e2 < edge && e2 - 250 * u > xa)) edge = e2; }   // (a group above that would stand on the moon stands beyond it, where there is room: the moon keeps its light)
        const hy = sl === 'N' ? 0 : up ? hyU : wy, ws = sl === 'N' ? 15 : (up ? 19 : 21) * u, rsz = sl === 'N' ? 10 : Math.max(10, (up ? 10.5 : 11.5) * u), rp = sl === 'N' ? 34 : Math.max((up ? 36 : 42) * u, ws + rsz + 6), y0 = hy + (sl === 'N' ? 46 : Math.max((up ? 54 : 61) * u, hs * 0.62 + rsz + ws * 0.62 + 5)), /* (in a small window a reading keeps its 10 px, so the rows keep the room for it) */ maxN = sl === 'N' ? 3 : up ? 5 : nu >= 3 ? 5 : 6, yEnd = sl === 'N' ? 1e9 : up ? wy - hs * 0.6 - (all.length > maxN ? 50 : 24) * u : yb - (all.length > maxN ? 30 : 2) * u, gs = 13.5 * u;   // (a group above ends clear of the name of the group under it; the note of how many more there are has its room too)
        const g = { k: x.k, ch: x.ch, slot: sl, right, up, edge, hx: right ? edge + hs / 2 : edge - hs / 2, hy, hs, rdT, glT, rows: [], more: 0, none: !all.length, line: null, wEst: hs + 9 + Math.max(rdT ? wideOf(rdT, hts, 1) : 0, glT ? wideOf(glT, hts + 0.5, 0.5) : 0), y1: y0 };
        for (let r = 0; r < all.length && g.rows.length < maxN; r += 1) { const y = y0 + g.rows.length * rp; if (y + ws * 0.7 > yEnd) break; const o = all[r], t = cutT(D.words[o][0]) || String(D.words[o][0]), marks = []; Array.from(t).forEach((c2, q2) => { if (c2 === x.ch) marks.push(q2); });
          const r0 = W.rdS[o], ww = wideOf(t, ws, 0.6) * 1.03, room = sl === 'N' ? 0 : Math.min(250 * u, right ? xb - (edge + 2 + ww + 12 * u) : edge - 2 - ww - 12 * u - xa), gl = ja || room < 40 ? '' : wordGloss(o, gs, room);
          g.rows.push({ wi: o, text: t, marks, rdT: r0 && r0 !== t ? r0 : '', gl, y, size: ws, rs: rsz, gs }); g.wEst = Math.max(g.wEst, ww + (gl ? 12 * u + wideOf(gl, gs, 0.5) : 0) + 4); g.y1 = y + ws * 0.7; }
        g.more = all.length - g.rows.length; if (g.none || g.more > 0) g.y1 += (g.rows.length ? 30 : 6) * u;
        /* the line from the kanji in the word to its group, one stroke: level from the side of the word where the kanji stands at that end, or up and over where it does not (it leaves above the reading);
         * to a group above, straight up and across. It comes to the name of the kanji and runs on down beside the words under that name, as their margin */
        if (sl !== 'N') { const gi = right ? x.last : x.first, gx = lay.glyphs[gi].x, xe = right ? edge - 9 : edge + 9, yT = g.rows.length || g.more > 0 ? g.y1 + 3 : hy, R = 13 * u;
          g.line = up ? wordRoute([gx, top, gx, hy, xe, hy, xe, yT], R) : (right ? gi === n - 1 : gi === 0) ? wordRoute([gx + (right ? 1 : -1) * (G * 0.53 + 13 * u), wy, xe, wy, xe, yT], R) : wordRoute([gx, top, gx, top - 30 * u, xe, top - 30 * u, xe, Math.max(yT, hy - hs * 0.5)], R); }
        if (sl === 'N') qN += 1; lay.groups.push(g); });
      return lay;
    }
    /* a line through the given places with every corner rounded (R), as a row of points; and that line drawn on from its start, by its length */
    function wordRoute(w, R) { const out = [w[0], w[1]], n = w.length / 2; let px = w[0], py = w[1];
      for (let i = 1; i < n; i += 1) { const x = w[i * 2], y = w[i * 2 + 1], dx = x - px, dy = y - py, l = Math.hypot(dx, dy); if (l < 0.5) continue; if (i === n - 1) { out.push(x, y); break; }
        const ex = w[i * 2 + 2] - x, ey = w[i * 2 + 3] - y, l2 = Math.hypot(ex, ey); if (l2 < 0.5) { out.push(x, y); px = x; py = y; continue; }
        const r = Math.min(R, l / 2, l2 / 2), ax = x - dx / l * r, ay = y - dy / l * r, bx = x + ex / l2 * r, by = y + ey / l2 * r; out.push(ax, ay);
        for (let q = 1; q <= 7; q += 1) { const t = q / 7, mt = 1 - t; out.push(mt * mt * ax + 2 * mt * t * x + t * t * bx, mt * mt * ay + 2 * mt * t * y + t * t * by); } px = bx; py = by; }
      return out; }
    function wordCurve(P, oy, w, col, a, prog) { if (a < 0.012 || prog <= 0.002 || P.length < 4) return; let L = 0; for (let q = 2; q < P.length; q += 2) L += Math.hypot(P[q] - P[q - 2], P[q + 1] - P[q - 1]); let left = L * Math.min(1, prog);
      for (let q = 2; q < P.length && left > 0.01; q += 2) { const x0 = P[q - 2], y0 = P[q - 1], l = Math.hypot(P[q] - x0, P[q + 1] - y0), k = l > left ? left / l : 1; pushLine(x0, y0 + oy, x0 + (P[q] - x0) * k, y0 + (P[q + 1] - y0) * k + oy, 0, w, col, a, 1); left -= l; } }
    /** The open word (cur), or the one that was open before it while it leaves (not cur). labels 0: its fine lines; 1: everything written. */
    function wordDraw(v, A, labels, cur) {
      const st = star, pal = S.pal, tc = pal.text, tf = pal.textFar, mk = pal.mark, d = S.dpr, ja = opt.lang === 'ja'; if (!v || v.a < 0.004 || !W.fonts) return;
      if (cur && (v.lay.W !== S.W || v.lay.H !== S.H)) { v.lay = wordLayout(v.wi); v.cap = null; }   // (the window has changed: it is laid out again)
      const lay = v.lay, u = lay.u, G = lay.G, wy = lay.wy, n = lay.n, far = 1 - smooth(0, 0.5, st.fzS), gA = A * far * (cur ? 1 : v.a), e = cur ? ease5(v.a) : 1, partIn = cur ? smooth(0.42, 0.96, v.a) : 1, lineIn = cur ? smooth(0.62, 1, v.a) : 1 /* (a line is drawn on only when the word has all but arrived: none is ever drawn where the word is still passing) */, hov = cur && W.hoverKey ? W.hoverKey : '';
      const capH = v.cap ? v.cap.h : 150 * u, oy = lay.nar ? lay.capY + capH + 26 * u : 0, pa = gA * partIn;
      wvL[0] = lerp(tc[0], mk[0], 0.55); wvL[1] = lerp(tc[1], mk[1], 0.55); wvL[2] = lerp(tc[2], mk[2], 0.55); wvD[0] = lerp(tc[0], tf[0], 0.3); wvD[1] = lerp(tc[1], tf[1], 0.3); wvD[2] = lerp(tc[2], tf[2], 0.3);
      if (!labels) { const la = 0.56 * gA;
        for (const g of lay.groups) { if (g.line) wordCurve(g.line, oy, 1.0, wvL, la, lineIn);
          if (cur && hov === 'vk:' + g.k && g.nameW > 0) { const sg2 = g.right ? 1 : -1, y = g.hy + oy + g.hs * 0.62 + 3; pushLine(g.edge - sg2 * 2, y, g.edge + sg2 * (g.nameW + 2), y, 0, 1.4, mk, 0.95 * gA * partIn, 1); } }   // (round 2) under the pointer a kanji's name is seen to be a door: it turns to the look's full mark colour and is underlined (the note under the pointer says "go to 沸": sky-web.js setTip)
        if (lay.rd.kind === 'whole') { const x0 = lay.glyphs[0].x - G * 0.44, x1 = lay.glyphs[n - 1].x + G * 0.44, y = wy - G * 0.56 - 3, a = 0.5 * la * partIn; pushLine(x0, y, x1, y, 0, 0.9, wvD, a, 1); pushLine(x0, y, x0, y + 6, 0, 0.9, wvD, a, 1); pushLine(x1, y, x1, y + 6, 0, 0.9, wvD, a, 1); }   // (read as a whole: one reading, held over the whole word by one fine line)
        return; }
      if (cur) st.vHits.length = 0;
      /* the word: it comes from where it was touched and grows to its size */
      const from = cur && e < 1 ? v.from : null, wa = Math.min(1, gA * (cur && !v.from ? smooth(0, 0.6, v.a) : 1));
      for (let i = 0; i < n; i += 1) { const g = lay.glyphs[i], sp = spriteFor('wg' + g.ch, g.ch, 'w', Math.min(G * d, 226), null, 2500, 2); if (!sp) continue; let X = g.x, Y = wy, sz = G;
        if (from) { X = lerp(from.x + (i - (n - 1) / 2) * from.size, X, e); Y = lerp(from.y, Y, e); sz = lerp(from.size, G, e); }
        const hot = g.k >= 0 && hov === 'vk:' + g.k, kc = lay.own || hot ? 1 : g.k >= 0 ? 0.62 : 0; wvC[0] = lerp(tc[0], mk[0], kc); wvC[1] = lerp(tc[1], mk[1], kc); wvC[2] = lerp(tc[2], mk[2], kc);
        pushKno(X, Y, sz, sp, null, wa); if (sz >= 15) pushLabel(X, Y + sz * 0.015, sz * 1.035, sp, 0, pal.c[0], 0.66 * wa * smooth(15, 24, sz), mk, 0, 3.0); pushLabel(X, Y, sz, sp, 0, wvC, wa, mk, 0, 0);
      }   /* (round 2) the large word is NO DOOR: a click on one of its kanji used to fly to that kanji, which for him was "it jumps way over to the second kanji" once more. The way to a kanji is its own
           * name beside the word (below): the kanji, its reading in this word, its meaning. The large glyph only lights with its name while the pointer is over that name, so the two are seen to be one kanji. */
      /* its reading */
      if (pa > 0.02 || cur) { const ra = 0.95 * pa, rs = lay.rs;
        if (lay.rd.kind === 'split') { inkUnder(lay.cx, lay.rdY, n * lay.pitch, rs * 1.3, rs * 1.2, wvD, ra); for (const p of lay.rd.per) { const sr = spriteFor('wvr' + v.wi + '.' + p.i, p.text, 'w', rs * d, null, 700, true); if (sr && ra > 0.02) { const x = lay.glyphs[p.i].x; pushKno(x, lay.rdY, rs, sr, null, ra, 0, true); pushLabel(x, lay.rdY, rs, sr, 0, wvD, ra, mk, 0, 0); } } }
        else if (lay.rd.whole) { const sr = spriteFor('wvr' + v.wi, lay.rd.whole, 'w', rs * d, null, 700, true); if (sr && ra > 0.02) { inkUnder(lay.cx, lay.rdY, spW(sr, rs), rs * 1.3, rs * 1.2, wvD, ra); pushKno(lay.cx, lay.rdY, rs, sr, null, ra, 0, true); pushLabel(lay.cx, lay.rdY, rs, sr, 0, wvD, ra, mk, 0, 0); } } }
      /* the ground under the type that stands outside the canvas (its box is measured there: v.cap) */
      if (v.cap && pa > 0.02) inkUnder(lay.cx, lay.capY + v.cap.h / 2, v.cap.w, v.cap.h, 22 * u, tc, pa);
      /* its kanji, each with its name and the other words it makes */
      if (lay.nar && W.nightChart?.forked === v) v.hadInlay = true;
      if (!(lay.nar && (W.nightChart?.forked === v || (!cur && v.hadInlay)))) for (const g of lay.groups) { const right = g.right, sgn = right ? 1 : -1, hy = g.hy + oy, hs = g.hs, hotK = hov === 'vk:' + g.k;
        const sh = spriteFor('wg' + g.ch, g.ch, 'w', Math.min(G * d, 226), null, 2500, 2), ht = lay.hts, sr = g.rdT ? spriteFor('wvh' + v.wi + '.' + g.k, g.rdT, 'w', ht * d, null, 690, true) : null, sg = g.glT ? spriteFor('anG' + g.k, g.glT, 'e', (ht + 0.5) * d, null, 689, true) : null;
        if (pa > 0.02) inkUnder(g.edge + sgn * g.wEst / 2, (hy - hs * 0.6 + g.y1 + oy) / 2, g.wEst, g.y1 + oy - hy + hs * 0.6, 20 * u, wvD, pa);
        if (sh && pa > 0.02) { wvC[0] = lerp(tc[0], mk[0], hotK ? 1 : 0.62); wvC[1] = lerp(tc[1], mk[1], hotK ? 1 : 0.62); wvC[2] = lerp(tc[2], mk[2], hotK ? 1 : 0.62); pushKno(g.hx, hy, hs, sh, null, pa); pushLabel(g.hx, hy + hs * 0.015, hs * 1.035, sh, 0, pal.c[0], 0.66 * pa, mk, 0, 3.0); pushLabel(g.hx, hy, hs, sh, 0, wvC, pa, mk, 0, 0); }
        let tw = 0; { const x0 = g.edge + sgn * (hs + 9 * u), both = sr && sg, w1 = sr ? spW(sr, ht) : 0, w2 = sg ? spW(sg, ht + 0.5) : 0, dy = ht * 0.68; tw = Math.max(w1, w2);
          if (sr && pa > 0.02) { const x = x0 + sgn * w1 / 2, y = hy - (both ? dy : 0); pushKno(x, y, ht, sr, null, pa, 0, true); pushLabel(x, y, ht, sr, 0, hotK ? tc : wvD, 0.96 * pa, mk, 0, 0); }
          if (sg && pa > 0.02) { const x = x0 + sgn * w2 / 2, y = hy + (both ? dy : 0) + 0.5; pushKno(x, y, ht + 0.5, sg, null, pa, 0, true); pushLabel(x, y, ht + 0.5, sg, 0, tc, 0.94 * pa, mk, 0, 0); } }
        g.nameW = hs + (tw ? 9 * u + tw : 0); if (cur && st.con[g.k] >= 0) { const w = g.nameW + 8; st.vHits.push({ t: 'vk', i: g.k, x: g.edge + sgn * (w / 2 - 4), y: hy, w, h: hs * 1.24, name: 1 }); }   // (the kanji's name beside the word: the one way from an open word to that kanji)
        for (let r = 0; r < g.rows.length; r += 1) { const it = g.rows[r], y = it.y + oy, sp = spriteFor('an' + it.wi, it.text, 'w', it.size * d, it.marks, 660 - r, true), sr2 = it.rdT ? spriteFor('ar' + it.wi, it.rdT, 'w', it.rs * d, null, 540 - r, true) : null, sg2 = it.gl ? spriteFor('wvg' + it.wi + ':' + it.gl.length, it.gl, 'e', it.gs * d, null, 520 - r, true) : null; if (!sp) continue;
          const away = !cur && !!st.wv && st.wv.wi === it.wi && !!st.wv.from;   // (the word he has just opened from here is on its way to the middle: it is not written twice; its reading and its meaning fade with the rest)
          const ww = spW(sp, it.size), wx = g.edge + sgn * (2 + ww / 2), hot = hov === 'vw:' + it.wi, own = W.front[it.wi] === 1, al = Math.min(1, pa * (hot ? 1 : 0.96)), gw = sg2 ? spW(sg2, it.gs) : 0;
          if (al > 0.02) { if (!away) { pushKno(wx, y, it.size, sp, null, al, 0, true); pushLabel(wx, y, it.size, sp, 0, own || hot ? mk : tc, al, mk, it.marks.length ? 1 : 0, 0); }
            if (sr2) pushLabel(wx, y - it.size * 0.62 - it.rs * 0.6, it.rs, sr2, 0, wvD, 0.92 * al, mk, 0, 0);
            if (sg2) pushLabel(g.edge + sgn * (2 + ww + 12 * u + gw / 2), y + 1, it.gs, sg2, 0, hot ? tc : wvD, 0.92 * al, mk, 0, 0); }
          if (cur) { const w = ww + (gw ? 12 * u + gw : 0) + 12, top = it.size * 0.7 + (it.rdT ? it.rs * 1.1 : 0); st.vHits.push({ t: 'vw', i: it.wi, letter: g.k, x: g.edge + sgn * (w / 2 - 4), y: y - (top - it.size * 0.7) / 2, w, h: top + it.size * 0.7 + 2, wx, wy: y, ws: it.size }); } }
        if ((g.none || g.more > 0) && pa > 0.02) { const t = g.none ? (ja ? 'この空に、ほかの言葉はない' : 'no other word in this sky') : ja ? 'ほか ' + g.more + '語　·　' + g.ch + ' へ' : g.more + ' more　·　go to ' + g.ch, sz = 13 * u, sn = spriteFor('wvn' + g.k + ':' + (g.none ? 'x' : g.more), t, ja ? 'w' : 'e', sz * d, null, 500, true), y = g.y1 + oy - 8 * u;
          if (sn) { const w = spW(sn, sz), x = g.edge + sgn * (2 + w / 2); pushLabel(x, y, sz, sn, 0, hotK && !g.none ? tc : wvD, 0.97 * pa, mk, 0, 0); if (cur && !g.none && st.con[g.k] >= 0) st.vHits.push({ t: 'vk', i: g.k, x, y, w: w + 10, h: sz * 1.7, more: 1 }); } } }
      /* the word itself and its type outside the canvas are no door: a touch there does nothing (the app's page is opened by its own small door) */
      if (cur) { st.vHits.push({ t: 'vv', i: v.wi, x: lay.cx, y: (lay.rdY - lay.rs + wy + G * 0.56) / 2, w: n * lay.pitch + 24, h: wy + G * 0.56 - lay.rdY + lay.rs + 8 }); if (v.cap) st.vHits.push({ t: 'vv', i: v.wi, x: lay.cx, y: lay.capY + v.cap.h / 2, w: Math.max(v.cap.w, lay.capW || 0, 120) + 20, h: v.cap.h + 12 }); }   /* (lead, 11-14) the dead box under the word is as wide as the column its type is set in, so a click just beside a short block does not close the word */
    }
    /* does the moon stand under the open word's writing (then the moon steps back, as for a touched kanji) */
    function wordOnMoon(v) { const lay = v.lay, r = LENS.mr + 8, mx = LENS.mx, my = LENS.my, hit = (x0, y0, x1, y1) => mx + r > x0 && mx - r < x1 && my + r > y0 && my - r < y1, oy = lay.nar ? lay.capY + (v.cap ? v.cap.h : 150 * lay.u) + 26 * lay.u : 0, hw = lay.n * lay.pitch / 2;
      if (hit(lay.cx - hw, lay.rdY - lay.rs, lay.cx + hw, lay.wy + lay.G * 0.56)) return true; if (v.cap && hit(lay.cx - v.cap.w / 2, lay.capY, lay.cx + v.cap.w / 2, lay.capY + v.cap.h)) return true;
      for (const g of lay.groups) { const x0 = g.right ? g.edge : g.edge - g.wEst; if (hit(x0, g.hy + oy - g.hs * 0.6, x0 + g.wEst, g.y1 + oy)) return true; } return false; }
    /** Open a word. o.from: where it was touched ({ x, y, size }); o.back: a step back to that place of the way he came (the eye returns to where it stood there). */
    function wordOpen(wi, o) { o = o && typeof o === 'object' ? o : {}; const st = star;
      if (!st.ok || !(wi >= 0) || wi >= W.n || st.hid.has(wi)) return false; if (st.wv && st.wv.wi === wi && (o.back == null || o.back === st.places.length - 1)) return true;
      if (W.web && W.web.isOpen()) W.web.close(); if (W.lens !== 'star') setLens('star'); if (tgt.ov > 0.5) setOver(false); if (!st.home) starHome();
      const goal = eyeGoal(), sel0 = st.sel; let from = o.from || null;
      if (!from && sel0 >= 0 && st.lay) { const h = st.wHits.find((z) => z.wi === wi), it = st.lay.items.find((q) => q.wi === wi); if (h && it) from = { x: h.x, y: h.y + (it.rdT ? it.rs * 0.5 : 0), size: it.size }; }
      if (!from && st.wv) { const h = st.vHits.find((z) => z.t === 'vw' && z.i === wi); if (h) from = { x: h.wx, y: h.wy, size: h.ws }; }
      if (!from) { const h = st.fHits.find((z) => z.wi === wi); if (h) from = { x: h.x, y: h.y, size: h.h / 1.3 }; }
      if (!st.places.length) st.rest = goal; else { const pl0 = st.places[st.places.length - 1]; if (pl0.w == null && pl0.k === sel0) { pl0.open = st.lay ? st.lay.open : 1; pl0.why = st.why; pl0.view = goal; } else if (pl0.w != null && st.wv && pl0.w === st.wv.wi) pl0.view = goal; }   // remembered, as starGo remembers it: where the eye stood before the first touch, and at each place what was open there
      let at = o.back != null ? o.back : st.places.findIndex((p) => p.w === wi), pl;
      if (at >= 0 && st.places[at] && st.places[at].w === wi) { st.places.length = at + 1; pl = st.places[at]; if (o.back == null) pl.view = goal; }
      else { pl = { w: wi, view: goal }; st.places.push(pl); if (st.places.length > 7) st.places.shift(); }
      if (o.back == null) pl.letter = Number.isInteger(o.letter) ? o.letter : -1;
      st.trail = trailOf(); river.sel = -1; st.con1 = -1; st.thread = null;
      starDrop();   // (the kanji he came from is let go, and a word that was open leaves: each fades, neither is cut off)
      st.dim0 = st.selS.x; const v = st.wv = { wi, letter: pl.letter, lay: wordLayout(wi), a: S.reduced ? 1 : 0, from: S.reduced ? null : from, cap: null, fly: false, T: 0.45, t0: performance.now(), tap: null };   // (round 2: t0, when it opened; tap, where the click that opened it landed: see wordHeld)
      if (v.from) v.T = clamp(0.4 + Math.hypot(v.from.x - v.lay.cx, v.from.y - v.lay.wy) / 1100, 0.45, 0.9);   // (how long its one movement takes: under half a second from near by, up to nine tenths from the far side of the view, so it never crosses the view faster than about 1,400 px a second)
      if (o.back != null) { const vw = pl.view; v.fly = true; v.from = null; starFlyTo(vw.E, vw.a, vw.p, vw.lf, vw.fz || 0, { tr: true, touch: true, arc: true }); if (!st.fly) v.fly = false; }   // (a step back: the eye returns to where it stood when this word was open; from there it has not moved, so nothing travels)
      else if (st.fzTo > 0.5) starFar(false);
      if (W.onStar) W.onStar(); if (W.onWordView) W.onWordView(wi); return true;
    }
    /* the open word leaves: it fades where it stands (it is not cut off) */
    function wordShut() { const st = star, v = st.wv; if (!v) return; if (v.inside) v.inside.disabled = true; st.wv = null; st.wvOut = S.reduced || v.a < 0.03 ? null : v; st.vHits.length = 0; st.dim0 = st.selS.x; if (!st.ank) st.pOut = 0; }
    /* (20 Dec, John: "for a user it seems random") ONE VIEW OF A WORD from every way in. A word opened from a star's ring, from where it floats, from beside another word, from the trail, the
     * search, the inlay or the chart used to open this column view; the same word opened from another order, a map or the street opened the page layer's map. Every way in now asks the page
     * layer for its one word view (sky-web.js web.word: the map, with this view's type set into it), with the same letter and the same place it was touched. The column view stays here, unasked. */
    W.starWordView = wordOpen; W.starWordShut = wordShut;
    W.starWordOpen = (wi, o) => (W.web && W.web.word ? W.web.word(wi, o || {}) : wordOpen(wi, o));
    W.starWordKanji = (k) => { const v = star.wv; if (!v || !(star.con[k] >= 0)) return false; return starGo(k, { via: v.wi, keep: true, quiet: true, fwd: star.places.find((p) => p.w == null && p.k === k) || true }); };   // one of the open word's kanji touched: the eye goes to that kanji, and the word he came from stands first on its ring. (truth round) Both names go forward: the word stays on the way he came (宙 > 火 > 花火 > 火) and Escape comes back to it. The kanji he came from is arrived at as before, with its ring and its steps as he left them and the eye where it stood there (o.fwd: that place, copied)
    /** (builder 4) A family's title, read from the file and the kanji table: its radical's readings (the radical as a kanji: 人 ひと・ジン・ニン; where the radical is no kanji of the table, its Japanese name),
     * its meaning, what the red line is and how many kanji carry it, and the door to all of them. */
    function starTitle(c) { if (c.ttl) return c.ttl; const D = W.D, ja = opt.lang === 'ja', sm = S.small, k = W.byKanji.get(c.key), kj = k != null ? D.kanji[k] : null, ft = c.ft || {}, forms = ft.carry ? [ft.carry] : String(c.label || c.key).split(/\s+/).filter(Boolean);   // (truth round: familyTitles, see setStars: carry names the form its kanji carry; rd is the radical's own name where the first dictionary readings are no reading to learn; old is the old form, in brackets after the sign)
      const old = c.sign ? c.sign.slice(c.ch.length) : '', rd = ft.rd ? ft.rd : kj ? (kj[3] || []).slice(0, 1).map((r) => String(r).replace(/[.\-]/g, '')).concat((kj[2] || []).slice(0, 2)).filter(Boolean).join('・') : c.nameJa, gl = ja ? '' : cutT(RAD_SAY[c.key] && RAD_SAY[c.key].en ? RAD_SAY[c.key].en : c.gloss);
      const body = sm ? (ja ? c.cnt + '字' : c.cnt + ' kanji') : ja ? '部首：' + forms.join('・') + ' をもつ漢字 ' + c.cnt + '字' : 'radical: ' + c.cnt + (c.cnt === 1 ? ' kanji carries ' : ' kanji carry ') + forms.join(' or '), all = ja ? 'すべて見る' : 'see all';
      c.ttl = { old, rd, gl, body, all, w: (old ? wideOf(old, 12.5, 0.6) + 10 : 0) + (rd ? wideOf(rd, 12.5, 0.6) + 10 : 0) + (gl ? wideOf(gl, 13, 0.5) + 12 : 0) + 22 + wideOf(body, 12.5, 0.52) + 12 + wideOf(all, 12.5, 0.52) }; return c.ttl; }
    /* (star6) THE GROUND UNDER LIT WRITING. Where writing he reads stands on sky that is too light for it, the sky's own deepest ink is laid under it, and only as much as it takes: the
     * printed sky under the writing is held to the most light that writing can bear at 6 to 1 by its ink (measured on the screen that gives 5 to 1 or more, because the thin strokes of small type never reach their full ink; the floor asked for is 4.5), pixel by pixel, so a pale cloud behind a word is taken down and
     * dark sky beside it is not touched. In a look whose sky is dark there, nothing is laid at all. It is one soft-edged piece per line of writing, drawn with the labels just before the
     * writing itself (the kind `ink` in pushLabel; the amount is worked out in FS_LAB, sky.js, from the printed sky of this frame). Only writing at full strength gets a ground: what has
     * stepped back is meant to be fainter. inkUnder(x, y, w, h, m, col, al): the middle of a piece of writing, its own box (w by h, CSS px), how far the soft edge reaches beyond that box, and the ink
     * it will be written in. Under the whole box the sky is held fully; over the margin m it eases out to nothing. */
    const LUM = (c) => { const f = (v) => (v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)); return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); }, INKC = { ink: true, w: 0, h: 0 }, inkM = [0, 0, 0];
    function inkUnder(x, y, w, h, m, col, al) { if (al < 0.8 || star.fzS > 0.5) return; const T = lerp(8.6, 6, smooth(15, 24, h)) /* (round 2: small type asks for more: its thin strokes reach little more than half of their ink on the screen. 6 from a box 24 px high, as before; 8.6 for one of 15 px or less) */, bear = ((LUM(col) * al + 0.05) / T - 0.05) / (1 - (1 - al) / T); if (!(bear < 0.6)) return;   // (bear: the most light the ground may have; writing dim enough to need a ground under any sky is not this function's business)
      INKC.w = w + 2 * m; INKC.h = h + 2 * m; inkM[0] = Math.max(0.004, bear); inkM[1] = 2 * m / INKC.w; inkM[2] = 2 * m / INKC.h; pushLabel(x, y, h, null, 0, S.pal.c[0], smooth(0.8, 0.88, al), inkM, 0, 0, INKC); }
    // Fit the actual atlas cuts, including the fading edge of the tools.
    // On glass the finger track owns the first 56 px. Nothing is condensed.
    function nativeSpan(y, half, width, small, masks) {
      let lo = small ? 56 : 34, hi = width - (small ? 70 : 34);
      if (masks) for (const b of masks) {
        if (!(b[5] > 0.02) || Math.abs(y - b[1]) >= half + b[3] + b[4]) continue;
        const left = b[0] - b[2] - b[4], right = b[0] + b[2] + b[4];
        if (right <= lo || left >= hi) continue;
        if (left - lo >= hi - right) hi = left;
        else lo = right;
      }
      return [lo, hi];
    }
    function inkCentre(span, x, w) {
      if (!(w > 0 && w <= span[1] - span[0])) return null;
      return clamp(x, span[0] + w / 2, span[1] - w / 2);
    }
    function wholeRow(parts, room, gap) {
      let w = gap * (parts.length - 1);
      for (const p of parts) {
        if (!(p?.w > 0)) return 0;
        w += p.w;
      }
      return w <= room ? w : 0;
    }
    function cutPiece(id, text, kind, size, color, immediate = false) {
      if (!text) return null;
      const sp = spriteFor(id, text, kind, size * S.dpr, null, 690, immediate ? 2 : true);
      return sp && { sp, size, color, w: spW(sp, size) };
    }
    function printPieces(parts, width, gap, cx, y, alpha) {
      let left = cx - width * 0.5;
      inkUnder(cx, y, width + 4, 22, 12, S.pal.text, alpha);
      for (const p of parts) {
        const x = left + 0.5 * p.w;
        pushKno(x, y, p.size, p.sp, null, alpha, 0, true);
        pushLabel(x, y, p.size, p.sp, 0, p.color, alpha, S.pal.mark, 0, 0);
        left += p.w + gap;
      }
    }
    // Use complete pieces of the verified title. Keep the count and a 44px
    // action even when the reading or gloss has to wait for the full list.
    function framedMember(c) {
      if (!c?.figN) return -1;
      const k = W.byKanji.get(c.key);
      return Number.isInteger(k) && star.con[k] === c.i && star.role[k] === 0 ? k : c.members[0];
    }
    function familyLine(c, x, y, alpha, ink = null, immediate = false) {
      if (alpha < 0.035 || star.wv || star.wvOut) return;
      const ja = opt.lang === 'ja', pal = S.pal, tc = pal.text;
      const narrow = S.W <= 820;
      const bottom = Math.min(star.seaY - 25, S.H - S.foot - (narrow ? 170 : 88));
      y = Math.min(y, bottom);
      if (y < 108 || x < -36 || x > S.W + 36) return;
      if (ink) {
        // Include the occupancy grid's clearance and a little room for drift.
        // Move the title, never the projected star or its touch coordinates.
        const gap = (ink.half + 22) * 1.05 + 8;
        if (Math.abs(y - ink.y) < gap) {
          y = ink.y + gap <= bottom ? ink.y + gap : ink.y - gap;
          if (y < 108) return;
        }
      }
      const baselines = [y];
      // Search the strip between the real glyph and the moon on every
      // return before switching sides. Never move the ink or its touch grid.
      const framed = ink && S.W <= 820 && c.i === star.con1;
      if (framed && y > ink.y) {
        const limit = ink.y - (ink.half + 22) * 1.05;
        if (limit >= 170) {
          for (const pad of [.12, 2, 4, 8, 12]) {
            if (limit - pad >= 170) baselines.unshift(limit - pad);
          }
        }
      }
      const tt = starTitle(c);
      const sign = cutPiece('rimS' + c.i, c.ch, 'k', 28, W.figRed ? pal.cord : tc, immediate);
      const entry = cutPiece('rimA' + c.i, ja ? '一覧' : tt.all, ja ? 'w' : 'e', ja ? 18 : 15, tc, immediate);
      const count = cutPiece('rimC' + c.i, c.cnt + (ja ? '字' : ' kanji'), ja ? 'w' : 'e', ja ? 18 : 14, tc, immediate);
      const old = cutPiece('rimO' + c.i, tt.old, 'w', 18, tc);
      const rd = cutPiece('rimR' + c.i, tt.rd, 'w', 14, tc);
      const gl = cutPiece('rimG' + c.i, tt.gl, 'e', 15, tc);
      const head = tt.old ? [sign, old] : [sign];
      const rows = [
        [...head, rd, gl, count, entry], [...head, rd, count, entry],
        [...head, gl, count, entry], [...head, count, entry], [sign, count, entry]
      ];
      const gap = 10;
      for (const rowY of baselines) {
        y = rowY;
        const span = nativeSpan(y, 22, S.W, S.small, S.mask), room = span[1] - span[0];
        if (room < 88) continue;
        for (const parts of rows) {
          const w = wholeRow(parts, room, gap);
          if (!w) continue;
          let cx = inkCentre(span, x, w);
          if (cx === null) continue;
          const clear = at => ygFree(at, y, w / 2 + 3, 22) >= 0.99;
          if (!clear(cx)) {
            if (!framed || y >= ink.y) continue;
            const left = span[0] + w / 2, right = span[1] - w / 2;
            const original = cx;
            // Work outward, without encroaching on either side rail.
            let found = false;
            for (let n = 4; n <= 44; n += 4) {
              const r = Math.min(right, original + n), l = Math.max(left, original - n);
              if (r > original && clear(r)) { cx = r; found = true; break; }
              if (l < original && clear(l)) { cx = l; found = true; break; }
              if (r === right && l === left) break;
            }
            if (!found) continue;
          }
          ygAdd(cx, y, w / 2 + 3, 22, 1);
          printPieces(parts, w, gap, cx, y, alpha);
          const right = cx + w / 2, edge = right - entry.w;
          pushLine(edge, y + 13, right, y + 13, 0, 1.2, tc, alpha * 0.78, 1);
          if (alpha >= 0.60) {
            const a = Math.max(44, entry.w + gap + count.w + 4);
            star.aHits.push({ ci: c.i, x: right - a / 2, y, w: a, h: 44 });
            star.nHits.push({ ci: c.i, x: cx, y, w, h: 44 });
          }
          return;
        }
      }
    }
    // The live group already names its family. The reading keeps the first
    // place under the glyph. A gloss is optional, a clipped word is not.
    function heldLine(k, lay, x, y, alpha) {
      if (!(alpha > 0.02) || y + 12 > S.H - S.foot - 60 || y < 60) return;
      const span = nativeSpan(y, 12, S.W, S.small, S.mask), room = span[1] - span[0];
      const tc = S.pal.text;
      const reading = cutPiece('anR' + k, lay.rdT, 'w', 14, tc);
      const gloss = cutPiece('anG' + k, lay.glT, 'e', 14.5, tc);
      for (const parts of [[reading, gloss], [reading]]) {
        const w = wholeRow(parts, room, 12);
        if (!w) continue;
        const center = inkCentre(span, x, w);
        if (center === null) continue;
        printPieces(parts, w, 12, center, y, alpha);
        return;
      }
    }
    function heldParts(k, lay, x, y, alpha) {
      if (!(alpha > 0.02) || y + 12 > S.H - S.foot - 60 || y < 60) return;
      const span = nativeSpan(y, 12, S.W, S.small, S.mask);
      const full = [], signs = [], pal = S.pal;
      const plus = cutPiece('anPlus', '＋', 'w', 14, pal.textFar);
      for (let q = 0; q < lay.pts.length; q++) {
        const p = lay.pts[q], key = k + '_' + q;
        if (q) { full.push(plus); signs.push(plus); }
        const sign = cutPiece('anP' + key, p.ch, 'w', 18, p.rad && W.figRed ? pal.cord : pal.text);
        full.push(sign); signs.push(sign);
        if (p.gl) full.push(cutPiece('anQ' + key, p.gl, 'e', 14, pal.text));
      }
      for (const parts of [full, signs]) {
        const w = wholeRow(parts, span[1] - span[0], 7);
        if (w > 0) { printPieces(parts, w, 7, inkCentre(span, x, w), y, alpha); return; }
      }
    }
    function visibleInk(a, last, frame, step, size, on, clear) {
      if (!(size >= 18 && clear)) return 0;
      const target = on ? 1 : 0;
      return last === frame - 1 ? fadeTo(a, target, step) : target;
    }
    const figC = [1, 1, 1], KNC = [0, 0, 0], nmC = [1, 1, 1], radC = [1, 1, 1], radN = [1, 1, 1];
    /** One stroke of a family's figure, written and not ruled. It is one curve through its stars (never a chain of straight pieces), and its width changes along it as a
     * brush's would, by the kind of stroke: a stroke that falls to the left presses at its start and thins to its end; one that falls to the right starts fine, swells and
     * closes to a point; a level stroke presses a little at both ends; an upright one presses at the top and tapers. The family that leads has the full brush (about 2.4 px
     * at its heaviest); every other family the same rule at about a third, pale. It passes behind whatever is written (see pushKno), and behind the moon.
     *   A stroke of a family that does not lead is drawn only while most of its length shows clear of the characters written on it; otherwise the characters carry the
     * shape. An end that stands on a bare joint closes on a small point of light, so no stroke stops in empty sky. lit: how far the family leads (or holds a touched star). */
    const FX = new Float32Array(72), FY = new Float32Array(72), FL = new Float32Array(72);
    const sealC = [1, 1, 1];   // (star7, 27 Nov) the seal of a family's radical
    /* The front of a family stays on its original figure. Each upright face
     * recedes along the same sloping axis in that family's local frame. The
     * viewer, focal length and near depth are bbOf's own. In particular a
     * sideways move can expose either side without a second animation clock.
     * d is distance behind the front in world units. */
    function reliefAxis(c, out) {
      const focus = c.b7D * c.b7k * c.m;
      out[0] = c.lx + focus * (c.b7u / c.b7D + 0.112);
      out[1] = c.ly - focus * (c.b7v / c.b7D + 0.202);
      out[2] = focus;
    }
    function reliefPoint(axis, x, y, z, d, out) {
      if (!(z > 0 && d >= 0 && axis[2] > 0)) return false;
      const r = z / (z + d);
      out[0] = x * r + axis[0] * (1 - r);
      out[1] = y * r + axis[1] * (1 - r);
      out[2] = r;
      return Number.isFinite(out[0]) && Number.isFinite(out[1]);
    }
    /* Use solid triangles in the existing line program. Keep this draw behind
     * the brush and its knockouts. Never spend a native line or label slot on
     * the structure, including when this optional buffer fills. */
    const relief = (() => {
      const limit = 7200;
      let mesh = null, n = 0, faces = 0, width = 0, skipped = 0;
      const axis = [0, 0, 0], a = [0, 0, 0], b = [0, 0, 0], p = [0, 0, 0], q = [0, 0, 0];
      const corner = [0, 0, 0], plate = [0, 0, 0], seam = [0, 0, 0], steel = [0, 0, 0];
      const mix = (out, c, t, k) => {
        for (let i = 0; i < 3; i++) out[i] = lerp(c[i], t[i], k);
      };
      function vertex(x, y, rgb, alpha) {
        const i = (n++) * VSTR;
        mesh[i] = x * S.dpr; mesh[i + 1] = y * S.dpr;
        mesh[i + 2] = mesh[i + 3] = 0;
        mesh[i + 4] = rgb[0]; mesh[i + 5] = rgb[1]; mesh[i + 6] = rgb[2];
        mesh[i + 7] = alpha;
        mesh[i + 8] = 0; mesh[i + 9] = 1;
      }
      // Reveal the far lip in reflected sky. The broad side catches the
      // light differently on a left-falling and a right-falling stroke.
      function side(x, y, z, x1, y1, z1, depth, alpha, rim, carried = 0) {
        if (!(alpha > 0.016) || !reliefPoint(axis, x, y, z, depth, a) ||
            !reliefPoint(axis, x1, y1, z1, depth, b)) return;
        const dx = x1 - x, dy = y1 - y, len = Math.hypot(dx, dy);
        if (len < 0.45) return;
        const nx = -dy / len, ny = dx / len;
        const shown = ((a[0] - x + b[0] - x1) * nx + (a[1] - y + b[1] - y1) * ny) * 0.5;
        if (rim && shown >= 0) return; // only the outward-facing sides of a seal
        const span = Math.abs(shown);
        const far = Math.max(Math.hypot(a[0] - x, a[1] - y), Math.hypot(b[0] - x1, b[1] - y1));
        const weight = alpha * smooth(0.45, 2.8, span) * (1 - smooth(66, 118, far));
        if (!(weight > 0.012)) return;
        if (n + 30 > limit) { skipped++; return; }
        if (!mesh) mesh = new Float32Array(limit * VSTR);
        const daylight = clamp(0.51 - Math.sign(shown) * (0.26 * nx + 0.405 * ny), 0, 1);
        const pal = S.pal, ink = pal.c[0];
        mix(steel, pal.c[2], pal.mistA, 0.21 + daylight * 0.34);
        mix(plate, ink, steel, 0.28 + daylight * 0.56);
        mix(seam, steel, pal.textFar, 0.22 + daylight * 0.24);
        if (carried) mix(seam, seam, W.figRed ? pal.cord : pal.text, carried * .56);
        mix(corner, ink, rim && W.figRed ? pal.cord : steel, rim ? 0.51 : 0.86);
        const nearAlpha = weight * maskAt((x + x1) * 0.5, (y + y1) * 0.5);
        const fx = (a[0] + b[0]) * 0.5, fy = (a[1] + b[1]) * 0.5;
        const farAlpha = weight * maskAt(fx, fy) * moonK(fx, fy, 1);
        let px = a[0], py = a[1], qx = b[0], qy = b[1];
        function course(t, col0, col1, op0, op1) {
          reliefPoint(axis, x, y, z, depth * t, p);
          reliefPoint(axis, x1, y1, z1, depth * t, q);
          vertex(px, py, col0, op0); vertex(qx, qy, col0, op0); vertex(p[0], p[1], col1, op1);
          vertex(qx, qy, col0, op0); vertex(q[0], q[1], col1, op1); vertex(p[0], p[1], col1, op1);
          px = p[0]; py = p[1]; qx = q[0]; qy = q[1];
        }
        course(0.91, seam, steel, farAlpha * 0.76, farAlpha * 0.62);
        course(0.39, steel, plate, farAlpha * 0.69, nearAlpha * 0.9);
        course(0.32, ink, ink, nearAlpha * 0.90, nearAlpha);
        course(0.25, seam, plate, nearAlpha * 0.78, nearAlpha);
        course(0, plate, corner, nearAlpha, nearAlpha);
        width = Math.max(width, span); faces++;
      }
      function visibility(c, alpha) {
        if (!c.ok || !(c.b7D >= 30) || !(c.b7k > 0) || !(c.m > 0)) return 0;
        return clamp(alpha, 0, 1) * (1 - smooth(0.48, 0.88, star.fzS))
          * (1 - smooth(0.01, 0.55, (star.diveZ || 0) / DIVE_Z))
          * (1 - star.wvK);
      }
      // The centreline is exactly the front stroke sampled by figStroke.
      // A bare joint gets no glyph. A sparse family gets no invented stroke.
      function stroke(c, x, y, z, x1, y1, z1, alpha, carried = 0) {
        const unit = c.uc * c.m;
        const profile = smooth(8, 21, unit);
        const a = visibility(c, alpha) * (carried ? lerp(profile, smooth(4, 13, unit), carried) : profile);
        if (a <= 0.016) return;
        reliefAxis(c, axis);
        const h = star.u * clamp(1.15 + 0.68 * c.figR / star.u, 1.45, 4.6);
        side(x, y, z, x1, y1, z1, h, a, false, carried);
      }
      // A seal is a solid cut block even in a family with just one member.
      function seal(c, x, y, size, scale, alpha) {
        const a = visibility(c, alpha) * smooth(7, 15, size);
        if (!(a > 0.016) || !(scale > 0)) return;
        reliefAxis(c, axis);
        const z = axis[2] / scale, depth = 1.31 * size / scale;
        // Same rounded corners as the printed face, cut to short facets.
        const h = size - 0.7, r = 0.87 * h;
        side(x-r,y-h,z, x+r,y-h,z, depth,a,true);
        side(x+r,y-h,z, x+h,y-r,z, depth,a,true);
        side(x+h,y-r,z, x+h,y+r,z, depth,a,true);
        side(x+h,y+r,z, x+r,y+h,z, depth,a,true);
        side(x+r,y+h,z, x-r,y+h,z, depth,a,true);
        side(x-r,y+h,z, x-h,y+r,z, depth,a,true);
        side(x-h,y+r,z, x-h,y-r,z, depth,a,true);
        side(x-h,y-r,z, x-r,y-h,z, depth,a,true);
      }
      // For the larger, unsquared glyph use its actual two-channel sprite.
      // Each slice lies behind the same point in the glyph, with its full
      // perspective change of width. The ordinary front is drawn once, last.
      // Budget the effect independently of the front or its hit target.
      const face = [0, 0, 0], inlay = [0, 0, 0];
      let slices = 0;
      function cut(c, x, y, size, scale, sp, two, red, alpha) {
        const A = visibility(c, alpha) * smooth(22, 35, size) * (1 - smooth(105, 160, size));
        if (!(A > 0.03) || !sp || size > 160 || !(scale > 0) || slices >= 90 ||
            nLab + 256 > MAXL) return;
        reliefAxis(c, axis);
        const z = axis[2] / scale, depth = 0.285 * size / scale;
        if (!reliefPoint(axis, x, y, z, depth, p)) return;
        const reach = Math.hypot(p[0] - x, p[1] - y) + size * (1 - p[2]) * 0.68;
        const weight = A * smooth(0.4, 1.7, reach) * (1 - smooth(6.8, 10.5, reach));
        if (weight <= 0.02) return;
        const count = clamp(Math.ceil(reach * 1.42), 2, 12);
        if (slices + count > 90) return;
        const pal = S.pal;
        for (let i = count; i > 0; i--) {
          const t = i / count;
          if (!reliefPoint(axis, x, y, z, depth * t, p)) return;
          const rim = i === count, brightness = rim ? 0.65 : 0.06 + t * 0.32;
          mix(face, pal.c[0], pal.mistA, brightness);
          mix(inlay, face, pal.cord, red * (rim ? 0.49 : 0.26 * t));
          pushLabel(p[0], p[1], size * p[2], sp, 0, face, weight, inlay, two ? weight : 0, 0);
        }
        slices += count;
      }
      function draw(w, h) {
        if (!n) return;
        gl.useProgram(P.line.p);
        gl.uniform2f(P.line.u.uRes, w, h);
        gl.bindVertexArray(vaoLin); gl.bindBuffer(gl.ARRAY_BUFFER, bLin);
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, mesh.subarray(0, n * VSTR));
        gl.drawArrays(gl.TRIANGLES, 0, n);
      }
      return { stroke, seal, cut, draw,
        reset() { n = faces = width = skipped = slices = 0; },
        get slices() { return slices; }, get faces() { return faces; }, get width() { return width; }, get skipped() { return skipped; }
      };
    })();
    const FZ7 = new Float32Array(72);
    /* (level-up, the next look) One stroke of a family's radical, given to the broad brush (see `wash`). The points FX, FY, FL are the stroke through its stars as figStroke has
     * just projected them; the curve through them and the way the brush presses along each kind of stroke (the horizontal that sets down hard at both ends, the two sweeps that
     * thin away, the upright that lifts) are figStroke's own of 24 Nov. What differs: the brush is as broad as a fifth of the way from one star to the next in the family's own
     * measure, so it is a body the stars stand ON, and every family is written so, the far ones small and faint with it, none as a hairline. */
    function washStroke(c, fq, n, L, share, la) { const st = star, ddx = FX[n - 1] - FX[0], ddy = FY[n - 1] - FY[0], kind = Math.abs(ddx) > 2.2 * Math.abs(ddy) ? 0 : ddy < 0 ? 4 : ddx < -0.2 * ddy ? 1 : ddx > 0.2 * ddy ? 2 : 3;
      /* one weight for the whole character, taken from the family's size on the screen and not from each stroke's own length (a lettered thing has one brush): at the opening view a
       * level stroke is about 9 px in its body and 15 where the brush is set down, a sweep runs from 18 px to a hair. Beyond that size the brush grows no heavier. */
      const U = clamp(c.uc * c.m * W.inkW7, 1.2, 9.5) * (S.small ? 0.85 : 1), a0 = clamp(la / 0.9, 0, 1) * share; if (a0 < 0.01) return;
      const tin = Math.min(0.3, 2.0 * U / Math.max(1, L)), tout = Math.min(0.3, 1.7 * U / Math.max(1, L));
      let px7, py7, z7;
      for (let i = 0; i + 1 < n; i += 1) { const i0 = Math.max(0, i - 1), i3 = Math.min(n - 1, i + 2), len = FL[i + 1] - FL[i], m = clamp(Math.ceil(len / 7), 1, 48), sag = n === 2 ? 0.026 * len * (ddx >= 0 ? 1 : -1) : 0, nx = n === 2 ? -ddy / (L || 1) : 0, ny = n === 2 ? ddx / (L || 1) : 0;
        for (let j = i === 0 ? 0 : 1; j <= m; j += 1) { const t = j / m, t2 = t * t, t3 = t2 * t;
          let xb = 0.5 * ((2 * FX[i]) + (-FX[i0] + FX[i + 1]) * t + (2 * FX[i0] - 5 * FX[i] + 4 * FX[i + 1] - FX[i3]) * t2 + (-FX[i0] + 3 * FX[i] - 3 * FX[i + 1] + FX[i3]) * t3), yb = 0.5 * ((2 * FY[i]) + (-FY[i0] + FY[i + 1]) * t + (2 * FY[i0] - 5 * FY[i] + 4 * FY[i + 1] - FY[i3]) * t2 + (-FY[i0] + 3 * FY[i] - 3 * FY[i + 1] + FY[i3]) * t3);
          if (sag) { const bb = 4 * t * (1 - t) * sag; xb += nx * bb; yb += ny * bb; }
          const s = clamp((FL[i] + t * len) / L, 0, 1); let w;
          if (kind === 1) w = lerp(2.4, 0.5, Math.pow(s, 0.8)); else if (kind === 2) w = s < 0.66 ? lerp(1.15, 2.6, smooth(0, 0.66, s)) : lerp(2.6, 0.25, Math.pow((s - 0.66) / 0.34, 0.75)); else if (kind === 0) w = 1.3 + 0.75 * Math.exp(-s / 0.07) + 0.55 * Math.exp(-(1 - s) / 0.06) - 0.2 * Math.sin(Math.PI * s); else if (kind === 3) w = (1.25 + 0.95 * Math.exp(-s / 0.09) + 0.3 * (1 - s)) * (1 - 0.72 * smooth(0.8, 1, s)); else w = lerp(2.1, 0.45, s);
          w *= (0.30 + 0.70 * smooth(0, tin, s)) * (kind === 0 || kind === 3 ? 0.36 + 0.64 * smooth(0, tout, 1 - s) : 0.18 + 0.82 * smooth(0, tout * 1.7, 1 - s));   /* (the brush comes down and lifts over about twice its own breadth, on a long stroke and on a dot alike: a stroke that is set down ends at a third of its breadth, a sweep at a hair) */
          const z = lerp(FZ7[i], FZ7[i + 1], t);
          if (i || j) relief.stroke(c, px7, py7, z7, xb, yb, z,
            a0 * moonK(xb, yb, 0) * (1 - smooth(st.seaY - 26, st.seaY + 22, yb)));
          px7 = xb; py7 = yb; z7 = z;
          wash.pt(xb, yb, w * U * 0.5, s, a0 * moonK(xb, yb, 0) * maskAt(xb, yb) * smooth(-10, 26, yb) * (1 - smooth(st.seaY - 26, st.seaY + 22, yb))); } }
      wash.end(L, 1 + ((c.i * 7 + fq * 3) % 89) + kind * 100, 1, 1.07); st.lines += n - 1; }
    // Figures use their own measured paths. As the strokes recede allow a
    // wider hairline, leaving the thinnest detail to the second tier. A lit
    // near brush and any family without an actual figure retain their width.
    function figureWeight(c, unit, fold, lit) {
      const strength = c.figN >= 3 ? (c.tier === 1 ? .35 : c.tier === 2 ? .19 : 0) : 0;
      const far = Math.max(fold, 1 - smooth(8, 22, unit));
      return lerp(.36 + strength * far, 1, lit);
    }
    function figStroke(c, fq, col, la, lit, lw, fnow, stepA, under, carried = 0) {   // under (2026-11-24): the stroke's own shade, laid before every stroke of the figure is written (see below)
      const st = star, pts = c.fig[fq], fk = c.figK[fq], n = Math.min(72, pts.length / 3), Wd = S.W, Hd = S.H; if (n < 2) return; let cov = 0, L = 0, vis = false;
      for (let q = 0; q < n; q += 1) { if (!sproj(pts, q * 3, sp4)) return; lpt(c, sp4, 1); const k1 = fk[q], rx = sp4[0], ry = sp4[1]; if (rx > -60 && rx < Wd + 60 && ry > -60 && ry < Hd + 60) vis = true;   // (whether it is drawn is decided where the stars rest, not where they have floated to)
        FZ7[q] = c.b7D * c.b7k * c.m / sp4[2];
        let ox = c.fx + swX(c, 1), oy = c.fy + swY(c, 1);
        if (k1 >= 0) {
          if (st.con[k1] !== c.i || st.role[k1] !== 0) return;
          const en = k1 === st.sel ? st.hold1 : k1 === st.ank?.k ? st.hold0 : 0;
          starFloat(k1, c, true, st.u * sp4[2], en, S.reduced ? 0 : S.t, fl2);
          ox = fl2[0] + swX(c, 1); oy = fl2[1] + swY(c, 1);
        }
        FX[q] = rx + ox; FY[q] = ry + oy;
        if (q) L += Math.hypot(FX[q] - FX[q - 1], FY[q] - FY[q - 1]);
        FL[q] = L;
        if (k1 >= 0 && st.on[k1]) cov += st.cs[k1] * 1.2 * (q === 0 || q === n - 1 ? 0.5 : 1); }
      if (!vis || L < 5) return;
      if (wash) { if (under) return; const share = c.ink7 || 0; if (share > 0.02) washStroke(c, fq, n, L, share, la); if (share > 0.98) return; la *= 1 - share; lit = 0; col = hueC[c.realm & 7]; if (c.i === star.from7 && star.fzS > 0.5 && star.sel < 0) { const k = smooth(0.5, 0.9, star.fzS), cd = S.pal.cord; fromC[0] = lerp(col[0], cd[0], k); fromC[1] = lerp(col[1], cd[1], k); fromC[2] = lerp(col[2], cd[2], k); col = fromC; } }   /* (level-up, the next look: the family in front has its radical written in ink (c.ink7: how much of it); every other family, and that one while it is coming forward or the eye is too near, keeps the fine pale line) */
      /* (2026-11-24) a short stroke that runs through one written star and no other (the dot of 言, through the star 言 itself) is carried by that character: written with the full brush it
       * crossed its own star like a line struck through it */
      if (lit > 0.5 && st.fzS < 0.5 && n <= 4) { let one = -1, cnt = 0; for (let q = 0; q < n; q += 1) if (fk[q] >= 0) { cnt += 1; one = q; } if (cnt === 1 && one > 0 && one < n - 1 && st.on[fk[one]]) { c.sOn[fq] = 0; c.sA[fq] = 0; return; } }
      const clear = 1 - cov / L, on = st.fzS > 0.5 ? 1 : lit > 0.5 ? ((c.sOn[fq] ? clear > 0.3 : clear > 0.38) ? 1 : 0) : (c.sOn[fq] ? clear > 0.5 : clear > 0.62) ? 1 : 0;   /* (2026-11-24: also in the family that leads, a stroke that lies almost wholly behind its own star is carried by that character: the dot of 言 crossed its star like a line struck through it) */ c.sOn[fq] = on; const sa = c.sA[fq] = c.sAt === fnow - 1 ? fadeTo(c.sA[fq], on, stepA) : on; if (sa < 0.02) return;
      const ddx = FX[n - 1] - FX[0], ddy = FY[n - 1] - FY[0], kind = Math.abs(ddx) > 2.2 * Math.abs(ddy) ? 0 : ddy < 0 ? 4 : ddx < -0.2 * ddy ? 1 : ddx > 0.2 * ddy ? 2 : 3, wS = figureWeight(c, st.unit, st.fzS, lit) * (S.small ? 0.85 : 1), a0 = la * sa;
      /* (2026-11-24) THE FULL BRUSH. The radical of the family that leads is written across the sky as a brush writes it: as heavy as a tenth of the way from one of its stars to the next
       * (bk; it was 2.4 px at its heaviest whatever the size of the figure, a hairline on a figure half the screen wide), in the figure's own pigment with a firm edge, the hairs of the
       * brush parting toward the end of each stroke (FS_LINE), over a shade of the sky's own ink a little wider than itself, so it stands off the sky. Every other family keeps its fine line. */
      const bk = lerp(1, clamp(c.uc * c.m / 24, 1.3, 5.4), smooth(0.3, 0.85, lit) * (1 - smooth(0.2, 0.6, st.fzS))), isBrush = bk > 1.5, bid = isBrush ? 1 + ((c.i * 7 + fq * 3) % 89) : 0, step = isBrush ? 5 : lit > 0.3 ? 8 : 13; if (under && !isBrush) return;
      st.lines += n - 1;
      let xa = FX[0], ya = FY[0], wPrev = 0, z7 = FZ7[0];
      for (let i = 0; i + 1 < n; i += 1) { const i0 = Math.max(0, i - 1), i3 = Math.min(n - 1, i + 2), len = FL[i + 1] - FL[i], m = clamp(Math.ceil(len / step), 1, 40), sag = n === 2 ? 0.026 * len * (ddx >= 0 ? 1 : -1) : 0, nx = n === 2 ? -ddy / (L || 1) : 0, ny = n === 2 ? ddx / (L || 1) : 0;
        for (let j = 1; j <= m; j += 1) { const t = j / m, t2 = t * t, t3 = t2 * t;   // (a curve through the stars: each piece takes its bend from the stars before and after it; a stroke of two stars sags by a fortieth of its length)
          let xb = 0.5 * ((2 * FX[i]) + (-FX[i0] + FX[i + 1]) * t + (2 * FX[i0] - 5 * FX[i] + 4 * FX[i + 1] - FX[i3]) * t2 + (-FX[i0] + 3 * FX[i] - 3 * FX[i + 1] + FX[i3]) * t3), yb = 0.5 * ((2 * FY[i]) + (-FY[i0] + FY[i + 1]) * t + (2 * FY[i0] - 5 * FY[i] + 4 * FY[i + 1] - FY[i3]) * t2 + (-FY[i0] + 3 * FY[i] - 3 * FY[i + 1] + FY[i3]) * t3);
          if (sag) { const b = 4 * t * (1 - t) * sag; xb += nx * b; yb += ny * b; }
          const s = (FL[i] + (t - 0.5 / m) * len) / L; let w;
          if (kind === 1) w = lerp(2.4, 0.5, Math.pow(s, 0.8)); else if (kind === 2) w = s < 0.66 ? lerp(1.15, 2.6, smooth(0, 0.66, s)) : lerp(2.6, 0.25, Math.pow((s - 0.66) / 0.34, 0.75)); else if (kind === 0) w = 1.3 + 0.75 * Math.exp(-s / 0.07) + 0.55 * Math.exp(-(1 - s) / 0.06) - 0.2 * Math.sin(Math.PI * s); else if (kind === 3) w = (1.25 + 0.95 * Math.exp(-s / 0.09) + 0.3 * (1 - s)) * (1 - 0.72 * smooth(0.8, 1, s)); else w = lerp(2.1, 0.45, s);
          if (isBrush) w *= (0.42 + 0.58 * smooth(0, 0.045, s)) * (0.36 + 0.64 * smooth(0, 0.035, 1 - s));   // (the brush comes down and lifts: no stroke begins or ends cut square)
          w *= wS * lw * bk; const mx = (xa + xb) / 2, my = (ya + yb) / 2, a = a0 * Math.min(1, w / 0.9) * moonK(mx, my, 0) * maskAt(mx, my) * smooth(-10, 26, my) * (1 - smooth(st.seaY - 26, st.seaY + 22, my));   // (a stroke goes down into the sea of clouds and is lost in it: no line is drawn over the cloud)
          const z = lerp(FZ7[i], FZ7[i + 1], t);
          if (!under && lit > 0.10) relief.stroke(c, xa, ya, z7, xb, yb, z, a * smooth(0.10, 0.58, lit), carried);
          z7 = z;
          if (under) pushLine(xa, ya, xb, yb, 0, w * 1.55 + 5, S.pal.c[0], a * 0.5 * smooth(1.5, 2.6, bk), 1);
          else if (isBrush) { const sA = Math.max(0, s - 0.5 / m * len / L), sB = Math.min(1, s + 0.5 / m * len / L); pushLine(xa, ya, xb, yb, 0, Math.max(0.9, w), col, Math.min(1, a * 1.08), 1, bid, sA, sB, wPrev > 0 ? wPrev : w); }
          else pushLine(xa, ya, xb, yb, 0, Math.max(0.9, w), col, a, 1);
          wPrev = Math.max(0.9, w); xa = xb; ya = yb; } }
      if (lit < 0.5) { if (fk[0] < 0) pushPt(FX[0], FY[0], 1.25, col, 1.5 * a0 * moonK(FX[0], FY[0], 0) * maskAt(FX[0], FY[0]), 0); if (fk[n - 1] < 0) pushPt(FX[n - 1], FY[n - 1], 1.25, col, 1.5 * a0 * moonK(FX[n - 1], FY[n - 1], 0) * maskAt(FX[n - 1], FY[n - 1]), 0); }
    }
    /* one piece of a straight line among the stars; where it comes to the moon it goes behind the disc */
    function figSeg(x0, y0, x1, y1, w, col, a) {
      if (LENS.mr > 0 && LENS.mk > 0.01) { const r = LENS.mr + 34, mx = LENS.mx, my = LENS.my; if (Math.max(x0, x1) > mx - r && Math.min(x0, x1) < mx + r && Math.max(y0, y1) > my - r && Math.min(y0, y1) < my + r) {
          const n = clamp(Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 9), 1, 24); for (let q = 0; q < n; q += 1) { const t0 = q / n, t1 = (q + 1) / n, xa = x0 + (x1 - x0) * t0, ya = y0 + (y1 - y0) * t0, xb = x0 + (x1 - x0) * t1, yb = y0 + (y1 - y0) * t1; pushLine(xa, ya, xb, yb, 0, w, col, a * moonK((xa + xb) / 2, (ya + yb) / 2, 0), 1); } return; } }
      pushLine(x0, y0, x1, y1, 0, w, col, a, 1);
    }
    /** The margin of sky round something written: the same glyph, a few px wider, in the sky's own colour at that place. It is drawn over the
     * lines and under all writing, so a line that meets a character or a word goes under it and comes out the other side. a: how much of the glyph is there. */
    function pushKno(x, y, size, sp, cell, a, baseIdx, box) {
      if (nKno >= MAXK || a < 0.06) return; const n0 = nLab; if (!pushLabel(x, y, size, sp, baseIdx || 0, KNC, Math.min(1, a * 1.7), KNC, -1, 0, cell)) return;
      const o = n0 * LSTR, t = nKno * LSTR; for (let q = 0; q < LSTR; q += 1) kno[t + q] = lab[o + q];
      kno[t + 16] = clamp(Math.log2(2.2 * (cell ? SA.px : sp ? sp.px : BASE_PX) / Math.max(4, size)), 0.9, cell || !sp ? 3 : 4);
      kno[t + 12] = box && sp ? Math.min(0.5, (sp.tw * 0.5 + 0.05 * sp.px) / sp.w) : 0; kno[t + 13] = box && sp ? Math.min(0.5, 0.56 * sp.px / sp.h) : 0; nKno += 1; nLab = n0;   // (box: a word clears its whole box, as a part of its rectangle, so a line never shows between its characters; a kanji clears only its own shape and the margin round it, so a stroke of the figure is seen to go in under it and come out again)
    }
    const LAYER_AT = [0, 1.18, 1.44, 1.72, 2.02, 2.3];   // how much nearer than the framing view the eye must be for each step after the first to come by approach alone
    const litCol = [1, 1, 1], fadeTo = (cur, to, step) => (S.reduced ? to : cur + clamp(to - cur, -step, step));
    /* (level-up, the next look) THE HORIZON OF THE STARS' ORDER. The word orders name, on an arc at the foot of the sky, the family one faces and its neighbours; the stars' order had
     * nothing that says where one stands in the whole (census C1; John, 27 Nov: "the macro to micro connection"). Here the rim of the ring is one fine line above the sea of clouds,
     * a little lower toward the sides as a rim is seen from inside it. Every family ahead has its tick on it where it stands; the great families have their radical beneath, the
     * small ones a tick and no more (in round 1 three small families stood inside the faced family's bracket and read as its members: study/critics-1/DIGEST.md). Where one realm
     * ends and the next begins there is a taller tick, and the realm's name stands above the line at its own beginning. The family one faces is marked by its radical in the
     * radical's red with a short red stroke under it, and, once the eye is too near for the family's own title to be in the picture, by its name beside it. The mark is kept at
     * every distance: when no family is faced (very near, or far out) it stays on the one last faced, and it passes from one family to the next as light does, not as a switch.
     * As the sky folds into the whole ring the line curls up at its ends into the ring's near rim and goes, and the family keeps its light there (from7). */
    const hzC = [0, 0, 0], hzL = [0, 0, 0], hzRows = [], fromC = [0, 0, 0];
    function starHorizon(A) { const st = star, d = S.dpr, sm = S.small, Wd = S.W, ja = opt.lang === 'ja', txc = S.pal.text, lnc = S.pal.line, crd = S.pal.cord, farC = S.pal.textFar;
      const fz = st.fzS, K = A * (1 - smooth(0.3, 0.75, fz)) * (1 - smooth(0.05, 0.6, clamp(st.selS.x, 0, 1))) * (st.wv ? 1 - clamp(st.wv.a, 0, 1) : 1) * (1 - smooth(0.02, 0.4, (st.diveZ || 0) / DIVE_Z));   /* (it steps back while a kanji is framed or a word is open: that picture is the gold's own) */
      const dtH = clamp(S.t - (st.hzT == null ? S.t : st.hzT), 0, 0.05), stepH = S.reduced ? 1 : dtH / 0.14; st.hzT = S.t;
      let top = 0; for (const c of st.cons) { const v = c.ok && c.vis ? smooth(0.2, 0.7, c.lw || 0) : 0; c.hzT7 = v; if (v > top) top = v; }
      const none = 1 - smooth(0.05, 0.5, top);   /* (no family holds the light: the mark stays on the one last faced) */
      for (const c of st.cons) c.hz7 = fadeTo(c.hz7 || 0, Math.max(c.hzT7, c.i === st.from7 ? none : 0), stepH);   /* (how much of the mark each family holds: eased even while the line is not drawn, so it never jumps when it comes back) */
      if (K < 0.02) return;
      const up = smooth(0.04, 0.7, fz), yb = (st.seaY > 0 ? st.seaY : S.H - S.foot - 120) + 14, left = sm ? 10 : 22, right = Wd - (sm ? 52 : 158), bend = lerp(20, -120, up), yAt = (x) => yb + bend * Math.pow((x - S.px) / (Wd * 0.5), 2);   /* (just under the top of the sea of clouds: below the family's own line of title, above the line at the foot; it ends before the names of the seals) */
      { let x0 = left, y0 = yAt(left); for (let q = 1; q <= 36; q += 1) { const x1 = left + (right - left) * q / 36, y1 = yAt(x1); pushLine(x0, y0, x1, y1, 0, 0.9, farC, 0.5 * K * maskAt(x1, y1), 1); x0 = x1; y0 = y1; } }
      hzRows.length = 0; for (const c of st.cons) { if (!c.ok || c.figN < 1 || c.qx < left - 60 || c.qx > right + 60) continue; hzRows.push(c); }
      hzRows.sort((a, b) => a.qx - b.qx);
      /* the realms: a taller tick where one ends and the next begins, each named above the line at its own beginning (the first one where the line begins) */
      { const szR = sm ? 11 : 12.5; let lastEnd = -1e9;
        for (let q = 0; q < hzRows.length; q += 1) { const c = hzRows[q], prev = q > 0 ? hzRows[q - 1] : null; if (prev && prev.realm === c.realm) continue;
          const xb = prev ? clamp((prev.qx + c.qx) / 2, left, right) : left, rm = st.realms[c.realm]; if (prev && xb > left + 4 && xb < right - 4) { const y = yAt(xb); pushLine(xb, y - 13, xb, y + 4, 0, 1, farC, 0.75 * K * maskAt(xb, y), 1); }
          if (!rm || !rm.name) continue; const sp = spriteFor('hzR' + rm.i, rm.name, ja ? 'w' : 'e', szR * d, null, 470, true); if (!sp) continue;
          const w = sp.w * szR / sp.px - 24 * szR / sp.px, x0 = Math.max(xb + 9, lastEnd + 26), cx = x0 + w / 2; if (x0 + w > right - 8) continue; lastEnd = x0 + w;
          pushLabel(cx, yAt(cx) - 14, szR, sp, 0, farC, 0.9 * K * maskAt(cx, yAt(cx) - 14), farC, 0, 0); } }
      /* the families: the faced one first (it always has its place), then the great ones where there is room; every other is a tick */
      const taken = [], order = hzRows.slice().sort((a, b) => (b.hz7 - a.hz7) || (a.tier - b.tier) || (Math.abs(a.qx - S.px) - Math.abs(b.qx - S.px)));
      for (const c of order) { const l = clamp(c.hz7, 0, 1), great = c.tier <= 2, x = clamp(c.qx, left + 6, right - 6), y = yAt(x), edge = smooth(left - 60, left + 26, c.qx) * (1 - smooth(right - 26, right + 60, c.qx)), m = maskAt(x, y);
        hzL[0] = lerp(farC[0], crd[0], l); hzL[1] = lerp(farC[1], crd[1], l); hzL[2] = lerp(farC[2], crd[2], l);
        pushLine(x, y - lerp(great ? 6 : 3.5, 9, l), x, y + 0.5, 0, lerp(0.8, 1.3, l), hzL, (great || l > 0.02 ? 0.9 : 0.5) * K * edge * m, 1);
        if (!great && l < 0.02) continue;
        const sz = lerp(sm ? 12.5 : 13.5, sm ? 16 : 18, l); if (l < 0.5 && taken.some((t) => Math.abs(t[0] - x) < sz * 0.5 + 12 + t[1])) continue;
        hzC[0] = lerp(txc[0], crd[0], l); hzC[1] = lerp(txc[1], crd[1], l); hzC[2] = lerp(txc[2], crd[2], l);
        const a = K * edge * m * (great ? lerp(0.86, 1, l) : l), sp = spriteFor('hz' + c.i + (l > 0.5 ? 'L' : ''), c.ch, 'k', (l > 0.5 ? 18 : 13.5) * d, null, 480, true), yl = y + sz * 0.5 + 8;
        if (sp) pushLabel(x, yl, sz, sp, 0, hzC, a, hzC, 0, 0);
        let half = sz * 0.5;
        if (l > 0.02) { pushLine(x - 9, yl + sz * 0.5 + 5, x + 9, yl + sz * 0.5 + 5, 0, 1.6, crd, l * K * edge * m, 1);   /* (the mark: a short stroke in the radical's red under the one family) */
          const nm = ja ? c.nameJa : c.gloss, nearK = l * smooth(52, 74, st.unit);   /* (its name beside it, from where the family's own title has left the picture) */
          if (nm && nearK > 0.02) { const szN = sm ? 11.5 : 12.5, spN = spriteFor('hzN' + c.i, nm, ja ? 'w' : 'e', szN * d, null, 470, true); if (spN) { const w = spN.w * szN / spN.px - 24 * szN / spN.px; pushLabel(x + sz * 0.5 + 9 + w / 2, yl + 1, szN, spN, 0, txc, 0.92 * nearK * K * edge * m, txc, 0, 0); half = sz * 0.5 + 9 + w; } } }
        taken.push([x, half]); }
    }
    // The optical centre can pass a different family on the way to the chart.
    // During that journey keep the verified origin (or shelf destination) in
    // light. The eye and records stay put. A travelling title adds no hit.
    function foldBearing(st, chart) {
      const flight = st.fly;
      if (!flight || !chart?.heading || chart.ready || chart.fanned || chart.forked || chart.enteringWords ||
          flight.tr || flight.arc || flight.thread ||
          !(Math.abs(flight.fz1 - flight.fz0) > .02) || st.sel >= 0 || st.word >= 0 ||
          st.ank || st.wv || st.wvOut || st.thread || st.diveZ > 0 || !(st.kk > .99)) return null;
      const ci = st.con1 >= 0 ? st.con1 : st.bearingCi;
      const home = chart.heading.origin;
      if (!Number.isInteger(ci) || ci < 0 || home?.ci !== ci ||
          (chart.bearing && chart.bearing.ci !== ci)) return null;
      const c = st.cons[ci];
      if (!c?.vis || !c.ok || c.i !== ci || !c.members?.length || !c.ch ||
          c.ch !== home.sign || [...c.ch].length !== 1) return null;
      const amount = Math.max(smooth(.02, .13, st.fzS), 1 - smooth(16, 23, st.unit));
      return amount > .01 ? { ci, amount } : null;
    }
    function foldLight(route, ci, natural) {
      return route ? lerp(natural, ci === route.ci ? 1 : 0, route.amount) : natural;
    }
    // One passive title, registered above its actual moving figure. No
    // clamping to the frame, alternate position, authored trail or hit.
    function foldSign(route, st) {
      if (!route || route.amount < .5 || nLab + 8 >= MAXL || nKno + 2 >= MAXK ||
          YG.n >= YG.x.length || YG.nn >= YG.nx.length) return null;
      const c = st.cons[route.ci];
      if (st.nHits.some(hit => hit.ci === c.i)) return null;
      for (let j = 0; j < st.nShown; j++) {
        const k = st.shown[j];
        if (st.con[k] === c.i && W.D.kanji[k]?.[0] === c.ch && st.ca[k] > .1) return null;
      }
      const cx = c.lx + c.fx + swX(c, 1), cy = c.ly + c.fy + swY(c, 1);
      const half = 18, lift = 24 + Math.max(8, c.figR * c.b7k * c.m);
      const y = cy - lift;
      if (!Number.isFinite(cx) || !Number.isFinite(y) || y < 96 || y + half > st.seaY - 16 ||
          cy > Math.min(st.seaY, S.H - S.foot - 8) || cy < 0 || cx < 0 || cx > S.W ||
          y + half > S.H - S.foot - 56 || !clearAt(cx, y, half) ||
          ygFree(cx, y, half, half) < .99) return null;
      const span = nativeSpan(y, half, S.W, S.small, S.mask);
      if (cx - half < span[0] || cx + half > span[1]) return null;
      const sign = cutPiece('rimS' + c.i, c.ch, 'k', 28, S.pal.text, true);
      if (!(sign?.w > 0 && sign.w <= half * 2)) return null;
      const alpha = .88 + .12 * smooth(.5, .95, route.amount);
      ygAdd(cx, y, half, half, 1);
      printPieces([sign], sign.w, 0, cx, y, alpha);
      return { x: cx, y, size: sign.size, alpha, anchorY: cy };
    }
    function entryInk(st, priority, handK, selK, quiet) {
      if (!quiet || st.word >= 0 || st.wv || st.wvOut || st.fzS >= .02 || st.fzTo >= .02)
        return 'none';
      if (priority >= 0) return st.entryK === priority && (priority === handK || priority === st.sel)
        ? 'hold' : 'none';
      return st.sel < 0 && selK < .01 && (!st.fly || st.fly.arrive === true) ? 'front' : 'none';
    }
    function entryHit(ca, cs, wvOn, warming, painted) {
      return ca >= 0.55 && cs >= 18 && !wvOn && (!warming || painted >= 0.55);
    }
    function drawStars(dt, A) {
      const st = star, D = W.D, pal = S.pal, tc = pal.text, mk = pal.mark, wm = pal.warm || pal.mark /* (round 2: what the leading family is tinted toward: the mark colour, except in 板, see sky.js) */, Wd = S.W, Hd = S.H, f = view.fwd, E = view.eye, d = S.dpr, ja = opt.lang === 'ja', fnow = S.frame, sm = S.small, stepA = dt / 0.28; st.lines = 0; st.nShown = 0;   // (stepA: whatever comes or goes takes at least a quarter of a second over it)
      ygReset(); const tF = S.reduced ? 0 : S.t; let wc0 = -1, wc1 = -1; if (st.word >= 0) { const ks = D.words[st.word][4].filter((k) => st.con[k] >= 0); if (ks.length) { wc0 = st.con[ks[0]]; wc1 = st.con[ks[ks.length - 1]]; } }   // (the families of a touched word's stars: both are lit)
      /* the sky's own colours and no others: its line colour for the figures and their names (lifted toward its text until it reads as light), its cream for the stars, cooler and fainter the deeper they stand, its gold for his words */
      { const h = hueC[0]; let k = 0.7; for (let t = 0; t < 5; t += 1) { h[0] = lerp(tc[0], pal.line[0], k); h[1] = lerp(tc[1], pal.line[1], k); h[2] = lerp(tc[2], pal.line[2], k); if (0.299 * h[0] + 0.587 * h[1] + 0.114 * h[2] > 0.55) break; k *= 0.6; } for (let q = 1; q < 8; q += 1) { hueC[q][0] = h[0]; hueC[q][1] = h[1]; hueC[q][2] = h[2]; } }
      st.stepA = stepA;
      /* how near the eye is: the length of one unit of the band on the wall straight ahead, in px (far: under 10; mid; near: over 55) */
      starUnit();
      if (st.lensAt === fnow) starLens(0, true); else starLens(dt);   // (in a frame in which the hand holds the sky the planes were decided before the hold was solved, see handStep: here they are only set out again for the eye as it now stands)
      /* what is never written on: the moon (with a margin; unless it has stepped back for a touched family), every seal and button with the strip between the seals and the frame, and the frame's own edges.
       * They take their room before anything else, so a character or a word that would lie there stays a point of light: nothing is half-written under a control or against the disc */
      if (LENS.mr > 0 && LENS.mk > 0.02) ygAdd(LENS.mx, LENS.my, LENS.mr + 9, LENS.mr + 9, LENS.mk);
      { const list = S.mask;
        if (list) for (const b of list) if (b[5] > 0.02) {
          // ygFree already adds 5% separation. Keep the three-pixel feather
          // in maskAt and the same measured rectangle in the spatial grid.
          ygAdd(b[0], b[1], b[2] + (b === edgeRail ? 0 : 8), b[3] + 8, b[5]);
        }
        const tb = S.toolsBox;
        if (tb && !edgeRail && W.toolsK > 0.02) {
          const x0 = tb[0] - tb[2] - 12;
          ygAdd((x0 + Wd) / 2, tb[1], (Wd - x0) / 2, tb[3] + 22, W.toolsK);
        }
        /* and the sea of clouds: from its top down nothing is written (type on white cloud is neither read nor gone); what stands there is a point of light until the eye lifts it clear */
        if (st.fzS < 0.3) { const a = cam.a + cam.yaw.x, E = view.eye, el = -0.225; stc[0] = E[0] + 20000 * Math.sin(a) * Math.cos(el); stc[1] = E[1] + 20000 * Math.sin(el); stc[2] = E[2] + 20000 * Math.cos(a) * Math.cos(el); st.seaY = sproj(stc, 0, sp4) ? sp4[1] : Hd; if (st.seaY < Hd) ygAdd(Wd / 2, (st.seaY + Hd) / 2 + 8, Wd / 2, (Hd - st.seaY) / 2, 1 - st.fzS / 0.3); } else st.seaY = Hd;   // (builder 4: also while a star is touched. Its ring of words keeps clear of the sea by its own layout, and no dimmed kanji is left standing on the cloud)
        const eg = sm ? 12 : 26; ygAdd(eg / 2, Hd / 2, eg / 2, Hd / 2, 1); ygAdd(Wd - eg / 2, Hd / 2, eg / 2, Hd / 2, 1); ygAdd(Wd / 2, (sm ? 40 : 30) / 2, Wd / 2, (sm ? 40 : 30) / 2, 1); }
      const unit = st.unit, far = 1 - smooth(8.5, 12, unit), near = smooth(42, 70, unit), sel = st.sel, selK = st.selS.x, selC = sel >= 0 ? st.con[sel] : st.con1, dimA = 1 - (W.web && W.web.wordOpen && W.web.wordOpen() ? 0.88 : 0.7) * S.dim.x /* (20 Dec) behind an open word the stars' writing steps further back, as it did behind the column view: no writing of the sky under the word's */, LK = LENS.K, tf = pal.textFar;
      /* the constellations in view: the one the eye faces (the one nearest the middle of the view: it leads), their figures, their names */
      st.wvP = !!(W.web && W.web.wordOpen && W.web.wordOpen());   /* (20 Dec) the page layer's word view is open (sky-web.js): behind it, as behind the star6 word's own view, the sky writes nothing; every kanji, word, kana word and name is a point of light, and no figure is drawn (wvOn, the field, the river, st.wvK) */
      st.nHits.length = 0; st.aHits.length = 0; let face = -1, fb = -2; let nFig = 0; const lim = visLim();   // (the families at the edge are drawn in toward the middle: the eye takes in a wider ring than the frame alone would hold)
      for (const c of st.cons) { c.vis = c.ok && visCos(c) > lim; if (c.vis && c.n > fb) { fb = c.n; face = c.i; } }
      if (st.leadCi >= 0 && LK > 0.5) face = st.leadCi; if (st.fzS > 0.5) face = -1; st.face = face;   // (the family that leads is the one the eye faces; in the farthest view no family is faced: all stand alike round the zenith)
      // Retain the near viewpoint across a fold. Neither a flyover nor a new
      // bearing is a family visit. Camera data never changes the chart's index.
      if (W.lens === 'star' && !st.fly && !st.wv && st.word < 0 && st.fzTo < 0.02 &&
          st.fzS < 0.02 && st.kk > 0.99 && unit > 12 && !W.web?.isOpen?.()) {
        const ci = selC >= 0 ? selC : st.leadCi;
        if (st.cons[ci]?.ok) st.bearingCi = ci;
      }
      const bearings = W.nightChart?.bearing;
      const passage = !NEXT && !S.reduced && !S.dead && !S.paused && st.fly && W.fonts &&
        W.lens === 'star' && S.dim.x < .02 && !hand.anc && !W.web?.isOpen?.()
        ? foldBearing(st, W.nightChart) : null;
      const distance = bearings ? smooth(0.20, 0.82, Math.max(st.fzS, far)) : 0;
      const chartNames = W.nightChart?.ready || (bearings && !bearings.overview);
      if (st.fzS > 0.3 && W.fonts && !W.nightChart?.ready && !bearings) {
        const alpha = A * dimA * smooth(0.3, 0.8, st.fzS);
        for (const rm of st.realms) {
          if (alpha < 0.55 || !sproj(rm.M, 0, sp3)) continue;
          const x = sp3[0], y = sp3[1];
          if (y < 110 || y > Hd - S.foot - 122) continue;
          const span = nativeSpan(y, 16, S.W, sm, S.mask);
          const primary = ja ? rm.ja : rm.en;
          const piece = primary && cutPiece('realm' + rm.i + (ja ? 'j' : 'e'), primary,
            ja ? 'w' : 'e', ja ? 18 : 15, tc);
          if (!piece || x - piece.w / 2 < span[0] || x + piece.w / 2 > span[1] ||
              !clearAt(x, y, piece.w / 2) || ygFree(x, y, piece.w / 2 + 4, 16) < 0.99) continue;
          ygAdd(x, y, piece.w / 2 + 4, 16, 1);
          printPieces([piece], piece.w, 0, x, y, alpha);
        }
      }
      /* (builder 4) the touched star, and the one just let go: each outranks every other and takes its room first. hull: the sky the touched star's ring of words takes (its open steps): every other
       * kanji and every name inside it is a point of light, so the ring stands in open sky. It is the layout's own measure, decided at the touch; it changes only when he opens a further step. */
      const ankK = st.ank ? st.ank.k : -1, CS_T = st.lay ? st.lay.cs : sm ? 70 : 104; let hullOn = false, hullX = 1, hullY = 1;
      for (const q of [sel, ankK]) if (q >= 0 && sproj(st.P, q * 3, sp3)) { const cq = st.cons[st.con[q]], fg = st.role[q] === 0, w = q === sel ? st.hold1 : st.hold0, csq = lerp(20, CS_T, w); if (!cq.ok) continue; if (fg) lpt(cq, sp3, 1); else lptD(cq, sp3, layOf(q), cq.mS); ygAdd(sp3[0], sp3[1], csq * 0.56, csq * 0.6, w, swF(cq, fg ? 1 : layOf(q)));
        if (q === sel && st.lay) { const s = clamp(st.lay.open, 1, st.lay.steps) - 1; st.selX = sp3[0]; st.selY = sp3[1]; { const out7 = ringOut(st.cs[q] || 0, st.lay.cs); hullX = (st.lay.hx[s] || 100) + out7; hullY = (st.lay.hy[s] || 100) + out7; } hullOn = st.fzS < 0.5; } }
      const wvOn = (!!st.wv || st.wvP) && st.fzS < 0.5; if (wvOn) hullOn = true;   // (star6) a word is open: the whole view is its room, so every kanji and every name is a point of light (see wordOpen)
      const inHull = (x, y) => hullOn && (wvOn || Math.pow((x - st.selX) / hullX, 4) + Math.pow((y - st.selY) / hullY, 4) < 1);
      const flyHide = !!(st.fly && st.fly.arc && st.fly.L > 0.15), thA = st.thread ? st.thread.a : -1, thB = st.thread ? st.thread.b : -1;   // (a long flight: between its two stars the sky is points of light and the lit thread; no stranger's character or name streaks past. They go as the eye begins to draw back and are written again when it has arrived)
      // A chart choice names an actual member when one exists. It takes the first
      // ordinary slot, without inheriting a held star's exemption from collision checks.
      const priority = sel >= 0 ? sel : (hand.anc?.k ?? ankK);
      const framed = sel < 0 && st.con1 >= 0 && !wvOn && !st.wvOut && !flyHide
        ? framedMember(st.cons[st.con1]) : -1;
      // While the sheet fills, give one real figure member and the short family
      // title their normal ink. Selection, hand anchors and deliberate dimming win.
      const warming = !SA.done || A < 0.97;
      const mode = entryInk(st, priority, hand.anc?.k, selK,
        W.fonts && st.kk > .99 && warming && S.dim.x < .02 && !W.web?.isOpen?.() &&
        !W.nightChart?.fanned && (!hand.anc || hand.anc.k === priority));
      const opening = mode === 'front';
      st.entryK = -1;
      const lastGuide = st.guideK;
      st.guideK = -1;
      const frontCi = selC >= 0 ? selC : st.leadCi;
      const front = opening ? framedMember(st.cons[frontCi]) : -1;
      const first = priority >= 0 ? priority : framed >= 0 ? framed : front;
      let attempted = false;
      let pendingTitle = null;
      for (const c of st.conOrder) { /* (in the order of rank, the larger families first: a lesser name gives way to a greater one) */ const to = c.i === selC || c.i === wc0 || c.i === wc1 ? 1 : 0; if (!c.vis) { c.lit.x = to; c.lit.v = 0; c.fx = 0; c.fy = 0; c.lw = to; continue; } spring(c.lit, to, 7, dt); if (Math.abs(c.lit.x - to) < 0.01) { c.lit.x = to; c.lit.v = 0; }   // (lit: a family he has touched. How much a family leads at rest, c.lead, is read from where it stands in the view, not from a clock)
        /* the family floats as one body: its stars, its figure, its words and its name together, slowly, each family in its own time and its own way (a swell that passes
         * round the ring, so neighbours go nearly together and never into each other). Inside a family nothing moves against anything else. The family of the touched star lies still. */
        famFloat(c, tF, selC);   // (a family that stands forward floats farther than one that has fallen back: the bodies drift against each other)
        const natural = c.lw = Math.max(c.lit.x, c.lead * (sel >= 0 && c.i !== selC ? 1 - selK : 1) * (1 - far));
        const carried = passage && c.i === passage.ci ? passage.amount : 0;
        const lit = foldLight(passage, c.i, natural), hc = hueC[c.realm & 7], tierA = Math.max(lit, c.tier <= 2 ? 1 : c.tier === 3 ? smooth(9, 12, unit) : smooth(42, 54, unit)); if (tierA < 0.02) continue;   // (lit: how much this family leads, 0..1.) At the far distance: the figures and names of the larger families only
        const fall = c.fall;   // how much light a family keeps as it falls back
        const la = Math.max(A, .95 * carried, opening && c.i === frontCi ? .48 : 0) * dimA * tierA * lerp(lerp(0.36, 0.8, far) * fall, 0.9, lit) * (1 - 0.3 * near * (1 - lit)) * (c.i !== selC ? 1 - 0.7 * selK : 1 - selK) * (1 - st.wvK) /* (star6: no stroke of a figure is drawn behind an open word) */, lw = lerp(1.0 + 0.4 * far, 1.15, lit);
        if (W.figRed) { const kr = smooth(0.1, 0.6, lit); figC[0] = lerp(hc[0], pal.cord[0], kr); figC[1] = lerp(hc[1], pal.cord[1], kr); figC[2] = lerp(hc[2], pal.cord[2], kr); } else { figC[0] = hc[0]; figC[1] = hc[1]; figC[2] = hc[2]; }   // full vermilion for the family that leads or holds a touched star; every other figure is a pale line at about a third
        if (wash) c.ink7 = smooth(0.3, 0.85, lit) * (1 - smooth(0.15, 0.5, st.fzS)) * (1 - smooth(W.inkN7[0], W.inkN7[1], c.uc));   /* (level-up, the next look: written for the family in front; not in the folded ring; thinning away as the eye comes nearer than the figure is large: by the family's own unit on the screen, 34 at the opening view, whatever rank it stands in; it is whole through the first spread and gone before the kanji stand a hundred px high) */
        if (c.figN >= 3) { if (la > 0.02) nFig += 1; if (lit > 0.3) for (let fq = 0; fq < c.fig.length; fq += 1) figStroke(c, fq, figC, la, lit, lw, fnow, stepA, true); for (let fq = 0; fq < c.fig.length; fq += 1) figStroke(c, fq, figC, la, lit, lw, fnow, stepA, false, carried); c.sAt = fnow; }   // (a family with fewer than three stars on its figure has no figure to draw: its bare joints would be stray strokes.) Each stroke of the radical is written, not ruled: see figStroke
        // At the chart scale its live seals carry the names. Before the
        // chart is available use the native signs, still at reading size.
        if (W.nightChart?.fanned || !W.fonts || flyHide || st.wv || st.wvOut || (W.web && W.web.wordOpen && W.web.wordOpen()) || !sproj(c.NF, 0, sp3)) continue;   /* (20 Dec) nor while a word is open in the page layer's word view */
        lpt(c, sp3, 1);
        let x = sp3[0] + c.fx + swX(c, 1), y = sp3[1] + 6 + c.fy + swY(c, 1);
        const zf = Math.max(st.fzS, far);
        if (c.i === selC && sel >= 0 && st.hold1 > 0) {
          const by = st.selY + hullY + 28 < Math.min(st.seaY - 25, Hd - S.foot - 170)
            ? st.selY + hullY + 28 : st.selY - hullY - 28;
          x = lerp(x, st.selX, st.hold1); y = lerp(y, by, st.hold1);
        }
        if (inHull(x, y)) continue;
        // A title belongs either to the ordinary view or to the family
        // actually in transit. Keep ordinary neighbouring signs untouched.
        if (passage && passage.amount >= .5 && c.i === st.leadCi && c.i !== passage.ci) continue;
        if (c.i === (selC >= 0 ? selC : st.leadCi) && zf < 0.5) {
          // The incoming word page will place its own title. Do not flash
          // a native caption over the roofs between these two owners.
          if (W.nightChart?.enteringWords) continue;
          const immediate = opening && c.i === frontCi;
          const alpha = (immediate ? st.kk : A) * dimA * natural * (1 - smooth(0.08, 0.48, zf));
          if (carried >= .5 && alpha < .60) continue;
          if ((framed >= 0 && first === framed && c.i === st.con1) || (immediate && first >= 0))
            pendingTitle = { c, x, y, alpha, immediate };
          else familyLine(c, x, y, alpha, null, immediate);
          continue;
        }
        if (carried >= .5 || sel >= 0 || (zf >= 0.3 && chartNames) || (sm && zf < 0.3) ||
            !clearAt(x, y, 14) || ygFree(x, y, 15, 16) <= 0.96) continue;
        const sign = cutPiece('cnG' + c.i, c.ch, 'k', 18, NEXT && c.i === st.from7 ? pal.cord : tc);
        const alpha = A * dimA * tierA * lerp(0.76, 1, lit);
        if (!sign || alpha < 0.03) continue;
        ygAdd(x, y, 15, 16, 1);
        printPieces([sign], sign.w, 0, x, y, alpha);
        if (alpha > 0.55) st.nHits.push({ ci: c.i, x, y, w: 30, h: 32 });
      }
      /* the words: the learner's own as the lit lines of his sky, and every word of the touched star (their lines lie under the stars) */
      drawStarWords(A * dimA, unit, false);
      /* Keep a point until the character fits. Draw the held character first. */
      st.hits.length = 0; const big = SA.px * 1.2 / d, pm = st.pm, farK = Math.max(smooth(7.5, 10.5, unit), st.selA), tNow = S.reduced ? 0 : S.t;   // (from far off every star is a point, also where the wide view enlarges the edges)
      let capsDone = false, onMoon = 0, nSP = 0;
      for (let q = first >= 0 ? -1 : 0; q < st.order.length; q++) {
        if (q === 0 && pendingTitle) {
          const line = pendingTitle;
          familyLine(line.c, line.x, line.y, line.alpha, line.ink, line.immediate);
        }
        const k = q < 0 ? first : st.order[q], o = k * 3;
        if (q >= 0 && k === first) continue;
        if (q >= 0 && !capsDone && st.role[k] !== 0) { starCaps(unit); capsDone = true; }
        const c = st.cons[st.con[k]], fig = st.role[k] === 0; if (!c.ok || !sproj(st.P, o, sp3)) { st.ss[k] = 0; continue; } if (fig) lpt(c, sp3, 1); else lptD(c, sp3, layOf(k), c.mS); const x = sp3[0], y = sp3[1], up = st.u * sp3[2]; st.sx[k] = x; st.sy[k] = y; st.ss[k] = up;   // (where it is seen: at its family's depth)
        if (x < -40 || x > Wd + 40 || y < -40 || y > Hd + 40) { st.cs[k] = 0; continue; }
        const m = st.mag[k], lit = c.lw, isSel = k === sel, mate = pm[k] >= fnow - 1, z = up / 26, fall = c.fall;
        const isAnk = k === ankK, hush = isSel || isAnk || mate ? 1 : 1 - 0.7 * selK;   // a star is touched: every kanji that is neither it nor a partner in one of its shown words falls to about 30% light (builder 4: its own family too)
        const en = isSel ? st.hold1 : isAnk ? st.hold0 : 0; let cs = starSize(k, up, c.m) * (fig ? 1 : lerp(1.2, 0.42, smooth(0.9, 4.4, st.df[k]))); if (cs > CAP && !isSel) cs = CAP;   /* (star7: a touched or framed kanji is as large as it is near, like every other: a touch flies the eye to where that is its framed size, see starGo. Nothing is drawn at a size it does not have) */ if (st.ownK[k]) st.ownK[k] -= 1; st.cs[k] = cs;
        const sel1 = isSel || isAnk, eK = edgeK(x, y), mK = sel1 ? 1 : moonK(x, y, Math.max(3, cs * 0.5 * st.ca[k]));
        const ps = (fig ? 1.9 + 2.3 * m : 1.2 + 1.7 * m) * clamp(Math.pow(z, 0.32), 0.62, 1.8), pa = Math.min(1, (fig ? 0.62 + 0.38 * m : 0.3 + 0.45 * m) * (0.85 + 0.4 * lit)) * hush * A * dimA * Math.sqrt(fall) * mK;   // (a point of light loses less than writing does as its family falls back: the far sky stays a dust of stars)
        // Claim the actual moving footprint, including the seal and fading ink.
        // A retreating letter yields to an earlier, brighter owner before touching it.
        const fS = swF(c, fig ? 1 : layOf(k));
        starFloat(k, c, fig, up, en, tNow, fl2);
        st.dx[k] = fl2[0] + LENS.bx * fS; st.dy[k] = fl2[1] + LENS.by * fS;
        const X = x + st.dx[k], Y = y + st.dy[k];
        const seal = W.figRed && W.radM?.[k] === '1' && Math.max(c.lead, c.lit.x, en) > 0.02;
        const half = cs * (seal ? 0.69 : 0.51) + 1;
        const root = k === priority && !wvOn;
        const early = !attempted && fig && cs >= 28 &&
          ((opening && c.i === frontCi) || (mode === 'hold' && k === priority));
        const usable = cs >= 18 && (isSel || ((SA.done || early) && clearAt(X, Y, half)));
        const room = usable && (root || ygFree(X, Y, half, half) > 0.96);
        const rank = Math.min(1, (fig ? 0.84 + 0.16 * m : 0.4 + 0.2 * m + 0.3 * smooth(12, 22, cs))
          * (0.9 + 0.3 * c.lit.x)) * fall;
        const behind = hullOn && (inHull(X, Y) || (!wvOn &&
          Math.pow(Math.max(0, Math.abs(X - st.selX) - half) / hullX, 4) +
          Math.pow(Math.max(0, Math.abs(Y - st.selY) - half) / hullY, 4) < 1));
        const wantedInk = room && (isSel || (farK > 0.5 && !behind
          && !(sel >= 0 && !isAnk && !mate && selK > 0.3 && cs > 0.45 * (st.cs[sel] || 1e9))
          && !(!root && flyHide && k !== thA && k !== thB)
          && (root || isAnk || mate || st.ownK[k] > 0 || rank > (st.on[k] ? WR_OFF : WR_ON))
          && (st.on[k] || cs >= 18.6)));
        // Request type only after ordinary size, rank and clearance have passed.
        // A missed allocation never becomes a hit on an unfinished atlas cell.
        if (early && wantedInk) attempted = true;
        const cutNow = early && wantedInk && !SA.done
          ? spriteFor('st' + k, D.kanji[k][0], 'w', Math.min(cs * d, CUT_MAX), radMarks(k), 2600, 2)
          : null;
        const on = wantedInk && (!early || SA.done || !!cutNow);
        const leadReady = early && on;
        st.on[k] = on ? 1 : 0;
        const ca = st.ca[k] = leadReady ? 1 : visibleInk(st.ca[k], st.caAt[k], fnow, stepA * (flyHide ? 2.6 : 1),
          cs, on, room && (root || !behind) && (!early || SA.done || !!cutNow));
        st.caAt[k] = fnow;
        if (ca > 0.01) {
          ygAdd(X, Y, half, half, 1);
          if (q < 0 && pendingTitle) pendingTitle.ink = { y: Y, half };
          if (X > 12 && X < Wd - 12 && Y > 12 && Y < Hd - 12) st.shown[st.nShown++] = k;
        }
        { const dk = Math.max(clamp((st.dep[k] - 0.3) / 0.7, 0, 1) * 0.8, c.cool * 0.85), gw = c.lead * (fig ? 0.52 : 0.22) * (1 - dk); starCol[0] = lerp(lerp(tc[0], tf[0], dk), wm[0], gw); starCol[1] = lerp(lerp(tc[1], tf[1], dk), wm[1], gw); starCol[2] = lerp(lerp(tc[2], tf[2], dk), wm[2], gw);
          const dkW = Math.min(dk, WR_DK), gwW = c.lead * (fig ? 0.52 : 0.22) * (1 - dkW); kanC[0] = lerp(lerp(tc[0], tf[0], dkW), wm[0], gwW); kanC[1] = lerp(lerp(tc[1], tf[1], dkW), wm[1], gwW); kanC[2] = lerp(lerp(tc[2], tf[2], dkW), wm[2], gwW); }   /* (round 2: starCol is the point's colour, as cool as it was; kanC is the ink the character is written in, never more than WR_DK of the way to the far ink) */   // (cooler the deeper it stands in its family, and the farther its family has fallen back; the family that leads is written in the old sky's warm cream-gold: its text colour carried about halfway to its gold, as that sky writes its nearest words)
        // A bearing is vermilion, a visited family is warm, a suggestion stays plain.
        // A real figure keeps its brighter joints, with dimmer field stars behind it.
        const wide = Math.max(st.fzS, far);
        const outline = fig && c.figN >= 3 && c.tier <= 2;
        let pointSize = ps * (1 + wide * (outline ? .09 : -.09));
        let pointAlpha = pa * (1 - wide * (outline ? 0 : .27));
        if (distance && ca < 0.99) {
          const here = c.i === bearings.ci, visited = bearings.seen(c.i);
          const gain = here ? 1.75 : visited ? 1.32 : 0.86;
          pointSize *= lerp(1, gain, distance);
          pointAlpha *= lerp(1, here || visited ? 1.25 : 0.82, distance);
          if (here || visited) {
            const tone = here ? pal.cord : wm;
            for (let i = 0; i < 3; i++) starCol[i] = lerp(starCol[i], tone[i], distance * 0.9);
          }
        }
        if (ca < 0.99) { pushPt(X, Y, pointSize, starCol, pointAlpha * (1 - ca) * maskAt(X, Y) * (tNow ? 1 + 0.16 * Math.sin(tNow * (0.6 + 1.5 * st.ph[k * 2]) + st.ph[k * 2 + 1] * 6.2832) : 1), 0); if (ca < 0.5 && pointAlpha > 0.05 && x > 0 && x < Wd && y > 0 && y < Hd - S.foot) nSP += 1; }   // (a written star shows no point: nothing shines through the openings of its character)
        let painted = 0;
        if (ca > 0.01) { const al = painted = Math.max(WR_AL, Math.min(1, (fig ? 0.84 + 0.16 * m : 0.4 + 0.2 * m + 0.3 * smooth(12, 22, cs)) * (0.9 + 0.3 * c.lit.x) + en + (mate ? 0.3 : 0)) * lerp(fall, 1, en)) * hush * ca * (leadReady ? st.kk : A) * dimA * eK * mK; let sp = cutNow, col = kanC;   /* (round 2) what is written is written at full strength: see WR_ON */
          if (en > 0) { anK[0] = lerp(kanC[0], lerp(tc[0], mk[0], 0.62), en); anK[1] = lerp(kanC[1], lerp(tc[1], mk[1], 0.62), en); anK[2] = lerp(kanC[2], lerp(tc[2], mk[2], 0.62), en); col = anK; }   // (the touched kanji keeps its warm gold: the leader's cream-gold carried a little further toward the sky's gold)
          const rm = radMarks(k); if (!sp && (en > 0 || cs * d > 168)) { const q7 = Math.pow(1.1, Math.ceil(Math.log(Math.max(en > 0 ? CS_T : 12, cs)) / Math.log(1.1) - 1e-6)); sp = spriteFor('st' + k, D.kanji[k][0], 'w', Math.min(q7 * d, CUT_MAX), rm, 2600, en > 0 ? 2 : 1); }   /* (star7: a large kanji is cut at the size it is drawn, a tenth at a time as it grows: never a small picture stretched) */ else if (!sp && (cs > big || (rm && W.figRed && cs >= 11 && Math.max(c.lead, c.lit.x) > 0.04))) sp = spriteFor('st' + k, D.kanji[k][0], 'w', cs * d, rm, 300 + cs, 0);   // (one picture of the touched kanji, cut once at the size it will reach: it is never cut again while it grows. 2026-11-24: in the family that leads the smaller stars are cut too, and not taken from the sheet of the stars, so that every one of them shows its radical)
          /* (2026-11-24) the radical's own strokes are written in the figure's red wherever the figure itself is: in the family that leads and in a touched star. So the red line in the sky and the
           * red part of each character are seen to be one thing. A family that has fallen back is written in its one ink (the mark is then the ink itself). */
          const two = !!(sp && rm), redK = two ? clamp(Math.max(en, c.lead, c.lit.x) * 1.25, 0, 1) * (W.figRed ? 1 : 0) : 0; if (two) { radC[0] = lerp(col[0], pal.cord[0], redK); radC[1] = lerp(col[1], pal.cord[1], redK); radC[2] = lerp(col[2], pal.cord[2], redK); const nb = redK * radNear(); if (nb > 0) { const am = lerp(0.55, 1, en) * nb; bodC[0] = lerp(col[0], lerp(tf[0], mk[0], en), am); bodC[1] = lerp(col[1], lerp(tf[1], mk[1], en), am); bodC[2] = lerp(col[2], lerp(tf[2], mk[2], en), am); col = bodC; } }   /* (2026-11-25: 朱 and 板, see radNear. At rest the rest of the character falls back toward the far ink; in a touched character it takes the look's full mark colour, so white stands against gold, or against red) */
          const seal7 = two && W.radM[k] === '1' ? redK : 0;   // (star7, 27 Nov) the kanji that IS its family's radical (132 of them): a vermilion seal, the character cut light into it
          if (seal7 > 0.02) { const h7 = cs * (0.66 - 0.07 * en), yS = Y + cs * 0.02, rn7 = radNear();   /* (touched, it is a little closer round its character: the line that says what it is stands just beneath. rn7: in the two looks whose radical is shell white the seal is the sky's own dark ink and the character stands white in it) */
            sealC[0] = lerp(lerp(pal.cord[0], 0.84, 0.5), pal.c[0][0], rn7); sealC[1] = lerp(lerp(pal.cord[1], 0.25, 0.5), pal.c[0][1], rn7); sealC[2] = lerp(lerp(pal.cord[2], 0.18, 0.5), pal.c[0][2], rn7);   // (halfway from the look's own red to one deep vermilion: in a look whose red is pale the seal keeps its weight)
            relief.seal(c, X, yS, h7, up / st.u, al * seal7);
            pushLine(X - h7 * 1.06 + 1.5, yS + cs * 0.06, X + h7 * 1.06 + 1.5, yS + cs * 0.06, 0, 2.12 * h7, pal.c[0], 0.4 * al * seal7, 0.2, -4, 0, 1, 2.12 * h7);   // (its shade: the seal lies a little off the sky)
            pushLine(X - h7, yS, X + h7, yS, 0, 2 * h7, sealC, al * seal7, 1, -4, 0, 1, 2 * h7);
            radC[0] = lerp(radC[0], tc[0], seal7); radC[1] = lerp(radC[1], tc[1], seal7); radC[2] = lerp(radC[2], tc[2], seal7); }
          if (!sp) { STC.u = (k % SA.cols) * SA.cell; STC.v = Math.floor(k / SA.cols) * SA.cell; } if (seal7 < 0.5) pushKno(X, Y, cs, sp, sp ? null : STC, al);
          if (cs >= 15 && (en > 0 || (fig && c.lead > 0.04))) { const sa = (sp ? 0.66 : 1) * al * smooth(15, 24, cs) * Math.max(en, fig ? c.lead : 0); pushLabel(X, Y + cs * 0.015, cs * 1.035, sp, 0, pal.c[0], sa, two ? pal.c[0] : mk, two ? sa : 0, 3.0, sp ? null : STC); }
          else if (!sel1) { const sa = (sp ? 0.6 : 0.9) * al; pushLabel(X, Y + cs * 0.015, cs * 1.035, sp, 0, pal.c[0], sa, two ? pal.c[0] : mk, two ? sa : 0, 3.0, sp ? null : STC); }   /* (round 2) every other written kanji has the same soft shade of the sky's own ink close under it, */
          if (!sel1) inkUnder(X, Y, cs * 0.9, cs * 0.94, cs * 0.55, col, al);   /* and where the sky behind it is still too light (a cloud, the band over the sea), that patch of sky is held down: see inkUnder */   /* (star6: also under the leading family's smaller figure kanji, which are written from the sheet of the stars: they stand lowest, where the sky is lightest, and had no ground. Theirs is laid full, because a small character's shade is thinner) */   // the old sky's soft ground of its own ink directly under its nearest letters: on it the gold reads as light
          if (seal7 < 0.02 && (fig || sel1)) relief.cut(c, X, Y, cs, up / st.u, sp, two, redK,
            al * Math.max(c.lead * (1 - selK), en));
          pushLabel(X, Y, cs, sp, 0, col, al, two ? radC : mk, two ? al : 0, (1 - en) * 0.15 * c.cool, sp ? null : STC); }   // (what has fallen back is smaller and a little cooler: distance, not dimness. Round 2: it was also drawn soft, 0.6 of a step of the type's own blur; at 17 px that took a far kanji's strokes down to grey, 3.2 to 1 on dark sky. A trace of it is left)
        if (sel >= 0 && c.i === selC && ca > 0.3 && LENS.mr > 0 && Math.hypot(x - LENS.mx, y - LENS.my) < LENS.mr + cs * 0.45) onMoon += 1;
        if (entryHit(ca, cs, wvOn, warming, painted)) {
          st.hits.push(k);
          if (leadReady) st.entryK = k;
          if (sel < 0 && fig && !st.wvOut && c.i === frontCi && cs >= 28 && painted >= .8 &&
              (st.guideK < 0 || lastGuide === k) && clearAt(X, Y, half) && st.words[k]?.length)
            st.guideK = k;
        }
      }
      /* the moon hides what is behind it (moonK). Only the family of a touched star, when it stands before the moon, makes the moon step back, so that what he touched can be read whole */
      if (wvOn && st.wv && LENS.mr > 0 && wordOnMoon(st.wv)) onMoon += 1;   // (star6: and when an open word's writing would stand before the moon)
      if (hullOn && !wvOn && LENS.mr > 0 && Math.pow((st.selX - LENS.mx) / (hullX + LENS.mr), 4) + Math.pow((st.selY - LENS.my) / (hullY + LENS.mr), 4) < 1) onMoon += 1;   // (and when the touched star's ring of words would stand before the moon)
      spring(st.moonS, onMoon ? 1 : 0, 3.2, dt); if (S.reduced) { st.moonS.x = onMoon ? 1 : 0; st.moonS.v = 0; } S.moonH = clamp(st.moonS.x, 0, 1) * st.kk;
      drawStarWords(A * dimA, unit, 1); drawStarField(A * dimA, unit, 1 - 0.72 * distance, opening ? front : -1); drawRiver(A * dimA, unit, 1 - 0.78 * distance);
      { let kIn = 0; for (let q = 0; q < st.nShown; q += 1) { const k = st.shown[q]; if (st.sx[k] > 0 && st.sx[k] < Wd && st.sy[k] > 0 && st.sy[k] < Hd - S.foot) kIn += 1; }   // what the frame holds, for whoever measures it: lights (points of words, of stars, of the river) and what can be read (characters, words, kana, names)
        W.starStats = { lights: st.nLight + nSP + river.nPt, wordLights: st.nLight, starLights: nSP, riverLights: river.nPt, kanji: kIn, words: st.nWrit, kana: river.nOn, names: st.nHits.length, readable: kIn + st.nWrit + river.nOn + st.nHits.length, figures: nFig, points: nPts, lead: st.leadCi >= 0 ? st.cons[st.leadCi].key : '', mids: [st.midA, st.midB].map((q) => (q >= 0 ? st.cons[q].key : '')).join('') }; }
      // Distinct from countable text and selectable cells. A test can
      // distinguish an occluded bearing from a wrongly attributed one.
      if (passage) W.starStats.fold = { ci: passage.ci, amount: passage.amount, mark: foldSign(passage, st) };
      if (NEXT) starHorizon(A);
      diveDraw();
      st.bandCi = -1;   // (no ruler on the horizon: the sea of clouds is the horizon, and a family's name is written once, under its figure)
    }
    /** The whole language at rest: every word is a light near its home star. Whether it is a point or can be read
     * depends only on where the eye is: it is written from about 10 px, where it has room (it gives way to every
     * star's character, to the touched star's words, and to the words before it in the fixed order of rank). From far
     * off the rarer words fall away first, so the figures stay clear. His own words are gold and a little larger.
     * Each floats a little round its resting place; what is drawn is decided from the resting place alone. */
    /* (round 2) WRITTEN, OR A POINT: BY ITS LIGHT TOO. At rest the sky showed depth by writing things paler: the families beside the leader at 60 to 85% strength in a cool far ink, the far families at 30 to
     * 55%. Pale writing is neither read nor gone (it measured 1.4 to 3.6 to 1), and it was most of what stood outside the leading family. The rule now, for every kanji, word, kana word and family name
     * that is written while nothing is touched: it is written at full strength (WR_AL), in an ink that is at most WR_DK of the way from the look's text to its far ink, with the sky's own shade under it
     * where the sky is too light (inkUnder), or it is a point of light. Which of the two is decided by the light the old sky would have given it (its rank, its size, how far its family has fallen back):
     * from WR_ON it is written, and it stays written down to WR_OFF, so nothing trembles at the limit. Depth is now told by size, by how many things are written, and by a slightly cooler, softer ink,
     * not by dimness. Writing also never stands half-faded at the frame's edge or beside the moon: there it is a point (clearAt). A touch still makes everything else step back to 30%: that is a
     * moment of looking at one thing, not the sky at rest. Measured in all eleven looks by tools/rest_contrast.mjs. */
    const WR_ON = 0.42, WR_OFF = 0.38, WR_AL = 0.96, WR_DK = 0.24, kanC = [1, 1, 1];
    const clearAt = (x, y, r) => edgeK(x, y) * moonK(x, y, r) > 0.96 && Math.min(maskAt(x - r, y), maskAt(x + r, y), maskAt(x, y)) > 0.985;   // (clear of the frame's soft edge, of the moon's rim, and of the soft room round the seals and buttons, where writing slides under letter by letter)
    const wordLight = (wi, ws, j, cap, capE, own, c) => (own ? 1 : lerp(lerp(0.52, 0.84, smooth(6.5, 11.5, ws)) * (0.8 + 0.2 * star.wC[wi]), j ? 0.74 : 0.94, capE)) * (cap || own ? c.fall : Math.sqrt(c.fall));   // the light the old sky gave a word: by its size and how common it is, or by its place beneath a star; less as its family falls back
    const wCol = [1, 1, 1], W_MIN = 10.4;   // (builder 4) the least size at which a word is written: it comes at 10.6 px and stays down to 10. Below that it is a point of light: nothing written rests under 10 px
    /** The commonest word of every figure star in view takes its room beneath its star: after the figure stars'
     * characters, before the field stars' (so a field star gives way to it and stays a point). In the order of rank. */
    function starCaps(unit) {
      const st = star, fnow = S.frame, Wd = S.W, Hd = S.H, keepW = 1 - st.selS.x; if (!W.fonts || unit < 12 || keepW < 0.02) return;
      for (let q = 0; q < st.order.length; q += 1) { const k = st.order[q]; if (st.role[k] !== 0) break; const l = st.homed[k]; if (!l.length || k === st.sel || !(st.ss[k] > 0) || st.layMark[l[0]]) continue; if (st.sx[k] < -60 || st.sx[k] > Wd + 60 || st.sy[k] < -60 || st.sy[k] > Hd + 60) continue;
        capGeom(k, 0);
        const wi = l[0], ws = capG[2], c = st.cons[st.con[k]], own = W.front[wi] === 1;
        const x = capG[0], y = capG[1], hw = capG[3], hh = capG[4];
        const canRead = ws >= 18 && st.ca[k] > 0.5 && !st.wv && !st.wvOut && keepW > 0.5
          && st.fzS < 0.3 && y < Hd - S.foot - 8 && clearAt(x, y, hw);
        const free = canRead && ygFree(x, y, hw, hh) > 0.96;
        const on = free && (own || wordLight(wi, ws, 0, true, capG[5], false, c) > (st.won[wi] ? WR_OFF : WR_ON));
        st.won[wi] = on ? 1 : 0;
        // A negative value also bars the outgoing ink. Zero keeps its space
        // while the previous frame's visible word is still fading out.
        st.capW[k] = !free ? -1 : on ? 1 : 0;
        st.capAt[k] = fnow;
        if (free && (on || (st.waAt[wi] === fnow - 1 && st.wa[wi] > 0.01))) ygAdd(x, y, hw, hh, 1);
      }
    }
    /* the place and size of the first (j = 0) or second word written beneath figure star k: x, y, size, half width, half height. The first stands
     * just clear of its star's character (by the same measure of room that everything here keeps), the second just clear of the first. */
    const capG = [0, 0, 0, 0, 0, 1];
    const dustK = (up) => 0.944 * Math.pow(Math.min(up, 68) / 21, 0.12) * Math.pow(Math.max(1, up / 68), 0.7);   // (star7) how large a word of the dust is written, by how near it is (up: px to one unit there): Star Sky 6's sizes at the resting distance for the wall (21) and for the family that stands forward (68), and growing as that sky's did when the eye comes nearer still
    function capGeom(k, j) {
      const st = star, selK = st.selS.x, l = st.homed[k], c = st.cons[st.con[k]], m = c.m, capK = 1.6245 * Math.pow(Math.min(st.ss[k], 68) / 68, 0.7) * Math.pow(Math.max(1, st.ss[k] / 68), 0.42) * (0.74 + 0.26 * st.rf[k]) * (1 + 0.1 * c.lit.x * (1 - selK)) * (st.sel < 0 ? 1 : 1 - 0.18 * selK);   // (a word is written by how far forward its family stands and by the rank of its star: about 18 px under the leading family's commonest kanji, about 10 px two families out, a point beyond)
      const s0 = Math.max(st.cs[k] >= 26 ? 18.8 : 0, 11 * capK * (W.front[l[0]] === 1 ? 1.08 : 1));
      const h0 = s0 * 0.55 + 1, rad = W.figRed && W.radM?.[k] === '1';
      const y0 = st.sy[k] + st.dy[k] + 1.1 * (lerp(4, st.cs[k] * (rad ? 0.7 : 0.52), st.ca[k]) + h0) + 2;
      capG[0] = st.sx[k] + st.dx[k];
      if (!j) { capG[1] = y0; capG[2] = s0; capG[3] = st.wl[l[0]] * s0 * 0.52 + 3; capG[4] = h0; }
      else { const s1 = 8.7 * capK * (W.front[l[1]] === 1 ? 1.08 : 1), h1 = s1 * 0.55 + 1; capG[1] = y0 + 1.1 * (h0 + h1) + 0.6; capG[2] = s1; capG[3] = st.wl[l[1]] * s1 * 0.52 + 3; capG[4] = h1; }
      /* a family of the far plane carries no words beneath its stars: there these two are dust like the rest, at their own places round the star, and they come in under the star as the family comes forward (capE: 0 dust, 1 beneath the star) */
      const e = c.capE; capG[5] = e; if (e < 0.999) { const wi = l[j]; if (sproj(st.wP, wi * 3, sp4)) { lptD(c, sp4, 0.6, c.mD); const sd = (10 - 0.42 * j + 0.22 * W.lvl[wi]) * dustK(st.u * sp4[2]) * (W.front[wi] === 1 ? 1.25 : 1);
          capG[0] = lerp(sp4[0], capG[0], e); capG[1] = lerp(sp4[1], capG[1], e); capG[2] = lerp(sd, capG[2], e); capG[3] = st.wl[wi] * capG[2] * 0.52 + 3; capG[4] = capG[2] * 0.55 + 1; } }
      return capG;
    }
    function drawStarField(A, unit, dust = 1, firstInk = -1) {
      const st = star, D = W.D, pal = S.pal, tc = pal.text, tf = pal.textFar, mk = pal.mark, wm = pal.warm || pal.mark, d = S.dpr, fnow = S.frame, Wd = S.W, Hd = S.H, t = S.reduced ? 0 : S.t, selK = st.selS.x, wP = st.wP, far = smooth(5, 9.5, unit), selC = st.sel >= 0 ? st.con[st.sel] : -1, dome = st.fzS, foot = Hd - S.foot;
      st.fHits.length = 0; let nLight = 0, nWrit = 0;
      for (const c of st.conOrder) { if (!c.vis) continue; const hushC = 1 - 0.62 * selK, small = 1;   // a star is touched: every other word steps back, dimmer and smaller than the touched star's own words
        /* in three turns, so that rank and not the order of the list settles who has room: first the commonest word of every figure star, written
         * close beneath its star (the words he reads at the first glance); then each figure star's second word beneath that; then all the other words, at their places round their stars */
        for (let pass = 0; pass < 3; pass += 1) for (const k of c.members) { const l = st.homed[k]; if (!l.length || !(st.ss[k] > 0)) continue; const kx = st.sx[k], ky = st.sy[k]; if (kx < -170 || kx > Wd + 170 || ky < -170 || ky > Hd + 170) continue;
          const fig = st.role[k] === 0, cap = pass < 2; if (cap && (!fig || k === st.sel)) continue; const gradeW = fig ? 1 : lerp(1, 0.56, smooth(0.9, 4.2, st.df[k]));
          for (let j = cap ? pass : fig ? 2 : 0, je = cap ? Math.min(l.length, pass + 1) : l.length; j < je; j += 1) { const wi = l[j], cw = st.wC[wi], own = W.front[wi] === 1, fa = own || far >= 0.99 ? 1 : clamp((cw - 0.75 * (1 - far)) / 0.15 + 1, 0, 1); if (fa < 0.02) continue;
            let x, y, up, cws = 0, chw = 0, chh = 0; if (cap) { up = st.ss[k]; capGeom(k, j); x = capG[0]; y = capG[1]; cws = capG[2]; chw = capG[3]; chh = capG[4]; } else { if (!sproj(wP, wi * 3, sp3)) continue; lptD(c, sp3, 0.6, c.mD); x = sp3[0]; y = sp3[1]; up = st.u * sp3[2]; }   // (the dust of words stands deepest in its family: it shifts least under the pointer)
            if (x < -20 || x > Wd + 20 || y < -20 || y > Hd + 20) continue;
            // The field can still be fading in behind an already readable
            // first star. Its own admitted word belongs to the star's ink.
            const firstWord = cap && j === 0 && k === firstInk && st.ca[k] > 0.95 &&
              st.capAt[k] === fnow && st.capW[k] > 0.5;
            const mark = st.layMark[wi], gone = mark === 1 ? st.selA : mark === 2 && st.prev ? st.prev.a : 0,
              aB = (firstWord ? st.kk : A) * hushC * fa * (1 - gone) * moonK(x, y, 5), a0 = aB * (cap || own ? c.fall : Math.sqrt(c.fall)); if (a0 < 0.02) continue;   // (a word of the touched star is written once, on its line. The dust loses less light than writing does as its family falls back: the far sky stays full of lights)
            /* how large it would be written. A word beneath a figure star: by its star (capGeom). His own: a little larger than its neighbours. Every other word is the dust of its family: small, by how common it is,
             * how far forward its family stands and how near the eye is; a field star's words are smaller the farther that star stands from the figure's strokes, so the eye coming nearer finds the figure's own words first */
            const ur = up / c.m, ws = cap ? cws : (own ? 10.9 * Math.pow(up / 21, 0.6) : (10 - 0.42 * Math.min(j, 8) + 0.22 * W.lvl[wi]) * dustK(up) * gradeW) * small, hw = cap ? chw : st.wl[wi] * ws * 0.52 + 2, hh = cap ? chh : ws * 0.58 + 1.5; let la = 0;
            if (!cap) { if (t) { const amp = Math.min(0.085 * up, 2.2), p = wi * 2; x += amp * Math.sin(t * (0.17 + 0.09 * st.wph[p + 1]) + st.wph[p] * 6.2832); y += amp * Math.cos(t * (0.21 + 0.08 * st.wph[p]) + st.wph[p + 1] * 6.2832); } x += c.fx * 0.45 + swX(c, 0.6); y += c.fy * 0.45 + swY(c, 0.6); }   // (a word beneath a star floats with that star; the others each on their own, with periods of 24 to 37 s, and less than half as far with their family: the dust drifts behind the figure)
            if (W.fonts) {
              const held = cap && j === 0 && st.capAt[k] === fnow, pad = cap ? 0 : 2.4;
              const capE = cap ? capG[5] : 0;
              const eligible = ws >= 18 && !st.wv && !st.wvOut && !st.wvP && selK < 0.5 && !mark
                && y < foot - 8 && (own || dome < 0.3)
                && (cap ? st.ca[k] > 0.5 : own || (st.on[k] === 1 &&
                  j < (fig ? 2 + Math.floor((st.cs[k] - 20) / 10) : Math.floor((st.cs[k] - 9) / 7))))
                && clearAt(x, y, hw);
              const free = eligible && (held ? st.capW[k] >= 0 : ygFree(x, y, hw + pad, hh + pad) > 0.96);
              const on = free && (held ? st.capW[k] > 0.5 :
                (!cap || j === 0 || LENS.K < 0.3 || capE < 0.5 || c.lw > (st.won[wi] ? 0.4 : 0.6))
                && (own || wordLight(wi, ws, j, cap, capE, false, c) > (st.won[wi] ? WR_OFF : WR_ON)));
              st.won[wi] = on ? 1 : 0;
              la = st.wa[wi] = visibleInk(st.wa[wi], st.waAt[wi], fnow, st.stepA, ws, on, free);
              st.waAt[wi] = fnow;
              if (!held && la > 0.01) ygAdd(x, y, hw + pad, hh + pad, 1);
            }
            /* its colour: his own words in the sky's gold; the words beneath the leading family's stars warm, toward that gold; the dust by how common the word is (the commonest warm white, the rare ones the sky's far blue), cooler as its family falls back */
            const lv = W.lvl[wi], capE = cap ? capG[5] : 0, dk = own ? 0 : Math.min(WR_DK, Math.max(lerp(0.22 + 0.6 * (1 - cw), j ? 0.34 : 0.16, capE), c.cool * 0.85)) /* (round 2: see WR_ON) */, gw = own ? 0 : c.lead * (1 - selK) * (cap ? (j ? 0.2 : 0.34) : 0.16) * (1 - dk), col = own ? mk : wCol; if (!own) { wCol[0] = lerp(lerp(tc[0], tf[0], dk), wm[0], gw); wCol[1] = lerp(lerp(tc[1], tf[1], dk), wm[1], gw); wCol[2] = lerp(lerp(tc[2], tf[2], dk), wm[2], gw); }
            const inV = x > 0 && x < Wd && y > 0 && y < foot;
            if (own && !cap && la > 0.5 && (Math.abs(x - kx) > hw + (st.on[k] ? 6 : 12) || Math.abs(y - ky) > hh + (st.on[k] ? 6 : 12))) st.ownK[k] = 3;   // (star7: once written it stays until the two really meet: they drift, each in its own time)   // (and its home kanji is written beside it, see drawStars; only where the two cannot touch, so neither ever takes the other's room)
            if (own && !cap && a0 > 0.1 && selK < 0.98 && Math.max(y, ky) < st.seaY - 12) { const hx = kx + st.dx[k], hy = ky + st.dy[k], dl = Math.hypot(x - hx, y - hy); if (dl > 14 && dl < 240 && moonK((x + hx) / 2, (y + hy) / 2, 6) > 0.9) { const ux = (x - hx) / dl, uy = (y - hy) / dl, r0 = Math.min(dl * 0.45, lerp(4, st.cs[k] * 0.56, st.ca[k])), r1 = Math.min(dl * 0.45, la > 0.5 ? Math.min(hw / Math.max(1e-3, Math.abs(ux)), hh / Math.max(1e-3, Math.abs(uy))) + 2 : 4); pushLine(hx + ux * r0, hy + uy * r0, x - ux * r1, y - uy * r1, 0, 0.9, mk, 0.55 * a0 * (1 - selK) * st.ca[k] * la, 1); } }   // (builder 4) one of his own words: a short fine gold thread joins it to its home kanji, so no gold word hangs alone
            if (la < 0.98) { const mA = maskAt(x, y), pk = clamp(0.613 * Math.pow(up / 21, 0.565), 0.45, 1.9);   // a point of light, as the old sky draws its far words: by level, the commonest the largest, brightest and warmest
              if (own) pushPt(x, y, 4.6 * pk, mk, 0.95 * a0 * (1 - la) * mA, 0.8);   // (his own: gold, with a fine glint)
              else { const pc = cap ? 0.2 : PT_C[lv]; ptc[0] = lerp(lerp(tc[0], tf[0], pc), tf[0], c.cool * 0.5); ptc[1] = lerp(lerp(tc[1], tf[1], pc), tf[1], c.cool * 0.5); ptc[2] = lerp(lerp(tc[2], tf[2], pc), tf[2], c.cool * 0.5); pushPt(x, y, PT_S[lv] * pk * 0.82, ptc, Math.min(1, PT_A[lv] * 2.1) * (0.74 + 0.46 * cw) * aB * (1 - 0.2 * c.cool) * (1 - la) * mA * dust, 0); }
              if (inV && mA > 0.5) nLight += 1; }
            if (la > 0.02 && !(st.wv && st.wv.wi === wi && st.wv.from && !st.say[wi])) {   /* (star6: a word that has just been opened from where it floats is on its way to the middle: it is not written twice. Where it floats as its reading in kana, 今 as いま, that reading fades where it stands) */ const alt = st.say[wi], useBase = !alt && ws * d <= BASE_PX * 1.14 && W.hasBase(wi), sp = useBase ? null : spriteFor(alt ? 'sy' + wi : wi, alt || D.words[wi][0], 'w', ws * d, null, 200 + ws);
              if (sp || useBase || (!alt && W.hasBase(wi))) { const al = Math.max(WR_AL, wordLight(wi, ws, j, cap, capE, own, c)) * aB * la * edgeK(x, y); if (ws >= 8.6) pushKno(x, y, ws, sp, null, al, wi, true); inkUnder(x, y, 2 * hw - 4, ws * 1.2, ws * 1.2, col, al);   /* (round 2) every written word at full strength, with the sky held down under it where it must be: see WR_ON, inkUnder */
                pushLabel(x, y, ws, sp, wi, col, al, mk, 0, own ? 0 : (1 - capE) * 0.12 * c.cool /* (round 2: was 0.45 of the far softness and more for small type; see the kanji) */); if (own) pushPt(x + hw + 5, y - ws * 0.5, 4.2, mk, 0.95 * al, 0.95);   // (far and small type is a little soft, as distance makes it; his own word carries its glint at its shoulder)
                if (al >= 0.55) st.fHits.push({ wi, x, y, w: 2 * hw, h: ws * 1.3 }); if (inV) nWrit += 1; } } } } }
      st.nLight = nLight; st.nWrit = nWrit;
    }
    /** 天の川: the river of kana, the far plane of the sky (see setKana). Every kana word is a light, with the river's foam of fine specks round it; a word is written
     * where the river passes the middle of the view, or the eye has come near; written or a point, never between. It takes its room last: it gives way to every star,
     * word and name. The far plane lies behind the dome that swells toward the eye: it is carried a little way with the swell and no more, so at the resting distance
     * the river is seen across the upper sky, over the constellations, and it passes the hand slower than everything in front of it. In the farthest view it rings the zenith. */
    const rvC = [1, 1, 1], rv3 = [0, 0, 0];
    function riverAt(P, o) {   // where a place of the river is seen: rv3 = x, y, px to one unit there; returns how near the middle of the view it stands (1 in the middle), or -1
      if (!sproj(P, o, sp3)) return -1; const dx = sp3[0] - S.px, dyr = sp3[1] - S.py, dy = dyr * 1.3, ir2 = 1 / (LENS.r0 * LENS.r0), tt = Math.sqrt((dx * dx + dy * dy) * ir2), g = 1;   /* (star7: the river is where it is seen; it lies behind everything because it is farther, see RIVER_FAR) */
      const X = S.px + dx * g, Y = S.py + dyr * g, ex = X - S.px, ey = (Y - S.py) * 1.3; rv3[0] = X; rv3[1] = Y; rv3[2] = sp3[2] * g; return 1 / (1 + (ex * ex + ey * ey) * ir2);
    }
    function drawRiver(A, unit, dust = 1) {
      const rv = river, st = star; rv.hits.length = 0; rv.nPt = 0; rv.nOn = 0; if (!rv.ok || A < 0.02) return;
      const pal = S.pal, tc = pal.text, tf = pal.textFar, mk = pal.mark, d = S.dpr, Wd = S.W, Hd = S.H, foot = Hd - S.foot, fnow = S.frame, t = S.reduced ? 0 : S.t, K = LENS.K, selK = st.selS.x, hush = 1 - 0.55 * selK, dome = st.fzS, ja = opt.lang === 'ja', far = smooth(5, 9.5, unit), stepA = st.stepA, fR = 0.8 - 0.55 * K, ox = LENS.bx * fR, oy = LENS.by * fR;   // (the far plane: the pointer carries the river less than anything in front of it; like everything else, after it was decided where it rests)
      /* the foam: nameless specks, the river's own; they give the band its soft light */
      { const Sp = rv.S, n4 = rv.n * 4, a0 = A * hush * (0.64 + 0.1 * far); rvC[0] = lerp(tc[0], tf[0], 0.6); rvC[1] = lerp(tc[1], tf[1], 0.6); rvC[2] = lerp(tc[2], tf[2], 0.6);
        for (let q = 0; q < n4; q += 1) { if (riverAt(Sp, q * 3) < 0) continue; let x = rv3[0], y = rv3[1]; if (x < -6 || x > Wd + 6 || y < -6 || y > Hd + 6) continue; const h = rv.ph[(q >> 2) * 2 + (q & 1)], h2 = (h * 7.31 + (q & 3) * 0.37) % 1;
          if (t) { x += 3.2 * Math.sin(t * 0.105 + h * 6.2832); y += 2.4 * Math.cos(t * 0.12 + h * 6.2832); } x += ox; y += oy;
          pushPt(x, y, 0.85 + 0.75 * h2, rvC, dust * a0 * (0.32 + 0.53 * h2) * moonK(x, y, 0) * maskAt(x, y), 0); if (y > 0 && y < foot && x > 0 && x < Wd) rv.nPt += 1; } }
      for (let i = 0; i < rv.n; i += 1) { const w2 = riverAt(rv.P, i * 3); if (w2 < 0) { rv.on[i] = 0; rv.y[i] = 1e9; continue; } let x = rv3[0], y = rv3[1]; const up = st.u * rv3[2]; rv.x[i] = x; rv.y[i] = y; rv.sc[i] = up; if (x < -60 || x > Wd + 60 || y < -30 || y > Hd + 30) { rv.on[i] = 0; continue; }
        const br = rv.br[i], isSel = i === rv.sel, mR = 1.5,   /* (star7: one size at every place: the river's words no longer swell as they pass the middle of the view; as large on arriving as Star Sky 6 wrote them) */ ws = (7 + 5 * br) * Math.pow(up / 34, 0.75) * mR * (isSel ? 1.25 : 1), hw = rv.len[i] * ws * 0.5 + 2, hh = ws * 0.58 + 1.5, mK = moonK(x, y, hw);
        const rLight = lerp(0.4, 0.86, smooth(6.5, 13, ws)) * (0.7 + 0.3 * br);   // (round 2) the light the old sky gave this kana word: see WR_ON
        let on = false; if (W.fonts && dome < 0.3 && ((selK < 0.5 && !st.wv) || isSel) && y < foot - 8 && (isSel || (rLight > (rv.on[i] ? WR_OFF : WR_ON) && clearAt(x, y, hw)))) { const room = ws > W_MIN - 0.4 ? ygFree(x, y, hw + 1.5, hh + 1.5, fR) : 0; on = isSel ? ws > W_MIN - 0.4 && room > 0.3 : rv.on[i] ? ws > W_MIN - 0.4 && room > 0.4 : ws > W_MIN + 0.2 && room > 0.6; if (on) ygAdd(x, y, hw + 1.5, hh + 1.5, 1, fR); }   // (written or a point: decided where it rests, with a little hold so nothing trembles at the limit)
        rv.on[i] = on ? 1 : 0; const la = rv.a[i] = rv.aAt[i] === fnow - 1 ? fadeTo(rv.a[i], on ? 1 : 0, stepA) : on ? 1 : 0; rv.aAt[i] = fnow;
        if (t) { const p = i * 2; x += 3.2 * Math.sin(t * 0.105 + rv.ph[p] * 6.2832); y += 2.4 * Math.cos(t * 0.12 + rv.ph[p] * 6.2832); } x += ox; y += oy;   // (the river floats as one water: a word and its foam go together, slowly)
        const a0 = A * hush * mK;
        const cool = Math.min(la > 0.5 ? WR_DK : 1, lerp(0.62, 0.3, w2) * (1 - 0.6 * br)); rvC[0] = lerp(tc[0], tf[0], cool); rvC[1] = lerp(tc[1], tf[1], cool); rvC[2] = lerp(tc[2], tf[2], cool);
        if (la < 0.98) { pushPt(x, y, 1.4 + 1.6 * br, rvC, dust * (0.52 + 0.45 * br) * a0 * (1 - la) * maskAt(x, y), 0); if (y > 0 && y < foot && x > 0 && x < Wd) rv.nPt += 1; }
        if (la > 0.02) { const sp = spriteFor('kn' + i, rv.w[i][0], 'w', ws * d, null, 150 + ws); if (sp) { const al = (isSel ? 1 : Math.max(WR_AL, rLight)) * a0 * la * edgeK(x, y); if (ws >= 8.6) pushKno(x, y, ws, sp, null, al, 0, true); inkUnder(x, y, 2 * hw - 4, ws * 1.2, ws * 1.2, isSel ? tc : rvC, al);
            pushLabel(x, y, ws, sp, 0, isSel ? tc : rvC, al, mk, 0, isSel ? 0 : 0.3 * (1 - w2)); rv.hits.push({ i, x, y, w: 2 * hw, h: ws * 1.3 }); if (y > 0 && y < foot && x > 0 && x < Wd) rv.nOn += 1; } } }
      /* its name, once and quietly: at the one of its eight places that stands nearest the middle of the view */
      // The rose owns the type at this scale, just as it owns the eight
      // region names. The actual river and every word keep their positions.
      if (W.nightChart?.ready) { rv.nm.on = rv.nm.a = 0; rv.nm.at = fnow; }
      else if (W.fonts) { let bi = -1, bd = 1e9, bx = 0, by = 0; for (let q = 0; q < rv.names.length; q += 1) { if (riverAt(rv.names[q], 0) < 0) continue; const x = rv3[0], y = rv3[1]; if (y < 40 || y > foot - 30 || (dome > 0.3 && y > S.py)) continue; const dd = Math.abs(x - S.px); if (dd < bd) { bd = dd; bi = q; bx = x; by = y; } }
        const nm = rv.nm, s1 = S.small ? 11 : 12.5, s2 = S.small ? 9.5 : 10.5, tj = '天の川 かな', te = 'the river of kana', w1 = wideOf(tj, s1, 0.5), w2e = ja ? 0 : wideOf(te, s2, 0.5), hw = (w1 + (w2e ? 8 + w2e : 0)) / 2 + 4, hh = s1 * 0.7 + 2;
        let on = false; if (bi >= 0 && bd < Wd * 0.46 && selK < 0.5 && !st.wv && !st.wvP && clearAt(bx, by, hw)) { const room = ygFree(bx, by, hw, hh); on = nm.on && nm.q === bi ? room > 0.4 : room > 0.6; if (on) ygAdd(bx, by, hw, hh, 1); } nm.on = on ? 1 : 0; nm.q = bi; nm.a = nm.at === fnow - 1 ? fadeTo(nm.a, on ? 1 : 0, stepA) : on ? 1 : 0; nm.at = fnow; bx += ox; by += oy;
        if (nm.a > 0.02 && bi >= 0) { const al = A * hush * nm.a * WR_AL * moonK(bx, by, hw) * edgeK(bx, by), x0 = bx - hw + 4; rvC[0] = lerp(tc[0], tf[0], WR_DK); rvC[1] = lerp(tc[1], tf[1], WR_DK); rvC[2] = lerp(tc[2], tf[2], WR_DK); inkUnder(bx, by, 2 * hw - 8, s1 * 1.2, s1 * 1.2, rvC, al);   /* (round 2: the river's name was written at 60%; see WR_ON) */
          const sj = spriteFor('rvJ', tj, 'w', s1 * d, null, 460, true); if (sj) { pushKno(x0 + w1 / 2, by, s1, sj, null, al, 0, true); pushLabel(x0 + w1 / 2, by, s1, sj, 0, rvC, al, mk, 0, 0); }
          if (w2e) { const se = spriteFor('rvE', te, 'e', s2 * d, null, 455, true); if (se) pushLabel(x0 + w1 + 8 + w2e / 2, by + (s1 - s2) * 0.3, s2, se, 0, rvC, al, mk, 0, 0); } } }
      /* the river's milk: each word lays a wide faint glow, and together they are the band. These are queued last and drawn over the margins of sky under the type (see S.drawWorld), so a word that stands in the river has the river behind it too */
      // Let the two script banks keep the light of their own actual points.
      // Leave a dark channel between them and avoid bleaching type at the fold.
      glowFrom = nPts; { const ga = (rv.banks ? .038 : .082) * dust * A * hush * (1 - 0.3 * dome); for (let i = 0; i < rv.n; i += 1) { const x = rv.x[i] + ox, y = rv.y[i] + oy; if (x < -90 || x > Wd + 90 || y < -90 || y > Hd + 90) continue; const wash = rv.banks ? (rv.kind[i] ? pal.mistA : pal.glow) : tf;
        pushPt(x, y, (58 + 15 * rv.ph[i * 2 + 1]) * clamp(rv.sc[i] / 25, 0.25, 1.2), wash, ga * moonK(x, y, 40) * maskAt(x, y), -1);
      } }
    }
    /** The lines of the stars' order, and the words written on them. At rest no line is drawn at all: every word,
     * his own among them (in gold), is a light at its home star. A touched star lights its words as lines.
     * labels 0: the lines (they lie under the stars); 1: the words on them. */
    function drawStarWords(A, unit, labels) {
      const st = star; if (labels) st.wHits.length = 0;
      if (labels) st.pHits.length = 0; if (st.prev) starAnat(st.prev.k, st.prev.lay, st.prev.a, A, labels, false); if (st.sel >= 0) starAnat(st.sel, st.lay, st.selA, A, labels, true);
      if (st.wvOut) wordDraw(st.wvOut, A, labels, false); if (st.wv) wordDraw(st.wv, A, labels, true);   // (star6) the word's own view
      /* the word the eye is flying along: its thread is lit from star to star for the whole flight, a little heavier than any other line (builder 4) */
      if (!labels && st.thread) { const t = st.thread, mk = S.pal.mark, tc = S.pal.text; litCol[0] = lerp(tc[0], mk[0], 0.55); litCol[1] = lerp(tc[1], mk[1], 0.55); litCol[2] = lerp(tc[2], mk[2], 0.55); st.pm[t.a] = S.frame; st.pm[t.b] = S.frame; starLine(t.a, t.b, W.front[t.wi] === 1 ? mk : litCol, 0.96 * A * t.a1, 0.9 * A * t.a1, 1.6, 1, 1e7); }
      /* a word touched where it floats: its own line is lit from star to star (and both stars, and both their families: see the faced weight in drawStars) */
      if (!labels && st.word >= 0) { const mk = S.pal.mark, tc = S.pal.text, own = W.front[st.word] === 1; spring(st.wordS, 1, 8, 0.016); litCol[0] = lerp(tc[0], mk[0], 0.5); litCol[1] = lerp(tc[1], mk[1], 0.5); litCol[2] = lerp(tc[2], mk[2], 0.5);
        /* (builder 4) from the word's home kanji, where the word floats, to each of its other kanji: whole where that kanji stands in view; where it stands outside the view the line sets out toward it and fades, so no line runs to the frame's edge */
        const home = st.wHome[st.word], Wd = S.W, Hd = S.H; if (home >= 0) { st.pm[home] = S.frame; for (const k2 of W.D.words[st.word][4]) { if (st.con[k2] < 0 || k2 === home) continue; st.pm[k2] = S.frame; const inV = st.ss[k2] > 0 && st.sx[k2] > 30 && st.sx[k2] < Wd - 30 && st.sy[k2] > 30 && st.sy[k2] < Hd - 30;
            starLine(home, k2, own ? mk : litCol, 0.95 * A * st.wordS.x, inV ? 0.6 * A * st.wordS.x : 0, 1.2, 1, inV ? 1e7 : 300 * st.u / Math.max(4, st.unit)); } } }
    }
    /** The words of a touched star (cur), or of the one touched before it while that one fades (not cur). labels 0: every
     * word as a line to its partner star, full at the star and fading along its length, but reaching; 1: the words,
     * each at the place on its own line that the touch gave it (see starLayout). */
    /* NOT CALLED since builder 4: see starAnat. */
    function starTouched0(k, lay, aK, labels, cur) {
      const st = star, D = W.D, mk = S.pal.mark, tc = S.pal.text, d = S.dpr, fnow = S.frame; if (aK < 0.01 || !lay) return; if (labels && !(st.ss[k] > 0)) return;
      const x = st.sx[k], y = st.sy[k], grow = st.cs[k] / lay.cs0, zr = st.ss[k] / (st.cons[st.con[k]].m || 1) / lay.up0, items = lay.items;   // (zr: how much nearer the eye itself has come; the depth of the family is not approach)
      litCol[0] = lerp(tc[0], mk[0], 0.5); litCol[1] = lerp(tc[1], mk[1], 0.5); litCol[2] = lerp(tc[2], mk[2], 0.5);   // a lit line: the sky's gold, paler than the full gold of his own words
      for (let rank = 0; rank < items.length; rank += 1) { const it = items[rank], wi = it.wi, mate = it.mate, own = W.front[wi] === 1, col = own ? mk : tc, held = cur && wi === st.why;
        if (!labels && cur) it.la = fadeTo(it.la, it.step < lay.open ? 1 : smooth(LAYER_AT[it.step], LAYER_AT[it.step] + 0.24, zr), st.stepA);   // a layer beyond the first two comes with one more touch of the star, or with one more step of approach
        const al = aK * it.wt * it.la; if (al < 0.012) { if (labels) it.at = -9; continue; }
        if (!labels) { if (mate < 0) continue; let from = k; for (const k2 of D.words[wi][4]) { if (k2 === from || st.con[k2] < 0) continue; if (k2 !== k && cur) st.pm[k2] = fnow; starLine(from, k2, own ? mk : litCol, Math.min(1, al * (held ? 1.25 : 0.9)), (held ? 0.8 : 0.2) * al, held ? 1.5 : 0.9, it.arc, 300 * st.u / Math.max(4, st.ss[k] || 26)); from = k2; } continue; }   // a thread: fine, brightest at the star; the one he has touched is held brighter
        const size = it.size, hw = it.hw, hh = it.hh; let cx, cy, above = true;
        if (mate >= 0) { const sg = it.t < 0.98 ? 1 : -1; if (!lmid(k, mate, it.t, it.arc, sp3) || !lmid(k, mate, it.t + 0.012 * sg, it.arc, sp4)) { it.at = -9; continue; }
          let ux = (sp4[0] - sp3[0]) * sg, uy = (sp4[1] - sp3[1]) * sg; const ul = Math.hypot(ux, uy) || 1; ux /= ul; uy /= ul; const nx = uy * it.side, ny = -ux * it.side, off = hw * Math.abs(nx) + hh * Math.abs(ny) + 2; cx = sp3[0] + nx * off; cy = sp3[1] + ny * off; above = ny <= 0.2; }   // just clear of its line, on the side the touch gave it
        else { cx = x + it.dx * grow; cy = y + it.dy * grow; }
        if (cx < -hw || cx > S.W + hw || cy < -20 || cy > S.H + 20) { it.at = -9; continue; }
        if (cur) { const want = ygFree(cx, cy, hw, hh); ygAdd(cx, cy, hw, hh, want * it.la); it.a = it.at === fnow - 1 ? fadeTo(it.a, want, st.stepA) : want; it.at = fnow; }
        const la = al * it.a; if (la < 0.02) continue;
        const sp = spriteFor(wi, D.words[wi][0], 'w', size * d, null, 700 - rank); if (!sp && !W.hasBase(wi)) continue;
        pushLabel(cx, cy, size, sp, wi, col, Math.min(1, la * 1.15), mk, 0, 0);
        if (it.tier === 2 && W.rd[wi]) { const ra = smooth(1.12, 1.45, zr) * la; if (ra > 0.03) { const rs = size * 0.56, sr = spriteFor('rd' + wi, W.rd[wi], 'w', rs * d, null, 400); if (sr) pushLabel(cx, above ? cy - size * 0.6 - rs * 0.56 : cy + size * 0.6 + rs * 0.6, rs, sr, 0, tc, 0.78 * ra, mk, 0, 0); } }   // its reading, on approach, on the side away from the line
        if (cur) st.wHits.push({ wi, k: mate, x: cx, y: cy, w: 2 * hw, h: size * 1.4 }); }
    }
    /** NOT DRAWN since the sky was given its depth (2026-11-12): the ruler on the horizon, its ticks, the realm names on it
     * and the name and count of the faced family are gone; the sea of clouds is the horizon and a family's name stands once,
     * under its figure (see drawStars). The function is kept only so the builder after can see what was there; nothing calls it.
     * It was: the horizon in the stars' order: the same engraved line, a tick where each family in view stands, a taller one
     * and the realm's name where a realm begins, and the full name and count of the constellation the eye faces. */
    function starBand(A) {
      if (A < 0.03 || !W.fonts) return; const st = star, E = view.eye, f = view.fwd, ce = Math.sqrt(1 - BAND_E * BAND_E), col = S.pal.line, tc = S.pal.text, mk = S.pal.mark, d = S.dpr, ja = opt.lang === 'ja', sm = S.small, yaw = Math.atan2(f[0], f[2]), left = sm ? 10 : 20, right = S.W - (sm ? 50 : 66);
      const r2e = E[0] * E[0] + E[2] * E[2], raw = (az) => { const dx = Math.sin(az), dz = Math.cos(az), bq = E[0] * dx + E[2] * dz, t = -bq + Math.sqrt(Math.max(0, bq * bq - (r2e - STAR_R * STAR_R))); stc[0] = E[0] + dx * t; stc[1] = -1.2 * st.u; stc[2] = E[2] + dz * t; return sproj(stc, 0, sp4) ? [sp4[0], sp4[1]] : null; }, pc = raw(yaw); if (!pc) return;   // the horizon of this order is the foot of the wall of stars: no star stands below it
      const yb = clamp(pc[1], sm ? 86 : 72, S.H - S.foot - (sm ? 104 : 98)), at = (az) => { const p = raw(az); return p ? [p[0], yb + clamp(p[1] - pc[1], -70, 46)] : null; }, half = Math.min(2.5, Math.atan(S.W / (4 * S.Fz)) * 2 + 0.2); band.y = yb;
      let p0 = at(yaw - half); for (let q = 1; q <= 44; q += 1) { const p1 = at(yaw - half + 2 * half * q / 44); if (p0 && p1) pushLine(p0[0], p0[1], p1[0], p1[1], 0, 0.7, col, 0.3 * A, 1); p0 = p1; }
      let fx = S.px; for (const c of st.cons) { if (!c.vis) continue; const az = Math.atan2(c.C[0] - E[0], c.C[2] - E[2]); if (Math.abs(wrapA(az - yaw)) > half) continue; const p = at(az); if (!p) continue; const lit = c.lit.x; if (c.i === st.face) fx = p[0];
        pushLine(p[0], p[1] - lerp(c.tier <= 2 ? 6.5 : 3.5, 10, lit), p[0], p[1] + 0.5, 0, 0.9, col, lerp(c.tier <= 2 ? 0.62 : 0.4, 1, lit) * A, 1); }
      for (const rm of st.realms) { const az = Math.atan2(STAR_R * Math.sin(rm.az) - E[0], STAR_R * Math.cos(rm.az) - E[2]); if (Math.abs(wrapA(az - yaw)) > half) continue; const p = at(az); if (!p || p[0] < left || p[0] > right) continue; pushLine(p[0], p[1] - 12, p[0], p[1] + 20, 0, 1.1, col, 0.9 * A, 1);
        const sz = sm ? 11 : 11.5, w = wideOf(rm.name, sz, 0.5); if (p[0] + 8 + w > right || Math.abs(p[0] + 7 + w / 2 - (st.sel >= 0 ? S.px : fx)) < w / 2 + 130) continue; const sp = spriteFor('sbR' + rm.i, rm.name, ja ? 'w' : 'e', sz * d, null, 490, true); if (sp) pushLabel(p[0] + 7 + w / 2, p[1] + 13, sz, sp, 0, tc, 0.55 * A, mk, 0, 0); }   // (a realm's name stands under the line, clear of the stars above it and of what is written of the faced family)
      const c = st.cons[st.sel >= 0 ? st.con[st.sel] : st.face]; st.bandCi = c ? c.i : -1; if (!c) return; const s1 = sm ? 16 : 19, s2 = sm ? 12.5 : 15, s3 = 12, cnt = ja ? c.n + '字' : c.n + (c.n === 1 ? ' character' : ' characters'), wl = wideOf(c.label, s1, 0.5), wn = c.name ? 9 + wideOf(c.name, s2, 0.5) : 0, wA = Math.max(wl + wn, wideOf(cnt, s3, 0.52));
      const cx = clamp(st.sel >= 0 ? S.px : fx, left + wA / 2 + 6, Math.max(left + wA / 2 + 6, right - wA / 2 - 6)), y1 = yb + 19, xs = cx - (wl + wn) / 2;
      const sa = spriteFor('sbF' + c.i, c.label, 'k', s1 * d, null, 520, 2); if (!sa) return; const wa = sa.w * s1 / sa.px, pa2 = 12 * s1 / sa.px; pushLabel(xs - pa2 + wa / 2, y1, s1, sa, 0, tc, 0.96 * A, mk, 0, 0);
      if (c.name) { const sb = spriteFor('sbG' + c.i, c.name, ja ? 'w' : 'e', s2 * d, null, 515, 2); if (sb) { const wb = sb.w * s2 / sb.px, pb2 = 12 * s2 / sb.px; pushLabel(xs + wl + 9 - pb2 + wb / 2, y1 + (s1 - s2) * 0.37, s2, sb, 0, tc, 0.92 * A, mk, 0, 0); } }
      const sc2 = spriteFor('sbC' + c.i, cnt, 'w', s3 * d, null, 510, 2); if (sc2) pushLabel(cx, y1 + s1 * 0.62 + 5 + s3 * 0.6, s3, sc2, 0, tc, 0.76 * A, mk, 0, 0);
      if (A > 0.5 && !st.nHits.some((h) => h.ci === c.i)) st.nHits.push({ ci: c.i, x: cx, y: y1 + 9, w: wA + 18, h: 46, band: true });   // what is written of the faced family under the horizon is a door to its whole figure
    }
    /** The eye's resting place in the stars' order: inside the ring, level with the middle of the band, at the distance
     * where one unit of the band is 26 px, facing the part of the band that holds most of the learner's own words. */
    /* (star7) THE ARRIVAL. The first time the sky is opened in a visit, the eye does not simply stand at its resting place: it begins farther back on the line to the family it opens
     * on and comes in over two and a half seconds, fast at first and settling long. The family that stands forward comes to meet it (1.62 times larger at the end), the two beside it
     * less, the wall behind them hardly at all: what is near and what is far is seen at once, before a hand has moved. Any touch ends it where it is and the hand has the sky.
     * Once in a visit (not at every return to this screen), never with reduced motion, and never in a driven browser unless it is asked for (?arrive=1): what a check reads there
     * stands still. ?arrive=wait holds it at its beginning until the pointer first moves. */
    function starArrive(E, lead, az) { const C = lead.C, k = 1.19, E0 = [C[0] + (E[0] - C[0]) * k, C[1] + (E[1] - C[1]) * k, C[2] + (E[2] - C[2]) * k], lf = star.lf.x;   // (the eye begins a fifth farther from the wall; the leading family is also drawn a third smaller at first and its two neighbours a fifth, so it still comes 1.6 times nearer while the wall comes 1.19)
      E0[1] = clamp(E0[1], EYE_LO, eyeHi()); for (let q = 0; q < 3; q += 1) { star.E[q].x = E0[q]; star.E[q].v = 0; }
      star.fly = { t: 0, T: 2.6, E0, E1: [E[0], E[1], E[2]], yaw0: az, dyaw: 0, p0: 0.02, p1: 0.02, lf0: lf, lf1: lf, fz0: 0, fz1: 0, arrive: true };
      star.fly.lens = (star.stood || []).map((ci) => { const c = star.cons[ci], m1 = c.m7 || c.mm7 || planeM()[0], m0 = m1 / (c === lead ? 1.345 : 1.2); c.mm7 = m0; return { c, m0, m1 }; }); }
    function arriveEnd() { const fl = star.fly; if (!fl || !fl.arrive) return; star.fly = null; for (let q = 0; q < 3; q += 1) { star.Eto[q] = star.E[q].x; star.E[q].v = 0; } }   // (a touch: the eye stays where the arrival has brought it, and the hand takes the sky from there)
    function starHome() {
      nearby = null;
      for (const c of star.cons) famPlace(c, ZERO3);   // (star7) every family back where the file puts it, before the resting place is worked out anew
      const bins = new Float32Array(40); for (const wi of W.frontList) for (const k of W.D.words[wi][4]) if (star.con[k] >= 0) bins[Math.floor((((Math.atan2(star.P[k * 3], star.P[k * 3 + 2]) % TAU) + TAU) % TAU) / TAU * 40) % 40] += 1;
      let best = 0, bv = -1; for (let q = 0; q < 40; q += 1) { const v = bins[q] + bins[(q + 1) % 40] + bins[(q + 39) % 40]; if (v > bv) { bv = v; best = q; } }
      let az = (best + 0.5) / 40 * TAU; { const mz = Math.atan2(S.moon.dir[0], S.moon.dir[2]); let bc = null, bd = 9; for (const c of star.cons) { if (c.tier > 2 || c.figN < 3) continue; const ca = Math.atan2(c.C[0], c.C[2]), dd = Math.abs(wrapA(ca - az)) + (Math.abs(wrapA(ca - mz)) < 0.2 ? 1 : 0) + Math.abs(c.C[1] / star.u - 12) * 0.04; if (dd < bd) { bd = dd; bc = c; } } if (bc) az = Math.atan2(bc.C[0], bc.C[2]); star.homeCi = bc ? bc.i : -1; }   // (the eye opens on one family, the large one nearest to where most of his own words are, standing in the middle of the view: it leads from the first moment. Never one that would stand before the moon)
      const re = STAR_R - star.u * S.F / HOME_U, E = [re * Math.sin(az), 12 * star.u, re * Math.cos(az)];
      for (let q = 0; q < 3; q += 1) { star.E[q].x = E[q]; star.E[q].v = 0; star.Eto[q] = E[q]; } star.lf.x = star.lfTo = Math.log(S.F); star.lf.v = 0; cam.a = az; cam.aTo = null; tgt.yaw = 0; cam.yaw.x = 0; cam.yaw.v = 0; tgt.pitch = 0.02; cam.pitch.x = 0.02; cam.pitch.v = 0; star.fly = null; star.home = true;
      { /* (star7) who stands forward at the resting place: the family the eye opens on, and the great family nearest on either side of it (see starStand) */
        const lead = star.homeCi >= 0 ? star.cons[star.homeCi] : null, mids = []; if (lead) for (const side of [-1, 1]) { let bc = null, bd = 0.62; for (const c of star.cons) { if (c === lead || c.tier > 1 || c.figN < 3) continue; const da = wrapA(Math.atan2(c.C[0], c.C[2]) - az); if (da * side <= 0.02) continue; const dd = Math.abs(da) + Math.abs(c.C[1] / star.u - 12) * 0.03; if (dd < bd) { bd = dd; bc = c; } } if (bc) mids.push(bc); }
        starStand(E, lead, mids);
      if (S.sized && !star.arrived7) { star.arrived7 = true; let seen = true, ask = ''; try { seen = !!window.__bunkiSkyArrived7; window.__bunkiSkyArrived7 = true; const m = /[?&]arrive=(1|wait)(&|$)/.exec(location.search); ask = m ? m[1] : ''; } catch (err) { seen = true; }
        if (lead && !S.reduced && (ask || (!seen && navigator.webdriver !== true))) { starArrive(E, lead, az);
          if (ask === 'wait' && star.fly) { const fl = star.fly, go = () => { fl.hold = false; window.removeEventListener('pointermove', go, true); window.removeEventListener('keydown', go, true); }; fl.hold = true; window.addEventListener('pointermove', go, true); window.addEventListener('keydown', go, true); } } } }   // (?arrive=wait: the sky waits farther back until the pointer first moves or a key is pressed: for a page opened for someone who is not yet looking)
      star.homeSized = !!S.sized; star.lb = Math.log(S.F);   // (star6) what this place was worked out from: a view that has been measured, or not yet (see S.onSized); and the width of view it belongs to, so the first frame can never take another for it
    }
    /* (star6) The first true measure of the view has come. If the eye was given its resting place before it (the data arrived while the tab was in the background, where the sky's box has
     * no size), that place belongs to a view that never was: it is worked out again, whole, before the first frame is drawn. A star touched meanwhile (only a caller can have done that:
     * nothing was on screen to touch) is let go and touched again from the true place. In every other order nothing depends on the size until it is drawn; the stars' home is then found on entering. */
    S.onSized = () => { if (!star.ok || !star.home || star.homeSized) return; if (W.lens !== 'star') { star.home = false; return; }
      const k = star.sel, far = star.far || star.fzTo > 0.5; if (k >= 0 || star.con1 >= 0 || star.word >= 0 || star.wv) W.starLetGo(true); handDrop(); star.fly = null; star.glide = null; star.hold = null; star.orb = 0; star.fzTo = 0; star.fz.x = 0; star.fz.v = 0; star.places.length = 0; star.rest = null; star.trail = [];
      starHome(); if (k >= 0) starGo(k); else if (far) starFar(true); };
    /** Come nearer (dz > 0) or draw back along the line of sight under a place on the screen: what stands under it stays
     * under it. Drawing back ends at the far side of the ring; from there the view widens instead, and narrows again first. */
    function starZoom(dz, x, y, held) {   // held: two fingers on glass. An anchor: what they took hold of is kept at the place between them, wherever they carry it. true: nothing is held
      star.fly = null; star.glide = null;
      /* (level-up, the next look) EACH SCALE HOLDS A HAND. A spread that frames a kanji ends at the frame, however far the fingers go on: a hand's ordinary spread framed an ordinary
       * kanji AND opened its page in one stroke (gold walk, first run; his own hand, 27 Nov 21:00:51 to 21:00:53), so the framed kanji with its words, which is the gold, was passed in
       * under a second. The way into the kanji begins with the next spread: one that starts after the fingers have rested (HOLD7 s without a step). hold7 is set where the fingers
       * frame a kanji (starSelHere) and ends here. */
      if (NEXT) { if (star.hold7 && S.t - (star.zAt7 || 0) > HOLD7) star.hold7 = false; star.zAt7 = S.t; }
      /* What the pointer stands on is taken as a drag takes it (handPick), and the hold's solve keeps it there in every frame while the eye travels (handStep, 'zoom').
       * One step of the wheel after another at one place holds the same thing. Where the hand cannot take hold, the older nudge of starStep (star.hold) serves. */
      if (held === true) { handDrop(); star.hold = null; }
      else if (held) { if (hand.anc === held && (hand.kind === 'zoom' || hand.kind === 'settle')) { hand.kind = 'zoom'; hand.free = 0; hand.gx = hand.px = x; hand.gy = hand.py = y; hand.t = S.t; star.hold = null; } else { handDrop(); star.hold = held.ci != null && held.k == null ? { ci: held.ci, ax: held.ax, ay: held.ay, x, y, t: S.t } : starAnchor(x, y); } }
      else if (hand.anc && hand.kind === 'zoom' && Math.hypot(hand.px - x, hand.py - y) < 3) { hand.t = S.t; star.hold = null; }
      else { const had = star.hold; handDrop(); if (handTake('zoom', handPick(x, y), x, y)) star.hold = null; else if (had && Math.hypot(had.x - x, had.y - y) < 3) { star.hold = had; had.t = S.t; } else star.hold = starAnchor(x, y); }
      if (hand.anc && hand.kind === 'zoom') { let z = dz; const st = star, hk = hand.anc.k;
        if ((st.diveZ || 0) > 0 || (hand.capped && z > 0 && hk != null && st.sel === hk && !st.hold7)) { const z0 = st.diveZ || 0, z1 = clamp(z0 + z, 0, DIVE_Z); z -= z1 - z0; st.diveZ = z1; if (z1 > z0) st.diveT7 = S.t; if (z1 > 0) z = Math.min(z, 0); if (z1 >= DIVE_Z && hk != null) { starDive(hk); return; } }   // (star7) at the end of the way in the fingers' spread opens the kanji itself: see starDive
        // A trackpad reversal brakes the previous movement, even if both
        // reports arrived before one paint. Consume their true signed sum.
        const turned = !held && !hand.glass && zIn.p && hand.zp && hand.zh?.length && hand.dir * dz < 0;
        if (turned) {
          hand.zh.length = 0; hand.zb = 0;
          if (hand.zq) for (const step of hand.zq) step[1] = 0;
        }
        { const pn = performance.now(), tn = zIn.t > 0 && Math.abs(pn - zIn.t) < 80 ? zIn.t : pn, zh = hand.zh || (hand.zh = []); if (zh.length && tn - zh[zh.length - 1][0] > 60) { zh.length = 0; hand.zb = 0; }   // (a pause: what the glide gave stands, the fingers begin anew)
          zh.push([tn, dz]); while (zh.length > 1 && tn - zh[0][0] > 100) zh.shift(); hand.zc = 0; hand.zcDone = false; hand.glass = !!held; hand.finishGlass = false; hand.zp = zIn.p;
          if (hand.zb) { if (z * hand.zb > 0) { const pay = Math.sign(z) * Math.min(Math.abs(z), Math.abs(hand.zb)); z -= pay; hand.zb -= pay; } else hand.zb = 0; } }
        const gap = handGap('tz');
        hand.dz += z; (hand.zq || (hand.zq = [])).push([z, turned ? 0 : gap, 0]); hand.dir = dz; hand.t = S.t; }
      if (dz > 0 && star.fzTo > 1e-3) { sray(x, y, sv); if (sv[1] < 0.985) star.orb += wrapA(Math.atan2(sv[0], sv[2]) - cam.a) * Math.min(1, dz * 0.9 / star.fzTo); star.fzTo = Math.max(0, star.fzTo - dz * 0.9); star.fzAt7 = wh.pin7 || pinch.ids.size >= 2 ? S.t : -9; return; }   // coming down from the farthest view: the eye turns toward what is under the pointer as it comes
      if (hand.anc && hand.kind === 'zoom' && star.fzTo <= 1e-3) return;   // (star7) what the fingers hold is carried by them exactly, in the frame itself: see zoomSolve. What follows is the older way, for where nothing can be held
      sray(x, y, sv); const E = star.Eto, dh2 = sv[0] * sv[0] + sv[2] * sv[2]; if (dh2 < 1e-4) return;
      const bq = (E[0] * sv[0] + E[2] * sv[2]) / dh2, r2 = E[0] * E[0] + E[2] * E[2], t = -bq + Math.sqrt(Math.max(0, bq * bq - (r2 - STAR_R * STAR_R) / dh2)); if (!(t > 1)) return;   // how far along that line the wall of figure stars stands
      let t2 = t * Math.exp(-dz);
      if (dz > 0) t2 = Math.max(t2, Math.min(t, 170));
      else { const RB = 0.66 * STAR_R, disc = bq * bq - (r2 - RB * RB) / dh2, sMin = Math.min(0, disc >= 0 ? -bq - Math.sqrt(disc) : -bq), tMax = t - sMin; if (t2 > tMax) { star.fzTo = Math.min(1, star.fzTo + Math.log(t2 / tMax) * 0.9); star.fzAt7 = wh.pin7 || pinch.ids.size >= 2 ? S.t : -9; t2 = tMax; } }   // past the far side of the ring the eye rises to the farthest view: the whole ring round the zenith
      const s = t - t2; star.Eto = [E[0] + sv[0] * s, clamp(E[1] + sv[1] * s, 40, 26 * star.u), E[2] + sv[2] * s];
    }
    /** Carry the eye to a place, a direction and a width of view (smoothly; at once under reduced motion). */
    const V_FLY = 2100;   // (builder 4) the most the sky may pass the middle of the view during a flight, in px a second. The limit asked for is about 2,500 for anything on screen; a lower number here makes the eye draw back farther, and then the star it flies to crosses the frame faster. 2,100 keeps both under the limit for every length of thread (tried: 1,750, 1,900, 2,100)
    function starFlyTo(E1, yaw1, pitch1, lf1, fz1, o) { wh.mute = true; wh.po = 0; wh.pp = 0; star.hold = null; handDrop();   // (a way begun by a touch: the glide of the stroke before it does not take it back, and the hand holds nothing)   // o (builder 4): { tr: this flight carries a touch (see pIn, pOut), touch: from rest (one clock for all), T: its length, arc: fly as an arc, bow: how far the thread it follows bows upward, thread: a word's thread is lit under it }
      star.fzTo = fz1 || 0;
      cam.a += cam.yaw.x; tgt.yaw = 0; cam.yaw.x = 0; cam.yaw.v = 0; cam.aTo = null;   // (among the stars cam.a is the whole direction of the eye)
      const yaw0 = cam.a, E0 = [star.E[0].x, star.E[1].x, star.E[2].x], dist = Math.hypot(E1[0] - E0[0], E1[1] - E0[1], E1[2] - E0[2]), ang = Math.abs(wrapA(yaw1 - yaw0));
      star.Eto = E1.slice(); star.lfTo = lf1; vel.a = vel.yaw = vel.pitch = 0; star.orb = 0; star.glide = null;
      if (S.reduced && o && o.tr && dist > 2 && canvas && canvas.style) { canvas.style.transition = 'none'; canvas.style.opacity = '0.3'; requestAnimationFrame(() => requestAnimationFrame(() => { canvas.style.transition = 'opacity 260ms ease-out'; canvas.style.opacity = '1'; })); }   // (builder 4) reduced motion: the eye moves at once; the cut is softened by one short fade of the whole picture
      if (S.reduced || (dist < 2 && ang < 0.002 && Math.abs(lf1 - star.lf.x) < 0.002)) { for (let q = 0; q < 3; q += 1) { star.E[q].x = E1[q]; star.E[q].v = 0; } star.lf.x = lf1; star.lf.v = 0; cam.a = yaw1; tgt.pitch = cam.pitch.x = pitch1; cam.pitch.v = 0; star.fly = null; return; }
      star.fly = { t: 0, T: Math.max(clamp(0.55 + 0.4 * ang + dist / 9000, 0.6, 1.5), Math.abs(star.fzTo - star.fz.x) > 0.02 ? 1.3 : 0), E0, E1: E1.slice(), yaw0, dyaw: wrapA(yaw1 - yaw0), p0: cam.pitch.x, p1: pitch1, lf0: star.lf.x, lf1, fz0: star.fz.x, fz1: star.fzTo };
      if (o) { const fl = star.fly; fl.tr = !!o.tr; fl.touch = !!o.touch; fl.thread = !!o.thread; if (o.T) fl.T = Math.max(o.T, Math.abs(fl.fz1 - fl.fz0) > 0.02 ? 1.3 : 0);
        if (o.arc) { /* how far it turns, how long it may take (0.9 s, longer for a longer way, up to 1.6 s), and how far the eye must draw back in the middle so that the sky passes no faster than V_FLY at the peak of the curve */
          const s0 = Math.sin(yaw0), c0 = Math.cos(yaw0), s1 = Math.sin(yaw1), c1 = Math.cos(yaw1), r0 = E0[0] * s0 + E0[2] * c0, r1 = E1[0] * s1 + E1[2] * c1, dAng = Math.hypot(fl.dyaw, (E1[1] - E0[1]) / STAR_R), T = Math.max(clamp(0.9 + 0.45 * dAng, 0.9, 1.6), Math.abs(fl.fz1 - fl.fz0) > 0.02 ? 1.3 : 0);
          /* L: how far the view must draw back at its farthest (as a logarithm), found so that at no moment of the flight the sky passes the middle of the view faster than V_FLY. The turn runs on the flight's own
           * eased curve; the drawing back rises and falls once over the flight, slowest at both ends and at its farthest. Lp of it is travel toward the far side of the ring, the rest a wider view. */
          const rm = (r0 + r1) / 2, dist = Math.max(200, STAR_R - rm), k0 = dAng * STAR_R * Math.exp((fl.lf0 + lf1) / 2) / dist / (T * V_FLY); let L = 0;
          for (let q = 0.05; q < 0.951; q += 0.05) { const dm = 30 * q * q * (1 - q) * (1 - q), b = Math.pow(Math.sin(Math.PI * q), 1.5), need = k0 * dm;   /* (the drawing back follows sin to the power 1.5: of the curves tried it lets the star he is flying to cross the frame slowest, under 2,400 px a second for any length of thread) */ if (need > 1) L = Math.max(L, Math.log(need) / b); }
          L = Math.min(L, 2.6); const Lp = Math.min(L, Math.log(1 + Math.max(0, rm + 0.66 * STAR_R) / dist));
          fl.arc = true; fl.T = T; fl.r0 = r0; fl.r1 = r1; fl.o0 = [E0[0] - r0 * s0, E0[2] - r0 * c0]; fl.o1 = [E1[0] - r1 * s1, E1[2] - r1 * c1]; fl.L = L; fl.pull = Lp; fl.dip = Math.min(L - Lp, 1.3); fl.bow = o.bow || 0; } }
    }
    /** Turn the ring of stars about its hub by th: the eye travels round with its view, so the near stars pass the deeper ones. */
    function starOrbit(th) {
      if (!th) return; const c = Math.cos(th), s = Math.sin(th), E = star.E, T = star.Eto; let x = E[0].x, z = E[2].x; E[0].x = x * c + z * s; E[2].x = z * c - x * s; x = E[0].v; z = E[2].v; E[0].v = x * c + z * s; E[2].v = z * c - x * s; x = T[0]; z = T[2]; T[0] = x * c + z * s; T[2] = z * c - x * s; cam.a += th;
    }
    /** The stars' own clock: where the eye is, each frame. Travel begun by a touch runs its course unless his hand takes over; everything else follows his hand with a little weight. */
    function starStep(dt, on) {
      if (!star.ok) return;
      if (NEXT) { const st = star, nowR = performance.now(); if (st.diveZ > 0 && st.dove >= 0 && nowR - (st.ranAt7 || nowR) > 250) { st.diveT7 = S.t - 1; st.doveAt = S.t - 1; st.diveZ = Math.min(st.diveZ, DIVE_Z * 0.7); } st.ranAt7 = nowR; }   /* (level-up, the next look: the sky has stood still under an open page and runs again: the paper closes on the kanji at once. It stood 0.9 s as a flat wall first: census g10, all three critics) */
      { const st = star; if (st.diveZ > 0 && !(hand.anc && hand.kind === 'zoom') && (S.t - (st.diveT7 || -9) > 0.9 || (hand.anc && hand.kind !== 'zoom')) && !(st.dove >= 0 && S.t - (st.doveAt || 0) < 0.5)) { st.diveZ = Math.max(0, st.diveZ - dt * DIVE_Z / 0.42); if (!(st.diveZ > 0)) st.dove = -1; } else if (!(st.diveZ > 0)) st.dove = -1;
        { const kf = 1 - st.fzS, act = st.act7; st.stoodK = kf;
          if (st.fzS > 0.5) st.wasFar7 = true; else if (st.wasFar7 && st.fzS < 0.02 && st.fzTo <= 1e-3) { st.wasFar7 = false; st.panned7 = true; }   // (come down from the farthest view: who stands forward here is decided as after a carry)
          const rest7 = st.home && st.ok && st.kk > 0.99 && !hand.anc && !st.fly && !pt.down && st.sel < 0 && st.word < 0 && !st.wv && st.con1 < 0 && st.fzTo <= 1e-3 && st.fzS < 0.02 && !(W.web && W.web.isOpen()) && !(wh.po || wh.pp) && Math.abs(vel.a) < 0.003, quiet7 = performance.now() - wh.t;
          if (hand.anc) st.lastKind7 = hand.kind;
          if (NEXT && !rest7 && hand.anc && (hand.kind === 'pad' || hand.kind === 'drag') && st.home && st.ok && st.kk > 0.99 && !st.fly && st.sel < 0 && st.word < 0 && !st.wv && st.con1 < 0 && st.fzTo <= 1e-3 && st.fzS < 0.02 && !(W.web && W.web.isOpen()) && S.t - (st.carryAt7 || 0) > 0.14) { st.carryAt7 = S.t; standAgain('carry'); }   /* (level-up, the next look: see standAgain) */
          if (rest7 && st.panned7 && quiet7 > (NEXT && (st.lastKind7 === 'pad' || st.lastKind7 === 'drag') ? 90 : 260)) { standAgain(false); st.recheck7 = 1; }   /* (level-up, the next look: it begins as the sky comes to rest, not a quarter second after: census U3, "nearly settles and then visibly reframes") */
          else if (rest7 && st.zoomed7 && !st.panned7 && quiet7 > 320) standAgain(true);   /* (the next look kept 130 ms here for a while: with it the families changed rank between two spreads of one way in, and the way down from the whole ring ended somewhere else than the trunk's, in a broken picture: study/critics-2. A carry is another matter, see standAgain) */
          else if (rest7 && st.recheck7 && !st.panned7 && !(st.moving7 > 0)) { st.recheck7 = 0; standAgain(false); }   // (once more when all have arrived: a family that came over or went back may have changed who is in the middle. Once only: no family is sent to and fro)
          if (act && act.length) { const a = S.reduced ? 1 : (NEXT ? hand.anc && hand.kind === 'zoom' : hand.anc) || (st.fly && st.fly.arrive) ? 0 : NEXT ? (1 - Math.exp(-dt / (hand.anc ? 0.15 : STAND_T))) * (st.sa7 = (st.sa7 == null ? 1 : st.sa7) + (1 - (st.sa7 == null ? 1 : st.sa7)) * (1 - Math.exp(-dt / 0.07))) : 1 - Math.exp(-dt / STAND_T), m0 = planeM()[0]; let n = 0, mv = 0;   /* (the next look: it sets off over four frames instead of at its fastest, and then keeps the trunk's own pace; a slower pace was tried in round 1 and made every landing late) */
            for (let q = 0; q < act.length; q += 1) { const c = st.cons[act[q]]; if (!c) continue; const t = c.off7 || ZERO3, o = c.o7 || (c.o7 = [0, 0, 0]), mt = c.m7 || m0; let far = 0; for (let j = 0; j < 3; j += 1) { o[j] += (t[j] - o[j]) * a; far = Math.max(far, Math.abs(t[j] - o[j])); } if (far < 0.05) { o[0] = t[0]; o[1] = t[1]; o[2] = t[2]; far = 0; }
              let mm = c.mm7 || m0; mm += (mt - mm) * a; let fm = Math.abs(mt - mm); if (fm < 0.004) { mm = mt; fm = 0; } c.mm7 = mm;
              famPlace(c, [o[0] * kf, o[1] * kf, o[2] * kf]); if (far > 0 || fm > 0) mv += 1; if (far > 0 || fm > 0 || c.off7 || c.m7) { act[n] = act[q]; n += 1; } }
            act.length = n; st.moving7 = mv; } else st.moving7 = 0; } }   /* (star7) see starDive, starStand. NOT a line comment: the rest of this line is the step that fades the stars for the other orders; a line comment here left it dead from 27 Nov 00:33 to 19:00 and 形 音 部 読 changed nothing on the screen */ const to = on ? 1 : 0; if (S.reduced) { star.k.x = to; star.k.v = 0; } else { spring(star.k, to, 3.6, dt); if (Math.abs(star.k.x - to) < 0.003) { star.k.x = to; star.k.v = 0; } }
      const k = clamp(star.k.x, 0, 1); star.kk = k * k * (3 - 2 * k); S.stereo = star.kk; S.starK = lerp(1, 0.34, star.kk);   // (the dust of the sky behind steps back: here the stars are the kanji. In the farthest view the zenith keeps its own stars: see uZen in FS_COMP)
      const lb = Math.log(S.F); if (star.lb && Math.abs(lb - star.lb) > 1e-6) { star.lf.x += lb - star.lb; star.lfTo += lb - star.lb; } star.lb = lb; if (!star.home) { star.lf.x = star.lfTo = lb; }
      if (star.kk > 0) {
        if (star.fly) { const fl = star.fly; fl.t = Math.min(1, fl.t + (fl.hold ? 0 : dt / fl.T)); const q = fl.t, s = q, m = fl.arrive ? 1 - Math.pow(1 - s, 4) /* (star7: the arrival: fast at first, settling long) */ : s * s * s * (s * (6 * s - 15) + 10); if (fl.lens) for (const z of fl.lens) z.c.mm7 = z.m0 + (z.m1 - z.m0) * m; for (let c = 0; c < 3; c += 1) { star.E[c].x = fl.E0[c] + (fl.E1[c] - fl.E0[c]) * m; star.E[c].v = 0; }
          let dip = 0; if (fl.arc) { const b = Math.pow(Math.sin(Math.PI * q), 1.5), yw = fl.yaw0 + fl.dyaw * m, r = STAR_R - (STAR_R - (fl.r0 + (fl.r1 - fl.r0) * m)) * Math.exp(fl.pull * b), sy = Math.sin(yw), cy = Math.cos(yw); star.E[0].x = r * sy + fl.o0[0] * (1 - m) + fl.o1[0] * m; star.E[2].x = r * cy + fl.o0[1] * (1 - m) + fl.o1[1] * m; star.E[1].x += fl.bow * Math.sin(Math.PI * m); dip = fl.dip * b; }   // (an arc: the eye stays on the line from the hub through what it looks at, draws back toward the far side of the ring in the middle of the flight, and widens its view a little past that, so the sky never passes faster than it can be read; see starFlyTo)
          cam.a = fl.yaw0 + fl.dyaw * m; cam.pitch.x = tgt.pitch = fl.p0 + (fl.p1 - fl.p0) * m; cam.pitch.v = 0; star.lf.x = fl.lf0 + (fl.lf1 - fl.lf0) * m - dip; star.lf.v = 0; star.fz.x = fl.fz0 + (fl.fz1 - fl.fz0) * m; star.fz.v = 0; if (q >= 1) star.fly = null; }   // (the fold into the farthest view and out of it runs on the flight's own curve: one movement, not two)
        else { if (wh.po || wh.pp) { const k = 1 - Math.exp(-dt * 60), a = Math.abs(wh.po) < 2e-6 ? wh.po : wh.po * k, b = Math.abs(wh.pp) < 2e-6 ? wh.pp : wh.pp * k; wh.po -= a; wh.pp -= b; if (a) starOrbit(a); if (b) { const np = clamp(tgt.pitch + b, -0.5, 1.15), d = np - tgt.pitch; tgt.pitch = np; cam.pitch.x += d; } }   // (the hand on a trackpad: its steps reach the eye over about one frame, both ways alike)
          if (star.glide) { const g = star.glide, f = Math.exp(-g.t / 0.22); star.orb += g.va * f * dt; tgt.pitch += g.vp * f * dt; g.t += dt; if (g.t >= 1.1) star.glide = null; }   // letting go: the ring glides on and comes to rest in four tenths of a second, without a stop and without a bounce
          if (star.orb) { const st2 = Math.abs(star.orb) < 1e-5 ? star.orb : star.orb * (1 - Math.exp(-dt * 26)); starOrbit(st2); star.orb -= st2; }
          /* coming nearer or drawing back: what stood under the pointer is held under it. The travel itself keeps the wall of stars there; this keeps the family's own body there while its depth changes with the eye */
          if (star.hold) { const h = star.hold; if ((S.t - h.t > 0.9 && !(star.planeMove >= S.frame - 24 && S.t - h.t < 2.6)) || pt.down || star.fzTo > 1e-3 || !anchorNow(h, anc4)) star.hold = null; else { const c = star.cons[h.ci], kpx = c.uc / star.u, ex = h.x - anc4[0], ey = h.y - anc4[1];
              if (Math.abs(ex) > 0.05 || Math.abs(ey) > 0.05) { const dth = clamp(-ex / (kpx * STAR_R * anc4[2]), -0.03, 0.03), dp = clamp(ey / (S.Fz * anc4[3]), -0.03, 0.03); starOrbit(dth); tgt.pitch += dp; cam.pitch.x += dp; } } }
          for (let c = 0; c < 3; c += 1) spring(star.E[c], star.Eto[c], 13, dt); spring(star.lf, star.lfTo, 13, dt); }
        /* (builder 4) One clock for a touch: the eye's own movement. pIn: how far the touched star has come in; pOut: how far the star let go has gone back. A touch from rest runs both on the whole
         * flight; a flight from star to star lets the first go in its first two fifths and brings the next in over its second half. Without a flight (reduced motion, or the eye is already there) they
         * take a third of a second. The light of every other star (selS) goes from where it stood to 30% and back on the same clock: everything changes once, in step. */
        { const st = star, fl = st.fly, e5 = (x) => { x = clamp(x, 0, 1); return x * x * x * (x * (6 * x - 15) + 10); }; let pi, po;
          if (S.reduced) { pi = 1; po = 1; } else if (fl && fl.tr) { const m = e5(fl.t); if (fl.touch) { pi = m; po = m; } else { po = e5(fl.t / 0.42); pi = e5((fl.t - 0.5) / 0.5); } pi = Math.max(st.pIn, pi); po = Math.max(st.pOut, po); } else { pi = Math.min(1, st.pIn + dt / 0.3); po = Math.min(1, st.pOut + dt / 0.3); }
          st.pIn = st.sel >= 0 ? pi : 0; st.pOut = po; if (po >= 1) st.ank = null;
          st.selS.x = clamp(st.dim0 + ((st.sel >= 0 || st.wv ? 1 : 0) - st.dim0) * (st.sel >= 0 ? pi : st.wv ? st.wv.a : po), 0, 1); st.selS.v = 0; st.selA = st.pIn;
          /* (star6) the word's own view on its own clock: from the touch, as long as its one movement takes (v.T, see wordOpen; on the second half of the eye's way where a step back makes the eye travel); the one that leaves takes a little over a quarter of a second */
          { const v = st.wv, vo = st.wvOut; if (v) { if (S.reduced) v.a = 1; else if (fl && fl.tr && v.fly) v.a = Math.max(v.a, e5((fl.t - 0.5) / 0.5)); else { v.fly = false; v.a = Math.min(1, v.a + dt / (v.T || 0.45)); } }
            if (vo) { vo.a -= dt / 0.28; if (vo.a <= 0 || S.reduced) st.wvOut = null; } st.wpK = S.reduced ? (st.wvP ? 1 : 0) : clamp((st.wpK || 0) + (st.wvP ? dt : -dt) / 0.28, 0, 1); st.wvK = Math.max(v ? v.a : 0, st.wvOut ? st.wvOut.a : 0, st.wpK); }
          if (st.prev) { st.prev.a -= dt / 0.25; if (st.prev.a <= 0 || S.reduced) { layMarks(st.prev.lay, 2, 0); st.prev = null; } }   // the words of the star let go leave in a quarter of a second (they are not cut off)
          if (st.thread && !(fl && fl.thread)) { st.thread.a1 -= dt / 0.25; if (st.thread.a1 <= 0 || S.reduced) st.thread = null; } }   // the thread he flew along stays lit until he has arrived, then gives way to the same word in the star's own ring
        const isFar = star.fzTo > 0.5; if (isFar !== star.far) { star.far = isFar; if (W.onOver && on) W.onOver(isFar); } }
      if (!star.fly) { spring(star.fz, star.fzTo, S.t - (star.fzAt7 || -9) < 0.7 ? 22 : 3.4, dt);   /* (star7) under a pad's pinch the fold keeps up with the fingers */ if (Math.abs(star.fz.x - star.fzTo) < 0.0015) { star.fz.x = star.fzTo; star.fz.v = 0; } } if (S.reduced) star.fz.x = star.fzTo; /* (by the wheel the fold takes about a second; by the seal it follows the flight, see starStep) */ { const q = clamp(star.fz.x, 0, 1); star.fzS = q * q * (3 - 2 * q); }
      S.Fz = Math.exp(lerp(star.lf.x, starLzen(), star.fzS)); S.zen = star.fzS * star.kk;
    }
    /* the focal length of the farthest view: the foot of the ring of stars (a little under the horizon) just inside the shorter side of the view */
    const starLzen = () => Math.log(Math.max(40, (Math.min(S.W / 2 - 30, (S.H - S.foot) / 2 - 34)) / 2.48));   // (2.48: the ring stands as large as the view allows without cutting the largest figures at the frame; the rim of cloud beyond it is narrow, see uZen in FS_SKY)
    /** The farthest view of the stars (the whole ring of constellations round the zenith, as figures with names), and back from it. */
    function starFar(on) {
      const a = cam.a + cam.yaw.x, re = on ? -0.66 * STAR_R : STAR_R - star.u * S.F / HOME_U;
      if (on) { if (!nearby) { const g = eyeGoal(); nearby = { E: g.E.slice(), a: g.a, p: g.p, lf: g.lf, fz: g.fz }; } }
      else if (nearby) { const g = nearby; nearby = null; starFlyTo(g.E.slice(), g.a, g.p, g.lf, g.fz || 0); if (W.web && W.web.isOpen()) W.web.close(); return; }
      starFlyTo([re * Math.sin(a), 12 * star.u, re * Math.cos(a)], a, 0.02, Math.log(S.F), on ? 1 : 0); if (W.web && W.web.isOpen()) W.web.close();   // (from far off the eye looks a little up: the band of constellations under the dome, not the sea of clouds)
    }
    var nearby = null;   // the eye's place before the farthest view: one copy, taken on the first starFar(true)
    /* the map companion's hooks: a realm's place in the stars, and a one-use way back from a dive */
    W.nightPoint = (regionIndex, out) => {
      if (!star.ok || S.dead || W.lens !== 'star') return false;
      if (!Number.isInteger(regionIndex) || regionIndex < 0 || !star.realms || regionIndex >= star.realms.length) return false;
      if (!out || typeof out !== 'object' || out.length < 2 || typeof out[0] !== 'number' || typeof out[1] !== 'number') return false;
      const rm = star.realms[regionIndex];
      return !!rm && !!rm.M && sproj(rm.M, 0, out);
    };
    W.nightBookmark = () => {
      if (S.dead || !star.ok || W.lens !== 'star' || star.word >= 0 || star.sel >= 0 || star.wv) return null;
      const g = eyeGoal(), con1 = star.con1, origin = star.bearingCi, back = { E: g.E.slice(), a: g.a, p: g.p, lf: g.lf, fz: g.fz };
      let used = false;
      return () => {
        if (used) return false;
        used = true;
        if (S.dead || !star.ok || W.lens !== 'star') return false;
        W.starLetGo(true);
        star.con1 = con1;
        star.bearingCi = origin;
        starFlyTo(back.E.slice(), back.a, back.p, back.lf, back.fz || 0);
        if (W.onStar) W.onStar();
        return true;
      };
    };
    /** Back to the resting place, by travel. */
    function starHomeFly() {
      const E0 = [star.E[0].x, star.E[1].x, star.E[2].x], a0 = cam.a + cam.yaw.x, p0 = cam.pitch.x, l0 = star.lf.x; starHome(); const E1 = star.Eto.slice(), a1 = cam.a;
      for (let q = 0; q < 3; q += 1) star.E[q].x = E0[q]; cam.a = a0; cam.pitch.x = tgt.pitch = p0; star.lf.x = l0; starFlyTo(E1, a0 + wrapA(a1 - a0), 0.02, Math.log(S.F));
    }
    W.starHome = starHomeFly;
    /* for the passage between this order and the others: every word leaves from, and returns to, its first star */
    function layoutStar(out) {
      layoutForm(out); const D = W.D; for (let i = 0; i < W.n; i += 1) { let k0 = -1; for (const k of D.words[i][4]) if (star.con[k] >= 0) { k0 = k; break; } if (k0 < 0) continue; const o = i * 3, q = k0 * 3; out[o] = star.P[q]; out[o + 1] = star.P[q + 1]; out[o + 2] = star.P[q + 2]; }
    }
    /** Arrive at a star, by any route: it stands in the middle of the view, the largest thing there, its constellation
     * round it, and every word that holds it lit. */
    /* (builder 4) where the eye is going, or stands: what Escape and the trail restore */
    function eyeGoal() { const fl = star.fly, con1 = star.con1; return fl ? { con1, E: fl.E1.slice(), a: fl.yaw0 + fl.dyaw, p: fl.p1, lf: fl.lf1, fz: fl.fz1 } : { con1, E: star.Eto.slice(), a: cam.a + cam.yaw.x, p: tgt.pitch, lf: star.lfTo, fz: star.fzTo }; }
    /** (builder 4) Arrive at a star, by any route. One movement of the eye brings it to the middle of the view, never more than about 1.6 times nearer than he was; everything else changes once, in
     * step with that movement (see starStep). o.via: the word he is flying along (its thread stays lit under the eye, and at the star it is held); o.back: a step back to that place of the trail.
     * A star already in the trail is returned to as it was left: the eye's place and the steps that were open. */
    /* (star7) where a star is drawn, as a place in the sky: its family's middle and the star's own place from it at the measure the body is drawn at; and how far off the eye must stand for it to be `size` px tall */
    const P7 = [0, 0, 0], X7_ = [0, 0, 0], sm7 = () => S.small;
    function starPlace(k) { const st = star, c = st.cons[st.con[k]], mf = c.mm7 || planeM()[0], m = st.role[k] === 0 ? mf : lerp(mf, Math.max(mf, lerp(mf, 1, 0.9)), 0.55), o = k * 3; X7_[0] = c.C[0] + (st.P[o] - c.C[0]) * m; X7_[1] = c.C[1] + (st.P[o + 1] - c.C[1]) * m; X7_[2] = c.C[2] + (st.P[o + 2] - c.C[2]) * m; return X7_; }
    function starNear(k, size) { const st = star, per = st.role[k] === 0 ? 24 * st.rf[k] / 34 : (5 + 4.2 * st.mag[k]) * fld7(st.cons[st.con[k]].mm7) / 26 * (1 - 0.4 * st.rn[k] * st.rn[k]); return Math.max(34, st.u * S.F * (st.cons[st.con[k]].mm7 || planeM()[0]) * per / size); }
    /* (star7) A KANJI THE FINGERS HAVE BROUGHT NEAR IS FRAMED WHERE IT STANDS. Star Sky 6 framed a kanji when it was touched: the eye flew to it, its readings and meaning stood under it,
     * what it is made of under that (its radical in the red), and its words round it. Coming near with the fingers arrives at the same thing without a flight: past CLOSE_IN px the
     * kanji that is held is framed in place, and its ring is laid out for where it stands. Drawn back under CLOSE_OUT px it is let go, where the eye is. */
    const CLOSE_IN = 112, CLOSE_OUT = 86, DIVE_Z = 0.3;
    /* how much farther out the ring of a framed kanji stands than it was laid out to (for a kanji of lay.cs px): by what the kanji's own edge has moved out, so every word keeps its clearance and the outer arcs are not flung from the frame */
    const ringOut = (cs, cs0) => Math.max(0, (cs - cs0) * 0.6);
    function starSelHere(k) { const st = star; if (st.sel === k || !(st.con[k] >= 0)) return false; river.sel = -1; starDrop();
      st.sel = k; st.pIn = 0; st.selA = 0; st.dim0 = st.selS.x; st.lay = starLayout(k, -1, [st.sx[k] + st.dx[k], st.sy[k] + st.dy[k]]); layMarks(st.lay, 0, 1); st.lay.open = 1; st.why = -1; st.con1 = -1; st.thread = null;
      st.rest = null; st.places.length = 0; st.places.push({ k, open: 1, why: -1, via: -1, view: eyeGoal() }); st.trail = trailOf(); st.byHand = true; st.hold7 = NEXT; if (W.onStar) W.onStar(); return true; }
    /* (star7) THE DIVE. A kanji is never drawn larger than CAP px: past that a glyph is a wall of ink, not a character. There the way in goes on INTO the kanji: for a further third of a
     * spread, paper opens from it and it stands on the paper in ink; then its own page opens (the app's, through the same door a touch uses). The eye has not moved: when the page is
     * closed, or the fingers come back together before it opened, the paper closes on the kanji and the sky is exactly as it was left.
     *   The hook: at the threshold the window is told, `bunki:sky-dive` with { kind: 'kanji', char, stage: 'page' }. Whoever wants the way to go deeper than the page listens for it. */
    function starDive(k) { const st = star; if (st.dove === k) return; st.dove = k; st.doveAt = S.t; st.deaf7 = performance.now() + 600; const ch = W.D.kanji[k][0], t = { kind: 'kanji', char: ch, dive: true }; if (NEXT) { t.next = true; t.size = st.cs[k]; t.paper = W.paper7(); }   /* (level-up, the next look: what the mount's veil needs, handed through the door: how large the kanji is written and the paper's ground. The mount reads nothing of the world for it: tools/sky-ear-surface.test.mjs pins what it may read) */
      try { window.dispatchEvent(new CustomEvent('bunki:sky-dive', { detail: { kind: 'kanji', char: ch, stage: 'page' } })); } catch (err) { /* no listener can stop the sky */ }
      if (opt.onOpen && (!opt.canOpen || opt.canOpen(t))) opt.onOpen(t);
      handDrop(); }   // (the fingers have gone through: the hand holds nothing, so the eye stands exactly where it stood when the page is closed again)
    let diveEl = null, diveCv = null, diveKey = '';
    const rgbOf = (v, d) => { const t = String(v || '').trim(); let m = /^#([0-9a-f]{6})$/i.exec(t); if (m) return [parseInt(m[1].slice(0, 2), 16), parseInt(m[1].slice(2, 4), 16), parseInt(m[1].slice(4, 6), 16)]; m = /rgba?\((\d+)[,\s]+(\d+)[,\s]+(\d+)/.exec(t); return m ? [+m[1], +m[2], +m[3]] : d; };
    function diveGlyph(k, cs) { const d = Math.min(S.dpr || 1, 2), px = Math.min(Math.round(cs * d), CUT_MAX), pad = 12, w = Math.ceil(px * 1.12) + pad * 2, h = Math.ceil(px * 1.30) + pad * 2, key = k + ':' + px + ':' + S.look + (NEXT && diveInk ? ':' + diveInk.join('.') + (diveDark ? 'd' : 'l') : ''); if (key === diveKey) return; diveKey = key;
      diveCv.width = w; diveCv.height = h; diveCv.style.width = (w / d) + 'px'; diveCv.style.height = (h / d) + 'px'; diveCv.dataset.w = String(w / d); diveCv.dataset.h = String(h / d);
      const g = diveCv.getContext('2d', { willReadFrequently: true }), cst = getComputedStyle(wrap), ink = NEXT && diveInk ? diveInk : rgbOf(cst.getPropertyValue('--color-ink'), [27, 20, 16]), red = NEXT && diveDark ? S.pal.cord.map((v) => Math.round(v * 255)) : rgbOf(cst.getPropertyValue('--color-seal'), [179, 49, 42]);   /* (the next look: the kanji in the colour of the page's own writing; on a dark page its radical in the sky's red) */
      g.globalCompositeOperation = 'source-over'; g.fillStyle = '#000'; g.fillRect(0, 0, w, h); g.globalCompositeOperation = 'lighter'; g.font = FONT_W(px); g.textBaseline = 'alphabetic'; g.textAlign = 'center'; g.fillStyle = '#ff0000'; g.fillText(W.D.kanji[k][0], w / 2, pad + px * 1.02); g.globalCompositeOperation = 'source-over';
      const img = g.getImageData(0, 0, w, h), grid = radGrid(k), q = img.data; if (grid) radSplit(img, w, h, grid);
      for (let i = 0; i < q.length; i += 4) { const a = q[i], b = q[i + 1], cov = Math.min(255, a + b); if (!cov) { q[i] = q[i + 1] = q[i + 2] = q[i + 3] = 0; continue; } const t = b / (a + b); q[i] = ink[0] + (red[0] - ink[0]) * t; q[i + 1] = ink[1] + (red[1] - ink[1]) * t; q[i + 2] = ink[2] + (red[2] - ink[2]) * t; q[i + 3] = cov; }
      g.putImageData(img, 0, 0); }
    /* (level-up, the next look) THE PAPER IS THE PAGE'S OWN. The paper that opened from a kanji was the app bar's tan, with the kanji in dark ink; the page that followed in a dark
     * look is dark with the kanji light: nothing carried over (census U5; all three critics). Here the paper takes the ground of the page it leads to (read once as it begins to
     * open: asking the page for a colour makes the browser work out its styles) and the kanji stays as the sky writes it: the sky's own light, its radical in the sky's red. */
    let diveBg = null, diveInk = null, diveDark = true;
    const cssRgb = (() => { let g = null; return (css) => { try { if (!css) return null; if (!g) { const c = document.createElement('canvas'); c.width = c.height = 1; g = c.getContext('2d', { willReadFrequently: true }); } g.clearRect(0, 0, 1, 1); g.fillStyle = css; g.fillRect(0, 0, 1, 1); const q = g.getImageData(0, 0, 1, 1).data; return q[3] > 127 ? [q[0], q[1], q[2]] : null; } catch (err) { return null; } }; })();   /* (any colour the browser can write, as three numbers) */
    const pageGround = () => { if (diveBg) return diveBg; let bg = null, ink = null; try { const sh = document.getElementById('sheet'), cs = sh ? getComputedStyle(sh) : null; bg = cs ? cssRgb(cs.backgroundColor) : null; ink = cs ? cssRgb(cs.color) : null; if (!bg) bg = cssRgb(getComputedStyle(document.body).backgroundColor); } catch (err) { bg = null; }
      diveBg = bg ? [bg[0] / 255, bg[1] / 255, bg[2] / 255] : S.pal.c[1]; diveDark = diveBg[0] * 0.2126 + diveBg[1] * 0.7152 + diveBg[2] * 0.0722 < 0.4; diveInk = ink || (diveDark ? S.pal.text.map((v) => Math.round(v * 255)) : [27, 20, 16]); return diveBg; };
    W.paper7 = () => { const c = pageGround(); return 'rgb(' + Math.round(c[0] * 255) + ',' + Math.round(c[1] * 255) + ',' + Math.round(c[2] * 255) + ')'; };   /* (for the veil in mount.mjs: the same ground as the paper) */
    function diveDraw() { const st = star, p = clamp((st.diveZ || 0) / DIVE_Z, 0, 1), k = st.sel;
      if (!(p > 0.002) || k < 0 || !(st.cs[k] > 0)) { diveBg = null; if (diveEl && diveEl.style.display !== 'none') diveEl.style.display = 'none'; return; }
      if (!diveEl) { diveEl = document.createElement('div'); diveEl.className = 'dive7'; diveEl.setAttribute('aria-hidden', 'true'); diveCv = document.createElement('canvas'); diveEl.appendChild(diveCv); wrap.appendChild(diveEl); }
      const x = st.sx[k] + st.dx[k], y = st.sy[k] + st.dy[k], cs = st.cs[k], e = p * p * (3 - 2 * p), R = lerp(cs * 0.7, Math.hypot(S.W, S.H) * 1.3, e * e), pc = NEXT ? pageGround() : opt.paper ? opt.paper() : null, rgb = pc ? [Math.round(pc[0] * 255), Math.round(pc[1] * 255), Math.round(pc[2] * 255)].join(',') : '246,236,217';
      diveEl.style.display = 'block'; diveEl.style.background = 'radial-gradient(circle at ' + x.toFixed(1) + 'px ' + y.toFixed(1) + 'px, rgba(' + rgb + ',' + Math.min(1, 0.25 + e * 1.2).toFixed(3) + ') 0, rgba(' + rgb + ',' + Math.min(1, e * 1.25).toFixed(3) + ') ' + (R * 0.72).toFixed(1) + 'px, rgba(' + rgb + ',0) ' + R.toFixed(1) + 'px)';
      diveGlyph(k, cs); diveCv.style.left = (x - (+diveCv.dataset.w) / 2).toFixed(2) + 'px'; diveCv.style.top = (y - (+diveCv.dataset.h) / 2).toFixed(2) + 'px'; diveCv.style.opacity = smooth(0.12, 0.7, p).toFixed(3); }
    W.diveDraw = diveDraw;
    function starGo(k, o) { river.sel = -1; o = o && typeof o === 'object' ? o : {};
      if (!star.ok || !(k >= 0) || !(star.con[k] >= 0)) return false; if (W.web && W.web.isOpen()) W.web.close(); if (W.lens !== 'star') setLens('star'); if (tgt.ov > 0.5) setOver(false); if (!star.home) starHome();
      const st = star, from = st.sel, P = st.P, q3 = k * 3, wasFar = st.fzTo > 0.5, goal = eyeGoal(), via = o.via != null ? o.via : -1;
      if (!st.places.length) st.rest = goal; else { const pl0 = st.places[st.places.length - 1]; if (pl0.k === from) { pl0.open = st.lay ? st.lay.open : 1; pl0.why = st.why; pl0.view = goal; } else if (pl0.w != null && st.wv && pl0.w === st.wv.wi) pl0.view = goal; /* (star6: he leaves an open word for one of its kanji: where the eye stood is kept for the way back) */ }   // remembered: the eye's place before the first touch, and at each star what was open when he left it
      let at = o.back != null ? o.back : o.fwd ? -1 : st.places.findIndex((p) => p.k === k), pl;   // (truth round: o.fwd, from an open word: always a step forward, see W.starWordKanji)
      if (at >= 0 && st.places[at] && st.places[at].k === k) { st.places.length = at + 1; pl = st.places[at]; }
      else { const X7 = starPlace(k), az = Math.atan2(X7[0], X7[2]), Dt = starNear(k, sm7() ? 70 : 104), Dn = wasFar ? Dt : Math.min(Dt, Math.max(40, Math.hypot(goal.E[0] - X7[0], goal.E[1] - X7[1], goal.E[2] - X7[2]))), re = Math.hypot(X7[0], X7[2]) - Dn; P7[0] = X7[0]; P7[1] = X7[1]; P7[2] = X7[2];   // (star7: the eye goes to stand before the star where it is drawn, as near as makes it its framed size; one that is already nearer keeps its distance)   // (the eye stays inside the wall of figure stars, level with the star, a little nearer than it was)
        pl = o.fwd && o.fwd.view ? { k, open: o.fwd.open, why: o.fwd.why, via: o.fwd.via, view: Object.assign({}, o.fwd.view) } : { k, open: 1, why: -1, via, view: { E: [re * Math.sin(az), clamp(P7[1], EYE_LO, eyeHi()), re * Math.cos(az)], a: az, p: 0, lf: Math.log(S.F), fz: 0 } }; st.places.push(pl); if (st.places.length > 7) st.places.shift(); }
      st.trail = trailOf();
      if (k !== from) { starDrop(); st.sel = k; st.pIn = 0; st.selA = 0; st.dim0 = st.selS.x; st.lay = starLayout(k, pl.via); layMarks(st.lay, 0, 1); st.byHand = false; }
      st.lay.open = clamp(pl.open, 1, st.lay.steps); st.why = pl.why >= 0 ? pl.why : via >= 0 && o.back == null && !o.quiet ? via : -1; st.con1 = -1;
      const v = pl.view, onScr = from < 0 && !wasFar && st.ss[k] > 0 && st.sx[k] > -30 && st.sx[k] < S.W + 30 && st.sy[k] > -30 && st.sy[k] < S.H + 30;
      let bow = 0; st.thread = null; if (from >= 0 && from !== k && via >= 0) { const span = Math.abs(wrapA(Math.atan2(P[q3], P[q3 + 2]) - Math.atan2(P[from * 3], P[from * 3 + 2]))); st.thread = { a: from, b: k, wi: via, a1: 1 }; bow = 0.05 * Math.min(2600, Math.hypot(STAR_R * span, P[q3 + 1] - P[from * 3 + 1])); }
      starFlyTo(v.E, v.a, v.p, v.lf, v.fz || 0, onScr ? { tr: true, touch: true, T: clamp(0.7 + 0.2 * Math.hypot(st.sx[k] - S.px, st.sy[k] - S.py) / 600, 0.7, 0.9) } : { tr: true, touch: from < 0, arc: true, bow, thread: !!st.thread });
      if (W.onStar) W.onStar(); return true;
    }
    /* the touched star is let go: its words fade (they are not cut off), and it goes back to its own size and place on the clock of whatever movement follows (pOut) */
    function starDrop() { const st = star; if (st.wv) wordShut(); /* (star6: whatever lets a kanji go also lets an open word leave) */ st.why = -1; st.word = -1; if (st.sel < 0) return; if (st.prev) layMarks(st.prev.lay, 2, 0); st.prev = st.selA > 0.02 && !S.reduced ? { k: st.sel, lay: st.lay, a: st.selA } : null; layMarks(st.lay, 1, st.prev ? 2 : 0);
      st.ank = S.reduced ? null : { k: st.sel, e0: st.pIn }; st.pOut = 0; st.pIn = 0; st.dim0 = st.selS.x; st.sel = -1; st.selA = 0; st.lay = null; }
    /* which words are written on a touched star's lines just now (1), or on those of the star let go and fading (2): their lights in the field stand back meanwhile, so every word is written once */
    function layMarks(lay, from, to) { if (lay) for (const it of lay.items) if (!from || star.layMark[it.wi] === from) star.layMark[it.wi] = to; }
    /** Frame a whole constellation. */
    function starFrame(ci) {
      const c = star.cons[ci]; if (!c) return false; if (W.lens !== 'star') setLens('star'); if (!star.home) starHome();
      // The folded chart removes the offsets of the families that stepped forward.
      // Aim where this family will be when the chart unfolds, even for an instant
      // landing or a second selection before the last approach has settled.
      const placed = c.off || ZERO3, landing = c.off7 || ZERO3;
      const center = [0, 1, 2].map(i => c.C[i] - placed[i] + landing[i]);
      const az = Math.atan2(center[0], center[2]), mind = Math.min(S.W, S.H - S.foot - 120);
      // Approach far enough to read the actual leading kanji. Do not
      // inflate the glyph independently of its family or of the hand.
      const measure = 0.36 * mind * star.u / c.r, lead = c.figN ? c.members[0] : -1;
      const minimum = lead >= 0 ? 29 * 34 / (24 * star.rf[lead]) : 0;
      const un = Math.max(measure, minimum) / (c.m7 || planeM()[0]);
      const Dn = clamp(star.u * S.F / un, 120, 5600), re = Math.hypot(center[0], center[2]) - Dn;
      starDrop(); star.trail = []; star.places.length = 0; star.rest = null; star.thread = null; star.con1 = ci; starFlyTo([re * Math.sin(az), center[1], re * Math.cos(az)], az, 0, Math.log(S.F)); if (W.onStar) W.onStar(); return true;
    }
    /** One step back along the stars he has touched; from the first, the star is let go (the eye stays where it is). */
    function starBack() { const n = star.places.length;
      if (n > 1 && (star.sel >= 0 || star.wv)) { const pv = star.places[n - 2]; if (pv.w != null) return wordOpen(pv.w, { back: n - 2 }); return starGo(pv.k, { back: n - 2, via: star.places[n - 1].via }); }   // (star6: the way he came holds words as well as kanji; one step back from either, to either)
      return W.starLetGo(); }   // (builder 4: back along the thread he came by, to the star as he left it; from the first star, back to where the eye stood before the first touch)
    /* (round 2) A SECOND CLICK NEVER CLOSES THE WORD (his note 77 again, for anyone who clicks twice: "never actually opens the word itself"). A word opens at one click and travels to the middle,
     * so a second click on the same spot found the empty sky (one step back: the word was gone), or whatever had arrived there (another word opened, or the eye flew to a kanji). Three rules, all here:
     *   wordHeld: the spot where the opening click landed (24 px round it) is dead until the pointer has left it: nothing there is a door and nothing there steps back, however long after. A finger has
     *     no resting pointer: for a touch the spot is dead for two and a half seconds.
     *   wordFresh: for the first 0.7 s after a word opened, a click on the empty sky does nothing anywhere (after that it is one step back, as Escape is).
     *   the second click of a browser's own double click counts with the first as one click, anywhere among the stars (pt.multi: the browser's own count, read at mousedown; a finger: within 0.35 s and 30 px). */
    const wordHeld = (x, y) => { const v = star.wv, tp = v && v.tap; return !!tp && Math.hypot(x - tp.x, y - tp.y) <= 24 && (!tp.touch || performance.now() - tp.t < 2500); };
    const wordFresh = () => !!star.wv && performance.now() - star.wv.t0 < 700;
    /* (2026-11-25) What lies under the finger itself is chosen before anything that only lies near it. The room round a finger (14 px) and round a pointer (5 px) is for a touch that
     * lands beside everything; before, a word within that room of the finger was taken although the finger lay on a star's own character: measured, a touch 2 px off the middle of 計
     * opened the word written under it. */
    function pickStar(px, py, slop) { if (slop > 0) { const h = pickStar1(px, py, 0); if (h) return h; } return pickStar1(px, py, slop); }
    function pickStar1(px, py, slop) {
      const st = star, inB = (h) => Math.abs(px - h.x) <= h.w / 2 + slop && Math.abs(py - h.y) <= h.h / 2 + slop;
      if (st.wv && st.fzS < 0.25 && wordHeld(px, py)) return { t: 'vv', i: st.wv.wi, held: true };   // (round 2) where the opening click landed: no door, and not the empty sky either
      if (st.wv && st.fzS < 0.25) { for (const h of st.vHits) { const sl = h.t === 'vv' ? 0 : Math.min(slop, 6); if (Math.abs(px - h.x) <= h.w / 2 + sl && Math.abs(py - h.y) <= h.h / 2 + sl) return { t: h.t, i: h.i, more: h.more || 0, letter: h.letter }; } return null; }   /* (star6) a word is open: its kanji ('vk'), the words beside it ('vw') and the word itself ('vv', no door); the lights behind it are not touched */
      for (const h of st.pHits) if (Math.abs(px - h.x) <= h.w / 2 + 1 && Math.abs(py - h.y) <= h.h / 2 + 1) return { t: 'sw', i: h.wi, k: h.k, rd: W.rdS[h.wi], mate: true }; /* (a partner kanji written past a word: the same word, flown to that partner) */ for (const h of st.aHits) if (inB(h)) return { t: 'sa', i: h.ci }; /* (the door in a family's title: see all its kanji) */ for (const h of st.wHits) if (inB(h)) return { t: 'sw', i: h.wi, k: h.k, rd: W.rdS[h.wi] }; for (const h of st.oHits) if (inB(h)) return { t: 'w', i: h.wi };
      { let bw = null; for (const h of st.fHits) if (inB(h) && (!bw || h.h > bw.h)) bw = h; if (bw && bw.h >= 16) return { t: 'w', i: bw.wi }; var wordUnder = bw; }   // a word that can be read near its star (a large one before the star beside it; a small one after)
      let best = -1, bd = 1e9; for (const k of st.hits) { const dx = px - st.sx[k] - st.dx[k], dy = py - st.sy[k] - st.dy[k], rr = Math.max(9, st.cs[k] * 0.58) + slop, hb = st.cs[k] * 0.54 + slop, d2 = dx * dx + dy * dy; if ((d2 < rr * rr || (Math.abs(dx) <= hb && Math.abs(dy) <= hb)) && d2 < bd) { bd = d2; best = k; } }   /* (star7) the glyph's own square counts, not only the circle in it */
      if (best >= 0 && (!wordUnder || bd < Math.pow(Math.max(5, st.cs[best] * st.ca[best] * 0.5), 2))) return { t: 's', i: best }; if (wordUnder) return { t: 'w', i: wordUnder.wi }; if (best >= 0) return { t: 's', i: best };
      for (const h of st.nHits) if (inB(h)) return { t: 'sc', i: h.ci }; for (const h of river.hits) if (inB(h)) return { t: 'kw', i: h.i };   // (last, a word of the river of kana that is written there)
      if (st.sel < 0 && !st.wv && st.word < 0 && !star.fly) { const ci = conBody(px, py); if (ci >= 0) return { t: 'sb', i: ci }; }   // (19 Dec) nothing touched and nothing in the hand: the body of a constellation, where its stars stand, is a door into it
      return null;
    }
    /* (19 Dec, John: "every major area in the sky should be able to be clickable and enter that area") THE BODY OF A CONSTELLATION. Where its stars stand on the screen just now (their box,
     * a little wider), with at least three of them in view; where boxes overlap, the smallest, the one most surely meant. Asked only for a place, never drawn. */
    const cb = { x0: null, x1: null, y0: null, y1: null, n: null };
    function conBody(px, py) { const st = star, nc = st.cons.length; if (!cb.n || cb.n.length !== nc) { cb.x0 = new Float32Array(nc); cb.x1 = new Float32Array(nc); cb.y0 = new Float32Array(nc); cb.y1 = new Float32Array(nc); cb.n = new Int32Array(nc); }
      cb.n.fill(0); for (const k of st.hits) { const c = st.con[k]; if (!(c >= 0) || !(st.ss[k] > 0)) continue; const x = st.sx[k] + st.dx[k], y = st.sy[k] + st.dy[k]; if (!cb.n[c]) { cb.x0[c] = cb.x1[c] = x; cb.y0[c] = cb.y1[c] = y; } else { if (x < cb.x0[c]) cb.x0[c] = x; if (x > cb.x1[c]) cb.x1[c] = x; if (y < cb.y0[c]) cb.y0[c] = y; if (y > cb.y1[c]) cb.y1[c] = y; } cb.n[c] += 1; }
      let best = -1, ba = 1e12; for (let c = 0; c < nc; c += 1) { if (cb.n[c] < 3) continue; const pad = 22, w = cb.x1[c] - cb.x0[c], h = cb.y1[c] - cb.y0[c]; if (w * h < 900) continue; if (px < cb.x0[c] - pad || px > cb.x1[c] + pad || py < cb.y0[c] - pad || py > cb.y1[c] + pad) continue; const ar = (w + 2 * pad) * (h + 2 * pad); if (ar < ba) { ba = ar; best = c; } }
      return best;
    }
    /* (21 Dec) THE VIEW BEFORE A SEARCH, kept and given back (sky-web.js retNow, goRet): where the eye stands and looks, its width of view and nearness (eyeGoal), the touched star with
     * the steps that were open at it, the way he came (places) and where he stood before the first touch (rest), the framed family, the order and the view from above. Given back, the
     * eye flies there as one step back does, and the touched star is touched again as he left it. */
    const viewCopy = (v) => (v ? Object.assign({}, v, v.E ? { E: v.E.slice() } : null) : v);
    W.starSnap = () => ({ lens: W.lens, view: eyeGoal(), sel: star.sel, open: star.lay ? star.lay.open : 1, why: star.why, places: star.places.map((p) => Object.assign({}, p, { view: viewCopy(p.view) })), rest: viewCopy(star.rest), con1: star.con1, over: tgt.ov > 0.5, tgt: { yaw: tgt.yaw, pitch: tgt.pitch, offY: tgt.offY, offZ: tgt.offZ }, a: cam.a + cam.yaw.x });
    W.starRestore = (s) => {
      if (!s || !star.ok) return false;
      if (s.lens && s.lens !== 'star') { if (W.lens !== s.lens) setLens(s.lens); if (s.over !== tgt.ov > 0.5) setOver(s.over); Object.assign(tgt, s.tgt); cam.aTo = s.a; return true; }
      if (W.lens !== 'star') setLens('star'); if (tgt.ov > 0.5) setOver(false);
      if (s.sel >= 0 && star.con[s.sel] >= 0) {
        const pl = s.places.map((p) => Object.assign({}, p, { view: viewCopy(p.view) })); let at = -1; for (let q = pl.length - 1; q >= 0; q -= 1) if (pl[q].k === s.sel) { at = q; break; }
        if (at < 0) { pl.push({ k: s.sel, open: s.open, why: s.why, via: -1, view: null }); at = pl.length - 1; }
        pl.length = at + 1; Object.assign(pl[at], { view: viewCopy(s.view), open: s.open, why: s.why }); star.places = pl; star.rest = viewCopy(s.rest);
        starGo(s.sel, { back: at }); star.places[at].view = viewCopy(s.view); star.con1 = s.con1; starFlyTo(s.view.E, s.view.a, s.view.p, s.view.lf, s.view.fz || 0, { tr: true, arc: true });   /* (starGo keeps the eye of the star he leaves in that star's place: if the search had flown to this very star, that was the searched view, so the kept one is flown to after it) */
        if (W.onStar) W.onStar(); return true; }
      W.starLetGo(true); star.places.length = 0; star.rest = viewCopy(s.rest); star.con1 = s.con1 >= 0 && star.cons[s.con1] ? s.con1 : -1;
      starFlyTo(s.view.E, s.view.a, s.view.p, s.view.lf, s.view.fz || 0, { tr: true, touch: true, arc: true }); if (W.onStar) W.onStar(); return true;
    };
    W.starGo = starGo; W.starFrame = starFrame; W.starBack = starBack; W.starCon =(ci) => { star.con1 = star.con1 === ci ? -1 : ci; starDrop(); star.trail = []; star.places.length = 0; star.rest = null; star.thread = null; if (W.onStar) W.onStar(); };
    W.starAlong = (wi, k) => { if (k >= 0) return starGo(k, { via: wi }); return false; };   // a lit word touched: the eye travels along it to the partner star
    /* one more touch of the touched star: its next layer of words. A first touch of a lit word: the word says why it exists (see the margin line); the second flies along it. */
    W.starMore = () => { const lay = star.lay; if (!lay) return false; if (W.nightChart?.fanned?.lay === lay) return W.nightChart.fanned.next(); while (lay.open < lay.steps) { lay.open += 1; if (lay.items.some((it) => it.placed && it.step === lay.open - 1)) { if (W.onStar) W.onStar(); return true; } } return false; };   // (a step that found no room, on a small screen, is passed over: a touch always brings words or says there are no more)
    W.starWhy = (wi) => { if (star.why === wi) return false; star.why = wi; if (W.onStar) W.onStar(); return true; };
    W.starCount = () => { const lay = star.lay; if (!lay) return [0, 0, false]; let n = 0; for (const it of lay.items) if (it.placed && it.step < lay.open) n += 1; return [n, lay.items.length, lay.items.some((it) => it.placed && it.step >= lay.open)]; };   // what is drawn, of how many (rows the file hides are in neither number), and whether a further step is left
    W.starAway = () => star.sel >= 0 || !!star.wv || star.con1 >= 0 || star.far || Math.abs(tgt.pitch - 0.02) > 0.07 || Math.abs(Math.hypot(star.Eto[0], star.Eto[2]) - (STAR_R - star.u * S.F / HOME_U)) > 80 || Math.abs(star.Eto[1] - 12 * star.u) > 50;
    W.starKana = (i) => { if (!river.ok || i < 0 || i >= river.n) return null; river.sel = i; star.word = -1; if (W.onStar) W.onStar(); return river.w[i]; };   // a kana word of the river touched: it is lit and says what it means (the caller writes the line); it has no stars to fly to and nothing to open
    W.starWord = (wi) => { river.sel = -1; if (star.word === wi) return false; star.word = wi; star.wordS.x = 0; star.wordS.v = 0; if (W.onStar) W.onStar(); return true; };   // a first touch of a word where it floats: it shows its line and says what it is made of; false = it was already touched (the caller then opens it)
    W.starLetGo = (stay) => { const st = star; if (st.sel < 0 && st.con1 < 0 && st.word < 0 && river.sel < 0 && !st.wv) return false; river.sel = -1; st.word = -1; const had = st.sel >= 0 || !!st.wv /* (star6: an open word is let go as a touched kanji is) */, rest = st.rest; starDrop(); st.con1 = had && rest && !stay && Number.isInteger(rest.con1) && rest.con1 >= 0 && st.cons[rest.con1] ? rest.con1 : -1; st.trail = []; st.places.length = 0; st.rest = null; st.thread = null;
      if (had && rest && !stay) starFlyTo(rest.E, rest.a, rest.p, rest.lf, rest.fz || 0, { tr: true, touch: true, arc: true });   // (builder 4) letting go takes him back exactly where he stood before the first touch: the eye's place, its direction and its width of view
      if (W.onStar) W.onStar(); return true; };

    /* ------------------------------------------------------------ the hand (rebuilt 2026-11-24)
     * One rule in every order and every state: THE SKY FOLLOWS THE HAND.
     *   two fingers on a trackpad (a wheel stream without Ctrl): the sky is carried with them, both ways at once and by as
     *     much as they move; what stands under the pointer stays under it; the system's own glide carries it on.
     *   a pinch (Ctrl + wheel in Chrome and Firefox, the gesture events in Safari): nearer or farther, about the pointer.
     *   a mouse wheel (notches): nearer or farther, about the pointer: away from him comes nearer, as on a map.
     *   a drag (mouse, pen, one finger): the sky is held where it was taken; let go, it glides on and comes to rest.
     *   two fingers on glass: both at once: the place between them is carried, and their distance is nearer or farther.
     * Before this, a two-finger stroke flew the eye (one stroke with its glide made the sky twice to four times larger),
     * sideways it moved the sky up to two and a half times faster than the fingers, a stroke that was not straight made it
     * change direction at every step, the glide of a stroke let go the star he had just touched, and Safari's pinch
     * enlarged the page. Measured with tools/sky-nav-probe.mjs. */
    /* ------------------------------------------------------------ the hold (2026-11-25)
     * What the hand has taken hold of stands under it in EVERY frame, not only when a stroke has ended.
     *   hand.anc is what it took: a star ({ k, ox, oy }: the star, and where on it the hand lies) or, in the empty sky, a place in the body of the family
     * that lies nearest ({ ci, ax, ay }). (hand.gx, hand.gy) is where that must stand in this frame.
     *   A drag (a mouse, a pen, one finger): the pointer travels with what it took, so that one thing is held under the pointer from the first px to the last.
     *   Two fingers on a trackpad, and a drag that was thrown: the pointer rests and the sky passes under it, so in every frame the hand takes what stands
     * under the pointer and carries it as far as the fingers went in that frame (see handStep for why not one thing for the whole stroke).
     *   Each frame, after the eye's own step, the turn and the tilt of the eye are set so that what is held stands where it must to a tenth of a px
     * (handSolve). The place is computed for the eye as this frame will draw it, and how fast it moves with the turn and with the tilt is measured at the
     * thing itself, there and then: nothing is a frame late, nothing is eased twice, and nothing is guessed from the middle of the view.
     *   The planes (starLens): no family changes plane while a drag holds the sky, so nothing answers the hand by changing size under it; set down, the
     * planes are decided once and what was under the pointer stays there while the families take them (handSettle).
     *   Before this the turn reached the eye through an easing and the tilt through a spring, and the measure of a step was taken at the pointer with the
     * depth of the family first touched. Measured frame by frame on seven drags and seven strokes (the muted instrument is tools/sky-hold-probe.mjs):
     * a dragged star stood 16 to 35 px behind the pointer in the middle frame of a drag, 28 to 100 px at its worst, and 5 to 100 px from it after it was
     * let go (now 0.1 px at most, in every frame and after); under two fingers the sky at the pointer ran a third to a half ahead of the fingers over a
     * stroke of 761 px (now within a twelfth, by a measure that is itself that coarse; on a star, 0.2 px in 250).
     *   (Evening of 2026-11-25.) Those figures were read from a star's resting place. A star is DRAWN at its resting place plus its float (its family's slow
     * float and a little of its own), and the hand held the place it floats about. Measured on what is drawn: a dragged kanji stood up to 3 px from the
     * pointer, one dragged slowly for 4 s up to 6 px, one pressed and held for 3 s up to 4 px. The float is now part of where a star is seen (starSeen and
     * the brush share starFloat and famFloat), and a press takes hold at once (onDown): 0.1 px in every frame, also under a pointer that rests.
     *   Nearer and farther (a pinch, a wheel, two fingers on glass) hold what the pointer stands on by the same solve (hand.kind 'zoom'; before, a nudge one
     * frame late in starStep). Measured before: the kanji under the pointer stood up to 11 px from it during a pinch, and 1 to 47 px from it when the
     * eye had come to rest; now 0.1 px, and the sky stands when the hand has let go. The families keep their planes while he comes or goes and take
     * them once when he has stopped; the family he came nearer to then leads (zoomDown, star.wish; handStep says what happened when the planes were decided
     * in every frame of a zoom).
     *   The muted instrument for all of it is tools/sky-hold-probe.mjs: 39 measures, of which 17 held on the build of that morning. */
    const h4 = [0, 0], h5 = [0, 0], h6 = [0, 0];
    /* (star7) Not while a page covers the sky, nor in the moment after the fingers have gone through into one: the rest of that spread belongs to the page. A step taken then would wait with
     * the sleeping sky and move the eye when the page is closed, away from the exact place it was left. (Asked where the steps come in, not in handOpen: a hand that cannot take hold
     * falls back on the older nudge, which knows no end of the way in.) */
    const deaf7 = () => !!S.paused || performance.now() < (star.deaf7 || 0);
    const handOpen = () => W.lens === 'star' && star.ok && star.kk > 0.5 && star.fzTo <= 1e-3 && star.fzS < 0.02 && !star.fly && !(W.web && W.web.isOpen());
    const NOFAM = { ok: true, i: -1 };   // (what the hand holds belongs to no family: the wall of the sky)
    const handFam = (a) => (a ? (a.w ? NOFAM : star.cons[a.k != null ? star.con[a.k] : a.ci] || null) : null);
    /** Where a place on the wall of the sky is seen: as the middle of a family standing there would be (the dome that swells toward the eye, see starLens), carried by the pointer as the wall is. */
    function wallSeen(P, out) { if (!sproj(P, 0, sp3)) return false; const f = 1 + LENS.K * (LENS.mF * 1.15 - 1); out[0] = sp3[0] + LENS.bx * f; out[1] = sp3[1] + LENS.by * f; return true; }
    /** The place on the wall of the sky that is seen at (x, y): wallSeen the other way round. null: the eye looks past the wall there. */
    function wallAt(x, y) {
      const f = 1 + LENS.K * (LENS.mF * 1.15 - 1); sray(x - LENS.bx * f, y - LENS.by * f, sv); const E = view.eye, dh2 = sv[0] * sv[0] + sv[2] * sv[2]; if (dh2 < 1e-4) return null;
      const bq = (E[0] * sv[0] + E[2] * sv[2]) / dh2, tt = -bq + Math.sqrt(Math.max(0, bq * bq - (E[0] * E[0] + E[2] * E[2] - STAR_R * STAR_R) / dh2)); if (!(tt > 60)) return null;
      return [E[0] + sv[0] * tt, E[1] + sv[1] * tt, E[2] + sv[2] * tt];
    }
    /* The float, written once, so that the hand and the brush cannot differ. A family floats as one body (drawStars says how and why); a star floats with its family (a field
     * star, which stands deeper, a little less far) and a little on its own, round its resting place. visLim, visCos: which families the eye takes in; one outside does not float. */
    const fl2 = [0, 0], h7 = [0, 0];
    const visLim = () => Math.cos(Math.min(2.9, Math.atan(Math.hypot(S.W, S.H) / (4 * S.Fz * LENS.mF)) * 2 + 0.3));
    function visCos(c) { const E = view.eye, f = view.fwd, dx = c.C[0] - E[0], dy = c.C[1] - E[1], dz = c.C[2] - E[2]; return (dx * f[0] + dy * f[1] + dz * f[2]) / (Math.hypot(dx, dy, dz) || 1); }
    const familyAmplitude7 = c => Math.min(4.1 + 0.119 * c.ab, 16);
    function famFloat(c, tF, selC) {
      const st = star;
      if (!tF) { c.rest7 = null; c.fx = 0; c.fy = 0; return; }
      /* (star7: Star Sky 6's own drift, by how near the body stands. John, 27 Nov: the sky is to be deeply alive; a rule of mine had cut this to 1.7 px and he had never asked for that) */
      const amp = familyAmplitude7(c) * (c.i === selC ? 1 - st.hold1 : st.ank && st.con[st.ank.k] === c.i ? 1 - st.hold0 : 1);
      c.fx = amp * Math.sin(tF * c.w1 + c.p1);
      c.fy = amp * 0.8 * Math.cos(tF * c.w2 + c.p2);
      // Ease just this family's common drift back to its original oscillators
      // over half the shortest swell (25 s). Both the brush and the hand
      // sample this function. No integration, camera correction or phase debt.
      const r = c.rest7;
      if (!r) return;
      const u = (tF - r.at) / 12.5;
      if (u >= 1 || u < 0) { c.rest7 = null; return; }
      const mix = u * u * u * (10 + u * (6 * u - 15));
      c.fx = lerp(r.x * amp, c.fx, mix);
      c.fy = lerp(r.y * amp, c.fy, mix);
    }
    function starFloat(k, c, fig, up, en, t, out) { if (!t) { out[0] = 0; out[1] = 0; return; } const st = star, amp = Math.min(0.03 * up, 1.6) * (1 - en), p2 = k * 2, fl = fig ? 1 : 0.62; out[0] = amp * Math.sin(t * (0.16 + 0.08 * st.ph[p2 + 1]) + st.ph[p2] * 6.2832) + c.fx * fl; out[1] = amp * Math.cos(t * (0.2 + 0.07 * st.ph[p2]) + st.ph[p2 + 1] * 6.2832) + c.fy * fl; }
    /** A family's float in the frame being made, as drawStars will set it: the hold asks before the brush has come to it. Gives the frame's float clock (0: nothing floats). */
    function famNow(c) { const st = star, t = S.reduced ? 0 : S.t; if (t && c.ok && visCos(c) > visLim()) famFloat(c, t, st.sel >= 0 ? st.con[st.sel] : st.con1); else { c.fx = 0; c.fy = 0; } return t; }
    /** Where a star is drawn in the frame being made: where it is seen at rest, carried by the pointer as its plane is, and floated as the brush will float it.
     * (Until the evening of 2026-11-25 the float was left out, "the hand holds the place it floats about". Measured then on what is drawn: a kanji dragged slowly for 4 s stood up to 6 px from the pointer, one pressed and held for 3 s up to 4 px.) */
    function starSeen(k, out) { const st = star, c = st.cons[st.con[k]]; if (!c || !c.ok || !sproj(st.P, k * 3, sp3)) return false; const fig = st.role[k] === 0, lay = fig ? 1 : layOf(k); if (fig) lpt(c, sp3, 1); else lptD(c, sp3, lay, c.mS);
      const x = sp3[0] + swX(c, lay), y = sp3[1] + swY(c, lay), up = st.u * sp3[2]; starFloat(k, c, fig, up, k === st.sel ? st.hold1 : st.ank && k === st.ank.k ? st.hold0 : 0, famNow(c), h7); out[0] = x + h7[0]; out[1] = y + h7[1]; return true; }
    W.starSeen = starSeen; W.hand = hand; W.handAt = handAt;
    /** Where what the hand took is seen now. */
    function handAt(a, out) { if (a.w) return wallSeen(a.w, out); if (a.k != null) { if (!starSeen(a.k, out)) return false; out[0] += a.ox; out[1] += a.oy; return true; } if (!anchorNow(a, anc4)) return false; const c = star.cons[a.ci]; famNow(c); out[0] = anc4[0] + c.fx; out[1] = anc4[1] + c.fy; return true; }
    /** What stands under a place on the screen, for the hand to take: the star whose character lies there, else that place in the nearest family's body. */
    function handPick(x, y) {
      if (!handOpen()) return null; const st = star; let best = -1, bd = 1e9;
      for (const k of st.hits) { if (!(st.cs[k] > 0)) continue; const dx = x - st.sx[k] - st.dx[k], dy = y - st.sy[k] - st.dy[k], d2 = dx * dx + dy * dy; if (d2 < bd) { bd = d2; best = k; } }   // (as it was last drawn: what he sees under the pointer)
      if (best >= 0 && (bd < Math.pow(Math.max(18, st.cs[best] * 0.62), 2) || (Math.abs(x - st.sx[best] - st.dx[best]) <= st.cs[best] * 0.56 && Math.abs(y - st.sy[best] - st.dy[best]) <= st.cs[best] * 0.56)) && starSeen(best, h4)) return { k: best, ox: x - h4[0], oy: y - h4[1] };   /* (star7) held by a corner of its glyph, a kanji is still the thing held */
      /* Inside a family's body, between its stars: a place of that body, which moves as the stars round it do. Outside every body: the wall of the sky itself under the pointer, which
       * moves as the middles of the families near it do. (Not a place of the nearest large family's body: that moves as that family's own middle does, which may lie far from the
       * pointer, where this eye shows the sky passing slower: the stars at the pointer then ran up to an eighth ahead of the fingers.) */
      let fam = null, fd = 1e9, near = null, nd = 1e9; for (const c of st.cons) { if (!c.ok || !(c.uc > 0)) continue; const dc = Math.hypot(x - c.lx - swX(c, 1) - c.fx, y - c.ly - swY(c, 1) - c.fy), q = dc / Math.max(30, c.r / st.u * c.uc * c.m); if (q <= 1 && q < fd) { fd = q; fam = c; } if (dc < nd) { nd = dc; near = c; } }
      if (!fam) { const w = wallAt(x, y); if (w) return { w }; fam = near; }
      if (fam) famNow(fam); return fam ? { ci: fam.i, ax: (x - fam.lx - swX(fam, 1) - fam.fx) / (fam.m * fam.uc), ay: (y - fam.ly - swY(fam, 1) - fam.fy) / (fam.m * fam.uc) } : null;
    }
    function handDrop() { hand.finishGlass = false; hand.anc = null; hand.kind = ''; hand.free = 0; hand.coast = null; }
    /** A drag has let go at rest. The planes are decided once for where the sky now stands, and what was under the pointer is kept there while the families take them:
     * a family that comes forward opens round the place the hand left it, and the star he set down does not slide away from under the pointer. */
    function handSettle() { handDrop(); }   // (star7: set down, the sky stays where the hand left it; there are no planes to take)
    /** The hand takes hold: kind 'drag' (a mouse, a pen, one finger), 'pad' (two fingers on a trackpad) or 'zoom' (a pinch, a wheel, two fingers on glass). Whatever still carried the sky stops: it is held where it is seen. */
    function handTake(kind, a, x, y) {
      const c = handFam(a); if (!c || !c.ok || !handOpen() || !handAt(a, h4)) { handDrop(); return false; }
      hand.anc = a; hand.kind = kind; hand.gx = hand.px = x; hand.gy = hand.py = y; hand.rx = 0; hand.ry = 0; hand.t = S.t; hand.va = 0; hand.vp = 0; hand.sp = 0; hand.free = 0; hand.coast = null; hand.glass = false; hand.finishGlass = false; hand.dz = 0; hand.s0 = 0; hand.zt = 0; hand.over = 0; hand.capped = false; hand.top7 = 0; hand.oa = 0; hand.op = 0; hand.q = []; hand.zq = []; hand.zh = []; hand.zb = 0; hand.zc = 0; hand.zcDone = false; hand.byCoast = false; star.wish = -1;
      star.glide = null; star.hold = null; star.orb = 0; wh.po = 0; wh.pp = 0; vel.a = vel.yaw = vel.pitch = 0; tgt.pitch = cam.pitch.x; cam.pitch.v = 0;
      { const act = star.act7; if (act) for (const ci of act) { const c = star.cons[ci]; if (!c) continue; if (c.off7 && c.o7) c.off7 = [c.o7[0], c.o7[1], c.o7[2]]; if (c.m7 && c.mm7) c.m7 = c.mm7; } }   // (star7) a hand that takes hold takes the sky as it stands: a family on its way forward stays as large as it has come to be (and goes on when the sky is next carried and let go); one on its way back goes on when the hand has let go
      return true;
    }
    /** A drag among the stars: the hand takes what stood under it and holds it under the pointer. false: nothing can be held here (the farthest view, a flight, a word opened): the caller turns the sky as before. */
    function handDrag(x, y, t) {   // (t: when the event happened, by the browser's own clock)
      if (!(hand.anc && hand.kind === 'drag')) { const a = pt.grab || handPick(pt.lx, pt.ly); pt.grab = null; if (!a || !handTake('drag', a, pt.lx, pt.ly)) return false; }
      hand.gx = x; hand.gy = y; hand.t = S.t; star.panned7 = true; { const hs = pt.hist || (pt.hist = []); hs.push(t > 0 ? t : performance.now(), x, y); if (hs.length > 36) hs.splice(0, hs.length - 36); } return true;
    }
    /** How fast the pointer was going when it let go, in px a second, from its last tenth of a second; null: it had come to rest, or was going slower than a hand that sets a thing down. */
    function handVel(now) {
      const hs = pt.hist; if (!hs || hs.length < 9) return null; const n = hs.length, tl = hs[n - 3]; if (now - tl > 90) return null;
      let i = n - 3; while (i >= 3 && tl - hs[i - 3] <= 110) i -= 3; const m = (n - i) / 3; if (m < 3 || tl - hs[i] < 24) return null;
      /* the slope of the straight line through its last places (not the difference of the first and the last: the times of two events are each a ms or two out, and a tenth of a second holds only six of them) */
      let st = 0, sx = 0, sy = 0; for (let q = i; q < n; q += 3) { st += hs[q]; sx += hs[q + 1]; sy += hs[q + 2]; } st /= m; sx /= m; sy /= m;
      let tt = 0, tx = 0, ty = 0; for (let q = i; q < n; q += 3) { const d = hs[q] - st; tt += d * d; tx += d * (hs[q + 1] - sx); ty += d * (hs[q + 2] - sy); } if (!(tt > 0)) return null;
      let vx = tx / tt * 1000, vy = ty / tt * 1000; const sp = Math.hypot(vx, vy); if (sp < 140) return null; if (sp > 3200) { vx *= 3200 / sp; vy *= 3200 / sp; } return [vx, vy];
    }
    /** A drag that was thrown. The sky under the place it was let go glides on at the speed the hand had, and comes to rest as a thrown thing does (its speed falls to a third in a third
     * of a second): it is the two-finger stroke's rule with the hand's own last speed for the fingers, so nothing changes pace in the instant of letting go, and the families take their
     * planes as the glide slows. (Before, the turn and the tilt of the eye glided on, each under its own limit, from a star that was still behind the hand: measured on a flick of
     * 1,500 px a second, the star he held was going 23 px a frame for the hand's 25 when it was let go and glided 298 px; now 25 for 25, and 434 px.) */
    const COAST_T = 0.325;
    function handCoast(vx, vy) { hand.kind = 'pad'; hand.px = hand.gx; hand.py = hand.gy; hand.rx = 0; hand.ry = 0; hand.sp = Math.hypot(vx, vy); hand.t = S.t; hand.free = 0; hand.coast = { vx, vy, t: 0 }; }
    /* (star7) THE PINCH IS EXACT. What the fingers hold is made larger by exactly as much as they spread, and stays exactly between them: the eye flies toward the held thing's own
     * place in the sky, so what stands nearer than it grows more and what stands farther grows less, as in any real space. It is solved in the frame the fingers moved in: no spring
     * carries the eye on afterwards, no family changes its size by itself, and when the fingers stop, everything stops.
     *   hand.s0: how large the held thing was when it was taken (px to one unit of the world there); hand.zt: how far the fingers have spread since, as a logarithm (0.693: twice).
     *   The way ends where the held kanji is CAP px tall (a kanji is entered, not blown up: see the dive) or the family's commonest kanji is; and at the far side of the ring, from
     * where the view folds into the whole ring round the zenith, as it always did. At an end the fingers' way is counted from where the eye stands, so the way back answers at once. */
    const CAP = 320, EYE_LO = 40, eyeHi = () => (14 + 12 * SPREAD[1]) * star.u, RB7 = 0.66 * STAR_R;
    /* (star7) A SCREEN THAT DRAWS FASTER THAN THE TRACKPAD REPORTS. On a 120 Hz screen a trackpad may report its steps every 16.7 ms while the sky is drawn every 8.3: taken whole as they
     * come, every other frame would stand still. Each step is spread evenly over the time to the next (the gap between the last two steps, never more than 40 ms), so the sky moves in
     * every frame, goes exactly as far as the fingers went, and has arrived one gap after the last step. Where steps come as fast as frames, each is taken whole at once, as before.
     * q: the steps not yet all given, [amount, (second amount), over how many ms, ms already run]. */
    const handGap = (key) => { const tn = performance.now(), gap = tn - (hand[key] || 0); hand[key] = tn; return gap > 5 && gap < 40 ? gap : 0; };
    function handFeed(q, dt, give) { if (!q || !q.length) return; const fd = dt * 1000; let k = 0; for (const it of q) { const two = it.length === 4, T = it[two ? 2 : 1], t = it[two ? 3 : 2], left = T - t, a = left <= fd * 1.05 ? 1 : fd / left; if (two) { give(it[0] * a, it[1] * a); it[0] *= 1 - a; it[1] *= 1 - a; it[3] += fd; } else { give(it[0] * a); it[0] *= 1 - a; it[2] += fd; } if (a < 1) { q[k] = it; k += 1; } } q.length = k; }
    function handScale(a) { const st = star; if (a.w) return sproj(a.w, 0, sp3) ? sp3[2] : 0; if (a.k != null) { const c = st.cons[st.con[a.k]]; if (!c || !c.ok || !sproj(st.P, a.k * 3, sp3)) return 0; if (st.role[a.k] === 0) lpt(c, sp3, 1); else lptD(c, sp3, layOf(a.k), c.mS); return sp3[2]; } const c = st.cons[a.ci]; return c && c.ok ? c.uc * c.m / st.u : 0; }
    /* how large the held thing may be drawn at most: a kanji CAP px, a place in a family's body or on the wall as large as leaves the commonest kanji there CAP px */
    function handScaleMax(a) { const st = star, up = CAP * 34 / 24; if (a.k != null && st.role[a.k] === 0) return up / st.rf[a.k] / st.u; if (a.k != null) return CAP / Math.max(0.5, (5 + 4.2 * st.mag[a.k]) * fld7(st.cons[st.con[a.k]].m) / 26 * (1 - 0.4 * st.rn[a.k] * st.rn[a.k])) / st.u; return up / st.u; }
    /* the held thing's own place in the sky: on the line of sight under the hand, as far off as it stands */
    const G7 = [0, 0, 0];
    function handPlace() { const h = hand, st = star, E = view.eye, a = h.anc; let P = null, o = 0; if (a.w) P = a.w; else if (a.k != null) { P = st.P; o = a.k * 3; } else { const c = st.cons[a.ci]; if (!c) return false; P = c.C; }
      const t = Math.hypot(P[o] - E[0], P[o + 1] - E[1], P[o + 2] - E[2]); if (!(t > 1)) return false; sray(h.gx, h.gy, sv); G7[0] = E[0] + sv[0] * t; G7[1] = E[1] + sv[1] * t; G7[2] = E[2] + sv[2] * t; return true; }
    const eyeSet = (x, y, z) => { const E = star.E; E[0].x = x; E[1].x = y; E[2].x = z; E[0].v = E[1].v = E[2].v = 0; star.Eto[0] = x; star.Eto[1] = y; star.Eto[2] = z; };
    /* the eye goes toward the held place until that place is f times as near (f < 1: away from it). false: it stands at an end of the way */
    function zoomDolly(f) { if (!handPlace()) return false; const E = view.eye; let x = G7[0] + (E[0] - G7[0]) / f, y = G7[1] + (E[1] - G7[1]) / f, z = G7[2] + (E[2] - G7[2]) / f, free = true;
      if (f < 1) { const dx = E[0] - G7[0], dy = E[1] - G7[1], dz = E[2] - G7[2], L = Math.hypot(dx, dy, dz) || 1, ux = dx / L, uz = dz / L, dh2 = ux * ux + uz * uz, want = L / f - L; let sMax = 1e9;   // drawing back ends at the far side of the ring, along the way the eye is going (as it always did)
        if (dh2 > 1e-6) { const b = (E[0] * ux + E[2] * uz) / dh2, disc = b * b - (E[0] * E[0] + E[2] * E[2] - RB7 * RB7) / dh2; sMax = disc >= 0 ? -b + Math.sqrt(disc) : Math.max(0, -b); }
        if (want > sMax) { if (sMax < 0.5) { star.fzTo = Math.min(1, star.fzTo + Math.log(1 / f) * 0.9); star.fzAt7 = wh.pin7 || pinch.ids.size >= 2 ? S.t : -9; return false; }   // past it the eye rises to the farthest view: the whole ring round the zenith
          const k = (L + sMax) / L; x = G7[0] + dx * k; y = G7[1] + dy * k; z = G7[2] + dz * k; free = false; } }
      eyeSet(x, clamp(y, EYE_LO, eyeHi()), z); return free; }
    /* (star7) THE END OF THE WAY IN. The eye is sent toward what the fingers hold and the hold is solved again; where that cannot be done any more (the held thing would leave the
     * view: a kanji of a family that stands forward is drawn far from where it truly is, and the nearer the eye comes the farther) the eye is put back where it last stood true,
     * and that size is the largest this hold can have (h.top7). The hand keeps what it holds. (Until 27 Nov the hand let go there, the next step of the same spread took a family
     * BEHIND, and the eye flew on into it: recorded from his own hand at 17:18:49, a kanji of the family in front, 85 px, never framed.) */
    const eye7 = new Float64Array(13);
    function eyeKeep7() { const E = star.E, T = star.Eto; eye7[0] = E[0].x; eye7[1] = E[1].x; eye7[2] = E[2].x; eye7[3] = E[0].v; eye7[4] = E[1].v; eye7[5] = E[2].v; eye7[6] = T[0]; eye7[7] = T[1]; eye7[8] = T[2]; eye7[9] = cam.a; eye7[10] = cam.pitch.x; eye7[11] = cam.pitch.v; eye7[12] = tgt.pitch; }
    function eyeBack7() { const E = star.E, T = star.Eto; E[0].x = eye7[0]; E[1].x = eye7[1]; E[2].x = eye7[2]; E[0].v = eye7[3]; E[1].v = eye7[4]; E[2].v = eye7[5]; T[0] = eye7[6]; T[1] = eye7[7]; T[2] = eye7[8]; cam.a = eye7[9]; cam.pitch.x = eye7[10]; cam.pitch.v = eye7[11]; tgt.pitch = eye7[12]; }
    function zoomEnd7(a, c) { const h = hand; eyeBack7(); eyeView(); starUnit(); starLens(0, c); const got = handScale(a); if (!(got > 0) || !handAt(a, h4)) return false;
      const ov = Math.log(h.s0 * Math.exp(h.zt) / got); h.top7 = got; h.zt = Math.log(got / h.s0); h.capped = true;
      if (ov > 1e-9 && a.k != null && star.sel === a.k && !h.byCoast && !star.hold7) { star.diveZ = Math.min(DIVE_Z, (star.diveZ || 0) + ov); star.diveT7 = S.t; if (star.diveZ >= DIVE_Z) { starDive(a.k); return false; } }
      return true; }
    function zoomSolve() { const h = hand, a = h.anc, c = handFam(a); if (!c) return false;
      if (!(h.s0 > 0)) { h.s0 = handScale(a); if (!(h.s0 > 0)) return false; }
      const top = Math.min(handScaleMax(a), h.top7 > 0 ? h.top7 : 1e9); h.capped = false; eyeKeep7(); const p7 = cam.pitch.x, a7 = cam.a;   /* (the eye as this frame found it: the hold was true there) */
      for (let it = 0; it < 6; it += 1) { const now = handScale(a); if (!(now > 0)) { if (it > 0 && h.dir > 0 && zoomEnd7(a, c)) break; return false; }
        let want = h.s0 * Math.exp(h.zt); if (want > top) { const ov = Math.log(want / top); want = top; h.zt = Math.log(top / h.s0); h.capped = true; if (ov > 1e-9 && a.k != null && star.sel === a.k && !h.byCoast && !star.hold7) { star.diveZ = Math.min(DIVE_Z, (star.diveZ || 0) + ov); star.diveT7 = S.t; if (star.diveZ >= DIVE_Z) { starDive(a.k); return false; } } }   // (what the fingers spread past the end of the way in goes into the kanji itself: see starDive)
        const f = clamp(want / now, 0.4, 2.5); if (Math.abs(f - 1) < 2e-5) break;
        const free = zoomDolly(f); eyeView(); starUnit(); starLens(0, c); if (!handSolve() || (f > 1 && (!(handScale(a) >= now * 0.995) || Math.abs(cam.pitch.x - p7) > 0.08 || Math.abs(wrapA(cam.a - a7)) > 0.08))) { if (!(f > 1) || !zoomEnd7(a, c)) return false; break; }
        if (!free) { const got = handScale(a); if (got > 0) h.zt = Math.log(got / h.s0); break; } }
      return true; }
    /* (star7) THE SWING. Option and two fingers on the trackpad (or the right button, dragged) turn the eye about what the hand holds: the held thing stays where it is on the screen,
     * and the sky behind it and before it swings past. The eye is carried so that the held place keeps its place in the view while the view turns. */
    function orbitAbout(dyaw, dpitch) { if (!handPlace()) return false; const E = view.eye, r = view.right, u = view.up, f = view.fwd, vx = G7[0] - E[0], vy = G7[1] - E[1], vz = G7[2] - E[2], gx = vx * r[0] + vy * r[1] + vz * r[2], gy = vx * u[0] + vy * u[1] + vz * u[2], gz = vx * f[0] + vy * f[1] + vz * f[2], g0 = G7[0], g1 = G7[1], g2 = G7[2];
      const a0 = cam.a, p0 = cam.pitch.x; cam.a += dyaw; cam.pitch.x = tgt.pitch = clamp(p0 + dpitch, -0.5, 1.15); cam.pitch.v = 0; eyeView();
      const x = g0 - (view.right[0] * gx + view.up[0] * gy + view.fwd[0] * gz), y = g1 - (view.right[1] * gx + view.up[1] * gy + view.fwd[1] * gz), z = g2 - (view.right[2] * gx + view.up[2] * gy + view.fwd[2] * gz);
      if (y < EYE_LO || y > eyeHi() || Math.hypot(x, z) > RB7 + 0.2 * STAR_R) { cam.a = a0; cam.pitch.x = tgt.pitch = p0; eyeView(); return false; }   // (the eye stays in the sky it knows: there the swing ends)
      eyeSet(x, y, z); eyeView(); return true; }
    function handOrbit(x, y, ddx, ddy, fresh) { arriveEnd(); if (!(W.lens === 'star' && star.ok) || !handOpen() || deaf7()) return false; star.panned7 = true; star.glide = null; star.hold = null; pullBack = 0;
      if (fresh || !(hand.anc && hand.kind === 'orb')) { if (!handTake('orb', handPick(x, y), x, y)) return false; }
      hand.t = S.t; hand.oa += ddx; hand.op += ddy; return true; }
    W.handOrbit = handOrbit;
    /** The turn and the tilt that set what the hand holds where it must stand. false: it cannot be seen any more (the hand lets go). */
    function handSolve() {
      const h = hand, c = handFam(h.anc); if (!c) return false;
      for (let it = 0; it < 6; it += 1) {
        if (it) { starUnit(); starLens(0, c); }
        if (!handAt(h.anc, h4)) return false;
        const ex = h.gx - h4[0], ey = h.gy - h4[1]; if (ex * ex + ey * ey < 0.01) return true;
        /* how far it moves for a small turn and for a small tilt, measured there and then */
        const e = 0.0015, p0 = cam.pitch.x;
        starOrbit(e); eyeView(); starUnit(); starLens(0, c); const okA = handAt(h.anc, h5); starOrbit(-e);
        cam.pitch.x = p0 + e; eyeView(); starUnit(); starLens(0, c); const okB = handAt(h.anc, h6); cam.pitch.x = p0;
        const ja = (h5[0] - h4[0]) / e, jc = (h5[1] - h4[1]) / e, jb = (h6[0] - h4[0]) / e, jd = (h6[1] - h4[1]) / e, det = ja * jd - jb * jc;
        if (!okA || !okB || !(Math.abs(det) > 1e-2)) { eyeView(); starUnit(); starLens(0, c); return okA && okB; }
        let dth = (ex * jd - jb * ey) / det, dp = (ja * ey - jc * ex) / det;
        const np = clamp(p0 + dp, -0.5, 1.15); if (np !== p0 + dp) { dp = np - p0; if (Math.abs(ja) > 1e-3) dth = (ex - jb * dp) / ja; }   // (the eye looks no farther up or down than the sky allows: there the hand still carries it sideways)
        dth = clamp(dth, -0.5, 0.5); if (Math.abs(dth) < 1e-9 && Math.abs(dp) < 1e-9) { eyeView(); starUnit(); starLens(0, c); return true; }
        starOrbit(dth); cam.pitch.x = tgt.pitch = p0 + dp; cam.pitch.v = 0; eyeView();
      }
      starUnit(); starLens(0, c); return true;
    }
    /** The hold's own step, once a frame, after the eye's. */
    /** He has stopped coming or going: what the zoom held is set down as after a drag. If he came nearer by a fifth or more, the family he came to is to lead. */
    function setDownZoom7() {
      const k = hand.anc?.k, c = k != null ? handFam(hand.anc) : null;
      if (c?.ok && c.vis && star.on[k] && hand.s0 > 0 && hand.zh?.some(step => step[1] !== 0) &&
          !S.reduced && handOpen() && star.sel < 0 && !star.ank && !star.wv && star.word < 0) {
        // Take the displacement already being drawn, including an earlier
        // release. The amplitude is still free to follow depth and selection.
        famFloat(c, S.t, star.con1);
        const a = familyAmplitude7(c);
        if (a > 0) c.rest7 = { at: S.t, x: c.fx / a, y: c.fy / a };
      }
      handDrop();
    }
    function zoomDown(cancelled, atRest = false) {
      if (!hand.anc) return;
      if (cancelled) { handDrop(); return; }
      if (hand.kind === 'zoom' && pinch.ids.size < 2) {
        // The last coalesced contact can arrive just before both pointerups,
        // between paints. Keep its measured remainder for one solve. A new
        // press still supersedes it immediately by taking what was drawn.
        if (hand.glass) {
          if (!hand.zq || !hand.zq.length) { setDownZoom7(); return; }
          hand.finishGlass = true;
          for (const step of hand.zq) step[1] = 0;
          return;
        }
        if (!hand.zcDone) { zoomCoast(0); if (hand.zc) return; }
        if (atRest) { setDownZoom7(); return; }
      }
      handDrop();
    }
    /* (star7) THE PINCH KEEPS ITS MOMENTUM. While the fingers are on the pad the held thing is exactly as large as they have spread (zoomSolve). When they let go while still moving, the
     * eye does not stop dead: it glides on the same way, about the same held place, and settles within a second, as a page goes on after a flick. A slow, careful pinch ends where
     * the fingers end: below ZC_V0 nothing is added, and above it only the speed over that glides, so there is no step between the two.
     *   The fingers' speed is read from their own steps of the last tenth of a second (hand.zh). The glide begins in the first frame that has no step left to give (a pad sends no
     * word that the fingers have lifted), and if the same stroke goes on after all, its next steps first pay back what the glide ran ahead (hand.zb): so a frame the pad missed
     * is filled, and the sum is still exactly the fingers'. After a pause of 60 ms the debt is forgiven: what the glide gave stands, and a new push adds to it.
     *   Any new touch ends it (a step the other way, two fingers, a press). It never passes the end of the way in and never opens a kanji: only the fingers' own spread goes
     * through (zoomSolve, byCoast). Only a pinch on the pad glides: not a mouse wheel's notches, not with reduced motion, and not yet fingers on glass (not measured on a device). */
    const zIn = { p: false, t: 0 };   // the step now coming in: from a pinch on the pad (not a notch of a mouse wheel, which is one even step and has no speed to keep), and when the pad made it
    // Two smooth brakes in log-size per second. The first carries the fast
    // part of the flick. The rest is slow enough to read a neighbouring star.
    // Integrate both from the launch speed so a missed paint loses no travel.
    const ZC_V0 = 1.5, ZC_MAX = 6.5, ZC_TAIL_SPEED = .155;
    const ZC_BURST = .080, ZC_GLIDE = .960;
    function zoomCoastStep7(h, dt) {
      const v = h.zcLaunch7, sign = Math.sign(v);
      const slow = sign * Math.min(Math.abs(v), ZC_TAIL_SPEED), burst = v - slow;
      const span = ZC_GLIDE * Math.abs(slow) / ZC_TAIL_SPEED;
      const a = h.zcAge7, b = a + dt;
      const fast0 = Math.max(0, 1 - a / ZC_BURST), fast1 = Math.max(0, 1 - b / ZC_BURST);
      const slow0 = Math.max(0, 1 - a / span), slow1 = Math.max(0, 1 - b / span);
      // v(t) = v0 (1 - t / span)^2, clamped at the end of each arc.
      h.zcAge7 = b;
      h.zc = (burst * fast1 * fast1 + slow * slow1 * slow1) || 0;
      return (burst * ZC_BURST * (fast0 ** 3 - fast1 ** 3) +
        slow * span * (slow0 ** 3 - slow1 ** 3)) / 3;
    }
    /* how fast the fingers were when they let go: their steps of the last tenth of a second, but never more than their last two or three say (a hand that braked to a stop has stopped: nothing glides; a last step blurred by the lifting fingers can only make the glide smaller, never invent one) */
    function zoomVel() { const zh = hand.zh, n = zh ? zh.length : 0; if (n < 3) return 0; const tl = zh[n - 1][0], span = tl - zh[0][0]; if (!(span > 12)) return 0; let z = 0, zr = 0, tr = tl;
      for (let i = 1; i < n; i += 1) { z += zh[i][1]; if (tl - zh[i - 1][0] <= 42) { zr += zh[i][1]; tr = Math.min(tr, zh[i - 1][0]); } }
      const v = z / (span / 1000), vr = tl - tr > 6 ? zr / ((tl - tr) / 1000) : 0; return v * vr > 0 ? Math.sign(v) * Math.min(Math.abs(v), Math.abs(vr) * 1.25) : 0; }
    function zoomCoast(dt) { const h = hand;
      if (S.reduced) { h.zc = 0; h.zcDone = true; return; }
      if (!h.zc) { if (h.zcDone) return; h.zcDone = true; const zh = h.zh; if (h.glass || !h.zp || !zh || !zh.length || performance.now() - zh[zh.length - 1][0] > 90) return;
        const v = zoomVel(), sp = Math.abs(v) - ZC_V0; if (!(sp > 0)) return; h.zc = Math.sign(v) * Math.min(sp, ZC_MAX);
        h.zcLaunch7 = h.zc; h.zcAge7 = 0;
      }
      const step = zoomCoastStep7(h, dt);
      h.zt += step; h.zb = (h.zb || 0) + step; h.zw = h.zt; h.byCoast = true; h.t = S.t;
    }
    const ZOOM_REST = 0.14;   // (s) no step of a wheel or a pinch for this long: he has stopped coming or going
    /* the eye has come to where it was sent (a zoom sends it ahead and the springs of starStep carry it there): the last of that way is taken at once, so that the planes that
     * are to stand while the eye rests (star.planesAt) do not see it move again */
    const eyeRests = () => Math.abs(star.E[0].x - star.Eto[0]) + Math.abs(star.E[1].x - star.Eto[1]) + Math.abs(star.E[2].x - star.Eto[2]) < 0.4 && Math.abs(star.lf.x - star.lfTo) < 1e-3;
    function handStep(dt) {
      const h = hand; if (!h.anc) return; if (!handOpen()) { handDrop(); return; }
      if (h.kind === 'pad') {
        /* Two fingers on a trackpad. The pointer stands still and the sky passes under it: in every frame what stands under the pointer is carried by as far as the fingers went,
         * so the sky under the pointer moves exactly as the fingers do, at every moment of a stroke and of its glide. (One thing held for a whole stroke would do something else:
         * this eye shows the middle of the view larger than its edge, so a thing carried to the edge passes slower there, and the middle would run ahead of the fingers by half
         * as much again.) The steps reach the eye over about one frame, so two that arrive together and a frame without one do not show. */
        handFeed(h.q, dt, (a, b) => { h.rx += a; h.ry += b; });
        if (h.coast) { const cs = h.coast, f = Math.exp(-cs.t / COAST_T); cs.t += dt; if (Math.hypot(cs.vx, cs.vy) * f < 16) h.coast = null; else { h.rx += cs.vx * f * dt; h.ry += cs.vy * f * dt; h.t = S.t; } }   // (a thrown drag: see handCoast)
        const m = Math.hypot(h.rx, h.ry); if (m < 0.05 && !(h.q && h.q.length)) { h.rx = 0; h.ry = 0; h.sp *= Math.exp(-dt * 12); if (S.t - h.t > 0.12) handDrop(); return; }
        const k = 1 /* (star7: the fingers' whole way, in this frame: nothing is left to trickle on after they stop) */, sx = h.rx * k, sy = h.ry * k; h.rx -= sx; h.ry -= sy; h.sp = lerp(h.sp, Math.hypot(sx, sy) / dt, 0.3);
        /* The planes are decided, and their clocks run, BEFORE the hand takes hold for this frame: what it takes is where this frame would show it if the fingers had not moved, so a family
         * that is coming forward or falling back does so about its own middle, as always, and the hand adds the fingers' way to that. (Taken from the frame before, the hand would hold a place
         * of the family's body still while the family changed size about it: after a stroke up, the family that led fell back and drew the whole sky down again by a third of the stroke.) */
        starUnit(); starLens(dt); star.lensAt = S.frame;
        /* (star7) What the fingers took when the stroke began is carried as far as they go, to the px, for as long as it is in view: without the lens the sky passes at one pace over the whole view, so one thing can be held for a whole stroke (Star Sky 6 had to take hold anew in every frame, see above). When it has left the view, the hand takes what is under the pointer then. */
        if (!handAt(h.anc, h4) || h.gx < -160 || h.gx > S.W + 160 || h.gy < -160 || h.gy > S.H + 160) { const a = handPick(h.px, h.py); if (!a || !handFam(a) || !handFam(a).ok || !handAt(a, h4)) { handDrop(); return; } h.anc = a; h.gx = h4[0]; h.gy = h4[1]; }
        h.gx += sx; h.gy += sy; }
      else if (h.kind === 'zoom') {
        /* Nearer or farther. The eye travels along the line of sight under the pointer (starZoom, and the springs of starStep), which keeps the wall of the sky there; the family
         * under the pointer changes its depth as the eye comes, and this keeps what was taken exactly under the pointer through all of it.
         * The families keep their planes while he comes or goes, as in a drag: what grows, grows because the eye comes nearer and for no other reason. (Decided in every frame, as
         * they were until the evening of 2026-11-25, the planes and the hold drove each other: a pinch toward a family at the edge of the stage made it lead, growing carried its
         * middle off the stage, the family in the middle led again, and so on: measured, the two changed places every half second for 2.6 s while the star under the pointer went
         * 17 px to and fro, and slid 55 px away when the hold let go.) When the steps have rested for ZOOM_REST (two fingers on glass: when they lift, see onUp), the planes are
         * decided once and the hold stays until they and the eye have come to rest: the settle below. */
        if (pinch.ids.size < 2 && !(h.zq && h.zq.length)) zoomCoast(dt);   // (star7) let go at speed, the eye glides on: see zoomCoast
        if (pinch.ids.size < 2 && S.t - h.t > ZOOM_REST && !h.finishGlass) { zoomDown(false, true); return; }
        starUnit(); starLens(dt); star.lensAt = S.frame; handFeed(h.zq, dt, (a) => { h.zt += a; }); if (!zoomSolve()) { handDrop(); return; }
        if (h.byCoast) { h.byCoast = false; if (Math.abs(h.zt - h.zw) > 1e-9) h.zc = 0; }   // (the end of the way in or out: there the glide ends)
        { const st = star, a = h.anc; if (a.k != null && st.sel !== a.k && h.dir > 0 && (h.capped || starSize(a.k, handScale(a) * st.u, st.cons[st.con[a.k]].m) >= CLOSE_IN)) { if (starSelHere(a.k)) { st.selK7 = a.k; st.selCs7 = starSize(a.k, handScale(a) * st.u, st.cons[st.con[a.k]].m); } }   // (star7) the kanji the fingers have brought near is framed where it stands
          if (st.sel >= 0 && h.dir < 0 && st.cs[st.sel] > 0 && st.cs[st.sel] < Math.min(CLOSE_OUT, st.selK7 === st.sel && st.selCs7 > 0 ? st.selCs7 * 0.8 : 1e9) && !(st.diveZ > 0)) W.starLetGo(true); } }
      else if (h.kind === 'orb') { if (S.t - h.t > ZOOM_REST && !h.drag) { handDrop(); return; }
        starUnit(); starLens(dt); star.lensAt = S.frame; if (h.oa || h.op) { orbitAbout(-h.oa * 0.004, h.op * 0.004); h.oa = 0; h.op = 0; starUnit(); starLens(0, true); } }
      else { if (h.kind === 'settle' && (S.t - h.t > 0.9 || (S.t - h.t > 0.12 && !(star.planeMove >= S.frame - 2) && eyeRests()))) { for (let c = 0; c < 3; c += 1) if (Math.abs(star.E[c].x - star.Eto[c]) < 0.4) { star.E[c].x = star.Eto[c]; star.E[c].v = 0; } star.planesAt = [cam.a, cam.pitch.x, star.E[0].x, star.E[1].x, star.E[2].x, star.lf.x]; handDrop(); return; }   // (the families have taken their planes: the hand lets go, and those planes stand for as long as the eye rests where it is, see starLens)
        starUnit(); starLens(dt); star.lensAt = S.frame; if (h.free > 0) h.free -= 1; }
      const a0 = cam.a, p0 = cam.pitch.x, ok = handSolve(); h.va = lerp(h.va, wrapA(cam.a - a0) / dt, 0.35); h.vp = lerp(h.vp, (cam.pitch.x - p0) / dt, 0.35);   // (how fast the sky is being carried: a drag let go glides on at this)
      if (!ok) handDrop();
      else if (h.finishGlass) setDownZoom7();
    }
    function pick(px, py, slop) {
      if (W.web) { const h = W.web.pick(px, py, slop); if (h) return h; if (W.web.isOpen()) return null; }
      if (W.lens === 'star' && star.kk > 0.5) return pickStar(px, py, slop);
      if (view.over > 0.3) return null;
      for (const h of W.gHits) if (h.i >= 0 && Math.abs(px - h.x) <= h.w / 2 + slop && Math.abs(py - h.y) <= h.s * 0.7 + slop) return { t: 'g', i: h.i };
      let best = -1, bz = 1e9; for (const i of hits) { const o = i * 5, hw = W.vis[o + 4] / 2 + slop, hh = W.vis[o + 2] * 0.62 + slop; if (Math.abs(px - W.vis[o]) <= hw && Math.abs(py - W.vis[o + 1]) <= hh) { const z = -W.vis[o + 2]; if (z < bz) { bz = z; best = i; } } }
      if (best >= 0) return { t: 'w', i: best };
      if (W.lens === 'mean' && W.hHits) for (const h of W.hHits) if (h.on && Math.abs(px - h.x) <= h.s * 0.56 + slop && Math.abs(py - h.y) <= h.s * 0.62 + slop) return { t: 'h', i: h.k };   // the head of a family is a door to its character
      if (W.lens === 'mean' && W.sHits) for (const h of W.sHits) if (h.gi != null && h.on && !h.nd && Math.abs(px - h.x) <= h.w / 2 + slop && py >= h.y - h.s * 0.7 - slop && py <= h.y + h.s * 0.8 + h.b + slop) return { t: 'r', i: h.gi };   // the sign of a radical group is a door to its whole family
      return null;
    }
    W.pick = pick;   // the engine's own rule for what lies under a place on the screen, for whoever needs it (the ear). Among the stars: { t: 's', i: kanji } a star; { t: 'sw', i: word, k: partner kanji or -1, rd: the reading the sky shows for it (W.rdS, see readShown; truth round: it was the stored one, おとし for 落とす) } a word of the touched star, on its line or beside the star; { t: 'w', i: word } one of his own words; { t: 'sc', i: constellation } a name
    const local = (e) => { const r = wrap.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    const pt = S.pointer;
    function setHover(h) { const i = h && h.t === 'w' ? h.i : -1; hoverKind = h ? h.t : ''; const key = h ? h.t + ':' + (h.i != null ? h.i : h.id) : ''; if (key !== W.hoverKey) { W.hoverKey = key; hover = i; if (i >= 0 && !awake.has(i)) awake.set(i, { x: 0, v: 0 }); if (W.onHover) W.onHover(h); } wrap.classList.toggle('on-word', !!h && h.t !== 'vv'); }
    /** Among the stars: how far the sky must turn and tilt to be carried by (ddx, ddy) px at the place (x, y), so that what stands there stays under the hand
     * (anc: what was taken hold of, if anything; it passes faster or slower than the wall of stars). Returns [turn, tilt]; the caller applies them. */
    const pan2 = [0, 0];
    function starPan(x, y, ddx, ddy, anc) {
      star.fly = null; sray(x, y, sv); const E = view.eye, dh2 = sv[0] * sv[0] + sv[2] * sv[2] || 1e-6, bq = (E[0] * sv[0] + E[2] * sv[2]) / dh2, t = Math.max(120, -bq + Math.sqrt(Math.max(0, bq * bq - (E[0] * E[0] + E[2] * E[2] - STAR_R * STAR_R) / dh2))), c = sv[0] * view.fwd[0] + sv[1] * view.fwd[1] + sv[2] * view.fwd[2], kpx = 2 * S.Fz / (1 + c) / t;
      let dth = clamp(-ddx / (kpx * STAR_R), -0.2, 0.2), dp = ddy * (1 + c) / (2 * S.Fz);
      if (anc && anchorNow(anc, anc4)) { let jx = anc4[2], jy = anc4[3]; if (star.sel >= 0 && star.con[star.sel] === anc.ci) { const h1 = clamp(star.hold1 || 0, 0, 1); jx = lerp(jx, 1, h1); jy = lerp(jy, 1, h1); } dth /= jx; dp /= jy; }   // (what he took hold of stays under the hand: a family that stands forward passes faster than the wall, so the sky turns less for the same stroke. The family of a touched star is carried with its star, which stands where the eye itself sees it: it passes as the wall does)
      if (star.fzS > 0.6) { sray(x - ddx, y - ddy, sv); const a0 = Math.atan2(sv[0], sv[2]); sray(x, y, sv); dth = clamp(wrapA(a0 - Math.atan2(sv[0], sv[2])), -0.3, 0.3); dp = 0; }   // in the farthest view the ring is a wheel round the zenith: it turns with the hand
      pan2[0] = dth; pan2[1] = dp; return pan2;
    }
    /** The sky is carried by (ddx, ddy) px, whatever is open. fresh: a new stroke (it takes hold anew of what is under it). */
    function handPan(x, y, ddx, ddy, fresh) {
      if (deaf7()) return; arriveEnd(); star.panned7 = true;
      pullBack = 0;
      if (W.web && W.web.isOpen()) {   // a word, a character or a whole family opened: sideways it turns; a family is a list that runs into the depth, so along its length the hand travels it
        if (W.web.famOpen && W.web.famOpen()) { if (W.web.pan) W.web.pan(ddx, ddy); /* (19 Dec: two fingers move the family under them, with its zoom, see sky-web.js fz) */ else { if (W.web.turn) W.web.turn(ddx, 0); if (W.web.fly) W.web.fly(-ddy * 1.15); } } else if (W.web.turn) W.web.turn(ddx, ddy);
        return; }
      if (W.lens === 'star' && star.ok) {
        /* Among the stars the hand takes hold of what stands under the pointer when the stroke begins, and each step turns and tilts the sky by what carries that place as far as the fingers went
         * (starPan). The steps are passed to the eye over about one frame (wh.po, wh.pp, see starStep), so two steps that arrive together and a frame without one do not show. Nothing here reads
         * where things stand after the step: the depth of the sky moves families as they pass the middle, and a hand that corrected itself by that would be answered by it (tried: it trembles). */
        star.glide = null; star.hold = null;
        if (handOpen()) {   // (the hold: what stands under the pointer is carried as far as the fingers go, in every frame: see handStep)
          if (fresh || !(hand.anc && hand.kind === 'pad')) { const rx = !fresh && hand.kind === 'pad' ? hand.rx : 0, ry = !fresh && hand.kind === 'pad' ? hand.ry : 0, sp = !fresh && hand.kind === 'pad' ? hand.sp : 0; if (handTake('pad', handPick(x, y), x, y)) { hand.rx = rx; hand.ry = ry; hand.sp = sp; } }
          if (hand.anc && hand.kind === 'pad') { hand.px = x; hand.py = y; (hand.q || (hand.q = [])).push([ddx, ddy, fresh ? (handGap('te'), 0) : handGap('te'), 0]); hand.t = S.t; return; } }   // (star7: each step is given over the time to the next, see handFeed)
        if (fresh || !wh.anc) wh.anc = star.kk > 0.5 && star.fzTo <= 1e-3 ? starAnchor(x, y) : null;   // (where nothing can be held, the farthest view: the steps as before)
        const pn = starPan(x, y, ddx, ddy, wh.anc); wh.po += pn[0]; wh.pp += pn[1]; return; }
      if (tgt.ov > 0.5) { cam.a -= ddx * 0.0042; tgt.phi = clamp(tgt.phi + ddy * 0.0036, 0.44, 1.32); return; }   // above the ring: sideways turns the wheel, up and down tilts it
      if (fresh) { tgt.yaw = cam.yaw.x; tgt.pitch = cam.pitch.x; cam.yaw.v = 0; cam.pitch.v = 0; wh.oa = 0; wh.op = 0; }   // (a new stroke takes the eye where it is seen)
      wh.oa = (wh.oa || 0) - ddx * 0.9 / Math.max(400, RE + cam.offZ.x); wh.op = (wh.op || 0) + ddy / S.F; wh.at = S.t;   // the other orders: sideways the eye travels round the ring (near words pass faster), up and down it looks up and down
    }
    /** Nearer (dz > 0) or farther, about the place (x, y), whatever is open. dz is a logarithm: 0.69 is twice as near. */
    function handZoom(dz, x, y, held) {
      if (!dz || deaf7()) return; arriveEnd(); star.zoomed7 = true;
      if (W.web && W.web.isOpen()) { const kind = zIn.p ? 'pinch' : held ? 'touch' : 'mouse'; if (W.web.wordZoom && W.web.wordZoom(dz, x, y, kind)) return; /* (20 Dec: an open word zooms about the hand, see sky-web.js wz) */ if (W.web.zoom && W.web.zoom(dz, x, y, kind)) return; /* (19 Dec: a whole family zooms about the hand, see sky-web.js fz) */ if (W.web.fly) W.web.fly(dz * 520); return; }
      if (W.lens === 'star' && star.ok) { starZoom(dz, x, y, held); return; }
      if (tgt.ov > 0.5) { pullBack += dz * 540; if (pullBack > 160) setOver(false); return; }   // above the ring: coming nearer comes down
      if (dz < 0 && tgt.offZ <= -239 && Math.abs(cam.yaw.x) < 0.5) { pullBack -= dz * 540; if (pullBack > 420) { setOver(true); return; } } else pullBack = 0;   // drawn back as far as the ring allows, and on: the eye rises above it
      fly(dz * 540);
    }
    /* What sends a stream of wheel steps. A trackpad sends small steps both ways and glides on by itself; a mouse wheel sends notches one way.
     * A stroke begins when the stream has rested a fifth of a second, or when a step is three times larger than the one before while the glide
     * was dying away (the hand is back); its first step decides. A sideways step is always a trackpad. */
    const NOTCH = 4.000244140625;   // one step of a mouse wheel on a Mac as Chrome and Safari report it (a tenth of a line of 40 px)
    const notched = (v) => { const a = Math.abs(v); if (a < 4) return false; const q = a / NOTCH; return (Math.abs(q - Math.round(q)) < 1e-4 && Math.abs(a - Math.round(a)) > 1e-6) || (a >= 100 && (a % 100 === 0 || a % 120 === 0)) || a % 53 === 0; };
    function wheelKind(e) {
      const now = performance.now(), m = Math.hypot(e.deltaX, e.deltaY); wh.fresh = now - wh.t > 200 || (wh.m < 5 && m > Math.max(8, wh.m * 3)); wh.t = now; wh.m = m;
      wh.pin7 = !!e.ctrlKey && e.deltaMode === 0 && !notched(e.deltaY); if (e.ctrlKey) return 'pinch';
      if (e.deltaMode !== 0) return (wh.kind = 'mouse');
      if (e.deltaX !== 0) return (wh.kind = 'pad');
      if (wh.fresh || !wh.kind) wh.kind = notched(e.deltaY) ? 'mouse' : 'pad'; else if (wh.kind === 'mouse' && !notched(e.deltaY)) wh.kind = 'pad';
      return wh.kind;
    }
    // A seated rose is another place to take hold of the same star lens.
    // Turn the real eye before the next projection. There is no second
    // animation, queued angle, or release glide for a finger on the chart.
    let roseHold = null;
    const pointerSlop = type => type === 'touch' ? 10 : type === 'pen' ? 6 : 4;
    function turnRose(x, y) {
      const delta = roseHold.move(x, y);
      if (delta == null) return;
      if (!grabbed) {
        grabbed = true;
        wrap.classList.add('grabbing');
        star.fly = null;
        star.panned7 = true;
      }
      if (delta) {
        starOrbit(delta);
        if (W.onTouch) W.onTouch('turn');
      }
    }
    const onMove = (e) => {
      const [x, y] = local(e); pt.x = x; pt.y = y; pt.inside = true;
      { const v = star.wv; if (v && v.tap && !v.tap.touch && Math.hypot(x - v.tap.x, y - v.tap.y) > 24) v.tap = null; }   // (round 2) the pointer has left the spot where the click that opened the word landed: that spot is live again (see wordHeld)
      if (pt.wTap && !pt.wTap.touch && Math.hypot(x - pt.wTap.x, y - pt.wTap.y) > 24) pt.wTap = null;   /* (21 Dec) the same for the page layer's word view (see onUp) */
      // A press captures its pointer on wrap. The second finger ends the
      // single drag but both canvas contacts still belong to this pinch.
      if (e.target !== canvas && !pt.down && !(pinch.ids.size === 2 && pinch.ids.has(e.pointerId))) { pt.inside = false; setHover(null); return; }   // over a seal or a caption the pointer belongs to that control, not to the word behind it
      if (pinch.ids.has(e.pointerId)) { pinch.ids.set(e.pointerId, [x, y]); if (pinch.ids.size === 2) { const [a, b] = [...pinch.ids.values()]; const d = Math.hypot(a[0] - b[0], a[1] - b[1]), mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
          /* two fingers on glass: the place between them is carried with them, and their distance is nearer or farther about it: both at once, in every order.
           * Among the stars they take hold of what stands between them when the second finger comes down, and it is kept there for as long as they stay (the hand's hold, see handStep). */
          const dz = pinch.dl > 0 && d > 0 ? Math.log(d / pinch.dl) : 0,   /* (star7: the fingers' own spread, one to one) */ amid = W.lens === 'star' && star.ok && !(W.web && W.web.isOpen()); pinch.dl = d;
          if (amid && (pinch.fresh || pinch.anc) && !(pinch.anc && hand.anc === pinch.anc)) pinch.anc = star.kk > 0.5 && star.fzTo <= 1e-3 && handTake('zoom', handPick(mx, my), mx, my) ? hand.anc : null;   // (taken when the second finger came down, see onDown; taken anew here if that could not be, or if the hold was lost on the way)
          if (amid && pinch.anc && star.fzTo <= 1e-3) starZoom(dz, mx, my, pinch.anc);
          else { if (pinch.mx != null && (mx !== pinch.mx || my !== pinch.my)) handPan(mx, my, mx - pinch.mx, my - pinch.my, pinch.fresh); if (Math.abs(dz) > 1e-4) { zIn.p = false; zIn.t = 0; handZoom(dz, mx, my, true); } }
          pinch.fresh = false; pinch.mx = mx; pinch.my = my;
          if (W.onTouch) W.onTouch('fly'); return; } }
      if (pt.down && e.pointerId === pt.id) {
        const ddx = x - pt.lx, ddy = y - pt.ly, slop = pointerSlop(e.pointerType); pt.moved = Math.max(pt.moved, Math.hypot(x - pt.sx, y - pt.sy));
        if (roseHold) { turnRose(x, y); pt.lx = x; pt.ly = y; return; }
        /* (2026-11-25) How far the hand has gone from where it came down, at its farthest: a finger that trembles on the spot has not moved, and its touch is a touch (before, the length of its
         * path was counted, and 6 px of trembling made a drag of it: a star touched with an unsteady finger was not chosen). Among the stars the sky is in the hand from the first px, so nothing
         * jumps when the touch becomes a drag; whether it WAS a drag is decided by that distance alone. */
        if (W.lens === 'star' && star.ok && !(W.web && W.web.isOpen()) && handDrag(x, y, e.timeStamp)) { if (pt.moved > slop) { if (!grabbed) { grabbed = true; wrap.classList.add('grabbing'); } pt.lt = performance.now(); if (W.onTouch) W.onTouch('turn'); } pt.lx = x; pt.ly = y; return; }
        if (pt.moved > slop) { const now = performance.now(), dtm = Math.max(8, now - pt.lt) / 1000; if (!grabbed) { tgt.yaw = cam.yaw.x; tgt.pitch = cam.pitch.x; cam.yaw.v = 0; cam.pitch.v = 0; } grabbed = true; wrap.classList.add('grabbing');
          if (W.web && W.web.isOpen()) { if (W.web.turn) W.web.turn(ddx, ddy); }
          else if (W.lens === 'star' && star.ok) { const pn = starPan(x, y, ddx, ddy, pt.anc); star.orb += pn[0]; tgt.pitch += pn[1]; vel.a = lerp(vel.a, pn[0] / dtm, 0.35); vel.pitch = lerp(vel.pitch, pn[1] / dtm, 0.35); vel.yaw = 0; }   // the ring of stars is held where it was touched: sideways it turns about its hub under the finger, up and down the eye looks up and down
          else if (tgt.ov > 0.5) { const k = 0.0042; cam.a -= ddx * k; vel.a = lerp(vel.a, -ddx * k / dtm, 0.35); tgt.phi = clamp(tgt.phi + ddy * 0.0036, 0.44, 1.32); }   // sideways turns the wheel, up and down tilts it
          else { const k = 1 / S.F, ks = 0.35 * (900 / S.F) / Math.max(400, RE + cam.offZ.x); tgt.yaw -= ddx * k; tgt.pitch += ddy * k; cam.a -= ddx * ks;
            vel.yaw = lerp(vel.yaw, -ddx * k / dtm, 0.35); vel.pitch = lerp(vel.pitch, ddy * k / dtm, 0.35); vel.a = lerp(vel.a, -ddx * ks / dtm, 0.35); }
          vel.yaw = clamp(vel.yaw, -2.2, 2.2); vel.pitch = clamp(vel.pitch, -1.4, 1.4); { const aM = tgt.ov > 0.5 ? 1.6 : W.lens === 'star' && star.ok ? 0.6 : 0.12; vel.a = clamp(vel.a, -aM, aM); }   // a flick carries on a little, never spins away
          pt.lt = now; if (W.onTouch) W.onTouch('turn'); }
        pt.lx = x; pt.ly = y; return;
      }
      if (e.pointerType !== 'touch') { S.par.x = clamp(x / S.W * 2 - 1, -1, 1); S.par.y = clamp(y / S.H * 2 - 1, -1, 1); pt.hoverAt = S.t; }
      if (star.hold && Math.hypot(x - star.hold.x, y - star.hold.y) > 3) star.hold = null;   // (the pointer has moved on: nothing is held any more)
      if (hand.anc && hand.kind === 'zoom' && pinch.ids.size < 2 && Math.hypot(x - hand.px, y - hand.py) > 3) zoomDown();   // (set down as after a drag: the planes are decided once and what was held stays while they are taken)
    };
    const onDown = (e) => {
      if (e.button > 0 || (e.target !== canvas && !W.nightChart?.ready)) return;
      const [x, y] = local(e);
      const rose = W.nightChart?.takeRose?.(e.target, canvas, x, y, pointerSlop(e.pointerType));
      if (e.target !== canvas && !rose) return;
      arriveEnd();
      if (pinch.ids.size && (roseHold || rose)) {
        // Neither pin may turn into a click, whichever finger lifts first.
        // Transfer capture before a pinch can hide the rose.
        roseHold?.finish(false);
        rose?.finish(false);
        roseHold = null;
        if (pinch.ids.size >= 2) return;
        for (const id of [...pinch.ids.keys(), e.pointerId]) {
          try { wrap.setPointerCapture(id); } catch { /* implicit touch capture */ }
        }
      } else if (!pinch.ids.size) {
        roseHold = rose;
        if (roseHold) {
          star.orb = wh.po = wh.pp = 0;
          setHover(null);
        }
      }
      pinch.ids.set(e.pointerId, [x, y]); if (pinch.ids.size === 2) { const [a, b] = [...pinch.ids.values()]; pinch.d0 = Math.hypot(a[0] - b[0], a[1] - b[1]); pinch.dl = pinch.d0; pinch.z0 = tgt.offZ; pinch.mx = (a[0] + b[0]) / 2; pinch.my = (a[1] + b[1]) / 2; pinch.fresh = true; star.glide = null; handDrop(); pt.down = false; grabbed = false; wrap.classList.remove('grabbing');
        pinch.anc = W.lens === 'star' && star.ok && star.kk > 0.5 && star.fzTo <= 1e-3 && !(W.web && W.web.isOpen()) && handTake('zoom', handPick(pinch.mx, pinch.my), pinch.mx, pinch.my) ? hand.anc : null;   // (among the stars the two fingers take hold of what stands between them now, before either has moved: taken at their first movement, it was already a step behind them)
        return; }
      pt.multi = false; star.glide = null; star.hold = null; handDrop(); pt.hist = null; pt.grab = handPick(x, y); if (pt.grab && handTake('drag', pt.grab, x, y)) pt.grab = null;   /* (a press takes hold at once: what is pressed floats no farther under a pointer that rests, and nothing has to be caught up when the pointer first moves. A press that never moves is still a touch: onUp lets go and chooses) */
      pt.anc = W.lens === 'star' && star.ok && star.kk > 0.5 ? starAnchor(x, y) : null; pt.down = true; pt.id = e.pointerId; pt.moved = 0; pt.sx = pt.lx = x; pt.sy = pt.ly = y; pt.lt = pt.t0 = performance.now(); vel.a = vel.yaw = vel.pitch = 0; try { (roseHold?.pin || wrap).setPointerCapture(e.pointerId); } catch (err) { /* not capturable */ } };
    const onUp = (e) => { const two = pinch.ids.size >= 2; pinch.ids.delete(e.pointerId); pinch.mx = null; if (two && hand.anc && hand.kind === 'zoom') zoomDown(e.type === 'pointercancel');   /* (two fingers on glass lift: what they held is set down as after a drag) */ if (!pt.down || e.pointerId !== pt.id) return;
      if (roseHold) {
        const up = e.type === 'pointerup';
        if (up) turnRose(...local(e)); // final coalesced sample, including a flick with no move
        const taken = roseHold.finish(up);
        roseHold = null;
        if (taken) {
          grabbed = pt.down = pt.inside = false;
          pt.grab = pt.hist = pt.anc = null;
          wrap.classList.remove('grabbing');
          return;
        }
      }
      pt.down = false; wrap.classList.remove('grabbing'); const was = grabbed; grabbed = false; pt.grab = null;
      if (hand.anc && hand.kind === 'drag') {   // (the hold lets go. Thrown, the sky glides on; set down, it stays where the hand left it while the families take their planes; a touch that did not travel is a touch, and what follows chooses what lies under it)
        if (was) { const v = S.reduced ? null : handVel(e.timeStamp > 0 ? e.timeStamp : performance.now()); if (v) handCoast(v[0], v[1]); else handSettle(); pt.hist = null; vel.a = vel.yaw = vel.pitch = 0; star.glide = null; return; }
        handDrop(); }
      pt.hist = null;
      if (was) { if (performance.now() - pt.lt > 90) vel.a = vel.yaw = vel.pitch = 0; if (Math.abs(vel.yaw) < 0.012) vel.yaw = 0; if (Math.abs(vel.pitch) < 0.012) vel.pitch = 0; if (Math.abs(vel.a) < 0.0006) vel.a = 0;
        if (W.lens === 'star' && star.ok) { star.glide = vel.a || vel.pitch ? { t: 0, va: vel.a, vp: vel.pitch } : null; vel.a = vel.yaw = vel.pitch = 0; } if (W.web && W.web.turnEnd) W.web.turnEnd(); return; }
      vel.a = vel.yaw = vel.pitch = 0; const [x, y] = local(e);
      if (tgt.ov > 0.5 && view.over > 0.6) {   // above the ring: a touch on the ring is where to come down
        if (W.rimHits && W.web) { const sl = e.pointerType === 'touch' ? 12 : 4, rh = W.rimHits.find((b) => b.f >= S.frame - 1 && Math.abs(x - b.x) <= b.w / 2 + sl && Math.abs(y - b.y) <= b.h / 2 + sl); if (rh && rh.ki != null) { starGo(rh.ki); return; } if (rh && W.lens === 'mean' && W.web.openFamily) { W.web.openFamily(rh.gi); return; } }   // a touch on a group's name on the rim opens that radical's whole family
        const d = [view.fwd[0] * S.F + view.right[0] * (x - S.px) + view.up[0] * (S.py - y), view.fwd[1] * S.F + view.right[1] * (x - S.px) + view.up[1] * (S.py - y), view.fwd[2] * S.F + view.right[2] * (x - S.px) + view.up[2] * (S.py - y)];
        if (d[1] < -1e-3) { const t = -view.eye[1] / d[1], hx = view.eye[0] + d[0] * t, hz = view.eye[2] + d[2] * t, rr = Math.hypot(hx, hz); if (rr > 1500 && rr < 7600) cam.aTo = Math.atan2(hx, hz); } setOver(false); return; }
      /* (round 2) see wordHeld: a double click is one click; the empty sky waits 0.7 s after a word opened; the click that opens a word leaves its place with the word */
      const inStar = W.lens === 'star' && star.ok && !(W.web && W.web.isOpen()), now = performance.now(), touch = e.pointerType === 'touch', lt = pt.lastTap; pt.lastTap = { x, y, t: now };
      const dbl = pt.multi || (touch && lt && now - lt.t < 350 && Math.hypot(x - lt.x, y - lt.y) < 30), wordP = () => !!(W.web && ((W.web.wordOpen && W.web.wordOpen()) || (W.web.famOpen && W.web.famOpen())));   /* (21 Dec: a whole family's empty sky is a step back too, by the same rules) */
      if (inStar && dbl) { W.tapsDropped = (W.tapsDropped || 0) + 1; return; }
      const h = pick(x, y, touch ? 14 : 8);
      if (inStar && !h && wordFresh()) { W.tapsDropped = (W.tapsDropped || 0) + 1; return; }
      /* (21 Dec) the empty sky of the page layer's open word is one step back (sky-web.js wordEmpty), at one clean click: never the second click of a double click, never the spot whose
       * click opened the word (until the pointer has left it; for a finger, 2.5 s), never a press in which the wheel or a pinch moved the view. (A drag never comes here: see was, above) */
      if (wordP() && !h && (dbl || wh.at > pt.t0 - 150 || (pt.wTap && pt.wTap.cur === W.web.cur && Math.hypot(x - pt.wTap.x, y - pt.wTap.y) <= 24 && (!pt.wTap.touch || now - pt.wTap.t < 2500)))) { W.tapsDropped = (W.tapsDropped || 0) + 1; return; }
      const v0 = star.wv, c0 = W.web && W.web.cur; if (W.web) W.web.tap(h, e);
      if (inStar && h && h.t !== 'vv' && star.wv && star.wv !== v0) star.wv.tap = { x, y, t: now, touch };
      if (h && wordP() && W.web.cur !== c0) pt.wTap = { x, y, t: now, touch, cur: W.web.cur }; };
    const onMouseDown = (e) => { if (e.detail > 1) pt.multi = true; };   // (the browser's own count of clicks: 2 for the second click of a double click. It comes after pointerdown and before pointerup)
    const onLeave = () => { pt.inside = false; S.par.x = 0; S.par.y = 0; setHover(null); };
    const onWheel = (e) => { e.preventDefault(); wh.at = performance.now(); /* (21 Dec: a press the wheel moved is no click, see onUp) */ const kind = wheelKind(e), u = e.deltaMode === 1 ? 30 : e.deltaMode === 2 ? S.H : 1, dx = e.deltaX * u, dy = e.deltaY * u, [x, y] = local(e);
      if (wh.mute) { if (!wh.fresh) return; wh.mute = false; }   // (the eye is on a way he asked for with a touch: the glide of the stroke before it does not take it back. A new stroke does)
      if (e.altKey && !e.ctrlKey && handOrbit(x, y, dx, dy, wh.fresh || !(hand.anc && hand.kind === 'orb'))) { if (W.onTouch) W.onTouch('turn'); return; }   // (star7) Option held: the view swings about what the pointer rests on
      if (kind === 'pad') { handPan(x, y, -dx, -dy, wh.fresh); if (W.onTouch) W.onTouch('turn'); return; }
      /* nearer or farther. A pinch gives its own measure. A notch of a mouse wheel is one even step, a little larger for a faster turn; away from him comes nearer, as on a map */
      zIn.p = kind === 'pinch'; zIn.t = e.timeStamp || 0;
      handZoom(kind === 'pinch' ? clamp(-dy / 100, -1.5, 1.5) /* (star7: a trackpad's pinch as the browser reports it: e to the power of a hundredth of the step is the fingers' spread) */ : -Math.sign(dy) * clamp(0.1 + Math.abs(dy) * 0.0016, 0.1, 0.5), x, y); if (W.onTouch) W.onTouch('fly'); };
    /* Safari on a Mac sends a pinch on the trackpad as gesture events and no wheel steps; unanswered, it enlarges the whole page. (On glass the two fingers are read as pointers, above.) */
    const onGesture = (e) => { e.preventDefault(); wh.at = performance.now(); if (pinch.ids.size) return; if (e.type === 'gesturestart') { wh.gs = 1; return; } if (e.type !== 'gesturechange') return;
      const sc = e.scale > 0 ? e.scale : 1, dz = clamp(Math.log(sc / wh.gs), -1.5, 1.5); wh.gs = sc; if (wh.mute) { wh.mute = false; } const r = wrap.getBoundingClientRect(), has = Number.isFinite(e.clientX) && Number.isFinite(e.clientY) && (e.clientX || e.clientY);
      zIn.p = true; zIn.t = e.timeStamp || 0;
      handZoom(dz, has ? e.clientX - r.left : pt.x, has ? e.clientY - r.top : pt.y); if (W.onTouch) W.onTouch('fly'); };
    const onKey = (e) => {
      // The Wall is installed after the sky. Leave this capture event for its own selection and keys.
      if (e.defaultPrevented || e.isComposing || e.keyCode === 229 || api.wall?.mode()) return;
      if (S.paused || wrap.getClientRects().length === 0 || e.metaKey || e.ctrlKey || e.altKey) return; { const sae = wrap.getRootNode().activeElement; if (sae && /^(INPUT|TEXTAREA|SELECT)$/.test(sae.tagName)) return; }   /* (19 Dec: typing in the sky's own search field is not for the sky's keys) */ const ae = document.activeElement; if (ae && ae !== document.body && ae !== document.documentElement && !(wrap.getRootNode().host && ae === wrap.getRootNode().host)) return;   // keys belong to whatever holds the focus
      if (W.nightChart?.key(e)) return;
      // document.activeElement names our shadow host even for a real button.
      // Leave Enter to that button and keep a focused index out of the camera.
      // The chart and Wall retain first refusal. Escape still takes the same step.
      const control = e.composedPath?.()[0] || e.target;
      if (e.key !== 'Escape' && (
        control?.matches?.('.hint[tabindex]') ||
        (control?.closest?.('.tools, .nc-inlay') && wrap.contains(control)) ||
        (e.key === 'Enter' && control?.closest?.('.ui button') && wrap.contains(control))
      )) return;
      if (e.key === 'Escape') { if (W.web && W.web.isOpen()) { if (W.web.wordBack && W.web.wordBack()) { /* (20 Dec: a nearer word goes back to the whole word first) */ } else if (W.web.back) W.web.back(); else W.web.close(); e.stopPropagation(); }   /* (19 Dec: one layer per step, see sky-web.js back) */ else if (W.lens === 'star' && star.ok) { if (starBack() || (star.far && (starFar(false), true))) e.stopPropagation(); } else if (tgt.ov > 0.5) { setOver(false); e.stopPropagation(); } return; }
      if (W.web && W.web.isOpen()) { if (W.web.fly && (e.key === 'ArrowUp' || e.key === 'ArrowDown') && W.web.fly(e.key === 'ArrowUp' ? 170 : -170)) e.preventDefault(); return; }
      if (W.lens === 'star' && star.ok) {   // among the stars: the arrows turn the eye, + and - carry it nearer and farther, Enter touches the star in the middle of the view
        if (/^Arrow/.test(e.key) || (opt.standalone && /^[adws]$/.test(e.key))) star.panned7 = true;   // (star7: the keys carry the sky too: what they come to stands forward)
        const st2 = e.shiftKey ? 3 : 1, L2 = !!opt.standalone, kx = S.F / S.Fz; let used2 = true;
        if (e.key === 'ArrowLeft' || (L2 && e.key === 'a')) { star.fly = null; vel.a -= 0.5 * st2 * kx * (1 - star.E[0].x * Math.sin(cam.a) / STAR_R - star.E[2].x * Math.cos(cam.a) / STAR_R); } else if (e.key === 'ArrowRight' || (L2 && e.key === 'd')) { star.fly = null; vel.a += 0.5 * st2 * kx * (1 - star.E[0].x * Math.sin(cam.a) / STAR_R - star.E[2].x * Math.cos(cam.a) / STAR_R); }
        else if (e.key === 'ArrowUp') { star.fly = null; vel.pitch += 0.9 * st2; } else if (e.key === 'ArrowDown') { star.fly = null; vel.pitch -= 0.9 * st2; }
        else if (e.key === '+' || e.key === '=' || (L2 && e.key === 'w')) starZoom(0.32 * st2, S.px, S.py); else if (e.key === '-' || e.key === '_' || (L2 && e.key === 's')) starZoom(-0.32 * st2, S.px, S.py);
        else if (e.key === 'Enter' && star.wv) used2 = false;   // (star6: with a word open, Enter belongs to whatever holds the focus in it)
        else if (e.key === 'Enter') { let best = -1, bd = 1e9; for (const k of star.hits) { if (k === star.sel) continue; const d2 = (star.sx[k] - S.px) * (star.sx[k] - S.px) + (star.sy[k] - S.py) * (star.sy[k] - S.py) - star.cs[k] * star.cs[k] * 9; if (d2 < bd) { bd = d2; best = k; } } if (best >= 0) starGo(best); else used2 = false; }
        else if (L2 && e.key === 'o') setOver(!star.far); else if (e.key === 'Home' || (L2 && e.key === '0')) { W.starLetGo(true); starHomeFly(); } else used2 = false;
        if (used2) { e.preventDefault(); if (W.onTouch) W.onTouch('key'); } return; }
      const step = e.shiftKey ? 3 : 1, L = !!opt.standalone; let used = true;   // letters only on the stand-alone page: the app keeps its own letter keys
      if (e.key === 'ArrowLeft' || (L && e.key === 'a')) vel.a -= 0.022 * step; else if (e.key === 'ArrowRight' || (L && e.key === 'd')) vel.a += 0.022 * step;
      else if (e.key === 'ArrowUp' || (L && e.key === 'w')) fly(170 * step); else if (e.key === 'ArrowDown' || (L && e.key === 's')) fly(-170 * step);
      else if (L && e.key === 'q') vel.yaw -= 0.5 * step; else if (L && e.key === 'e') vel.yaw += 0.5 * step;
      else if (e.key === 'PageUp' || (L && e.key === 'r')) tgt.offY += 90 * step; else if (e.key === 'PageDown' || (L && e.key === 'f')) tgt.offY -= 90 * step;
      else if (L && e.key === 'o') setOver(tgt.ov < 0.5); else if (e.key === 'Home' || (L && e.key === '0')) resetView(); else used = false;
      if (used) { e.preventDefault(); if (W.onTouch) W.onTouch('key'); } };
    // A release auto-loses capture after onUp, as does a pinch transfer.
    // Only premature loss of a single held bearing cancels its press here.
    wrap.addEventListener('lostpointercapture', e => {
      if (roseHold && pt.down && e.pointerId === pt.id && e.target === (roseHold.pin || wrap)) onUp(e);
    });
    window.addEventListener('keydown', onKey, true);
    wrap.addEventListener('pointermove', onMove); wrap.addEventListener('pointerdown', onDown); wrap.addEventListener('mousedown', onMouseDown); wrap.addEventListener('pointerup', onUp); wrap.addEventListener('pointercancel', onUp); wrap.addEventListener('pointerleave', onLeave); wrap.addEventListener('wheel', onWheel, { passive: false }); for (const t of ['gesturestart', 'gesturechange', 'gestureend']) wrap.addEventListener(t, onGesture, { passive: false });
    S.unbind = () => { window.removeEventListener('keydown', onKey, true); W.nightChart?.destroy(); };
    S.afterFrame = () => { if (!W.ready || pt.down) return; if (pt.inside) setHover(pick(pt.x, pt.y, 4)); if (W.web && W.web.after) W.web.after(); };

    /* ------------------------------------------------------------ start */
    const dataUrl = opt.dataUrl || 'sky-data.json', starsUrl = opt.starsUrl || (dataUrl.indexOf('sky-data.json') >= 0 ? dataUrl.replace('sky-data.json', 'sky-stars.json') : '');   // the file of the stars lies beside the data
    const kanaUrl = opt.kanaUrl || (starsUrl && starsUrl.indexOf('sky-stars.json') >= 0 ? starsUrl.replace('sky-stars.json', 'sky-kana.json') : '');   // the river of kana lies beside the stars; the sky stands without it
    /* (2026-11-24) which part of each kanji is its radical lies beside the stars (sky-radmask.json); the sky stands without it, every character then in one colour */
    { const maskUrl = opt.maskUrl || (starsUrl && starsUrl.indexOf('sky-stars.json') >= 0 ? starsUrl.replace('sky-stars.json', 'sky-radmask.json') : ''); if (maskUrl) fetch(maskUrl).then((r) => (r.ok ? r.json() : null)).then((M) => { if (M && Array.isArray(M.m) && M.grid > 0) { W.radG = M.grid; W.radM = M.m; } }).catch(() => { /* the sky stands without it */ }); }
    Promise.all([fetch(dataUrl).then((r) => r.json()), starsUrl ? fetch(starsUrl).then((r) => (r.ok ? r.json() : null)).catch(() => null) : null, kanaUrl ? fetch(kanaUrl).then((r) => (r.ok ? r.json() : null)).catch(() => null) : null]).then(([D, J, K]) => {
      setData(D, J); if (K && star.ok) setKana(K);
      const chars = new Set(); if (star.ok) for (const c of J.constellations) for (const ch of (c.fig || '') + (c.label || '') + (c.nameJa || '')) chars.add(ch); for (const w of D.words) for (const ch of w[0]) chars.add(ch); for (const k of D.kanji) chars.add(k[0]); for (const p of D.parts) chars.add(p[0]); for (const rm of REALMS) chars.add(rm.mark); for (const k of Object.keys(RAD_SAY)) for (const ch of (RAD_SAY[k].also || '') + (RAD_SAY[k].jn || '') + (RAD_SAY[k].ja || '')) chars.add(ch);
      const all = [...chars].join(''), jobs = []; if (document.fonts && document.fonts.load) for (let i = 0; i < all.length; i += 180) { const part = all.slice(i, i + 180); jobs.push(document.fonts.load(FONT_W(20), part).catch(() => null)); jobs.push(document.fonts.load(FONT_K(20), part).catch(() => null)); }
      if (document.fonts && document.fonts.load) jobs.push(document.fonts.load(FONT_E(14), 'abcdefghijklmnopqrstuvwxyz ABCDEFGHIJKLMNOPQRSTUVWXYZ').catch(() => null));
      /* (star6) the faces are waited for seven seconds at most; if they come later than that (a slow line, a tab in the background), every sheet of type that was begun without them is cut again in its own face */
      const whole = Promise.all(jobs); let waited = false; whole.then(() => { if (waited) recutType(); });
      return Promise.race([whole, new Promise((res) => setTimeout(() => { waited = true; res(); }, 7000))]);
    }).then(() => {
      if (S.dead) return;
      typeArrived = true;
      Promise.resolve(opt.contextReady || opt.contextUrl)
        .then((url) => url && !S.dead ? fetch(url).then((r) => r.ok ? r.json() : null) : null)
        .then((C) => { if (C?.grammar && !S.dead) setContext(C); })
        .catch(() => { /* the sky stands without it */ });
    }).catch((err) => { if (S.dead) return; console.error('SKY data', err); if (opt.onFail) opt.onFail(err); });

    /* Clear any sticky localStorage key left over from the retired ?handlog diagnostic recorder. */
    try { localStorage.removeItem('bunki-sky-handlog'); } catch (err) { /* ignore */ }
    // Lead with the first useful action. The sky already drops this cue on first use.
    W.hintStar = (lang, touch) => {
      W.namedHint = false;
      if (W.star?.hits?.length === 0) return '';
      const st = W.star, k = st?.guideK;
      if (k >= 0 && st.sel < 0 && st.word < 0 && !st.wv && !st.wvOut &&
          (!st.fly || st.fly.arrive === true) && st.hits.includes(k) && st.cs[k] >= 28) {
        const ch = W.D.kanji[k]?.[0], x = st.sx[k] + st.dx[k], y = st.sy[k] + st.dy[k];
        const h = W.pick(x, y, 0);
        if (h?.t === 's' && h.i === k && /^\p{Script=Han}$/u.test(ch) &&
            st.words[k]?.some(w => W.D.words[w]?.[4]?.includes(k))) {
          W.namedHint = true;
          // Same proved hit in both lengths. The margin can fold the
          // purpose when enlarged text leaves room only for the action.
          W.namedBase = lang === 'ja' ? ch + (touch ? 'をタップ' : 'を選ぶ')
            : (touch ? 'Tap ' : 'Click ') + ch;
          if (lang === 'ja') return S.W < 410 ? W.namedBase
            : ch + (touch ? 'をタップして言葉を見る' : 'を選んで言葉を見る');
          return W.namedBase + (S.W < 350 ? '' : ' for words');
        }
      }
      if (S.W < 510) return lang === 'ja' ? (touch ? '星をタップ' : '星を選ぶ') : touch ? 'Tap a star' : 'Pick a star';
      return lang === 'ja' ? (touch ? '星をタップして言葉を見る' : '星をクリックして言葉を見る')
        : touch ? 'Tap a star for words' : 'Click a star for words';
    };
    if (window.BunkiSkyWeb) window.BunkiSkyWeb(api, opt);
    if (window.BunkiSkyWall) window.BunkiSkyWall(api, opt);   // (star7) the wall of every kanji, a view of its own beside the sky: star7/wall.js
  };
})();
