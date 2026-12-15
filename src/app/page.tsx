"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import dynamic from "next/dynamic";
import RouteBoard from "@/components/RouteBoard";

const TerminalView = dynamic(() => import("@/components/TerminalView"), {
  ssr: false,
});

// 全5駅のミッション＆JR駅データ
const STATIONS = [
  {
    id: 1,
    number: "01",
    name: "始発中央",
    title: "発車ロックの解除",
    description: "発車制御システムがロックされています。station1 フォルダ内の passcode.txt を確認し、下の入力欄にコードを入れて確認ボタンを押してください。",
    hint: "ターミナルで「cd station1」→「cat passcode.txt」を実行するとコードが表示されます。",
    needsInput: true,
    buttonText: "✔ 解除コードを確認する",
  },
  {
    id: 2,
    number: "02",
    name: "通信ゲート",
    title: "不正アクセスの特定",
    description: "不正アクセスを検知しました！station2/access.log を調査し、ERROR になっている行の「ユーザー名」を入力して確認ボタンを押してください。",
    hint: "「grep ERROR station2/access.log」と打つと、エラーになった1行だけを抜き出せます。",
    needsInput: true,
    buttonText: "✔ 特定結果を確認する",
  },
  {
    id: 3,
    number: "03",
    name: "データ中継",
    title: "隠しキーの発見",
    description: "第3駅の認証キーが攻撃者に隠されました。station3 フォルダ内にある「隠しファイル」を見つけ出し、書かれているキーを入力して確認ボタンを押してください。",
    hint: "「ls -la station3」で先頭にドット(.)がついた隠しファイルを探し、cat で中身を見よう。",
    needsInput: true,
    buttonText: "✔ 認証キーを確認する",
  },
  {
    id: 4,
    number: "04",
    name: "中央制御",
    title: "権限ロックの修復",
    description: "station4/lock.txt が読み取り禁止に改ざんされています。アクセス権限を変更して読めるようにし、中の解除コードを入力して確認ボタンを押してください。",
    hint: "「chmod 644 station4/lock.txt」で権限を直してから、「cat station4/lock.txt」を実行しよう。",
    needsInput: true,
    buttonText: "✔ 権限修復とコードを確認する",
  },
  {
    id: 5,
    number: "05",
    name: "終着ターミナル",
    title: "制御システムの正常化",
    description: "まもなく終着駅です！station5/status.txt が DANGER に書き換えられています。これを SAFE に書き換えて確認ボタンを押してください。",
    hint: "「echo SAFE > station5/status.txt」を実行してから、下の確認ボタンを押そう。",
    needsInput: false,
    buttonText: "✔ システム正常化を確認（終着駅へ到着）",
  },
];

function createRandomGuestId() {
  return `g_${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36).slice(-4)}`;
}

function getApiUrl(path: string) {
  const wsUrl = process.env.NEXT_PUBLIC_WS_URL;
  if (!wsUrl) return path;
  const httpBase = wsUrl.replace(/^wss:/, "https:").replace(/^ws:/, "http:");
  return `${httpBase}${path}`;
}

export default function Home() {
  // ブラウザごとの自動ゲストID
  const [guestId, setGuestId] = useState<string>("");
  const [terminalKey, setTerminalKey] = useState(0);

  // ゲーム進捗ステート
  const [currentStep, setCurrentStep] = useState(0);
  const [isCleared, setIsCleared] = useState(false);
  const [inputValue, setInputValue] = useState("");
  const [checking, setChecking] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "error" | "success"; text: string } | null>(null);
  const [showHint, setShowHint] = useState(false);
  const wsRef = useRef<WebSocket | null>(null);

  const handleWsReady = useCallback((ws: WebSocket | null) => {
    wsRef.current = ws;
  }, []);

  const currentStation = STATIONS[currentStep] || STATIONS[0];

  // 初回マウント時にゲストIDを自動発行して即接続
  useEffect(() => {
    setGuestId(createRandomGuestId());
  }, []);

  // 最初からやり直す（コンテナと進行状況をリセット）
  const handleReset = async () => {
    if (!guestId) return;
    try {
      await fetch(getApiUrl("/api/reset"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ guestId }),
      });
      setCurrentStep(0);
      setIsCleared(false);
      setInputValue("");
      setShowHint(false);
      setFeedback({ type: "success", text: "✔ 演習環境を初期状態にリセットしました。" });
      setGuestId(createRandomGuestId());
      setTerminalKey((prev) => prev + 1);
      setTimeout(() => setFeedback(null), 2000);
    } catch {
      setFeedback({ type: "error", text: "✖ リセットに失敗しました。" });
    }
  };

  // 全駅共通：確認ボタン押下時のサーバー検証＆ファイル自動移動
  const handleVerifyStation = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!guestId || checking) return;

    setChecking(true);
    setFeedback(null);

    try {
      const res = await fetch(getApiUrl("/api/verify"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          guestId,
          stationId: currentStation.id,
          answer: inputValue.trim(),
        }),
      });
      const data = await res.json();

      if (!res.ok) {
        setFeedback({ type: "error", text: `✖ ${data.error || "確認中にエラーが発生しました"}` });
        setChecking(false);
        return;
      }

      if (data.cleared) {
        const isLast = currentStep >= STATIONS.length - 1;
        setInputValue("");
        setShowHint(false);

        if (isLast) {
          setFeedback({
            type: "success",
            text: "✔ 全区間安全確認完了！終着ターミナルへ到着します。",
          });
          setTimeout(() => {
            setIsCleared(true);
            setChecking(false);
          }, 900);
        } else {
          const nextStep = currentStep + 1;
          setFeedback({
            type: "success",
            text: "✔ 正解！出発信号機・進行（青）。次の駅へ進みます！",
          });
          setTimeout(() => {
            setFeedback(null);
            setCurrentStep(nextStep);
            setChecking(false);
          }, 1000);
        }
      } else {
        setFeedback({
          type: "error",
          text: `✖ ${data.message || "条件を満たしていません。右のターミナルでもう一度確認してください。"}`,
        });
        setChecking(false);
      }
    } catch {
      setFeedback({ type: "error", text: "✖ サーバーとの通信に失敗しました。" });
      setChecking(false);
    }
  };

  return (
    <main className="app">
      {/* 上段：進捗（電光掲示板風の路線図） */}
      <RouteBoard stations={STATIONS} currentStep={currentStep} isCleared={isCleared} />

      {/* 下段：左＝問題と答え ／ 右＝ターミナル */}
      <div className="app-bottom">
        <section className="panel mission">
          {/* ミッションヘッダー */}
          <div className="mission-head">
            <span className="badge">
              {isCleared ? "✔ 全駅クリア" : `現在の停車駅：${currentStation.number} ${currentStation.name}`}
            </span>
            <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
              {!isCleared && (
                <button type="button" onClick={() => setShowHint(!showHint)} className="link-btn">
                  {showHint ? "ヒントを閉じる" : "💡 ヒントを見る"}
                </button>
              )}
              <button type="button" onClick={handleReset} className="auth-sub-btn">
                最初から
              </button>
            </div>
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

          {/* 全駅共通：確認フォーム＆ボタン */}
          {!isCleared && (
            <div className="answer">
              <form onSubmit={handleVerifyStation}>
                {currentStation.needsInput ? (
                  <>
                    <label className="answer-label" htmlFor="answer-input">
                      答え（解除コード・特定した文字）を入力して確認：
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
                      <button type="submit" disabled={checking} className="btn">
                        {checking ? "確認中..." : currentStation.buttonText}
                      </button>
                    </div>
                  </>
                ) : (
                  <div>
                    <p className="answer-label">右のターミナルで作業を完了したら、下のボタンを押してください：</p>
                    <button type="submit" disabled={checking} className="btn btn-wide">
                      {checking ? "確認中..." : currentStation.buttonText}
                    </button>
                  </div>
                )}
              </form>

              {feedback && <div className={`feedback feedback-${feedback.type}`}>{feedback.text}</div>}
            </div>
          )}
        </section>

        <section className="terminal-area">
          <TerminalView
            key={terminalKey}
            guestId={guestId}
            onWsReady={handleWsReady}
          />
        </section>
      </div>
    </main>
  );
}