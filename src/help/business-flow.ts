export const businessFlowDiagram = `flowchart TD
    subgraph MASTERS["1 · Setup"]
        direction LR
        SETTINGS[Shop Settings] ~~~ ITEMS[Items & Groups] ~~~ ACCOUNTS[Customers & Distributors]
    end

    subgraph PURCHASES["2 · Purchases"]
        direction LR
        BILLS[Bills] ~~~ DCN[Dist. Credit Notes]
    end

    subgraph SALES["2 · Sales"]
        direction LR
        INVOICES[Invoices] ~~~ CCN[Customer Credit Notes]
    end

    subgraph INVENTORY["3 · Inventory"]
        direction LR
        STOCK[Stock & Batches] ~~~ RECONCILE[Reconciliation]
    end

    subgraph PAYABLES["3 · Money Out"]
        direction LR
        PAY_OUT[Distributor Payments] ~~~ CREDITS[Distributor Credits]
    end

    subgraph RECEIVABLES["3 · Money In"]
        direction LR
        PAY_IN[Customer Payments] ~~~ RETAINERS[Customer Retainers]
    end

    subgraph CLOSING["4 · Daily Closing"]
        direction LR
        EXPENSES[Expenses] ~~~ DAYCLOSE[Day Close]
    end

    subgraph INSIGHTS["5 · Insights"]
        direction LR
        REPORTS[Reports & GSTR-1] ~~~ EXPORT[Data Transfer]
    end

    MASTERS --> PURCHASES
    MASTERS --> SALES
    PURCHASES -->|Settled by| PAYABLES
    PURCHASES -->|Adds stock| INVENTORY
    SALES -->|Deducts stock| INVENTORY
    SALES -->|Settled by| RECEIVABLES
    PAYABLES --> CLOSING
    RECEIVABLES --> CLOSING
    INVENTORY --> INSIGHTS
    CLOSING --> INSIGHTS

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
