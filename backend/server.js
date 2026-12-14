// ==========================================
// 4. 全駅共通「確認ボタン」判定＆正解時自動ファイル移動 API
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

app.post("/api/verify", authenticateToken, async (req, res) => {
  const { stationId, answer = "" } = req.body;
  const config = STATION_CONFIG[stationId];

  if (!config) {
    return res.status(400).json({ error: "無効な駅IDです" });
  }

  try {
    const container = await getOrStartUserContainer(req.user.id);
    const isCorrect = await config.check(container, answer);

    if (!isCorrect) {
      return res.json({ cleared: false, message: config.errorMessage });
    }

    // 正解時：問題ファイルを root 専用の /var/cleared/ へ自動移動（プレイヤーは閲覧・編集不可）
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