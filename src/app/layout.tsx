// @ts-nocheck
import "@xterm/xterm/css/xterm.css";
import "./globals.css";
import React from 'react';

export const metadata = {
  title: 'サイバー防衛線 - 鉄道セキュリティ演習',
  description: '鉄道制御システムを題材にした教育用CTF演習',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="ja">
      <body>
        {children}
      </body>
    </html>
  );
}
