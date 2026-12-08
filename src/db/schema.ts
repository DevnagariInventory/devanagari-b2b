import { sql } from "drizzle-orm";
import { boolean, doublePrecision, index, integer, pgTable, primaryKey, serial, text, uniqueIndex } from "drizzle-orm/pg-core";

// Dates are stored as ISO "yyyy-mm-dd" text so they sort and compare correctly in SQL.

export const categories = pgTable("categories", {
  id: serial("id").primaryKey(),
  name: text("name").notNull().unique(),
  description: text("description").notNull().default(""),
  createdAt: text("created_at").notNull(),
});

export const authors = pgTable("authors", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  mobile: text("mobile").notNull().default(""),
  email: text("email").notNull().default(""),
  royaltyPercent: doublePrecision("royalty_percent").notNull().default(10),
  createdAt: text("created_at").notNull(),
});

export const customers = pgTable("customers", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  mobile: text("mobile").notNull(),
  email: text("email").notNull().default(""),
  city: text("city").notNull().default(""),
  gstin: text("gstin").notNull().default(""),
  address: text("address").notNull().default(""),
  state: text("state").notNull().default(""),
  pincode: text("pincode").notNull().default(""),
  type: text("type", { enum: ["", "retailer", "distributor", "coaching"] }).notNull().default(""), // B2B segment
  createdAt: text("created_at").notNull(),
});

export const products = pgTable("products", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  authorId: integer("author_id").references(() => authors.id, { onDelete: "set null" }),
  categoryId: integer("category_id")
    .notNull()
    .references(() => categories.id, { onDelete: "restrict" }),
  sku: text("sku").notNull().unique(),
  isbn: text("isbn").notNull().default(""),
  price: doublePrecision("price").notNull(),
  mrp: doublePrecision("mrp").notNull(),
  gst: doublePrecision("gst").notNull().default(0),
  stock: integer("stock").notNull().default(0),
  lowStockAt: integer("low_stock_at").notNull().default(10),
  status: text("status", { enum: ["active", "inactive"] }).notNull().default("active"),
  // Storefront-style details
  description: text("description").notNull().default(""),
  highlights: text("highlights").notNull().default(""), // one bullet per line
  publisher: text("publisher").notNull().default(""),
  language: text("language").notNull().default("Hindi"),
  edition: text("edition").notNull().default(""),
  pages: integer("pages").notNull().default(0),
  binding: text("binding").notNull().default("Paperback"),
  weightGrams: integer("weight_grams").notNull().default(0),
  tags: text("tags").notNull().default(""), // comma separated
  createdAt: text("created_at").notNull(),
});

/** Photos of a book. The lowest sortOrder is the cover. The files live in ImageKit; we keep its id (to delete) and path (to resize). */
export const productImages = pgTable("product_images", {
  id: serial("id").primaryKey(),
  productId: integer("product_id")
    .notNull()
    .references(() => products.id, { onDelete: "cascade" }),
  fileId: text("file_id").notNull(), // ImageKit file id
  path: text("path").notNull(), // ImageKit file path, e.g. /devanagari-prakashan/products/abc.jpg
  sortOrder: integer("sort_order").notNull().default(0),
  createdAt: text("created_at").notNull(),
});

export const invoices = pgTable("invoices", {
  id: serial("id").primaryKey(),
  number: text("number").notNull().unique(),
  customerId: integer("customer_id")
    .notNull()
    .references(() => customers.id, { onDelete: "restrict" }),
  date: text("date").notNull(),
  total: doublePrecision("total").notNull(),
  paidAmount: doublePrecision("paid_amount").notNull().default(0),
  paymentMode: text("payment_mode", { enum: ["cash", "upi", "bank", "cheque"] }).notNull().default("cash"),
  // Dispatch details printed on the selling invoice
  transport: text("transport").notNull().default(""),
  bundles: text("bundles").notNull().default(""),
  orderNo: text("order_no").notNull().default(""),
  createdAt: text("created_at").notNull(),
});

export const invoiceItems = pgTable("invoice_items", {
  id: serial("id").primaryKey(),
  invoiceId: integer("invoice_id")
    .notNull()
    .references(() => invoices.id, { onDelete: "cascade" }),
  productId: integer("product_id")
    .notNull()
    .references(() => products.id, { onDelete: "restrict" }),
  quantity: integer("quantity").notNull(),
  rate: doublePrecision("rate").notNull().default(0), // list price per unit, before discount
  discountPercent: doublePrecision("discount_percent").notNull().default(0),
  gstPercent: doublePrecision("gst_percent").notNull().default(0),
  unitPrice: doublePrecision("unit_price").notNull(), // rate after discount
  lineTotal: doublePrecision("line_total").notNull(), // quantity * unitPrice, before GST
});

/** Money received against an invoice. invoices.paid_amount is always the sum of these. */
export const payments = pgTable("payments", {
  id: serial("id").primaryKey(),
  invoiceId: integer("invoice_id")
    .notNull()
    .references(() => invoices.id, { onDelete: "cascade" }),
  amount: doublePrecision("amount").notNull(),
  date: text("date").notNull(),
  mode: text("mode", { enum: ["cash", "upi", "bank", "cheque"] }).notNull().default("cash"),
  reference: text("reference").notNull().default(""),
  note: text("note").notNull().default(""),
  createdAt: text("created_at").notNull(),
});

/** Every change to a book's stock, with the balance afterwards. */
export const stockMovements = pgTable("stock_movements", {
  id: serial("id").primaryKey(),
  productId: integer("product_id")
    .notNull()
    .references(() => products.id, { onDelete: "cascade" }),
  type: text("type", {
    enum: [
      "sale", "sale_edit", "sale_void", "purchase", "adjustment", "print_receipt", "return",
      "direct_sale", "free", "damaged", "entry_void",
    ],
  }).notNull(),
  quantity: integer("quantity").notNull(), // signed: + adds stock, - removes it
  balance: integer("balance").notNull(),
  note: text("note").notNull().default(""),
  date: text("date").notNull(),
  createdAt: text("created_at").notNull(),
});

export const expenses = pgTable("expenses", {
  id: serial("id").primaryKey(),
  description: text("description").notNull(),
  amount: doublePrecision("amount").notNull(),
  date: text("date").notNull(),
  category: text("category").notNull().default("General"),
  printOrderId: integer("print_order_id"), // set when created automatically by receiving a print order
  createdAt: text("created_at").notNull(),
});

/** The expense categories, managed from the Expenses page. */
export const expenseCategories = pgTable("expense_categories", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  hindi: text("hindi").notNull().default(""),
  sortOrder: integer("sort_order").notNull().default(1000), // the standard ones come first
  createdBy: text("created_by").notNull().default(""),
  createdAt: text("created_at").notNull(),
}, (t) => [uniqueIndex("expense_categories_name_unique").on(sql`lower(${t.name})`)]).enableRLS();

export const royaltyPayments = pgTable("royalty_payments", {
  id: serial("id").primaryKey(),
  authorId: integer("author_id")
    .notNull()
    .references(() => authors.id, { onDelete: "cascade" }),
  amount: doublePrecision("amount").notNull(),
  date: text("date").notNull(),
  mode: text("mode", { enum: ["cash", "upi", "bank", "cheque"] }).notNull().default("bank"),
  reference: text("reference").notNull().default(""), // UTR / cheque / voucher number
  note: text("note").notNull().default(""),
  createdAt: text("created_at").notNull(),
});

/**
 * Copies that leave (or come back to) stock without an invoice: online and retail sales, free and damaged copies,
 * and returns. A return with an invoiceId came back from a shop or distributor; without one, from a direct sale.
 */
export const bookEntries = pgTable("book_entries", {
  id: serial("id").primaryKey(),
  productId: integer("product_id")
    .notNull()
    .references(() => products.id, { onDelete: "restrict" }),
  invoiceId: integer("invoice_id").references(() => invoices.id, { onDelete: "restrict" }),
  type: text("type", { enum: ["online", "retail", "return", "free", "specimen", "damaged"] }).notNull(),
  quantity: integer("quantity").notNull(), // always positive; the type says which way the stock moves
  date: text("date").notNull(),
  channel: text("channel").notNull().default(""), // e.g. Amazon, Flipkart, website
  reference: text("reference").notNull().default(""), // online order number, etc.
  note: text("note").notNull().default(""),
  unitPrice: doublePrecision("unit_price"), // what each copy sold for; empty = the book's selling price
  createdBy: text("created_by").notNull().default(""),
  createdAt: text("created_at").notNull(),
}).enableRLS();

/** How a book earns royalty from a given date. A book with none earns the author's % of MRP. */
export const royaltyTerms = pgTable("royalty_terms", {
  id: serial("id").primaryKey(),
  productId: integer("product_id")
    .notNull()
    .references(() => products.id, { onDelete: "cascade" }),
  method: text("method", { enum: ["mrp", "profit", "fixed"] }).notNull(),
  value: doublePrecision("value").notNull(), // percent for mrp/profit, rupees per copy for fixed
  cost: doublePrecision("cost").notNull().default(0), // cost per copy, used by the profit method
  effectiveFrom: text("effective_from").notNull(),
  createdBy: text("created_by").notNull().default(""),
  createdAt: text("created_at").notNull(),
}, (t) => [uniqueIndex("royalty_terms_product_from_unique").on(t.productId, t.effectiveFrom)]).enableRLS();

export const printingPresses = pgTable("printing_presses", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  contactPerson: text("contact_person").notNull().default(""),
  mobile: text("mobile").notNull().default(""),
  email: text("email").notNull().default(""),
  address: text("address").notNull().default(""),
  gstin: text("gstin").notNull().default(""),
  createdAt: text("created_at").notNull(),
});

export const printOrders = pgTable("print_orders", {
  id: serial("id").primaryKey(),
  number: text("number").notNull().unique(),
  pressId: integer("press_id")
    .notNull()
    .references(() => printingPresses.id, { onDelete: "restrict" }),
  productId: integer("product_id")
    .notNull()
    .references(() => products.id, { onDelete: "restrict" }),
  quantity: integer("quantity").notNull(),
  costPerCopy: doublePrecision("cost_per_copy").notNull(),
  orderDate: text("order_date").notNull(),
  expectedDate: text("expected_date").notNull().default(""),
  status: text("status", { enum: ["ordered", "printing", "received", "cancelled"] }).notNull().default("ordered"),
  receivedQty: integer("received_qty").notNull().default(0),
  receivedDate: text("received_date").notNull().default(""),
  edition: text("edition").notNull().default(""), // which edition this run printed
  notes: text("notes").notNull().default(""),
  createdAt: text("created_at").notNull(),
});

/** Changes an author may read about their own books and royalty. See db/author-history.ts. */
export const authorHistory = pgTable("author_history", {
  id: serial("id").primaryKey(),
  authorId: integer("author_id")
    .notNull()
    .references(() => authors.id, { onDelete: "cascade" }),
  at: text("at").notNull(), // "yyyy-mm-dd hh:mm:ss"
  summary: text("summary").notNull(),
  createdBy: text("created_by").notNull().default(""),
}, (t) => [index("author_history_author_idx").on(t.authorId, t.at)]).enableRLS();

/** Which ERP author or book a website one is. */
export const webLinks = pgTable("web_links", {
  kind: text("kind", { enum: ["author", "book"] }).notNull(),
  websiteId: text("website_id").notNull(),
  erpId: integer("erp_id").notNull(),
}, (t) => [primaryKey({ columns: [t.kind, t.websiteId] })]).enableRLS();

/** What the website sold, per book per day. Replaced as a whole on every sync; never changes ERP stock. */
export const webSales = pgTable("web_sales", {
  id: serial("id").primaryKey(),
  date: text("date").notNull(),
  productId: integer("product_id")
    .notNull()
    .references(() => products.id, { onDelete: "cascade" }),
  quantity: integer("quantity").notNull(),
  amount: doublePrecision("amount").notNull(),
}, (t) => [uniqueIndex("web_sales_day_book").on(t.date, t.productId), index("web_sales_product_idx").on(t.productId)]).enableRLS();

/** One row: when the website was last read, and how that went. */
export const webSync = pgTable("web_sync", {
  id: integer("id").primaryKey(),
  at: text("at").notNull(),
  ok: boolean("ok").notNull(),
  message: text("message").notNull().default(""),
}).enableRLS();

/** Who changed what, and when. `at` is "yyyy-mm-dd hh:mm:ss" local time. */
export const auditLogs = pgTable("audit_logs", {
  id: serial("id").primaryKey(),
  at: text("at").notNull(),
  action: text("action", { enum: ["create", "update", "delete", "other"] }).notNull(),
  entity: text("entity").notNull(),
  entityId: text("entity_id").notNull().default(""),
  summary: text("summary").notNull(),
  userName: text("user_name").notNull().default(""), // who did it
});

// Business details printed on invoices. Always a single row (id = 1).
export const company = pgTable("company", {
  id: integer("id").primaryKey(),
  name: text("name").notNull(),
  address: text("address").notNull().default(""),
  phone: text("phone").notNull().default(""),
  email: text("email").notNull().default(""),
  gstin: text("gstin").notNull().default(""),
  terms: text("terms").notNull().default(""),
  upiId: text("upi_id").notNull().default(""),
  invoicePrefix: text("invoice_prefix").notNull().default("DP-"),
  gatewayFeePercent: doublePrecision("gateway_fee_percent").notNull().default(2), // cut taken on website payments
});

// ---------- Users ----------
/** People who can log in. admin = everything; staff = day-to-day billing and stock, no money-management or deleting;
 *  author = an outside writer who sees only their own royalty. */
export const users = pgTable("users", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  username: text("username").notNull().unique(), // stored lower-case
  email: text("email").notNull().default(""), // stored lower-case; may be empty; can be used to sign in
  passwordHash: text("password_hash").notNull(),
  role: text("role", { enum: ["admin", "staff", "author"] }).notNull().default("staff"),
  authorId: integer("author_id").references(() => authors.id, { onDelete: "set null" }), // set for author logins only
  active: boolean("active").notNull().default(true),
  failedAttempts: integer("failed_attempts").notNull().default(0),
  lockedUntil: text("locked_until").notNull().default(""), // "yyyy-mm-dd hh:mm:ss" local, or empty
  lastLoginAt: text("last_login_at").notNull().default(""),
  createdAt: text("created_at").notNull(),
}, (t) => [uniqueIndex("users_email_unique").on(t.email).where(sql`${t.email} <> ''`)]);

// ---------- Quotations ----------
export const quotations = pgTable("quotations", {
  id: serial("id").primaryKey(),
  number: text("number").notNull().unique(),
  customerId: integer("customer_id")
    .notNull()
    .references(() => customers.id, { onDelete: "restrict" }),
  date: text("date").notNull(),
  validUntil: text("valid_until").notNull().default(""),
  status: text("status", { enum: ["open", "converted", "cancelled"] }).notNull().default("open"),
  notes: text("notes").notNull().default(""),
  total: doublePrecision("total").notNull(),
  invoiceId: integer("invoice_id"), // set when converted
  createdBy: text("created_by").notNull().default(""),
  createdAt: text("created_at").notNull(),
});

export const quotationItems = pgTable("quotation_items", {
  id: serial("id").primaryKey(),
  quotationId: integer("quotation_id")
    .notNull()
    .references(() => quotations.id, { onDelete: "cascade" }),
  productId: integer("product_id")
    .notNull()
    .references(() => products.id, { onDelete: "restrict" }),
  quantity: integer("quantity").notNull(),
  rate: doublePrecision("rate").notNull().default(0),
  discountPercent: doublePrecision("discount_percent").notNull().default(0),
  gstPercent: doublePrecision("gst_percent").notNull().default(0),
  unitPrice: doublePrecision("unit_price").notNull(),
  lineTotal: doublePrecision("line_total").notNull(),
});

export type Category = typeof categories.$inferSelect;
export type Author = typeof authors.$inferSelect;
export type Customer = typeof customers.$inferSelect;
export type Product = typeof products.$inferSelect;
export type Company = typeof company.$inferSelect;
export type Expense = typeof expenses.$inferSelect;
export type PrintingPress = typeof printingPresses.$inferSelect;
export type User = typeof users.$inferSelect;
