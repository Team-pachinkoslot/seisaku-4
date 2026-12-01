"use client";

import { useEffect, useRef } from "react";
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

    const startTimer = setTimeout(() => {
      if (isDisposed || !terminalRef.current) return;

      term = new Terminal({
        cursorBlink: true,
        fontSize: 14,
        fontFamily: "Consolas, 'Courier New', monospace",
        theme: { background: "#090d16", foreground: "#e2e8f0" },
      });

      fitAddon = new FitAddon();
      term.loadAddon(fitAddon);
      term.open(terminalRef.current);

      setTimeout(safeFit, 50);

      const wsUrl = process.env.NEXT_PUBLIC_WS_URL || `ws://localhost:8081?token=${token}`;
      ws = new WebSocket(wsUrl);
      onWsReady(ws);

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
      try { ws?.close(); } catch (e) {}
      try { term?.dispose(); } catch (e) {}
    };
  }, [token]);

  return (
    <div className="bg-[#090d16] border border-slate-700 rounded-xl overflow-hidden shadow-xl">
      <div className="bg-slate-800 px-4 py-2 text-xs font-mono text-slate-300 flex items-center justify-between border-b border-slate-700">
        <span>root@kali-railway:~ (Dedicated Container)</span>
        <span className="text-emerald-400">● AUTO-SAVE ON</span>
      </div>
      <div ref={terminalRef} className="h-[360px] w-full p-2" />
    </div>
  );
}