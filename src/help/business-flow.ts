export const businessFlowDiagram = `flowchart TD
    subgraph Masters["1. Set up"]
        SETTINGS[Shop Settings]
        ITEMS[Items & Groups]
        ACCOUNTS[Customers & Distributors]
    end

    subgraph Purchases["2. Purchases"]
        DCN[Dist. Credit Notes] --> BILLS[Bills]
        BILLS --> PAY_OUT[Distributor Payments]
        PAY_OUT -->|Extra paid| CREDITS[Distributor Credits]
    end

    subgraph Sales["3. Sales"]
        CCN[Customer Credit Notes] --> INVOICES[Invoices]
        INVOICES --> PAY_IN[Customer Payments]
        PAY_IN -->|Extra paid| RETAINERS[Customer Retainers]
    end

    subgraph Stock["4. Inventory"]
        RECONCILE[Reconciliation] --> STOCK[Stock & Batches]
    end

    subgraph Insights["5. Close & report"]
        EXPENSES[Expenses] --> DAYCLOSE[Day Close]
        REPORTS[Reports & GSTR-1]
        EXPORT[Data Transfer]
    end

    Masters --> Purchases
    Masters --> Sales
    Purchases -->|Adds stock| Stock
    Sales -->|Deducts stock| Stock
    Stock --> Insights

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
