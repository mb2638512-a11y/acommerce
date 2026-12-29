import { listOrders, updateOrder } from "./orders";
import { supplierTracking } from "./ds";
import { expandCategoryBatch, syncFeedNames, categorySyncStatus } from "./catalog";

// Automation engine — /api/cron/automation se chalta hai (CRON_SECRET protect).
// Kaam: 1) sab active orders ka tracking sync, 2) 48h se purane unpaid
// pending orders expire/cancel, 3) supplier-unpaid orders ki reminder list
// adminNote mein flag. Supplier ko pay kabhi auto nahi hota, refund auto nahi.

export type AutomationReport = {
  checkedAt: string;
  trackingChecked: number;
  trackingSynced: number;
  trackingFailed: number;
  expiredUnpaid: string[];
  supplierUnpaid: { id: string; supplierOrderId?: string; amountCents: number; ageHours: number }[];
  supplierUnpaidTotalCents: number;
  newOrders: string[];
  categorySync: Awaited<ReturnType<typeof expandCategoryBatch>> | null;
  syncStatus: Awaited<ReturnType<typeof categorySyncStatus>> | null;
};

const HOUR = 3600_000;

export async function runAutomation(): Promise<AutomationReport> {
  const now = Date.now();
  const orders = await listOrders(500);
  const report: AutomationReport = {
    checkedAt: new Date(now).toISOString(),
    trackingChecked: 0, trackingSynced: 0, trackingFailed: 0,
    expiredUnpaid: [], supplierUnpaid: [], supplierUnpaidTotalCents: 0,
    newOrders: [], categorySync: null, syncStatus: null,
  };

  for (const o of orders) {
    const ageHours = Math.max(0, (now - Date.parse(o.createdAt)) / HOUR);

    // Naya order flag (admin dashboard mein adminNote se dikhta hai).
    if (o.status === "pending" && ageHours < 24 && !(o.adminNote || "").includes("NEW ORDER"))
      report.newOrders.push(o.id);

    // 48h unpaid pending expire: paisa nahi aaya, order band.
    // Paid/confirmed/processing kabhi auto-cancel nahi.
    if (o.status === "pending" && !o.paidAt && ageHours >= 48) {
      const ok = await updateOrder(o.id, {
        status: "cancelled",
        adminNote: "Auto-expired: unpaid for 48 hours".slice(0, 300),
      }).catch(() => false);
      if (ok) report.expiredUnpaid.push(o.id);
      continue;
    }

    // Supplier unpaid reminder: order place ho gaya, supplier ko pay bacha hai.
    if (o.supplierOrderId && !o.supplierPaidAt && o.status !== "cancelled") {
      const amountCents = o.items.reduce(
        (s, i) => s + (i.costCents || 0) * i.qty, 0) + (o.freightCents || 0);
      report.supplierUnpaid.push({
        id: o.id, supplierOrderId: o.supplierOrderId, amountCents,
        ageHours: Math.round(ageHours),
      });
      report.supplierUnpaidTotalCents += amountCents;
      if (ageHours >= 24 && !(o.adminNote || "").includes("SUPPLIER UNPAID")) {
        await updateOrder(o.id, {
          adminNote: `SUPPLIER UNPAID reminder (${Math.round(ageHours)}h) — pay supplier to ship`.slice(0, 300),
        }).catch(() => false);
      }
    }

    // Tracking sync: processing/shipped sab active orders.
    if (o.supplierOrderId && ["processing", "shipped"].includes(o.status)) {
      report.trackingChecked += 1;
      try {
        const t = await supplierTracking(o.supplierOrderId);
        if (t.trackingNumber || t.status) {
          await updateOrder(o.id, {
            trackingNumber: t.trackingNumber || o.trackingNumber,
            trackingStatus: t.status || o.trackingStatus,
            ...(t.trackingNumber && o.status !== "delivered" ? { status: "shipped" } : {}),
          });
          report.trackingSynced += 1;
        } else report.trackingFailed += 1;
      } catch { report.trackingFailed += 1; }
    }
  }
  // Deep category sync: har automation run mein agla batch expand hota hai
  // (D1 mein jama, rate-limit safe, 429 par backoff). 547 se 9k+ ki taraf
  // count asal mein barhta rehta hai; feed names bhi taaza hote hain.
  try {
    report.categorySync = await expandCategoryBatch(60);
    await syncFeedNames().catch(() => []);
    report.syncStatus = await categorySyncStatus().catch(() => null);
  } catch { /* sync fail ho to orders automation par asar nahi */ }
  return report;
}
