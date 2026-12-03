import { z } from "zod";

export function field(formData: FormData, key: string): string {
  return String(formData.get(key) ?? "");
}

export function issuesToErrors(issues: z.ZodIssue[]) {
  const errors: Record<string, string[]> = {};
  for (const issue of issues) {
    const key = String(issue.path[0] ?? "form");
    errors[key] = [...(errors[key] ?? []), issue.message];
  }
  return errors;
}

export const itemSchema = z.object({
  id: z.string().trim().optional(),
  name: z
    .string()
    .trim()
    .min(1, "Item name is required.")
    .max(200, "Item name is too long."),
  pack: z.string().trim().max(100, "Pack is too long.").default(""),
  location: z.string().trim().max(100, "Location is too long.").default(""),
  manufacturer: z
    .string()
    .trim()
    .max(200, "Manufacturer is too long.")
    .default(""),
  description: z
    .string()
    .trim()
    .max(2000, "Description is too long.")
    .default(""),
  groupId: z.string().trim().default(""),
});

export type ItemInput = z.infer<typeof itemSchema>;

export const groupDomains = ["CUSTOMER", "DISTRIBUTOR", "ITEM"] as const;
export type GroupDomain = (typeof groupDomains)[number];

export const groupSchema = z.object({
  id: z.string().trim().optional(),
  name: z
    .string()
    .trim()
    .min(1, "Group name is required.")
    .max(100, "Group name is too long."),
  description: z
    .string()
    .trim()
    .max(500, "Description is too long.")
    .default(""),
  domain: z.enum(groupDomains, {
    message: "Choose what this group contains.",
  }),
});

export type GroupInput = z.infer<typeof groupSchema>;

export const accountTypes = ["CUSTOMER", "DISTRIBUTOR"] as const;
export type AccountType = (typeof accountTypes)[number];

export const accountStatuses = ["ACTIVE", "INACTIVE", "CLOSED"] as const;
export type AccountStatus = (typeof accountStatuses)[number];

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Ported from the legacy account form: code, first name and last name are
 * mandatory; everything else is optional. The group defaults to
 * ALL CUSTOMERS / ALL DISTRIBUTORS when left blank.
 */
export const accountSchema = z.object({
  id: z.string().trim().optional(),
  type: z.enum(accountTypes, { message: "Choose customer or distributor." }),
  code: z.string().trim().max(40, "Code is too long.").default(""),
  salutation: z.string().trim().max(20).default(""),
  firstName: z
    .string()
    .trim()
    .min(1, "First name is required.")
    .max(100, "First name is too long."),
  middleName: z.string().trim().max(100, "Middle name is too long.").default(""),
  lastName: z
    .string()
    .trim()
    .min(1, "Last name is required.")
    .max(100, "Last name is too long."),
  parent: z.string().trim().max(200, "Parent is too long.").default(""),
  groupId: z.string().trim().default(""),
  status: z.enum(accountStatuses, { message: "Choose a status." }).default("ACTIVE"),
  phone: z.string().trim().max(50, "Phone is too long.").default(""),
  mobile: z.string().trim().max(50, "Mobile is too long.").default(""),
  email: z
    .string()
    .trim()
    .max(200, "Email is too long.")
    .default("")
    .refine((value) => value === "" || EMAIL.test(value), "Enter a valid email address."),
  website: z.string().trim().max(200, "Website is too long.").default(""),
  address1: z.string().trim().max(200, "Address is too long.").default(""),
  city: z.string().trim().max(100, "City is too long.").default(""),
  state: z.string().trim().max(100, "State is too long.").default(""),
  zip: z.string().trim().max(20, "PIN / ZIP is too long.").default(""),
  memo: z.string().trim().max(2000, "Memo is too long.").default(""),
});

export type AccountInput = z.infer<typeof accountSchema>;
