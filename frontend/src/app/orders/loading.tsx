import React from "react";
import { OrdersSkeleton } from "@/components/Skeletons";

export default function OrdersLoading() {
  return (
    <div className="space-y-6">
      <div className="h-10 w-72 rounded-xl bg-white/10 animate-pulse" />
      <OrdersSkeleton />
    </div>
  );
}
