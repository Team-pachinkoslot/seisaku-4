"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import dynamic from "next/dynamic";
import RouteBoard from "@/components/RouteBoard";

const TerminalView = dynamic(() => import("@/components/TerminalView"), {
  ssr: false,
});

const TOKEN_KEY = "railway-ctf-token";
const USER_KEY = "railway-ctf-user";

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
    answer: "ghost_rider",
    type: "input",
  },
  {
    id: 3,
    number: "03",
    name: "データ中継",
    title: "隠しキーの発見",
    description: "第3駅の認証キーが攻撃者に隠されました。station3 フォルダ内にある「隠しファイル」を見つけ出し、書かれているキーを入力してください。",
    hint: "「ls -la station3」で先頭にドット(.)がついた隠しファイルを探し、cat で中身を見よう。",
    answer: "RELAY-99",
    type: "input",
  },
  {
    id: 4,
    number: "04",
    name: "中央制御",
    title: "権限ロックの修復",
    description: "station4/lock.txt が読み取り禁止に改ざんされています。アクセス権限を変更して読めるようにし、中の解除コードを入力してください。",
    hint: "「chmod 644 station4/lock.txt」で権限を直してから、「cat station4/lock.txt」を実行しよう。",
    answer: "CTRL-777",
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
  // 認証ステート
  const [token, setToken] = useState<string>("");
  const [username, setUsername] = useState<string>("");
  const [authMode, setAuthMode] = useState<"login" | "register">("register");
  const [formUser, setFormUser] = useState("");
  const [formPass, setFormPass] = useState("");
  const [authError, setAuthError] = useState("");
  const [authLoading, setAuthLoading] = useState(false);
  const [terminalKey, setTerminalKey] = useState(0);

  // ゲーム進捗ステート
  const [currentStep, setCurrentStep] = useState(0);
  const [isCleared, setIsCleared] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [inputValue, setInputValue] = useState("");
  const [feedback, setFeedback] = useState<{ type: "error" | "success"; text: string } | null>(null);
  const [showHint, setShowHint] = useState(false);
  const wsRef = useRef<WebSocket | null>(null);

  const handleWsReady = useCallback((ws: WebSocket | null) => {
    wsRef.current = ws;
  }, []);

  const currentStation = STATIONS[currentStep] || STATIONS[0];

  // リロード時のログイン状態復元
  useEffect(() => {
    const savedToken = localStorage.getItem(TOKEN_KEY);
    const savedUser = localStorage.getItem(USER_KEY);
    if (savedToken && savedUser) {
      setToken(savedToken);
      try {
        const parsed = JSON.parse(savedUser);
        setUsername(parsed.username || "");
        if (Number.isInteger(parsed.current_station)) {
          setCurrentStep(Math.min(parsed.current_station, STATIONS.length - 1));
        }
        setIsCleared(Boolean(parsed.is_cleared));
        setElapsedSeconds(parsed.elapsed_seconds || 0);
      } catch {}
    }
  }, []);

  // 経過時間タイマー
  useEffect(() => {
    if (!token || isCleared) return;
    const timer = setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, [token, isCleared]);

  // バックエンド（SQLite）へ進捗を保存
  const saveProgress = async (step: number, cleared: boolean, sec: number, activeToken = token) => {
    if (!activeToken) return;
    try {
      await fetch("/api/progress", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${activeToken}`,
        },
        body: JSON.stringify({
          current_station: step,
          is_cleared: cleared,
          elapsed_seconds: sec,
        }),
      });
      localStorage.setItem(
        USER_KEY,
        JSON.stringify({ username, current_station: step, is_cleared: cleared, elapsed_seconds: sec })
      );
    } catch {}
  };

  // 新規登録 / ログイン処理
  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError("");
    setAuthLoading(true);
    try {
      const endpoint = authMode === "register" ? "/api/register" : "/api/login";
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: formUser.trim(), password: formPass }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAuthError(data.error || "認証に失敗しました");
        setAuthLoading(false);
        return;
      }

      const nextStep = Math.min(data.user.current_station || 0, STATIONS.length - 1);
      const nextCleared = Boolean(data.user.is_cleared);
      const nextSec = data.user.elapsed_seconds || 0;

      setToken(data.token);
      setUsername(data.user.username);
      setCurrentStep(nextStep);
      setIsCleared(nextCleared);
      setElapsedSeconds(nextSec);
      setFormPass("");
      setFeedback(null);

      localStorage.setItem(TOKEN_KEY, data.token);
      localStorage.setItem(
        USER_KEY,
        JSON.stringify({
          username: data.user.username,
          current_station: nextStep,
          is_cleared: nextCleared,
          elapsed_seconds: nextSec,
        })
      );
    } catch {
      setAuthError("サーバーに接続できません（8081番ポートを確認）");
    } finally {
      setAuthLoading(false);
    }
  };

  // ログアウト（途中保存状態のまま切断）
  const handleLogout = async () => {
    await saveProgress(currentStep, isCleared, elapsedSeconds);
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
    setToken("");
    setUsername("");
    setCurrentStep(0);
    setIsCleared(false);
    setElapsedSeconds(0);
    setFeedback(null);
  };

  // 最初からやり直す（DBと専用コンテナをリセット）
  const handleReset = async () => {
    if (!token) return;
    try {
      await fetch("/api/reset", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      });
      setCurrentStep(0);
      setIsCleared(false);
      setElapsedSeconds(0);
      setInputValue("");
      setFeedback({ type: "success", text: "✔ 進捗と専用Linux環境を初期状態にリセットしました。" });
      setTerminalKey((prev) => prev + 1);
      localStorage.setItem(
        USER_KEY,
        JSON.stringify({ username, current_station: 0, is_cleared: false, elapsed_seconds: 0 })
      );
      // コンテナ再接続のため一度トークンを再セット
      const currentToken = token;
      setToken("");
      setTimeout(() => setToken(currentToken), 100);
    } catch {
      setFeedback({ type: "error", text: "✖ リセットに失敗しました。" });
    }
  };

  const handleInputSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) {
      setFeedback({ type: "error", text: "✖ 先に上の枠からログインまたは新規登録してください。" });
      return;
    }
    if (inputValue.trim() === currentStation.answer) {
      const nextStep = currentStep + 1;
      setFeedback({ type: "success", text: "✔ 認証成功！出発信号機・進行（青）。進捗を保存しました。" });
      setInputValue("");
      setShowHint(false);
      saveProgress(nextStep, false, elapsedSeconds);
      setTimeout(() => {
        setFeedback(null);
        setCurrentStep(nextStep);
      }, 900);
    } else {
      setFeedback({ type: "error", text: "✖ コードが一致しません。右のターミナルでもう一度確認してください。" });
    }
  };

  const handleCheckStation5 = () => {
    if (!token) {
      setFeedback({ type: "error", text: "✖ 先にログインしてください。" });
      return;
    }
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: "check_station5" }));
    } else {
      setFeedback({ type: "error", text: "サーバーと接続されていません。" });
    }
  };

  const handleStation5Result = (cleared: boolean) => {
    if (cleared) {
      setFeedback({ type: "success", text: "✔ 全区間安全確認完了！終着ターミナルへ到着します。" });
      saveProgress(4, true, elapsedSeconds);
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
      <RouteBoard stations={STATIONS} currentStep={currentStep} isCleared={isCleared} />

      {/* 下段：左＝認証＆問題と答え ／ 右＝ターミナル */}
      <div className="app-bottom">
        <section className="panel mission">
          {/* 左パネル上部：コンパクトなユーザーログイン・ステータス枠 */}
          <div className="auth-box">
            {!token ? (
              <>
                <div className="auth-tabs">
                  <div className="auth-tab-group">
                    <button
                      type="button"
                      onClick={() => { setAuthMode("register"); setAuthError(""); }}
                      className={`auth-tab ${authMode === "register" ? "active" : ""}`}
                    >
                      新規登録
                    </button>
                    <button
                      type="button"
                      onClick={() => { setAuthMode("login"); setAuthError(""); }}
                      className={`auth-tab ${authMode === "login" ? "active" : ""}`}
                    >
                      ログイン
                    </button>
                  </div>
                  <span style={{ fontSize: "11px", color: "var(--text-sub)" }}>
                    {authMode === "register" ? "専用環境を作成" : "続きから再開"}
                  </span>
                </div>

                <form onSubmit={handleAuthSubmit} className="auth-form">
                  <input
                    type="text"
                    required
                    value={formUser}
                    onChange={(e) => setFormUser(e.target.value)}
                    placeholder="ユーザー名"
                    className="auth-input"
                  />
                  <input
                    type="password"
                    required
                    value={formPass}
                    onChange={(e) => setFormPass(e.target.value)}
                    placeholder="パスワード"
                    className="auth-input"
                  />
                  <button type="submit" disabled={authLoading} className="auth-btn">
                    {authLoading ? "接続中..." : authMode === "register" ? "登録して開始" : "ログイン"}
                  </button>
                </form>
                {authError && <p className="auth-error">✖ {authError}</p>}
              </>
            ) : (
                <div className="auth-actions">
                <button
                  type="button"
                  className="auth-sub-btn save"
                  onClick={() => saveProgress(currentStep, isCleared, elapsedSeconds, "✓ 進捗を保存しました")}
  >
                  保存
                </button>
                <button type="button" className="auth-sub-btn" onClick={handleReset}>
                  最初から
                </button>
                <button type="button" className="auth-sub-btn danger" onClick={handleLogout}>
                  ログアウト
                </button>
                </div>
            )}
          </div>
          {/* 既存のミッション表示エリア */}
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
            key={terminalKey}
            token={token}
            onWsReady={handleWsReady}
            onStation5Result={handleStation5Result}
          />
        </section>
      </div>
    </main>
  );
}