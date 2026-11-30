"use client";

// 進捗表示：駅の電光掲示板風の路線図（表示専用。判定ロジックは持たない）

type Station = { id: number; number: string; name: string };

type RouteBoardProps = {
  stations: Station[];
  currentStep: number; // 挑戦中のステージ（0始まり）
  isCleared: boolean; // 全ステージクリア済みか
  elapsed: string;
  onReset: () => void;
};

// ドット絵の電車（右向き）。X がLEDの点灯ドット
const TRAIN_BITMAP = [
  "XXXXXXXXXXXXXX....",
  "XXXXXXXXXXXXXXXX..",
  "X..X..X..X..X..XX.",
  "X..X..X..X..X..XXX",
  "XXXXXXXXXXXXXXXXXX",
  "XXXXXXXXXXXXXXXXXX",
  ".XX..XX....XX..XX.",
];

function TrainIcon() {
  const w = TRAIN_BITMAP[0].length;
  const h = TRAIN_BITMAP.length;
  return (
    <svg className="rb-train-svg" viewBox={`0 0 ${w} ${h}`} aria-hidden="true">
      {TRAIN_BITMAP.flatMap((row, y) =>
        row.split("").map((c, x) =>
          c === "X" ? <rect key={`${x}-${y}`} x={x + 0.1} y={y + 0.1} width={0.8} height={0.8} /> : null
        )
      )}
    </svg>
  );
}

export default function RouteBoard({ stations, currentStep, isCleared, elapsed, onReset }: RouteBoardProps) {
  const n = stations.length;
  const goalIndex = n - 1;
  // 電車の位置：挑戦中の駅。全クリア時はゴール駅
  const trainIndex = isCleared ? goalIndex : currentStep;
  const colCenter = (i: number) => `${((i + 0.5) / n) * 100}%`;
  const statusText = isCleared ? "到着" : `STAGE ${currentStep + 1}`;

  return (
    <section className="rb" aria-label="進捗">
      <div className="rb-dots" aria-hidden="true" />

      <div className="rb-head">
        <div className="rb-status" aria-live="polite">
          {statusText}
        </div>
        <div className="rb-info">
          <span className="rb-line">サイバー防衛線</span>
          <span className="rb-dest">{stations[goalIndex].name} 行</span>
        </div>
        <div className="rb-tools">
          <span className="rb-time" title="経過時間">
            {elapsed}
          </span>
          <button type="button" className="rb-reset" onClick={onReset}>
            最初から
          </button>
        </div>
      </div>

      <div className="rb-route" style={{ gridTemplateColumns: `repeat(${n}, 1fr)` }}>
        {/* 路線（駅の中心から中心まで） */}
        <div className="rb-rail" style={{ left: colCenter(0), right: `${(0.5 / n) * 100}%` }} aria-hidden="true">
          <div
            className="rb-rail-done"
            style={{ width: n > 1 ? `${(trainIndex / (n - 1)) * 100}%` : "0%" }}
          />
        </div>

        {/* 電車（現在の駅の上。位置が変わると横に移動する） */}
        <div className="rb-train" style={{ left: colCenter(trainIndex) }} aria-hidden="true">
          <TrainIcon />
        </div>

        {stations.map((s, i) => {
          const isGoal = i === goalIndex;
          const state = isCleared || i < currentStep ? "done" : i === currentStep ? "current" : "todo";
          return (
            <div key={s.id} className={`rb-st rb-${state}${isGoal ? " rb-goal" : ""}`}>
              <div className="rb-mark" aria-hidden="true">
                {isGoal ? "▼" : ""}
              </div>
              <div className="rb-box">
                <span className="rb-box-in" />
              </div>
              <div className="rb-label">
                <span className="rb-num">{s.number}</span>
                {s.name}
              </div>
              <span className="rb-sr">
                {state === "done" ? "クリア済み" : state === "current" ? "現在地" : "未クリア"}
                {isGoal ? "（ゴール）" : ""}
              </span>
            </div>
          );
        })}
      </div>
    </section>
  );
}
