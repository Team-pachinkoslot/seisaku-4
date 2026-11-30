"use client";

import { useEffect, useState } from "react";

// 進捗表示：駅ホームの案内板＋電光掲示板風の路線図（表示専用。判定ロジックは持たない）

type Station = { id: number; number: string; name: string };

type RouteBoardProps = {
  stations: Station[];
  currentStep: number; // 挑戦中のステージ（0始まり）
  isCleared: boolean; // 全ステージクリア済みか
  elapsed: string;
  onReset: () => void;
};

// 横向きの電車（右向き・先頭が斜め）
function TrainIcon() {
  return (
    <svg className="rb-train-svg" viewBox="0 0 60 20" aria-hidden="true">
      <polygon points="0,0 44,0 60,20 0,20" />
    </svg>
  );
}

export default function RouteBoard({ stations, currentStep, isCleared, elapsed, onReset }: RouteBoardProps) {
  const n = stations.length;
  const goalIndex = n - 1;
  // 電車の位置：挑戦中の駅。全クリア時は終着駅
  const trainIndex = isCleared ? goalIndex : currentStep;
  const colCenter = (i: number) => `${((i + 0.5) / n) * 100}%`;
  const statusText = isCleared ? "到着" : `第${stations[currentStep].id}駅`;

  // 再読み込み直後の復元では電車を滑らせず、その後の進行だけアニメーションさせる
  const [animate, setAnimate] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setAnimate(true), 300);
    return () => clearTimeout(t);
  }, []);

  return (
    <section className="rb" aria-label="進捗">
      {/* 1. 案内板（灰色の帯） */}
      <div className="rb-sign">
        <div className="rb-sign-line">
          <div className="rb-sign-ja">
            サイバー防衛線<span className="rb-sign-sub">（本線）</span>
          </div>
          <div className="rb-sign-en">Cyber Defense Line</div>
        </div>
        <div className="rb-sign-color" aria-hidden="true">
          JY
        </div>
        <div className="rb-sign-dest">
          <div className="rb-sign-ja">中央制御・終着ターミナル方面</div>
          <div className="rb-sign-en">for Central Control &amp; Final Terminal</div>
        </div>
        <div className="rb-tools">
          <span className="rb-time" title="経過時間">
            <span className="rb-time-label">経過時間</span>
            {elapsed}
          </span>
          <button type="button" className="rb-reset" onClick={onReset}>
            最初から
          </button>
        </div>
      </div>

      {/* 2. 電光掲示板（黒い枠） */}
      <div className="rb-led">
        <div className="rb-status" aria-live="polite">
          {statusText}
        </div>

        <div className={`rb-route${animate ? " rb-animate" : ""}`} style={{ gridTemplateColumns: `repeat(${n}, 1fr)` }}>
          {/* 路線（左＝始発、右＝終着） */}
          <div className="rb-rail" style={{ left: colCenter(0), right: `${(0.5 / n) * 100}%` }} aria-hidden="true" />

          {/* 電車（現在の駅の上。正解すると右へ移動） */}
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
                <div className="rb-box" />
                <div className="rb-label">{s.name}</div>
                <span className="rb-sr">
                  {state === "done" ? "クリア済み" : state === "current" ? "現在地" : "未クリア"}
                  {isGoal ? "（終着）" : ""}
                </span>
              </div>
            );
          })}
        </div>

        <div className="rb-dots" aria-hidden="true" />
      </div>
    </section>
  );
}
