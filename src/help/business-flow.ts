export const businessFlowDiagram = `flowchart TD
    subgraph Masters["Masters"]
        ITEMS[Items & Groups]
        ACCOUNTS[Customers & Distributors]
        SETTINGS[Shop Settings]
    end

    subgraph Purchases["Purchases"]
        BILLS[Bills]
        DCN[Dist. Credit Notes]
    end

    subgraph Sales["Sales"]
        INVOICES[Invoices]
        CCN[Customer Credit Notes]
    end

    subgraph Stock["Inventory"]
        STOCK[Stock & Batches]
        RECONCILE[Reconciliation]
    end

    subgraph Finance["Finance"]
        PAY_IN[Customer Payments]
        PAY_OUT[Distributor Payments]
        RETAINERS[Customer Retainers]
        CREDITS[Distributor Credits]
        EXPENSES[Expenses]
        DAYCLOSE[Day Close]
    end

    subgraph Insights["Insights"]
        REPORTS[Reports & GSTR-1]
        EXPORT[Data Transfer]
    end

    SETTINGS --> ITEMS
    SETTINGS --> ACCOUNTS
    ITEMS --> BILLS
    ITEMS --> INVOICES
    ACCOUNTS --> BILLS
    ACCOUNTS --> INVOICES
    BILLS -->|Add stock| STOCK
    INVOICES -->|Deduct stock| STOCK
    CCN -->|Return stock| STOCK
    RECONCILE --> STOCK
    INVOICES --> PAY_IN
    PAY_IN --> RETAINERS
    RETAINERS -->|Apply| INVOICES
    BILLS --> PAY_OUT
    PAY_OUT --> CREDITS
    CREDITS -->|Apply| BILLS
    DCN --> BILLS
    CCN --> INVOICES
    PAY_IN --> DAYCLOSE
    PAY_OUT --> DAYCLOSE
    EXPENSES --> DAYCLOSE
    INVOICES --> REPORTS
    BILLS --> REPORTS
    PAY_IN --> REPORTS
    PAY_OUT --> REPORTS
    EXPENSES --> REPORTS
    STOCK --> REPORTS
    ITEMS --> EXPORT
    ACCOUNTS --> EXPORT

    click ITEMS "/help#items"
    click ACCOUNTS "/help#accounts"
    click SETTINGS "/help#settings"
    click BILLS "/help#bills"
    click DCN "/help#distributor-credit-notes"
    click INVOICES "/help#invoices"
    click CCN "/help#credit-notes"
    click STOCK "/help#stock"
    click PAY_IN "/help#payments"
    click PAY_OUT "/help#payments"
    click RETAINERS "/help#retainers"
    click CREDITS "/help#credits"
    click EXPENSES "/help#expenses"
    click DAYCLOSE "/help#day-close"
    click REPORTS "/help#reports"
    click EXPORT "/help#data-transfer"
`;

export const businessFlowNodeToScreen: Record<string, string> = {
  ITEMS: "/items",
  ACCOUNTS: "/accounts",
  SETTINGS: "/settings",
  BILLS: "/bills",
  DCN: "/distributor-credit-notes",
  INVOICES: "/invoices",
  CCN: "/credit-notes",
  STOCK: "/stock",
  PAY_IN: "/payments",
  PAY_OUT: "/payments",
  RETAINERS: "/retainers",
  CREDITS: "/credits",
  EXPENSES: "/expenses",
  DAYCLOSE: "/day-close",
  REPORTS: "/reports",
  EXPORT: "/data-transfer",
};
