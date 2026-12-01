import { summarizeRecords } from "/Sp3/db.js";

export function init() {
  if (!window.db) {
    console.error("LibDB が初期化されていません");
    return;
  }

  // 内部値 → 表示名
  const MATCH_LABELS = {
    x: "Xマッチ",
    regular: "レギュラーマッチ",
    "anarchy-c": "バンカラマッチ（チャレンジ）",
    "anarchy-o": "バンカラマッチ（オープン）",
    event: "イベントマッチ",
    private: "プライベートマッチ",
  };

  /* ============================================================
     一覧モード（マッチ一覧）
  ============================================================ */
  async function renderMatchList() {
    // ★ match が無い古いデータは除外
    const records = (await window.db.store("battle_records").getAll())
      .filter(r => r && typeof r === "object" && r.match);

    const list = document.getElementById("matchList");

    if (!records.length) {
      list.innerHTML = `<p>まだ記録がありません。</p>`;
      return;
    }

    const groups = {};
    for (const r of records) {
      if (!MATCH_LABELS[r.match]) continue; // 表示対象外は無視
      if (!groups[r.match]) groups[r.match] = [];
      groups[r.match].push(r);
    }

    Object.keys(groups).forEach(matchKey => {
      const summary = summarizeRecords(groups[matchKey]);
      const matchLabel = MATCH_LABELS[matchKey];

      const card = document.createElement("div");
      card.className = "common-card";

      card.innerHTML = `
        <div class="common-name">
          <i data-lucide="swords"></i>
          <a href="./?match=${encodeURIComponent(matchKey)}">${matchLabel}</a>
        </div>

        <div class="common-stats">
          <div>試合数: ${summary.count}</div>
          <div>勝ち: ${summary.win} / 負け: ${summary.lose}</div>
          <div>勝率: ${(summary.winRate * 100).toFixed(1)}%</div>
          <div>平均キル: ${summary.avgKills.toFixed(2)}</div>
          <div>平均デス: ${summary.avgDeaths.toFixed(2)}</div>
          <div>平均スペ: ${summary.avgSpecial.toFixed(2)}</div>
        </div>

        <div class="winrate-bar">
          <div class="winrate-fill" style="width: ${(summary.winRate * 100)}%"></div>
        </div>
      `;

      list.appendChild(card);
    });

    import("https://esm.sh/lucide").then(({ createIcons, icons }) => {
      createIcons({ icons });
    });
  }

  /* ============================================================
     詳細モード（マッチ詳細）
  ============================================================ */
  async function renderMatchDetail(matchKey) {
    const container = document.querySelector(".container");
    container.innerHTML = "";

    // ★ matchKey が無い（古いデータ or URL直打ち）
    if (!matchKey || !MATCH_LABELS[matchKey]) {
      container.innerHTML = `
        <h2 class="section-title">
          <i data-lucide="swords"></i>
          不明なマッチ
        </h2>
        <p>このマッチは表示対象外です。</p>
        <a class="btn-primary" href="./">
          <i data-lucide="arrow-left"></i>
          戻る
        </a>
      `;
      return;
    }

    const matchLabel = MATCH_LABELS[matchKey];

    // ★ match が無い古いデータは除外
    const records = (await window.db.store("battle_records").index("match").getAll(matchKey))
      .filter(r => r && typeof r === "object");

    if (!records.length) {
      container.innerHTML = `
        <h2 class="section-title">
          <i data-lucide="swords"></i>
          ${matchLabel}
        </h2>
        <p>このマッチの記録はありません。</p>
        <a class="btn-primary" href="./">
          <i data-lucide="arrow-left"></i>
          戻る
        </a>
      `;
      return;
    }

    const summary = summarizeRecords(records);

    const html = [];

    /* -----------------------------
       全体サマリー（必ず表示）
    ----------------------------- */
    html.push(`
      <h2 class="section-title">
        <i data-lucide="swords"></i>
        ${matchLabel} のサマリー
      </h2>

      <a class="btn-primary" href="./">
        <i data-lucide="arrow-left"></i>
        マッチ一覧に戻る
      </a>

      <div class="common-card" style="margin-top:20px;">
        <div class="common-name">
          <i data-lucide="bar-chart-3"></i>
          ${matchLabel} 全体
        </div>

        <div class="common-stats">
          <div>試合数: ${summary.count}</div>
          <div>勝ち: ${summary.win} / 負け: ${summary.lose}</div>
          <div>勝率: ${(summary.winRate * 100).toFixed(1)}%</div>
          <div>平均キル: ${summary.avgKills.toFixed(2)}</div>
          <div>平均デス: ${summary.avgDeaths.toFixed(2)}</div>
          <div>平均スペ: ${summary.avgSpecial.toFixed(2)}</div>
        </div>

        <div class="winrate-bar">
          <div class="winrate-fill" style="width: ${(summary.winRate * 100)}%"></div>
        </div>
      </div>
    `);

    /* -----------------------------
       ステージ別（stage は必ずある）
    ----------------------------- */
    const stageGroups = {};
    for (const r of records) {
      if (!stageGroups[r.stage]) stageGroups[r.stage] = [];
      stageGroups[r.stage].push(r);
    }

    html.push(`
      <h3 class="section-title" style="margin-top:30px;">
        <i data-lucide="map"></i>
        ステージ別サマリー
      </h3>
    `);

    Object.keys(stageGroups).forEach(stage => {
      const s = summarizeRecords(stageGroups[stage]);

      html.push(`
        <div class="common-card">
          <div class="common-name">
            <i data-lucide="map"></i>
            ${stage}
          </div>

          <div class="common-stats">
            <div>試合数: ${s.count}</div>
            <div>勝ち: ${s.win} / 負け: ${s.lose}</div>
            <div>勝率: ${(s.winRate * 100).toFixed(1)}%</div>
            <div>平均キル: ${s.avgKills.toFixed(2)}</div>
            <div>平均デス: ${s.avgDeaths.toFixed(2)}</div>
            <div>平均スペ: ${s.avgSpecial.toFixed(2)}</div>
          </div>

          <div class="winrate-bar">
            <div class="winrate-fill" style="width: ${(s.winRate * 100)}%"></div>
          </div>
        </div>
      `);
    });

    /* -----------------------------
       武器別（weapon も必ずある）
    ----------------------------- */
    const weaponGroups = {};
    for (const r of records) {
      if (!weaponGroups[r.weapon]) weaponGroups[r.weapon] = [];
      weaponGroups[r.weapon].push(r);
    }

    html.push(`
      <h3 class="section-title" style="margin-top:30px;">
        <i data-lucide="sword"></i>
        武器別サマリー
      </h3>
    `);

    Object.keys(weaponGroups).forEach(weapon => {
      const s = summarizeRecords(weaponGroups[weapon]);

      html.push(`
        <div class="common-card">
          <div class="common-name">
            <i data-lucide="sword"></i>
            ${weapon}
          </div>

          <div class="common-stats">
            <div>試合数: ${s.count}</div>
            <div>勝ち: ${s.win} / 負け: ${s.lose}</div>
            <div>勝率: ${(s.winRate * 100).toFixed(1)}%</div>
            <div>平均キル: ${s.avgKills.toFixed(2)}</div>
            <div>平均デス: ${s.avgDeaths.toFixed(2)}</div>
            <div>平均スペ: ${s.avgSpecial.toFixed(2)}</div>
          </div>

          <div class="winrate-bar">
            <div class="winrate-fill" style="width: ${(s.winRate * 100)}%"></div>
          </div>
        </div>
      `);
    });
    
    const ruleGroups = {};
    for (const r of records) {
      if (!ruleGroups[r.rule]) ruleGroups[r.rule] = [];
      ruleGroups[r.rule].push(r);
    }
    
    html.push(`
      <h3 class="section-title" style="margin-top: 30px">
        <i data-lucide="list"></i>
        ルール別サマリー
      </h3>
    `);
    
    Object.keys(ruleGroups).forEach(rule => {
      const s = summarizeRecords(ruleGroups[rule]);

      html.push(`
        <div class="common-card">
          <div class="common-name">
            <i data-lucide="list"></i>
            ${rule}
          </div>

          <div class="common-stats">
            <div>試合数: ${s.count}</div>
            <div>勝ち: ${s.win} / 負け: ${s.lose}</div>
            <div>勝率: ${(s.winRate * 100).toFixed(1)}%</div>
            <div>平均キル: ${s.avgKills.toFixed(2)}</div>
            <div>平均デス: ${s.avgDeaths.toFixed(2)}</div>
            <div>平均スペ: ${s.avgSpecial.toFixed(2)}</div>
          </div>

          <div class="winrate-bar">
            <div class="winrate-fill" style="width: ${(s.winRate * 100)}%"></div>
          </div>
        </div>
      `);
    });

    container.innerHTML = html.join("");

    import("https://esm.sh/lucide").then(({ createIcons, icons }) => {
      createIcons({ icons });
    });
  }

  /* ============================================================
     init 本体の処理
  ============================================================ */
  const params = new URLSearchParams(location.search);
  const matchParam = params.get("match");

  if (matchParam) {
    renderMatchDetail(matchParam);
  } else {
    renderMatchList();
  }
}
