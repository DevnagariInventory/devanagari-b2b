"use client";

import Modal from "@/components/ui/Modal";
import DataForm, { type FieldDef } from "@/components/ui/DataForm";
import { setRoyaltyTerm } from "@/app/royalty/actions";
import type { BookTermRow } from "@/db/royalty";
import { today } from "@/lib/date";
import { ROYALTY_METHODS } from "@/lib/royalty-math";
import { ROYALTY_METHOD_LABEL, parseRoyaltyTerm, type RoyaltyTermRaw } from "@/lib/validation-ops";

const termFields: FieldDef<keyof RoyaltyTermRaw>[] = [
  {
    key: "method", label: "Calculation *", type: "select", full: true,
    options: ROYALTY_METHODS.map((m) => ({ value: m, label: ROYALTY_METHOD_LABEL[m] })),
  },
  { key: "value", label: "Percent, or ₹ per copy if fixed *", inputMode: "decimal" },
  { key: "cost", label: "Cost per copy ₹ (profit based only)", inputMode: "decimal" },
  { key: "effectiveFrom", label: "Applies to sales from *", type: "date", full: true },
];

/** Set how one book earns its author royalty. Used on the Authors and Royalty pages (admin only on the server). */
export default function SetRoyaltyDialog({ book, onClose }: { book: BookTermRow | null; onClose: () => void }) {
  return (
    <Modal open={book !== null} title={book ? `Royalty · ${book.name}` : ""} onClose={onClose}>
      {book && (
        <DataForm<RoyaltyTermRaw>
          key={book.id}
          fields={termFields}
          initial={{
            method: book.method,
            value: String(book.value),
            cost: book.cost ? String(book.cost) : "",
            effectiveFrom: today(),
          }}
          parse={parseRoyaltyTerm}
          submitLabel="Save"
          onCancel={onClose}
          footerNote={
            <p className="text-sm text-muted-foreground">
              Sales before this date keep their old royalty. Pick an earlier date to recalculate them too. Profit means the
              price a copy sold for, minus its cost.
            </p>
          }
          onSubmit={async (raw) => {
            const res = await setRoyaltyTerm(book.id, raw);
            if (res.ok) onClose();
            return res;
          }}
        />
      )}
    </Modal>
  );
}
