FROM kalilinux/kali-rolling

# 必要な最小限のパッケージだけ確認・追加
RUN apt-get update && apt-get install -y --no-install-recommends \
    bash \
    coreutils \
    grep \
    && rm -rf /var/lib/apt/lists/*

# 一般ユーザー（player）の作成（chmodミッションを機能させるため必須）
RUN useradd -m -s /bin/bash player

# 鉄道ミッション用ディレクトリの作成
RUN mkdir -p /railway/station1 /railway/station2 /railway/station3 /railway/station4 /railway/station5

# 第1駅：パスコード確認
RUN echo "TRAIN-01" > /railway/station1/passcode.txt

# 第2駅：ログ調査
RUN printf "2026-11-30 10:01:12 INFO: login success (user: yamada)\n\
2026-11-30 10:02:45 INFO: login success (user: sato)\n\
2026-11-30 10:03:10 ERROR: unauthorized access (user: hacker99)\n\
2026-11-30 10:04:01 INFO: login success (user: suzuki)\n" > /railway/station2/access.log

# 第3駅：隠しファイル
RUN echo "SECRET-777" > /railway/station3/.hidden_key

# 第4駅：権限ロック
RUN echo "SAFE-404" > /railway/station4/lock.txt && chmod 000 /railway/station4/lock.txt

# 第5駅：ステータス書き換え
RUN echo "DANGER" > /railway/station5/status.txt

# 所有者をplayerに設定
RUN chown -R player:player /railway

# ログイン時の初期ユーザーと作業ディレクトリ
USER player
WORKDIR /railway

# コンテナを維持
CMD ["tail", "-f", "/dev/null"]