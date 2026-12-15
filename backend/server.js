const express = require("express");
const http = require("http");
const WebSocket = require("ws");
const Docker = require("dockerode");
const cors = require("cors");

const app = express();
app.use(cors());
app.use(express.json());

const server = http.createServer(app);
const wss = new WebSocket.Server({ server });
const docker = new Docker();

const IMAGE_NAME = "railway-kali";

// ゲストIDのバリデーション（英数字・ハイフン・アンダースコアのみ許可）
function sanitizeGuestId(rawId) {
  if (!rawId || typeof rawId !== "string") return null;
  const cleaned = rawId.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 32);
  return cleaned.length >= 4 ? cleaned : null;
}

// ==========================================
// 1. リセット API（専用コンテナを削除して初期状態に戻す）
// ==========================================
app.post("/api/reset", async (req, res) => {
  const guestId = sanitizeGuestId(req.body?.guestId);
  if (!guestId) {
    return res.status(400).json({ error: "無効なセッションIDです" });
  }

  const containerName = `kali-guest-${guestId}`;
  try {
    try {
      const container = docker.getContainer(containerName);
      await container.remove({ force: true });
      console.log(`[RESET] コンテナ削除完了: ${containerName}`);
    } catch (e) {
      // コンテナがまだ無ければ無視
    }
    res.json({ success: true });
  } catch (err) {
    console.error("Reset error:", err);
    res.status(500).json({ error: "リセットに失敗しました" });
  }
});

// ==========================================
// 2. コンテナ内コマンド実行ヘルパー
// ==========================================
async function execInContainer(container, cmdArray, user = "root") {
  const exec = await container.exec({
    Cmd: cmdArray,
    User: user,
    AttachStdout: true,
    AttachStderr: true,
  });
  const stream = await exec.start({ hijack: true, stdin: false });
  return new Promise((resolve, reject) => {
    let output = "";
    stream.on("data", (chunk) => {
      let data = chunk;
      if (
        data.length >= 8 &&
        (data[0] === 1 || data[0] === 2) &&
        data[1] === 0 &&
        data[2] === 0 &&
        data[3] === 0
      ) {
        data = data.slice(8);
      }
      output += data.toString("utf8");
    });
    stream.on("end", () => resolve(output.trim()));
    stream.on("error", reject);
  });
}

// ==========================================
// 3. 全駅共通「確認ボタン」判定＆正解時自動ファイル移動 API
// ==========================================
const STATION_CONFIG = {
  1: {
    srcFile: "/railway/station1/passcode.txt",
    destFile: "/var/cleared/station1_passcode.txt",
    check: async (container, answer) => {
      const content = await execInContainer(container, ["cat", "/railway/station1/passcode.txt"]);
      return answer.trim() === content.trim() && content.includes("TRAIN-01");
    },
    errorMessage: "コードが一致しないか、passcode.txt が見つかりません。",
  },
  2: {
    srcFile: "/railway/station2/access.log",
    destFile: "/var/cleared/station2_access.log",
    check: async (container, answer) => {
      const content = await execInContainer(container, ["cat", "/railway/station2/access.log"]);
      return answer.trim() === "ghost_rider" && content.includes("ghost_rider");
    },
    errorMessage: "特定したユーザー名が一致しません。",
  },
  3: {
    srcFile: "/railway/station3/.secret_key",
    destFile: "/var/cleared/station3_secret_key",
    check: async (container, answer) => {
      const content = await execInContainer(container, ["cat", "/railway/station3/.secret_key"]);
      return answer.trim() === content.trim() && content.includes("RELAY-99");
    },
    errorMessage: "隠しファイルのキーが一致しません。",
  },
  4: {
    srcFile: "/railway/station4/lock.txt",
    destFile: "/var/cleared/station4_lock.txt",
    check: async (container, answer) => {
      const permCheck = await execInContainer(
        container,
        ["sh", "-c", "test -r /railway/station4/lock.txt && cat /railway/station4/lock.txt || echo DENIED"],
        "player"
      );
      if (permCheck.includes("DENIED")) return false;
      return answer.trim() === permCheck.trim() && permCheck.includes("CTRL-777");
    },
    errorMessage: "権限が解除されていないか、解除コードが一致しません。",
  },
  5: {
    srcFile: "/railway/station5/status.txt",
    destFile: "/var/cleared/station5_status.txt",
    check: async (container) => {
      const content = await execInContainer(container, ["cat", "/railway/station5/status.txt"]);
      return content.includes("SAFE");
    },
    errorMessage: "まだ station5/status.txt が SAFE に書き換えられていません。",
  },
};

app.post("/api/verify", async (req, res) => {
  const guestId = sanitizeGuestId(req.body?.guestId);
  const { stationId, answer = "" } = req.body;

  if (!guestId) {
    return res.status(400).json({ error: "無効なセッションIDです" });
  }

  const config = STATION_CONFIG[stationId];
  if (!config) {
    return res.status(400).json({ error: "無効な駅IDです" });
  }

  try {
    const container = await getOrStartGuestContainer(guestId);
    const isCorrect = await config.check(container, answer);

    if (!isCorrect) {
      return res.json({ cleared: false, message: config.errorMessage });
    }

    // 正解時：問題ファイルを root 専用の /var/cleared/ へ自動移動
    await execInContainer(container, [
      "sh",
      "-c",
      `mkdir -p /var/cleared && chmod 700 /var/cleared && if [ -f "${config.srcFile}" ]; then mv "${config.srcFile}" "${config.destFile}"; fi && chmod 600 "${config.destFile}" 2>/dev/null || true`,
    ]);

    return res.json({
      cleared: true,
      movedTo: config.destFile,
    });
  } catch (err) {
    console.error("Verify error:", err);
    return res.status(500).json({ error: "コンテナ内の確認処理に失敗しました" });
  }
});

// ==========================================
// 4. ゲスト専用 Kali コンテナの取得・作成・再開ヘルパー
// ==========================================
async function getOrStartGuestContainer(guestId) {
  const containerName = `kali-guest-${guestId}`;
  try {
    const container = docker.getContainer(containerName);
    const info = await container.inspect();
    if (!info.State.Running) {
      console.log(`[DOCKER] 停止中のゲストコンテナを再開: ${containerName}`);
      await container.start();
    } else {
      console.log(`[DOCKER] 稼働中のゲストコンテナに再接続: ${containerName}`);
    }
    return container;
  } catch (err) {
    console.log(`[DOCKER] 新規ゲストコンテナを作成: ${containerName}`);
    const container = await docker.createContainer({
      Image: IMAGE_NAME,
      name: containerName,
      Tty: true,
      OpenStdin: true,
      Cmd: ["/bin/bash"],
      HostConfig: {
        Memory: 64 * 1024 * 1024,
        NanoCpus: 500000000,
      },
    });
    await container.start();
    return container;
  }
}

// ==========================================
// 5. WebSocket ターミナル通信（ログイン不要・即時接続）
// ==========================================
wss.on("connection", async (ws, req) => {
  const urlParams = new URL(req.url, `http://${req.headers.host}`).searchParams;
  const guestId = sanitizeGuestId(urlParams.get("guestId"));

  if (!guestId) {
    ws.send("\r\n\x1b[31m[エラー] セッションIDが不正です。ページを再読み込みしてください。\x1b[0m\r\n");
    ws.close();
    return;
  }

  const containerName = `kali-guest-${guestId}`;
  let container;
  let execStream;

  try {
    ws.send(`\r\n\x1b[36m[システム] 専用のKali演習環境を準備中...\x1b[0m\r\n`);
    container = await getOrStartGuestContainer(guestId);

    const exec = await container.exec({
      Cmd: ["/bin/bash", "--rcfile", "/etc/profile.d/restrict.sh"],
      Env: ["TERM=xterm-256color", "PS1=\\u@kali:\\w\\$ "],
      AttachStdin: true,
      AttachStdout: true,
      AttachStderr: true,
      Tty: true,
    });

    execStream = await exec.start({ hijack: true, stdin: true });

    ws.send(`\x1b[32m[接続完了] 演習環境に接続しました！ミッションを開始してください。\x1b[0m\r\n\r\n`);

    execStream.on("data", (chunk) => {
      let data = chunk;
      if (
        data.length >= 8 &&
        (data[0] === 1 || data[0] === 2) &&
        data[1] === 0 &&
        data[2] === 0 &&
        data[3] === 0
      ) {
        data = data.slice(8);
      }
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(data.toString("utf8"));
      }
    });

    ws.on("message", async (message) => {
      const msgStr = message.toString();
      if (execStream && execStream.writable) {
        execStream.write(msgStr);
      }
    });

    // ブラウザを閉じた時はコンテナを削除してクリーンアップ
    ws.on("close", async () => {
      console.log(`[WS切断] ${containerName} が切断しました。コンテナを削除します...`);
      if (execStream) {
        execStream.end();
      }
      try {
        await container.remove({ force: true });
        console.log(`[DOCKER] コンテナ削除完了: ${containerName}`);
      } catch (e) {}
    });
  } catch (err) {
    console.error("Container connection error:", err);
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(`\r\n\x1b[31m[エラー] コンテナの起動に失敗しました: ${err.message}\x1b[0m\r\n`);
      ws.close();
    }
  }
});

const PORT = 8081;
server.listen(PORT, "0.0.0.0", () => {
  console.log(`==================================================`);
  console.log(` 鉄道サイバー防衛 バックエンドサーバー起動 (Port: ${PORT})`);
  console.log(` ログイン不要・即時ゲストコンテナモード: ON`);
  console.log(`==================================================`);
});