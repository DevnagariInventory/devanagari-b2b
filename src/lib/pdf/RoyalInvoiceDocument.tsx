import { Defs, Document, Image, LinearGradient, Page, Path, Stop, StyleSheet, Svg, Text, View } from "@react-pdf/renderer";
import type { InvoiceDetail } from "@/db/invoices";
import { amountInWords } from "@/lib/amount-words";
import { billInfo, dmy, money, rupees } from "./bill-parts";
import { SANS, SERIF } from "./fonts";
import Logo, { hasLogo } from "./Logo";

// The showpiece layout, in the logo's red: a slanted gradient banner, summary tiles and a solid footer strip.

const RED = "#c8102e";
const DEEP = "#7a0a1c";
const DARK = "#1c1917";
const MUTED = "#78716c";
const ROSE = "#fff1f2";
const LINE = "#f1e4e6";
const WIDTH = 595; // A4 width in points
const BANNER = 150;
const TOP = 28; // top margin of every page; the banner on page 1 climbs back over it

const s = StyleSheet.create({
  page: { paddingTop: TOP, paddingBottom: 58, fontFamily: SANS, fontSize: 9.5, color: DARK, lineHeight: 1.4 },
  body: { paddingHorizontal: 34 },
  row: { flexDirection: "row" },
  between: { flexDirection: "row", justifyContent: "space-between" },
  label: { fontSize: 7.5, letterSpacing: 1.4, color: MUTED, textTransform: "uppercase" },
  tile: { flexGrow: 1, flexShrink: 1, flexBasis: 0, borderWidth: 1, borderColor: LINE, borderRadius: 8, paddingVertical: 8, paddingHorizontal: 12 },
  th: { flexDirection: "row", backgroundColor: DARK, borderRadius: 6, paddingVertical: 8, paddingHorizontal: 8 },
  tr: { flexDirection: "row", alignItems: "center", paddingVertical: 8, paddingHorizontal: 8, borderBottomWidth: 1, borderBottomColor: LINE },
  no: { width: 28 },
  item: { flexGrow: 1, flexShrink: 1, flexBasis: 0, paddingRight: 6 },
  qty: { width: 40, textAlign: "right" },
  rate: { width: 62, textAlign: "right" },
  disc: { width: 40, textAlign: "right" },
  gst: { width: 36, textAlign: "right" },
  amt: { width: 78, textAlign: "right" },
});

export default function RoyalInvoiceDocument({ invoice, qrDataUrl }: { invoice: InvoiceDetail; qrDataUrl?: string }) {
  const { company, customer, items } = invoice;
  const info = billInfo(invoice);
  const head = { color: "#ffffff", fontWeight: 600, fontSize: 8, letterSpacing: 0.8 } as const;
  const lines: [string, number][] = [
    ["Subtotal", invoice.subtotal],
    ...(info.hasGst ? [["GST", invoice.gst] as [string, number]] : []),
    ["Received", invoice.paid],
    ["Balance due", invoice.balance],
  ];

  return (
    <Document title={`Invoice ${invoice.number}`} author={company.name}>
      <Page size="A4" style={s.page}>
        <View style={{ height: BANNER, marginTop: -TOP }}>
          <Svg width={WIDTH} height={BANNER} style={{ position: "absolute", top: 0, left: 0 }}>
            <Defs>
              <LinearGradient id="banner" x1="0" y1="0" x2="1" y2="1">
                <Stop offset="0" stopColor={DEEP} />
                <Stop offset="1" stopColor={RED} />
              </LinearGradient>
            </Defs>
            <Path d={`M0 0 H${WIDTH} V${BANNER - 32} L0 ${BANNER} Z`} fill="url('#banner')" />
            <Path d={`M0 ${BANNER} L${WIDTH} ${BANNER - 32} V${BANNER - 26} L0 ${BANNER + 6} Z`} fill={DARK} />
          </Svg>
          <View style={[s.between, { paddingHorizontal: 34, paddingTop: 22 }]}>
            <View style={[s.row, { flexGrow: 1, flexShrink: 1 }]}>
              {hasLogo() ? (
                <View style={{ backgroundColor: "#ffffff", borderRadius: 10, padding: 6, marginRight: 14, alignSelf: "flex-start" }}>
                  <Logo size={66} />
                </View>
              ) : null}
              <View style={{ maxWidth: 265 }}>
                <Text style={{ color: "#ffffff", fontFamily: SERIF, fontWeight: 700, fontSize: 19, lineHeight: 1.35 }}>{company.name}</Text>
                <Text style={{ color: "#ffe4e6", fontSize: 8.5, marginTop: 3 }}>{company.address}</Text>
                <Text style={{ color: "#ffe4e6", fontSize: 8.5 }}>{info.contact}</Text>
                <Text style={{ color: "#ffe4e6", fontSize: 8.5 }}>
                  {[company.gstin && `GSTIN: ${company.gstin}`, info.pan && `PAN: ${info.pan}`].filter(Boolean).join("   ")}
                </Text>
              </View>
            </View>
            <Text style={{ color: "#ffffff", fontWeight: 700, fontSize: 28, letterSpacing: 3, lineHeight: 1.2 }}>INVOICE</Text>
          </View>
        </View>

        <View style={s.body}>
          <View style={[s.row, { gap: 10, marginTop: 14 }]}>
            <View style={s.tile}>
              <Text style={s.label}>Invoice no.</Text>
              <Text style={{ fontWeight: 700, fontSize: 13 }}>{invoice.number}</Text>
            </View>
            <View style={s.tile}>
              <Text style={s.label}>Date</Text>
              <Text style={{ fontWeight: 700, fontSize: 13 }}>{dmy(invoice.date)}</Text>
            </View>
            <View style={s.tile}>
              <Text style={s.label}>Total books</Text>
              <Text style={{ fontWeight: 700, fontSize: 13 }}>{info.copies}</Text>
            </View>
            <View style={[s.tile, { backgroundColor: RED, borderColor: RED }]}>
              <Text style={[s.label, { color: "#ffe4e6" }]}>Balance due</Text>
              <Text style={{ fontWeight: 700, fontSize: 13, color: "#ffffff" }}>{rupees(invoice.balance)}</Text>
            </View>
          </View>

          <View style={[s.between, { marginTop: 18, gap: 20 }]}>
            <View style={{ borderLeftWidth: 3, borderLeftColor: RED, paddingLeft: 10, flexGrow: 1, flexShrink: 1, flexBasis: 0 }}>
              <Text style={s.label}>Billed to</Text>
              <Text style={{ fontWeight: 700, fontSize: 13, marginTop: 2, marginBottom: 2 }}>{customer.name}</Text>
              {info.customerLines.map((line) => (
                <Text key={line} style={{ color: MUTED }}>{line}</Text>
              ))}
            </View>
            {info.dispatch.length > 0 ? (
              <View style={{ width: 200 }}>
                <Text style={s.label}>Dispatch</Text>
                {info.dispatch.map(([label, value]) => (
                  <View key={label} style={[s.between, { marginTop: 3 }]}>
                    <Text style={{ color: MUTED }}>{label}</Text>
                    <Text style={{ maxWidth: 120, textAlign: "right", fontWeight: 600 }}>{value}</Text>
                  </View>
                ))}
              </View>
            ) : null}
          </View>

          <View style={{ marginTop: 18 }}>
            <View style={s.th} fixed>
              <Text style={[head, s.no]}>NO.</Text>
              <Text style={[head, s.item]}>BOOK</Text>
              <Text style={[head, s.qty]}>QTY</Text>
              <Text style={[head, s.rate]}>PRICE</Text>
              <Text style={[head, s.disc]}>DISC</Text>
              {info.hasGst ? <Text style={[head, s.gst]}>GST</Text> : null}
              <Text style={[head, s.amt]}>AMOUNT</Text>
            </View>
            {items.map((it, i) => (
              <View key={i} style={s.tr} wrap={false}>
                <View style={s.no}>
                  <View style={{ width: 17, height: 17, borderRadius: 9, backgroundColor: ROSE, alignItems: "center", justifyContent: "center" }}>
                    <Text style={{ fontSize: 8, fontWeight: 700, color: RED }}>{i + 1}</Text>
                  </View>
                </View>
                <View style={s.item}>
                  <Text style={{ fontWeight: 600, fontSize: 10 }}>{it.name}</Text>
                  <Text style={{ fontSize: 8, color: MUTED }}>
                    {[it.author, it.isbn && `ISBN ${it.isbn}`].filter(Boolean).join("  ·  ")}
                  </Text>
                </View>
                <Text style={s.qty}>{it.quantity}</Text>
                <Text style={s.rate}>{money(it.rate)}</Text>
                <Text style={[s.disc, { color: RED }]}>{it.discountPercent}%</Text>
                {info.hasGst ? <Text style={s.gst}>{it.gstPercent}%</Text> : null}
                <Text style={[s.amt, { fontWeight: 700 }]}>{money(it.amount)}</Text>
              </View>
            ))}
          </View>

          <View style={[s.between, { marginTop: 16, gap: 20 }]} wrap={false}>
            <View style={{ flexGrow: 1, flexShrink: 1, flexBasis: 0 }}>
              <View style={{ backgroundColor: ROSE, borderRadius: 8, padding: 11 }}>
                <Text style={[s.label, { color: RED }]}>Amount in words</Text>
                <Text style={{ fontWeight: 600, marginTop: 2 }}>Rupees {amountInWords(invoice.grandTotal)}</Text>
              </View>
              {qrDataUrl ? (
                <View style={[s.row, { marginTop: 10, alignItems: "center", gap: 10 }]}>
                  <Image src={qrDataUrl} style={{ width: 70, height: 70 }} />
                  <View>
                    <Text style={{ fontWeight: 700 }}>Scan to pay</Text>
                    <Text style={{ color: MUTED, fontSize: 8.5 }}>Any UPI app</Text>
                  </View>
                </View>
              ) : null}
            </View>
            <View style={{ width: 220 }}>
              {lines.map(([label, value]) => (
                <View key={label} style={[s.between, { paddingVertical: 4, paddingHorizontal: 12 }]}>
                  <Text style={{ color: MUTED }}>{label}</Text>
                  <Text style={{ fontWeight: 600 }}>{rupees(value)}</Text>
                </View>
              ))}
              <View style={[s.between, { backgroundColor: DARK, borderRadius: 8, paddingVertical: 10, paddingHorizontal: 12, marginTop: 6, alignItems: "center" }]}>
                <Text style={{ color: "#ffffff", fontWeight: 700 }}>Grand total</Text>
                <Text style={{ color: "#ffffff", fontWeight: 700, fontSize: 15, lineHeight: 1.3 }}>{rupees(invoice.grandTotal)}</Text>
              </View>
            </View>
          </View>

          <View style={[s.between, { marginTop: 26, alignItems: "flex-end", gap: 24 }]} wrap={false}>
            <View style={{ flexGrow: 1, flexShrink: 1, flexBasis: 0 }}>
              {info.terms.length > 0 ? <Text style={[s.label, { color: RED }]}>Terms & conditions</Text> : null}
              {info.terms.map((t, i) => (
                <Text key={i} style={{ fontSize: 8.5, color: MUTED, marginTop: 2 }}>{i + 1}. {t}</Text>
              ))}
            </View>
            <View style={{ width: 170, alignItems: "center" }}>
              <Text style={{ fontWeight: 700, fontSize: 9 }}>For {company.name}</Text>
              <View style={{ width: 150, borderTopWidth: 1, borderTopColor: RED, marginTop: 36, paddingTop: 3, alignItems: "center" }}>
                <Text style={{ fontSize: 8.5 }}>Authorised Signatory</Text>
              </View>
            </View>
          </View>
        </View>

        <View fixed style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: 34, backgroundColor: RED, alignItems: "center", justifyContent: "center" }}>
          <Text style={{ color: "#ffffff", fontWeight: 700, fontSize: 10 }}>धन्यवाद  ·  Thank you for your business</Text>
        </View>
      </Page>
    </Document>
  );
}
