"use client";

import { useEffect, useRef, useState } from "react";

type TerminalViewProps = {
  token: string | null;
  onWsReady?: (ws: WebSocket | null) => void;
  onStation5Result?: (cleared: boolean) => void;
};

export default function TerminalView({
  token,
  onWsReady,
  onStation5Result,
}: TerminalViewProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const [status, setStatus] = useState<"connecting" | "connected" | "disconnected">("disconnected");

  const onWsReadyRef = useRef(onWsReady);
  const onStation5ResultRef = useRef(onStation5Result);
  useEffect(() => {
    onWsReadyRef.current = onWsReady;
    onStation5ResultRef.current = onStation5Result;
  }, [onWsReady, onStation5Result]);

  useEffect(() => {
    if (!token || !containerRef.current) {
      setStatus("disconnected");
      onWsReadyRef.current?.(null);
      return;
    }

    let disposed = false;
    let ws: WebSocket | null = null;
    let term: import("@xterm/xterm").Terminal | null = null;
    let cleanupResize: (() => void) | null = null;

    const initTerminal = async () => {
      const [{ Terminal }, { FitAddon }] = await Promise.all([
        import("@xterm/xterm"),
        import("@xterm/addon-fit"),
      ]);

      if (disposed || !containerRef.current) return;

      containerRef.current.innerHTML = "";

      term = new Terminal({
        cursorBlink: true,
        scrollback: 1000,
        scrollOnUserInput: true,
        rows: 26,
        fontSize: 18,
        fontFamily: '"Courier New", Consolas, monospace',
        customGlyphs: false,
        rescaleOverlappingGlyphs: true,
        theme: {
          background: "#06090d",
          foreground: "#e6e8eb",
        },
      });

      const fitAddon = new FitAddon();
      term.loadAddon(fitAddon);
      term.open(containerRef.current);
      fitAddon.fit();

      setStatus("connecting");

      const baseWsUrl = process.env.NEXT_PUBLIC_WS_URL || "ws://localhost:8081";
      const wsUrl = `${baseWsUrl}?token=${encodeURIComponent(token)}`;
      ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        if (disposed) return;
        setStatus("connected");
        onWsReadyRef.current?.(ws);
        ws?.send(
          JSON.stringify({
            type: "resize",
            cols: term?.cols ?? 80,
            rows: term?.rows ?? 24,
          })
        );
        // 特殊記号（㉿）による文字幅ズレを防ぐためシンプルなプロンプトへ切り替え
        setTimeout(() => {
          ws?.send("export PS1='\\u@kali:\\w\\$ ' && clear\r");
        }, 300);
      };

      ws.onmessage = (event) => {
        if (disposed) return;
        if (typeof event.data === "string") {
          try {
            const msg = JSON.parse(event.data);
            if (msg.type === "output" && typeof msg.data === "string") {
              term?.write(msg.data);
              return;
            }
            if (
              (msg.type === "station5_status" || msg.type === "station5_result") &&
              onStation5ResultRef.current
            ) {
              onStation5ResultRef.current(Boolean(msg.cleared));
              return;
            }
          } catch {
            // 通常のシェル出力
          }
          term?.write(event.data);
        }
      };

      ws.onclose = () => {
        if (!disposed) {
          setStatus("disconnected");
          onWsReadyRef.current?.(null);
        }
      };

      ws.onerror = () => {
        if (!disposed) {
          setStatus("disconnected");
          onWsReadyRef.current?.(null);
        }
      };

      // xterm標準のキー処理は完全に止める（2重送信防止）
      term.attachCustomKeyEventHandler(() => false);

      const handleResize = () => {
        fitAddon.fit();
        if (ws && ws.readyState === WebSocket.OPEN && term) {
          ws.send(JSON.stringify({ type: "resize", cols: term.cols, rows: term.rows }));
        }
      };

      window.addEventListener("resize", handleResize);
      cleanupResize = () => window.removeEventListener("resize", handleResize);
    };

    initTerminal();

    return () => {
      disposed = true;
      cleanupResize?.();
      ws?.close();
      wsRef.current = null;
      term?.dispose();
    };
  }, [token]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const ws = wsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN) return;
    if (e.nativeEvent.isComposing) return;

    let payload = "";

    if (e.ctrlKey && e.key.length === 1) {
      const code = e.key.toUpperCase().charCodeAt(0) - 64;
      if (code >= 1 && code <= 26) {
        payload = String.fromCharCode(code);
      }
    } else if (e.key === "Enter") {
      payload = "\r";
    } else if (e.key === "Backspace") {
      payload = "\x7f";
    } else if (e.key === "Tab") {
      payload = "\t";
    } else if (e.key === "Escape") {
      payload = "\x1b";
    } else if (e.key === "ArrowUp") {
      payload = "\x1b[A";
    } else if (e.key === "ArrowDown") {
      payload = "\x1b[B";
    } else if (e.key === "ArrowRight") {
      payload = "\x1b[C";
    } else if (e.key === "ArrowLeft") {
      payload = "\x1b[D";
    } else if (e.key.length === 1 && !e.altKey && !e.metaKey) {
      payload = e.key;
    }

    if (payload) {
      e.preventDefault();
      e.stopPropagation();
      ws.send(payload);
    }
  };

  const statusText =
    status === "connected" ? "接続中" : status === "connecting" ? "接続待機中..." : "切断";

  return (
    <div
      className="panel term"
      tabIndex={0}
      onKeyDown={handleKeyDown}
      onClick={(e) => e.currentTarget.focus()}
      style={{ outline: "none" }}
    >
      <div className="term-bar">
        <span>root@kali-railway:~ (Dedicated Container)</span>
        <span className="term-status">
          <span className={`term-led term-led-${status}`} />
          {statusText}
        </span>
      </div>
      <div className="term-body">
        <div ref={containerRef} className="term-xterm" />
      </div>
    </div>
  );
}