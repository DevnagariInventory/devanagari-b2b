import { Document, Page, StyleSheet, Text, View } from "@react-pdf/renderer";
import type { AuthorStatement } from "@/db/royalty";
import type { Company } from "@/db/schema";
import type { RoyaltyTerm } from "@/lib/royalty-math";
import { ENTRY_LABEL } from "@/lib/validation-ops";
import { SANS } from "./fonts";
import Logo, { hasLogo } from "./Logo";

// Author Royalty & Stock Ledger, laid out after the publisher's own sample statement.

const NAVY = "#1e3a8a";
const MUTED = "#64748b";
const LINE = "#cbd5e1";
const TINT = "#eff6ff";

const s = StyleSheet.create({
  page: { paddingTop: 36, paddingHorizontal: 32, paddingBottom: 48, fontFamily: SANS, fontSize: 9, color: "#111827", lineHeight: 1.4 },
  between: { flexDirection: "row", justifyContent: "space-between" },
  h: { color: NAVY, fontWeight: 700, fontSize: 11.5, borderLeftWidth: 3, borderLeftColor: NAVY, paddingLeft: 7, marginTop: 14, marginBottom: 6 },
  table: { borderTopWidth: 1, borderLeftWidth: 1, borderColor: LINE },
  row: { flexDirection: "row" },
  cell: { borderRightWidth: 1, borderBottomWidth: 1, borderColor: LINE, paddingVertical: 4, paddingHorizontal: 4 },
});

interface Col {
  h: string;
  w: number; // share of the table width
  right?: boolean;
}

function Table({ cols, rows, total }: { cols: Col[]; rows: string[][]; total?: string[] }) {
  const box = (c: Col) => [s.cell, { width: `${c.w}%` }];
  // The total row's label runs across the empty cells after it, so it stays on one line.
  let span = 1;
  while (total && span < total.length && total[span] === "") span++;
  const spanWidth = cols.slice(0, span).reduce((w, c) => w + c.w, 0);
  const align = (c: Col) => ({ textAlign: c.right ? ("right" as const) : ("left" as const) });
  return (
    <View style={s.table}>
      <View style={[s.row, { backgroundColor: NAVY }]} wrap={false}>
        {cols.map((c, i) => (
          <View key={i} style={box(c)}>
            <Text style={[{ color: "#ffffff", fontWeight: 700, fontSize: 8 }, align(c)]}>{c.h}</Text>
          </View>
        ))}
      </View>
      {rows.map((r, ri) => (
        <View key={ri} style={s.row} wrap={false}>
          {cols.map((c, i) => (
            <View key={i} style={box(c)}>
              <Text style={[{ fontSize: 8.5 }, align(c)]}>{r[i]}</Text>
            </View>
          ))}
        </View>
      ))}
      {rows.length === 0 ? (
        <View style={[s.cell, { width: "100%" }]}>
          <Text style={{ color: MUTED }}>इस अवधि में कोई प्रविष्टि नहीं (No entries in this period)</Text>
        </View>
      ) : null}
      {total && rows.length > 0 ? (
        <View style={[s.row, { backgroundColor: TINT }]} wrap={false}>
          {cols.map((c, i) =>
            i > 0 && i < span ? null : (
              <View key={i} style={i === 0 ? [s.cell, { width: `${spanWidth}%` }] : box(c)}>
                <Text style={[{ fontSize: 8.5, fontWeight: 700, color: NAVY }, align(c)]}>{total[i]}</Text>
              </View>
            )
          )}
        </View>
      ) : null}
    </View>
  );
}

const MONTHS = ["जनवरी", "फ़रवरी", "मार्च", "अप्रैल", "मई", "जून", "जुलाई", "अगस्त", "सितम्बर", "अक्टूबर", "नवम्बर", "दिसम्बर"];
const monthName = (m: string) => `${MONTHS[Number(m.slice(5, 7)) - 1]} ${m.slice(0, 4)}`;
const dmy = (iso: string) => iso.split("-").reverse().join("-");
const qty = (n: number) => n.toLocaleString("en-IN");
const money = (n: number) => n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const rs = (n: number) => `₹${money(n)}`;
const basis = (t: RoyaltyTerm) =>
  t.method === "fixed" ? `₹${money(t.value)} प्रति पुस्तक` : t.method === "profit" ? `लाभ का ${t.value}%` : `MRP का ${t.value}%`;
const MODE: Record<string, string> = { cash: "नकद (Cash)", upi: "UPI", bank: "बैंक ट्रांसफर", cheque: "चेक (Cheque)" };

export default function RoyaltyLedgerDocument({
  statement, company, printedOn,
}: {
  statement: AuthorStatement;
  company: Company;
  printedOn: string;
}) {
  const { author, books, ledger, dispatches, direct, payments, editions, otherInward, channels, giveaways, from, to } = statement;
  const statementId = `STMT-${to.slice(0, 4)}-${String(author.id).padStart(3, "0")}`;
  const hasAdjust = ledger.months.some((m) => m.adjust !== 0);
  const hasWeb = ledger.months.some((m) => m.web !== 0);
  const hasOpening = ledger.openingStock !== 0 || ledger.openingBalance !== 0;
  const paidTotal = payments.reduce((t, p) => t + p.amount, 0);

  // The website and stock-correction columns only appear when there is something in them.
  const pick = <T,>(cells: T[]) => cells.filter((_, i) => (i !== 4 || hasWeb) && (i !== 6 || hasAdjust));
  const allCols: Col[] = [
    { h: "माह\n(Month)", w: hasAdjust ? 11 : 13 },
    { h: "प्रिंटिंग\nआवक\n(Inward)", w: 9, right: true },
    { h: "B2B\nबिक्री\n(Store)", w: 8, right: true },
    { h: "रिटेल /\nऑनलाइन\n(Direct)", w: 10, right: true },
    { h: "वेब-\nसाइट\n(Web)", w: 8, right: true },
    { h: "निःशुल्क\n/ क्षति\n(Free)", w: 8, right: true },
    { h: "समायो-\nजन\n(Adj.)", w: 8, right: true },
    { h: "शुद्ध\nबिक्री\n(Net)", w: 8, right: true },
    { h: "शेष\nस्टॉक\n(Closing)", w: 10, right: true },
    { h: "अर्जित\nरॉयल्टी\n(₹)", w: hasAdjust ? 10 : 12, right: true },
    { h: "भुगतान\n(Paid ₹)", w: hasAdjust ? 10 : 12, right: true },
    { h: "बकाया\n(Balance ₹)", w: hasAdjust ? 10 : 12, right: true },
  ];
  const shown = pick(allCols);
  const width = shown.reduce((n, c) => n + c.w, 0);
  const monthCols = shown.map((c) => ({ ...c, w: (c.w * 100) / width }));
  const monthRows = ledger.months.map((m) =>
    pick([
      monthName(m.month), qty(m.inward), qty(m.b2b), qty(m.direct), qty(m.web), qty(m.free), qty(m.adjust),
      qty(m.netSold), qty(m.closing), money(m.earned), money(m.paid), money(m.balance),
    ])
  );
  const t = ledger.totals;
  const bases = [...new Set(books.map((b) => basis(b.term)))];
  const authorBasis = bases.length === 0 ? `MRP का ${author.royaltyPercent}%` : bases.length === 1 ? bases[0] : "पुस्तक अनुसार (नीचे देखें)";
  const hasProfit = books.some((b) => b.term.method === "profit");

  return (
    <Document title={`Royalty ledger ${author.name}`} author={company.name}>
      <Page size="A4" style={s.page}>
        <View style={[s.between, { borderBottomWidth: 2, borderBottomColor: NAVY, paddingBottom: 8 }]}>
          {hasLogo() ? (
            <View style={{ marginRight: 8 }}>
              <Logo size={54} />
            </View>
          ) : null}
          <View style={{ width: hasLogo() ? "48%" : "60%" }}>
            <Text style={{ color: NAVY, fontWeight: 700, fontSize: 17, lineHeight: 1.5 }}>देवनागरी प्रकाशन</Text>
            <Text style={{ color: NAVY, fontWeight: 700, fontSize: 11 }}>{company.name}</Text>
            <Text style={{ color: MUTED, fontSize: 8.5, marginTop: 3 }}>
              पुस्तक प्रकाशन, वितरण एवं रॉयल्टी प्रबंधन विभाग | www.Devanagaribooks.com
            </Text>
          </View>
          <View style={{ width: "38%", alignItems: "flex-end" }}>
            <Text style={{ fontWeight: 700, fontSize: 11 }}>AUTHOR ROYALTY & STOCK LEDGER</Text>
            <Text style={{ color: MUTED, fontSize: 8.5, marginTop: 3 }}>स्टेटमेंट ID: {statementId}</Text>
            <Text style={{ color: MUTED, fontSize: 8.5 }}>दिनांक: {dmy(printedOn)}</Text>
          </View>
        </View>

        <Text style={s.h}>1. लेखक एवं पुस्तक का मूल विवरण (Author & Book Profile)</Text>
        <Table
          cols={[{ h: "लेखक का नाम (Author)", w: 40 }, { h: "रॉयल्टी आधार (Basis)", w: 25 }, { h: "स्टेटमेंट अवधि (Period)", w: 35 }]}
          rows={[[author.name, authorBasis, `${dmy(from)} से ${dmy(to)}`]]}
        />
        <View style={{ height: 5 }} />
        <Table
          cols={[
            { h: "पुस्तक का शीर्षक (Book)", w: 31 },
            { h: "पुस्तक कोड / ISBN", w: 18 },
            { h: "MRP", w: 11, right: true },
            { h: "रॉयल्टी आधार", w: 18 },
            { h: "प्रति पुस्तक रॉयल्टी", w: 12, right: true },
            { h: "वर्तमान स्टॉक", w: 10, right: true },
          ]}
          rows={books.map((b) => [
            b.name, b.isbn || b.sku, rs(b.mrp), basis(b.term), b.perCopy === null ? "बिक्री अनुसार" : rs(b.perCopy), qty(b.stock),
          ])}
        />

        <Text style={s.h} minPresenceAhead={60}>2. संस्करण-वार प्रिंटिंग, प्रारंभ से अब तक (Edition-wise Printing)</Text>
        <Table
          cols={[
            { h: "पुस्तक (Book)", w: 46 }, { h: "संस्करण (Edition)", w: 22 },
            { h: "छपने भेजी (Printed)", w: 16, right: true }, { h: "प्राप्त (Received)", w: 16, right: true },
          ]}
          rows={editions.map((e) => [e.book, e.edition || "-", qty(e.printed), qty(e.received)])}
          total={[
            "कुल (Total)", "",
            qty(editions.reduce((n, e) => n + e.printed, 0)), qty(editions.reduce((n, e) => n + e.received, 0)),
          ]}
        />
        {otherInward ? (
          <Text style={{ marginTop: 4, color: MUTED }}>बिना प्रिंट ऑर्डर के स्टॉक में जोड़ी गई प्रतियाँ: {qty(otherInward)}</Text>
        ) : null}

        <Text style={s.h} minPresenceAhead={80}>3. मासिक स्टॉक एवं रॉयल्टी सारांश (Monthly Stock & Royalty Summary)</Text>
        {hasOpening ? (
          <Text style={{ marginBottom: 4, color: MUTED }}>
            प्रारंभिक स्टॉक (Opening stock): {qty(ledger.openingStock)}    पिछला बकाया (Opening balance): {rs(ledger.openingBalance)}
          </Text>
        ) : null}
        <Table
          cols={monthCols}
          rows={monthRows}
          total={pick([
            "कुल (Total)", qty(t.inward), qty(t.b2b), qty(t.direct), qty(t.web), qty(t.free), qty(t.adjust),
            qty(t.netSold), qty(ledger.closingStock), rs(t.earned), rs(t.paid), rs(ledger.balance),
          ])}
        />

        {hasWeb ? (
          <Text style={{ marginTop: 4, color: MUTED }}>वेबसाइट की प्रतियाँ इस स्टॉक से घटाई नहीं गई हैं (Website copies are not taken off this stock).</Text>
        ) : null}

        <Text style={s.h} minPresenceAhead={60}>4. प्रतियाँ कहाँ गईं (Distribution by Channel)</Text>
        <Table
          cols={[
            { h: "पुस्तक (Book)", w: 28 }, { h: "डिस्ट्री-\nब्यूटर", w: 9, right: true }, { h: "रिटेलर", w: 8, right: true },
            { h: "कोचिंग", w: 8, right: true }, { h: "अन्य\nदुकान", w: 8, right: true }, { h: "ऑनलाइन", w: 10, right: true },
            { h: "सीधी\nबिक्री", w: 8, right: true }, { h: "वापसी", w: 9, right: true }, { h: "शुद्ध\nबिक्री", w: 12, right: true },
          ]}
          rows={channels.map((c) => [
            c.book, qty(c.distributor), qty(c.retailer), qty(c.coaching), qty(c.otherShop), qty(c.online),
            qty(c.directSale), qty(c.returned), qty(c.net),
          ])}
        />

        <Text style={s.h} minPresenceAhead={60}>5. B2B डिस्ट्रीब्यूशन एवं बुकस्टोर वार विवरण (Channel-wise Dispatch Ledger)</Text>
        <Table
          cols={[
            { h: "दिनांक", w: 12 }, { h: "बिल / चालान नं.", w: 12 }, { h: "डिस्ट्रीब्यूटर / बुकस्टोर", w: 28 }, { h: "शहर", w: 12 },
            { h: "भेजी\nप्रतियाँ", w: 8, right: true }, { h: "वापसी", w: 8, right: true }, { h: "शुद्ध बिक्री", w: 8, right: true },
            { h: "रॉयल्टी (₹)", w: 12, right: true },
          ]}
          rows={dispatches.map((d) => [
            dmy(d.date), d.number, d.customer, d.city, qty(d.sent), qty(d.returned), qty(d.net), money(d.royalty),
          ])}
          total={[
            "कुल (Total)", "", "", "",
            qty(dispatches.reduce((n, d) => n + d.sent, 0)),
            qty(dispatches.reduce((n, d) => n + d.returned, 0)),
            qty(dispatches.reduce((n, d) => n + d.net, 0)),
            rs(dispatches.reduce((n, d) => n + d.royalty, 0)),
          ]}
        />

        <Text style={s.h} minPresenceAhead={60}>6. रिटेल / ऑनलाइन बिक्री विवरण (Retail & Online Sales)</Text>
        <Table
          cols={[
            { h: "दिनांक", w: 12 }, { h: "प्रकार (Type)", w: 16 }, { h: "पुस्तक (Book)", w: 28 }, { h: "चैनल / ऑर्डर नं.", w: 24 },
            { h: "प्रतियाँ", w: 8, right: true }, { h: "रॉयल्टी (₹)", w: 12, right: true },
          ]}
          rows={direct.map((d) => [
            dmy(d.date), ENTRY_LABEL[d.type], d.book, [d.channel, d.reference].filter(Boolean).join(" · "), qty(d.qty), money(d.royalty),
          ])}
          total={[
            "कुल (Total)", "", "", "",
            qty(direct.reduce((n, d) => n + d.qty, 0)),
            rs(direct.reduce((n, d) => n + d.royalty, 0)),
          ]}
        />

        <Text style={s.h} minPresenceAhead={60}>7. निःशुल्क, नमूना एवं क्षतिग्रस्त प्रतियाँ (Free & Specimen Copies)</Text>
        <Table
          cols={[{ h: "दिनांक", w: 16 }, { h: "पुस्तक (Book)", w: 52 }, { h: "प्रकार (Type)", w: 20 }, { h: "प्रतियाँ", w: 12, right: true }]}
          rows={giveaways.map((g) => [dmy(g.date), g.book, ENTRY_LABEL[g.type], qty(g.quantity)])}
          total={["कुल (Total)", "", "", qty(giveaways.reduce((n, g) => n + g.quantity, 0))]}
        />

        <Text style={s.h} minPresenceAhead={60}>8. रॉयल्टी भुगतान लेजर (Royalty Payout History)</Text>
        <Table
          cols={[
            { h: "भुगतान दिनांक", w: 14 }, { h: "वाउचर / UTR नंबर", w: 20 }, { h: "भुगतान का माध्यम", w: 18 },
            { h: "विवरण (Remarks)", w: 32 }, { h: "भुगतान राशि (₹)", w: 16, right: true },
          ]}
          rows={payments.map((p) => [dmy(p.date), p.reference, MODE[p.mode] ?? p.mode, p.note, money(p.amount)])}
          total={["कुल भुगतान (Total Paid)", "", "", "", rs(paidTotal)]}
        />

        <View wrap={false}>
          <View style={{ marginTop: 14, padding: 8, backgroundColor: "#f8fafc", borderLeftWidth: 3, borderLeftColor: "#0284c7" }}>
            <Text style={{ fontWeight: 700 }}>कैलकुलेशन नियम एवं टिप्पणियाँ (Calculation Logic):</Text>
            <Text>• शुद्ध बिक्री: Net Sold = (B2B Sales + Direct Sales{hasWeb ? " + Website Sales" : ""}) - Sales Return. केवल शुद्ध बिक्री पर ही रॉयल्टी देय है।</Text>
            <Text>• शेष स्टॉक: Closing = Opening + Printed Inward - (Net Sold{hasWeb ? " without Website" : ""} + Free/Damaged){hasAdjust ? " ± Adjustments" : ""}.</Text>
            {hasProfit ? <Text>• लाभ आधारित रॉयल्टी: (बिक्री मूल्य - प्रति पुस्तक लागत) का निर्धारित प्रतिशत; लागत से कम मूल्य पर रॉयल्टी शून्य।</Text> : null}
            <Text>• कर कटौती (TDS): नियमानुसार लागू होने पर धारा 194J के अंतर्गत TDS कटौती अलग से समायोजित की जाएगी।</Text>
          </View>
          <View style={[s.between, { marginTop: 44 }]}>
            <Text style={{ width: 170, borderTopWidth: 1, paddingTop: 4 }}>लेखक के हस्ताक्षर (Author Signature)</Text>
            <Text style={{ width: 200, borderTopWidth: 1, paddingTop: 4, textAlign: "right" }}>अधिकृत हस्ताक्षरकर्ता, देवनागरी प्रकाशन</Text>
          </View>
        </View>
      </Page>
    </Document>
  );
}
