import { Document, Page, StyleSheet, Text, View } from "@react-pdf/renderer";
import type { InvoiceDetail } from "@/db/invoices";
import { amountInWords } from "@/lib/amount-words";
import { SANS } from "./fonts";
import Logo from "./Logo";

// The publisher's own bill layout: a ruled "Selling Invoice" with ISBN, author and per-book amount columns.

const NAVY = "#0f2a5c";
const B = "#000000";

const s = StyleSheet.create({
  page: { padding: 30, fontFamily: SANS, fontSize: 9, color: B, lineHeight: 1.35 },
  frame: { borderTopWidth: 1, borderLeftWidth: 1, borderColor: B },
  box: { borderRightWidth: 1, borderBottomWidth: 1, borderColor: B, paddingVertical: 4, paddingHorizontal: 4 },
  row: { flexDirection: "row" },
  between: { flexDirection: "row", justifyContent: "space-between" },
  bold: { fontWeight: 700 },
});

const COLS = [
  { h: "ISBN", w: 66 },
  { h: "PARTICULARS", w: 0 }, // takes the remaining width
  { h: "HSN/SAC CODE", w: 46 },
  { h: "AUTHOR", w: 74 },
  { h: "QTY.", w: 34, right: true },
  { h: "PRICE", w: 50, right: true },
  { h: "DISC%", w: 40, right: true },
  { h: "1 book amount", w: 46, right: true },
  { h: "AMOUNT", w: 62, right: true },
];
const col = (i: number) => (COLS[i].w ? { width: COLS[i].w } : { flexGrow: 1, flexShrink: 1, flexBasis: 0 });

const money = (n: number) => n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const dmy = (iso: string) => iso.split("-").reverse().join("-");

export default function SellingInvoiceDocument({ invoice }: { invoice: InvoiceDetail }) {
  const { company, customer, items } = invoice;
  // A GSTIN is the state code (2) + PAN (10) + 3 more characters.
  const pan = company.gstin.length === 15 ? company.gstin.slice(2, 12) : "";
  const terms = company.terms.split("\n").map((t) => t.trim().replace(/^\d+[.)]\s*/, "")).filter(Boolean);
  const copies = items.reduce((n, i) => n + i.quantity, 0);
  const party = [customer.name, customer.city].filter(Boolean).join(", ");
  const totals: [string, number, boolean?][] = [
    ["Total", invoice.subtotal],
    ...(invoice.gst > 0 ? [["GST", invoice.gst] as [string, number]] : []),
    ...(invoice.paid > 0 ? [["Received", invoice.paid] as [string, number]] : []),
    ["REMAINING AMOUNT", invoice.balance],
    ["NET TOTAL", invoice.grandTotal, true],
  ];
  const lines = items.map((it) => [
    it.isbn,
    it.name,
    "",
    it.author ?? "",
    String(it.quantity),
    money(it.rate),
    `${it.discountPercent}%`,
    money(it.quantity ? it.amount / it.quantity : 0),
    money(it.amount),
  ]);

  return (
    <Document title={`Selling invoice ${invoice.number}`} author={company.name}>
      <Page size="A4" style={s.page}>
        <View style={s.frame}>
          <View style={[s.box, s.row, { alignItems: "center", paddingVertical: 8 }]}>
            <View style={{ width: 60, alignItems: "center" }}>
              <Logo
                size={58}
                fallback={
                  <View style={{ alignItems: "center" }}>
                    <View style={{ width: 36, height: 36, borderRadius: 4, backgroundColor: "#ec4899", alignItems: "center", justifyContent: "center" }}>
                      <Text style={{ color: "#ffffff", fontFamily: "NotoDeva", fontWeight: 700, fontSize: 22, lineHeight: 1.5 }}>दे</Text>
                    </View>
                    <Text style={{ fontFamily: "NotoDeva", fontWeight: 700, fontSize: 8.5 }}>देवनागरी</Text>
                  </View>
                }
              />
            </View>
            <View style={{ flexGrow: 1, flexShrink: 1, alignItems: "center" }}>
              <Text style={{ color: NAVY, fontWeight: 700, fontSize: 22, lineHeight: 1.3, textAlign: "center" }}>
                {company.name.toUpperCase()}
              </Text>
              <Text style={{ fontSize: 8.5, textAlign: "center" }}>
                {company.address}
                {company.phone ? `  Contact - ${company.phone}` : ""}
              </Text>
              <Text style={[s.bold, { fontSize: 9 }]}>
                {[pan && `PAN NO. ${pan}`, company.gstin && `GSTN: ${company.gstin}`].filter(Boolean).join(" , ")}
              </Text>
            </View>
          </View>

          <View style={s.box}>
            <Text style={[s.bold, { fontSize: 11, textAlign: "center" }]}>SELLING INVOICE</Text>
          </View>

          <View style={s.row}>
            <View style={[s.box, { width: "55%" }]}>
              <Text style={{ textDecoration: "underline" }}>BILL TO COPY</Text>
              <Text style={[s.bold, { fontSize: 10.5, marginTop: 8 }]}>{party}</Text>
              {customer.address ? <Text>{customer.address}</Text> : null}
              {customer.mobile ? <Text>{customer.mobile}</Text> : null}
              {customer.gstin ? <Text>GSTIN: {customer.gstin}</Text> : null}
            </View>
            <View style={{ width: "45%" }}>
              <Text style={s.box}>Date : {dmy(invoice.date)}</Text>
              <Text style={s.box}>Transport - {invoice.transport}</Text>
              <Text style={s.box}>Bill no : {invoice.number}</Text>
              <View style={[s.box, s.between, { flexGrow: 1 }]}>
                <Text>Bundles  {invoice.bundles}</Text>
                <Text>Order No. {invoice.orderNo}</Text>
              </View>
            </View>
          </View>

          <View style={s.row} fixed>
            {COLS.map((c, i) => (
              <View key={i} style={[s.box, col(i)]}>
                <Text style={[s.bold, { fontSize: 8, textAlign: c.right ? "right" : "left" }]}>{c.h}</Text>
              </View>
            ))}
          </View>
          {lines.map((line, ri) => (
            <View key={ri} style={s.row} wrap={false}>
              {line.map((text, i) => (
                <View key={i} style={[s.box, col(i)]}>
                  <Text style={[{ fontSize: 8.5, textAlign: COLS[i].right ? "right" : "left" }, i === 1 || i === 3 ? s.bold : {}]}>
                    {text}
                  </Text>
                </View>
              ))}
            </View>
          ))}

          <View wrap={false}>
            <View style={s.row}>
              <View style={[s.box, { width: "66%", alignItems: "flex-end" }]}>
                <Text>Total No. of Books  =  {copies}</Text>
              </View>
              <View style={[s.box, { width: "34%" }]} />
            </View>
            <View style={s.row}>
              <View style={[s.box, { width: "66%" }]}>
                <Text>Rupees: {amountInWords(invoice.grandTotal)}</Text>
              </View>
              <View style={{ width: "34%" }}>
                {totals.map(([label, value, strong]) => (
                  <View key={label} style={[s.box, s.between, { paddingVertical: 6 }]}>
                    <Text style={strong ? s.bold : {}}>{label}</Text>
                    <Text style={strong ? s.bold : {}}>{money(value)}</Text>
                  </View>
                ))}
              </View>
            </View>
          </View>
        </View>

        <View style={{ marginTop: 24 }} wrap={false}>
          {terms.length > 0 ? (
            <View>
              <Text style={{ fontSize: 11 }}>TERMS:</Text>
              {terms.map((t, i) => (
                <Text key={i} style={{ marginTop: 4 }}>
                  {i + 1}.  {t}
                </Text>
              ))}
            </View>
          ) : null}
          <View style={{ alignItems: "flex-end", marginTop: 18 }}>
            <Text style={[s.bold, { fontSize: 14 }]}>{company.name.toUpperCase()}</Text>
            <Text style={{ marginTop: 32, marginRight: 40 }}>Authorised Signatory</Text>
          </View>
        </View>
        <Text
          fixed
          style={{ position: "absolute", bottom: 16, right: 30, fontSize: 8 }}
          render={({ pageNumber, totalPages }) => (totalPages > 1 ? `Page ${pageNumber} of ${totalPages}` : "")}
        />
      </Page>
    </Document>
  );
}
