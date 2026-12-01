/* 可选生活闲聊：原线索数据保持不变。宠物回访必须在对应主人框锁定后渲染。 */
(function (root) {
  "use strict";
  const data = {
    groupChat: [
      {
        id: "group-coffee", requires: [], date: "4 月 8 日 · 周三 · 午间",
        bubbles: [
          { who: "me", text: "刚想冲杯咖啡，接完电话回来，忘了自己刚才准备干什么。" },
          { who: "远方", text: "咖啡。" },
          { who: "me", text: "谢谢，老板本人已找回。" }
        ]
      },
      {
        id: "group-umbrella", requires: [], date: "4 月 8 日 · 周三 · 下午",
        bubbles: [
          { who: "泡泡", text: "出门前想着拿伞，回来才发现，伞被我认真地放在门口，没拿。" },
          { who: "柯柯", text: "至少它没有淋到雨。" },
          { who: "壮壮", text: "这把伞今天很省心。" }
        ]
      },
      { id: "group-home-A", requires: ["A"], date: "今天 · 放学后",
        bubbles: [{ who: "铃铛", text: "馒头刚把糯米和麻薯带到垫子上坐好，我一拿手机拍照，它们就又挤成一团。合影前的整队时间，比合影本身长。" }] },
      { id: "group-home-B", requires: ["B"], date: "今天 · 放学后",
        bubbles: [{ who: "落落", text: "布丁和奶盖在门口互相等，谁也不肯先走。礼让精神很好，排队教学明天继续。" }] },
      { id: "group-home-C", requires: ["C"], date: "今天 · 放学后",
        bubbles: [{ who: "雪姐", text: "聪聪把玩具摆好了，笨笨又叼走一个。看得出来都很有事业心，就是工作方向不太一样。" }] },
      { id: "group-home-D", requires: ["D"], date: "今天 · 放学后",
        bubbles: [{ who: "泡泡", text: "小满今天擦脚配合得像在领奖，小圆全程站在旁边，围巾一点没歪。两位都很有仪式感。" }] },
      { id: "group-home-E", requires: ["E"], date: "今天 · 放学后",
        bubbles: [{ who: "柯柯", text: "豆包把玩具袜子藏进了窝，露在外面的那一截，是它最后的倔强。藏好了，但没完全藏好。" }] },
      { id: "group-home-F", requires: ["F"], date: "今天 · 放学后",
        bubbles: [{ who: "远方", text: "国王今天主动看了我一眼。挺隆重。" }] },
      { id: "group-home-G", requires: ["G"], date: "今天 · 放学后",
        bubbles: [{ who: "壮壮", text: "给饼干和奶酪摸摸，一只先挤过来，另一只假装路过了三次。路过也可以预约，不用这么客气。" }] }
    ],
    privateChats: {
      "泡泡": [
        { id: "private-phone", requires: [], bubbles: [
          { who: "泡泡", text: "我刚找了半天手机，才发现正拿它给你发消息。" },
          { who: "me", text: "建议把这条消息留作找到手机的证明。" }
        ] },
        { id: "private-home-D", requires: ["D"], date: "今天 · 放学后", bubbles: [
          { who: "泡泡", text: "小满已经擦好脚了，小圆正盯着我把毛巾叠整齐。" },
          { who: "me", text: "今天的小监督员都很认真。" }
        ] }
      ],
      "铃铛": [
        { id: "private-noodles", requires: [], bubbles: [
          { who: "铃铛", text: "刚才煮面把计时器按成了闹钟。" },
          { who: "me", text: "面还好吗？" },
          { who: "铃铛", text: "面已经不太需要我嚼了。" }
        ] },
        { id: "private-home-A", requires: ["A"], date: "今天 · 放学后", bubbles: [
          { who: "铃铛", text: "刚想拍馒头、糯米、麻薯排排坐，照片里最后只剩一团白。" },
          { who: "me", text: "拍摄模式建议选择：全景。" }
        ] }
      ],
      "柯柯": [
        { id: "private-weather", requires: [], bubbles: [
          { who: "柯柯", text: "天气预报说局部有雨。准备出门才知道，局部是我这里。" },
          { who: "me", text: "预报很精准，范围略小。" }
        ] },
        { id: "private-home-E", requires: ["E"], date: "今天 · 放学后", bubbles: [
          { who: "柯柯", text: "豆包叼着那只玩具袜子睡着了，今天暂时休战。" },
          { who: "me", text: "那袜子也算下班了。" }
        ] }
      ]
    },
    comments: {
      "泡泡": [
        { id: "comment-save", requires: [], who: "柯柯", text: "收藏了，等我的手学会。" },
        { id: "comment-home-D", requires: ["D"], who: "泡泡", text: "今日补一句：小圆很配合试围巾，小满在旁边一直保持微笑，仿佛也想领一条。" }
      ],
      "柯柯": [
        { id: "comment-search", requires: [], who: "壮壮", text: "找东西的时候，东西一般都在你找过的地方。非常有用的经验分享。" },
        { id: "comment-home-E", requires: ["E"], who: "柯柯", text: "今日补一句：现在给豆包准备了玩具袜子，正式申请原版袜子退休。" }
      ],
      "雪姐": [
        { id: "comment-bookmark", requires: [], who: "落落", text: "我买书时也很认真，认真到先把书签挑了半小时。" },
        { id: "comment-home-C", requires: ["C"], who: "雪姐", text: "今日补一句：聪聪负责安静陪读，笨笨负责提醒大家休息。提醒方式依旧是找袜子。" }
      ],
      "铃铛": [
        { id: "comment-happiness", requires: [], who: "壮壮", text: "今天的快乐看起来不需要充电。" },
        { id: "comment-home-A", requires: ["A"], who: "铃铛", text: "今日补一句：馒头、糯米、麻薯已经占好位置了。今天先不打牌，先给大家摸摸。" }
      ],
      "壮壮": [
        { id: "comment-wind", requires: [], who: "泡泡", text: "照片里的风都比我今天的步数努力。" },
        { id: "comment-home-G", requires: ["G"], who: "壮壮", text: "今日补一句：饼干和奶酪今天的摸摸额度都没用完，装作不在乎的那位也没有例外。" },
        { id: "comment-home-B", requires: ["B"], who: "落落", text: "今日补一句：布丁和奶盖明天还想出门。我还在给今天的步数做心理结算。" }
      ],
      "远方": [
        { id: "comment-weekend", requires: [], who: "铃铛", text: "周末计划：不安排计划。" },
        { id: "comment-home-F", requires: ["F"], who: "远方", text: "今日补一句：国王刚才翻了个身。今日运动记录更新完毕。" }
      ]
    }
  };

  function visible(entries, state) {
    if (!state || (state.phase !== "main" && state.phase !== "free")) return [];
    const locked = Array.isArray(state.locked) ? state.locked : [];
    const families = root.DATA.families.map(family => family.id);
    // 未声明权限的条目默认拒绝；空数组专用于不涉及宠物身份的普通日常。
    return (entries || []).filter(entry => Array.isArray(entry.requires) &&
      entry.requires.every(id => families.includes(id) && locked.includes(id)))
      .map((entry, index) => ({ entry, index,
        rank: entry.requires.reduce((rank, id) => Math.max(rank, locked.indexOf(id) + 1), 0) }))
      // 按实际解锁顺序追加回访，后来解锁的内容不插到此前已读回访上方。
      .sort((a, b) => a.rank - b.rank || a.index - b.index)
      .map(item => item.entry);
  }
  root.DaycareLife = Object.freeze({ data, visible });
})(typeof window !== "undefined" ? window : globalThis);
