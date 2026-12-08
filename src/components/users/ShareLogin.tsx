"use client";

import { useState } from "react";
import { Check, Copy, Download } from "lucide-react";
import { outlineBtn, primaryBtn } from "@/components/ui/PageHeader";
import { nowStamp } from "@/lib/date";

// The login details an admin hands over. The password is only known at the moment it is typed (the database keeps a
// one-way hash), so this is built in the browser from the form and never sent or saved anywhere.

export interface LoginDetails {
  name: string;
  username: string;
  email: string;
  password: string;
  author: boolean;
}

function loginText(d: LoginDetails, address: string) {
  return [
    "Devanagari Prakashan",
    d.author ? "Your author login" : "Your login",
    "",
    `Name: ${d.name}`,
    `Sign in at: ${address}`,
    `Username: ${d.username}`,
    ...(d.email ? [`Email: ${d.email}`] : []),
    `Password: ${d.password}`,
    "",
    "Please change this password after you first sign in:",
    "click your name at the top right, then Change password.",
    "Keep these details private.",
  ].join("\r\n");
}

/** Whose it is and when it was made, so files for different people, or an old password, are not mixed up. */
function fileName(d: LoginDetails) {
  const [day, time] = nowStamp().split(" ");
  const person = d.name.trim().replace(/[\/:*?"<>|.\s]+/g, "-").replace(/^-+|-+$/g, "") || d.username;
  return `${d.author ? "Author-login" : "Login"}_${person}_${d.username}_${day}_${time.slice(0, 5).replace(":", "-")}.txt`;
}

export default function ShareLogin({ details, onDone }: { details: LoginDetails; onDone: () => void }) {
  const [copied, setCopied] = useState<"yes" | "failed" | null>(null);
  const text = () => loginText(details, `${window.location.origin}/login`);

  const download = () => {
    const url = URL.createObjectURL(new Blob([text()], { type: "text/plain;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = fileName(details);
    a.click();
    URL.revokeObjectURL(url);
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text());
      setCopied("yes");
    } catch {
      setCopied("failed");
    }
  };

  return (
    <div className="space-y-4">
      <p className="text-base text-muted-foreground">
        Share these login details with {details.author ? "the author" : details.name}. The password cannot be shown again
        after you close this.
      </p>
      <dl className="space-y-2 rounded-xl border border-border bg-muted/50 p-4 text-base">
        {[
          ["Username", details.username],
          ...(details.email ? [["Email", details.email]] : []),
          ["Password", details.password],
        ].map(([label, value]) => (
          <div key={label} className="flex flex-wrap justify-between gap-x-4">
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="break-all font-semibold">{value}</dd>
          </div>
        ))}
      </dl>
      {copied === "failed" && <p className="text-sm text-red-500">Could not copy. Use the text file instead.</p>}
      <div className="flex flex-wrap justify-end gap-3">
        <button type="button" onClick={onDone} className={outlineBtn}>Done</button>
        <button type="button" onClick={copy} className={outlineBtn}>
          {copied === "yes" ? <Check className="h-5 w-5 text-emerald-600" /> : <Copy className="h-5 w-5" />}
          {copied === "yes" ? "Copied" : "Copy"}
        </button>
        <button type="button" onClick={download} className={primaryBtn}>
          <Download className="h-5 w-5" />
          Text file
        </button>
      </div>
    </div>
  );
}
