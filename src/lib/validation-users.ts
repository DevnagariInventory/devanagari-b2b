import { passwordProblem } from "./auth/password-rules";
import type { FieldErrors } from "./validation";

export interface LoginRaw { username: string; password: string }
export interface NewUserRaw { name: string; username: string; email: string; role: string; authorId: string; password: string }
export interface EditUserRaw { name: string; email: string; role: string; authorId: string; active: string }
export interface ChangePasswordRaw { current: string; password: string; confirm: string }
export interface ResetPasswordRaw { password: string }

export const USERNAME_RE = /^[a-z0-9._-]{3,30}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** Every login email ends with this; on the Users page only the part before it is typed. */
export const EMAIL_SUFFIX = "@devanagari.com";
export const isOwnEmail = (e: string) => e === "" || e.endsWith(EMAIL_SUFFIX);

/** Optional. Stored lower-case. A name without "@" gets the company ending. */
const email = (raw: string, errors: FieldErrors) => {
  const typed = raw.trim().toLowerCase();
  const e = typed && !typed.includes("@") ? typed + EMAIL_SUFFIX : typed;
  if (e && (e.length > 120 || !EMAIL_RE.test(e))) errors.email = "Enter a valid email address";
  return e;
};

const username = (raw: string, errors: FieldErrors) => {
  const u = raw.trim().toLowerCase();
  if (!USERNAME_RE.test(u)) errors.username = "3-30 letters, numbers, dot, dash or underscore";
  return u;
};

/** An author login must name its author; other roles never carry one. */
const access = (raw: { role: string; authorId: string }, errors: FieldErrors) => {
  const role: "admin" | "staff" | "author" = raw.role === "admin" || raw.role === "author" ? raw.role : "staff";
  if (role !== "author") return { role, authorId: null };
  const id = /^[1-9]\d{0,8}$/.test(raw.authorId) ? Number(raw.authorId) : null;
  if (id === null) errors.authorId = "Choose the author for this login";
  return { role, authorId: id };
};

export function parseLogin(raw: LoginRaw) {
  const errors: FieldErrors = {};
  if (!raw.username.trim()) errors.username = "Enter your email or username";
  if (!raw.password) errors.password = "Enter your password";
  return { errors, value: { username: raw.username.trim().toLowerCase(), password: raw.password } };
}

export function parseNewUser(raw: NewUserRaw) {
  const errors: FieldErrors = {};
  const name = raw.name.trim();
  if (!name) errors.name = "Name is required";
  const u = username(raw.username, errors);
  const em = email(raw.email, errors);
  const who = access(raw, errors);
  const pw = passwordProblem(raw.password);
  if (pw) errors.password = pw;
  return { errors, value: { name, username: u, email: em, ...who, password: raw.password } };
}

export function parseEditUser(raw: EditUserRaw) {
  const errors: FieldErrors = {};
  const name = raw.name.trim();
  if (!name) errors.name = "Name is required";
  const em = email(raw.email, errors);
  const who = access(raw, errors);
  return { errors, value: { name, email: em, ...who, active: raw.active !== "no" } };
}

export function parseChangePassword(raw: ChangePasswordRaw) {
  const errors: FieldErrors = {};
  if (!raw.current) errors.current = "Enter your current password";
  const pw = passwordProblem(raw.password);
  if (pw) errors.password = pw;
  else if (raw.password !== raw.confirm) errors.confirm = "Passwords do not match";
  return { errors, value: { current: raw.current, password: raw.password } };
}

export function parseResetPassword(raw: ResetPasswordRaw) {
  const errors: FieldErrors = {};
  const pw = passwordProblem(raw.password);
  if (pw) errors.password = pw;
  return { errors, value: { password: raw.password } };
}
