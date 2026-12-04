"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { ArrowRight, Cpu, RefreshCw, ShieldCheck, Zap } from "lucide-react";
import { toast } from "sonner";
import { fetchProducts } from "@/lib/api";
import { Product } from "@/lib/types";
import { ProductCard } from "@/components/ProductCard";
import { ProductGridSkeleton } from "@/components/Skeletons";

export default function StorefrontPage() {
  const [products, setProducts] = useState<Product[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [selectedCategory, setSelectedCategory] = useState<string>("All");
  const [error, setError] = useState<string | null>(null);

  const loadProducts = useCallback(async (showSpinner = false) => {
    if (showSpinner) setIsRefreshing(true);
    setError(null);
    try {
      const data = await fetchProducts();
      setProducts(data.products);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Failed to reach Inventory-Service";
      setError(msg);
      toast.error("Inventory-Service Offline", { description: msg });
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadProducts(false);
  }, [loadProducts]);

  const categories = useMemo(() => {
    const unique = Array.from(new Set(products.map((p) => p.category)));
    return ["All", ...unique];
  }, [products]);

  const filteredProducts = useMemo(() => {
    if (selectedCategory === "All") return products;
    return products.filter((p) => p.category === selectedCategory);
  }, [products, selectedCategory]);

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45, ease: "easeOut" }}
      className="space-y-8"
    >
      {/* Hero Banner */}
      <section className="glass-panel relative overflow-hidden rounded-3xl p-6 sm:p-8">
        <div className="pointer-events-none absolute -right-16 -top-16 h-64 w-64 rounded-full bg-sky-500/15 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-16 left-1/3 h-56 w-56 rounded-full bg-purple-500/15 blur-3xl" />

        <div className="relative flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
          <div className="max-w-2xl space-y-3">
            <div className="inline-flex items-center gap-2 rounded-full border border-sky-400/25 bg-sky-400/10 px-3 py-1 text-xs font-semibold text-sky-300">
              <Zap className="h-3.5 w-3.5" />
              Live Microservices Architecture • Ports 8001 &amp; 8002
            </div>
            <h1 className="text-3xl font-bold tracking-tight text-white sm:text-4xl">
              Next-Gen Hardware, Backed by{" "}
              <span className="bg-gradient-to-r from-sky-300 via-indigo-300 to-purple-300 bg-clip-text text-transparent">
                Saga Transactions
              </span>
            </h1>
            <p className="text-sm leading-relaxed text-slate-300 sm:text-base">
              Every checkout orchestrates optimistic-locked inventory reservations
              and payments across isolated MySQL databases. Try adding the{" "}
              <span className="font-semibold text-red-300">
                0-stock UltraView OLED Monitor
              </span>{" "}
              to trigger an automatic compensating rollback.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              onClick={() => loadProducts(true)}
              disabled={isRefreshing}
              className="glass-panel-hover inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-medium text-slate-200"
            >
              <RefreshCw
                className={`h-4 w-4 text-sky-300 ${isRefreshing ? "animate-spin" : ""}`}
              />
              Sync Stock
            </button>
            <Link
              href="/orders"
              className="inline-flex items-center gap-2 rounded-xl border border-indigo-400/30 bg-indigo-500/20 px-4 py-2.5 text-sm font-semibold text-indigo-100 transition-all hover:bg-indigo-500/30 hover:shadow-[0_0_20px_rgba(99,102,241,0.35)]"
            >
              <ShieldCheck className="h-4 w-4" />
              Inspect Saga Timeline
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </section>

      {/* Category Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2">
          {categories.map((cat) => {
            const active = selectedCategory === cat;
            return (
              <button
                key={cat}
                onClick={() => setSelectedCategory(cat)}
                className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold transition-all ${
                  active
                    ? "border border-sky-400/40 bg-sky-500/20 text-sky-100 shadow-[0_0_16px_rgba(56,189,248,0.2)]"
                    : "border border-white/10 bg-white/5 text-slate-300 hover:bg-white/10 hover:text-white"
                }`}
              >
                {cat}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2 text-xs text-slate-400">
          <Cpu className="h-3.5 w-3.5 text-emerald-400" />
          <span>
            Showing {filteredProducts.length} product
            {filteredProducts.length === 1 ? "" : "s"} from Inventory-Service
          </span>
        </div>
      </div>

      {/* Product Grid / Skeleton / Error */}
      {isLoading ? (
        <ProductGridSkeleton />
      ) : error ? (
        <div className="glass-panel rounded-2xl border-red-500/30 bg-red-500/10 p-8 text-center">
          <p className="text-lg font-semibold text-red-200">
            Unable to load catalog from Inventory-Service
          </p>
          <p className="mt-1 text-sm text-red-300/80">{error}</p>
          <button
            onClick={() => loadProducts(true)}
            className="mt-4 rounded-xl border border-red-400/30 bg-red-500/20 px-4 py-2 text-sm font-medium text-red-100 hover:bg-red-500/30"
          >
            Retry Connection
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
          {filteredProducts.map((product, idx) => (
            <ProductCard key={product.id} product={product} index={idx} />
          ))}
        </div>
      )}
    </motion.div>
  );
}
