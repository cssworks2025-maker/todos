import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "my-todo",
  description: "깔끔한 다크 모드 투두 앱",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ko" className="dark">
      <body className="antialiased bg-[var(--background)] text-[var(--foreground)] min-h-screen font-sans">
        {children}
      </body>
    </html>
  );
}
