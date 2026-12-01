export function init() {
  import("https://esm.sh/lucide").then(({ createIcons, icons }) => {
    createIcons({ icons });
  });

  const $ = id => document.getElementById(id);

  // setupFormの中で要素を取得するように変更（確実性を上げるため）
  let UIs = {};

  const form = $('defaultForm');
  if (!form) return;

  UIs = {
    weapon: $('weapon'),
    match: $('match')
  };

  // ============================
  // 翻訳データのロードとセレクトボックス反映
  // ============================
  async function setupWeaponList() {
    const commonStorage = window.spaRouter?.commonStorage;
    let trans = commonStorage?.get("sp3:translate");

    if (!trans) {
      try {
        const stored = await window.db.store("settings").get("translate");
        trans = stored?.value?.data ?? null;
        if (trans) commonStorage?.set("sp3:translate", trans);
      } catch (error) {
        console.error("翻訳データの取得失敗:", error);
        return;
      }
    }

    const weapons = trans?.ja?.weapons;
    if (!weapons || typeof weapons !== "object" || Array.isArray(weapons)) return;

    const currentVal = UIs.weapon.value;
    UIs.weapon.innerHTML = '<option value="">武器を選択...</option>';

    const names = Object.values(weapons).flatMap(category =>
      Object.values(category ?? {}).flatMap(variants =>
        Object.values(variants ?? {}).filter(name => typeof name === "string")
      )
    );

    const fragment = document.createDocumentFragment();
    names.forEach((name, index) => {
      const opt = document.createElement("option");
      opt.value = index;
      opt.textContent = name;
      fragment.appendChild(opt);
    });
    UIs.weapon.appendChild(fragment);

    if (currentVal) UIs.weapon.value = currentVal;
  }

  // ============================
  // 設定ロード関数
  // ============================
  async function loadSettings() {
    // 1. まずリストを作る（これがないとvalueをセットできない）
    await setupWeaponList();

    const saved = (await window.db.store("settings").get("preferences"))?.value?.default;
    if (!saved) return;

    // 2. DBの値を反映
    if (saved.weapon) {
      UIs.weapon.value = saved.weapon;
    }

    if (saved.match) {
      UIs.match.value = saved.match;
    }

    // 【重要】form.reset() は削除または順番を変更
    // savedの値を反映した後に reset() すると消えてしまうため
  }

  // ============================
  // DB ready を待つ
  // ============================
  window.db.ready.then(loadSettings);

  // ============================
  // 保存処理
  // ============================
  form.addEventListener("submit", async (e) => {
    e.preventDefault();

    const record = {
      default: {
        weapon: UIs.weapon.value || null,
        match: UIs.match.value || null,
        timestamp: Date.now()
      }
    };

    try {
      await window.db.store("settings").put({ key: "preferences", value: record });
      alert("設定を保存しました！");
      // 保存後に再ロードして表示を更新
      await loadSettings();
    } catch (err) {
      console.error(err);
      alert("保存に失敗しました");
    }
  });

  async function exportAll() {
    const data = {
      battle_records: await window.db.store("battle_records").getAll(),
      settings: await window.db.store("settings").getAll()
    };

    const blob = new Blob([JSON.stringify(data)], {
      type: "application/json"
    });

    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "sp3-backup.json";
    a.click();
    URL.revokeObjectURL(url);
  }

  async function importAll(json) {
    const records = window.db.store("battle_records");
    const settings = window.db.store("settings");
    await records.clear();
    await settings.clear();
    if (json.battle_records?.length) await records.bulkAdd(json.battle_records);
    if (json.settings?.length) await settings.bulkPut(json.settings);
  }

  function readJSON(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        try {
          resolve(JSON.parse(reader.result));
        } catch (error) {
          reject(error);
        }
      };
      reader.onerror = () => reject(reader.error);
      reader.readAsText(file);
    });
  }

  // ===============================
  // ボタンイベント
  // ===============================
  document.getElementById("data-export").addEventListener("click", async () => {
    await exportAll();
    alert("データをエクスポートしました");
  });
  
  document.getElementById("data-import").addEventListener("click", () => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "application/json";
  
    input.onchange = async e => {
      const file = e.target.files[0];
      if (!file) return;
  
      const json = await readJSON(file);
      await importAll(json);
  
      alert("データをインポートしました");
    };
  
    input.click();
  });
}
