"use client";

import { useState, useRef, useEffect } from "react";
import dynamic from "next/dynamic";
import RouteBoard from "@/components/RouteBoard";

const TerminalView = dynamic(() => import("@/components/TerminalView"), {
  ssr: false,
});

// 再読み込みしても進捗表示を保つため、既存のクリア状況をそのまま保存する
const PROGRESS_KEY = "railway-ctf-progress";

// 全5駅のミッション＆JR駅データ
const STATIONS = [
  {
    id: 1,
    number: "01",
    name: "始発中央",
    title: "発車ロックの解除",
    description: "発車制御システムがロックされています。station1 フォルダ内の passcode.txt を確認し、下の入力欄に解除コードを送信してください。",
    hint: "ターミナルで「cd station1」→「cat passcode.txt」を実行するとコードが表示されます。",
    answer: "TRAIN-01",
    type: "input",
  },
  {
    id: 2,
    number: "02",
    name: "通信ゲート",
    title: "不正アクセスの特定",
    description: "不正アクセスを検知しました！station2/access.log を調査し、ERROR になっている行の「ユーザー名」を特定して報告してください。",
    hint: "「grep ERROR station2/access.log」と打つと、エラーになった1行だけを抜き出せます。",
    answer: "hacker99",
    type: "input",
  },
  {
    id: 3,
    number: "03",
    name: "データ中継",
    title: "隠しキーの発見",
    description: "第3駅の認証キーが攻撃者に隠されました。station3 フォルダ内にある「隠しファイル」を見つけ出し、書かれているキーを入力してください。",
    hint: "「ls -la station3」で先頭にドット(.)がついた隠しファイルを探し、cat で中身を見よう。",
    answer: "SECRET-777",
    type: "input",
  },
  {
    id: 4,
    number: "04",
    name: "中央制御",
    title: "権限ロックの修復",
    description: "station4/lock.txt が読み取り禁止に改ざんされています。アクセス権限を変更して読めるようにし、中の解除コードを入力してください。",
    hint: "「chmod 644 station4/lock.txt」で権限を直してから、「cat station4/lock.txt」を実行しよう。",
    answer: "SAFE-404",
    type: "input",
  },
  {
    id: 5,
    number: "05",
    name: "終着ターミナル",
    title: "制御システムの正常化",
    description: "まもなく終着駅です！station5/status.txt が DANGER に書き換えられています。これを SAFE に書き換えて確認ボタンを押してください。",
    hint: "「echo SAFE > station5/status.txt」を実行してから、下の「システム正常化を確認」ボタンを押そう。",
    answer: "",
    type: "command",
  },
];

export default function Home() {
  const [currentStep, setCurrentStep] = useState(0);
  const [isCleared, setIsCleared] = useState(false);
  const [inputValue, setInputValue] = useState("");
  const [feedback, setFeedback] = useState<{ type: "error" | "success"; text: string } | null>(null);
  const [showHint, setShowHint] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const wsRef = useRef<WebSocket | null>(null);

  const [restored, setRestored] = useState(false);

  const currentStation = STATIONS[currentStep];

  // 保存済みのクリア状況を復元
  useEffect(() => {
    try {
      const saved = JSON.parse(sessionStorage.getItem(PROGRESS_KEY) || "null");
      if (saved && Number.isInteger(saved.currentStep) && saved.currentStep >= 0 && saved.currentStep < STATIONS.length) {
        setCurrentStep(saved.currentStep);
        setIsCleared(saved.isCleared === true);
      }
    } catch {
      // 保存データが壊れている場合は最初から
    }
    setRestored(true);
  }, []);

  // クリア状況が変わったら保存
  useEffect(() => {
    if (!restored) return;
    sessionStorage.setItem(PROGRESS_KEY, JSON.stringify({ currentStep, isCleared }));
  }, [restored, currentStep, isCleared]);

  const handleReset = () => {
    sessionStorage.removeItem(PROGRESS_KEY);
    window.location.reload();
  };

  useEffect(() => {
    if (isCleared) return;
    const timer = setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, [isCleared]);

  const formatTime = (sec: number) => {
    const m = Math.floor(sec / 60).toString().padStart(2, "0");
    const s = (sec % 60).toString().padStart(2, "0");
    return `${m}:${s}`;
  };

  const handleInputSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (inputValue.trim() === currentStation.answer) {
      setFeedback({ type: "success", text: "✔ 認証成功！出発信号機・進行（青）。次の駅へ進行します。" });
      setInputValue("");
      setShowHint(false);
      setTimeout(() => {
        setFeedback(null);
        setCurrentStep((prev) => prev + 1);
      }, 900);
    } else {
      setFeedback({ type: "error", text: "✖ コードが一致しません。右のターミナルでもう一度確認してください。" });
    }
  };

  const handleCheckStation5 = () => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: "check_station5" }));
    } else {
      setFeedback({ type: "error", text: "サーバーと接続されていません。" });
    }
  };

  const handleStation5Result = (cleared: boolean) => {
    if (cleared) {
      setFeedback({ type: "success", text: "✔ 全区間安全確認完了！終着ターミナルへ到着します。" });
      setTimeout(() => {
        setIsCleared(true);
      }, 800);
    } else {
      setFeedback({ type: "error", text: "✖ まだ station5/status.txt が SAFE になっていません！" });
    }
  };

  return (
    <main className="app">
      {/* 上段：進捗（電光掲示板風の路線図） */}
      <RouteBoard
        stations={STATIONS}
        currentStep={currentStep}
        isCleared={isCleared}
        elapsed={formatTime(elapsedSeconds)}
        onReset={handleReset}
      />

      {/* 下段：左＝問題と答え ／ 右＝ターミナル */}
      <div className="app-bottom">
        <section className="panel mission">
          <div className="mission-head">
            <span className="badge">
              {isCleared ? "✔ 全駅クリア" : `現在の停車駅：${currentStation.number} ${currentStation.name}`}
            </span>
            {!isCleared && (
              <button type="button" onClick={() => setShowHint(!showHint)} className="link-btn">
                {showHint ? "ヒントを閉じる" : "💡 ヒントを見る"}
              </button>
            )}
          </div>

          <h2 className="mission-title">
            {isCleared ? "運行復旧完了" : `ミッション ${currentStation.id}：${currentStation.title}`}
          </h2>

          <p className="mission-desc">
            {isCleared
              ? "すべてのサイバー異常を解決し、終着駅まで安全に運行できました！"
              : currentStation.description}
          </p>

          {showHint && !isCleared && (
            <div className="hint">
              <strong>💡 ヒント：</strong> {currentStation.hint}
            </div>
          )}

          {/* クリア時の最終フラグ表示 */}
          {isCleared && (
            <div className="clear-box">
              <p>🎉 終着ターミナル駅へ無事到着しました！全区間のセキュリティ復旧完了！</p>
              <div className="flag">FLAG&#123;RAILWAY_SECURITY_MASTER_2026&#125;</div>
            </div>
          )}

          {/* 答えの入力欄 */}
          {!isCleared && (
            <div className="answer">
              {currentStation.type === "input" ? (
                <form onSubmit={handleInputSubmit}>
                  <label className="answer-label" htmlFor="answer-input">
                    答え（解除コード・特定した文字）を入力：
                  </label>
                  <div className="answer-row">
                    <input
                      id="answer-input"
                      type="text"
                      value={inputValue}
                      onChange={(e) => setInputValue(e.target.value)}
                      placeholder="ここに答えを入力..."
                      className="answer-input"
                      autoComplete="off"
                    />
                    <button type="submit" className="btn">
                      送信
                    </button>
                  </div>
                </form>
              ) : (
                <div>
                  <p className="answer-label">右のターミナルでファイルを書き換えたら、下のボタンを押してください：</p>
                  <button type="button" onClick={handleCheckStation5} className="btn btn-wide">
                    ✔ システム正常化を確認（終着駅へ到着）
                  </button>
                </div>
              )}

              {feedback && <div className={`feedback feedback-${feedback.type}`}>{feedback.text}</div>}
            </div>
          )}
        </section>

        <section className="terminal-area">
          <TerminalView
            onWsReady={(ws) => {
              wsRef.current = ws;
            }}
            onStation5Result={handleStation5Result}
          />
        </section>
      </div>
    </main>
  );
}
