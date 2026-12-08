const express = require("express");
const http = require("http");
const WebSocket = require("ws");
const Docker = require("dockerode");
const cors = require("cors");
const Database = require("better-sqlite3");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const path = require("path");

const app = express();
app.use(cors());
app.use(express.json());

const server = http.createServer(app);
const wss = new WebSocket.Server({ server });
const docker = new Docker();

const JWT_SECRET = "railway-cyber-graduation-secret-2026";
const IMAGE_NAME = "railway-kali";

// ==========================================
// 1. SQLite データベースの初期化（自動ファイル生成）
// ==========================================
const db = new Database(path.join(__dirname, "database.sqlite"));

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    current_station INTEGER DEFAULT 0,
    is_cleared INTEGER DEFAULT 0,
    elapsed_seconds INTEGER DEFAULT 0,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );
`);

// 認証ミドルウェア（トークン検証）
function authenticateToken(req, res, next) {
  const authHeader = req.headers["authorization"];
  const token = authHeader && authHeader.split(" ")[1];
  if (!token) return res.status(401).json({ error: "認証トークンがありません" });

  jwt.verify(token, JWT_SECRET, (err, user) => {
    if (err) return res.status(403).json({ error: "トークンが無効です" });
    req.user = user;
    next();
  });
}

// ==========================================
// 2. ユーザー登録・ログイン・途中保存 API
// ==========================================

// 新規ユーザー登録
app.post("/api/register", (req, res) => {
  const { username, password } = req.body;
  if (!username || !password) {
    return res.status(400).json({ error: "ユーザー名とパスワードを入力してください" });
  }
  if (username.length < 2 || password.length < 3) {
    return res.status(400).json({ error: "ユーザー名は2文字以上、パスワードは3文字以上にしてください" });
  }

  try {
    const hash = bcrypt.hashSync(password, 10);
    const stmt = db.prepare("INSERT INTO users (username, password_hash) VALUES (?, ?)");
    const info = stmt.run(username.trim(), hash);

    const token = jwt.sign({ id: info.lastInsertRowid, username: username.trim() }, JWT_SECRET, {
      expiresIn: "7d",
    });

    res.json({
      token,
      user: {
        id: info.lastInsertRowid,
        username: username.trim(),
        current_station: 0,
        is_cleared: false,
        elapsed_seconds: 0,
      },
    });
  } catch (err) {
    if (err.code === "SQLITE_CONSTRAINT_UNIQUE") {
      return res.status(409).json({ error: "そのユーザー名はすでに使われています" });
    }
    console.error("Register error:", err);
    res.status(500).json({ error: "登録中にサーバーエラーが発生しました" });
  }
});

// ログイン（保存された進捗データも一緒に返す）
app.post("/api/login", (req, res) => {
  const { username, password } = req.body;
  if (!username || !password) {
    return res.status(400).json({ error: "ユーザー名とパスワードを入力してください" });
  }

  const user = db.prepare("SELECT * FROM users WHERE username = ?").get(username.trim());
  if (!user || !bcrypt.compareSync(password, user.password_hash)) {
    return res.status(401).json({ error: "ユーザー名またはパスワードが間違っています" });
  }

  const token = jwt.sign({ id: user.id, username: user.username }, JWT_SECRET, {
    expiresIn: "7d",
  });

  res.json({
    token,
    user: {
      id: user.id,
      username: user.username,
      current_station: user.current_station,
      is_cleared: Boolean(user.is_cleared),
      elapsed_seconds: user.elapsed_seconds,
    },
  });
});

// 途中経過の保存（駅クリア時や手動保存）
app.post("/api/progress", authenticateToken, (req, res) => {
  const { current_station, is_cleared, elapsed_seconds } = req.body;
  try {
    db.prepare(
      `UPDATE users 
       SET current_station = ?, is_cleared = ?, elapsed_seconds = ?, updated_at = CURRENT_TIMESTAMP 
       WHERE id = ?`
    ).run(current_station, is_cleared ? 1 : 0, elapsed_seconds || 0, req.user.id);

    res.json({ success: true });
  } catch (err) {
    console.error("Progress save error:", err);
    res.status(500).json({ error: "進捗の保存に失敗しました" });
  }
});

// 最初からやり直す（進捗リセット＆専用コンテナ削除）
app.post("/api/reset", authenticateToken, async (req, res) => {
  const containerName = `kali-user-${req.user.id}`;
  try {
    // 1. DBの進捗を0に戻す
    db.prepare(
      `UPDATE users 
       SET current_station = 0, is_cleared = 0, elapsed_seconds = 0, updated_at = CURRENT_TIMESTAMP 
       WHERE id = ?`
    ).run(req.user.id);

    // 2. 専用コンテナがあれば削除（次回接続時に新品が作られる）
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
// 3. ユーザー専用 Kali コンテナの取得・作成・再開ヘルパー
// ==========================================
async function getOrStartUserContainer(userId) {
  const containerName = `kali-user-${userId}`;
  try {
    const container = docker.getContainer(containerName);
    const info = await container.inspect();
    if (!info.State.Running) {
      console.log(`[DOCKER] 停止中の専用コンテナを再開: ${containerName}`);
      await container.start();
    } else {
      console.log(`[DOCKER] 稼働中の専用コンテナに再接続: ${containerName}`);
    }
    return container;
  } catch (err) {
    // 存在しない場合は新規作成（ラズパイでも軽快に動くようメモリ64MB制限）
    console.log(`[DOCKER] 新規専用コンテナを作成: ${containerName}`);
    const container = await docker.createContainer({
      Image: IMAGE_NAME,
      name: containerName,
      Tty: true,
      OpenStdin: true,
      Cmd: ["/bin/bash"],
      HostConfig: {
        Memory: 64 * 1024 * 1024, // 64MB制限
        NanoCpus: 500000000, // 0.5 CPU制限
      },
    });
    await container.start();
    return container;
  }
}

// ==========================================
// 4. WebSocket ターミナル通信（ユーザー別コンテナ接続）
// ==========================================
wss.on("connection", async (ws, req) => {
  // URLのクエリ (?token=xxx) からユーザーを特定
  const urlParams = new URL(req.url, `http://${req.headers.host}`).searchParams;
  const token = urlParams.get("token");

  if (!token) {
    ws.send("\r\n\x1b[31m[エラー] 認証トークンがありません。ログインし直してください。\x1b[0m\r\n");
    ws.close();
    return;
  }

  let userData;
  try {
    userData = jwt.verify(token, JWT_SECRET);
  } catch (err) {
    ws.send("\r\n\x1b[31m[エラー] ログイン有効期限が切れました。再ログインしてください。\x1b[0m\r\n");
    ws.close();
    return;
  }

  const containerName = `kali-user-${userData.id}`;
  let container;
  let execStream;

  try {
    ws.send(`\r\n\x1b[36m[システム] ${userData.username} 専用のKali環境を準備中...\x1b[0m\r\n`);
    container = await getOrStartUserContainer(userData.id);

    // コンテナ内の bash にアタッチ（exec を使うと切断後の再接続も安全に行える）
    const exec = await container.exec({
      Cmd: ["/bin/bash", "--rcfile", "/etc/profile.d/restrict.sh"],
      Env: ["TERM=xterm-256color", "PS1=\\u@kali:\\w\\$ "],
      AttachStdin: true,
      AttachStdout: true,
      AttachStderr: true,
      Tty: true,
    });

    execStream = await exec.start({ hijack: true, stdin: true });

    ws.send(`\x1b[32m[接続完了] ${userData.username} 専用環境に接続しました（作業内容は自動保存されます）\x1b[0m\r\n\r\n`);

    // コンテナからの出力をブラウザへ送信（先頭の8バイトヘッダーが付いていたら除去）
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

    // ブラウザからの入力・コマンド処理
    ws.on("message", async (message) => {
      const msgStr = message.toString();

      // JSON形式の制御メッセージ判定
      if (msgStr.startsWith("{")) {
        try {
          const parsed = JSON.parse(msgStr);
          if (parsed.type === "check_station5") {
            const checkExec = await container.exec({
              Cmd: ["cat", "/railway/station5/status.txt"],
              AttachStdout: true,
              AttachStderr: true,
            });
            const checkStream = await checkExec.start();
            let output = "";
            checkStream.on("data", (d) => (output += d.toString("utf8")));
            checkStream.on("end", () => {
              const isSafe = output.includes("SAFE");
              ws.send(JSON.stringify({ type: "station5_result", cleared: isSafe }));
            });
            return;
          }
        } catch (e) {
          // JSONでなければ通常のキー入力として処理
        }
      }

      if (execStream && execStream.writable) {
        execStream.write(msgStr);
      }
    });

    // ブラウザを閉じた時はコンテナを削除せず「一時停止（stop）」して途中保存！
    ws.on("close", async () => {
      console.log(`[WS切断] ${userData.username} が切断しました。コンテナを一時停止して保存します...`);
      if (execStream) {
        execStream.end();
      }
      try {
        await container.stop({ t: 1 });
        console.log(`[DOCKER] 一時停止完了（状態保存済）: ${containerName}`);
      } catch (e) {
        // すでに停止している場合などは無視
      }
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
  console.log(` ユーザー認証・SQLite途中保存・専用コンテナ管理: ON`);
  console.log(`==================================================`);
});