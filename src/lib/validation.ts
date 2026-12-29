import { z } from"zod";

export function field(formData: FormData, key: string): string {
 return String(formData.get(key) ??"");
}

export function issuesToErrors(issues: z.ZodIssue[]) {
 const errors: Record<string, string[]> = {};
 for (const issue of issues) {
 const key = String(issue.path[0] ??"form");
 errors[key] = [...(errors[key] ?? []), issue.message];
 }
 return errors;
}

export const itemSchema = z.object({
 id: z.string().trim().optional(),
 name: z
 .string()
 .trim()
 .min(1,"Item name is required.")
 .max(200,"Item name is too long."),
 pack: z.string().trim().max(100,"Pack is too long.").default(""),
 location: z.string().trim().max(100,"Location is too long.").default(""),
 manufacturer: z
 .string()
 .trim()
 .max(200,"Manufacturer is too long.")
 .default(""),
 description: z
 .string()
 .trim()
 .max(2000,"Description is too long.")
 .default(""),
 groupIds: z.array(z.string().trim()).default([]),
 barcode: z.string().trim().max(60,"Barcode is too long.").default(""),
 reorderLevel: z
 .string()
 .trim()
 .default("")
 .refine((value) => value ==="" || (Number.isFinite(Number(value)) && Number(value) >= 0),"Reorder level must be zero or more."),
});

export type ItemInput = z.infer<typeof itemSchema>;

export const groupDomains = ["CUSTOMER","DISTRIBUTOR","ITEM"] as const;
export type GroupDomain = (typeof groupDomains)[number];

export const groupSchema = z.object({
 id: z.string().trim().optional(),
 name: z
 .string()
 .trim()
 .min(1,"Group name is required.")
 .max(100,"Group name is too long."),
 description: z
 .string()
 .trim()
 .max(500,"Description is too long.")
 .default(""),
 domain: z.enum(groupDomains, {
 message:"Choose what this group contains.",
 }),
});

export type GroupInput = z.infer<typeof groupSchema>;

export const accountTypes = ["CUSTOMER","DISTRIBUTOR"] as const;
export type AccountType = (typeof accountTypes)[number];

export const accountStatuses = ["ACTIVE","INACTIVE","CLOSED"] as const;
export type AccountStatus = (typeof accountStatuses)[number];

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Shared duplicate checks: emails and phone numbers are compared ignoring case/format. */
export function normalizeEmail(value: string) {
  return value.trim().toLocaleLowerCase();
}

export function normalizePhone(value: string) {
  return value.replace(/\D/g, "");
}

/**
 * Ported from the legacy account form: code, first name and last name are
 * mandatory; everything else is optional. The group defaults to
 * ALL CUSTOMERS / ALL DISTRIBUTORS when left blank.
 */
export const accountSchema = z.object({
 id: z.string().trim().optional(),
 type: z.enum(accountTypes, { message:"Choose customer or distributor." }),
 code: z.string().trim().max(40,"Code is too long.").default(""),
 salutation: z.string().trim().max(20).default(""),
 firstName: z
 .string()
 .trim()
 .min(1,"Name is required.")
 .max(200,"Name is too long."),
 middleName: z.string().trim().max(100).default(""),
 lastName: z.string().trim().max(100).default(""),
 parent: z.string().trim().max(200,"Parent is too long.").default(""),
 groupId: z.string().trim().default(""),
 status: z.enum(accountStatuses, { message:"Choose a status." }).default("ACTIVE"),
 phone: z.string().trim().max(50,"Phone is too long.").default(""),
 mobile: z.string().trim().max(50,"Mobile is too long.").default(""),
 email: z
 .string()
 .trim()
 .max(200,"Email is too long.")
 .default("")
 .refine((value) => value ==="" || EMAIL.test(value),"Enter a valid email address."),
 website: z.string().trim().max(200,"Website is too long.").default(""),
 address1: z.string().trim().max(200,"Address is too long.").default(""),
 address2: z.string().trim().max(200,"Address line 2 is too long.").default(""),
 city: z.string().trim().max(100,"City is too long.").default(""),
 state: z.string().trim().max(100,"State is too long.").default(""),
 country: z.string().trim().max(100,"Country is too long.").default(""),
 zip: z.string().trim().max(20,"PIN / ZIP is too long.").default(""),
 longitude: z
 .string()
 .trim()
 .default("")
 .refine((value) => value ==="" || (Number.isFinite(Number(value)) && Math.abs(Number(value)) <= 180),"Enter a valid longitude.")
 .transform((value) => (value ==="" ? null : Number(value))),
 latitude: z
 .string()
 .trim()
 .default("")
 .refine((value) => value ==="" || (Number.isFinite(Number(value)) && Math.abs(Number(value)) <= 90),"Enter a valid latitude.")
 .transform((value) => (value ==="" ? null : Number(value))),
 memo: z.string().trim().max(2000,"Memo is too long.").default(""),
 openingBalance: z.coerce
 .number()
 .min(0,"Opening balance cannot be negative.")
 .default(0),
 licenseNumber: z.string().trim().max(60,"Licence number is too long.").default(""),
 gstTinNumber: z.string().trim().max(30,"GSTIN is too long.").default(""),
 cstNumber: z.string().trim().max(30,"CST number is too long.").default(""),
 stateCode: z.string().trim().max(2,"State code is 2 digits.").regex(/^(\d{2})?$/,"Must be 2 digits.").default(""),
 creditDays: z.coerce
 .number()
 .int("Credit days must be a whole number.")
 .min(0,"Credit days cannot be negative.")
 .max(3650,"Credit days is too large.")
 .default(0),
 openingDate: z
 .string()
 .trim()
 .default("")
 .refine((value) => value ==="" || /^\d{4}-\d{2}-\d{2}$/.test(value),"Enter the opening date as a date."),
});

export type AccountInput = z.infer<typeof accountSchema>;

/** Methods for money moving now (no retainer / credit apply or refund). */
export const tenderMethods = [1, 4, 5, 6, 7] as const;

const tenderMethodSchema = z.coerce
 .number()
 .int()
 .refine((value) => tenderMethods.includes(value as 1), {
 message:"Choose a payment method.",
 })
 .default(1);

/** Legacy invoiceType codes. */
export const invoiceTypes = [1, 2, 3, 4] as const;
export type InvoiceType = (typeof invoiceTypes)[number];

export const invoiceTypeLabel: Record<number, string> = {
 1:"Invoice",
 2:"Quick",
 3:"Manual",
 4:"Expense",
};

export const invoiceSchema = z.object({
 id: z.string().trim().optional(),
 accountId: z.string().trim().default(""),
 invoiceType: z.coerce
 .number()
 .int()
 .refine((value) => invoiceTypes.includes(value as InvoiceType), {
 message:"Choose an invoice type.",
 }),
 invoiceDate: z.string().trim().min(1,"Choose an invoice date."),
 memo: z.string().trim().max(2000,"Memo is too long.").default(""),
 client: z.string().trim().max(200,"Client name is too long.").default(""),
 amountPaid: z.coerce
 .number()
 .min(0,"Amount received cannot be negative.")
 .default(0),
 payMethod: tenderMethodSchema,
 amount: z.coerce
 .number()
 .min(0,"Amount cannot be negative.")
 .default(0),
 markup: z.coerce
 .number()
 .min(0,"Markup cannot be negative.")
 .max(1000,"Markup is too large.")
 .default(0),
 discountPct: z.coerce
 .number()
 .min(0,"Discount cannot be negative.")
 .max(100,"Discount cannot exceed 100%.")
 .default(0),
 clientPhone: z.string().trim().max(50,"Phone is too long.").default(""),
 clientAddress: z.string().trim().max(300,"Address is too long.").default(""),
 clientEmail: z
 .string()
 .trim()
 .max(200,"Email is too long.")
 .default("")
 .refine((value) => value ==="" || /^\S+@\S+\.\S+$/.test(value),"Enter a valid email."),
 receiptNo: z.string().trim().max(50,"Receipt number is too long.").default(""),
}).superRefine((value, ctx) => {
 if (value.invoiceType !== 2 && value.accountId ==="") {
 ctx.addIssue({
 code:"custom",
 path: ["accountId"],
 message:"Choose an account.",
 });
 }
 if (value.invoiceType === 2 && !value.client) {
 ctx.addIssue({
 code:"custom",
 path: ["client"],
 message:"Quick invoice needs the customer name.",
 });
 }
 if (value.invoiceType === 2 && !value.clientPhone) {
 ctx.addIssue({
 code:"custom",
 path: ["clientPhone"],
 message:"Quick invoice needs the customer phone.",
 });
 }
 if (value.invoiceType === 3 && value.amount <= 0) {
 ctx.addIssue({
 code:"custom",
 path: ["amount"],
 message:"Manual invoice needs an amount.",
 });
 }
});

export type InvoiceInput = z.infer<typeof invoiceSchema>;

export const invoiceLineSchema = z.object({
 itemName: z
 .string()
 .trim()
 .min(1,"Item name is required.")
 .max(200,"Item name is too long."),
 pack: z.string().trim().max(100,"Pack is too long.").default(""),
 qty: z.coerce.number().positive("Quantity must be more than zero."),
 totalUnits: z.number().int().nullable().default(null),
 batch: z.string().trim().max(100,"Batch is too long.").default("").transform((value) => value.toUpperCase()),
 mrp: z.number().nullable().default(null),
 expDate: z.string().trim().nullable().default(null),
 rate: z.coerce.number().min(0,"Rate cannot be negative.").default(0),
 discount: z.coerce
 .number()
 .min(0,"Discount cannot be negative.")
 .max(100,"Discount cannot exceed 100%.")
 .default(0),
 vat: z.coerce
 .number()
 .min(0,"GST cannot be negative.")
 .max(100,"GST cannot exceed 100%.")
 .default(0),
 free: z.number().nullable().default(null),
 hsnCode: z.string().trim().max(50,"HSN code is too long.").default(""),
});

export const invoiceLinesSchema = z.array(invoiceLineSchema);

export type InvoiceLine = z.infer<typeof invoiceLineSchema>;

/** Legacy billType codes. */
export const billTypes = [1, 2, 3] as const;
export type BillType = (typeof billTypes)[number];

export const billTypeLabel: Record<number, string> = {
 1:"Bill",
 2:"Quick",
 3:"Manual",
};

export const billSchema = z.object({
 id: z.string().trim().optional(),
 accountId: z.string().trim().default(""),
 billNumber: z
 .string()
 .trim()
 .min(1,"Bill number is required.")
 .max(50,"Bill number is too long."),
 billType: z.coerce
 .number()
 .int()
 .refine((value) => billTypes.includes(value as BillType), {
 message:"Choose a bill type.",
 }),
 billDate: z.string().trim().min(1,"Choose a bill date."),
 memo: z.string().trim().max(2000,"Memo is too long.").default(""),
 client: z.string().trim().max(200,"Supplier name is too long.").default(""),
 amountPaid: z.coerce
 .number()
 .min(0,"Amount paid cannot be negative.")
 .default(0),
 payMethod: tenderMethodSchema,
 amount: z.coerce
 .number()
 .min(0,"Amount cannot be negative.")
 .default(0),
 markup: z.coerce
 .number()
 .min(0,"Markup cannot be negative.")
 .max(1000,"Markup is too large.")
 .default(0),
 discountPct: z.coerce
 .number()
 .min(0,"Discount cannot be negative.")
 .max(100,"Discount cannot exceed 100%.")
 .default(0),
 clientPhone: z.string().trim().max(50,"Phone is too long.").default(""),
 clientAddress: z.string().trim().max(300,"Address is too long.").default(""),
 clientEmail: z
 .string()
 .trim()
 .max(200,"Email is too long.")
 .default("")
 .refine((value) => value ==="" || /^\S+@\S+\.\S+$/.test(value),"Enter a valid email."),
 receiptNo: z.string().trim().max(50,"Receipt number is too long.").default(""),
}).superRefine((value, ctx) => {
 if (value.billType !== 2 && value.accountId ==="") {
 ctx.addIssue({
 code:"custom",
 path: ["accountId"],
 message:"Choose a distributor.",
 });
 }
 if (value.billType === 2 && !value.client) {
 ctx.addIssue({
 code:"custom",
 path: ["client"],
 message:"Quick bill needs the supplier name.",
 });
 }
 if (value.billType === 2 && !value.clientPhone) {
 ctx.addIssue({
 code:"custom",
 path: ["clientPhone"],
 message:"Quick bill needs the supplier phone.",
 });
 }
 if (value.billType === 3 && value.amount <= 0) {
 ctx.addIssue({
 code:"custom",
 path: ["amount"],
 message:"Manual bill needs an amount.",
 });
 }
});

export type BillInput = z.infer<typeof billSchema>;

export const billLineSchema = invoiceLineSchema.superRefine((line, ctx) => {
 if ((line.free ?? 0) > line.qty) {
 ctx.addIssue({
 code:"custom",
 path: ["free"],
 message:"Free quantity cannot be more than the quantity.",
 });
 }
});

export const billLinesSchema = z.array(billLineSchema);

export type BillLine = z.infer<typeof billLineSchema>;

// ---------------------------------------------------------------------------
// Payments
// ---------------------------------------------------------------------------

export const paymentKinds = ["customer","distributor"] as const;
export type PaymentKind = (typeof paymentKinds)[number];

export const paymentMethods = [1, 3, 4, 5, 6, 7] as const;

export const paymentMethodLabel: Record<number, string> = {
 1:"Cash",
 2:"Apply retainer / credit",
 3:"Refund from retainer / credit",
 4:"Cheque",
 5:"Net banking",
 6:"Debit card",
 7:"Credit card",
};

export const creditSources = ["PAYMENT","OVERPAYMENT","CREDIT_NOTE","OPENING"] as const;
export type CreditSource = (typeof creditSources)[number];

export const creditSourceLabel: Record<CreditSource, string> = {
 PAYMENT:"Advance payment",
 OVERPAYMENT:"Overpayment",
 CREDIT_NOTE:"Credit note",
 OPENING:"Opening balance",
};

export const creditTransactionKinds = ["RECEIVE","APPLY","REFUND","REVERSE_APPLY","REVERSE_REFUND"] as const;
export type CreditTransactionKind = (typeof creditTransactionKinds)[number];

export const creditTransactionSchema = z.object({
 kind: z.enum(creditTransactionKinds),
 accountId: z.string().trim().min(1,"Choose an account."),
 amount: z.coerce.number().positive("Enter an amount greater than zero."),
 date: z.string().trim().min(1,"Choose a date."),
 memo: z.string().trim().max(2000,"Memo is too long.").default(""),
 receiptNo: z.string().trim().max(50,"Reference is too long.").default(""),
 source: z.enum(creditSources).default("PAYMENT"),
 lotId: z.string().trim().default(""),
 method: z.coerce.number().int().refine((v) => paymentMethods.includes(v as 1),"Choose a refund method.").default(1),
});

export const paymentSchema = z.object({
 kind: z.enum(paymentKinds),
 accountId: z.string().trim().min(1,"Choose an account."),
 amount: z.coerce.number().min(0, "Amount cannot be negative."),
 payMethod: z.coerce
 .number()
 .int()
 .refine((value) => paymentMethods.includes(value as 1), {
 message:"Choose a payment method.",
 }),
 paymentDate: z.string().trim().min(1,"Choose a payment date."),
 memo: z.string().trim().max(2000,"Memo is too long.").default(""),
 receiptNo: z.string().trim().max(50,"Receipt number is too long.").default(""),
 source: z.enum(creditSources).default("PAYMENT"),
});

export const paymentAllocationSchema = z.object({
 docId: z.string().trim().min(1),
 amount: z.coerce.number().min(0.01,"Enter an amount to apply."),
});

export const paymentAllocationsSchema = z.array(paymentAllocationSchema);

export type PaymentInput = z.infer<typeof paymentSchema>;
export type PaymentAllocationInput = z.infer<typeof paymentAllocationSchema>;

export const expenseCodeSchema = z.object({
 id: z.string().trim().optional(),
 expense: z.string().trim().min(1,"Expense name is required.").max(200),
 description: z.string().trim().max(2000).default(""),
 rate: z.coerce.number().min(0).default(0),
});

export const expenseLogSchema = z.object({
 id: z.string().trim().optional(),
 code: z.string().trim().min(1,"Choose or enter an expense."),
 date: z.string().trim().min(1,"Choose a date."),
 method: z.string().trim().default("CASH"),
 rate: z.coerce.number().positive("Rate must be greater than zero."),
 qty: z.coerce.number().positive("Qty must be greater than zero.").default(1),
 markup: z.coerce.number().min(0).default(0),
 discount: z.coerce.number().min(0).default(0),
 description: z.string().trim().max(2000).default(""),
});

export const stockReconcileSchema = z.object({
 itemId: z.string().trim().min(1,"Choose an item."),
 batch: z.string().trim().max(100).default("").transform((value) => value.toUpperCase()),
 newQty: z.coerce.number().min(0,"Quantity cannot be negative."),
 newUnits: z.coerce.number().int().min(0,"Units cannot be negative.").default(0),
 reason: z.enum(["sold","lost","newstock","adjust"]).default("adjust"),
});



