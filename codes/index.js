const $ = s => document.getElementById(s);
let UIs = {};
let formInitialized = false;
let initialStageOptions = [];
let lifecycle = 0;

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

export async function init() {
  const currentLifecycle = ++lifecycle;

  if (!window.db) {
    console.warn("[Index.js] LibDB が初期化されていません");
    return;
  }

  await window.db.ready;

  // load.js 側の JSON 読み込み完了を待つ。
  // 先に完了していた場合は commonStorage のキャッシュをそのまま使う。
  const commonStorage = window.spaRouter?.commonStorage;
  if (!commonStorage?.has("sp3:translate")) {
    await new Promise(resolve => {
      window.addEventListener("sp3-data-ready", resolve, { once: true });
    });
  }

  await setupForm(currentLifecycle);

  import("https://esm.sh/lucide").then(({ createIcons, icons }) => {
    createIcons({ icons });
  });
}

async function loadTranslations() {
  const commonStorage = window.spaRouter?.commonStorage;
  const cached = commonStorage?.get("sp3:translate");
  if (cached) return cached;

  try {
    const stored = await window.db.store("settings").get("translate");
    const data = stored?.value?.data ?? null;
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
    Object.values(category ?? {}).flatMap(weapon =>
      Object.values(weapon ?? {}).filter(name => typeof name === "string")
    )
  );
}

function populateSelect(element, items) {
  if (!element || !Array.isArray(items)) return;

  const fragment = document.createDocumentFragment();
  items.forEach(item => {
    const opt = document.createElement("option");
    opt.value = item;
    opt.textContent = item;
    fragment.appendChild(opt);
  });

  element.replaceChildren(fragment);
}

async function getStagesData() {
  const settings = window.db.store("settings");
  const cache = (await settings.get("cache_stages"))?.value;

  if (cache && Date.now() < cache.cache_end) {
    return cache.content;
  }

  const res = await fetch("https://spla3.yuu26.com/api/schedule");
  if (!res.ok) throw new Error(`ステージ情報の取得に失敗しました (Status: ${res.status})`);

  const json = await res.json();
  const result = json.result;
  const cache_end = new Date(result.regular[0].end_time).getTime();

  await settings.put({ key: "cache_stages", value: { content: result, cache_end } });
  return result;
}

function getStageNames(schedule) {
  const entries = Object.values(schedule ?? {}).flat();
  return [...new Set(entries.flatMap(entry =>
    (entry?.stages ?? []).map(stage => stage.name).filter(name => typeof name === "string")
  ))];
}

function reorderStageOptionsFromInitial(stageSelect, stageNames) {
  const options = initialStageOptions.map(opt => opt.cloneNode(true));
  const matched = [];
  const others = [];

  options.forEach(opt => {
    if (stageNames.includes(opt.textContent)) matched.push(opt);
    else others.push(opt);
  });

  stageSelect.replaceChildren(...matched, ...others);
  if (matched.length > 0) stageSelect.value = matched[0].value;
}

async function updateUI() {
  const content = await getStagesData();
  const match = UIs.match.value;
  const key = map[match] ?? match;
  const data = content[key]?.[0];
  if (!data) return;

  if (data.rule) UIs.rule.value = RuleMap[data.rule.key] ?? "";
  else UIs.rule.value = "";

  if (data.stages && Array.isArray(data.stages)) {
    const stageNames = data.stages.map(stage => stage.name);
    reorderStageOptionsFromInitial(UIs.stage, stageNames);
  }
}

async function setupForm(currentLifecycle) {
  if (formInitialized) return;

  const form = $("battleForm");
  if (!form) return;

  UIs = {
    kills: $("kills"),
    deaths: $("deaths"),
    special: $("special"),
    weapon: $("weapon"),
    stage: $("stage"),
    match: $("match"),
    rule: $("rule"),
    result: $("result"),
    note: $("memo-text")
  };

  const trans = await loadTranslations();
  if (currentLifecycle !== lifecycle || !form.isConnected) return;

  const weaponNames = getWeaponNames(trans?.ja?.weapons);
  populateSelect(UIs.weapon, weaponNames);

  try {
    const schedule = await getStagesData();
    populateSelect(UIs.stage, getStageNames(schedule));
  } catch (error) {
    console.error("[Index.js] ステージ情報の取得に失敗しました", error);
  }

  if (currentLifecycle !== lifecycle || !form.isConnected) return;

  initialStageOptions = Array.from(UIs.stage.options).map(opt => opt.cloneNode(true));

  async function formReset() {
    form.reset();

    const setting = (await window.db.store("settings").get("preferences"))?.value?.default;
    if (setting?.weapon) UIs.weapon.value = setting.weapon;
    if (setting?.match) UIs.match.value = setting.match;

    try {
      await updateUI();
    } catch (error) {
      console.error("[Index.js] スケジュールの反映に失敗しました", error);
    }
  }

  await formReset();

  UIs.match.addEventListener("change", updateUI);
  form.addEventListener("submit", async event => {
    event.preventDefault();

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
      await window.db.store("battle_records").add(record);
      alert("保存しました！");
      await formReset();
    } catch (error) {
      console.error(error);
      alert("保存に失敗しました");
    }
  });

  if (currentLifecycle === lifecycle && form.isConnected) {
    formInitialized = true;
  }
}

export function unmount() {
  // SPA 遷移で古い DOM が破棄されたら、次回 init() を許可する。
  lifecycle++;
  formInitialized = false;
  initialStageOptions = [];
  UIs = {};
}
