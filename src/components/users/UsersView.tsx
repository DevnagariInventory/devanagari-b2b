"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Clock, KeyRound, Pencil, PenTool, Plus, Power, Search, Trash2, UserCheck, UserPlus, Users } from "lucide-react";
import Modal from "@/components/ui/Modal";
import ConfirmDialog from "@/components/ui/ConfirmDialog";
import DataForm, { type FieldDef } from "@/components/ui/DataForm";
import ShareLogin, { type LoginDetails } from "@/components/users/ShareLogin";
import StatCard from "@/components/dashboard/StatCard";
import PageHeader, { iconBtn, iconBtnDanger, primaryBtn, searchCls, selectCls } from "@/components/ui/PageHeader";
import { createUser, deleteUser, resetPassword, setUserActive, updateUser } from "@/app/users/actions";
import { formatDate } from "@/lib/date";
import {
  EMAIL_SUFFIX, parseEditUser, parseNewUser, parseResetPassword,
  type EditUserRaw, type NewUserRaw, type ResetPasswordRaw,
} from "@/lib/validation-users";

export interface UserRow {
  id: number;
  name: string;
  username: string;
  email: string;
  role: "admin" | "staff" | "author";
  authorId: number | null;
  active: boolean;
  lastLoginAt: string;
  locked: boolean;
}

type Role = UserRow["role"];
type AuthorOption = { id: number; name: string };
type Status = "all" | "active" | "off" | "locked" | "never";

type Dialog =
  | { kind: "add"; initial: NewUserRaw }
  | { kind: "edit"; row: UserRow }
  | { kind: "reset"; row: UserRow }
  | { kind: "power"; row: UserRow }
  | { kind: "delete"; row: UserRow }
  | { kind: "share"; details: LoginDetails }
  | null;

const roleOptions = [
  { value: "staff", label: "Staff: billing, stock, customers" },
  { value: "admin", label: "Admin: everything" },
  { value: "author", label: "Author: only their own royalty" },
];

const ROLE_STYLE: Record<Role, { label: string; badge: string; avatar: string }> = {
  admin: { label: "Admin", badge: "bg-blue-500/10 text-blue-700 dark:text-blue-300", avatar: "bg-blue-600" },
  staff: { label: "Staff", badge: "bg-amber-500/15 text-amber-700 dark:text-amber-300", avatar: "bg-amber-500" },
  author: { label: "Author", badge: "bg-violet-500/10 text-violet-700 dark:text-violet-300", avatar: "bg-violet-600" },
};

const EMPTY_USER: NewUserRaw = { name: "", username: "", email: "", role: "staff", authorId: "", password: "" };

const authorField = (authors: AuthorOption[]) => ({
  key: "authorId" as const,
  label: "Which author (Author role only)",
  type: "select" as const,
  full: true,
  options: [{ value: "", label: "Not an author login" }, ...authors.map((a) => ({ value: String(a.id), label: a.name }))],
});

const addFields = (authors: AuthorOption[]): FieldDef<keyof NewUserRaw>[] => [
  { key: "name", label: "Name *" },
  { key: "username", label: "Username *", placeholder: "e.g. rahul" },
  { key: "email", label: "Email address", placeholder: "e.g. rahul", suffix: EMAIL_SUFFIX, inputMode: "email", full: true },
  { key: "role", label: "Role *", type: "select", options: roleOptions, full: true },
  authorField(authors),
  { key: "password", label: "Password * (8+ characters)", type: "password", full: true },
];
const editFields = (authors: AuthorOption[]): FieldDef<keyof EditUserRaw>[] => [
  { key: "name", label: "Name *" },
  { key: "email", label: "Email address", placeholder: "e.g. rahul", suffix: EMAIL_SUFFIX, inputMode: "email", full: true },
  { key: "role", label: "Role *", type: "select", options: roleOptions, full: true },
  authorField(authors),
  {
    key: "active", label: "Account", type: "select",
    options: [{ value: "yes", label: "Active: can sign in" }, { value: "no", label: "Switched off: cannot sign in" }],
    full: true,
  },
];
const resetFields: FieldDef<keyof ResetPasswordRaw>[] = [
  { key: "password", label: "New password * (8+ characters)", type: "password", full: true },
];

/** A starting point for an author's login: their name, and a username made from it. */
function authorLogin(a: AuthorOption): NewUserRaw {
  const handle = a.name
    .toLowerCase()
    .replace(/^(mr|mrs|ms|dr|prof|shri|smt)\.?\s+/, "")
    .replace(/[^a-z0-9]+/g, ".")
    .replace(/^\.+|\.+$/g, "")
    .slice(0, 30);
  const username = handle.length >= 3 ? handle : `author${a.id}`;
  return { ...EMPTY_USER, name: a.name, username, email: username, role: "author", authorId: String(a.id) };
}

const initials = (name: string) =>
  name.trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase() ?? "").join("");

/** "8 Dec 2026, 6:31 pm" from the stored "yyyy-mm-dd hh:mm:ss". */
function signedIn(stamp: string) {
  if (!stamp) return "Never";
  const [day, time = ""] = stamp.split(" ");
  const [h, m] = time.split(":").map(Number);
  return `${formatDate(day)}, ${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "am" : "pm"}`;
}

export default function UsersView({ users, meId, authors }: { users: UserRow[]; meId: number; authors: AuthorOption[] }) {
  const router = useRouter();
  const [dialog, setDialog] = useState<Dialog>(null);
  const [query, setQuery] = useState("");
  const [role, setRole] = useState<Role | "all">("all");
  const [status, setStatus] = useState<Status>("all");
  const [allWaiting, setAllWaiting] = useState(false);
  const close = () => setDialog(null);
  const done = () => {
    close();
    router.refresh();
  };

  const authorName = new Map(authors.map((a) => [a.id, a.name]));
  const count = (test: (u: UserRow) => boolean) => users.filter(test).length;
  const admins = count((u) => u.role === "admin");
  const staff = count((u) => u.role === "staff");
  const writers = count((u) => u.role === "author");
  const active = count((u) => u.active);
  const never = count((u) => !u.lastLoginAt);
  const locked = count((u) => u.locked);
  const withLogin = new Set(users.filter((u) => u.role === "author").map((u) => u.authorId));
  const waiting = authors.filter((a) => !withLogin.has(a.id));

  const q = query.trim().toLowerCase();
  const matchesStatus = (u: UserRow) =>
    ({ all: true, active: u.active, off: !u.active, locked: u.locked, never: !u.lastLoginAt })[status];
  const shown = users.filter(
    (u) =>
      (role === "all" || u.role === role) &&
      matchesStatus(u) &&
      (!q || [u.name, u.username, u.email, authorName.get(u.authorId ?? 0) ?? ""].some((v) => v.toLowerCase().includes(q)))
  );
  const filtered = q !== "" || role !== "all" || status !== "all";
  const clear = () => {
    setQuery("");
    setRole("all");
    setStatus("all");
  };

  const roleChips: { value: Role | "all"; label: string; n: number }[] = [
    { value: "all", label: "All", n: users.length },
    { value: "admin", label: "Admin", n: admins },
    { value: "staff", label: "Staff", n: staff },
    { value: "author", label: "Author", n: writers },
  ];

  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Admin" title="Users">
        <button onClick={() => setDialog({ kind: "add", initial: EMPTY_USER })} className={primaryBtn}>
          <Plus className="h-5 w-5" />
          Add User
        </button>
      </PageHeader>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Total users" value={String(users.length)} icon={Users} tone="blue"
          hint={`${admins} admin, ${staff} staff, ${writers} author`}
        />
        <StatCard label="Active" value={String(active)} icon={UserCheck} tone="green" hint={`${users.length - active} switched off`} />
        <StatCard
          label="Author logins" value={String(writers)} icon={PenTool} tone="purple"
          hint={`${authors.length - waiting.length} of ${authors.length} authors have a login`}
        />
        <StatCard label="Never signed in" value={String(never)} icon={Clock} tone="amber" hint={`${locked} locked right now`} />
      </div>

      <div className="rounded-2xl border border-border bg-card p-4 shadow-sm">
        <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground" />
            <input
              type="search" value={query} onChange={(e) => setQuery(e.target.value)}
              placeholder="Search name, username, email or author..." aria-label="Search users" className={searchCls}
            />
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex w-full rounded-lg bg-muted p-1 sm:w-auto" role="group" aria-label="Filter by role">
              {roleChips.map((c) => (
                <button
                  key={c.value}
                  onClick={() => setRole(c.value)}
                  aria-pressed={role === c.value}
                  className={`h-9 flex-1 whitespace-nowrap rounded-md px-2 text-sm font-medium sm:flex-none sm:px-3 ${
                    role === c.value ? "bg-card text-primary shadow-sm" : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {c.label} <span className="text-xs opacity-70">{c.n}</span>
                </button>
              ))}
            </div>
            <select
              value={status} onChange={(e) => setStatus(e.target.value as Status)} aria-label="Filter by status"
              className={selectCls + " w-full sm:w-48"}
            >
              <option value="all">Any status</option>
              <option value="active">Active</option>
              <option value="off">Switched off</option>
              <option value="locked">Locked</option>
              <option value="never">Never signed in</option>
            </select>
          </div>
        </div>

        {shown.length === 0 ? (
          <div className="py-12 text-center">
            <p className="text-muted-foreground">No users match.</p>
            {filtered && (
              <button onClick={clear} className="mt-2 text-base font-medium text-primary hover:underline">Clear filters</button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="rtable w-full min-w-[820px] text-left text-base">
              <thead>
                <tr className="bg-muted text-sm uppercase tracking-wider text-muted-foreground">
                  {["User", "Email", "Role", "Status", "Last sign-in"].map((h) => (
                    <th key={h} className="px-4 py-3 font-medium first:rounded-l-lg">{h}</th>
                  ))}
                  <th className="rounded-r-lg px-4 py-3" aria-label="Actions" />
                </tr>
              </thead>
              <tbody>
                {shown.map((u) => (
                  <tr key={u.id} className="border-b border-border hover:bg-muted/50 sm:last:border-0">
                    <td className="px-4 py-3">
                      <div className={`flex items-center gap-3 ${u.active ? "" : "opacity-60"}`}>
                        <span
                          aria-hidden
                          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-sm font-semibold text-white ${ROLE_STYLE[u.role].avatar}`}
                        >
                          {initials(u.name)}
                        </span>
                        <span className="min-w-0 text-left leading-tight">
                          <span className="block font-semibold">
                            {u.name}
                            {u.id === meId && <span className="ml-2 text-sm font-normal text-muted-foreground">(you)</span>}
                          </span>
                          <span className="block text-sm text-muted-foreground">{u.username}</span>
                        </span>
                      </div>
                    </td>
                    <td className="break-all px-4 py-3">{u.email || <span className="text-muted-foreground">-</span>}</td>
                    <td className="px-4 py-3">
                      <div>
                        <span className={`inline-block rounded-full px-3 py-1 text-sm font-medium ${ROLE_STYLE[u.role].badge}`}>
                          {ROLE_STYLE[u.role].label}
                        </span>
                        {u.role === "author" && (
                          <span className="mt-1 block text-sm text-muted-foreground">
                            {authorName.get(u.authorId ?? 0) ?? "No author linked"}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-block whitespace-nowrap rounded-full px-3 py-1 text-sm font-medium ${
                          !u.active
                            ? "bg-muted text-muted-foreground"
                            : u.locked
                              ? "bg-red-500/10 text-red-600 dark:text-red-400"
                              : "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400"
                        }`}
                      >
                        {!u.active ? "Switched off" : u.locked ? "Locked" : "Active"}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-muted-foreground">{signedIn(u.lastLoginAt)}</td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-1">
                        <button onClick={() => setDialog({ kind: "edit", row: u })} aria-label={`Edit ${u.name}`} title="Edit" className={iconBtn}>
                          <Pencil className="h-[18px] w-[18px]" />
                        </button>
                        <button
                          onClick={() => setDialog({ kind: "reset", row: u })}
                          aria-label={`Reset password for ${u.name}`} title="New password" className={iconBtn}
                        >
                          <KeyRound className="h-[18px] w-[18px]" />
                        </button>
                        {u.id !== meId && (
                          <>
                            <button
                              onClick={() => setDialog({ kind: "power", row: u })}
                              aria-label={`Switch ${u.active ? "off" : "on"} ${u.name}`}
                              title={u.active ? "Switch off" : "Switch on"}
                              className={`rounded-lg p-2 ${
                                u.active ? "text-amber-600 hover:bg-amber-500/10" : "text-emerald-600 hover:bg-emerald-500/10"
                              }`}
                            >
                              <Power className="h-[18px] w-[18px]" />
                            </button>
                            <button
                              onClick={() => setDialog({ kind: "delete", row: u })}
                              aria-label={`Delete ${u.name}`}
                              title="Delete"
                              className={iconBtnDanger}
                            >
                              <Trash2 className="h-[18px] w-[18px]" />
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {filtered && shown.length > 0 && (
          <p className="mt-3 px-1 text-sm text-muted-foreground">
            Showing {shown.length} of {users.length}.{" "}
            <button onClick={clear} className="font-medium text-primary hover:underline">Clear filters</button>
          </p>
        )}
      </div>

      {waiting.length > 0 && (
        <div className="rounded-2xl border border-border bg-card p-4 shadow-sm">
          <h2 className="px-1 text-lg font-semibold">Authors without a login</h2>
          <p className="mb-3 px-1 text-sm text-muted-foreground">Tap a name to create their login. You only set the password.</p>
          <div className="flex flex-wrap gap-2">
            {(allWaiting ? waiting : waiting.slice(0, 12)).map((a) => (
              <button
                key={a.id}
                onClick={() => setDialog({ kind: "add", initial: authorLogin(a) })}
                className="flex min-h-10 items-center gap-2 rounded-full border border-border px-4 py-1.5 text-left text-base hover:border-primary hover:text-primary"
              >
                <UserPlus className="h-4 w-4 shrink-0" />
                {a.name}
              </button>
            ))}
            {waiting.length > 12 && (
              <button onClick={() => setAllWaiting((v) => !v)} className="px-3 text-base font-medium text-primary hover:underline">
                {allWaiting ? "Show fewer" : `Show all ${waiting.length}`}
              </button>
            )}
          </div>
        </div>
      )}

      <p className="px-1 text-sm text-muted-foreground">
        Admins can do everything. Staff can bill, take payments, manage customers, books and stock, but cannot delete records
        or see expenses, royalty, printing, reports, analytics, audit logs, settings or users. Authors see only their own
        royalty statement.
      </p>

      <Modal open={dialog?.kind === "add"} title="Add User" onClose={close}>
        {dialog?.kind === "add" && (
          <DataForm<NewUserRaw>
            fields={addFields(authors)}
            initial={dialog.initial}
            parse={parseNewUser}
            submitLabel="Add User"
            onCancel={close}
            onSubmit={async (raw) => {
              const res = await createUser(raw);
              if (res.ok) {
                // The same clean-up the server applied: lower-case username, full email address.
                const { name, username, email, password, role } = parseNewUser(raw).value;
                setDialog({ kind: "share", details: { name, username, email, password, author: role === "author" } });
                router.refresh();
              }
              return res;
            }}
          />
        )}
      </Modal>

      <Modal open={dialog?.kind === "edit"} title="Edit User" onClose={close}>
        {dialog?.kind === "edit" && (
          <DataForm<EditUserRaw>
            fields={editFields(authors)}
            initial={{
              name: dialog.row.name,
              email: dialog.row.email.endsWith(EMAIL_SUFFIX)
                ? dialog.row.email.slice(0, -EMAIL_SUFFIX.length)
                : dialog.row.email,
              role: dialog.row.role,
              authorId: String(dialog.row.authorId ?? ""),
              active: dialog.row.active ? "yes" : "no",
            }}
            parse={parseEditUser}
            submitLabel="Save Changes"
            onCancel={close}
            onSubmit={async (raw) => {
              const res = await updateUser(dialog.row.id, raw);
              if (res.ok) done();
              return res;
            }}
          />
        )}
      </Modal>

      <Modal open={dialog?.kind === "reset"} title={dialog?.kind === "reset" ? `New password for ${dialog.row.name}` : ""} onClose={close}>
        {dialog?.kind === "reset" && (
          <DataForm<ResetPasswordRaw>
            fields={resetFields}
            initial={{ password: "" }}
            parse={parseResetPassword}
            submitLabel="Set Password"
            onCancel={close}
            footerNote={<p className="text-sm text-muted-foreground">They will be signed out everywhere and must use the new password.</p>}
            onSubmit={async (raw) => {
              const res = await resetPassword(dialog.row.id, raw);
              if (res.ok) {
                const { id, name, username, email, role } = dialog.row;
                // Changing your own password signs you out, and there is nobody to share it with.
                if (id === meId) done();
                else {
                  setDialog({ kind: "share", details: { name, username, email, password: raw.password, author: role === "author" } });
                  router.refresh();
                }
              }
              return res;
            }}
          />
        )}
      </Modal>

      <Modal open={dialog?.kind === "share"} title="Login details" onClose={close}>
        {dialog?.kind === "share" && <ShareLogin details={dialog.details} onDone={close} />}
      </Modal>

      <ConfirmDialog
        open={dialog?.kind === "delete"}
        title={dialog?.kind === "delete" ? `Delete ${dialog.row.name}?` : ""}
        message={
          dialog?.kind === "delete"
            ? `The login "${dialog.row.username}" is removed for good and this cannot be undone. ${
                dialog.row.role === "author" ? "The author, their books and royalty stay." : "Bills and payments they entered stay."
              } To only stop them signing in, switch them off instead.`
            : ""
        }
        onClose={close}
        onConfirm={async () => {
          if (dialog?.kind !== "delete") return { ok: true };
          const res = await deleteUser(dialog.row.id);
          if (res.ok) router.refresh();
          return res;
        }}
      />

      <ConfirmDialog
        open={dialog?.kind === "power"}
        title={dialog?.kind === "power" ? `Switch ${dialog.row.active ? "off" : "on"} ${dialog.row.name}?` : ""}
        message={
          dialog?.kind === "power" && dialog.row.active
            ? "They are signed out at once and cannot sign in until you switch them on again."
            : "They will be able to sign in again with their password."
        }
        confirmLabel={dialog?.kind === "power" && !dialog.row.active ? "Switch on" : "Switch off"}
        pendingLabel="Saving..."
        tone={dialog?.kind === "power" && !dialog.row.active ? "primary" : "danger"}
        onClose={close}
        onConfirm={async () => {
          if (dialog?.kind !== "power") return { ok: true };
          const res = await setUserActive(dialog.row.id, !dialog.row.active);
          if (res.ok) router.refresh();
          return res;
        }}
      />
    </div>
  );
}
