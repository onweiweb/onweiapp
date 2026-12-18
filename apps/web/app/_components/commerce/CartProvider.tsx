"use client";

import { dismissPreorderPopup } from "../preorder/PreorderPopup";
import type { CartView, ProductVariantDTO } from "@onwei/core";
import { usePathname } from "next/navigation";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { CART_ERRORS, codeMessage } from "../../../lib/messages/commerce";
import { track } from "../../../lib/analytics/track";
import { metaAddToCartData } from "@onwei/core/meta-shop";
import {
  metaRefreshMatch,
  metaTrack,
  newMetaEventId,
} from "../../../lib/analytics/metaPixel";
import { SLOW_MS, connectionType } from "../../../lib/analytics/speed";

/** A product card's "add to cart" when the product has several options. */
export interface QuickChoice {
  slug: string;
  name: string;
  variants: ProductVariantDTO[];
}

export interface SessionInfo {
  signedIn: boolean;
  name?: string | null;
  email?: string | null;
  phone?: string | null;
  insider?: { code: string; percent: number } | null;
}

interface CartState {
  cart: CartView | null;
  /** Free delivery threshold, known even before anything is in the bag. */
  freeShippingThreshold: number | null;
  session: SessionInfo | null;
  open: boolean;
  busy: boolean;
  /** A quantity change is on its way: prices on screen are about to update. */
  updating: boolean;
  notice: { tone: "error" | "info"; text: string } | null;
  setOpen: (open: boolean) => void;
  refresh: () => Promise<void>;
  refreshSession: () => Promise<SessionInfo | null>;
  /**
   * A sign-in just succeeded and its reply carried the account and the bag:
   * use them without asking the server again (owner, 2026-12-18).
   */
  applySignIn: (data: {
    session: SessionInfo | null;
    cart: CartView | null;
  }) => Promise<void>;
  add: (variantId: string, quantity?: number) => Promise<boolean>;
  /** Adds a single-option product; returns the options when there are several. */
  quickAdd: (productId: string) => Promise<QuickChoice | null>;
  setQuantity: (variantId: string, quantity: number) => Promise<void>;
  applyCode: (code: string) => Promise<{ ok: boolean; message?: string }>;
  removeCode: (code: string) => Promise<void>;
  setInsider: (on: boolean) => Promise<void>;
  clearNotice: () => void;
}

const CartContext = createContext<CartState | null>(null);

// Pages that never show the bag (waitlist mode pages, private links).
const QUIET_PREFIXES = ["/ontheway", "/insider"];

// Whether the shopper is signed in, for the speed report.
let signedInNow = false;

async function call<T>(
  url: string,
  init?: RequestInit,
): Promise<(T & { ok: boolean; reason?: string }) | null> {
  const started = performance.now();
  let failed = true;
  try {
    const response = await fetch(url, {
      ...init,
      headers: init?.body ? { "Content-Type": "application/json" } : undefined,
    });
    if (!response.headers.get("content-type")?.includes("application/json"))
      return null;
    const data = (await response.json()) as T & {
      ok: boolean;
      reason?: string;
    };
    failed = false;
    return data;
  } catch {
    return null;
  } finally {
    const ms = Math.round(performance.now() - started);
    if (failed || ms > SLOW_MS)
      track("slow_request", {
        path: new URL(url, window.location.href).pathname,
        ms,
        failed,
        signed_in: signedInNow,
        connection: connectionType(),
      });
  }
}

export function CartProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [cart, setCart] = useState<CartView | null>(null);
  const [freeShippingThreshold, setThreshold] = useState<number | null>(null);
  const [session, setSession] = useState<SessionInfo | null>(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [updating, setUpdating] = useState(0);
  // Quantity taps: the number changes at once, and quick taps on one line
  // are sent as one request (the last value) after a short pause.
  const quantityTimers = useRef(
    new Map<string, ReturnType<typeof setTimeout>>(),
  );
  const latestQuantityCall = useRef(0);
  const [notice, setNotice] = useState<CartState["notice"]>(null);
  // Pre-orders are for Insiders: shown instead of the bag when they're not.
  const quiet = QUIET_PREFIXES.some((prefix) => pathname.startsWith(prefix));

  const take = useCallback(
    (
      next:
        CartView | { empty: true; freeShippingThreshold?: number } | undefined,
    ) => {
      if (!next) return;
      if ("empty" in next) {
        setCart(null);
        if (next.freeShippingThreshold)
          setThreshold(next.freeShippingThreshold);
        return;
      }
      setCart(next);
      setThreshold(next.freeShippingThreshold);
    },
    [],
  );

  const refresh = useCallback(async () => {
    const data = await call<{ cart: CartView }>("/api/cart");
    if (data?.ok) take(data.cart);
  }, [take]);

  const refreshSession = useCallback(async () => {
    const data = await call<SessionInfo>("/api/auth/session");
    const next = data?.ok ? { ...data } : null;
    setSession(next);
    // Just signed in: the pixel learns who this is (hashed).
    if (next?.signedIn) metaRefreshMatch();
    return next;
  }, []);

  const applySignIn = useCallback(
    async (data: { session: SessionInfo | null; cart: CartView | null }) => {
      // Anything missing is asked for, as before.
      await Promise.all([
        data.cart ? Promise.resolve(take(data.cart)) : refresh(),
        data.session
          ? Promise.resolve().then(() => {
              setSession({ ...data.session! });
              metaRefreshMatch();
            })
          : refreshSession(),
      ]);
    },
    [take, refresh, refreshSession],
  );

  useEffect(() => {
    signedInNow = Boolean(session?.signedIn);
  }, [session]);

  useEffect(() => {
    if (quiet) return;
    let alive = true;
    call<{ cart: CartView }>("/api/cart").then((data) => {
      if (alive && data?.ok) take(data.cart);
    });
    call<SessionInfo>("/api/auth/session").then((data) => {
      if (alive) setSession(data?.ok ? { ...data } : null);
    });
    return () => {
      alive = false;
    };
  }, [quiet, take]);

  const add = useCallback(
    async (variantId: string, quantity = 1) => {
      dismissPreorderPopup();
      setBusy(true);
      setNotice(null);
      // Shared with our server's copy of the event, so Meta counts it once.
      const metaEventId = newMetaEventId();
      const data = await call<{ cart: CartView; limited?: boolean }>(
        "/api/cart",
        {
          method: "POST",
          body: JSON.stringify({ variantId, quantity, metaEventId }),
        },
      );
      setBusy(false);
      if (!data?.ok) {
        setNotice({
          tone: "error",
          text: CART_ERRORS[data?.reason ?? "NETWORK"] ?? CART_ERRORS.NETWORK!,
        });
        setOpen(true);
        return false;
      }
      take(data.cart);
      const added = metaAddToCartData(data.cart.lines, variantId, quantity);
      if (added) metaTrack("AddToCart", added, metaEventId);
      if (data.limited)
        setNotice({
          tone: "info",
          text: "We've added as many as we have in stock.",
        });
      setOpen(true);
      return true;
    },
    [take],
  );

  const quickAdd = useCallback(
    async (productId: string): Promise<QuickChoice | null> => {
      dismissPreorderPopup();
      setBusy(true);
      setNotice(null);
      const metaEventId = newMetaEventId();
      const data = await call<{
        cart?: CartView;
        choice?: QuickChoice;
        variantId?: string | null;
      }>("/api/cart/quick", {
        method: "POST",
        body: JSON.stringify({ productId, metaEventId }),
      });
      setBusy(false);
      if (data?.reason === "NEEDS_CHOICE" && data.choice) return data.choice;
      if (!data?.ok || !data.cart) {
        setNotice({
          tone: "error",
          text: CART_ERRORS[data?.reason ?? "NETWORK"] ?? CART_ERRORS.NETWORK!,
        });
        setOpen(true);
        return null;
      }
      take(data.cart);
      // Product cards add straight to the bag: Meta hears "added to cart"
      // here too (it only heard it from the product page before 2026-12-16).
      const added = data.variantId
        ? metaAddToCartData(data.cart.lines, data.variantId, 1)
        : null;
      if (added) metaTrack("AddToCart", added, metaEventId);
      const line = data.cart.lines.find((l) => l.variantId === data.variantId);
      if (line)
        track(data.cart.preorderOnly ? "preorder_clicked" : "add_to_cart", {
          product_slug: line.productSlug,
          variant_id: line.variantId,
        });
      setOpen(true);
      return null;
    },
    [take],
  );

  const setQuantity = useCallback(
    async (variantId: string, quantity: number) => {
      setNotice(null);
      setCart((current) => {
        if (!current) return current;
        const lines = current.lines
          .map((line) =>
            line.variantId === variantId
              ? {
                  // Same discount share per item until the server answers.
                  ...line,
                  quantity,
                  subtotal: line.unitPrice * quantity,
                  discount: Math.round(
                    (line.discount / Math.max(1, line.quantity)) * quantity,
                  ),
                  total:
                    line.unitPrice * quantity -
                    Math.round(
                      (line.discount / Math.max(1, line.quantity)) * quantity,
                    ),
                }
              : line,
          )
          .filter((line) => line.quantity > 0);
        return {
          ...current,
          lines,
          itemCount: lines.reduce(
            (sum, line) => sum + (line.issue ? 0 : line.quantity),
            0,
          ),
        };
      });
      const timers = quantityTimers.current;
      const waiting = timers.get(variantId);
      if (waiting) clearTimeout(waiting);
      else setUpdating((n) => n + 1);
      await new Promise<void>((resolve) => {
        timers.set(
          variantId,
          setTimeout(() => {
            timers.delete(variantId);
            resolve();
          }, 300),
        );
      });
      if (timers.has(variantId)) return;
      const callId = ++latestQuantityCall.current;
      const data = await call<{ cart: CartView; limited?: boolean }>(
        "/api/cart",
        {
          method: "PATCH",
          body: JSON.stringify({ variantId, quantity }),
        },
      );
      setUpdating((n) => Math.max(0, n - 1));
      // A newer change is on its way; its answer has the up-to-date bag.
      if (callId !== latestQuantityCall.current) return;
      if (!data?.ok) {
        void refresh();
        setNotice({
          tone: "error",
          text: CART_ERRORS[data?.reason ?? "NETWORK"] ?? CART_ERRORS.NETWORK!,
        });
        return;
      }
      take(data.cart);
      if (data.limited)
        setNotice({
          tone: "info",
          text: "That's all we have in stock right now.",
        });
    },
    [take, refresh],
  );

  const applyCode = useCallback(
    async (code: string) => {
      setBusy(true);
      const data = await call<{
        cart?: CartView;
        short?: number;
        blockedBy?: string;
      }>("/api/cart/code", {
        method: "POST",
        body: JSON.stringify({ code }),
      });
      setBusy(false);
      if (data?.cart) take(data.cart);
      if (data?.ok) return { ok: true };
      return {
        ok: false,
        message: data
          ? codeMessage({
              problem: data.reason ?? null,
              short: data.short,
              blockedBy: data.blockedBy,
            })
          : CART_ERRORS.NETWORK,
      };
    },
    [take],
  );

  const removeCode = useCallback(
    async (code: string) => {
      setBusy(true);
      const data = await call<{ cart: CartView }>("/api/cart/code", {
        method: "DELETE",
        body: JSON.stringify({ code }),
      });
      setBusy(false);
      if (data?.ok) take(data.cart);
    },
    [take],
  );

  const setInsider = useCallback(
    async (on: boolean) => {
      setBusy(true);
      const data = await call<{ cart: CartView }>("/api/cart/insider", {
        method: "PATCH",
        body: JSON.stringify({ on }),
      });
      setBusy(false);
      if (data?.ok) take(data.cart);
    },
    [take],
  );

  const value = useMemo<CartState>(
    () => ({
      cart,
      freeShippingThreshold,
      session,
      open,
      busy,
      updating: updating > 0,
      notice,
      setOpen,
      refresh,
      refreshSession,
      applySignIn,
      add,
      quickAdd,
      setQuantity,
      applyCode,
      removeCode,
      setInsider,
      clearNotice: () => setNotice(null),
    }),
    [
      cart,
      freeShippingThreshold,
      session,
      open,
      busy,
      updating,
      notice,
      refresh,
      refreshSession,
      applySignIn,
      add,
      quickAdd,
      setQuantity,
      applyCode,
      removeCode,
      setInsider,
    ],
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

// Outside the provider (isolated component tests, error pages) the bag is
// simply empty and does nothing, rather than crashing the page.
const INERT: CartState = {
  cart: null,
  freeShippingThreshold: null,
  session: null,
  open: false,
  busy: false,
  updating: false,
  notice: null,
  setOpen: () => {},
  refresh: async () => {},
  refreshSession: async () => null,
  applySignIn: async () => {},
  add: async () => false,
  quickAdd: async () => null,
  setQuantity: async () => {},
  applyCode: async () => ({ ok: false }),
  removeCode: async () => {},
  setInsider: async () => {},
  clearNotice: () => {},
};

export function useCart(): CartState {
  return useContext(CartContext) ?? INERT;
}
