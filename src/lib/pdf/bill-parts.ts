import type { InvoiceDetail } from "@/db/invoices";

// Small things the bill layouts have in common.

export const money = (n: number) => n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const rupees = (n: number) => `₹${money(n)}`;
export const dmy = (iso: string) => iso.split("-").reverse().join("-");

export function billInfo(invoice: InvoiceDetail) {
  const { company, customer, items } = invoice;
  return {
    // A GSTIN is the state code (2) + PAN (10) + 3 more characters.
    pan: company.gstin.length === 15 ? company.gstin.slice(2, 12) : "",
    contact: [company.phone, company.email].filter(Boolean).join("  |  "),
    // One term per line in Settings; any numbering typed there is replaced by ours.
    terms: company.terms.split("\n").map((t) => t.trim().replace(/^\d+[.)]\s*/, "")).filter(Boolean),
    customerLines: [
      customer.address,
      [customer.city, customer.state, customer.pincode].filter(Boolean).join(", "),
      customer.mobile,
      customer.gstin ? `GSTIN: ${customer.gstin}` : "",
    ].filter(Boolean),
    dispatch: [
      ["Transport", invoice.transport],
      ["Bundles", invoice.bundles],
      ["Order no.", invoice.orderNo],
    ].filter(([, value]) => value) as [string, string][],
    copies: items.reduce((n, i) => n + i.quantity, 0),
    hasGst: invoice.gst > 0,
  };
}
