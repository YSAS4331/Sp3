import { LibDB } from "https://cdn.jsdelivr.net/gh/YSAS4331/LibDB@main/libdb.min.js";

const DATABASE_NAME = "Sp3";

const db = new LibDB(DATABASE_NAME, "auto", {
  battle_records: {
    keyPath: "id",
    autoIncrement: true,
    indexes: [
      { name: "weapon", keyPath: "weapon" },
      { name: "stage", keyPath: "stage" },
      { name: "rule", keyPath: "rule" },
      { name: "result", keyPath: "result" },
      { name: "match", keyPath: "match" },
      { name: "weapon_stage", keyPath: ["weapon", "stage"] },
      { name: "weapon_rule", keyPath: ["weapon", "rule"] },
      { name: "stage_rule", keyPath: ["stage", "rule"] },
      { name: "weapon_stage_rule", keyPath: ["weapon", "stage", "rule"] }
    ]
  },
  settings: "key"
});

let readyPromise;

export async function init() {
  if (!readyPromise) {
    readyPromise = db.ready.then(async () => {
      setupAPIs();
      await convertRulesToEnglish();

      window.Sp3DBReady = true;
      window.dispatchEvent(new CustomEvent("sp3db-ready"));
      window.dispatchEvent(new CustomEvent("sp3settings-ready"));
      console.log("[Sp3DB] LibDB initialized");
    }).catch(error => {
      readyPromise = null;
      throw error;
    });
  }

  await readyPromise;
}

function setupAPIs() {
  const records = db.store("battle_records");
  const settings = db.store("settings");

  window.Sp3DB = {
    addRecord: record => records.add(record),
    getAllRecords: () => records.getAll(),
    getByIndex: (indexName, key) => records.index(indexName).getAll(key),
    getByMultiIndex: (indexName, keys) => records.index(indexName).getAll(keys),
    summarize,
    updateRecord,
    migrateWeaponNames,
    replaceAllRecords: async items => {
      await records.clear();
      if (items.length) await records.bulkAdd(items);
    }
  };

  window.SetDB = {
    get: async () => (await settings.get("settings"))?.value ?? null,
    set: async value => settings.put({ key: "settings", value }),
    clear: () => settings.clear(),
    setItem: (key, value) => settings.put({ key, value }),
    getItem: async key => (await settings.get(key))?.value ?? null,
    deleteItem: key => settings.delete(key)
  };
}

async function updateRecord(id, newData) {
  const records = db.store("battle_records");
  const record = await records.get(id);
  if (!record) return false;

  await records.put({ ...record, ...newData });
  return true;
}

function summarize(items) {
  if (!items.length) {
    return {
      count: 0,
      win: 0,
      lose: 0,
      winRate: 0,
      avgKills: 0,
      avgDeaths: 0,
      avgSpecial: 0
    };
  }

  const win = items.filter(item => item.result === "win").length;
  const lose = items.length - win;
  const average = key =>
    items.reduce((total, item) => total + Number(item[key] || 0), 0) / items.length;

  return {
    count: items.length,
    win,
    lose,
    winRate: win / items.length,
    avgKills: average("kills"),
    avgDeaths: average("deaths"),
    avgSpecial: average("special")
  };
}

async function convertRulesToEnglish() {
  const map = {
    "ナワバリ": "TurfWar",
    "ガチエリア": "SplatZones",
    "ガチヤグラ": "TowerControl",
    "ガチホコ": "Rainmaker",
    "ガチアサリ": "ClamBlitz"
  };

  const records = await db.store("battle_records").getAll();
  for (const record of records) {
    const rule = map[record.rule];
    if (rule) await updateRecord(record.id, { rule });
  }
}

export async function migrateWeaponNames() {
  const idsData = await db.store("settings").get("ids");
  const translateData = await db.store("settings").get("translate");
  const ids = idsData?.value?.data?.weapons;
  const translations = translateData?.value?.data?.ja?.weapons;

  if (!ids || !translations) {
    console.warn("[MIGRATE] Weapon dictionaries are not ready; skipped");
    return;
  }

  const reverse = {};
  for (const [category, weapons] of Object.entries(ids)) {
    for (const [weapon, definition] of Object.entries(weapons)) {
      for (const variant of definition.variants ?? []) {
        const name = translations[category]?.[weapon]?.[variant];
        if (name) reverse[name] = `${category}.${weapon}.${variant}`;
      }
    }
  }

  const records = await db.store("battle_records").getAll();
  let updated = 0;

  for (const record of records) {
    const internalId = reverse[record.weapon];
    if (!internalId) continue;
    await updateRecord(record.id, { weapon: internalId });
    updated++;
  }

  console.log(`[MIGRATE] Weapon ID migration completed (${updated} updated)`);
}
