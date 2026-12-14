FROM kalilinux/kali-rolling

# 必要な基本パッケージのインストール
RUN apt-get update && apt-get install -y --no-install-recommends \
    coreutils \
    grep \
    findutils \
    && rm -rf /var/lib/apt/lists/*

# プレイヤーユーザーの作成（ホームディレクトリ付き）
RUN useradd -m -s /bin/bash player

# 1. 全駅のディレクトリ作成・ミッションファイル配置（/railway の中には cleared を作らない）
RUN mkdir -p /railway/station1 /railway/station2 /railway/station3 /railway/station4 /railway/station5 && \
    echo "TRAIN-01" > /railway/station1/passcode.txt && \
    echo -e "192.168.1.10 INFO user=admin\n192.168.1.45 ERROR user=ghost_rider\n192.168.1.12 INFO user=staff" > /railway/station2/access.log && \
    echo "RELAY-99" > /railway/station3/.secret_key && \
    echo "CTRL-777" > /railway/station4/lock.txt && \
    echo "DANGER" > /railway/station5/status.txt

# 2. プレイヤーからは見えない格納庫（/var/cleared）を root 専用（700）で作成
RUN mkdir -p /var/cleared && \
    chown root:root /var/cleared && \
    chmod 700 /var/cleared

# 3. /railway の権限設定（station4/lock.txt は 000 に設定）
RUN chown -R player:player /railway && \
    chmod -R 755 /railway && \
    chmod 000 /railway/station4/lock.txt

# 4. 許可するコマンドだけを格納する専用binディレクトリを作成
RUN mkdir -p /usr/local/restricted-bin && \
    for cmd in ls cat grep echo head tail find clear realpath chmod; do \
      target=$(which $cmd 2>/dev/null) && ln -s "$target" "/usr/local/restricted-bin/$cmd" || true; \
    done

# 5. /railway 以外のフォルダへ移動できない専用 cd 関数と制限付き環境を設定
RUN echo 'export PATH=/usr/local/restricted-bin' > /etc/profile.d/restrict.sh && \
    echo 'cd() { \
      target="${1:-/railway}"; \
      resolved=$(realpath -m "$target" 2>/dev/null); \
      case "$resolved" in \
        /railway|/railway/*) builtin cd "$resolved" ;; \
        *) echo "⛔ エラー: /railway 以外のディレクトリ（~ や / など）への移動は禁止されています" ;; \
      esac; \
    }' >> /etc/profile.d/restrict.sh

# 6. ログイン時の初期ユーザーと作業ディレクトリ
USER player
WORKDIR /railway

# 7. コンテナを維持
CMD ["tail", "-f", "/dev/null"]