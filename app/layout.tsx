import type { Metadata } from "next";
import NativeStyles from "@/components/NativeStyles";
import "./globals.css";

export const metadata: Metadata = {
  title: "2048",
  description: "Join the tiles and reach 2048.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en">
      <body><NativeStyles>{children}</NativeStyles></body>
    </html>
  );
}
