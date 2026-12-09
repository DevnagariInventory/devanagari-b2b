"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { Coins, IndianRupee, Plus, RefreshCw, Trash2, Wallet } from "lucide-react";
import Modal from "@/components/ui/Modal";
import ConfirmDialog from "@/components/ui/ConfirmDialog";
import DataForm, { type FieldDef } from "@/components/ui/DataForm";
import PageHeader, { iconBtnDanger, outlineBtn, primaryBtn } from "@/components/ui/PageHeader";
import StatCard from "@/components/dashboard/StatCard";
import {
  addBookEntry, deleteBookEntry, deleteRoyaltyPayment, deleteRoyaltyTerm, payRoyalty, setRoyaltyTerm, syncWebsiteNow,
} from "@/app/royalty/actions";
import type { BookEntryRow, BookTermRow, RoyaltyPaymentRow, RoyaltyRow } from "@/db/royalty";
import { formatDate, today } from "@/lib/date";
import { formatINR } from "@/lib/format";
import { cap } from "@/lib/labels";
import { FORM_ERROR, PAYMENT_MODES } from "@/lib/validation";
import { ROYALTY_METHODS } from "@/lib/royalty-math";
import {
  ENTRY_LABEL, ENTRY_TYPES, ROYALTY_METHOD_LABEL, parseBookEntry, parseRoyaltyPayment, parseRoyaltyTerm,
  type BookEntryRaw, type RoyaltyPaymentRaw, type RoyaltyTermRaw,
} from "@/lib/validation-ops";

const fields: FieldDef<keyof RoyaltyPaymentRaw>[] = [
  { key: "amount", label: "Amount (₹) *", inputMode: "decimal" },
  { key: "date", label: "Date *", type: "date" },
  { key: "mode", label: "Payment mode *", type: "select", options: PAYMENT_MODES.map((m) => ({ value: m, label: cap(m) })) },
  { key: "reference", label: "Voucher / UTR / cheque no.", placeholder: "Optional" },
  { key: "note", label: "Remarks", placeholder: "Optional", full: true },
];

const termFields: FieldDef<keyof RoyaltyTermRaw>[] = [
  {
    key: "method", label: "Calculation *", type: "select", full: true,
    options: ROYALTY_METHODS.map((m) => ({ value: m, label: ROYALTY_METHOD_LABEL[m] })),
  },
  { key: "value", label: "Percent, or ₹ per copy if fixed *", inputMode: "decimal" },
  { key: "cost", label: "Cost per copy ₹ (profit based only)", inputMode: "decimal" },
  { key: "effectiveFrom", label: "Applies to sales from *", type: "date", full: true },
];

type BookOption = { id: number; name: string; sku: string; stock: number };

const entryFields = (books: BookOption[]): FieldDef<keyof BookEntryRaw>[] => [
  { key: "type", label: "Type *", type: "select", options: ENTRY_TYPES.map((t) => ({ value: t, label: ENTRY_LABEL[t] })) },
  {
    key: "productId", label: "Book *", type: "select",
    options: [
      { value: "", label: "Select a book" },
      ...books.map((b) => ({ value: String(b.id), label: `${b.name} (${b.sku}) · ${b.stock} in stock` })),
    ],
  },
  { key: "quantity", label: "Copies *", inputMode: "numeric" },
  { key: "date", label: "Date *", type: "date" },
  { key: "price", label: "Sold at ₹ per copy", inputMode: "decimal", placeholder: "Blank = book's selling price" },
  { key: "channel", label: "Channel", suggestions: ["Amazon", "Flipkart", "Website", "Book fair", "Office counter"] },
  { key: "reference", label: "Order / reference no.", placeholder: "Optional" },
  { key: "invoiceNumber", label: "Invoice no. (shop / distributor returns only)", placeholder: "e.g. DP-01000", full: true },
  { key: "note", label: "Note", placeholder: "Optional", full: true },
];

export default function RoyaltyView({
  rows, payments, entries, books, terms, website,
}: {
  website: { at: string; ok: boolean; message: string } | null;
  rows: RoyaltyRow[];
  payments: RoyaltyPaymentRow[];
  entries: BookEntryRow[];
  books: BookOption[];
  terms: BookTermRow[];
}) {
  const [paying, setPaying] = useState<RoyaltyRow | null>(null);
  const [removing, setRemoving] = useState<RoyaltyPaymentRow | null>(null);
  const [adding, setAdding] = useState(false);
  const [removingEntry, setRemovingEntry] = useState<BookEntryRow | null>(null);
  const [setting, setSetting] = useState<BookTermRow | null>(null);
  const [removingTerm, setRemovingTerm] = useState<{ id: number; text: string } | null>(null);

  const [reading, startReading] = useTransition();
  const [websiteError, setWebsiteError] = useState("");
  const readWebsite = () =>
    startReading(async () => {
      const res = await syncWebsiteNow();
      setWebsiteError(res.ok ? "" : (res.errors[FORM_ERROR] ?? "Could not read the website."));
    });

  // Books sit under their author, authors in name order.
  const byAuthor = [...terms]
    .sort((a, b) => a.author.localeCompare(b.author) || a.name.localeCompare(b.name))
    .reduce((groups, b) => {
      const last = groups[groups.length - 1];
      if (last && last.author === b.author) last.books.push(b);
      else groups.push({ author: b.author, books: [b] });
      return groups;
    }, [] as { author: string; books: BookTermRow[] }[]);

  const totals = rows.reduce(
    (t, r) => ({ earned: t.earned + r.earned, paid: t.paid + r.paid, due: t.due + Math.max(r.due, 0) }),
    { earned: 0, paid: 0, due: 0 }
  );

  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Authors" title="Royalty">
        <button onClick={readWebsite} disabled={reading} className={outlineBtn}>
          <RefreshCw className={`h-5 w-5 ${reading ? "animate-spin" : ""}`} />
          {reading ? "Reading website..." : "Update from website"}
        </button>
        <button onClick={() => setAdding(true)} className={primaryBtn}>
          <Plus className="h-5 w-5" />
          Sale / return / specimen
        </button>
      </PageHeader>

      {(websiteError || website) && (
        <p className={`-mt-3 text-sm ${websiteError || !website?.ok ? "font-medium text-red-600" : "text-muted-foreground"}`}>
          {websiteError ||
            `Website sales ${website!.ok ? "updated" : "not updated"} on ${formatDate(website!.at.slice(0, 10))}, ${website!.at.slice(11, 16)}: ${website!.message}`}
        </p>
      )}

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Royalty earned" value={formatINR(totals.earned)} icon={Coins} tone="blue" />
        <StatCard label="Paid to authors" value={formatINR(totals.paid)} icon={Wallet} tone="green" />
        <StatCard label="Due to authors" value={formatINR(totals.due)} icon={IndianRupee} tone="amber" />
      </div>

      <div className="rounded-2xl border border-border bg-card p-4 shadow-sm">
        <h2 className="mb-3 px-1 text-lg font-semibold">By author</h2>
        <div className="overflow-x-auto">
          <table className="rtable w-full min-w-[900px] text-left text-base">
            <thead>
              <tr className="bg-muted text-sm uppercase tracking-wider text-muted-foreground">
                {["Author", "Rate", "B2B", "Online", "Net sold", "Earned", "Paid", "Due"].map((h) => (
                  <th key={h} className="whitespace-nowrap px-3 py-3 font-medium first:rounded-l-lg">{h}</th>
                ))}
                <th className="rounded-r-lg px-4 py-3" aria-label="Actions" />
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="border-b border-border last:border-0 hover:bg-muted/50">
                  <td className="whitespace-nowrap px-3 py-3 font-semibold">{r.name}</td>
                  <td className="whitespace-nowrap px-3 py-3">{r.rate}</td>
                  <td className="px-3 py-3">{r.b2b}</td>
                  <td className="px-3 py-3">{r.direct}</td>
                  <td className="px-3 py-3 font-semibold">{r.units}</td>
                  <td className="whitespace-nowrap px-3 py-3">{formatINR(r.earned)}</td>
                  <td className="whitespace-nowrap px-3 py-3">{formatINR(r.paid)}</td>
                  <td className={`whitespace-nowrap px-3 py-3 font-semibold ${r.due > 0 ? "text-red-600" : "text-emerald-600"}`}>
                    {formatINR(Math.max(r.due, 0))}
                  </td>
                  <td className="px-3 py-3">
                    <div className="flex justify-end gap-2">
                      <Link href={`/royalty/${r.id}`} className={outlineBtn + " !h-10"}>
                        Ledger
                      </Link>
                      <button
                        onClick={() => setPaying(r)}
                        disabled={r.due <= 0}
                        className={primaryBtn + " !h-10 !px-4 disabled:cursor-not-allowed disabled:opacity-40"}
                      >
                        Pay
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {rows.length === 0 && (
                <tr>
                  <td colSpan={9} className="px-4 py-12 text-center text-muted-foreground">
                    No authors yet. Add authors and link them to books to track royalty.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="rounded-2xl border border-border bg-card p-4 shadow-sm">
        <h2 className="px-1 text-lg font-semibold">How each book earns, author by author</h2>
        <p className="mb-3 px-1 text-sm text-muted-foreground">
          MRP based, profit based or a fixed amount. A book with nothing set earns its author&apos;s % of MRP.
        </p>
        <div className="overflow-x-auto">
          <table className="rtable w-full min-w-[760px] text-left text-base">
            <thead>
              <tr className="bg-muted text-sm uppercase tracking-wider text-muted-foreground">
                {["Book", "Royalty now", "Per copy", "Changes"].map((h) => (
                  <th key={h} className="whitespace-nowrap px-4 py-3 font-medium first:rounded-l-lg">{h}</th>
                ))}
                <th className="rounded-r-lg px-4 py-3" aria-label="Actions" />
              </tr>
            </thead>
            <tbody>
              {byAuthor.flatMap((g) => [
                <tr key={`author-${g.author}`} className="border-b border-border bg-muted/60">
                  <td colSpan={5} className="px-4 py-2.5 text-left text-sm font-semibold uppercase tracking-wider text-muted-foreground">
                    {g.author} · {g.books.length} {g.books.length === 1 ? "book" : "books"}
                  </td>
                </tr>,
                ...g.books.map((b) => (
                <tr key={b.id} className="border-b border-border align-top last:border-0 hover:bg-muted/50">
                  <td className="px-4 py-3 font-semibold">{b.name}</td>
                  <td className="whitespace-nowrap px-4 py-3">{b.label}</td>
                  <td className="whitespace-nowrap px-4 py-3">{formatINR(b.perCopy)}</td>
                  <td className="px-4 py-3 text-sm text-muted-foreground">
                    {b.history.map((h) => (
                      <div key={h.id} className="flex items-center gap-1 whitespace-nowrap">
                        From {formatDate(h.effectiveFrom)}: {h.label}
                        <button
                          onClick={() => setRemovingTerm({ id: h.id, text: `${h.label} from ${formatDate(h.effectiveFrom)} for ${b.name}` })}
                          aria-label="Remove royalty change"
                          className="rounded p-1 text-red-500 hover:bg-red-500/10"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    ))}
                    {b.history.length === 0 && "—"}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button onClick={() => setSetting(b)} className={outlineBtn + " !h-10 whitespace-nowrap"}>
                      Set royalty
                    </button>
                  </td>
                </tr>
                )),
              ])}
              {terms.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-4 py-10 text-center text-muted-foreground">Link books to authors to set their royalty.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="rounded-2xl border border-border bg-card p-4 shadow-sm">
        <h2 className="mb-3 px-1 text-lg font-semibold">Royalty payments</h2>
        <div className="overflow-x-auto">
          <table className="rtable w-full min-w-[640px] text-left text-base">
            <thead>
              <tr className="bg-muted text-sm uppercase tracking-wider text-muted-foreground">
                {["Date", "Author", "Mode", "Voucher / UTR", "Remarks", "Amount"].map((h) => (
                  <th key={h} className="whitespace-nowrap px-4 py-3 font-medium first:rounded-l-lg">{h}</th>
                ))}
                <th className="rounded-r-lg px-4 py-3" aria-label="Actions" />
              </tr>
            </thead>
            <tbody>
              {payments.map((p) => (
                <tr key={p.id} className="border-b border-border last:border-0 hover:bg-muted/50">
                  <td className="whitespace-nowrap px-4 py-3">{formatDate(p.date)}</td>
                  <td className="whitespace-nowrap px-4 py-3 font-semibold">{p.authorName}</td>
                  <td className="px-4 py-3 capitalize">{p.mode}</td>
                  <td className="px-4 py-3">{p.reference || "—"}</td>
                  <td className="px-4 py-3 text-muted-foreground">{p.note || "—"}</td>
                  <td className="whitespace-nowrap px-4 py-3 font-semibold">{formatINR(p.amount)}</td>
                  <td className="px-4 py-3 text-right">
                    <button onClick={() => setRemoving(p)} aria-label="Remove payment" className={iconBtnDanger}>
                      <Trash2 className="h-[18px] w-[18px]" />
                    </button>
                  </td>
                </tr>
              ))}
              {payments.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-muted-foreground">No royalty paid yet.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="rounded-2xl border border-border bg-card p-4 shadow-sm">
        <h2 className="mb-3 px-1 text-lg font-semibold">Online sales, returns, free and damaged copies</h2>
        <div className="overflow-x-auto">
          <table className="rtable w-full min-w-[760px] text-left text-base">
            <thead>
              <tr className="bg-muted text-sm uppercase tracking-wider text-muted-foreground">
                {["Date", "Type", "Book", "Copies", "Channel / reference"].map((h) => (
                  <th key={h} className="whitespace-nowrap px-4 py-3 font-medium first:rounded-l-lg">{h}</th>
                ))}
                <th className="rounded-r-lg px-4 py-3" aria-label="Actions" />
              </tr>
            </thead>
            <tbody>
              {entries.map((e) => (
                <tr key={e.id} className="border-b border-border last:border-0 hover:bg-muted/50">
                  <td className="whitespace-nowrap px-4 py-3">{formatDate(e.date)}</td>
                  <td className="whitespace-nowrap px-4 py-3">{ENTRY_LABEL[e.type]}</td>
                  <td className="whitespace-nowrap px-4 py-3 font-semibold">{e.book}</td>
                  <td className="px-4 py-3">{e.quantity}</td>
                  <td className="px-4 py-3 text-muted-foreground">
                    {[e.invoiceNumber, e.channel, e.reference, e.note].filter(Boolean).join(" · ") || "—"}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button onClick={() => setRemovingEntry(e)} aria-label="Remove entry" className={iconBtnDanger}>
                      <Trash2 className="h-[18px] w-[18px]" />
                    </button>
                  </td>
                </tr>
              ))}
              {entries.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-muted-foreground">
                    Nothing yet. Add online sales here so they count towards royalty.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <Modal open={adding} title="Sale / Return / Specimen" onClose={() => setAdding(false)} wide>
        {adding && (
          <DataForm<BookEntryRaw>
            fields={entryFields(books)}
            initial={{
              type: "online", productId: "", quantity: "1", date: today(),
              channel: "", invoiceNumber: "", reference: "", note: "", price: "",
            }}
            parse={parseBookEntry}
            submitLabel="Save"
            onCancel={() => setAdding(false)}
            footerNote={
              <p className="text-sm text-muted-foreground">
                A return here updates stock and royalty only. It does not change what the customer owes on the invoice.
              </p>
            }
            onSubmit={async (raw) => {
              const res = await addBookEntry(raw);
              if (res.ok) setAdding(false);
              return res;
            }}
          />
        )}
      </Modal>

      <Modal open={setting !== null} title={setting ? `Royalty · ${setting.name}` : ""} onClose={() => setSetting(null)}>
        {setting && (
          <DataForm<RoyaltyTermRaw>
            key={setting.id}
            fields={termFields}
            initial={{
              method: setting.method,
              value: String(setting.value),
              cost: setting.cost ? String(setting.cost) : "",
              effectiveFrom: today(),
            }}
            parse={parseRoyaltyTerm}
            submitLabel="Save"
            onCancel={() => setSetting(null)}
            footerNote={
              <p className="text-sm text-muted-foreground">
                Sales before this date keep their old royalty. Pick an earlier date to recalculate them too. Profit means the
                price a copy sold for, minus its cost.
              </p>
            }
            onSubmit={async (raw) => {
              const res = await setRoyaltyTerm(setting.id, raw);
              if (res.ok) setSetting(null);
              return res;
            }}
          />
        )}
      </Modal>

      <ConfirmDialog
        open={removingTerm !== null}
        title="Remove Royalty Change"
        confirmLabel="Remove"
        message={removingTerm ? <>Remove {removingTerm.text}? Royalty for sales from that date is worked out again.</> : null}
        onConfirm={() => (removingTerm ? deleteRoyaltyTerm(removingTerm.id) : Promise.resolve({ ok: true as const }))}
        onClose={() => setRemovingTerm(null)}
      />

      <ConfirmDialog
        open={removingEntry !== null}
        title="Remove Entry"
        confirmLabel="Remove"
        message={
          removingEntry ? (
            <>
              Remove this {ENTRY_LABEL[removingEntry.type].toLowerCase()} of {removingEntry.quantity} copies of{" "}
              {removingEntry.book}? Stock and royalty go back to what they were.
            </>
          ) : null
        }
        onConfirm={() => (removingEntry ? deleteBookEntry(removingEntry.id) : Promise.resolve({ ok: true as const }))}
        onClose={() => setRemovingEntry(null)}
      />

      <Modal open={paying !== null} title={paying ? `Pay Royalty · ${paying.name}` : ""} onClose={() => setPaying(null)}>
        {paying && (
          <DataForm<RoyaltyPaymentRaw>
            key={paying.id}
            fields={fields}
            initial={{ amount: String(paying.due), date: today(), mode: "bank", reference: "", note: "" }}
            parse={parseRoyaltyPayment}
            submitLabel="Record Payment"
            onCancel={() => setPaying(null)}
            footerNote={<p className="text-sm text-muted-foreground">Royalty due: {formatINR(paying.due)}</p>}
            onSubmit={async (raw) => {
              const res = await payRoyalty(paying.id, raw);
              if (res.ok) setPaying(null);
              return res;
            }}
          />
        )}
      </Modal>

      <ConfirmDialog
        open={removing !== null}
        title="Remove Royalty Payment"
        confirmLabel="Remove"
        message={
          removing ? (
            <>
              Remove the payment of <span className="font-semibold text-foreground">{formatINR(removing.amount)}</span> to{" "}
              {removing.authorName}? It will count as due again.
            </>
          ) : null
        }
        onConfirm={() => (removing ? deleteRoyaltyPayment(removing.id) : Promise.resolve({ ok: true as const }))}
        onClose={() => setRemoving(null)}
      />
    </div>
  );
}
