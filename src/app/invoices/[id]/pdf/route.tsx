import { renderToBuffer } from "@react-pdf/renderer";
import QRCode from "qrcode";
import InvoiceDocument from "@/lib/pdf/InvoiceDocument";
import SellingInvoiceDocument from "@/lib/pdf/SellingInvoiceDocument";
import ModernInvoiceDocument from "@/lib/pdf/ModernInvoiceDocument";
import ClassicInvoiceDocument from "@/lib/pdf/ClassicInvoiceDocument";
import RoyalInvoiceDocument from "@/lib/pdf/RoyalInvoiceDocument";
import { getInvoiceDetail, type InvoiceDetail } from "@/db/invoices";
import { denied } from "@/lib/auth/current";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** What the QR code contains: a UPI payment link if a UPI ID is configured, otherwise a text summary. */
function qrPayload(inv: InvoiceDetail): string {
  const upi = inv.company.upiId.trim();
  if (upi && inv.balance > 0) {
    const q = new URLSearchParams({
      pa: upi,
      pn: inv.company.name,
      am: inv.balance.toFixed(2),
      cu: "INR",
      tn: `Invoice ${inv.number}`,
    });
    return `upi://pay?${q.toString()}`;
  }
  return [
    inv.company.name,
    `Invoice ${inv.number}`,
    `Date ${inv.date}`,
    `Total INR ${inv.grandTotal.toFixed(2)}`,
    inv.company.gstin && `GSTIN ${inv.company.gstin}`,
  ]
    .filter(Boolean)
    .join("\n");
}

export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  if (await denied("staff")) return new Response("Forbidden", { status: 403 });
  const { id } = await ctx.params;
  const invoiceId = Number(id);
  const invoice = Number.isInteger(invoiceId) ? await getInvoiceDetail(invoiceId) : null;
  if (!invoice) return new Response("Invoice not found", { status: 404 });

  const sp = new URL(req.url).searchParams;
  // Only these names are accepted; anything else gives the A4 tax invoice.
  const asked = sp.get("format");
  const format = asked === "selling" || asked === "modern" || asked === "classic" || asked === "royal" ? asked : "a4";
  const qr = () => QRCode.toDataURL(qrPayload(invoice), { margin: 0, width: 240, errorCorrectionLevel: "M" });
  // The newer layouts show a QR code only when it can actually take a UPI payment.
  const payQr = invoice.company.upiId.trim() && invoice.balance > 0 ? await qr() : undefined;

  const document =
    format === "selling" ? <SellingInvoiceDocument invoice={invoice} />
    : format === "modern" ? <ModernInvoiceDocument invoice={invoice} qrDataUrl={payQr} />
    : format === "classic" ? <ClassicInvoiceDocument invoice={invoice} qrDataUrl={payQr} />
    : format === "royal" ? <RoyalInvoiceDocument invoice={invoice} qrDataUrl={payQr} />
    : <InvoiceDocument invoice={invoice} qrDataUrl={await qr()} />;
  const pdf = await renderToBuffer(document);

  const download = sp.has("download");
  const filename = `${invoice.number.replace(/[^\w.-]+/g, "_")}${format === "a4" ? "" : `-${format}`}.pdf`;
  return new Response(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `${download ? "attachment" : "inline"}; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}
