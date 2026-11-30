"use client";

import { useEffect, useRef, useState } from "react";

// 進捗表示：イラスト風の路線図（表示専用。判定ロジックは持たない）

type Station = { id: number; number: string; name: string };

type RouteBoardProps = {
  stations: Station[];
  currentStep: number; // 挑戦中のステージ（0始まり）
  isCleared: boolean; // 全ステージクリア済みか
  ready: boolean; // 保存済みの進捗の復元が終わったか
  feedback: { type: "error" | "success"; text: string } | null; // 不正解の演出に使う
  onReset: () => void;
};

// 路線図が「最後に表示した位置」。再読み込み後に走行を一度だけ見せ、繰り返さないために使う
const SHOWN_KEY = "railway-ctf-train-shown";

// 演出の時間（発車〜到着で約2.7秒）
const DOOR_MS = 450;
const RUN_MS = 1800;
const ARRIVE_MS = 500;
const ALERT_MS = 1200;
const CONFETTI_MS = 3200;

type Phase = "idle" | "closing" | "running" | "arriving";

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

// 両開きのドア（開くと扉が左右の戸袋へ寄る）
function TrainDoor({ x }: { x: number }) {
  return (
    <g>
      <rect className="il-tdoor-frame" x={x} y="15" width="16" height="30" rx="3" />
      <rect className="il-tdoor-leaf il-tdoor-l" x={x} y="15" width="8" height="30" rx="2" />
      <rect className="il-tdoor-leaf il-tdoor-r" x={x + 8} y="15" width="8" height="30" rx="2" />
    </g>
  );
}

function Wheel({ cx }: { cx: number }) {
  return (
    <g className="il-wheel">
      <circle cx={cx} cy="49" r="6" />
      <path d={`M${cx - 4} 49 H${cx + 4} M${cx} 45 V53`} />
    </g>
  );
}

// 横から見た電車（車体・窓・ドア・車輪）。右向き
function Train() {
  return (
    <svg className="il-train-svg" viewBox="0 0 160 56" aria-hidden="true">
      <g className="il-tbody">
        <path className="il-panto" d="M60 10 L70 2 L80 10" />
        <path className="il-body" d="M10 10 H124 Q150 10 155 34 V42 Q155 47 150 47 H10 Q5 47 5 42 V15 Q5 10 10 10 Z" />
        <rect className="il-stripe" x="6.5" y="34" width="147" height="6" />
        <rect className="il-twindow" x="14" y="17" width="18" height="12" rx="3" />
        <TrainDoor x={38} />
        <rect className="il-twindow" x="60" y="17" width="18" height="12" rx="3" />
        <rect className="il-twindow" x="84" y="17" width="18" height="12" rx="3" />
        <TrainDoor x={108} />
        <path className="il-twindow" d="M130 17 H138 Q146 18 149 29 H130 Z" />
        <circle className="il-lamp" cx="149" cy="38" r="3.5" />
      </g>
      <Wheel cx={24} />
      <Wheel cx={42} />
      <Wheel cx={118} />
      <Wheel cx={136} />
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

// 紙吹雪（位置・色・速さは固定の計算で散らす）
const CONFETTI_COLORS = ["#e5484d", "#f5b82e", "#2fb36b", "#4f8fe0", "#b062e0", "#ff8c1a"];
const CONFETTI = Array.from({ length: 28 }, (_, i) => ({
  x0: ((i * 37) % 60) - 30,
  x: ((i * 53) % 160) - 80,
  r: ((i * 97) % 720) - 360,
  delay: (i % 7) * 0.08,
  dur: 1.4 + ((i * 13) % 9) / 10,
  color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
  round: i % 3 === 0,
}));

function readShown(): { pos: number; done: number } | null {
  try {
    const v = JSON.parse(sessionStorage.getItem(SHOWN_KEY) || "null");
    return v && Number.isInteger(v.pos) && Number.isInteger(v.done) ? v : null;
  } catch {
    return null;
  }
}

export default function RouteBoard({ stations, currentStep, isCleared, ready, feedback, onReset }: RouteBoardProps) {
  const n = stations.length;
  const goalIndex = n - 1;
  // 目標：電車がいるべき駅と、チェックを付ける駅の数（今の進捗から計算）
  const target = isCleared ? goalIndex : currentStep;
  const doneCount = isCleared ? n : currentStep;
  const colCenter = (i: number) => `${((i + 0.5) / n) * 100}%`;
  const cols = { gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` };

  // 表示中の状態（演出のため、進捗より少し遅れて追いかける）
  const [pos, setPos] = useState<number | null>(null);
  const [checks, setChecks] = useState(0);
  const [popFrom, setPopFrom] = useState(n); // この番号以降のチェックは「ポン」と出す
  const [phase, setPhase] = useState<Phase>("idle");
  const [confetti, setConfetti] = useState(false);
  const [alert, setAlert] = useState(false);

  const shownRef = useRef<{ pos: number; done: number } | null>(null);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const later = (ms: number, fn: () => void) => timers.current.push(setTimeout(fn, ms));

  // 進捗が変わったら：前の駅 → 次の駅 の走行を一度だけ演出する
  useEffect(() => {
    if (!ready) return;
    timers.current.forEach(clearTimeout);
    timers.current = [];

    const from = shownRef.current ?? readShown() ?? { pos: target, done: doneCount };
    const to = { pos: target, done: doneCount };
    shownRef.current = to;
    sessionStorage.setItem(SHOWN_KEY, JSON.stringify(to)); // 先に記録：途中で再読み込みしても繰り返さない

    const place = () => {
      setPos(to.pos);
      setChecks(to.done);
      setPhase("idle");
    };
    const forward = to.pos >= from.pos && to.done >= from.done;
    const changed = to.pos !== from.pos || to.done !== from.done;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (!forward || !changed || reduce) {
      setPopFrom(reduce && forward && changed ? from.done : n);
      place();
      return;
    }

    const arrive = () => {
      setPhase("arriving"); // ドアが開く
      setPopFrom(from.done);
      setChecks(to.done);
      if (to.done === n && from.done < n) {
        setConfetti(true);
        later(CONFETTI_MS, () => setConfetti(false));
      }
      later(ARRIVE_MS, () => setPhase("idle"));
    };

    setPos(from.pos);
    setChecks(from.done);
    if (to.pos > from.pos) {
      setPhase("closing"); // ドアが閉まる
      later(DOOR_MS, () => {
        setPhase("running"); // 加速 → 減速して次の駅へ
        setPos(to.pos);
      });
      later(DOOR_MS + RUN_MS, arrive);
    } else {
      arrive(); // 終着駅に停車したまま全問クリア
    }
  }, [ready, target, doneCount, n]);

  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  // 不正解：電車が震えて赤ランプが点滅
  useEffect(() => {
    if (feedback?.type !== "error") return;
    setAlert(false);
    const raf = requestAnimationFrame(() => setAlert(true));
    const t = setTimeout(() => setAlert(false), ALERT_MS);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(t);
    };
  }, [feedback]);

  const shownPos = pos ?? target;
  const arrived = isCleared && checks === n;
  const statusText = arrived ? "到着" : `第${stations[shownPos].id}駅`;
  const doorsClosed = phase === "closing" || phase === "running";

  return (
    <section className="il" aria-label="進捗">
      {/* 背景：空・雲・街並み・地面 */}
      <Cloud className="il-cloud-1" />
      <Cloud className="il-cloud-2" />
      <Cloud className="il-cloud-3" />
      <svg className="il-city" viewBox="0 0 1200 70" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
        <path d="M0 70 V48 Q0 44 4 44 H60 V30 Q60 26 64 26 H110 Q114 26 114 30 V40 H170 V18 Q170 14 174 14 H210 Q214 14 214 18 V44 H290 V34 Q290 30 294 30 H360 V22 Q360 18 364 18 H400 Q404 18 404 22 V46 H470 V12 Q470 8 474 8 H506 Q510 8 510 12 V38 H590 V28 Q590 24 594 24 H650 V44 H720 V20 Q720 16 724 16 H764 Q768 16 768 20 V36 H840 V26 Q840 22 844 22 H900 V46 H960 V14 Q960 10 964 10 H1000 Q1004 10 1004 14 V40 H1070 V30 Q1070 26 1074 26 H1130 V42 H1200 V70 Z" />
      </svg>
      <div className="il-ground" aria-hidden="true" />

      {/* 左上：現在の駅の札 ／ 右上：最初から */}
      <div className={`il-tag${arrived ? " il-tag-arrived" : ""}`} aria-live="polite">
        {statusText}
      </div>
      <button type="button" className="il-reset" onClick={onReset}>
        最初から
      </button>

      {/* 駅舎 */}
      <div className="il-row il-houses" style={cols}>
        {stations.map((s, i) => {
          const isGoal = i === goalIndex;
          const done = i < checks;
          const state = done ? "done" : i === shownPos ? "current" : "todo";
          return (
            <div key={s.id} className={`il-col il-${state}${isGoal ? " il-goal" : ""}`}>
              <div className="il-house">
                {isGoal && (
                  <span className="il-mark" aria-hidden="true">
                    ▼
                  </span>
                )}
                {isGoal ? <TerminalHouse /> : <StationHouse />}
                {done && (
                  <svg className={`il-check${i >= popFrom ? " il-pop" : ""}`} viewBox="0 0 24 24" aria-hidden="true">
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

      {/* 電車（停車中は揺れ、正解するとドアを閉めて次の駅へ走る） */}
      <div
        className={[
          "il-train",
          pos === null ? "il-hidden" : "",
          `il-${phase}`,
          doorsClosed ? "il-doors-closed" : "",
          alert ? "il-alert" : "",
        ].join(" ")}
        style={{ left: colCenter(shownPos) }}
        aria-hidden="true"
      >
        {phase === "running" && (
          <div className="il-wind">
            <span />
            <span />
            <span />
          </div>
        )}
        <div className="il-train-shake">
          <Train />
        </div>
      </div>

      {/* 全問クリア：終着駅で紙吹雪 */}
      {confetti && (
        <div className="il-confetti" style={{ left: colCenter(goalIndex) }} aria-hidden="true">
          {CONFETTI.map((c, i) => (
            <span
              key={i}
              className={c.round ? "il-round" : ""}
              style={
                {
                  "--x0": `${c.x0}px`,
                  "--x": `${c.x}px`,
                  "--r": `${c.r}deg`,
                  background: c.color,
                  animationDelay: `${c.delay}s`,
                  animationDuration: `${c.dur}s`,
                } as React.CSSProperties
              }
            />
          ))}
        </div>
      )}

      {/* 駅名の看板 */}
      <div className="il-row il-signs" style={cols} aria-hidden="true">
        {stations.map((s, i) => {
          const state = i < checks ? "done" : i === shownPos ? "current" : "todo";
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
