"use client";

import { useEffect, useRef, useState } from "react";
import { Terminal } from "xterm";
import { FitAddon } from "xterm-addon-fit";
// @ts-ignore
import "xterm/css/xterm.css";

interface TerminalViewProps {
  token: string;
  onWsReady: (ws: WebSocket) => void;
  onStation5Result: (cleared: boolean) => void;
}

export default function TerminalView({ token, onWsReady, onStation5Result }: TerminalViewProps) {
  const terminalRef = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useState<"connecting" | "connected" | "disconnected">("connecting");

  useEffect(() => {
    if (!terminalRef.current || !token) return;

    let isDisposed = false;
    let term: Terminal | null = null;
    let fitAddon: FitAddon | null = null;
    let ws: WebSocket | null = null;

    const safeFit = () => {
      if (isDisposed || !terminalRef.current || !fitAddon || !term) return;
      try {
        if (terminalRef.current.offsetWidth > 0 && terminalRef.current.offsetHeight > 0) {
          fitAddon.fit();
        }
      } catch (e) {}
    };

    // パネルの大きさが変わったときもターミナルを合わせ直す
    const resizeObserver = new ResizeObserver(() => safeFit());
    resizeObserver.observe(terminalRef.current);

    const startTimer = setTimeout(() => {
      if (isDisposed || !terminalRef.current) return;

      term = new Terminal({
        cursorBlink: true,
        fontSize: 14,
        fontFamily: "Consolas, 'Courier New', monospace",
        theme: { background: "#06090d", foreground: "#7dd3fc" },
      });

      fitAddon = new FitAddon();
      term.loadAddon(fitAddon);
      term.open(terminalRef.current);

      setTimeout(safeFit, 50);

      setStatus("connecting");
      const wsUrl = process.env.NEXT_PUBLIC_WS_URL || `ws://localhost:8081?token=${token}`;
      ws = new WebSocket(wsUrl);
      onWsReady(ws);

      ws.onopen = () => {
        if (!isDisposed) setStatus("connected");
      };

      ws.onclose = () => {
        if (!isDisposed) setStatus("disconnected");
      };

      ws.onerror = () => {
        if (!isDisposed) setStatus("disconnected");
      };

      ws.onmessage = (event) => {
        const data = event.data;
        if (typeof data === "string" && data.startsWith("{")) {
          try {
            const parsed = JSON.parse(data);
            if (parsed.type === "station5_result") {
              onStation5Result(parsed.cleared);
              return;
            }
          } catch (e) {}
        }
        term?.write(data);
      };

      term.onData((data) => {
        if (ws && ws.readyState === WebSocket.OPEN) {
          ws.send(data);
        }
      });
    }, 100);

    window.addEventListener("resize", safeFit);

    return () => {
      isDisposed = true;
      clearTimeout(startTimer);
      window.removeEventListener("resize", safeFit);
      resizeObserver.disconnect();
      try { ws?.close(); } catch (e) {}
      try { term?.dispose(); } catch (e) {}
    };
  }, [token]);

  return (
    <div className="panel term">
      <div className="term-bar">
        <span>root@kali-railway:~ (Dedicated Container)</span>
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
