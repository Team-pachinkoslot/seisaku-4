"use client";

import { useEffect, useState } from "react";

// 進捗表示：イラスト風の路線図（表示専用。判定ロジックは持たない）

type Station = { id: number; number: string; name: string };

type RouteBoardProps = {
  stations: Station[];
  currentStep: number; // 挑戦中のステージ（0始まり）
  isCleared: boolean; // 全ステージクリア済みか
  onReset: () => void;
};

// 小さな駅舎（屋根・壁・窓・ドア・ホーム）
function StationHouse() {
  return (
    <svg className="il-house-svg" viewBox="0 0 100 80" aria-hidden="true">
      <rect className="il-platform" x="3" y="64" width="94" height="13" rx="4" />
      <rect className="il-wall" x="17" y="33" width="66" height="33" rx="4" />
      <rect className="il-window" x="23" y="41" width="14" height="12" rx="3" />
      <rect className="il-window" x="63" y="41" width="14" height="12" rx="3" />
      <rect className="il-door" x="42" y="45" width="16" height="21" rx="3" />
      <path className="il-roof" d="M8 36 L50 10 L92 36 Z" />
      <circle className="il-clock" cx="50" cy="26" r="5" />
    </svg>
  );
}

// 終着ターミナル（大きな駅舎・赤い屋根）
function TerminalHouse() {
  return (
    <svg className="il-house-svg" viewBox="0 0 140 100" aria-hidden="true">
      <rect className="il-platform" x="3" y="84" width="134" height="13" rx="4" />
      <rect className="il-wall" x="14" y="42" width="112" height="44" rx="5" />
      <rect className="il-window" x="22" y="52" width="16" height="14" rx="3" />
      <rect className="il-window" x="44" y="52" width="16" height="14" rx="3" />
      <rect className="il-window" x="80" y="52" width="16" height="14" rx="3" />
      <rect className="il-window" x="102" y="52" width="16" height="14" rx="3" />
      <rect className="il-door" x="62" y="58" width="16" height="28" rx="3" />
      <path className="il-roof il-roof-red" d="M6 46 L70 12 L134 46 Z" />
      <rect className="il-clock-board" x="56" y="24" width="28" height="14" rx="4" />
      <circle className="il-clock" cx="70" cy="31" r="4.5" />
    </svg>
  );
}

// 横から見た電車（車体・窓・ドア・車輪）。右向き
function Train() {
  return (
    <svg className="il-train-svg" viewBox="0 0 160 56" aria-hidden="true">
      <path className="il-panto" d="M60 10 L70 2 L80 10" />
      <path className="il-body" d="M10 10 H124 Q150 10 155 34 V42 Q155 47 150 47 H10 Q5 47 5 42 V15 Q5 10 10 10 Z" />
      <rect className="il-stripe" x="5" y="34" width="150" height="6" />
      <rect className="il-twindow" x="14" y="17" width="18" height="12" rx="3" />
      <rect className="il-tdoor" x="38" y="15" width="16" height="30" rx="3" />
      <rect className="il-twindow" x="60" y="17" width="18" height="12" rx="3" />
      <rect className="il-twindow" x="84" y="17" width="18" height="12" rx="3" />
      <rect className="il-tdoor" x="108" y="15" width="16" height="30" rx="3" />
      <path className="il-twindow" d="M130 17 H138 Q146 18 149 29 H130 Z" />
      <circle className="il-wheel" cx="24" cy="49" r="6" />
      <circle className="il-wheel" cx="42" cy="49" r="6" />
      <circle className="il-wheel" cx="118" cy="49" r="6" />
      <circle className="il-wheel" cx="136" cy="49" r="6" />
    </svg>
  );
}

function Cloud({ className }: { className: string }) {
  return (
    <svg className={`il-cloud ${className}`} viewBox="0 0 120 50" aria-hidden="true">
      <path d="M22 44 Q4 44 6 32 Q8 20 24 22 Q28 6 48 8 Q64 0 76 14 Q96 8 102 24 Q118 26 114 38 Q112 44 100 44 Z" />
    </svg>
  );
}

export default function RouteBoard({ stations, currentStep, isCleared, onReset }: RouteBoardProps) {
  const n = stations.length;
  const goalIndex = n - 1;
  // 電車の位置：挑戦中の駅。全クリア時は終着駅
  const trainIndex = isCleared ? goalIndex : currentStep;
  const colCenter = (i: number) => `${((i + 0.5) / n) * 100}%`;
  const statusText = isCleared ? "到着" : `第${stations[currentStep].id}駅`;
  const cols = { gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` };

  // 再読み込み直後の復元では電車を走らせず、その後の進行だけアニメーションさせる
  const [animate, setAnimate] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setAnimate(true), 300);
    return () => clearTimeout(t);
  }, []);

  return (
    <section className={`il${animate ? " il-animate" : ""}`} aria-label="進捗">
      {/* 背景：空・雲・街並み・地面 */}
      <Cloud className="il-cloud-1" />
      <Cloud className="il-cloud-2" />
      <Cloud className="il-cloud-3" />
      <svg className="il-city" viewBox="0 0 1200 70" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
        <path d="M0 70 V48 Q0 44 4 44 H60 V30 Q60 26 64 26 H110 Q114 26 114 30 V40 H170 V18 Q170 14 174 14 H210 Q214 14 214 18 V44 H290 V34 Q290 30 294 30 H360 V22 Q360 18 364 18 H400 Q404 18 404 22 V46 H470 V12 Q470 8 474 8 H506 Q510 8 510 12 V38 H590 V28 Q590 24 594 24 H650 V44 H720 V20 Q720 16 724 16 H764 Q768 16 768 20 V36 H840 V26 Q840 22 844 22 H900 V46 H960 V14 Q960 10 964 10 H1000 Q1004 10 1004 14 V40 H1070 V30 Q1070 26 1074 26 H1130 V42 H1200 V70 Z" />
      </svg>
      <div className="il-ground" aria-hidden="true" />

      {/* 左上：現在の駅の札 ／ 右上：最初から */}
      <div className="il-tag" aria-live="polite">
        {statusText}
      </div>
      <button type="button" className="il-reset" onClick={onReset}>
        最初から
      </button>

      {/* 駅舎 */}
      <div className="il-row il-houses" style={cols}>
        {stations.map((s, i) => {
          const isGoal = i === goalIndex;
          const state = isCleared || i < currentStep ? "done" : i === currentStep ? "current" : "todo";
          return (
            <div key={s.id} className={`il-col il-${state}${isGoal ? " il-goal" : ""}`}>
              <div className="il-house">
                {isGoal && (
                  <span className="il-mark" aria-hidden="true">
                    ▼
                  </span>
                )}
                {isGoal ? <TerminalHouse /> : <StationHouse />}
                {state === "done" && (
                  <svg className="il-check" viewBox="0 0 24 24" aria-hidden="true">
                    <circle cx="12" cy="12" r="10.5" />
                    <path d="M7 12.5 L10.5 16 L17 8.5" />
                  </svg>
                )}
              </div>
              <span className="il-sr">
                {s.name}：{state === "done" ? "クリア済み" : state === "current" ? "現在地" : "未クリア"}
                {isGoal ? "（終着）" : ""}
              </span>
            </div>
          );
        })}
      </div>

      {/* 線路（左＝始発、右＝終着） */}
      <div className="il-track" aria-hidden="true" />

      {/* 電車（現在の駅に停車。正解すると右へ走る） */}
      <div className="il-train" style={{ left: colCenter(trainIndex) }} aria-hidden="true">
        <Train />
      </div>

      {/* 駅名の看板 */}
      <div className="il-row il-signs" style={cols} aria-hidden="true">
        {stations.map((s, i) => {
          const state = isCleared || i < currentStep ? "done" : i === currentStep ? "current" : "todo";
          return (
            <div key={s.id} className="il-col">
              <span className={`il-sign il-sign-${state}${i === goalIndex ? " il-sign-goal" : ""}`}>{s.name}</span>
            </div>
          );
        })}
      </div>
    </section>
  );
}
