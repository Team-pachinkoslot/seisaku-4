"use client";

import { useEffect, useRef, useState } from "react";
import { Terminal } from "@xterm/xterm";
import { FitAddon } from "@xterm/addon-fit";

type TerminalViewProps = {
  onWsReady?: (ws: WebSocket) => void;
  onStation5Result?: (cleared: boolean) => void;
};

export default function TerminalView({ onWsReady, onStation5Result }: TerminalViewProps) {
  const terminalRef = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useState<"connecting" | "connected" | "disconnected">("connecting");

  useEffect(() => {
    if (!terminalRef.current) return;

    const term = new Terminal({
      cursorBlink: true,
      convertEol: true,
      theme: {
        background: "#06090d",
        foreground: "#7dd3fc",
      },
      fontFamily: "monospace",
      fontSize: 14,
    });

    const fitAddon = new FitAddon();
    term.loadAddon(fitAddon);
    term.open(terminalRef.current);
    fitAddon.fit();

    const wsUrl = process.env.NEXT_PUBLIC_WS_URL || "ws://localhost:8080";
    const ws = new WebSocket(wsUrl);

    if (onWsReady) {
      onWsReady(ws);
    }

    ws.onopen = () => {
      setStatus("connected");
      term.writeln("\x1b[32m[SYSTEM] 鉄道セキュリティ制御システム(Kali Linux)に接続しました。\x1b[0m");
      term.writeln("左下のミッションを確認し、コマンドを入力してください。\r\n");
      ws.send("\n");
    };

    ws.onmessage = (event) => {
      try {
        const parsed = JSON.parse(event.data);
        if (parsed.type === "terminal") {
          term.write(parsed.data);
        } else if (parsed.type === "station5_result" && onStation5Result) {
          onStation5Result(parsed.cleared);
        }
      } catch {
        term.write(event.data);
      }
    };

    ws.onclose = () => {
      setStatus("disconnected");
      term.writeln("\r\n\x1b[31m[SYSTEM] サーバーとの接続が切断されました。\x1b[0m");
    };

    ws.onerror = () => {
      setStatus("disconnected");
      term.writeln("\r\n\x1b[31m[ERROR] 接続エラー: バックエンド(node server.js)が起動しているか確認してください。\x1b[0m");
    };

    term.onData((data) => {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(data);
      }
    });

    const handleResize = () => fitAddon.fit();
    window.addEventListener("resize", handleResize);
    // パネルの大きさが変わったときもターミナルを合わせ直す
    const resizeObserver = new ResizeObserver(() => fitAddon.fit());
    resizeObserver.observe(terminalRef.current);

    return () => {
      window.removeEventListener("resize", handleResize);
      resizeObserver.disconnect();
      ws.close();
      term.dispose();
    };
  }, []);

  return (
    <div className="panel term">
      <div className="term-bar">
        <span>Railway Security Terminal (Kali Linux)</span>
        <span className="term-status">
          <span className={`term-led term-led-${status}`} />
          {status === "connected" ? "接続中" : status === "connecting" ? "接続待機中..." : "切断"}
        </span>
      </div>
      <div className="term-body">
        <div ref={terminalRef} className="term-xterm" />
      </div>
    </div>
  );
}