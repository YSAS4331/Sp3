import { LibDB } from "https://cdn.jsdelivr.net/gh/YSAS4331/LibDB@main/libdb.min.js";

export const db = new LibDB("Sp3", "auto", {
  battle_records: {
    keyPath: "id",
    autoIncrement: true,
    indexes: [
      { name: "weapon", keyPath: "weapon" },
      { name: "stage", keyPath: "stage" },
      { name: "rule", keyPath: "rule" },
      { name: "result", keyPath: "result" },
      { name: "match", keyPath: "match" }
    ]
  },
  settings: "key"
});

window.db = db;

export async function init() {
  await db.ready;
  window.dispatchEvent(new CustomEvent("sp3-ready"));
  console.log("[Sp3] LibDB ready");
}

export function summarizeRecords(items) {
  if (!items.length) {
    return { count: 0, win: 0, lose: 0, winRate: 0, avgKills: 0, avgDeaths: 0, avgSpecial: 0 };
  }
  const win = items.filter(item => item.result === "win").length;
  const lose = items.length - win;
  const average = key => items.reduce((total, item) => total + Number(item[key] || 0), 0) / items.length;
  return { count: items.length, win, lose, winRate: win / items.length, avgKills: average("kills"), avgDeaths: average("deaths"), avgSpecial: average("special") };
}
