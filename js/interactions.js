/* 日托班趣味互动：只读主游戏状态；具名/外形/数量信息仅在对应主人框锁定后创建。 */
(function (root) {
  "use strict";

  // 只记录真正的对白；动作和停顿由画面表达，不配解说字幕。
  const SCENES = {
    A: { title: "白团子集合", action: "集合，点个名", dialogues: [
      [["铃铛", "先站好，让我数一数。"]],
      [["铃铛", "刚刚还是三团。"], ["老板", "现在是一大团。"]],
      [["铃铛", "点齐了，回家。"]]
    ] },
    B: { title: "门口交通堵塞", action: "试着排队出发", dialogues: [
      [], [["落落", "排队，一只一只来。"]],
      [["老板", "每日两万步，从门口堵车开始。"]]
    ] },
    C: { title: "热心帮倒忙", action: "一起收玩具", dialogues: [
      [], [["雪姐", "好的，你也有贡献。"]], [["老板", "小助手都辛苦了。"]]
    ] },
    D: { title: "刚洗干净就踩到草", action: "看看小脚丫", dialogues: [
      [["泡泡", "你看见是谁先踩的吗？"]],
      [["另一位家长", "我今天只负责擦脚。"]], []
    ] },
    E: { title: "失物盒保卫战", action: "把装饰袜子收好", dialogues: [
      [["老板", "收好啦。"]], [["老板", "刚刚不是收好了吗？"]],
      [["豆包", "只是借用一下。"], ["柯柯", "本次收纳成功的，只有盒盖。"]]
    ] },
    F: { title: "摸摸申请处理中", action: "摸摸国王", dialogues: [
      [], [], [["远方", "嗯。"], ["老板", "沟通结束了？"]]
    ] },
    G: { title: "一个抢摸，一个装不在乎", action: "给她们摸摸", dialogues: [
      [["壮壮", "都有份，一个一个来。"]], [], [["壮壮", "好好好，也摸你。"]]
    ] }
  };
  const BELL_DIALOGUES = [[], [], [["老板", "来啦。"]]];
  let context = null;
  let ownedNodes = [];
  let active = null;
  let soundEnabled = false; // 只存在于本次页面，不写入游戏存档。
  let audio = null;

  function node(tag, className, text) {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (text !== undefined) element.textContent = text;
    return element;
  }
  function button(className, text, onClick) {
    const element = node("button", className, text);
    element.type = "button";
    element.addEventListener("click", event => {
      event.stopPropagation(); // 不能冒泡成为主玩法的放置/取回操作。
      onClick();
    });
    return element;
  }
  function state() { return context ? context.getState() : null; }
  function inPlay() {
    const current = state();
    return !!current && (current.phase === "main" || current.phase === "free");
  }
  function allowed(family) {
    if (!inPlay() || !Object.prototype.hasOwnProperty.call(SCENES, family)) return false;
    const current = state();
    return Array.isArray(current.locked) && current.locked.includes(family) &&
      context.data.families.some(item => item.id === family);
  }
  function unlocked() {
    return inPlay() ? context.data.families.filter(family => allowed(family.id)) : [];
  }
  function allowedScene(id) {
    if (id === "bell") return inPlay();
    if (id === "hub") return unlocked().length > 0;
    return allowed(id);
  }
  function stopSound() {
    if (audio) {
      const old = audio;
      audio = null;
      try { old.close().catch(() => {}); } catch (_) { /* 音频不可用不影响游玩。 */ }
    }
  }
  function chime() {
    if (!soundEnabled || !active || active.id !== "bell" || !allowedScene("bell")) return;
    const Audio = root.AudioContext || root.webkitAudioContext;
    if (!Audio) return;
    try {
      if (!audio || audio.state === "closed") audio = new Audio();
      if (audio.state === "suspended") audio.resume().catch(() => {});
      const start = audio.currentTime;
      [660, 520].forEach((frequency, index) => {
        const oscillator = audio.createOscillator();
        const gain = audio.createGain();
        const time = start + index * 0.13;
        oscillator.type = "sine";
        oscillator.frequency.value = frequency;
        gain.gain.setValueAtTime(0.0001, time);
        gain.gain.exponentialRampToValueAtTime(0.055, time + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.17);
        oscillator.connect(gain);
        gain.connect(audio.destination);
        oscillator.start(time);
        oscillator.stop(time + 0.18);
        oscillator.onended = () => { oscillator.disconnect(); gain.disconnect(); };
      });
    } catch (_) { /* 无声环境仍保留完整文字和视觉反馈。 */ }
  }

  function close(restoreFocus = true) {
    if (!active) return;
    const previous = active;
    active = null;
    document.removeEventListener("keydown", previous.onKey, true);
    previous.mask.remove();
    previous.host.inert = previous.wasInert;
    if (previous.oldAria === null) previous.host.removeAttribute("aria-hidden");
    else previous.host.setAttribute("aria-hidden", previous.oldAria);
    if (!previous.hadOpenClass) document.body.classList.remove("fun-open");
    stopSound();
    previous.scroll.nodes.forEach(saved => {
      if (saved.element.isConnected) {
        saved.element.scrollTop = saved.top;
        saved.element.scrollLeft = saved.left;
      }
    });
    if (restoreFocus && previous.origin && previous.origin.isConnected) {
      previous.origin.focus({ preventScroll: true });
    }
    window.scrollTo(previous.scroll.left, previous.scroll.top);
  }

  function makeDialog(id, origin, title) {
    const host = context.host;
    const mask = node("div", "fun-mask");
    const dialog = node("section", "fun-dialog");
    dialog.setAttribute("role", "dialog");
    dialog.setAttribute("aria-modal", "true");
    dialog.setAttribute("aria-labelledby", "fun-title");
    dialog.tabIndex = -1;
    const heading = node("header", "fun-heading");
    const headingTitle = node("h2", "fun-title", title);
    headingTitle.id = "fun-title";
    const closeButton = button("fun-close", "×", () => close());
    closeButton.setAttribute("aria-label", "关闭小剧场，回到游戏");
    heading.append(headingTitle, closeButton);
    dialog.append(heading);
    mask.append(dialog);
    const session = {
      id, origin, mask, dialog, host, closeButton,
      wasInert: host.inert, oldAria: host.getAttribute("aria-hidden"),
      hadOpenClass: document.body.classList.contains("fun-open"),
      scroll: { top: window.scrollY, left: window.scrollX,
        nodes: [...host.querySelectorAll(".panel, .map-viewport")].map(element =>
          ({ element, top: element.scrollTop, left: element.scrollLeft })) }
    };
    session.onKey = event => {
      if (active !== session) return;
      if (!allowedScene(id)) { close(); return; }
      if (event.key === "Escape") {
        event.preventDefault(); event.stopPropagation(); close(); return;
      }
      if (event.key !== "Tab") return;
      const choices = [...dialog.querySelectorAll("button:not(:disabled), [tabindex='0']")];
      const first = choices[0], last = choices[choices.length - 1];
      if (!dialog.contains(document.activeElement)) {
        event.preventDefault(); first.focus({ preventScroll: true });
      } else if (event.shiftKey && document.activeElement === first) {
        event.preventDefault(); last.focus({ preventScroll: true });
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault(); first.focus({ preventScroll: true });
      }
    };
    mask.addEventListener("click", event => { if (event.target === mask) close(); });
    active = session;
    document.body.append(mask);
    document.body.classList.add("fun-open");
    host.inert = true;
    host.setAttribute("aria-hidden", "true");
    document.addEventListener("keydown", session.onKey, true);
    return session;
  }

  function prop(className, text) { return node("div", "fun-prop " + className, text); }
  function drawStage(stage, id, beat) {
    // 每次创建图像前也复核权限，不相信DOM上的锁或照片是否已贴名字。
    if (!allowedScene(id)) { close(); return false; }
    stage.replaceChildren();
    stage.dataset.scene = id;
    stage.dataset.beat = String(beat);
    const props = node("div", "fun-props");
    props.setAttribute("aria-hidden", "true");
    if (id === "bell") {
      props.append(prop("fun-chime", "🔔"), node("div", "fun-door-sign", "毛孩子日托班"));
      stage.append(props);
      return true;
    }
    const dogs = context.data.dogs.filter(dog => dog.family === id);
    const cast = node("div", "fun-cast");
    cast.dataset.count = String(dogs.length);
    dogs.forEach(dog => {
      const figure = node("figure", "fun-pet");
      figure.dataset.dog = dog.name;
      const image = node("img", "fun-pet-image");
      image.src = context.art.pets[dog.name];
      image.alt = dog.name + "的小剧场形象";
      image.width = 48; image.height = 48;
      image.draggable = false;
      figure.append(image);
      cast.append(figure);
    });
    if (id === "A") props.append(prop("fun-paws", "🐾"));
    if (id === "B") props.append(prop("fun-door", "🚪"));
    if (id === "C") {
      const toys = node("div", "fun-toys");
      for (let i = 0; i < 3; i++) toys.append(node("span", "fun-toy"));
      props.append(toys);
    }
    if (id === "D") props.append(prop("fun-grass", "🌿"));
    if (id === "E") props.append(prop("fun-box", "📦"), prop("fun-sock", "🧦"));
    if (id === "F") props.append(prop("fun-thought", "…"));
    if (id === "G") props.append(prop("fun-heart-one", "♥"), prop("fun-heart-two", "♡"));
    stage.append(cast, props);
    return true;
  }

  function open(id) {
    // 先拒绝再创建：未锁定家的文案、照片、标题、tooltip均不会进入页面。
    if (!allowedScene(id)) return false;
    if (document.querySelector(".modal-mask")) return false;
    const origin = active ? active.origin : document.activeElement;
    close(false);
    if (!allowedScene(id)) return false;
    const isBell = id === "bell", isHub = id === "hub";
    const definition = SCENES[id];
    const family = !isBell && !isHub ? context.data.families.find(item => item.id === id) : null;
    const title = isBell ? "门铃小插曲" : isHub ? "想和谁玩一会？" : family.nick + "家 · " + definition.title;
    const session = makeDialog(id, origin, title);
    const dialog = session.dialog;
    if (isHub) {
      const menu = node("div", "fun-menu");
      unlocked().forEach(item => {
        const entry = button("fun-menu-item", undefined, () => open(item.id));
        entry.dataset.family = item.id;
        entry.append(node("span", "fun-menu-owner", item.nick + "家"), node("small", "fun-menu-title", SCENES[item.id].title));
        menu.append(entry);
      });
      dialog.append(menu);
    } else {
      const line = node("p", "fun-line");
      line.hidden = true;
      line.setAttribute("role", "status");
      line.setAttribute("aria-live", "polite");
      line.setAttribute("aria-atomic", "true");
      let beat = 0;
      // 整个画面就是按钮：直接点宠物/道具，或用Enter/空格推进。
      const stage = button("fun-stage fun-action", undefined, () => {
        if (active !== session) return;
        if (!allowedScene(id)) { close(); return; }
        beat = beat % 3 + 1;
        if (!drawStage(stage, id, beat)) return;
        const dialogues = (isBell ? BELL_DIALOGUES : definition.dialogues)[beat - 1];
        line.replaceChildren();
        dialogues.forEach(([who, text]) => {
          const speech = node("span", "fun-dialogue");
          speech.append(node("b", "fun-speaker", who + "："), document.createTextNode(text));
          line.append(speech);
        });
        line.hidden = dialogues.length === 0;
        if (isBell) chime();
      });
      stage.setAttribute("aria-label", isBell ? "按日托班门铃" : definition.action);
      drawStage(stage, id, 0);
      const controls = node("div", "fun-controls");
      if (isBell) {
        const sound = button("fun-sound", "", () => {
          if (active !== session || !allowedScene("bell")) { close(); return; }
          soundEnabled = !soundEnabled;
          updateSound();
          if (soundEnabled) chime(); else stopSound();
        });
        function updateSound() {
          sound.textContent = soundEnabled ? "🔊" : "🔇";
          sound.setAttribute("aria-label", soundEnabled ? "关闭门铃声音" : "开启门铃声音");
          sound.setAttribute("aria-pressed", String(soundEnabled));
        }
        updateSound();
        controls.append(sound);
      }
      if (unlocked().length) controls.append(button("fun-back", "换个小剧场", () => open("hub")));
      dialog.append(stage, line, controls);
      if (isBell) chime();
    }
    session.closeButton.focus({ preventScroll: true });
    return true;
  }

  function unmount() {
    close(false);
    ownedNodes.forEach(element => element.remove());
    ownedNodes = [];
    context = null;
    stopSound();
  }
  function mount(options) {
    unmount();
    context = options;
    if (!inPlay()) return;
    const house = context.host.querySelector(".daycare-home");
    if (house) {
      const bell = button("fun-bell", "🔔", () => open("bell"));
      bell.setAttribute("aria-label", "按日托班门铃");
      bell.title = "按一下门铃";
      house.append(bell); ownedNodes.push(bell);
    }
    unlocked().forEach(family => {
      const card = context.host.querySelector('.fam[data-fam="' + family.id + '"]');
      if (!card) return;
      const entry = button("fun-family", "🐾", () => open(family.id));
      entry.dataset.family = family.id;
      entry.title = "看" + family.nick + "家的小剧场";
      entry.setAttribute("aria-label", "与" + family.nick + "家的毛孩子玩一会");
      card.append(entry); ownedNodes.push(entry);
    });
    if (unlocked().length) {
      const header = context.host.querySelector(".gw-header");
      if (header) {
        const launch = button("fun-launch notice-btn", "🐾 玩一会", () => open("hub"));
        header.insertBefore(launch, header.querySelector(".spacer"));
        ownedNodes.push(launch);
      }
    }
  }
  root.DaycareFun = Object.freeze({ mount, unmount, open, dismiss: () => close(false) });
})(typeof window !== "undefined" ? window : globalThis);
