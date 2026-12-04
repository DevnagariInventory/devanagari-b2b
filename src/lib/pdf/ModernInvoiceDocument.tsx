import { Document, Image, Page, StyleSheet, Text, View } from "@react-pdf/renderer";
import type { InvoiceDetail } from "@/db/invoices";
import { amountInWords } from "@/lib/amount-words";
import { billInfo, dmy, money, rupees } from "./bill-parts";
import { SANS } from "./fonts";
import Logo, { hasLogo } from "./Logo";

// A colour header band, soft cards and a striped item table.

const BRAND = "#1e3a8a";
const ACCENT = "#ec4899";
const MUTED = "#64748b";
const SOFT = "#f1f5f9";

const s = StyleSheet.create({
  page: { paddingTop: 28, paddingBottom: 36, fontFamily: SANS, fontSize: 9.5, color: "#0f172a", lineHeight: 1.4 },
  band: { marginTop: -28, backgroundColor: BRAND, paddingVertical: 22, paddingHorizontal: 34, flexDirection: "row", justifyContent: "space-between" },
  stripe: { height: 4, backgroundColor: ACCENT },
  body: { paddingHorizontal: 34 },
  row: { flexDirection: "row" },
  between: { flexDirection: "row", justifyContent: "space-between" },
  label: { fontSize: 7.5, letterSpacing: 1.2, color: MUTED, textTransform: "uppercase" },
  card: { backgroundColor: SOFT, borderRadius: 6, padding: 12 },
  th: { flexDirection: "row", backgroundColor: BRAND, borderRadius: 4, paddingVertical: 7, paddingHorizontal: 8 },
  tr: { flexDirection: "row", paddingVertical: 8, paddingHorizontal: 8 },
  no: { width: 22 },
  item: { flexGrow: 1, flexShrink: 1, flexBasis: 0, paddingRight: 6 },
  qty: { width: 40, textAlign: "right" },
  rate: { width: 64, textAlign: "right" },
  disc: { width: 40, textAlign: "right" },
  gst: { width: 38, textAlign: "right" },
  amt: { width: 80, textAlign: "right" },
});

export default function ModernInvoiceDocument({ invoice, qrDataUrl }: { invoice: InvoiceDetail; qrDataUrl?: string }) {
  const { company, customer, items } = invoice;
  const info = billInfo(invoice);
  const head = { color: "#ffffff", fontWeight: 700, fontSize: 8.5 } as const;
  const totals: [string, number][] = [
    ["Subtotal", invoice.subtotal],
    ...(info.hasGst ? [["GST", invoice.gst] as [string, number]] : []),
    ["Grand total", invoice.grandTotal],
    ["Received", invoice.paid],
  ];

  return (
    <Document title={`Invoice ${invoice.number}`} author={company.name}>
      <Page size="A4" style={s.page}>
        <View style={s.band}>
          {hasLogo() ? (
            <View style={{ backgroundColor: "#ffffff", borderRadius: 6, padding: 5, marginRight: 14, alignSelf: "flex-start" }}>
              <Logo size={56} />
            </View>
          ) : null}
          <View style={{ maxWidth: 300, flexGrow: 1 }}>
            <Text style={{ color: "#ffffff", fontWeight: 700, fontSize: 19, lineHeight: 1.3 }}>{company.name}</Text>
            <Text style={{ color: "#cbd5e1", fontSize: 8.5, marginTop: 4 }}>{company.address}</Text>
            <Text style={{ color: "#cbd5e1", fontSize: 8.5 }}>{info.contact}</Text>
            <Text style={{ color: "#cbd5e1", fontSize: 8.5 }}>
              {[company.gstin && `GSTIN: ${company.gstin}`, info.pan && `PAN: ${info.pan}`].filter(Boolean).join("   ")}
            </Text>
          </View>
          <View style={{ alignItems: "flex-end" }}>
            <Text style={{ color: "#ffffff", fontWeight: 700, fontSize: 24, letterSpacing: 2, lineHeight: 1.3 }}>INVOICE</Text>
            <Text style={{ color: "#ffffff", fontWeight: 600, fontSize: 11, marginTop: 4 }}>{invoice.number}</Text>
            <Text style={{ color: "#cbd5e1", fontSize: 9 }}>Date: {dmy(invoice.date)}</Text>
          </View>
        </View>
        <View style={s.stripe} />

        <View style={s.body}>
          <View style={[s.row, { marginTop: 18, gap: 12 }]}>
            <View style={[s.card, { flexGrow: 1, flexShrink: 1, flexBasis: 0 }]}>
              <Text style={s.label}>Bill to</Text>
              <Text style={{ fontWeight: 700, fontSize: 12, marginTop: 4, marginBottom: 2 }}>{customer.name}</Text>
              {info.customerLines.map((line) => (
                <Text key={line} style={{ color: MUTED }}>{line}</Text>
              ))}
            </View>
            <View style={[s.card, { width: 200 }]}>
              <Text style={s.label}>Balance due</Text>
              <Text style={{ fontWeight: 700, fontSize: 18, lineHeight: 1.4, color: invoice.balance > 0 ? "#be123c" : "#047857" }}>
                {rupees(invoice.balance)}
              </Text>
              {info.dispatch.map(([label, value]) => (
                <View key={label} style={[s.between, { marginTop: 2 }]}>
                  <Text style={{ color: MUTED }}>{label}</Text>
                  <Text style={{ maxWidth: 110, textAlign: "right" }}>{value}</Text>
                </View>
              ))}
            </View>
          </View>

          <View style={{ marginTop: 16 }}>
            <View style={s.th} fixed>
              <Text style={[head, s.no]}>#</Text>
              <Text style={[head, s.item]}>Book</Text>
              <Text style={[head, s.qty]}>Qty</Text>
              <Text style={[head, s.rate]}>Price</Text>
              <Text style={[head, s.disc]}>Disc</Text>
              {info.hasGst ? <Text style={[head, s.gst]}>GST</Text> : null}
              <Text style={[head, s.amt]}>Amount</Text>
            </View>
            {items.map((it, i) => (
              <View key={i} style={[s.tr, i % 2 === 1 ? { backgroundColor: SOFT } : {}]} wrap={false}>
                <Text style={s.no}>{i + 1}</Text>
                <View style={s.item}>
                  <Text style={{ fontWeight: 600 }}>{it.name}</Text>
                  <Text style={{ fontSize: 8, color: MUTED }}>
                    {[it.author, it.isbn && `ISBN ${it.isbn}`].filter(Boolean).join("  ·  ")}
                  </Text>
                </View>
                <Text style={s.qty}>{it.quantity}</Text>
                <Text style={s.rate}>{money(it.rate)}</Text>
                <Text style={s.disc}>{it.discountPercent}%</Text>
                {info.hasGst ? <Text style={s.gst}>{it.gstPercent}%</Text> : null}
                <Text style={[s.amt, { fontWeight: 700 }]}>{money(it.amount)}</Text>
              </View>
            ))}
            <View style={{ borderTopWidth: 1.5, borderTopColor: BRAND }} />
          </View>

          <View style={[s.between, { marginTop: 14, gap: 18 }]} wrap={false}>
            <View style={{ flexGrow: 1, flexShrink: 1, flexBasis: 0 }}>
              <Text style={s.label}>Amount in words</Text>
              <Text style={{ marginTop: 2 }}>Rupees {amountInWords(invoice.grandTotal)}</Text>
              <Text style={{ marginTop: 2, color: MUTED }}>Total books: {info.copies}</Text>
              {qrDataUrl ? (
                <View style={{ marginTop: 10 }}>
                  <Text style={s.label}>Scan to pay (UPI)</Text>
                  <Image src={qrDataUrl} style={{ width: 72, height: 72, marginTop: 4 }} />
                </View>
              ) : null}
            </View>
            <View style={{ width: 220 }}>
              {totals.map(([label, value]) => (
                <View key={label} style={[s.between, { paddingVertical: 3, paddingHorizontal: 10 }]}>
                  <Text style={{ color: MUTED }}>{label}</Text>
                  <Text style={{ fontWeight: label === "Grand total" ? 700 : 400 }}>{rupees(value)}</Text>
                </View>
              ))}
              <View style={[s.between, { backgroundColor: BRAND, borderRadius: 4, paddingVertical: 8, paddingHorizontal: 10, marginTop: 4 }]}>
                <Text style={{ color: "#ffffff", fontWeight: 700 }}>Balance due</Text>
                <Text style={{ color: "#ffffff", fontWeight: 700, fontSize: 12 }}>{rupees(invoice.balance)}</Text>
              </View>
            </View>
          </View>

          <View style={[s.between, { marginTop: 30, alignItems: "flex-end", gap: 24 }]} wrap={false}>
            <View style={{ flexGrow: 1, flexShrink: 1, flexBasis: 0 }}>
              {info.terms.length > 0 ? <Text style={s.label}>Terms & conditions</Text> : null}
              {info.terms.map((t, i) => (
                <Text key={i} style={{ fontSize: 8.5, color: MUTED, marginTop: 2 }}>{i + 1}. {t}</Text>
              ))}
            </View>
            <View style={{ width: 170, alignItems: "center" }}>
              <Text style={{ fontWeight: 700, fontSize: 9 }}>For {company.name}</Text>
              <View style={{ width: 150, borderTopWidth: 1, borderTopColor: "#0f172a", marginTop: 38, paddingTop: 3, alignItems: "center" }}>
                <Text style={{ fontSize: 8.5 }}>Authorised Signatory</Text>
              </View>
            </View>
          </View>
        </View>
      </Page>
    </Document>
  );
}
