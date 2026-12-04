"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import {
  AlertOctagon,
  ArrowRight,
  CheckCircle2,
  CreditCard,
  Loader2,
  Minus,
  Plus,
  RotateCcw,
  ShoppingBag,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import {
  CheckoutSagaError,
  DEMO_USER_ID,
  checkoutCart,
  formatCurrency,
  removeCartItem,
  updateCartItemQuantity,
} from "@/lib/api";
import { CheckoutSuccessResponse, SagaRollbackDetail } from "@/lib/types";
import { useCart } from "@/components/CartContext";
import { CartSkeleton } from "@/components/Skeletons";

export default function CartPage() {
  const { cart, isCartLoading, setCart, refreshCart } = useCart();
  const [busyProductId, setBusyProductId] = useState<number | null>(null);
  const [isCheckingOut, setIsCheckingOut] = useState(false);
  const [simulatePaymentFailure, setSimulatePaymentFailure] = useState(false);
  const [rollbackBanner, setRollbackBanner] = useState<SagaRollbackDetail | null>(null);
  const [checkoutSuccess, setCheckoutSuccess] = useState<CheckoutSuccessResponse | null>(null);

  useEffect(() => {
    refreshCart();
  }, [refreshCart]);

  const handleQuantityChange = async (productId: number, newQty: number) => {
    if (newQty < 1) return;
    setBusyProductId(productId);
    try {
      const updated = await updateCartItemQuantity(productId, newQty, DEMO_USER_ID);
      setCart(updated);
    } catch (err) {
      toast.error("Failed to update quantity", {
        description: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setBusyProductId(null);
    }
  };

  const handleRemove = async (productId: number, name: string) => {
    setBusyProductId(productId);
    try {
      const res = await removeCartItem(productId, DEMO_USER_ID);
      setCart(res.cart);
      toast.info(`Removed "${name}" from cart`);
    } catch (err) {
      toast.error("Failed to remove item", {
        description: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setBusyProductId(null);
    }
  };

  const handleCheckout = async () => {
    setIsCheckingOut(true);
    setRollbackBanner(null);
    setCheckoutSuccess(null);

    try {
      const result = await checkoutCart({
        userId: DEMO_USER_ID,
        paymentMethod: "CARD",
        simulatePaymentFailure,
      });

      setCheckoutSuccess(result);
      await refreshCart();

      toast.success(`Order #${result.order.id} Confirmed!`, {
        description: `Payment ref: ${result.payment_transaction_ref || "Settled"}. Stock permanently deducted.`,
      });
    } catch (err) {
      if (err instanceof CheckoutSagaError && err.rollback) {
        setRollbackBanner(err.rollback);
        await refreshCart();

        toast.error(`Checkout Rolled Back (Order #${err.rollback.order_id})`, {
          description: `${err.rollback.reason} — Cart items were automatically restored.`,
          duration: 6000,
        });
      } else {
        toast.error("Checkout Failed", {
          description: err instanceof Error ? err.message : "Unexpected error",
        });
      }
    } finally {
      setIsCheckingOut(false);
    }
  };

  const items = cart?.items ?? [];

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, ease: "easeOut" }}
      className="space-y-8"
    >
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-white">
            Cart &amp; Saga Checkout
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Powered by <code className="text-sky-300">order-service</code> (`POST /checkout`)
          </p>
        </div>
        <Link
          href="/"
          className="glass-panel-hover inline-flex items-center gap-2 self-start rounded-xl px-4 py-2 text-sm font-medium text-slate-200"
        >
          <ShoppingBag className="h-4 w-4 text-sky-300" />
          Continue Shopping
        </Link>
      </div>

      {/* Saga Rollback Alert Banner (409 Conflict / Compensating Transaction) */}
      <AnimatePresence>
        {rollbackBanner && (
          <motion.div
            initial={{ opacity: 0, y: -12, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -12 }}
            className="glass-panel rounded-2xl border-red-500/40 bg-red-500/10 p-6 shadow-[0_0_32px_rgba(239,68,68,0.18)]"
          >
            <div className="flex flex-col justify-between gap-5 lg:flex-row lg:items-center">
              <div className="flex items-start gap-4">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-red-400/30 bg-red-500/20">
                  <AlertOctagon className="h-6 w-6 text-red-300" />
                </div>
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-lg font-bold text-red-100">
                      Saga Compensating Transaction Executed
                    </h2>
                    <span className="rounded-full border border-red-400/40 bg-red-500/20 px-2.5 py-0.5 text-xs font-semibold text-red-200">
                      Order #{rollbackBanner.order_id}: {rollbackBanner.order_status}
                    </span>
                    <span className="rounded-full border border-amber-400/40 bg-amber-500/20 px-2.5 py-0.5 text-xs font-semibold text-amber-200">
                      Saga: {rollbackBanner.saga_status}
                    </span>
                  </div>
                  <p className="text-sm text-red-200/90">
                    <span className="font-semibold">Failure Reason:</span>{" "}
                    {rollbackBanner.reason}
                  </p>
                  <p className="flex items-center gap-1.5 text-xs text-slate-300">
                    <RotateCcw className="h-3.5 w-3.5 text-amber-300" />
                    Released {rollbackBanner.released_reservations} partial reservation(s)
                    &amp; automatically restored your cart items from the order snapshot.
                  </p>
                </div>
              </div>

              <Link
                href="/orders"
                className="inline-flex shrink-0 items-center gap-2 rounded-xl border border-red-400/40 bg-red-500/20 px-4 py-2.5 text-sm font-semibold text-red-100 transition-all hover:bg-red-500/30"
              >
                View Saga Timeline
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Checkout Success Banner */}
      <AnimatePresence>
        {checkoutSuccess && (
          <motion.div
            initial={{ opacity: 0, y: -12, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -12 }}
            className="glass-panel rounded-2xl border-emerald-500/40 bg-emerald-500/10 p-6 shadow-[0_0_32px_rgba(16,185,129,0.18)]"
          >
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
              <div className="flex items-start gap-4">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-emerald-400/30 bg-emerald-500/20">
                  <CheckCircle2 className="h-6 w-6 text-emerald-300" />
                </div>
                <div>
                  <h2 className="text-lg font-bold text-emerald-100">
                    Order #{checkoutSuccess.order.id} Confirmed!
                  </h2>
                  <p className="text-sm text-emerald-200/80">
                    Payment Ref:{" "}
                    <span className="font-mono">
                      {checkoutSuccess.payment_transaction_ref || "N/A"}
                    </span>{" "}
                    • Total: {formatCurrency(checkoutSuccess.order.total_amount)}
                  </p>
                </div>
              </div>
              <Link
                href="/orders"
                className="inline-flex items-center gap-2 rounded-xl border border-emerald-400/40 bg-emerald-500/20 px-4 py-2.5 text-sm font-semibold text-emerald-100 hover:bg-emerald-500/30"
              >
                Inspect Saga Timeline
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main Content */}
      {isCartLoading ? (
        <CartSkeleton />
      ) : items.length === 0 ? (
        <div className="glass-panel rounded-3xl p-12 text-center">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl border border-white/10 bg-white/5">
            <ShoppingBag className="h-8 w-8 text-slate-400" />
          </div>
          <h2 className="mt-4 text-xl font-semibold text-white">Your cart is empty</h2>
          <p className="mt-2 text-sm text-slate-400">
            Add hardware from the storefront to test both normal checkout and Saga
            rollbacks.
          </p>
          <Link
            href="/"
            className="mt-6 inline-flex items-center gap-2 rounded-xl border border-sky-400/30 bg-sky-500/20 px-5 py-2.5 text-sm font-semibold text-sky-100 hover:bg-sky-500/30"
          >
            Browse Storefront
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-3">
          {/* Cart Items */}
          <div className="space-y-4 lg:col-span-2">
            <AnimatePresence>
              {items.map((item) => {
                const isBusy = busyProductId === item.product_id;
                return (
                  <motion.div
                    key={item.id}
                    layout
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, x: -24 }}
                    className="glass-panel flex flex-col justify-between gap-4 rounded-2xl p-5 sm:flex-row sm:items-center"
                  >
                    <div>
                      <h3 className="text-base font-semibold text-white">
                        {item.product_name}
                      </h3>
                      <p className="mt-1 text-sm text-slate-400">
                        Unit Price: {formatCurrency(item.unit_price)} • Product ID #
                        {item.product_id}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-4">
                      {/* Quantity Controls */}
                      <div className="flex items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-2 py-1">
                        <button
                          onClick={() =>
                            handleQuantityChange(item.product_id, item.quantity - 1)
                          }
                          disabled={isBusy || item.quantity <= 1}
                          className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10 disabled:opacity-40"
                          aria-label="Decrease quantity"
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </button>
                        <span className="min-w-[1.5rem] text-center text-sm font-semibold text-white">
                          {item.quantity}
                        </span>
                        <button
                          onClick={() =>
                            handleQuantityChange(item.product_id, item.quantity + 1)
                          }
                          disabled={isBusy}
                          className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10 disabled:opacity-40"
                          aria-label="Increase quantity"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      <div className="min-w-[5.5rem] text-right">
                        <p className="text-xs text-slate-400">Subtotal</p>
                        <p className="text-base font-bold text-white">
                          {formatCurrency(item.subtotal)}
                        </p>
                      </div>

                      <button
                        onClick={() => handleRemove(item.product_id, item.product_name)}
                        disabled={isBusy}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-red-400/25 bg-red-500/10 px-3 py-2 text-xs font-semibold text-red-200 transition-colors hover:bg-red-500/20 disabled:opacity-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Remove
                      </button>
                    </div>
                  </motion.div>
                );
              })}
            </AnimatePresence>
          </div>

          {/* Checkout Summary Panel */}
          <div className="glass-panel h-fit rounded-2xl p-6 space-y-5">
            <h2 className="text-xl font-bold text-white">Order Summary</h2>

            <div className="space-y-3 border-b border-white/10 pb-4 text-sm">
              <div className="flex justify-between text-slate-300">
                <span>Items ({cart?.total_items ?? 0})</span>
                <span>{formatCurrency(cart?.total_amount ?? 0)}</span>
              </div>
              <div className="flex justify-between text-slate-300">
                <span>Payment Method</span>
                <span className="inline-flex items-center gap-1.5 font-medium text-white">
                  <CreditCard className="h-4 w-4 text-sky-300" />
                  CARD
                </span>
              </div>
              <div className="flex justify-between text-slate-300">
                <span>Saga Orchestration</span>
                <span className="text-emerald-300 font-medium">Enabled</span>
              </div>
            </div>

            <div className="flex items-center justify-between">
              <span className="text-base font-medium text-slate-300">Total</span>
              <span className="text-2xl font-bold text-white">
                {formatCurrency(cart?.total_amount ?? 0)}
              </span>
            </div>

            {/* Optional Payment Failure Simulation Toggle for Demos */}
            <label className="flex cursor-pointer items-center justify-between rounded-xl border border-white/10 bg-white/[0.03] px-3.5 py-2.5 text-xs text-slate-300">
              <span>Simulate Payment Gateway Failure</span>
              <input
                type="checkbox"
                checked={simulatePaymentFailure}
                onChange={(e) => setSimulatePaymentFailure(e.target.checked)}
                className="h-4 w-4 accent-sky-400"
              />
            </label>

            <motion.button
              whileTap={{ scale: 0.98 }}
              onClick={handleCheckout}
              disabled={isCheckingOut}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-sky-500 via-indigo-500 to-purple-500 px-5 py-3.5 text-base font-bold text-white shadow-[0_0_24px_rgba(56,189,248,0.35)] transition-all hover:brightness-110 disabled:opacity-60"
            >
              {isCheckingOut ? (
                <>
                  <Loader2 className="h-5 w-5 animate-spin" />
                  Running Checkout Saga...
                </>
              ) : (
                <>
                  Proceed to Checkout
                  <ArrowRight className="h-5 w-5" />
                </>
              )}
            </motion.button>
          </div>
        </div>
      )}
    </motion.div>
  );
}
