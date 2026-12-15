import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "Dune Duel — a little game, a lot of rivalry",
  description: "Play Tic-Tac-Toe, find your people, and settle friendly rivalries in Dune Duel.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
