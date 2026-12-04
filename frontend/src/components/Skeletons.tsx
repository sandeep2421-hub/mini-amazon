import React from "react";

export function ProductGridSkeleton() {
  return (
    <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
      {Array.from({ length: 6 }).map((_, idx) => (
        <div
          key={idx}
          className="glass-panel flex flex-col overflow-hidden rounded-2xl animate-pulse"
        >
          <div className="h-48 w-full bg-white/10" />
          <div className="space-y-3 p-5">
            <div className="h-5 w-3/4 rounded-lg bg-white/10" />
            <div className="h-3 w-1/3 rounded bg-white/5" />
            <div className="h-10 w-full rounded-lg bg-white/5" />
            <div className="mt-4 flex items-center justify-between border-t border-white/10 pt-4">
              <div className="h-7 w-24 rounded-lg bg-white/10" />
              <div className="h-10 w-32 rounded-xl bg-white/10" />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

export function CartSkeleton() {
  return (
    <div className="grid grid-cols-1 gap-8 lg:grid-cols-3 animate-pulse">
      <div className="space-y-4 lg:col-span-2">
        {Array.from({ length: 3 }).map((_, idx) => (
          <div
            key={idx}
            className="glass-panel flex items-center justify-between rounded-2xl p-5"
          >
            <div className="space-y-2">
              <div className="h-5 w-48 rounded bg-white/10" />
              <div className="h-4 w-28 rounded bg-white/5" />
            </div>
            <div className="flex items-center gap-4">
              <div className="h-9 w-24 rounded-xl bg-white/10" />
              <div className="h-9 w-20 rounded-xl bg-white/10" />
            </div>
          </div>
        ))}
      </div>
      <div className="glass-panel h-72 rounded-2xl p-6 space-y-4">
        <div className="h-6 w-1/2 rounded bg-white/10" />
        <div className="h-4 w-full rounded bg-white/5" />
        <div className="h-4 w-2/3 rounded bg-white/5" />
        <div className="mt-6 h-12 w-full rounded-xl bg-white/10" />
      </div>
    </div>
  );
}

export function OrdersSkeleton() {
  return (
    <div className="space-y-6 animate-pulse">
      {Array.from({ length: 3 }).map((_, idx) => (
        <div key={idx} className="glass-panel rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div className="h-6 w-44 rounded bg-white/10" />
            <div className="h-7 w-28 rounded-full bg-white/10" />
          </div>
          <div className="h-4 w-1/2 rounded bg-white/5" />
          <div className="space-y-3 pt-2">
            <div className="h-12 w-full rounded-xl bg-white/5" />
            <div className="h-12 w-full rounded-xl bg-white/5" />
          </div>
        </div>
      ))}
    </div>
  );
}
