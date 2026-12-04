"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  GitBranch,
  PlayCircle,
  RefreshCw,
  RotateCcw,
  ShoppingBag,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { DEMO_USER_ID, fetchOrders, formatCurrency } from "@/lib/api";
import { Order, SagaLog } from "@/lib/types";
import { OrdersSkeleton } from "@/components/Skeletons";

function StepIcon({ status }: { status: SagaLog["status"] }) {
  switch (status) {
    case "SUCCEEDED":
      return <CheckCircle2 className="h-5 w-5 text-emerald-400" />;
    case "FAILED":
      return <XCircle className="h-5 w-5 text-red-400" />;
    case "COMPENSATED":
      return <RotateCcw className="h-5 w-5 text-amber-400" />;
    case "STARTED":
    default:
      return <PlayCircle className="h-5 w-5 text-sky-400" />;
  }
}

function stepBadgeClass(status: SagaLog["status"]) {
  switch (status) {
    case "SUCCEEDED":
      return "border-emerald-400/30 bg-emerald-500/15 text-emerald-200";
    case "FAILED":
      return "border-red-400/30 bg-red-500/15 text-red-200";
    case "COMPENSATED":
      return "border-amber-400/30 bg-amber-500/15 text-amber-200";
    case "STARTED":
    default:
      return "border-sky-400/30 bg-sky-500/15 text-sky-200";
  }
}

export default function OrdersSagaTimelinePage() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const loadOrders = useCallback(async (spinner = false) => {
    if (spinner) setIsRefreshing(true);
    try {
      const data = await fetchOrders(DEMO_USER_ID);
      setOrders(data);
    } catch (err) {
      toast.error("Failed to fetch Saga history", {
        description: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadOrders(false);
  }, [loadOrders]);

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
          <div className="inline-flex items-center gap-2 rounded-full border border-purple-400/25 bg-purple-400/10 px-3 py-1 text-xs font-semibold text-purple-200">
            <GitBranch className="h-3.5 w-3.5" />
            Distributed Transaction Audit Trail
          </div>
          <h1 className="mt-2 text-3xl font-bold tracking-tight text-white">
            Order History &amp; Saga Timeline
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Live execution steps from <code className="text-sky-300">saga_logs</code> —
            inspecting confirmations and compensating rollbacks.
          </p>
        </div>

        <button
          onClick={() => loadOrders(true)}
          disabled={isRefreshing}
          className="glass-panel-hover inline-flex items-center gap-2 self-start rounded-xl px-4 py-2.5 text-sm font-medium text-slate-200"
        >
          <RefreshCw
            className={`h-4 w-4 text-sky-300 ${isRefreshing ? "animate-spin" : ""}`}
          />
          Refresh Logs
        </button>
      </div>

      {/* Orders List */}
      {isLoading ? (
        <OrdersSkeleton />
      ) : orders.length === 0 ? (
        <div className="glass-panel rounded-3xl p-12 text-center">
          <Clock className="mx-auto h-12 w-12 text-slate-500" />
          <h2 className="mt-4 text-xl font-semibold text-white">No orders recorded yet</h2>
          <p className="mt-2 text-sm text-slate-400">
            Run a checkout from the Storefront to inspect the live Saga Timeline here.
          </p>
          <Link
            href="/"
            className="mt-6 inline-flex items-center gap-2 rounded-xl border border-sky-400/30 bg-sky-500/20 px-5 py-2.5 text-sm font-semibold text-sky-100 hover:bg-sky-500/30"
          >
            <ShoppingBag className="h-4 w-4" />
            Go to Storefront
          </Link>
        </div>
      ) : (
        <div className="space-y-6">
          {orders.map((order, idx) => {
            const isConfirmed = order.status === "CONFIRMED";
            const isCancelled = order.status === "CANCELLED" || order.status === "FAILED";

            return (
              <motion.section
                key={order.id}
                initial={{ opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.35, delay: idx * 0.05 }}
                className={`glass-panel overflow-hidden rounded-2xl p-6 ${
                  isConfirmed
                    ? "border-emerald-500/25"
                    : isCancelled
                    ? "border-red-500/30"
                    : "border-white/10"
                }`}
              >
                {/* Order Header */}
                <div className="flex flex-col justify-between gap-4 border-b border-white/10 pb-5 sm:flex-row sm:items-center">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-3">
                      <h2 className="text-xl font-bold text-white">
                        Order #{order.id}
                      </h2>

                      {isConfirmed ? (
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/40 bg-emerald-500/15 px-3 py-1 text-xs font-bold text-emerald-200">
                          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                          CONFIRMED
                        </span>
                      ) : isCancelled ? (
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-red-400/40 bg-red-500/15 px-3 py-1 text-xs font-bold text-red-200">
                          <XCircle className="h-3.5 w-3.5 text-red-400" />
                          {order.status}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-sky-400/40 bg-sky-500/15 px-3 py-1 text-xs font-bold text-sky-200">
                          <Clock className="h-3.5 w-3.5" />
                          {order.status}
                        </span>
                      )}
                    </div>

                    <p className="font-mono text-xs text-slate-400">
                      Idempotency Key: {order.idempotency_key}
                    </p>
                  </div>

                  <div className="text-left sm:text-right">
                    <p className="text-xs uppercase tracking-wider text-slate-400">
                      Order Total
                    </p>
                    <p className="text-2xl font-bold text-white">
                      {formatCurrency(order.total_amount)}
                    </p>
                    <p className="text-xs text-slate-400">
                      {new Date(order.created_at).toLocaleString()}
                    </p>
                  </div>
                </div>

                {/* Highlighted Failure Reason if CANCELLED */}
                {isCancelled && order.failure_reason && (
                  <div className="mt-4 flex items-start gap-3 rounded-xl border border-red-500/35 bg-red-500/10 p-4">
                    <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-red-400" />
                    <div>
                      <p className="text-xs font-bold uppercase tracking-wider text-red-300">
                        Saga Failure &amp; Rollback Trigger
                      </p>
                      <p className="mt-0.5 text-sm text-red-100">
                        {order.failure_reason}
                      </p>
                    </div>
                  </div>
                )}

                {/* Order Items Snapshot */}
                <div className="mt-5">
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                    Order Items Snapshot
                  </p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {order.items.map((item) => (
                      <div
                        key={item.id}
                        className="rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-xs text-slate-200"
                      >
                        <span className="font-semibold text-white">
                          {item.product_name}
                        </span>{" "}
                        <span className="text-slate-400">
                          × {item.quantity} ({formatCurrency(item.unit_price)})
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Visual Saga Timeline */}
                <div className="mt-6">
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                    Saga Execution Timeline ({order.saga_logs.length} step
                    {order.saga_logs.length === 1 ? "" : "s"})
                  </p>

                  <div className="relative mt-4 space-y-4 pl-6 before:absolute before:bottom-3 before:left-[11px] before:top-3 before:w-[2px] before:bg-gradient-to-b before:from-sky-400/50 before:via-indigo-400/40 before:to-transparent">
                    {order.saga_logs.map((log) => (
                      <div key={log.id} className="relative flex items-start gap-3.5">
                        {/* Node Icon */}
                        <div className="absolute -left-6 flex h-6 w-6 items-center justify-center rounded-full bg-[#070b14] ring-4 ring-[#070b14]">
                          <StepIcon status={log.status} />
                        </div>

                        <div className="flex-1 rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-mono text-xs font-semibold text-white">
                              {log.step_name}
                            </span>
                            <span
                              className={`rounded-full border px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider ${stepBadgeClass(
                                log.status
                              )}`}
                            >
                              {log.status}
                            </span>
                          </div>
                          {log.details && (
                            <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
                              {log.details}
                            </p>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </motion.section>
            );
          })}
        </div>
      )}
    </motion.div>
  );
}
