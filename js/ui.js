/* ============================================================
 * 接毛孩子回家 · UI 层（Q版窗口式 v2）
 * 只做渲染与交互接线，全部游戏规则走 GameLogic
 * ============================================================ */
(function () {
  "use strict";

  const DATA = window.DATA, L = window.GameLogic;
  const ART = window.GAME_ART || { pets: {}, awards: {}, moments: {}, messages: {} };
  const LIFE = window.DaycareLife;
  // 两个托盘共用固定混排：不暴露DATA中的家庭分组，也不随重绘/读档重新洗牌。
  const TAG_DISPLAY_ORDER = ["豆包", "糯米", "聪聪", "奶酪", "小满", "布丁", "国王", "麻薯", "笨笨", "小圆", "饼干", "馒头", "奶盖"];
  const tagRank = new Map(TAG_DISPLAY_ORDER.map((name, index) => [name, index]));
  const DISPLAY_DOGS = [...DATA.dogs].sort((a, b) =>
    (tagRank.get(a.name) ?? TAG_DISPLAY_ORDER.length) - (tagRank.get(b.name) ?? TAG_DISPLAY_ORDER.length));
  const storage = window.localStorage;

  const hadSaveAtBoot = !!L.load(storage);   // 是否二次进入
  let S = L.load(storage) || L.createState();
  let selectedTag = null;                    // 主玩法当前选中的接送名牌
  let selectedPhotoTag = null;               // 彩蛋独立选择，不受家庭放置/锁定影响
  const HOME_DRAG_TYPE = "application/x-maokids-home-tag";
  const PHOTO_DRAG_TYPE = "application/x-maokids-photo-tag";
  let activeTab = "群聊";
  let pmOpen = null;                         // 私聊当前打开的联系人（null=列表）
  let momentsFocus = null;                   // 从个人页跳转朋友圈时聚焦的昵称

  const app = document.getElementById("app");

  /* ---------- 小工具 ---------- */
  function el(tag, cls, html) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (html !== undefined) n.innerHTML = html;
    return n;
  }
  function save() { L.save(S, storage); }
  const AV_COLORS = { A: "#e8a0b8", B: "#8fb7e8", C: "#e8c25f", D: "#9ad0a5", E: "#c9a7e8", F: "#7fb1e8", G: "#e8975f" };
  function darken(hex, f) {
    const n = parseInt(hex.slice(1), 16);
    const r = Math.round(((n >> 16) & 255) * f), g = Math.round(((n >> 8) & 255) * f), b = Math.round((n & 255) * f);
    return `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, "0")}`;
  }

  /* ---------- 拼豆像素贴图（纯代码绘制，无需图片素材） ---------- */
  const SPRITES = {
    tree: { rows: ["..GGG..", ".GGGGG.", "GGGGGGG", "GgGGGgG", ".GGGGG.", "..GGG..", "..TTT..", "..TTT.."],
            pal: { G: "#63b06e", g: "#8ecf9a", T: "#8a6242" } },
    cloud: { rows: ["..WWW...", ".WWWWWW.", "WWWWWWWW"], pal: { W: "#fdfdf6" } },
    flower: { rows: [".P.", "PYP", ".P."], pal: { P: "#ff9eb5", Y: "#ffd23e" } },
    bush: { rows: [".gGg.g.", "ggggggg"], pal: { g: "#79bd7f", G: "#9ed4a3" } },
    school: { rows: ["..RRRR..", ".RRRRRR.", "BBBBBBBB", "BWWBBWWB", "BWWBBWWB", "BBBDDBBB", "BBBDDBBB"],
              pal: { R: "#e87a7a", B: "#fdf6e3", W: "#9fd6ef", D: "#8a6242" } },
    office: { rows: ["CCCCCC", "CWWWWC", "CWWWWC", "CCCCCC", "CWWWWC", "CWWWWC", "CCCCCC", "CWWWWC", "CDDDDC"],
              pal: { C: "#9db3c8", W: "#dcebf7", D: "#6d8299" } },
    daycare: { rows: [".....SS.....", ".RRRRRRRRRR.", "RRRRRRRRRRRR", "YYYYYYYYYYYY", "YWWYYYYWWYYY", "YWWYYYYWWYYY", "YYYYDDDDYYYY", "YYYYDDDDYYYY"],
               pal: { S: "#ffd23e", R: "#e87a7a", Y: "#ffd97a", W: "#9fd6ef", D: "#8a6242" } },
    paw: { rows: ["..P.P..", ".PPPPP.", "PPPPPPP", ".PPPPP.", "..P.P.."], pal: { P: "#c98a5a" } },
    houseRoof: { rows: ["RRRRRR", "RrRrRr"] }
  };
  function spriteEl(def, size, colorOverride) {
    const rows = def.rows;
    const h = rows.length, w = rows[0].length;
    const pal = colorOverride || def.pal || {};
    let cells = "";
    rows.forEach((row, y) => {
      [...row].forEach((ch, x) => {
        const c = pal[ch];
        if (c) cells += `<rect x="${x + 0.05}" y="${y + 0.05}" width="0.9" height="0.9" rx="0.28" fill="${c}"/>`;
      });
    });
    const n = document.createElement("div");
    n.className = "sprite";
    n.innerHTML = `<svg viewBox="0 0 ${w} ${h}" width="${w * size}" height="${h * size}" shape-rendering="crispEdges">${cells}</svg>`;
    return n;
  }
  function famIdByNick(nick) { const f = DATA.families.find(f => f.nick === nick); return f ? f.id : null; }
  function avatarEl(nick, opts) {
    const isMe = nick === "me";
    const id = famIdByNick(nick);
    const a = el("div", "avatar" + (isMe ? " me-av" : ""), isMe ? "kumi" : (nick ? nick[0] : "?"));
    a.style.background = isMe ? "#c9b695" : ((id && AV_COLORS[id]) || "#b9a98c");
    if (nick && !isMe && !(opts && opts.static)) {
      a.classList.add("clickable");
      a.onclick = e => { e.stopPropagation(); showProfile(nick); };
    }
    return a;
  }
  /* ---------- 已确认的像素图片与大图预览（不参与解谜判定） ---------- */
  function imageEl(src, alt, cls) {
    const img = document.createElement("img");
    img.className = cls || "pixel-image";
    img.src = src;
    img.alt = alt;
    img.loading = "lazy";
    img.decoding = "async";
    img.draggable = false;
    return img;
  }

  function pictureButton(src, alt, cls) {
    const button = el("button", "art-photo " + cls);
    button.type = "button";
    button.setAttribute("aria-label", "查看大图：" + alt);
    const img = imageEl(src, alt);
    img.addEventListener("error", () => {
      img.hidden = true;
      button.disabled = true;
      button.classList.add("image-missing");
      const fallback = el("span", "image-fallback");
      fallback.textContent = "图片暂未载入：" + alt;
      button.append(fallback);
    }, { once: true });
    button.append(img);
    button.onclick = e => { e.stopPropagation(); showPicture(src, alt, button); };
    return button;
  }

  function showPicture(src, alt, trigger) {
    window.DaycareFun?.dismiss();
    // Only one viewer at a time; a normal tab rerender never changes save data.
    document.querySelector(".media-mask .media-close")?.click();
    const mask = el("div", "modal-mask media-mask");
    const viewer = el("div", "media-viewer");
    viewer.setAttribute("role", "dialog");
    viewer.setAttribute("aria-modal", "true");
    viewer.setAttribute("aria-label", alt);
    const close = el("button", "media-close", "关闭大图 ×");
    close.type = "button";
    const img = imageEl(src, alt, "pixel-image media-full");
    img.loading = "eager";
    const caption = el("p", "media-caption");
    caption.textContent = alt;
    const previousOverflow = document.body.style.overflow;
    const dismiss = () => {
      mask.remove();
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", onKey);
      if (trigger && trigger.isConnected) trigger.focus({ preventScroll: true });
    };
    const onKey = e => {
      if (e.key === "Escape") { e.preventDefault(); dismiss(); }
      if (e.key === "Tab") { e.preventDefault(); close.focus(); }
    };
    close.onclick = dismiss;
    mask.onclick = e => { if (e.target === mask) dismiss(); };
    viewer.append(close, img, caption);
    mask.append(viewer);
    document.body.append(mask);
    document.body.style.overflow = "hidden";
    document.addEventListener("keydown", onKey);
    close.focus({ preventScroll: true });
  }

  /* ================= 首次须知（纯背景，不露标题） ================= */
  function renderNoticeIntro() {
    app.innerHTML = "";
    const shell = el("div", "shell intro-shell");
    const paw = spriteEl(SPRITES.paw, 10);
    paw.classList.add("intro-mark");
    shell.append(paw);
    app.append(shell);
    showNotice(true);
  }

  /* ================= 开屏（标题背景框） ================= */
  function renderTitle() {
    window.DaycareFun?.unmount();
    selectedTag = null;
    selectedPhotoTag = null;
    document.body.classList.remove("has-selected");
    if (!S.noticeSeen) return renderNoticeIntro();
    app.innerHTML = "";
    const shell = el("div", "shell");
    const card = el("div", "title-card");
    const bigPaw = spriteEl(SPRITES.paw, 12);
    bigPaw.classList.add("title-paw");
    card.append(bigPaw);
    card.append(
      el("h1", "", DATA.meta.title),
      el("div", "sub", DATA.meta.subtitle),
      el("div", "opening", DATA.meta.opening.join("<br>"))
    );
    const row = el("div", "row");
    const start = el("button", "primary", DATA.meta.startBtn);
    start.onclick = () => { S.phase = "main"; save(); render(); };
    const notice = el("button", "", DATA.notice.button);
    notice.onclick = () => showNotice(false);
    row.append(start, notice);
    card.append(row, el("div", "footer", DATA.notice.footerBrief));
    shell.append(card);
    app.append(shell);
  }

  /* ================= 游戏须知弹窗 ================= */
  function showNotice(isIntro) {
    window.DaycareFun?.dismiss();
    document.querySelectorAll(".modal-mask").forEach(n => n.remove());
    const mask = el("div", "modal-mask");
    const m = el("div", "modal");
    m.append(el("h2", "", "📋 " + DATA.notice.button));
    const sec = (title, bodyHtml) => {
      const s = el("div", "notice-sec");
      s.append(el("h4", "", title), el("div", "lines", bodyHtml));
      return s;
    };
    m.append(
      sec("🐾 作者的话", DATA.notice.author.join("\n")),
      sec("📖 虚构声明", DATA.notice.fiction),
      sec("💡 提示说明", DATA.notice.hintNote.join("\n")),
      sec("💬 交流反馈", DATA.notice.contact)
    );
    const close = el("button", "primary close", "知道了");
    close.onclick = () => {
      S.noticeSeen = true; save();
      mask.remove();
      if (isIntro) render();          // 首次：关闭后弹出开屏背景框
    };
    m.append(close);
    mask.append(m);
    document.body.append(mask);
  }

  /* ================= 主界面（窗口式：标题左上角＋大底板） ================= */
  function render() {
    if (S.phase === "title") return renderTitle();
    if (S.phase === "ended") return renderEnding();
    renderMain(S.phase === "free");
  }

  function renderMain(freeMode) {
    window.DaycareFun?.unmount();
    // Placements rebuild the DOM, but must not reset the player's reading position.
    // Compare against the rendered view, not just activeTab (which may already change
    // before a tab/contact click calls renderMain).
    const oldPanel = app.querySelector(".panel");
    const panelScroll = oldPanel && oldPanel.dataset.viewKey === panelViewKey() && !momentsFocus
      ? { top: oldPanel.scrollTop, left: oldPanel.scrollLeft } : null;
    // Newly unlocked comments may expand an earlier Moments card. Keep the
    // current card anchored, not just its old numeric scrollTop.
    let momentAnchor = null;
    if (panelScroll && activeTab === "朋友圈") {
      const bounds = oldPanel.getBoundingClientRect();
      const visible = [...oldPanel.querySelectorAll(".moment")].find(card => {
        const rect = card.getBoundingClientRect();
        return rect.bottom > bounds.top + 24 && rect.top < bounds.bottom;
      });
      if (visible) momentAnchor = { who: visible.querySelector(".nm").textContent,
        offset: visible.getBoundingClientRect().top - bounds.top };
    }
    const oldMap = app.querySelector(".map-viewport");
    const mapScroll = oldMap ? { top: oldMap.scrollTop, left: oldMap.scrollLeft } : null;
    const pageScroll = oldPanel ? { top: window.scrollY, left: window.scrollX } : null;
    app.innerHTML = "";
    const shell = el("div", "shell");
    const win = el("div", "game-window");

    /* ---- 窗口头：左上角标题＋须知，右侧灯泡 ---- */
    const header = el("div", "gw-header");
    header.append(
      el("span", "gw-title", "🐾 " + DATA.meta.title),
      (() => {
        const b = el("button", "notice-btn", "📋 " + DATA.notice.button);
        b.onclick = () => showNotice(false);
        return b;
      })(),
      (() => {
        const b = el("button", "notice-btn", DATA.ui.introBtn);
        b.onclick = showIntro;
        return b;
      })(),
      (() => {
        const b = el("button", "notice-btn", DATA.ui.resetBtn);
        b.onclick = confirmReset;
        return b;
      })()
    );
    if (freeMode) header.append(el("span", "freemode-tip", "（自由模式：随便逛逛）"));
    header.append(el("span", "spacer"));
    const bulb = el("button", "bulb", "💡 提示");
    bulb.onclick = onHint;
    header.append(bulb);

    /* ---- 底板主体：左地图＋右信息（各一半） ---- */
    const body = el("div", "gw-body");
    const left = el("section", "left");
    const mapViewport = el("div", "map-viewport");
    mapViewport.tabIndex = 0;
    mapViewport.setAttribute("role", "region");
    mapViewport.setAttribute("aria-label", "接送地图，小屏可左右滑动查看");
    mapViewport.append(renderMap());
    left.append(mapViewport, renderTray());
    const right = el("aside", "right");
    const tabs = el("div", "tabs");
    DATA.ui.tabs.forEach(t => {
      const tb = el("div", "tab" + (t === activeTab ? " on" : ""), t);
      tb.onclick = () => { activeTab = t; pmOpen = null; renderMain(freeMode); };
      tabs.append(tb);
    });
    const panel = renderPanel();
    right.append(tabs, panel);

    body.append(left, right);
    win.append(header, body);
    shell.append(win);
    app.append(shell);
    window.DaycareFun?.mount({ host: app, getState: () => S, data: DATA, art: ART });

    // Restore synchronously after mounting: no delayed callbacks that could pull
    // the pane back up after the player has already scrolled again.
    if (mapScroll) {
      mapViewport.scrollTop = mapScroll.top;
      mapViewport.scrollLeft = mapScroll.left;
    }
    if (panelScroll) {
      panel.scrollTop = panelScroll.top;
      panel.scrollLeft = panelScroll.left;
      if (momentAnchor) {
        const card = [...panel.querySelectorAll(".moment")].find(item =>
          item.querySelector(".nm").textContent === momentAnchor.who);
        if (card) panel.scrollTop += card.getBoundingClientRect().top -
          panel.getBoundingClientRect().top - momentAnchor.offset;
      }
    }
    if (pageScroll) window.scrollTo(pageScroll.left, pageScroll.top);

    if (S.phase === "main" && !S.guideShown) {
      S.guideShown = true; save();
      const toast = el("div", "toast", DATA.meta.guide);
      document.body.append(toast);
      setTimeout(() => toast.remove(), 6000);
    }
  }

  /* ---------- Q版地图 ---------- */
  function renderMap() {
    const map = el("div", "map");

    const deco = el("div", "map-deco");
    [
      [5, 22, "tree", 6], [85, 24, "tree", 5], [37, 6, "cloud", 7],
      [27, 25, "tree", 6], [63, 66, "tree", 6], [7, 62, "tree", 5],
      [92, 76, "bush", 5], [33, 89, "bush", 5],
      [54, 28, "flower", 5], [14, 38, "flower", 4], [70, 44, "flower", 4],
      [45, 12, "cloud", 6], [8, 90, "flower", 4]
    ].forEach(([x, y, key, size]) => {
      const n = spriteEl(SPRITES[key], size);
      n.classList.add("deco");
      n.style.left = x + "%"; n.style.top = y + "%";
      deco.append(n);
    });
    map.append(deco);

    const NS = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(NS, "svg");
    svg.setAttribute("class", "paths");
    svg.setAttribute("viewBox", "0 0 100 100");
    svg.setAttribute("preserveAspectRatio", "none");
    DATA.families.forEach(f => {
      const p = document.createElementNS(NS, "path");
      const x0 = DATA.daycare.map.x, y0 = DATA.daycare.map.y;
      const mx = (x0 + f.map.x) / 2 + (f.map.y < y0 ? -5 : 5);
      const my = (y0 + f.map.y) / 2;
      p.setAttribute("d", `M${x0} ${y0} Q${mx} ${my} ${f.map.x} ${f.map.y}`);
      p.setAttribute("fill", "none");
      svg.append(p);
    });
    map.append(svg);

    // 地标：拼豆小图标＋简名
    const SPOT_ICON = { "🌳": "tree", "🏫": "school", "🏢": "office" };
    DATA.landmarks.forEach(lm => {
      const parts = lm.text.split(" ");
      const n = el("div", "spot");
      const ico = spriteEl(SPRITES[SPOT_ICON[parts[0]] || "tree"], 4);
      ico.classList.add("spot-ico");
      n.append(ico, el("span", "", parts.slice(1).join(" ")));
      n.style.left = lm.map.x + "%"; n.style.top = lm.map.y + "%";
      map.append(n);
    });

    // 日托班（拼豆小楼，中心，不动）
    const dc = el("div", "daycare-home");
    dc.style.left = DATA.daycare.map.x + "%"; dc.style.top = DATA.daycare.map.y + "%";
    const dcSprite = spriteEl(SPRITES.daycare, 14);
    dcSprite.classList.add("dc-sprite");
    dc.append(dcSprite, el("div", "dh-label", "<b>⭐ 毛孩子日托班</b>"));
    map.append(dc);

    /* 家庭小屋（开放式接送区） */
    DATA.families.forEach(f => {
      const card = el("div", "fam" + (S.locked.includes(f.id) ? " locked" : ""));
      card.dataset.fam = f.id;
      card.style.left = f.map.x + "%"; card.style.top = f.map.y + "%";
      const roof = el("div", "h-roof");
      const roofSprite = spriteEl(SPRITES.houseRoof, 9,
        { R: AV_COLORS[f.id], r: darken(AV_COLORS[f.id], 0.78) });
      roofSprite.classList.add("h-roof-sprite");
      roof.append(roofSprite);
      const plate = el("div", "h-plate", `<b>${f.nick}家</b>`);
      card.append(roof, plate);
      const zone = el("div", "dropzone");
      const placed = L.placedDogsOf(DATA, S, f.id);
      if (placed.length === 0 && !S.locked.includes(f.id)) {
        zone.append(el("span", "dz-hint", "🐾 待接送…"));
      }
      placed.forEach(name => {
        const chip = el("span", "chip", name);
        chip.dataset.dog = name;
        if (!S.locked.includes(f.id)) {
          chip.onclick = e => { e.stopPropagation(); tryRemove(name); };
        }
        zone.append(chip);
      });
      card.append(zone);
      card.onclick = () => tryPlace(f.id);
      enableDrop(card, f.id);
      map.append(card);
    });
    return map;
  }

  /* ---------- 名牌托盘 ---------- */
  function renderTray() {
    const tray = el("div", "tray");
    tray.append(el("span", "label", "🐾 名牌托盘："));
    const placedNames = Object.keys(S.placements);
    DISPLAY_DOGS.forEach(d => {
      if (placedNames.includes(d.name)) return;
      tray.append(makeTag(d.name));
    });
    if (tray.children.length === 1) tray.append(el("span", "label", "都发完啦～"));
    return tray;
  }

  function makeTag(name) {
    const t = el("div", "tag" + (selectedTag === name ? " selected" : ""), name);
    t.draggable = true;
    t.dataset.dog = name;
    t.onclick = () => {
      selectedTag = (selectedTag === name) ? null : name;
      selectedPhotoTag = null;
      refreshPhotoTags();
      document.body.classList.toggle("has-selected", !!selectedTag);
      refreshTags();
    };
    t.addEventListener("dragstart", e => {
      e.dataTransfer.setData(HOME_DRAG_TYPE, name);
      e.dataTransfer.setData("text/plain", name);
      e.dataTransfer.effectAllowed = "move";
      selectedPhotoTag = null;
      refreshPhotoTags();
      selectedTag = null; document.body.classList.remove("has-selected");
    });
    return t;
  }
  function refreshTags() {
    document.querySelectorAll(".tag").forEach(t =>
      t.classList.toggle("selected", t.dataset.dog === selectedTag));
    document.body.classList.toggle("has-selected", !!selectedTag);
  }

  /* ---------- 放置 / 取回 ---------- */
  function tryPlace(famId) {
    if (!selectedTag) return;
    const ok = L.placeDog(DATA, S, selectedTag, famId);
    selectedTag = null;
    document.body.classList.remove("has-selected");
    if (!ok) shakeFam(famId);
    afterChange();
  }
  function tryRemove(dogName) {
    const ok = L.removeDog(DATA, S, dogName);
    if (!ok && S.placements[dogName]) shakeFam(S.placements[dogName]);
    afterChange();
  }
  function shakeFam(famId) {
    const card = document.querySelector(`.fam[data-fam="${famId}"]`);
    if (!card) return;
    card.classList.remove("shake"); void card.offsetWidth; card.classList.add("shake");
  }
  function enableDrop(node, famId) {
    node.addEventListener("dragover", e => {
      if (Array.from(e.dataTransfer.types).includes(HOME_DRAG_TYPE)) e.preventDefault();
    });
    node.addEventListener("drop", e => {
      if (!Array.from(e.dataTransfer.types).includes(HOME_DRAG_TYPE)) return;
      e.preventDefault();
      const name = e.dataTransfer.getData(HOME_DRAG_TYPE);
      const ok = L.placeDog(DATA, S, name, famId);
      if (!ok) shakeFam(famId);
      afterChange();
    });
  }

  /* ---------- 变动后：判定 + 锁定反馈 ---------- */
  function afterChange() {
    const r = L.evaluate(DATA, S);
    save();
    renderMain(S.phase === "free");

    if (r.lockedNow.length > 0) {
      r.lockedNow.forEach((fid, i) => {
        setTimeout(() => floatQuote(fid), i * 700);
      });
      if (r.allDone) {
        setTimeout(() => {
          const f = el("div", "floatq finale", "老板：" + DATA.meta.finale);
          document.body.append(f);
          setTimeout(() => {
            f.remove();
            S.phase = "ended"; save();
            renderEnding();
          }, 2600);
        }, r.lockedNow.length * 700 + 800);
      }
    }
  }

  /* 飘字：一行贴在方框旁边（右→左→上方三级落位），2 秒自动消失 */
  function floatQuote(fid) {
    const map = document.querySelector(".map");
    const card = document.querySelector(`.fam[data-fam="${fid}"]`);
    if (!map || !card) return;
    const f = L.familyInfo(DATA, fid);
    const mr = map.getBoundingClientRect();
    const cr = card.getBoundingClientRect();
    const q = el("div", "floatq", `<b>${f.nick}：</b>${DATA.quotes[fid]}`);
    map.append(q);                       // 先入 DOM 才能量出实际宽度
    const qw = q.offsetWidth, qh = q.offsetHeight;
    let left, top;
    const rightLeft = cr.right - mr.left + 10;
    const leftLeft = cr.left - mr.left - qw - 10;
    if (rightLeft + qw <= mr.width - 4) left = rightLeft;        // 右侧
    else if (leftLeft >= 4) left = leftLeft;                     // 左侧
    else {                                                        // 上方（居中于卡片）
      left = Math.min(Math.max(4, (cr.left + cr.right) / 2 - mr.left - qw / 2), mr.width - qw - 4);
      top = cr.top - mr.top - qh - 8;
      if (top < 4) top = cr.bottom - mr.top + 8;                 // 顶不放不下则放下方
    }
    if (top === undefined) top = Math.max(4, cr.top - mr.top + 4);
    q.style.left = left + "px";
    q.style.top = top + "px";
    setTimeout(() => q.remove(), 3000);
  }

  /* ---------- 灯泡 ---------- */
  function onHint() {
    const h = L.nextHint(DATA, S);
    save();
    document.querySelectorAll(".hintbox").forEach(n => n.remove());
    const box = el("div", "hintbox");
    if (!h) {
      box.innerHTML = "全都接到啦，没有要提示的了～";
    } else if (h.kind === "generic") {
      box.innerHTML = h.text;
    } else {
      const dots = "●".repeat(h.level) + "○".repeat(3 - h.level);
      box.innerHTML = `<span class="lv">${dots} ${h.nick}家</span><br>${h.text}`;
    }
    document.body.append(box);
    box.addEventListener("click", e => { e.stopPropagation(); box.remove(); });
    setTimeout(() => { box.remove(); }, 8000);
  }

  /* ================= 右侧面板 ================= */
  function panelViewKey() {
    return JSON.stringify([activeTab, activeTab === "私聊" ? pmOpen : null]);
  }
  function renderPanel() {
    const p = el("div", "panel");
    p.dataset.viewKey = panelViewKey();
    if (activeTab === "群聊") renderGroupChat(p);
    else if (activeTab === "私聊") renderPrivate(p);
    else if (activeTab === "朋友圈") renderMoments(p);
    else renderBoard(p);
    return p;
  }

  function bubbleRow(b) {
    const row = el("div", "bubble-row" + (b.who === "me" ? " me" : ""));
    if (b.who !== "me") row.append(avatarEl(b.who));
    const bub = el("div", "bubble");
    if (b.who !== "me") bub.append(el("div", "who", b.who));
    const media = Object.entries(ART.messages).find(([marker]) => b.text.includes(marker));
    if (media) {
      const [marker, picture] = media;
      bub.classList.add("has-media");
      if (picture.kind === "sticker") bub.classList.add("sticker-bubble");
      bub.append(pictureButton(picture.src, picture.alt,
        picture.kind === "sticker" ? "sticker-photo" : "chat-photo"));
      const text = b.text.replace(marker, "").trim();
      if (text) bub.append(el("span", "bubble-text", text));
    } else {
      bub.append(el("span", "", b.text));
    }
    row.append(bub);
    if (b.who === "me") row.append(avatarEl("me"));
    return row;
  }

  function lifeEntries(entries) { return LIFE ? LIFE.visible(entries, S) : []; }
  function appendLifeChat(panel, entries) {
    let lastDate = null;
    lifeEntries(entries).forEach(topic => {
      const block = el("div", "life-extra life-topic");
      block.dataset.lifeId = topic.id;
      if (topic.date && topic.date !== lastDate) {
        block.append(el("div", "date-div", `<span>${topic.date}</span>`));
        lastDate = topic.date;
      }
      topic.bubbles.forEach(bubble => block.append(bubbleRow(bubble)));
      panel.append(block);
    });
  }

  function renderGroupChat(p) {
    p.append(el("div", "chat-head", "群聊 · " + DATA.groupChatName + "（7 位家长＋你）"));
    DATA.groupChat.forEach(topic => {
      p.append(el("div", "date-div", `<span>${topic.date}</span>`));
      topic.bubbles.forEach(b => p.append(bubbleRow(b)));
    });
    appendLifeChat(p, LIFE?.data.groupChat);
  }

  /* 私聊：微信式联系人列表 → 点开单聊（带返回） */
  function renderPrivate(p) {
    if (!pmOpen) {
      p.append(el("div", "chat-head", "私聊 · 点击联系人查看对话"));
      const list = el("div", "contact-list");
      DATA.privateChats.forEach(c => {
        const row = el("div", "contact-row");
        row.append(avatarEl(c.who, { static: true }));
        const mid = el("div", "contact-mid");
        mid.append(el("div", "c-name", c.who));
        const messages = c.bubbles.concat(lifeEntries(LIFE?.data.privateChats[c.who]).flatMap(topic => topic.bubbles));
        const last = messages[messages.length - 1].text;
        mid.append(el("div", "c-preview", last.length > 16 ? last.slice(0, 16) + "…" : last));
        row.append(mid, el("div", "c-time", c.date.split(" · ")[0]));
        row.onclick = () => { pmOpen = c.who; renderMain(S.phase === "free"); };
        list.append(row);
      });
      p.append(list);
      return;
    }
    const c = DATA.privateChats.find(x => x.who === pmOpen);
    if (!c) { pmOpen = null; return renderPrivate(p); }
    const bar = el("div", "pm-bar");
    const back = el("button", "back-btn", "‹ 返回");
    back.onclick = () => { pmOpen = null; renderMain(S.phase === "free"); };
    bar.append(back, avatarEl(c.who, { static: true }), el("b", "", c.who));
    p.append(bar, el("div", "date-div", `<span>${c.date}</span>`));
    c.bubbles.forEach(b => p.append(bubbleRow(b)));
    appendLifeChat(p, LIFE?.data.privateChats[c.who]);
  }

  /* 朋友圈：微信式信息流 */
  function renderMoments(p) {
    const cover = el("div", "moments-cover");
    cover.append(spriteEl(SPRITES.paw, 7));
    const head = el("div", "chat-head", "朋友圈 · 家长们");
    p.append(cover, head);
    [...DATA.moments].reverse().forEach(m => {
      const card = el("div", "moment");
      const head2 = el("div", "m-head");
      head2.append(avatarEl(m.who), el("span", "nm", m.who), el("small", "", m.date));
      card.append(head2, el("div", "m-text", m.text));
      const picture = ART.moments[m.who];
      if (picture) {
        const frame = el("div", "m-img");
        frame.append(pictureButton(picture.src, picture.alt, "moment-photo"));
        card.append(frame);
      } else if (m.img) {
        card.append(el("div", "m-img", m.img));
      }
      const comments = (m.comments || []).concat(lifeEntries(LIFE?.data.comments[m.who]));
      if (comments.length) {
        const cs = el("div", "m-comments");
        comments.forEach(c => {
          const comment = el("div", c.id ? "life-extra" : "", `${c.replyTo ? "↩ " : ""}<b>${c.who}</b>：${c.text}`);
          if (c.id) comment.dataset.lifeId = c.id;
          cs.append(comment);
        });
        card.append(cs);
      }
      p.append(card);
    });
    if (momentsFocus) {
      const target = [...p.querySelectorAll(".moment")].find(m =>
        m.querySelector(".nm") && m.querySelector(".nm").textContent === momentsFocus);
      if (target) {
        target.classList.add("focus");
        target.scrollIntoView({ block: "center", behavior: "smooth" });
        setTimeout(() => target.classList.remove("focus"), 2400);
      }
      momentsFocus = null;
    }
  }

  function renderBoard(p) {
    const b = DATA.board;
    p.append(
      el("div", "board-title", "📋 " + b.title),
      el("div", "board-note", b.note)
    );
    b.awards.forEach(a => {
      const card = el("div", "award");
      const picture = ART.awards[a.dog];
      if (picture) card.append(pictureButton(picture.src, picture.alt, "award-photo"));
      const copy = el("div", "award-copy");
      copy.append(
        el("div", "a-dog", a.dog),
        el("div", "a-prize", "🏅 " + a.award),
        el("div", "a-text", a.text)
      );
      // No breed colour chip: the love award must not reveal the dogs' breed.
      card.append(copy);
      p.append(card);
    });
    p.append(el("div", "note-line", "🧦 " + b.lostFound));
    p.append(el("div", "note-line", "📌 " + b.daily));

    p.append(el("div", "wall-hint", "📸 入学登记表：" + DATA.photoWall.hint));
    p.append(el("div", "wall-hint photo-progress-note", "照片配对为独立彩蛋，与主线进度无关，不影响主人框锁定或通关。"));
    const grid = el("div", "photos" + (selectedPhotoTag ? " has-photo-selection" : ""));
    DATA.photoWall.photos.forEach((photo, i) => {
      const pairedName = S.photos[i];
      const ph = el("div", "photo" + (pairedName ? " paired" : ""));
      const pic = el("button", "pic photo-target");
      pic.type = "button";
      const src = ART.pets[photo.dog];
      // Anonymous until paired: no hidden name/breed hints in alt, title or file names.
      const alt = pairedName ? pairedName + "的入学照片" : "待配对的入学照片 " + (i + 1);
      if (src) pic.append(imageEl(src, alt, "pixel-image pet-image"));
      else pic.textContent = "？";
      pic.setAttribute("aria-label", alt + "，选中下方专用名牌后点击配对");
      pic.onclick = () => tryPair(i, ph);
      const label = el("div", "photo-label");
      const nameLabel = el("span", "pname", pairedName || "谁呀？");
      label.append(nameLabel);
      if (pairedName) {
        nameLabel.classList.add("paired-photo-tag");
        nameLabel.title = "可拖到另一张同品种照片";
        enablePhotoDrag(nameLabel, pairedName);
        const takeBack = el("button", "photo-return", "↶");
        takeBack.type = "button";
        takeBack.setAttribute("aria-label", "取回" + pairedName + "的照片名牌");
        takeBack.title = "取回名牌";
        takeBack.onclick = () => {
          if (!L.unpairPhoto(DATA, S, i)) return;
          selectedPhotoTag = null;
          save();
          renderMain(S.phase === "free");
        };
        label.append(takeBack);
      }
      ph.append(pic, label);
      ph.setAttribute("role", "group");
      ph.setAttribute("aria-label", alt);
      ph.addEventListener("dragover", e => {
        if (Array.from(e.dataTransfer.types).includes(PHOTO_DRAG_TYPE)) e.preventDefault();
      });
      ph.addEventListener("drop", e => {
        if (!Array.from(e.dataTransfer.types).includes(PHOTO_DRAG_TYPE)) return;
        e.preventDefault();
        doPair(i, e.dataTransfer.getData(PHOTO_DRAG_TYPE), ph);
      });
      grid.append(ph);
    });
    p.append(grid, renderPhotoTray());
    if (L.photosComplete(DATA, S)) {
      p.append(el("div", "wall-reward", "🎉 " + DATA.photoWall.rewardLine));
    }
  }

  function photoTagStatus() {
    return selectedPhotoTag ? "已选「" + selectedPhotoTag + "」，点击上方照片配对。"
      : "点击专用名牌再点照片，或直接拖入。点 ↶ 可取回，已贴上的名牌也可拖动改配。";
  }

  function refreshPhotoTags() {
    document.querySelectorAll(".photo-tag").forEach(tag => {
      const selected = tag.dataset.dog === selectedPhotoTag;
      tag.classList.toggle("selected", selected);
      tag.setAttribute("aria-pressed", String(selected));
    });
    document.querySelector(".photos")?.classList.toggle("has-photo-selection", !!selectedPhotoTag);
    const status = document.querySelector(".photo-tag-status");
    if (status) status.textContent = photoTagStatus();
  }

  function enablePhotoDrag(node, name) {
    node.draggable = true;
    node.addEventListener("dragstart", e => {
      e.dataTransfer.setData(PHOTO_DRAG_TYPE, name);
      e.dataTransfer.setData("text/plain", name);
      e.dataTransfer.effectAllowed = "move";
      selectedTag = null;
      selectedPhotoTag = null;
      refreshTags();
      refreshPhotoTags();
    });
  }

  function renderPhotoTray() {
    const tray = el("section", "photo-tray");
    tray.setAttribute("aria-label", "入学照专用名牌，与接送名牌独立");
    const used = new Set(Object.values(S.photos));
    const count = DATA.dogs.filter(d => used.has(d.name)).length;
    tray.append(el("div", "photo-tray-title", "🏷 入学照专用名牌 · 已配对 " + count + " / " + DATA.dogs.length));
    const tags = el("div", "photo-tray-tags");
    DISPLAY_DOGS.forEach(dog => {
      if (used.has(dog.name)) return;
      const tag = el("button", "photo-tag" + (selectedPhotoTag === dog.name ? " selected" : ""), dog.name);
      tag.type = "button";
      tag.dataset.dog = dog.name;
      tag.setAttribute("aria-pressed", String(selectedPhotoTag === dog.name));
      tag.onclick = () => {
        selectedTag = null;
        refreshTags();
        selectedPhotoTag = selectedPhotoTag === dog.name ? null : dog.name;
        refreshPhotoTags();
      };
      enablePhotoDrag(tag, dog.name);
      tags.append(tag);
    });
    if (!tags.children.length) tags.append(el("span", "photo-tray-note", "名牌都贴好啦！也可以取回后重新配对。"));
    const status = el("p", "photo-tag-status", photoTagStatus());
    status.setAttribute("role", "status");
    status.setAttribute("aria-live", "polite");
    tray.append(tags, status);
    return tray;
  }

  function tryPair(i, ph) {
    if (!selectedPhotoTag) return;
    doPair(i, selectedPhotoTag, ph);
  }
  function doPair(i, name, ph) {
    const ok = L.pairPhoto(DATA, S, i, name);
    if (!ok) {
      ph.classList.remove("shake"); void ph.offsetWidth; ph.classList.add("shake");
      const status = document.querySelector(".photo-tag-status");
      if (status) status.textContent = "这张好像没配对，再试试其他照片吧。";
      return;
    }
    selectedPhotoTag = null;
    save();
    renderMain(S.phase === "free");
  }

  /* ================= 个人页（从头像点入，仿微信） ================= */
  function showProfile(nick) {
    window.DaycareFun?.dismiss();
    const fam = DATA.families.find(f => f.nick === nick);
    if (!fam) return;
    document.querySelectorAll(".modal-mask").forEach(n => n.remove());
    const mask = el("div", "modal-mask");
    const m = el("div", "modal profile-card");
    const av = el("div", "profile-avatar", nick[0]);
    av.style.background = AV_COLORS[fam.id];
    m.append(av, el("h2", "", nick));
    if (fam.sig) m.append(el("div", "profile-sig", "「" + fam.sig + "」"));
    const row = el("div", "profile-btns");

    const hasChat = DATA.privateChats.some(c => c.who === nick);
    const chatBtn = el("button", hasChat ? "" : "disabled", "💬 发消息");
    chatBtn.onclick = () => {
      if (!hasChat) return;                       // 没私聊过：点击没反应
      mask.remove();
      activeTab = "私聊"; pmOpen = nick;
      renderMain(S.phase === "free");
    };

    const hasMoments = DATA.moments.some(mm => mm.who === nick);
    const momBtn = el("button", hasMoments ? "" : "disabled", "🖼 朋友圈");
    momBtn.onclick = () => {
      if (!hasMoments) return;                    // 没发过朋友圈：点击没反应
      mask.remove();
      activeTab = "朋友圈"; momentsFocus = nick;
      renderMain(S.phase === "free");
    };

    row.append(chatBtn, momBtn);
    m.append(row);
    const close = el("button", "ghost close", "关闭");
    close.onclick = () => mask.remove();
    m.append(close);
    mask.append(m);
    mask.addEventListener("click", e => { if (e.target === mask) mask.remove(); });
    document.body.append(mask);
  }

  /* ================= 游戏介绍弹窗 ================= */
  function showIntro() {
    window.DaycareFun?.dismiss();
    document.querySelectorAll(".modal-mask").forEach(n => n.remove());
    const mask = el("div", "modal-mask");
    const m = el("div", "modal");
    m.style.textAlign = "center";
    m.append(el("h2", "", "🐾 " + DATA.meta.title));
    m.append(el("div", "profile-sig", DATA.meta.subtitle));
    const op = el("div", "notice-sec", DATA.meta.opening.join("<br>"));
    m.append(op);
    const how = el("div", "notice-sec");
    how.append(el("h4", "", "怎么玩"));
    how.append(el("div", "lines", DATA.ui.introHow.join("\n")));
    how.querySelector(".lines").style.textAlign = "left";
    m.append(how);
    const close = el("button", "primary close", "知道了");
    close.onclick = () => mask.remove();
    m.append(close);
    mask.append(m);
    mask.addEventListener("click", e => { if (e.target === mask) mask.remove(); });
    document.body.append(mask);
  }

  /* ================= 重置进度 ================= */
  function confirmReset() {
    window.DaycareFun?.dismiss();
    document.querySelectorAll(".modal-mask").forEach(n => n.remove());
    const mask = el("div", "modal-mask");
    const m = el("div", "modal");
    m.style.textAlign = "center";
    m.append(el("h2", "", "🔄 重置进度"));
    const sec = el("div", "notice-sec", DATA.ui.resetConfirm);
    sec.style.whiteSpace = "pre-line";
    m.append(sec);
    const row = el("div", "profile-btns");
    const yes = el("button", "primary", DATA.ui.resetYes);
    yes.onclick = () => {
      mask.remove();
      L.clearSave(storage);
      S = L.createState();
      S.noticeSeen = true;             // 重置后跳过须知复弹，直达开屏
      save();
      render();
    };
    const no = el("button", "ghost", DATA.ui.resetNo);
    no.onclick = () => mask.remove();
    row.append(yes, no);
    m.append(row);
    mask.append(m);
    mask.addEventListener("click", e => { if (e.target === mask) mask.remove(); });
    document.body.append(mask);
  }

  /* ================= 结局 ================= */
  function renderEnding() {
    window.DaycareFun?.unmount();
    const mask = el("section", "ending");
    mask.setAttribute("aria-labelledby", "ending-title");
    const card = el("div", "ending-card");
    const frame = el("figure", "ending-frame");
    const endingArt = ART.ending || { src: "assets/ending/garden-group.png", alt: "毛孩子日托班花园大合照", width: 1536, height: 1096 };
    const photo = pictureButton(endingArt.src, endingArt.alt, "ending-picture");
    const image = photo.querySelector("img");
    image.width = endingArt.width;
    image.height = endingArt.height;
    image.loading = "eager";
    frame.append(photo);
    const caption = el("h1", "caption", "📷 " + DATA.meta.endingCaption);
    caption.id = "ending-title";
    caption.tabIndex = -1;
    card.append(
      frame,
      caption,
      (() => {
        const row = el("div", "row");
        const again = el("button", "primary", DATA.ui.replayBtn);
        again.onclick = () => { L.clearSave(storage); S = L.createState(); render(); };
        const free = el("button", "", DATA.ui.freeBtn);
        free.onclick = () => { S.phase = "free"; save(); render(); };
        row.append(again, free);
        return row;
      })()
    );
    app.innerHTML = "";
    mask.append(card);
    app.append(mask);
    window.scrollTo(0, 0);
    caption.focus({ preventScroll: true });
  }

  /* ---------- 启动 ---------- */
  render();
})();
