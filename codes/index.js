const $ = s => document.getElementById(s);
let UIs = {};
let formInitialized = false;

// ★ 初期ステージ options を保存する
let initialStageOptions = [];

const map = {
  "regular": "regular",
  "anarchy-o": "bankara_open",
  "anarchy-c": "bankara_challenge",
  "x": "x",
  "event": "event"
};
const RuleMap = {
  "TURF_WAR": "TurfWar",
  "AREA": "SplatZones",
  "LOFT": "TowerControl",
  "GOAL": "Rainmaker",
  "CLAM": "ClamBlitz"
};

export function init() {
  const db = window.Sp3DB;
  if (!db) {
    console.warn("[Index.js] Sp3DB がまだ初期化されていません");
    return;
  }

  setupForm();

  import("https://esm.sh/lucide").then(({ createIcons, icons }) => {
    createIcons({ icons });
  });
}

// ===============================
// 翻訳データの取得（sessionStorageキャッシュ付き）
// ===============================
async function loadTranslations() {
  const commonStorage = window.spaRouter?.commonStorage;
  const cached = commonStorage?.get("sp3:translate");
  if (cached) return cached;

  // 初期ロードとのタイミングが前後した場合は IndexedDB のキャッシュを参照
  try {
    const stored = await window.SetDB?.getItem("translate");
    const data = stored?.data ?? null;
    if (data) commonStorage?.set("sp3:translate", data);
    return data;
  } catch (error) {
    console.error("[Index.js] 翻訳データの取得に失敗しました", error);
    return null;
  }
}

function getWeaponNames(weapons) {
  if (!weapons || typeof weapons !== "object" || Array.isArray(weapons)) return [];

  return Object.values(weapons).flatMap(category =>
    Object.values(category ?? {}).flatMap(variants =>
      Object.values(variants ?? {}).filter(name => typeof name === "string")
    )
  );
}

// セレクトボックスへの反映
function populateSelect(element, items) {
  if (!element || !Array.isArray(items)) return;
  const fragment = document.createDocumentFragment();
  items.forEach((item, index) => {
    const opt = document.createElement("option");
    opt.value = index;
    opt.textContent = item;
    fragment.appendChild(opt);
  });
  element.innerHTML = "";
  element.appendChild(fragment);
}

// ===============================
// スケジュール取得（キャッシュ付き）
// ===============================
async function getStagesData() {
  const db = window.SetDB;
  const cache = await db.getItem("cache_stages");

  if (cache && Date.now() < cache.cache_end) {
    return cache.content;
  }

  const res = await fetch("https://spla3.yuu26.com/api/schedule");
  const json = await res.json();

  const result = json.result;
  const cache_end = new Date(result.regular[0].end_time).getTime();

  await db.setItem("cache_stages", {
    content: result,
    cache_end
  });

  return result;
}

// ===============================
// ★ 初期 options を基準に並べ替える関数
// ===============================
function reorderStageOptionsFromInitial(stageSelect, stageNames) {
  // 初期 options をクローンして使う
  const options = initialStageOptions.map(opt => opt.cloneNode(true));

  const matched = [];
  const others = [];

  options.forEach(opt => {
    if (stageNames.includes(opt.textContent)) {
      matched.push(opt);
    } else {
      others.push(opt);
    }
  });

  // 並べ替え
  stageSelect.innerHTML = "";
  [...matched, ...others].forEach(opt => stageSelect.appendChild(opt));

  // 先頭を選択
  if (matched.length > 0) {
    stageSelect.value = matched[0].value;
  }
}

// ===============================
// ルール更新（match変更時）
// ===============================
async function updateUI() {
  const content = await getStagesData();
  const match = UIs.match.value;

  const key = map[match] ?? match;
  const data = content[key]?.[0];
  if (!data) return;

  // ルール更新
  if (data.rule) {
    UIs.rule.value = RuleMap[data.rule.key];
  } else {
    UIs.rule.value = "";
  }

  // ★ 初期 options を基準にステージ並び替え
  if (data.stages && Array.isArray(data.stages)) {
    const stageNames = data.stages.map(s => s.name);
    reorderStageOptionsFromInitial(UIs.stage, stageNames);
  }
}

// ===============================
// フォーム初期化
// ===============================
async function setupForm() {
  if (formInitialized) return;
  formInitialized = true;

  const form = $('battleForm');
  if (!form) return;

  if (Object.keys(UIs).length === 0) {
    UIs = {
      kills: $('kills'),
      deaths: $('deaths'),
      special: $('special'),
      weapon: $('weapon'),
      stage: $('stage'),
      match: $('match'),
      rule: $('rule'),
      result: $('result'),
      note: $('memo-text')
    };
  }

  // 翻訳データのロードと反映
  const trans = await loadTranslations();
  if (trans?.ja?.weapons) {
    populateSelect(UIs.weapon, getWeaponNames(trans.ja.weapons));
  }

  // translate.json に stages は存在しないため、武器とは別データとして扱う。
  initialStageOptions = Array.from(UIs.stage.options).map(opt => opt.cloneNode(true));

  async function formReset() {
    form.reset();

    const data = window.SetDB;
    if (!data) return;

    const { default: setting } = await data.get();
    if (!setting) return;

    if (setting.weapon) {
      UIs.weapon.value = setting.weapon;
    }

    if (setting.match) {
      UIs.match.value = setting.match;
    }

    try {
      await updateUI();
    } catch (e) {
      console.error(e.message);
    }
  }

  await formReset();

  UIs.match.addEventListener("change", async () => {
    await updateUI();
  });

  form.addEventListener("submit", async (e) => {
    e.preventDefault();

    const db = window.Sp3DB;
    if (!db) {
      alert("DB がまだ初期化されていません");
      return;
    }

    const record = {
      kills: Number(UIs.kills.value),
      deaths: Number(UIs.deaths.value),
      special: Number(UIs.special.value),
      weapon: UIs.weapon.value,
      stage: UIs.stage.value,
      match: UIs.match.value,
      rule: UIs.rule.value,
      result: UIs.result.value,
      note: UIs.note.value,
      timestamp: Date.now()
    };

    try {
      await db.addRecord(record);
      alert("保存しました！");
      await formReset();
    } catch (err) {
      console.error(err);
      alert("保存に失敗しました");
    }
  });
}
