"use client";

import React, { useState } from "react";
import { motion } from "framer-motion";
import { AlertTriangle, Check, Loader2, Package, Plus } from "lucide-react";
import { toast } from "sonner";
import { addToCart, DEMO_USER_ID, formatCurrency } from "@/lib/api";
import { Product } from "@/lib/types";
import { useCart } from "./CartContext";

interface ProductCardProps {
  product: Product;
  index: number;
}

export function ProductCard({ product, index }: ProductCardProps) {
  const { setCart } = useCart();
  const [isAdding, setIsAdding] = useState(false);
  const [justAdded, setJustAdded] = useState(false);

  const isCriticalStock = product.available_stock === 0 || product.available_stock === 1;
  const isOutOfStock = product.available_stock === 0;

  const handleAddToCart = async () => {
    setIsAdding(true);
    try {
      const updatedCart = await addToCart(product.id, 1, DEMO_USER_ID);
      setCart(updatedCart);
      setJustAdded(true);
      setTimeout(() => setJustAdded(false), 1200);

      if (isOutOfStock) {
        toast.warning(`Added "${product.name}" (0 stock) to cart`, {
          description:
            "This item is out of stock — checkout will trigger a 409 Saga Rollback!",
        });
      } else {
        toast.success(`Added "${product.name}" to cart`, {
          description: `Cart now has ${updatedCart.total_items} item(s).`,
        });
      }
    } catch (err) {
      toast.error("Could not add item to cart", {
        description: err instanceof Error ? err.message : "Order-Service unreachable",
      });
    } finally {
      setIsAdding(false);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 24 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, delay: index * 0.06, ease: "easeOut" }}
      whileHover={{ y: -4, scale: 1.015 }}
      className="glass-panel-hover group flex flex-col overflow-hidden rounded-2xl"
    >
      {/* Image Header */}
      <div className="relative h-48 w-full overflow-hidden bg-slate-900/80">
        {product.image_url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={product.image_url}
            alt={product.name}
            className="h-full w-full object-cover opacity-85 transition-transform duration-500 group-hover:scale-105 group-hover:opacity-100"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center">
            <Package className="h-12 w-12 text-slate-600" />
          </div>
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-[#05070e] via-[#05070e]/30 to-transparent" />

        {/* Category Pill */}
        <span className="absolute left-3 top-3 rounded-full border border-white/15 bg-black/50 px-3 py-1 text-xs font-medium text-slate-200 backdrop-blur-md">
          {product.category}
        </span>

        {/* Stock Badge (Red highlight if 0 or 1) */}
        <span
          className={`absolute right-3 top-3 inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold backdrop-blur-md ${
            isCriticalStock
              ? "border-red-500/40 bg-red-500/20 text-red-200 shadow-[0_0_16px_rgba(239,68,68,0.25)]"
              : "border-emerald-400/30 bg-emerald-500/15 text-emerald-200"
          }`}
        >
          {isCriticalStock && <AlertTriangle className="h-3.5 w-3.5 text-red-400" />}
          {isOutOfStock
            ? "Stock: 0 (Saga Test)"
            : product.available_stock === 1
            ? "Stock: 1 left!"
            : `Stock: ${product.available_stock}`}
        </span>
      </div>

      {/* Content */}
      <div className="flex flex-1 flex-col justify-between p-5">
        <div>
          <div className="flex items-start justify-between gap-2">
            <h3 className="text-lg font-semibold leading-snug text-white group-hover:text-sky-200 transition-colors">
              {product.name}
            </h3>
          </div>
          <p className="mt-1 font-mono text-[11px] text-slate-400">
            SKU: {product.sku} • v{product.version}
          </p>
          <p className="mt-2.5 line-clamp-2 text-sm leading-relaxed text-slate-300/90">
            {product.description}
          </p>
        </div>

        <div className="mt-5 flex items-center justify-between border-t border-white/10 pt-4">
          <div>
            <p className="text-[11px] uppercase tracking-wider text-slate-400">Price</p>
            <p className="text-xl font-bold text-white">
              {formatCurrency(product.price)}
            </p>
          </div>

          <motion.button
            whileTap={{ scale: 0.96 }}
            onClick={handleAddToCart}
            disabled={isAdding}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition-all duration-200 disabled:opacity-60 ${
              isOutOfStock
                ? "border border-red-400/30 bg-red-500/15 text-red-200 hover:bg-red-500/25"
                : justAdded
                ? "border border-emerald-400/40 bg-emerald-500/20 text-emerald-200"
                : "border border-sky-400/30 bg-sky-500/20 text-sky-100 hover:bg-sky-500/30 hover:shadow-[0_0_20px_rgba(56,189,248,0.3)]"
            }`}
          >
            {isAdding ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : justAdded ? (
              <Check className="h-4 w-4" />
            ) : (
              <Plus className="h-4 w-4" />
            )}
            <span>
              {isAdding
                ? "Adding..."
                : justAdded
                ? "Added"
                : isOutOfStock
                ? "Add (Test Rollback)"
                : "Add to Cart"}
            </span>
          </motion.button>
        </div>
      </div>
    </motion.div>
  );
}
