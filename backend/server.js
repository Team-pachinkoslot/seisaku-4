const WebSocket = require('ws');
const { spawn, exec } = require('child_process');

const wss = new WebSocket.Server({ port: 8080 });
console.log('WebSocketサーバー起動中 (Port: 8080)...');

wss.on('connection', (ws) => {
  const containerName = `ctf-player-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
  console.log(`[新規接続] コンテナ起動: ${containerName}`);

  // 1人1コンテナ起動（メモリ128MB, CPU 0.5制限）
  // scriptコマンドを使うことで、ブラウザ上でもプロンプト(player@...: $)が綺麗に表示されます
  const docker = spawn('docker', [
    'run', '--rm', '-i',
    '--name', containerName,
    '--memory', '128m',
    '--cpus', '0.5',
    'railway-kali',
    'script', '-q', '-c', '/bin/bash', '/dev/null'
  ]);

  // コンテナからの出力をブラウザのターミナルへ送信
  docker.stdout.on('data', (data) => {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'terminal', data: data.toString() }));
    }
  });

  docker.stderr.on('data', (data) => {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'terminal', data: data.toString() }));
    }
  });

  // ブラウザからのメッセージ受信
  ws.on('message', (rawMessage) => {
    const msgStr = rawMessage.toString();

    // JSON形式の制御コマンド（第5駅のクリア判定リクエストなど）かチェック
    try {
      const parsed = JSON.parse(msgStr);
      if (parsed.type === 'check_station5') {
        // 第5駅の status.txt の中身を確認する
        exec(`docker exec ${containerName} cat /railway/station5/status.txt`, (err, stdout) => {
          const isSafe = !err && stdout.trim() === 'SAFE';
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: 'station5_result', cleared: isSafe }));
          }
        });
        return;
      }
    } catch (e) {
      // JSONでない場合は通常のターミナルキー入力として扱う
    }

    // 通常のキー入力をコンテナのbashへ流し込む
    docker.stdin.write(msgStr);
  });

  // ブラウザを閉じたらコンテナを即削除
  ws.on('close', () => {
    console.log(`[切断] コンテナ削除: ${containerName}`);
    spawn('docker', ['rm', '-f', containerName]);
  });
});