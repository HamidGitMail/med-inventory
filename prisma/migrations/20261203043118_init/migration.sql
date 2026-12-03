-- CreateEnum
CREATE TYPE "UserRole" AS ENUM ('OWNER', 'ADMIN', 'STAFF');

-- CreateEnum
CREATE TYPE "EntityDomain" AS ENUM ('CUSTOMER', 'DISTRIBUTOR', 'ITEM');

-- CreateTable
CREATE TABLE "Shop" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "address" TEXT,
    "city" TEXT,
    "state" TEXT,
    "phone" TEXT,
    "email" TEXT,
    "pin" TEXT,
    "logo" BYTEA,
    "greeting" TEXT,
    "licenseNumber" TEXT,
    "gstTinNumber" TEXT,
    "cstNumber" TEXT,
    "website" TEXT,
    "isDistributor" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Shop_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "shopId" TEXT NOT NULL,
    "loginName" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "displayName" TEXT,
    "role" "UserRole" NOT NULL DEFAULT 'STAFF',
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ShopSettings" (
    "id" TEXT NOT NULL,
    "shopId" TEXT NOT NULL,
    "settingName" TEXT,
    "backupPath" TEXT,
    "fileLocation" TEXT,
    "rememberUserName" BOOLEAN NOT NULL DEFAULT false,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ShopSettings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Group" (
    "id" TEXT NOT NULL,
    "shopId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "domain" "EntityDomain" NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Group_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GroupDetail" (
    "id" TEXT NOT NULL,
    "shopId" TEXT NOT NULL,
    "groupId" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "domain" "EntityDomain" NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "GroupDetail_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Item" (
    "id" TEXT NOT NULL,
    "shopId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "pack" TEXT,
    "location" TEXT,
    "manufacturer" TEXT,
    "description" TEXT,
    "groupId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Item_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ItemStock" (
    "id" TEXT NOT NULL,
    "shopId" TEXT NOT NULL,
    "itemId" TEXT NOT NULL,
    "batch" TEXT,
    "pack" TEXT,
    "qty" DECIMAL(18,3) NOT NULL DEFAULT 0,
    "units" INTEGER,
    "mrp" DECIMAL(18,2),
    "expDate" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ItemStock_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ItemPriceTax" (
    "id" TEXT NOT NULL,
    "shopId" TEXT NOT NULL,
    "itemId" TEXT NOT NULL,
    "batch" TEXT,
    "billDiscount" DECIMAL(9,4),
    "billVat" DECIMAL(9,4),
    "invoiceDiscount" DECIMAL(9,4),
    "invoiceMarkup" DECIMAL(9,4),
    "defaultMrp" DECIMAL(18,2),
    "defaultRate" DECIMAL(18,2),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ItemPriceTax_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Account" (
    "id" TEXT NOT NULL,
    "shopId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "salutation" TEXT,
    "firstName" TEXT,
    "middleName" TEXT,
    "lastName" TEXT,
    "parent" TEXT,
    "groupId" TEXT,
    "isCustomer" BOOLEAN NOT NULL DEFAULT true,
    "website" TEXT,
    "memo" TEXT,
    "retainerAvailable" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "creditAvailable" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "lockStatus" BOOLEAN NOT NULL DEFAULT false,
    "lockDate" TIMESTAMP(3),
    "status" INTEGER NOT NULL DEFAULT 0,
    "licenseNumber" TEXT,
    "gstTinNumber" TEXT,
    "cstNumber" TEXT,
    "balance" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Account_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Address" (
    "id" TEXT NOT NULL,
    "shopId" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "entityType" INTEGER NOT NULL,
    "addressName" TEXT,
    "address1" TEXT,
    "address2" TEXT,
    "city" TEXT,
    "state" TEXT,
    "country" TEXT,
    "zip" TEXT,
    "longitude" DECIMAL(12,6),
    "latitude" DECIMAL(12,6),
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Address_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AddressTemplate" (
    "id" TEXT NOT NULL,
    "addressName" TEXT,
    "address1" TEXT,
    "address2" TEXT,
    "city" TEXT,
    "state" TEXT,
    "country" TEXT,
    "zip" TEXT,
    "longitude" DECIMAL(12,6),
    "latitude" DECIMAL(12,6),

    CONSTRAINT "AddressTemplate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ContactCommunication" (
    "id" TEXT NOT NULL,
    "shopId" TEXT NOT NULL,
    "addressId" TEXT,
    "phone" TEXT,
    "mobile" TEXT,
    "home" TEXT,
    "workContact" TEXT,
    "email" TEXT,
    "fax" TEXT,
    "skype" TEXT,
    "facebook" TEXT,
    "web" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ContactCommunication_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Invoice" (
    "id" TEXT NOT NULL,
    "shopId" TEXT NOT NULL,
    "invoiceNumber" INTEGER NOT NULL,
    "accountId" TEXT NOT NULL,
    "totalAmount" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "discountAmount" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "vatAmount" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "invoiceAmount" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "balance" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "invoiceType" INTEGER NOT NULL DEFAULT 0,
    "paid" BOOLEAN NOT NULL DEFAULT false,
    "invoiceDate" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "client" TEXT,
    "memo" TEXT,
    "hsnCode" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Invoice_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "InvoiceDetail" (
    "id" TEXT NOT NULL,
    "shopId" TEXT NOT NULL,
    "invoiceId" TEXT NOT NULL,
    "itemName" TEXT,
    "pack" TEXT,
    "qty" DECIMAL(18,3) NOT NULL DEFAULT 0,
    "totalUnits" INTEGER,
    "batch" TEXT,
    "mrp" DECIMAL(18,2),
    "expDate" TIMESTAMP(3),
    "rate" DECIMAL(18,2),
    "discount" DECIMAL(9,4),
    "vat" DECIMAL(9,4),
    "amount" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "free" DECIMAL(18,3),
    "hsnCode" TEXT,

    CONSTRAINT "InvoiceDetail_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Bill" (
    "id" TEXT NOT NULL,
    "shopId" TEXT NOT NULL,
    "billNumber" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "totalAmount" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "discountAmount" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "vatAmount" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "billAmount" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "billType" INTEGER NOT NULL DEFAULT 0,
    "balance" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "paid" BOOLEAN NOT NULL DEFAULT false,
    "billDate" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "memo" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Bill_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BillDetail" (
    "id" TEXT NOT NULL,
    "shopId" TEXT NOT NULL,
    "billId" TEXT NOT NULL,
    "itemName" TEXT,
    "pack" TEXT,
    "qty" DECIMAL(18,3) NOT NULL DEFAULT 0,
    "totalUnits" INTEGER,
    "batch" TEXT,
    "mrp" DECIMAL(18,2),
    "expDate" TIMESTAMP(3),
    "rate" DECIMAL(18,2),
    "discount" DECIMAL(9,4),
    "vat" DECIMAL(9,4),
    "amount" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "free" INTEGER,
    "hsnCode" TEXT,

    CONSTRAINT "BillDetail_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Payment" (
    "id" TEXT NOT NULL,
    "shopId" TEXT NOT NULL,
    "payeeId" TEXT NOT NULL,
    "amount" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "payMethod" INTEGER NOT NULL DEFAULT 0,
    "retainer" BOOLEAN NOT NULL DEFAULT false,
    "retainerAmount" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "memo" TEXT,
    "paymentDate" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "receiptNo" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Payment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PaymentDetail" (
    "id" TEXT NOT NULL,
    "shopId" TEXT NOT NULL,
    "paymentId" TEXT NOT NULL,
    "invoiceId" TEXT,
    "invoiceNumber" INTEGER,
    "amountPaid" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "invoiceBalance" DECIMAL(18,2) NOT NULL DEFAULT 0,

    CONSTRAINT "PaymentDetail_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BillPayment" (
    "id" TEXT NOT NULL,
    "shopId" TEXT NOT NULL,
    "payeeId" TEXT NOT NULL,
    "amount" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "payMethod" INTEGER NOT NULL DEFAULT 0,
    "credit" BOOLEAN NOT NULL DEFAULT false,
    "creditAmount" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "memo" TEXT,
    "paymentDate" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "receiptNo" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BillPayment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BillPaymentDetail" (
    "id" TEXT NOT NULL,
    "shopId" TEXT NOT NULL,
    "billPaymentId" TEXT NOT NULL,
    "billId" TEXT,
    "billNumber" TEXT,
    "amountPaid" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "billBalance" DECIMAL(18,2) NOT NULL DEFAULT 0,

    CONSTRAINT "BillPaymentDetail_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CustomerCreditNote" (
    "id" TEXT NOT NULL,
    "shopId" TEXT NOT NULL,
    "creditNoteNumber" INTEGER NOT NULL,
    "accountId" TEXT NOT NULL,
    "totalAmount" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "discountAmount" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "vatAmount" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "invoiceAmount" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "balance" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "paid" BOOLEAN NOT NULL DEFAULT false,
    "noteDate" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "client" TEXT,
    "memo" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CustomerCreditNote_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CustomerCreditNoteDetail" (
    "id" TEXT NOT NULL,
    "shopId" TEXT NOT NULL,
    "noteId" TEXT NOT NULL,
    "itemName" TEXT,
    "pack" TEXT,
    "qty" DECIMAL(18,3) NOT NULL DEFAULT 0,
    "totalUnits" INTEGER,
    "batch" TEXT,
    "mrp" DECIMAL(18,2),
    "expDate" TIMESTAMP(3),
    "discount" DECIMAL(9,4),
    "vat" DECIMAL(9,4),
    "amount" DECIMAL(18,2) NOT NULL DEFAULT 0,

    CONSTRAINT "CustomerCreditNoteDetail_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DistributorCreditNote" (
    "id" TEXT NOT NULL,
    "shopId" TEXT NOT NULL,
    "creditNoteNumber" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "totalAmount" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "discountAmount" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "vatAmount" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "billAmount" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "balance" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "paid" BOOLEAN NOT NULL DEFAULT false,
    "noteDate" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "memo" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DistributorCreditNote_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DistributorCreditNoteDetail" (
    "id" TEXT NOT NULL,
    "shopId" TEXT NOT NULL,
    "noteId" TEXT NOT NULL,
    "itemName" TEXT,
    "pack" TEXT,
    "qty" DECIMAL(18,3) NOT NULL DEFAULT 0,
    "totalUnits" INTEGER,
    "batch" TEXT,
    "mrp" DECIMAL(18,2),
    "expDate" TIMESTAMP(3),
    "rate" DECIMAL(18,2),
    "discount" DECIMAL(9,4),
    "vat" DECIMAL(9,4),
    "amount" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "free" INTEGER,

    CONSTRAINT "DistributorCreditNoteDetail_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CustomerItemControl" (
    "id" TEXT NOT NULL,
    "shopId" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "itemName" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CustomerItemControl_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DistributorItemControl" (
    "id" TEXT NOT NULL,
    "shopId" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "itemName" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DistributorItemControl_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ExpenseCode" (
    "id" TEXT NOT NULL,
    "shopId" TEXT NOT NULL,
    "expense" TEXT NOT NULL,
    "description" TEXT,
    "rate" DECIMAL(18,2),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ExpenseCode_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ExpenseLog" (
    "id" TEXT NOT NULL,
    "shopId" TEXT NOT NULL,
    "expense" TEXT NOT NULL,
    "description" TEXT,
    "entryDate" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "discount" DECIMAL(9,4),
    "markup" DECIMAL(9,4),
    "rate" DECIMAL(18,2),
    "qty" DECIMAL(18,3),
    "amount" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ExpenseLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Filter" (
    "id" TEXT NOT NULL,
    "shopId" TEXT NOT NULL,
    "screenCode" TEXT NOT NULL,
    "screen" TEXT,
    "filterTypeId" TEXT,
    "showByEntity" BOOLEAN NOT NULL DEFAULT false,
    "showByDate" BOOLEAN NOT NULL DEFAULT false,
    "toEntity" TEXT,
    "fromEntity" TEXT,
    "status" BOOLEAN NOT NULL DEFAULT true,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Filter_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FilterType" (
    "id" TEXT NOT NULL,
    "shopId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT,
    "fromDate" TEXT,
    "toDate" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "FilterType_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GlobalSetting" (
    "id" TEXT NOT NULL,
    "shopId" TEXT NOT NULL,
    "paramName" TEXT NOT NULL,
    "paramValue" TEXT,
    "tabName" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "GlobalSetting_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CustomLabel" (
    "id" TEXT NOT NULL,
    "shopId" TEXT NOT NULL,
    "labelKey" TEXT NOT NULL,
    "labelValue" TEXT,

    CONSTRAINT "CustomLabel_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CustomList" (
    "id" TEXT NOT NULL,
    "shopId" TEXT NOT NULL,
    "listName" TEXT NOT NULL,
    "value" TEXT,

    CONSTRAINT "CustomList_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StoreReconciliation" (
    "id" TEXT NOT NULL,
    "shopId" TEXT NOT NULL,
    "isUp" BOOLEAN NOT NULL DEFAULT false,
    "itemName" TEXT,
    "qty" DECIMAL(18,3),
    "totalUnits" DECIMAL(18,3),
    "batch" TEXT,
    "mrp" DECIMAL(18,2),
    "expDate" TIMESTAMP(3),
    "rate" DECIMAL(18,2),
    "discount" DECIMAL(9,4),
    "vat" DECIMAL(9,4),
    "amount" DECIMAL(18,2),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StoreReconciliation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "QuickBill" (
    "id" TEXT NOT NULL,
    "shopId" TEXT NOT NULL,
    "billNumber" TEXT,
    "distributorName" TEXT,
    "address" TEXT,
    "phone" TEXT,
    "email" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "QuickBill_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "QuickInvoice" (
    "id" TEXT NOT NULL,
    "shopId" TEXT NOT NULL,
    "invoiceNumber" INTEGER,
    "customerName" TEXT,
    "address" TEXT,
    "phone" TEXT,
    "email" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "QuickInvoice_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "QuickCustomerNote" (
    "id" TEXT NOT NULL,
    "shopId" TEXT NOT NULL,
    "noteNumber" INTEGER,
    "customerName" TEXT,
    "address" TEXT,
    "phone" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "QuickCustomerNote_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "QuickDistributorNote" (
    "id" TEXT NOT NULL,
    "shopId" TEXT NOT NULL,
    "noteNumber" TEXT,
    "distributorName" TEXT,
    "address" TEXT,
    "phone" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "QuickDistributorNote_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AppVersion" (
    "id" TEXT NOT NULL,
    "name" TEXT,
    "version" TEXT,
    "year" TEXT,
    "key" TEXT,

    CONSTRAINT "AppVersion_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_loginName_key" ON "User"("loginName");

-- CreateIndex
CREATE INDEX "User_shopId_idx" ON "User"("shopId");

-- CreateIndex
CREATE UNIQUE INDEX "ShopSettings_shopId_key" ON "ShopSettings"("shopId");

-- CreateIndex
CREATE INDEX "Group_shopId_idx" ON "Group"("shopId");

-- CreateIndex
CREATE UNIQUE INDEX "Group_shopId_domain_name_key" ON "Group"("shopId", "domain", "name");

-- CreateIndex
CREATE INDEX "GroupDetail_shopId_idx" ON "GroupDetail"("shopId");

-- CreateIndex
CREATE INDEX "GroupDetail_groupId_idx" ON "GroupDetail"("groupId");

-- CreateIndex
CREATE INDEX "GroupDetail_entityId_idx" ON "GroupDetail"("entityId");

-- CreateIndex
CREATE INDEX "Item_shopId_idx" ON "Item"("shopId");

-- CreateIndex
CREATE INDEX "Item_groupId_idx" ON "Item"("groupId");

-- CreateIndex
CREATE UNIQUE INDEX "Item_shopId_name_key" ON "Item"("shopId", "name");

-- CreateIndex
CREATE INDEX "ItemStock_shopId_idx" ON "ItemStock"("shopId");

-- CreateIndex
CREATE INDEX "ItemStock_itemId_idx" ON "ItemStock"("itemId");

-- CreateIndex
CREATE INDEX "ItemPriceTax_shopId_idx" ON "ItemPriceTax"("shopId");

-- CreateIndex
CREATE INDEX "ItemPriceTax_itemId_idx" ON "ItemPriceTax"("itemId");

-- CreateIndex
CREATE INDEX "Account_shopId_idx" ON "Account"("shopId");

-- CreateIndex
CREATE INDEX "Account_groupId_idx" ON "Account"("groupId");

-- CreateIndex
CREATE UNIQUE INDEX "Account_shopId_code_key" ON "Account"("shopId", "code");

-- CreateIndex
CREATE INDEX "Address_shopId_idx" ON "Address"("shopId");

-- CreateIndex
CREATE INDEX "Address_entityId_idx" ON "Address"("entityId");

-- CreateIndex
CREATE INDEX "ContactCommunication_shopId_idx" ON "ContactCommunication"("shopId");

-- CreateIndex
CREATE INDEX "Invoice_shopId_idx" ON "Invoice"("shopId");

-- CreateIndex
CREATE INDEX "Invoice_accountId_idx" ON "Invoice"("accountId");

-- CreateIndex
CREATE UNIQUE INDEX "Invoice_shopId_invoiceNumber_key" ON "Invoice"("shopId", "invoiceNumber");

-- CreateIndex
CREATE INDEX "InvoiceDetail_shopId_idx" ON "InvoiceDetail"("shopId");

-- CreateIndex
CREATE INDEX "InvoiceDetail_invoiceId_idx" ON "InvoiceDetail"("invoiceId");

-- CreateIndex
CREATE INDEX "Bill_shopId_idx" ON "Bill"("shopId");

-- CreateIndex
CREATE INDEX "Bill_accountId_idx" ON "Bill"("accountId");

-- CreateIndex
CREATE UNIQUE INDEX "Bill_shopId_billNumber_key" ON "Bill"("shopId", "billNumber");

-- CreateIndex
CREATE INDEX "BillDetail_shopId_idx" ON "BillDetail"("shopId");

-- CreateIndex
CREATE INDEX "BillDetail_billId_idx" ON "BillDetail"("billId");

-- CreateIndex
CREATE INDEX "Payment_shopId_idx" ON "Payment"("shopId");

-- CreateIndex
CREATE INDEX "Payment_payeeId_idx" ON "Payment"("payeeId");

-- CreateIndex
CREATE INDEX "PaymentDetail_shopId_idx" ON "PaymentDetail"("shopId");

-- CreateIndex
CREATE INDEX "PaymentDetail_paymentId_idx" ON "PaymentDetail"("paymentId");

-- CreateIndex
CREATE INDEX "BillPayment_shopId_idx" ON "BillPayment"("shopId");

-- CreateIndex
CREATE INDEX "BillPayment_payeeId_idx" ON "BillPayment"("payeeId");

-- CreateIndex
CREATE INDEX "BillPaymentDetail_shopId_idx" ON "BillPaymentDetail"("shopId");

-- CreateIndex
CREATE INDEX "BillPaymentDetail_billPaymentId_idx" ON "BillPaymentDetail"("billPaymentId");

-- CreateIndex
CREATE INDEX "CustomerCreditNote_shopId_idx" ON "CustomerCreditNote"("shopId");

-- CreateIndex
CREATE INDEX "CustomerCreditNote_accountId_idx" ON "CustomerCreditNote"("accountId");

-- CreateIndex
CREATE UNIQUE INDEX "CustomerCreditNote_shopId_creditNoteNumber_key" ON "CustomerCreditNote"("shopId", "creditNoteNumber");

-- CreateIndex
CREATE INDEX "CustomerCreditNoteDetail_shopId_idx" ON "CustomerCreditNoteDetail"("shopId");

-- CreateIndex
CREATE INDEX "CustomerCreditNoteDetail_noteId_idx" ON "CustomerCreditNoteDetail"("noteId");

-- CreateIndex
CREATE INDEX "DistributorCreditNote_shopId_idx" ON "DistributorCreditNote"("shopId");

-- CreateIndex
CREATE INDEX "DistributorCreditNote_accountId_idx" ON "DistributorCreditNote"("accountId");

-- CreateIndex
CREATE UNIQUE INDEX "DistributorCreditNote_shopId_creditNoteNumber_key" ON "DistributorCreditNote"("shopId", "creditNoteNumber");

-- CreateIndex
CREATE INDEX "DistributorCreditNoteDetail_shopId_idx" ON "DistributorCreditNoteDetail"("shopId");

-- CreateIndex
CREATE INDEX "DistributorCreditNoteDetail_noteId_idx" ON "DistributorCreditNoteDetail"("noteId");

-- CreateIndex
CREATE INDEX "CustomerItemControl_shopId_idx" ON "CustomerItemControl"("shopId");

-- CreateIndex
CREATE INDEX "CustomerItemControl_accountId_idx" ON "CustomerItemControl"("accountId");

-- CreateIndex
CREATE INDEX "DistributorItemControl_shopId_idx" ON "DistributorItemControl"("shopId");

-- CreateIndex
CREATE INDEX "DistributorItemControl_accountId_idx" ON "DistributorItemControl"("accountId");

-- CreateIndex
CREATE INDEX "ExpenseCode_shopId_idx" ON "ExpenseCode"("shopId");

-- CreateIndex
CREATE UNIQUE INDEX "ExpenseCode_shopId_expense_key" ON "ExpenseCode"("shopId", "expense");

-- CreateIndex
CREATE INDEX "ExpenseLog_shopId_idx" ON "ExpenseLog"("shopId");

-- CreateIndex
CREATE INDEX "Filter_shopId_idx" ON "Filter"("shopId");

-- CreateIndex
CREATE INDEX "FilterType_shopId_idx" ON "FilterType"("shopId");

-- CreateIndex
CREATE UNIQUE INDEX "FilterType_shopId_code_key" ON "FilterType"("shopId", "code");

-- CreateIndex
CREATE INDEX "GlobalSetting_shopId_idx" ON "GlobalSetting"("shopId");

-- CreateIndex
CREATE UNIQUE INDEX "GlobalSetting_shopId_paramName_key" ON "GlobalSetting"("shopId", "paramName");

-- CreateIndex
CREATE INDEX "CustomLabel_shopId_idx" ON "CustomLabel"("shopId");

-- CreateIndex
CREATE UNIQUE INDEX "CustomLabel_shopId_labelKey_key" ON "CustomLabel"("shopId", "labelKey");

-- CreateIndex
CREATE INDEX "CustomList_shopId_idx" ON "CustomList"("shopId");

-- CreateIndex
CREATE INDEX "StoreReconciliation_shopId_idx" ON "StoreReconciliation"("shopId");

-- CreateIndex
CREATE INDEX "QuickBill_shopId_idx" ON "QuickBill"("shopId");

-- CreateIndex
CREATE INDEX "QuickInvoice_shopId_idx" ON "QuickInvoice"("shopId");

-- CreateIndex
CREATE INDEX "QuickCustomerNote_shopId_idx" ON "QuickCustomerNote"("shopId");

-- CreateIndex
CREATE INDEX "QuickDistributorNote_shopId_idx" ON "QuickDistributorNote"("shopId");

-- AddForeignKey
ALTER TABLE "User" ADD CONSTRAINT "User_shopId_fkey" FOREIGN KEY ("shopId") REFERENCES "Shop"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ShopSettings" ADD CONSTRAINT "ShopSettings_shopId_fkey" FOREIGN KEY ("shopId") REFERENCES "Shop"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Group" ADD CONSTRAINT "Group_shopId_fkey" FOREIGN KEY ("shopId") REFERENCES "Shop"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GroupDetail" ADD CONSTRAINT "GroupDetail_shopId_fkey" FOREIGN KEY ("shopId") REFERENCES "Shop"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GroupDetail" ADD CONSTRAINT "GroupDetail_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "Group"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Item" ADD CONSTRAINT "Item_shopId_fkey" FOREIGN KEY ("shopId") REFERENCES "Shop"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Item" ADD CONSTRAINT "Item_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "Group"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ItemStock" ADD CONSTRAINT "ItemStock_shopId_fkey" FOREIGN KEY ("shopId") REFERENCES "Shop"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ItemStock" ADD CONSTRAINT "ItemStock_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "Item"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ItemPriceTax" ADD CONSTRAINT "ItemPriceTax_shopId_fkey" FOREIGN KEY ("shopId") REFERENCES "Shop"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ItemPriceTax" ADD CONSTRAINT "ItemPriceTax_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "Item"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Account" ADD CONSTRAINT "Account_shopId_fkey" FOREIGN KEY ("shopId") REFERENCES "Shop"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Account" ADD CONSTRAINT "Account_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "Group"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Address" ADD CONSTRAINT "Address_shopId_fkey" FOREIGN KEY ("shopId") REFERENCES "Shop"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ContactCommunication" ADD CONSTRAINT "ContactCommunication_shopId_fkey" FOREIGN KEY ("shopId") REFERENCES "Shop"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Invoice" ADD CONSTRAINT "Invoice_shopId_fkey" FOREIGN KEY ("shopId") REFERENCES "Shop"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Invoice" ADD CONSTRAINT "Invoice_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "Account"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InvoiceDetail" ADD CONSTRAINT "InvoiceDetail_shopId_fkey" FOREIGN KEY ("shopId") REFERENCES "Shop"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InvoiceDetail" ADD CONSTRAINT "InvoiceDetail_invoiceId_fkey" FOREIGN KEY ("invoiceId") REFERENCES "Invoice"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Bill" ADD CONSTRAINT "Bill_shopId_fkey" FOREIGN KEY ("shopId") REFERENCES "Shop"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Bill" ADD CONSTRAINT "Bill_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "Account"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BillDetail" ADD CONSTRAINT "BillDetail_shopId_fkey" FOREIGN KEY ("shopId") REFERENCES "Shop"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BillDetail" ADD CONSTRAINT "BillDetail_billId_fkey" FOREIGN KEY ("billId") REFERENCES "Bill"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_shopId_fkey" FOREIGN KEY ("shopId") REFERENCES "Shop"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_payeeId_fkey" FOREIGN KEY ("payeeId") REFERENCES "Account"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PaymentDetail" ADD CONSTRAINT "PaymentDetail_shopId_fkey" FOREIGN KEY ("shopId") REFERENCES "Shop"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PaymentDetail" ADD CONSTRAINT "PaymentDetail_paymentId_fkey" FOREIGN KEY ("paymentId") REFERENCES "Payment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PaymentDetail" ADD CONSTRAINT "PaymentDetail_invoiceId_fkey" FOREIGN KEY ("invoiceId") REFERENCES "Invoice"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BillPayment" ADD CONSTRAINT "BillPayment_shopId_fkey" FOREIGN KEY ("shopId") REFERENCES "Shop"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BillPayment" ADD CONSTRAINT "BillPayment_payeeId_fkey" FOREIGN KEY ("payeeId") REFERENCES "Account"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BillPaymentDetail" ADD CONSTRAINT "BillPaymentDetail_shopId_fkey" FOREIGN KEY ("shopId") REFERENCES "Shop"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BillPaymentDetail" ADD CONSTRAINT "BillPaymentDetail_billPaymentId_fkey" FOREIGN KEY ("billPaymentId") REFERENCES "BillPayment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BillPaymentDetail" ADD CONSTRAINT "BillPaymentDetail_billId_fkey" FOREIGN KEY ("billId") REFERENCES "Bill"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CustomerCreditNote" ADD CONSTRAINT "CustomerCreditNote_shopId_fkey" FOREIGN KEY ("shopId") REFERENCES "Shop"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CustomerCreditNote" ADD CONSTRAINT "CustomerCreditNote_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "Account"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CustomerCreditNoteDetail" ADD CONSTRAINT "CustomerCreditNoteDetail_shopId_fkey" FOREIGN KEY ("shopId") REFERENCES "Shop"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CustomerCreditNoteDetail" ADD CONSTRAINT "CustomerCreditNoteDetail_noteId_fkey" FOREIGN KEY ("noteId") REFERENCES "CustomerCreditNote"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DistributorCreditNote" ADD CONSTRAINT "DistributorCreditNote_shopId_fkey" FOREIGN KEY ("shopId") REFERENCES "Shop"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DistributorCreditNote" ADD CONSTRAINT "DistributorCreditNote_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "Account"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DistributorCreditNoteDetail" ADD CONSTRAINT "DistributorCreditNoteDetail_shopId_fkey" FOREIGN KEY ("shopId") REFERENCES "Shop"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DistributorCreditNoteDetail" ADD CONSTRAINT "DistributorCreditNoteDetail_noteId_fkey" FOREIGN KEY ("noteId") REFERENCES "DistributorCreditNote"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CustomerItemControl" ADD CONSTRAINT "CustomerItemControl_shopId_fkey" FOREIGN KEY ("shopId") REFERENCES "Shop"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CustomerItemControl" ADD CONSTRAINT "CustomerItemControl_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "Account"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DistributorItemControl" ADD CONSTRAINT "DistributorItemControl_shopId_fkey" FOREIGN KEY ("shopId") REFERENCES "Shop"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DistributorItemControl" ADD CONSTRAINT "DistributorItemControl_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "Account"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExpenseCode" ADD CONSTRAINT "ExpenseCode_shopId_fkey" FOREIGN KEY ("shopId") REFERENCES "Shop"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExpenseLog" ADD CONSTRAINT "ExpenseLog_shopId_fkey" FOREIGN KEY ("shopId") REFERENCES "Shop"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Filter" ADD CONSTRAINT "Filter_shopId_fkey" FOREIGN KEY ("shopId") REFERENCES "Shop"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FilterType" ADD CONSTRAINT "FilterType_shopId_fkey" FOREIGN KEY ("shopId") REFERENCES "Shop"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GlobalSetting" ADD CONSTRAINT "GlobalSetting_shopId_fkey" FOREIGN KEY ("shopId") REFERENCES "Shop"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CustomLabel" ADD CONSTRAINT "CustomLabel_shopId_fkey" FOREIGN KEY ("shopId") REFERENCES "Shop"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CustomList" ADD CONSTRAINT "CustomList_shopId_fkey" FOREIGN KEY ("shopId") REFERENCES "Shop"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StoreReconciliation" ADD CONSTRAINT "StoreReconciliation_shopId_fkey" FOREIGN KEY ("shopId") REFERENCES "Shop"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QuickBill" ADD CONSTRAINT "QuickBill_shopId_fkey" FOREIGN KEY ("shopId") REFERENCES "Shop"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QuickInvoice" ADD CONSTRAINT "QuickInvoice_shopId_fkey" FOREIGN KEY ("shopId") REFERENCES "Shop"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QuickCustomerNote" ADD CONSTRAINT "QuickCustomerNote_shopId_fkey" FOREIGN KEY ("shopId") REFERENCES "Shop"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QuickDistributorNote" ADD CONSTRAINT "QuickDistributorNote_shopId_fkey" FOREIGN KEY ("shopId") REFERENCES "Shop"("id") ON DELETE CASCADE ON UPDATE CASCADE;
