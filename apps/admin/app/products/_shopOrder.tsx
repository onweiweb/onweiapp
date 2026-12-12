"use client";

import { orderByLowestPrice } from "@onwei/core/shop-order";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ProductThumb } from "../_components/ProductThumb";
import {
  AdminBadge,
  AdminButton,
  AdminCard,
  FormBar,
  useToast,
} from "../_components/ui";

export interface OrderProduct {
  id: string;
  name: string;
  status: "DRAFT" | "ACTIVE" | "ARCHIVED";
  onweiLoves: boolean;
  imageUrl: string | undefined;
  /** Paise; null when the product has no price yet. */
  lowestPrice: number | null;
  priceText: string;
}

const STATUS = {
  ACTIVE: { label: "Live", tone: "success" },
  DRAFT: { label: "Draft", tone: "pending" },
  ARCHIVED: { label: "Discontinued", tone: "problem" },
} as const;

/**
 * One category's products in shop order (Products > Order on the shop, owner
 * 2026-12-12): move them up or down, or sort cheapest first in one click,
 * then Save. The "Onwei loves" tick saves straight away.
 */
export function ShopOrderEditor({
  categoryId,
  categoryName,
  initial,
  canManage,
}: {
  categoryId: string;
  categoryName: string;
  initial: OrderProduct[];
  canManage: boolean;
}) {
  const router = useRouter();
  const toast = useToast();
  const [products, setProducts] = useState(initial);
  const [baseline, setBaseline] = useState(() =>
    JSON.stringify(initial.map((p) => p.id)),
  );
  const [saving, setSaving] = useState(false);
  const [loving, setLoving] = useState<string | null>(null);
  const dirty = JSON.stringify(products.map((p) => p.id)) !== baseline;

  function move(index: number, by: number) {
    setProducts((list) => {
      const next = [...list];
      const target = index + by;
      if (target < 0 || target >= next.length) return list;
      [next[index], next[target]] = [next[target]!, next[index]!];
      return next;
    });
  }

  function sortByPrice() {
    const order = orderByLowestPrice(
      products.map((p) => ({
        id: p.id,
        // Products without a price go last.
        lowestPrice: p.lowestPrice ?? Number.MAX_SAFE_INTEGER,
      })),
    );
    setProducts((list) =>
      order.map((id) => list.find((p) => p.id === id)!).filter(Boolean),
    );
  }

  async function save(event: React.FormEvent) {
    event.preventDefault();
    setSaving(true);
    const ids = products.map((p) => p.id);
    const response = await fetch("/api/products/shop-order", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ categoryId, productIds: ids }),
    }).catch(() => null);
    const data = (await response?.json().catch(() => null)) as {
      ok?: boolean;
      error?: string;
    } | null;
    setSaving(false);
    if (!data?.ok) {
      toast(data?.error ?? "That didn't save. Try again.", "error");
      return;
    }
    setBaseline(JSON.stringify(ids));
    toast("Order saved. The shop shows it within a minute.", "success");
    router.refresh();
  }

  async function toggleLoves(product: OrderProduct) {
    const on = !product.onweiLoves;
    setLoving(product.id);
    const response = await fetch(`/api/products/${product.id}/onwei-loves`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ on }),
    }).catch(() => null);
    setLoving(null);
    if (!response?.ok) {
      toast("That didn't save. Try again.", "error");
      return;
    }
    setProducts((list) =>
      list.map((p) => (p.id === product.id ? { ...p, onweiLoves: on } : p)),
    );
    toast(
      on
        ? `"Onwei loves" is on for ${product.name}.`
        : `"Onwei loves" is off for ${product.name}.`,
      "success",
    );
  }

  return (
    <AdminCard>
      <form onSubmit={save} className="flex flex-col gap-4">
        <FormBar
          title={categoryName}
          description="Shoppers see these left to right in this order (top of the list first)."
          dirty={dirty}
          saving={saving}
          canSave={canManage}
          actions={
            canManage && products.length > 1 ? (
              <AdminButton
                type="button"
                variant="secondary"
                onClick={sortByPrice}
                disabled={saving}
              >
                Sort by price, low to high
              </AdminButton>
            ) : null
          }
        />
        <ol className="flex flex-col divide-y divide-onwei-blue/10">
          {products.map((product, index) => (
            <li
              key={product.id}
              className="flex flex-wrap items-center gap-3 py-2.5"
            >
              <span className="w-6 text-right text-sm tabular-nums text-onwei-blue/60">
                {index + 1}
              </span>
              <ProductThumb url={product.imageUrl} />
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate text-sm font-medium">
                  {product.name}
                </span>
                <span className="text-xs text-onwei-blue/70">
                  {product.priceText}
                </span>
              </span>
              {product.status !== "ACTIVE" ? (
                <AdminBadge tone={STATUS[product.status].tone}>
                  {STATUS[product.status].label}
                </AdminBadge>
              ) : null}
              <label className="flex items-center gap-1.5 text-sm">
                <input
                  type="checkbox"
                  checked={product.onweiLoves}
                  disabled={!canManage || loving !== null}
                  onChange={() => void toggleLoves(product)}
                />
                Onwei loves
              </label>
              {canManage ? (
                <span className="flex gap-1">
                  <AdminButton
                    type="button"
                    variant="secondary"
                    className="!px-2.5"
                    onClick={() => move(index, -1)}
                    disabled={index === 0 || saving}
                    aria-label={`Move ${product.name} up`}
                  >
                    ↑
                  </AdminButton>
                  <AdminButton
                    type="button"
                    variant="secondary"
                    className="!px-2.5"
                    onClick={() => move(index, 1)}
                    disabled={index === products.length - 1 || saving}
                    aria-label={`Move ${product.name} down`}
                  >
                    ↓
                  </AdminButton>
                </span>
              ) : null}
            </li>
          ))}
        </ol>
      </form>
    </AdminCard>
  );
}
