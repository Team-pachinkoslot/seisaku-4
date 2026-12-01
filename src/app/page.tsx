"use client";

import { useState, useRef, useEffect } from "react";
import dynamic from "next/dynamic";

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

  const currentStation = STATIONS[currentStep];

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
    <main className="min-h-screen bg-slate-950 text-slate-100 p-3 md:p-5 font-sans">
      <div className="max-w-7xl mx-auto space-y-4">
        {/* 【上部】JR東日本 ホーム発車標（3色LED電光掲示板）風パネル */}
        <section className="rounded-xl overflow-hidden border-4 border-zinc-800 shadow-2xl bg-black">
          {/* 上半分：JR駅ホーム看板プレート（グレー地＋番線＋JYマーク＋緑帯） */}
          <div className="bg-[#5a5e62] text-white px-4 md:px-8 pt-2 pb-0 flex items-stretch justify-between border-b-2 border-zinc-900 select-none">
            <div className="flex items-center gap-4 md:gap-6 pb-2">
              {/* 大きな番線数字 */}
              <div className="text-4xl md:text-6xl font-bold leading-none tracking-tighter text-white drop-shadow">
                1
              </div>

              {/* 路線名（日本語＋英語） */}
              <div className="leading-tight">
                <div className="text-lg md:text-2xl font-bold tracking-wide">
                  サイバー防衛線<span className="text-sm md:text-lg font-normal ml-1">（本線）</span>
                </div>
                <div className="text-xs md:text-sm font-medium text-zinc-200 tracking-wide">
                  Cyber Defense Line
                </div>
              </div>

              {/* JYナンバリング四角 ＋ 下に伸びる太いJRグリーンライン */}
              <div className="flex flex-col items-center self-stretch justify-between pt-1">
                <div className="w-8 h-8 md:w-9 md:h-9 bg-white border-[3px] border-[#00a650] rounded-sm flex items-center justify-center text-black font-extrabold text-sm md:text-base shadow-sm">
                  JY
                </div>
                {/* 看板下端まで伸びる緑の縦帯 */}
                <div className="w-8 md:w-9 flex-1 bg-[#00a650] mt-1" />
              </div>

              {/* 行き先・方面（日本語＋英語） */}
              <div className="leading-tight">
                <div className="text-lg md:text-2xl font-bold tracking-wide">
                  中央制御・終着ターミナル方面
                </div>
                <div className="text-xs md:text-sm font-medium text-zinc-200 tracking-wide">
                  for Central Control &amp; Final Terminal
                </div>
              </div>
            </div>

            {/* 右端：経過時間＆リセットボタン（操作用） */}
            <div className="flex items-center gap-3 pb-2">
              <div className="hidden sm:block text-right bg-black/40 px-3 py-1 rounded border border-zinc-500/50">
                <div className="text-[10px] text-zinc-300">経過時間</div>
                <div className="text-sm font-mono font-bold text-amber-300">
                  {formatTime(elapsedSeconds)}
                </div>
              </div>
              <button
                onClick={() => window.location.reload()}
                className="px-3 py-1.5 text-xs font-bold bg-zinc-800 hover:bg-zinc-700 border border-zinc-500 rounded text-white transition"
              >
                最初から
              </button>
            </div>
          </div>

          {/* 下半分：黒い3色LEDドットマトリクス表示部 */}
          <div className="relative bg-[#080808] px-4 md:px-10 py-5 overflow-hidden">
            {/* LEDドット網目オーバーレイ（電光掲示板の粒々感を演出） */}
            <div
              className="absolute inset-0 pointer-events-none opacity-35 z-30"
              style={{
                backgroundImage: "radial-gradient(#000000 1.2px, transparent 1.2px)",
                backgroundSize: "4px 4px",
              }}
            />

            {/* 上段：3色LEDテキストメッセージ（オレンジ・緑・オレンジ） */}
            <div className="relative z-10 flex flex-wrap items-center justify-center gap-3 md:gap-6 text-xl md:text-3xl font-mono font-extrabold tracking-widest mb-6">
              <span className="text-[#ff9900] drop-shadow-[0_0_8px_rgba(255,153,0,0.8)]">
                防衛列車
              </span>
              {isCleared ? (
                <span className="text-[#00e640] drop-shadow-[0_0_8px_rgba(0,230,64,0.8)]">
                  全駅安全確認済
                </span>
              ) : (
                <span className="text-[#00e640] drop-shadow-[0_0_8px_rgba(0,230,64,0.8)] animate-pulse">
                  第{currentStation.id}駅異常検知
                </span>
              )}
              <span className="text-[#ff9900] drop-shadow-[0_0_8px_rgba(255,153,0,0.8)]">
                終着ターミナル行
              </span>
            </div>

            {/* 下段：LEDドット路線図（□――□――□――□――□ とオレンジ電車・赤▼マーク） */}
            <div className="relative z-10 max-w-4xl mx-auto pt-8 pb-1">
              <div className="flex items-center justify-between">
                {STATIONS.map((station, index) => {
                  const isPassed = isCleared || index < currentStep;
                  const isCurrent =
                    (!isCleared && index === currentStep) ||
                    (isCleared && index === STATIONS.length - 1);

                  return (
                    <div key={station.id} className="flex items-center flex-1 last:flex-none">
                      {/* 駅ノード（LEDの四角枠 □） */}
                      <div className="relative flex flex-col items-center">
                        {/* ★現在駅の頭上：オレンジ色のLED電車アイコン ＋ 赤い▼矢印 */}
                        {isCurrent && (
                          <div className="absolute -top-9 flex flex-col items-center z-20">
                            {/* オレンジ色のLED電車シルエット（画像の台形車両風） */}
                            <div
                              className="w-11 h-3.5 bg-[#ff9900] shadow-[0_0_10px_#ff9900] mb-0.5"
                              style={{
                                clipPath: "polygon(18% 0%, 100% 0%, 100% 100%, 0% 100%)",
                              }}
                            />
                            {/* 赤い下向き三角 ▼ */}
                            <div
                              className={`text-xs leading-none font-bold ${
                                isCleared
                                  ? "text-[#00e640] drop-shadow-[0_0_6px_#00e640]"
                                  : "text-[#ff2a2a] drop-shadow-[0_0_6px_#ff2a2a] animate-bounce"
                              }`}
                            >
                              ▼
                            </div>
                          </div>
                        )}

                        {/* 駅を示すLEDの四角形（現在駅は赤・オレンジ発光、他は緑発光） */}
                        <div
                          className={`w-10 h-5 md:w-12 md:h-6 border-[3px] flex items-center justify-center transition-all ${
                            isCurrent
                              ? isCleared
                                ? "border-[#00e640] bg-[#00e640]/20 shadow-[0_0_12px_#00e640]"
                                : "border-[#ff9900] bg-[#ff2a2a]/40 shadow-[0_0_12px_#ff9900]"
                              : isPassed
                              ? "border-[#00e640] bg-[#00e640]/30 shadow-[0_0_8px_#00e640]"
                              : "border-[#00e640] bg-transparent shadow-[0_0_6px_rgba(0,230,64,0.5)]"
                          }`}
                        >
                          {/* 枠内のドット芯 */}
                          <div
                            className={`w-5 h-1.5 ${
                              isCurrent && !isCleared
                                ? "bg-[#ff2a2a] animate-pulse"
                                : isPassed || isCleared
                                ? "bg-[#00e640]"
                                : "bg-transparent"
                            }`}
                          />
                        </div>

                        {/* 駅名ラベル（LED風カラー） */}
                        <span
                          className={`mt-2 text-xs md:text-sm font-mono font-bold whitespace-nowrap ${
                            isCurrent
                              ? "text-[#ff9900] drop-shadow-[0_0_6px_rgba(255,153,0,0.8)]"
                              : "text-[#00e640]"
                          }`}
                        >
                          {station.name}
                        </span>
                      </div>

                      {/* 駅と駅をつなぐ緑のLED破線（―――） */}
                      {index < STATIONS.length - 1 && (
                        <div className="flex-1 mx-1 md:mx-2 -mt-6 flex items-center">
                          <div
                            className="w-full h-1.5"
                            style={{
                              backgroundImage:
                                "repeating-linear-gradient(90deg, #00e640 0px, #00e640 6px, transparent 6px, transparent 10px)",
                              filter: "drop-shadow(0 0 4px rgba(0, 230, 64, 0.7))",
                            }}
                          />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </section>

        {/* クリア時の最終フラグ表示バナー */}
        {isCleared && (
          <section className="bg-emerald-950 border-2 border-[#00a650] rounded-xl p-5 text-center shadow-lg space-y-2">
            <p className="text-emerald-300 font-bold text-base md:text-lg">
              🎉 終着ターミナル駅へ無事到着しました！全区間のセキュリティ復旧完了！
            </p>
            <div className="inline-block bg-slate-950 px-6 py-2.5 rounded-lg border-2 border-amber-400 font-mono text-lg md:text-xl text-amber-300 font-bold tracking-wider select-all">
              FLAG&#123;RAILWAY_SECURITY_MASTER_2026&#125;
            </div>
          </section>
        )}

        {/* 【下部エリア】左側：ミッション＆答え入力欄 ／ 右側：コマンドターミナル */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* 左側：ミッション＆答えの入力欄（5カラム分） */}
          <section className="lg:col-span-5 bg-slate-900 border border-slate-700 rounded-xl p-5 flex flex-col justify-between space-y-4 shadow-xl">
            <div className="space-y-3">
              {/* 駅バッジ＆ヒントボタン */}
              <div className="flex items-center justify-between">
                <span className="px-2.5 py-1 bg-amber-500/20 text-amber-300 border border-amber-500/40 rounded text-xs font-bold">
                  {isCleared ? "✔ 全駅クリア" : `現在の停車駅：JY-${currentStation.number} ${currentStation.name}`}
                </span>
                {!isCleared && (
                  <button
                    onClick={() => setShowHint(!showHint)}
                    className="text-xs text-sky-400 hover:underline font-medium"
                  >
                    {showHint ? "ヒントを閉じる" : "💡 ヒントを見る"}
                  </button>
                )}
              </div>

              {/* ミッションタイトル */}
              <h2 className="text-lg font-bold text-white border-l-4 border-[#00a650] pl-3">
                {isCleared ? "運行復旧完了" : `ミッション ${currentStation.id}：${currentStation.title}`}
              </h2>

              {/* 問題文 */}
              <p className="text-sm text-slate-200 leading-relaxed bg-slate-950/70 p-4 rounded-lg border border-slate-800">
                {isCleared
                  ? "すべてのサイバー異常を解決し、終着駅まで安全に運行できました！"
                  : currentStation.description}
              </p>

              {/* ヒント欄 */}
              {showHint && !isCleared && (
                <div className="text-xs text-amber-200 bg-amber-950/50 border border-amber-500/40 p-3 rounded-lg">
                  <strong>💡 ヒント：</strong> {currentStation.hint}
                </div>
              )}
            </div>

            {/* 答えの入力欄 */}
            {!isCleared && (
              <div className="pt-3 border-t border-slate-800 space-y-3">
                {currentStation.type === "input" ? (
                  <form onSubmit={handleInputSubmit} className="space-y-2">
                    <label className="block text-xs font-bold text-slate-300">
                      答え（解除コード・特定した文字）を入力：
                    </label>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={inputValue}
                        onChange={(e) => setInputValue(e.target.value)}
                        placeholder="ここに答えを入力..."
                        className="flex-1 bg-slate-950 border-2 border-slate-600 rounded-lg px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-[#00a650] font-mono"
                      />
                      <button
                        type="submit"
                        className="px-5 py-2.5 bg-[#00a650] hover:bg-[#008f45] text-white font-bold text-sm rounded-lg transition shadow-md active:scale-95"
                      >
                        送信
                      </button>
                    </div>
                  </form>
                ) : (
                  <div className="space-y-2">
                    <p className="text-xs text-slate-300">
                      右のターミナルでファイルを書き換えたら、下のボタンを押してください：
                    </p>
                    <button
                      onClick={handleCheckStation5}
                      className="w-full py-3 bg-[#00a650] hover:bg-[#008f45] text-white font-bold text-sm rounded-lg transition shadow-md active:scale-95"
                    >
                      ✔ システム正常化を確認（終着駅へ到着）
                    </button>
                  </div>
                )}

                {feedback && (
                  <div
                    className={`text-xs font-bold p-3 rounded-lg border ${
                      feedback.type === "success"
                        ? "bg-emerald-950/80 text-emerald-300 border-emerald-500/50"
                        : "bg-rose-950/80 text-rose-300 border-rose-500/50"
                    }`}
                  >
                    {feedback.text}
                  </div>
                )}
              </div>
            )}
          </section>

          {/* 右側：コマンドターミナル（7カラム分） */}
          <section className="lg:col-span-7 shadow-xl">
            <TerminalView
              token="test-token"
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