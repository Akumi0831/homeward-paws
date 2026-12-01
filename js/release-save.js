/* 正式网页发布版的独立存档空间。
 * 不导入开发/试玩存档，不自动清档；首次新开，之后正常续档。
 * 此键应保持稳定，后续正常更新不要为了发版而更换它。
 */
(function (root) {
  "use strict";
  const SAVE_KEY = "maokids_web_save_v1";
  const core = root.GameLogic;
  if (!core) throw new Error("release-save.js must load after game.js");
  if (core.SAVE_KEY === SAVE_KEY) return;

  function scoped(storage) {
    const keyFor = key => key === core.SAVE_KEY ? SAVE_KEY : key;
    return {
      getItem: key => storage.getItem(keyFor(key)),
      setItem: (key, value) => storage.setItem(keyFor(key), value),
      removeItem: key => storage.removeItem(keyFor(key))
    };
  }
  // 只替换存储入口，全部判定/放置/照片/提示函数沿用冻结的原逻辑。
  root.GameLogic = Object.assign({}, core, {
    SAVE_KEY,
    load: storage => core.load(scoped(storage)),
    save: (state, storage) => core.save(state, scoped(storage)),
    clearSave: storage => core.clearSave(scoped(storage))
  });
})(typeof window !== "undefined" ? window : globalThis);
