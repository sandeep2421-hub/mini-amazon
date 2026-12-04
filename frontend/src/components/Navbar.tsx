"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import { GitBranch, ShoppingBag, ShoppingCart, Sparkles } from "lucide-react";
import { useCart } from "./CartContext";

const navLinks = [
  { href: "/", label: "Storefront", icon: ShoppingBag },
  { href: "/cart", label: "Cart & Checkout", icon: ShoppingCart },
  { href: "/orders", label: "Saga Timeline", icon: GitBranch },
];

export function Navbar() {
  const pathname = usePathname();
  const { cartCount } = useCart();

  return (
    <header className="sticky top-4 z-50 mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">
      <nav className="glass-panel flex items-center justify-between rounded-2xl px-4 py-3 sm:px-6">
        {/* Brand */}
        <Link href="/" className="group flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-sky-400/25 via-indigo-500/25 to-purple-500/25 border border-white/15 shadow-inner transition-transform duration-300 group-hover:scale-105">
            <Sparkles className="h-5 w-5 text-sky-300" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-base font-bold tracking-tight text-white sm:text-lg">
                Mini-Amazon
              </span>
              <span className="hidden rounded-full border border-sky-400/30 bg-sky-400/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-sky-300 sm:inline-block">
                Saga Edition
              </span>
            </div>
            <p className="hidden text-xs text-slate-400 sm:block">
              Microservices • Optimistic Locking • Distributed Rollback
            </p>
          </div>
        </Link>

        {/* Navigation Links */}
        <div className="flex items-center gap-1.5 sm:gap-2">
          {navLinks.map((link) => {
            const Icon = link.icon;
            const isActive = pathname === link.href;
            const isCart = link.href === "/cart";

            return (
              <Link
                key={link.href}
                href={link.href}
                className={`relative flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-medium transition-all duration-200 sm:px-4 ${
                  isActive
                    ? "text-white bg-white/10 border border-white/15 shadow-sm"
                    : "text-slate-300 hover:text-white hover:bg-white/5 border border-transparent"
                }`}
              >
                <Icon className="h-4 w-4 text-sky-300" />
                <span className="hidden md:inline">{link.label}</span>

                {isCart && (
                  <AnimatePresence mode="popLayout">
                    <motion.span
                      key={cartCount}
                      initial={{ scale: 0.7, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      exit={{ scale: 0.7, opacity: 0 }}
                      transition={{ type: "spring", stiffness: 400, damping: 20 }}
                      className={`inline-flex min-w-[1.35rem] items-center justify-center rounded-full px-1.5 py-0.5 text-xs font-bold ${
                        cartCount > 0
                          ? "bg-sky-400 text-slate-950 shadow-[0_0_12px_rgba(56,189,248,0.6)]"
                          : "bg-white/10 text-slate-300"
                      }`}
                    >
                      {cartCount}
                    </motion.span>
                  </AnimatePresence>
                )}
              </Link>
            );
          })}
        </div>
      </nav>
    </header>
  );
}
