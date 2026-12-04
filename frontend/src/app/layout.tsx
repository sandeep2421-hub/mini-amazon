import type { Metadata } from "next";
import React from "react";
import "./globals.css";
import { CartProvider } from "@/components/CartContext";
import { Navbar } from "@/components/Navbar";

export const metadata: Metadata = {
  title: "Mini-Amazon | Microservices & Saga Storefront",
  description:
    "Flagship e-commerce microservices demo featuring Optimistic Locking and the Orchestration Saga Pattern.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark">
      <body className="min-h-screen bg-[#05070e] text-slate-100">
        {/* Ambient radial glassmorphism glow backdrop */}
        <div className="pointer-events-none fixed inset-0 -z-10 bg-radial-glow" />
        <div className="pointer-events-none fixed inset-0 -z-10 bg-[linear-gradient(to_right,#ffffff06_1px,transparent_1px),linear-gradient(to_bottom,#ffffff06_1px,transparent_1px)] bg-[size:48px_48px] [mask-image:radial-gradient(ellipse_75%_60%_at_50%_0%,#000_70%,transparent_100%)]" />

        <CartProvider>
          <Navbar />
          <main className="mx-auto w-full max-w-7xl px-4 pb-20 pt-8 sm:px-6 lg:px-8">
            {children}
          </main>
        </CartProvider>
      </body>
    </html>
  );
}
