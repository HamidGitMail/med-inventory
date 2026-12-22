import type { AccountStatus, AccountType } from"@/lib/validation";

/** Legacy `ShopEnums.AccountStatus`. */
export const accountStatusValue: Record<AccountStatus, number> = {
 ACTIVE: 1,
 INACTIVE: 2,
 CLOSED: 3,
};

export const accountStatusLabel: Record<number, string> = {
 1:"Active",
 2:"Inactive",
 3:"Closed",
};

export function statusName(value: number): AccountStatus {
 if (value === 2) return"INACTIVE";
 if (value === 3) return"CLOSED";
 return"ACTIVE";
}

export const statusOptions: { value: AccountStatus; label: string }[] = [
 { value:"ACTIVE", label:"Active" },
 { value:"INACTIVE", label:"Inactive" },
 { value:"CLOSED", label:"Closed" },
];

export const salutations = ["Mr.","Mrs.","Ms.","Miss","Dr.","M/s"] as const;

/** Legacy `Address.EntityType` / `GroupDetail`: 1 = customer, 2 = distributor. */
export function entityTypeFor(type: AccountType) {
 return type ==="CUSTOMER" ? 1 : 2;
}

export const defaultGroupName: Record<AccountType, string> = {
 CUSTOMER:"ALL CUSTOMERS",
 DISTRIBUTOR:"ALL DISTRIBUTORS",
};

export function accountDisplayName(account: {
 salutation?: string | null;
 name?: string | null;
 firstName?: string | null;
 middleName?: string | null;
 lastName?: string | null;
 parent?: string | null;
}) {
 const fullName = account.name
  || [account.firstName, account.middleName, account.lastName].filter((p) => p && p.trim().length > 0).join(" ");
 const display = [account.salutation, fullName].filter((p) => p && p.trim().length > 0).join(" ");
 return display || account.parent || "Unnamed account";
}
