import React from "react";
import { CartSkeleton } from "@/components/Skeletons";

export default function CartLoading() {
  return (
    <div className="space-y-6">
      <div className="h-10 w-64 rounded-xl bg-white/10 animate-pulse" />
      <CartSkeleton />
    </div>
  );
}
