import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "대화 공방 — 대화 JSON 빌더",
  description: "대화를 작성하고 게임용 JSON 파일을 바로 만드는 브라우저 기반 에디터",
  icons: { icon: "/favicon.svg", shortcut: "/favicon.svg" },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="ko">
      <body>{children}</body>
    </html>
  );
}
