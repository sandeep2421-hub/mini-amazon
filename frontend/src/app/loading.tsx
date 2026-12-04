import React from "react";
import { ProductGridSkeleton } from "@/components/Skeletons";

export default function Loading() {
  return (
    <div className="space-y-8">
      <div className="glass-panel h-44 rounded-3xl animate-pulse bg-white/5" />
      <ProductGridSkeleton />
    </div>
  );
}
