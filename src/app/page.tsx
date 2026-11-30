"use client";

import { useState, useRef, useEffect } from "react";
import dynamic from "next/dynamic";

const TerminalView = dynamic(() => import("@/components/TerminalView"), {
  ssr: false,
});

// 全5駅のミッション＆ストーリーデータ
const STATIONS = [
  {
    id: 1,
    code: "ST-01",
    name: "始発中央駅",
    title: "発車ロックの解除",
    radioSender: "運転士（第1列車）",
    radioMessage: "指令室、こちら第1列車！出発信号が赤のままロックされていて発車できません！",
    description: "station1 フォルダ内のパスコードファイル（passcode.txt）を確認し、下の入力欄に解除コードを送信せよ。",
    hint: "ターミナルで「cd station1」→「cat passcode.txt」を実行するとコードが表示されます。",
    answer: "TRAIN-01",
    type: "input",
  },
  {
    id: 2,
    code: "ST-02",
    name: "通信ゲート駅",
    title: "不正アクセスの特定",
    radioSender: "セキュリティ監視AI",
    radioMessage: "警告！第2駅ゲートに外部からの不正ログイン試行を検知。攻撃元を特定してください。",
    description: "station2/access.log を調査し、ERROR になっている行の「ユーザー名」を特定して報告せよ。",
    hint: "「grep ERROR station2/access.log」と打つと、エラーになった1行だけを素早く抜き出せます。",
    answer: "hacker99",
    type: "input",
  },
  {
    id: 3,
    code: "ST-03",
    name: "データ中継駅",
    title: "隠しキーの発見",
    radioSender: "保線システム担当",
    radioMessage: "第3駅の認証キーが消えた！？いや、攻撃者に隠しファイル化されているようです！",
    description: "station3 フォルダ内に隠された「隠しファイル」を見つけ出し、書かれているキーを入力せよ。",
    hint: "「ls -la station3」で先頭にドット(.)がついた隠しファイルを探し、cat で中身を見よう。",
    answer: "SECRET-777",
    type: "input",
  },
  {
    id: 4,
    code: "ST-04",
    name: "中央制御駅",
    title: "権限ロックの修復",
    radioSender: "指令長",
    radioMessage: "制御ファイルの読み取り権限が奪われている！Linuxの権限を修復してコードを読み取れ！",
    description: "station4/lock.txt のアクセス権限を変更して読めるようにし、中の解除コードを入力せよ。",
    hint: "「chmod 644 station4/lock.txt」で権限を直してから、「cat station4/lock.txt」を実行しよう。",
    answer: "SAFE-404",
    type: "input",
  },
  {
    id: 5,
    code: "ST-05",
    name: "終着ターミナル駅",
    title: "制御システムの正常化",
    radioSender: "運転士（第1列車）",
    radioMessage: "まもなく終着駅ですが、ホームのシステムが DANGER 状態です！正常化をお願いします！",
    description: "station5/status.txt の中身を DANGER から SAFE に書き換え、下の確認ボタンを押せ！",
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

  const currentStation = STATIONS[currentStep];

  // クリアまでの経過時間タイマー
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

  // ランク判定（クリアタイムに応じて S / A / B）
  const getRank = () => {
    if (elapsedSeconds <= 90) return { rank: "S", label: "EXPERT DEFENDER", color: "text-amber-300" };
    if (elapsedSeconds <= 180) return { rank: "A", label: "SENIOR OPERATOR", color: "text-sky-300" };
    return { rank: "B", label: "ROOKIE DEFENDER", color: "text-emerald-300" };
  };

  const handleInputSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (inputValue.trim() === currentStation.answer) {
      setFeedback({ type: "success", text: "✔ 認証成功！信号が青に変わりました。列車が前進します！" });
      setInputValue("");
      setShowHint(false);
      setTimeout(() => {
        setFeedback(null);
        setCurrentStep((prev) => prev + 1);
      }, 900);
    } else {
      setFeedback({ type: "error", text: "✖ コードが一致しません。Kaliターミナルで再確認してください。" });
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
      setFeedback({ type: "success", text: "✔ 全システム正常化！列車が終着ホームに到着します！" });
      setTimeout(() => {
        setIsCleared(true);
      }, 800);
    } else {
      setFeedback({ type: "error", text: "✖ まだ station5/status.txt が SAFE になっていません！" });
    }
  };

  const progressPercent = isCleared ? 100 : (currentStep / (STATIONS.length - 1)) * 100;

  return (
    <main className="min-h-screen bg-[#060b14] text-slate-100 p-3 md:p-5 font-sans selection:bg-sky-500 selection:text-white">
      <div className="max-w-7xl mx-auto space-y-4">
        {/* 【指令室ヘッダー】 */}
        <header className="flex flex-wrap items-center justify-between gap-3 bg-slate-900/90 border border-slate-800 rounded-xl px-5 py-3 shadow-lg">
          <div className="flex items-center gap-3">
            <div className="w-3 h-8 bg-sky-500 rounded-sm shadow-[0_0_12px_#0ea5e9]" />
            <div>
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-mono tracking-widest px-2 py-0.5 bg-sky-500/10 text-sky-400 border border-sky-500/30 rounded">
                  CTC-SEC SYSTEM v2.6
                </span>
                <h1 className="text-lg md:text-xl font-bold tracking-wide text-white">
                  鉄道網サイバー防衛指令室
                </h1>
              </div>
              <p className="text-xs text-slate-400">
                RAILWAY CYBER INCIDENT RESPONSE SIMULATOR
              </p>
            </div>
          </div>

          {/* ステータスインジケーター群 */}
          <div className="flex items-center gap-4">
            <div className="text-right">
              <div className="text-[10px] font-mono text-slate-400">THREAT LEVEL</div>
              <div
                className={`text-xs font-mono font-bold ${
                  isCleared ? "text-emerald-400" : "text-rose-400 animate-pulse"
                }`}
              >
                {isCleared ? "● NORMAL (SAFE)" : "▲ HIGH ALERT"}
              </div>
            </div>

            <div className="h-7 w-[1px] bg-slate-800" />

            <div className="text-right">
              <div className="text-[10px] font-mono text-slate-400">ELAPSED TIME</div>
              <div className="text-sm font-mono font-bold text-sky-300">
                {formatTime(elapsedSeconds)}
              </div>
            </div>

            <button
              onClick={() => window.location.reload()}
              className="ml-2 px-3 py-1.5 text-xs font-medium bg-slate-800 hover:bg-slate-700 border border-slate-600 rounded-lg text-slate-200 transition active:scale-95"
            >
              ↻ リセット
            </button>
          </div>
        </header>

        {/* 【上部エリア】CTC 路線制御モニター */}
        <section className="relative bg-slate-900/90 border border-slate-800 rounded-xl p-6 shadow-xl overflow-hidden">
          {/* 背景グリッド装飾 */}
          <div
            className="absolute inset-0 opacity-10 pointer-events-none"
            style={{
              backgroundImage:
                "linear-gradient(to right, #38bdf8 1px, transparent 1px), linear-gradient(to bottom, #38bdf8 1px, transparent 1px)",
              backgroundSize: "32px 32px",
            }}
          />

          <div className="relative flex items-center justify-between mb-6">
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
              <span className="text-xs font-mono font-bold text-slate-300 tracking-wider">
                MAIN LINE TRACK MONITOR // 本線運行状況
              </span>
            </div>
            <span className="text-xs font-mono text-sky-400">
              PROGRESS: {Math.round(progressPercent)}%
            </span>
          </div>

          {/* 路線図本体 */}
          <div className="relative max-w-5xl mx-auto pt-6 pb-4 px-4">
            {/* 複線風の線路ベース */}
            <div className="relative h-3 bg-slate-800 rounded-full border border-slate-700">
              {/* 枕木風の点線 */}
              <div
                className="absolute inset-0 opacity-40"
                style={{
                  backgroundImage: "repeating-linear-gradient(90deg, transparent, transparent 8px, #0f172a 8px, #0f172a 12px)",
                }}
              />
              {/* 開通済みの緑レール */}
              <div
                className="absolute left-0 top-0 bottom-0 bg-gradient-to-r from-emerald-600 to-emerald-400 rounded-full transition-all duration-700 shadow-[0_0_12px_#10b981]"
                style={{ width: `${progressPercent}%` }}
              />
            </div>

            {/* 動く列車アイコン（SVG） */}
            <div
              className="absolute top-1 -translate-x-1/2 z-20 transition-all duration-700 ease-out"
              style={{ left: `calc(${progressPercent}% + 0px)` }}
            >
              <div className="flex flex-col items-center">
                <span className="mb-1 px-2 py-0.5 text-[10px] font-mono font-bold bg-sky-500 text-slate-950 rounded shadow">
                  EXP-01
                </span>
                <div className="w-10 h-7 bg-slate-100 border-2 border-sky-400 rounded-md flex items-center justify-center shadow-[0_0_15px_#38bdf8]">
                  {/* 電車フロントSVG */}
                  <svg className="w-6 h-5 text-slate-900" fill="currentColor" viewBox="0 0 24 24">
                    <path d="M12 2c-4 0-8 .5-8 4v9.5C4 17.43 5.57 19 7.5 19L6 20.5v.5h2.23l2-2H14l2 2h2v-.5L16.5 19c1.93 0 3.5-1.57 3.5-3.5V6c0-3.5-3.58-4-8-4zM7.5 17c-.83 0-1.5-.67-1.5-1.5S6.67 14 7.5 14s1.5.67 1.5 1.5S8.33 17 7.5 17zm3.5-7H6V6h5v4zm2 0V6h5v4h-5zm3.5 7c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5z" />
                  </svg>
                </div>
              </div>
            </div>

            {/* 5つの駅と信号機 */}
            <div className="relative flex justify-between -mt-5">
              {STATIONS.map((station, index) => {
                const isPassed = isCleared || index < currentStep;
                const isCurrent = !isCleared && index === currentStep;
                return (
                  <div key={station.id} className="flex flex-col items-center w-24">
                    {/* 駅ノード */}
                    <div
                      className={`w-7 h-7 rounded-full flex items-center justify-center font-mono font-bold text-xs border-2 z-10 transition-all ${
                        isPassed
                          ? "bg-emerald-500 border-emerald-200 text-slate-950 shadow-[0_0_10px_#10b981]"
                          : isCurrent
                          ? "bg-rose-600 border-rose-300 text-white shadow-[0_0_15px_#f43f5e] scale-110"
                          : "bg-slate-800 border-slate-600 text-slate-400"
                      }`}
                    >
                      {isPassed ? "✓" : station.id}
                    </div>

                    {/* 信号機インジケーター */}
                    <div className="mt-2 flex items-center gap-1 bg-slate-950 px-2 py-0.5 rounded-full border border-slate-800">
                      <span
                        className={`w-2 h-2 rounded-full ${
                          isPassed ? "bg-slate-700" : isCurrent ? "bg-rose-500 animate-ping" : "bg-rose-900"
                        }`}
                      />
                      <span
                        className={`w-2 h-2 rounded-full ${
                          isPassed ? "bg-emerald-400 shadow-[0_0_6px_#34d399]" : "bg-slate-700"
                        }`}
                      />
                    </div>

                    {/* 駅コード＆駅名 */}
                    <span className="mt-1.5 text-[10px] font-mono text-slate-400">{station.code}</span>
                    <span
                      className={`text-xs font-bold text-center whitespace-nowrap ${
                        isCurrent ? "text-sky-300" : isPassed ? "text-emerald-300" : "text-slate-400"
                      }`}
                    >
                      {station.name}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* 【クリア時のリザルト＆フラグ表示カード】 */}
        {isCleared && (
          <section className="relative bg-gradient-to-r from-emerald-950 via-slate-900 to-sky-950 border-2 border-emerald-400 rounded-xl p-6 text-center shadow-[0_0_30px_rgba(16,185,129,0.25)]">
            <div className="max-w-2xl mx-auto space-y-3">
              <div className="inline-block px-3 py-1 bg-emerald-500/20 border border-emerald-400/50 rounded-full text-xs font-mono text-emerald-300">
                MISSION ACCOMPLISHED // 全区間安全確認完了
              </div>
              <h2 className="text-2xl md:text-3xl font-extrabold text-white">
                終着ターミナル駅へ無事到着しました！
              </h2>

              <div className="flex justify-center items-center gap-6 py-2">
                <div className="bg-slate-950/80 px-4 py-2 rounded-lg border border-slate-700">
                  <div className="text-[10px] font-mono text-slate-400">CLEAR TIME</div>
                  <div className="text-xl font-mono font-bold text-white">{formatTime(elapsedSeconds)}</div>
                </div>
                <div className="bg-slate-950/80 px-4 py-2 rounded-lg border border-slate-700">
                  <div className="text-[10px] font-mono text-slate-400">SECURITY RANK</div>
                  <div className={`text-xl font-mono font-extrabold ${getRank().color}`}>
                    RANK {getRank().rank}
                  </div>
                </div>
              </div>

              <div className="pt-1">
                <p className="text-xs text-slate-400 mb-1">取得セキュリティフラグ：</p>
                <div className="inline-block bg-slate-950 px-6 py-3 rounded-lg border-2 border-amber-400/80 font-mono text-lg md:text-xl text-amber-300 font-bold tracking-widest shadow-inner select-all">
                  FLAG&#123;RAILWAY_SECURITY_MASTER_2026&#125;
                </div>
              </div>
            </div>
          </section>
        )}

        {/* 【下部エリア】左：ミッション＆無線＆入力欄 ／ 右：Kali Linuxターミナル */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* 左下パネル（5カラム） */}
          <section className="lg:col-span-5 bg-slate-900/90 border border-slate-800 rounded-xl p-5 flex flex-col justify-between space-y-4 shadow-xl">
            <div className="space-y-3">
              {/* バッジ＆ヒントボタン */}
              <div className="flex items-center justify-between">
                <span
                  className={`px-2.5 py-1 rounded text-xs font-mono font-bold border ${
                    isCleared
                      ? "bg-emerald-500/20 text-emerald-300 border-emerald-500/40"
                      : "bg-rose-500/20 text-rose-400 border-rose-500/40"
                  }`}
                >
                  {isCleared ? "✔ ALL CLEAR" : `🚨 ${currentStation.code} // ${currentStation.name}`}
                </span>
                {!isCleared && (
                  <button
                    onClick={() => setShowHint(!showHint)}
                    className="px-2.5 py-1 text-xs font-medium bg-sky-500/10 hover:bg-sky-500/20 text-sky-400 border border-sky-500/30 rounded-md transition"
                  >
                    {showHint ? "ヒントを閉じる" : "💡 コマンドのヒント"}
                  </button>
                )}
              </div>

              {/* ミッションタイトル */}
              <h2 className="text-lg font-bold text-white border-l-4 border-sky-400 pl-3">
                {isCleared ? "全防衛任務完了" : `MISSION ${currentStation.id}: ${currentStation.title}`}
              </h2>

              {/* 現場からの無線通信風ボックス */}
              {!isCleared && (
                <div className="bg-slate-950 border border-slate-800 rounded-lg p-3 space-y-1">
                  <div className="flex items-center gap-1.5 text-[11px] font-mono text-amber-400">
                    <span>📻 緊急無線 [{currentStation.radioSender}]</span>
                  </div>
                  <p className="text-xs text-slate-300 italic">
                    「{currentStation.radioMessage}」
                  </p>
                </div>
              )}

              {/* 指令内容 */}
              <div className="bg-slate-800/50 border border-slate-700/80 rounded-lg p-3.5">
                <div className="text-[10px] font-mono text-sky-400 mb-1">OBJECTIVE // 指令内容</div>
                <p className="text-sm text-slate-100 leading-relaxed">
                  {isCleared
                    ? "全駅のサイバー攻撃を阻止し、ダイヤは正常に復旧しました。"
                    : currentStation.description}
                </p>
              </div>

              {/* ヒント表示 */}
              {showHint && !isCleared && (
                <div className="text-xs text-amber-200 bg-amber-950/50 border border-amber-500/40 p-3 rounded-lg leading-relaxed">
                  <span className="font-bold text-amber-400">💡 HINT: </span>
                  {currentStation.hint}
                </div>
              )}
            </div>

            {/* 入力欄・アクションエリア */}
            {!isCleared && (
              <div className="pt-3 border-t border-slate-800 space-y-3">
                {currentStation.type === "input" ? (
                  <form onSubmit={handleInputSubmit} className="space-y-2">
                    <label className="block text-xs font-mono text-slate-400">
                      INPUT CODE // 調査結果・解除コードを入力：
                    </label>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={inputValue}
                        onChange={(e) => setInputValue(e.target.value)}
                        placeholder="ここにコードを入力..."
                        className="flex-1 bg-slate-950 border border-slate-600 rounded-lg px-3.5 py-2.5 text-sm text-sky-300 placeholder-slate-600 focus:outline-none focus:border-sky-400 focus:ring-1 focus:ring-sky-400 font-mono"
                      />
                      <button
                        type="submit"
                        className="px-5 py-2.5 bg-sky-500 hover:bg-sky-400 text-slate-950 font-bold text-sm rounded-lg transition shadow-lg shadow-sky-500/20 active:scale-95"
                      >
                        送信
                      </button>
                    </div>
                  </form>
                ) : (
                  <div className="space-y-2">
                    <p className="text-xs text-slate-400">
                      Kaliターミナルでファイルを書き換えたら、下のボタンを実行してください：
                    </p>
                    <button
                      onClick={handleCheckStation5}
                      className="w-full py-3 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-sm rounded-lg transition shadow-lg shadow-emerald-500/20 active:scale-95"
                    >
                      ✔ システム正常化を確認（終着駅へ入線）
                    </button>
                  </div>
                )}

                {feedback && (
                  <div
                    className={`text-xs font-bold p-2.5 rounded-lg border ${
                      feedback.type === "success"
                        ? "bg-emerald-950/70 text-emerald-300 border-emerald-500/50"
                        : "bg-rose-950/70 text-rose-300 border-rose-500/50"
                    }`}
                  >
                    {feedback.text}
                  </div>
                )}
              </div>
            )}
          </section>

          {/* 右下パネル：Kali Linux ターミナル（7カラム） */}
          <section className="lg:col-span-7 shadow-xl">
            <TerminalView
              onWsReady={(ws) => {
                wsRef.current = ws;
              }}
              onStation5Result={handleStation5Result}
            />
          </section>
        </div>
      </div>
    </main>
  );
}