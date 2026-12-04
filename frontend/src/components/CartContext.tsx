"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { Toaster } from "sonner";
import { DEMO_USER_ID, fetchCart } from "@/lib/api";
import { CartOut } from "@/lib/types";

interface CartContextValue {
  cart: CartOut | null;
  cartCount: number;
  isCartLoading: boolean;
  setCart: React.Dispatch<React.SetStateAction<CartOut | null>>;
  refreshCart: () => Promise<void>;
}

const CartContext = createContext<CartContextValue | undefined>(undefined);

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [cart, setCart] = useState<CartOut | null>(null);
  const [isCartLoading, setIsCartLoading] = useState<boolean>(true);

  const refreshCart = useCallback(async () => {
    try {
      const data = await fetchCart(DEMO_USER_ID);
      setCart(data);
    } catch {
      // Fail quietly on background sync if order-service is still starting
    } finally {
      setIsCartLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshCart();
  }, [refreshCart]);

  const cartCount = cart?.total_items ?? 0;

  return (
    <CartContext.Provider
      value={{ cart, cartCount, isCartLoading, setCart, refreshCart }}
    >
      {children}
      <Toaster
        position="bottom-right"
        theme="dark"
        richColors
        toastOptions={{
          style: {
            background: "rgba(15, 23, 42, 0.85)",
            backdropFilter: "blur(16px)",
            border: "1px solid rgba(255, 255, 255, 0.12)",
            color: "#f1f5f9",
          },
        }}
      />
    </CartContext.Provider>
  );
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) {
    throw new Error("useCart must be used within a CartProvider");
  }
  return ctx;
}
