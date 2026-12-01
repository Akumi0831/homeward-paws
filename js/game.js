/* ============================================================
 * 接毛孩子回家 · 逻辑层（纯逻辑，不碰 DOM，可在 Node 下自测）
 * 核心规则（《游戏设计.md》二节）：
 *  - 名字标签放入家庭框，即时判定，无保存按钮
 *  - 未锁定家庭中同时 ≥2 家完整正确 → 全部锁定并触发飘字
 *  - 单家正确不锁定、不反馈（防试错）
 *  - 已锁定家庭的狗不可移动、不参与判定
 *  - 最后一家正确单独锁定 → 通关
 *  - 灯泡三级提示：优先预期解谜顺序中最早的未完成家庭
 *  - 照片配对彩蛋：按品种判定（同品种照片可互换），不进主判定
 * ============================================================ */
(function (root) {
  "use strict";

  const SAVE_KEY = "maokids_save_v1";

  /* ---------- 基础查询 ---------- */

  function dogsOf(DATA, familyId) {
    return DATA.dogs.filter(d => d.family === familyId);
  }

  function dogInfo(DATA, name) {
    return DATA.dogs.find(d => d.name === name) || null;
  }

  function familyInfo(DATA, id) {
    return DATA.families.find(f => f.id === id) || null;
  }

  function placedDogsOf(DATA, state, familyId) {
    return Object.keys(state.placements).filter(d => state.placements[d] === familyId);
  }

  /* 该家庭当前是否完整正确（不多不少全对） */
  function familyComplete(DATA, state, familyId) {
    const need = dogsOf(DATA, familyId).map(d => d.name).sort();
    const got = placedDogsOf(DATA, state, familyId).sort();
    return need.length === got.length && need.every((n, i) => n === got[i]);
  }

  /* ---------- 操作 ---------- */

  function isDogLocked(DATA, state, dogName) {
    const f = state.placements[dogName];
    return !!f && state.locked.includes(f);
  }

  function placeDog(DATA, state, dogName, familyId) {
    if (!dogInfo(DATA, dogName)) return false;
    if (!familyInfo(DATA, familyId)) return false;
    if (state.locked.includes(familyId)) return false;      // 锁定家庭不可再放入
    if (isDogLocked(DATA, state, dogName)) return false;    // 锁定的狗不可移动
    state.placements[dogName] = familyId;
    return true;
  }

  function removeDog(DATA, state, dogName) {
    if (isDogLocked(DATA, state, dogName)) return false;
    delete state.placements[dogName];
    return true;
  }

  /* 每次变动后调用：返回本次新锁定的家庭（可能为空）与是否通关
   * 规则：同时 ≥2 家正确 → 全部锁定；仅剩最后一家未锁且正确 → 单独终锁 */
  function evaluate(DATA, state) {
    const unsolvedBefore = DATA.families
      .filter(f => !state.locked.includes(f.id)).map(f => f.id);
    const correct = unsolvedBefore.filter(id => familyComplete(DATA, state, id));
    const lockedNow = [];
    const isFinalLock = unsolvedBefore.length === 1 && correct.length === 1;
    if (correct.length >= 2 || isFinalLock) {
      correct.forEach(id => state.locked.push(id));
      lockedNow.push(...correct);
    }
    const allDone = DATA.families.every(f => state.locked.includes(f.id));
    return { correct, lockedNow, allDone };
  }

  /* ---------- 灯泡提示 ---------- */

  function nextHint(DATA, state) {
    if (state.locked.length === 0 && !state.genericHintShown) {
      state.genericHintShown = true;
      return { kind: "generic", level: 0, text: DATA.hints.generic };
    }
    const unsolved = DATA.hints.order.filter(id => !state.locked.includes(id));
    if (unsolved.length === 0) return null;                 // 全部完成，无提示可给
    const target = unsolved.find(id => (state.hints[id] || 0) < 3) || unsolved[0];
    const level = Math.min((state.hints[target] || 0) + 1, 3);
    state.hints[target] = level;
    return {
      kind: "family",
      family: target,
      nick: familyInfo(DATA, target).nick,
      level,
      text: DATA.hints.families[target][level - 1]
    };
  }

  /* ---------- 入学表照片配对（彩蛋，按品种判定，同品种照片可互换） ---------- */

  function pairPhoto(DATA, state, photoIndex, dogName) {
    const photo = DATA.photoWall.photos[photoIndex];
    const dog = dogInfo(DATA, dogName);
    const photoDog = photo ? dogInfo(DATA, photo.dog) : null;
    if (!photoDog || !dog) return false;
    if (dog.breed !== photoDog.breed) return false;
    // One independent photo tag per name. Moving a tag clears its old photo;
    // replacing a photo's tag returns the old name to the photo tray.
    Object.keys(state.photos).forEach(index => {
      if (state.photos[index] === dogName) delete state.photos[index];
    });
    state.photos[photoIndex] = dogName;
    return true;
  }

  function unpairPhoto(DATA, state, photoIndex) {
    if (!DATA.photoWall.photos[photoIndex] || !Object.prototype.hasOwnProperty.call(state.photos, photoIndex)) return false;
    delete state.photos[photoIndex];
    return true;
  }

  function photosComplete(DATA, state) {
    const names = DATA.photoWall.photos.map((photo, i) => state.photos[i]);
    return new Set(names).size === DATA.photoWall.photos.length && names.every((name, i) => {
      const dog = dogInfo(DATA, name);
      const photoDog = dogInfo(DATA, DATA.photoWall.photos[i].dog);
      return dog && photoDog && dog.breed === photoDog.breed;
    });
  }

  /* ---------- 存档 ---------- */

  function createState() {
    return {
      phase: "title",           // title | main | ended | free
      placements: {},           // 狗名 -> 家庭id
      locked: [],               // 已锁定家庭id
      hints: {},                // 家庭id -> 已用提示级数(1-3)
      genericHintShown: false,
      photos: {},               // 照片下标 -> 配对的狗名（彩蛋）
      noticeSeen: false,
      guideShown: false
    };
  }

  function save(state, storage) {
    try { storage.setItem(SAVE_KEY, JSON.stringify(state)); } catch (e) { /* 存储不可用时静默 */ }
  }

  function load(storage) {
    try {
      const raw = storage.getItem(SAVE_KEY);
      if (!raw) return null;
      return Object.assign(createState(), JSON.parse(raw));
    } catch (e) { return null; }
  }

  function clearSave(storage) {
    try { storage.removeItem(SAVE_KEY); } catch (e) { /* 忽略 */ }
  }

  /* ---------- 导出 ---------- */

  root.GameLogic = {
    SAVE_KEY,
    dogsOf, dogInfo, familyInfo, placedDogsOf, familyComplete,
    isDogLocked, placeDog, removeDog, evaluate,
    nextHint, pairPhoto, unpairPhoto, photosComplete,
    createState, save, load, clearSave
  };
})(typeof window !== "undefined" ? window : globalThis);
