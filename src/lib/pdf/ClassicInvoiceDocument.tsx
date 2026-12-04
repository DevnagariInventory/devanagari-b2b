import { Document, Image, Page, StyleSheet, Text, View } from "@react-pdf/renderer";
import type { InvoiceDetail } from "@/db/invoices";
import { amountInWords } from "@/lib/amount-words";
import { billInfo, dmy, money, rupees } from "./bill-parts";
import { SANS, SERIF } from "./fonts";
import Logo from "./Logo";

// A formal ruled bill: centred letterhead, boxed details and a full grid, in the style of an accounts office.

const INK = "#1f2937";
const TONE = "#7f1d1d";
const LINE = "#9ca3af";
const TINT = "#fdf2f2";

const s = StyleSheet.create({
  page: { padding: 28, fontFamily: SANS, fontSize: 9, color: INK, lineHeight: 1.4 },
  frame: { borderWidth: 1.5, borderColor: TONE },
  section: { borderBottomWidth: 1, borderBottomColor: LINE },
  row: { flexDirection: "row" },
  between: { flexDirection: "row", justifyContent: "space-between" },
  cell: { borderRightWidth: 1, borderRightColor: LINE, paddingVertical: 5, paddingHorizontal: 5 },
  label: { fontWeight: 700, fontSize: 8, color: TONE, textTransform: "uppercase" },
});

export default function ClassicInvoiceDocument({ invoice, qrDataUrl }: { invoice: InvoiceDetail; qrDataUrl?: string }) {
  const { company, customer, items } = invoice;
  const info = billInfo(invoice);
  const cols = [
    { h: "S.No.", w: 32 },
    { h: "Description of books", w: 0 },
    { h: "ISBN", w: 72 },
    { h: "Qty", w: 36, right: true },
    { h: "Rate", w: 52, right: true },
    { h: "Disc %", w: 38, right: true },
    ...(info.hasGst ? [{ h: "GST %", w: 36, right: true }] : []),
    { h: "Amount", w: 68, right: true },
  ];
  const box = (i: number) => [
    s.cell,
    cols[i].w ? { width: cols[i].w } : { flexGrow: 1, flexShrink: 1, flexBasis: 0 },
    i === cols.length - 1 ? { borderRightWidth: 0 } : {},
  ];
  const align = (i: number) => ({ textAlign: cols[i].right ? ("right" as const) : ("left" as const) });
  const cellsOf = (it: InvoiceDetail["items"][number], n: number) => [
    String(n),
    it.name,
    it.isbn,
    String(it.quantity),
    money(it.rate),
    String(it.discountPercent),
    ...(info.hasGst ? [String(it.gstPercent)] : []),
    money(it.amount),
  ];
  const details: [string, string][] = [["Invoice no.", invoice.number], ["Date", dmy(invoice.date)], ...info.dispatch];
  const totals: [string, number, boolean?][] = [
    ["Subtotal", invoice.subtotal],
    ...(info.hasGst ? [["GST", invoice.gst] as [string, number]] : []),
    ["Grand total", invoice.grandTotal, true],
    ["Received", invoice.paid],
    ["Balance due", invoice.balance, true],
  ];

  return (
    <Document title={`Invoice ${invoice.number}`} author={company.name}>
      <Page size="A4" style={s.page}>
        <View style={s.frame}>
          <View style={[s.section, { alignItems: "center", paddingVertical: 10, paddingHorizontal: 12 }]}>
            <Logo size={58} />
            <Text style={{ fontFamily: SERIF, fontWeight: 700, fontSize: 21, color: TONE, lineHeight: 1.35, textAlign: "center" }}>
              {company.name}
            </Text>
            <Text style={{ textAlign: "center" }}>{company.address}</Text>
            <Text>{info.contact}</Text>
            <Text style={{ fontWeight: 700 }}>
              {[company.gstin && `GSTIN: ${company.gstin}`, info.pan && `PAN: ${info.pan}`].filter(Boolean).join("     ")}
            </Text>
          </View>
          <View style={[s.section, { backgroundColor: TONE, paddingVertical: 4 }]}>
            <Text style={{ color: "#ffffff", fontWeight: 700, fontSize: 11, letterSpacing: 3, textAlign: "center" }}>INVOICE</Text>
          </View>

          <View style={[s.row, s.section]}>
            <View style={[s.cell, { width: "58%", padding: 8 }]}>
              <Text style={s.label}>Billed to</Text>
              <Text style={{ fontWeight: 700, fontSize: 11.5, marginTop: 3, marginBottom: 2 }}>{customer.name}</Text>
              {info.customerLines.map((line) => (
                <Text key={line}>{line}</Text>
              ))}
            </View>
            <View style={{ width: "42%", padding: 8 }}>
              {details.map(([label, value]) => (
                <View key={label} style={[s.between, { marginBottom: 3 }]}>
                  <Text style={s.label}>{label}</Text>
                  <Text style={{ maxWidth: 140, textAlign: "right" }}>{value}</Text>
                </View>
              ))}
            </View>
          </View>

          <View style={[s.row, s.section, { backgroundColor: TINT }]} fixed>
            {cols.map((c, i) => (
              <View key={c.h} style={box(i)}>
                <Text style={[{ fontWeight: 700, fontSize: 8, color: TONE }, align(i)]}>{c.h}</Text>
              </View>
            ))}
          </View>
          {items.map((it, n) => (
            <View key={n} style={[s.row, s.section]} wrap={false}>
              {cellsOf(it, n + 1).map((text, i) => (
                <View key={i} style={box(i)}>
                  <Text style={align(i)}>{text}</Text>
                  {i === 1 && it.author ? <Text style={{ fontSize: 7.5, color: "#6b7280" }}>{it.author}</Text> : null}
                </View>
              ))}
            </View>
          ))}

          <View style={s.row} wrap={false}>
            <View style={[s.cell, { width: "58%", padding: 8 }]}>
              <Text style={s.label}>Total books</Text>
              <Text>{info.copies}</Text>
              <Text style={[s.label, { marginTop: 8 }]}>Amount in words</Text>
              <Text>Rupees {amountInWords(invoice.grandTotal)}</Text>
              {qrDataUrl ? (
                <View style={{ marginTop: 8 }}>
                  <Text style={s.label}>Scan to pay (UPI)</Text>
                  <Image src={qrDataUrl} style={{ width: 68, height: 68, marginTop: 3 }} />
                </View>
              ) : null}
            </View>
            <View style={{ width: "42%" }}>
              {totals.map(([label, value, strong]) => (
                <View key={label} style={[s.between, s.section, { paddingVertical: 6, paddingHorizontal: 8 }, strong ? { backgroundColor: TINT } : {}]}>
                  <Text style={{ fontWeight: strong ? 700 : 400 }}>{label}</Text>
                  <Text style={{ fontWeight: strong ? 700 : 400 }}>{rupees(value)}</Text>
                </View>
              ))}
            </View>
          </View>

          <View style={[s.row, { borderTopWidth: 1, borderTopColor: LINE }]} wrap={false}>
            <View style={[s.cell, { width: "58%", padding: 8 }]}>
              <Text style={s.label}>Terms & conditions</Text>
              {info.terms.map((t, i) => (
                <Text key={i} style={{ fontSize: 8, marginTop: 2 }}>{i + 1}. {t}</Text>
              ))}
            </View>
            <View style={{ width: "42%", padding: 8, alignItems: "center", justifyContent: "space-between" }}>
              <Text style={{ fontWeight: 700, textAlign: "center" }}>For {company.name}</Text>
              <Text style={{ marginTop: 42 }}>Authorised Signatory</Text>
            </View>
          </View>
        </View>
      </Page>
    </Document>
  );
}
