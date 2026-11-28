"use client";
import Link from "next/link";
import type { DonationOrder } from "@urbankind/shared";
import { rupee, when } from "@/lib/format";
import { donationStatusLabels } from "./support-model";

export function DonationOrderList({
  orders,
  organisation = false,
}: {
  orders: DonationOrder[];
  organisation?: boolean;
}) {
  return (
    <div className="support-order-list">
      {orders.map((order) => (
        <article className="support-order-row" key={order.id}>
          <div className="support-order-purpose">
            <Link className="text-link" href={`/checkout/${order.id}`}>
              {order.kind === "organisation" ? "General support" : order.title}
            </Link>
            <p className="fine">
              {organisation ? order.donorName : order.organisation.name} · {when(order.createdAt)}
            </p>
            <span className="pill" data-status={order.status}>
              {donationStatusLabels[order.status]}
            </span>
          </div>
          <div className="support-order-value">
            <strong>{rupee(order.amount)}</strong>
            <small>Mock payment</small>
          </div>
        </article>
      ))}
    </div>
  );
}
