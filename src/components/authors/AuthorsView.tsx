"use client";

import { useMemo, useState } from "react";
import { Pencil, Plus, Search, Trash2 } from "lucide-react";
import Modal from "@/components/ui/Modal";
import ConfirmDialog from "@/components/ui/ConfirmDialog";
import AuthorForm from "./AuthorForm";
import SetRoyaltyDialog from "@/components/royalty/SetRoyaltyDialog";
import { createAuthor, deleteAuthor, updateAuthor } from "@/app/authors/actions";
import type { BookTermRow } from "@/db/royalty";
import type { Author } from "@/db/schema";
import { formatINR } from "@/lib/format";

type Dialog = { kind: "add" } | { kind: "edit"; row: Author } | { kind: "delete"; row: Author } | null;

export default function AuthorsView({
  authors, books, canSetRoyalty,
}: {
  authors: Author[];
  books: BookTermRow[];
  canSetRoyalty: boolean;
}) {
  const [query, setQuery] = useState("");
  const [dialog, setDialog] = useState<Dialog>(null);
  const [setting, setSetting] = useState<BookTermRow | null>(null);
  const close = () => setDialog(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return authors;
    return authors.filter((a) => [a.name, a.mobile, a.email].some((v) => v.toLowerCase().includes(q)));
  }, [authors, query]);

  return (
    <div className="space-y-6">
      <div className="flex items-end justify-between">
        <div>
          <p className="text-sm font-medium uppercase tracking-[0.15em] text-muted-foreground">Master</p>
          <h1 className="mt-1 text-3xl font-semibold">Authors</h1>
        </div>
        <button
          onClick={() => setDialog({ kind: "add" })}
          className="flex h-11 items-center gap-2 rounded-lg bg-primary px-5 text-base font-medium text-primary-foreground shadow-sm hover:opacity-90"
        >
          <Plus className="h-5 w-5" />
          Add Author
        </button>
      </div>

      <div className="rounded-2xl border border-border bg-card p-4 shadow-sm">
        <div className="relative max-w-[440px]">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search author by name, mobile..."
            className="h-11 w-full rounded-lg border border-border bg-card pl-10 pr-3 text-base outline-none placeholder:text-muted-foreground focus:border-primary focus:ring-2 focus:ring-primary/20"
          />
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="rtable w-full min-w-[720px] text-left text-base">
            <thead>
              <tr className="bg-muted text-sm uppercase tracking-wider text-muted-foreground">
                {["Name", "Mobile", "Email", "Royalty"].map((h) => (
                  <th key={h} className="px-4 py-3 font-medium first:rounded-l-lg">
                    {h}
                  </th>
                ))}
                <th className="rounded-r-lg px-4 py-3" aria-label="Actions" />
              </tr>
            </thead>
            <tbody>
              {filtered.flatMap((a) => [
                <tr key={a.id} className="hover:bg-muted/50">
                  <td className="px-4 py-4 font-semibold">{a.name}</td>
                  <td className="px-4 py-4">{a.mobile || "-"}</td>
                  <td className="px-4 py-4">{a.email || "-"}</td>
                  <td className="px-4 py-4">
                    <span className="whitespace-nowrap rounded-full bg-primary/10 px-3 py-1 text-sm font-medium text-primary">
                      {a.royaltyPercent}% of MRP
                    </span>
                  </td>
                  <td className="px-4 py-4">
                    <div className="flex justify-end gap-1">
                      <button
                        onClick={() => setDialog({ kind: "edit", row: a })}
                        aria-label={"Edit " + a.name}
                        className="rounded-lg p-2 text-muted-foreground hover:bg-muted hover:text-foreground"
                      >
                        <Pencil className="h-[18px] w-[18px]" />
                      </button>
                      <button
                        onClick={() => setDialog({ kind: "delete", row: a })}
                        aria-label={"Delete " + a.name}
                        className="rounded-lg p-2 text-red-500 hover:bg-red-500/10"
                      >
                        <Trash2 className="h-[18px] w-[18px]" />
                      </button>
                    </div>
                  </td>
                </tr>,
                <tr key={`books-${a.id}`} className="border-b border-border last:border-0">
                  <td colSpan={5} className="px-4 pb-4 pt-0">
                    {(() => {
                      const mine = books.filter((b) => b.authorId === a.id);
                      if (mine.length === 0) return <p className="text-sm text-muted-foreground">No books linked to this author yet.</p>;
                      return (
                        <div className="divide-y divide-border rounded-xl bg-muted/40 px-3">
                          {mine.map((b) => (
                            <div key={b.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-2.5 text-left">
                              <span className="min-w-0 font-medium">{b.name}</span>
                              <span className="flex flex-wrap items-center gap-x-4 gap-y-2">
                                <span className="text-sm text-muted-foreground">
                                  {b.label} · {formatINR(b.perCopy)} per copy
                                </span>
                                {canSetRoyalty && (
                                  <button
                                    onClick={() => setSetting(b)}
                                    className="h-9 whitespace-nowrap rounded-lg border border-border bg-card px-3 text-sm font-medium hover:border-primary hover:text-primary"
                                  >
                                    Set royalty
                                  </button>
                                )}
                              </span>
                            </div>
                          ))}
                        </div>
                      );
                    })()}
                  </td>
                </tr>,
              ])}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-4 py-12 text-center text-muted-foreground">
                    {authors.length === 0 ? "No authors yet. Add your first author." : "No authors match your search."}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <SetRoyaltyDialog book={setting} onClose={() => setSetting(null)} />

      <Modal open={dialog?.kind === "add"} title="Add Author" onClose={close}>
        <AuthorForm
          onCancel={close}
          onSubmit={async (raw) => {
            const res = await createAuthor(raw);
            if (res.ok) close();
            return res;
          }}
        />
      </Modal>

      <Modal open={dialog?.kind === "edit"} title="Edit Author" onClose={close}>
        {dialog?.kind === "edit" && (
          <AuthorForm
            key={dialog.row.id}
            initial={{
              name: dialog.row.name,
              mobile: dialog.row.mobile,
              email: dialog.row.email,
              royaltyPercent: String(dialog.row.royaltyPercent),
            }}
            onCancel={close}
            onSubmit={async (raw) => {
              const res = await updateAuthor(dialog.row.id, raw);
              if (res.ok) close();
              return res;
            }}
          />
        )}
      </Modal>

      <ConfirmDialog
        open={dialog?.kind === "delete"}
        title="Delete Author"
        message={
          dialog?.kind === "delete" ? (
            <>
              Are you sure you want to delete <span className="font-semibold text-foreground">{dialog.row.name}</span>?
              Their books will stay in the catalog without an author.
            </>
          ) : null
        }
        onConfirm={() => (dialog?.kind === "delete" ? deleteAuthor(dialog.row.id) : Promise.resolve({ ok: true as const }))}
        onClose={close}
      />
    </div>
  );
}
