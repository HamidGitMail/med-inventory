-- Razorpay audit tables (ported from HCS webapp)

CREATE TABLE "RazorpayOrder" (
    "id"            TEXT NOT NULL PRIMARY KEY,
    "orderId"       TEXT NOT NULL,
    "entity"        TEXT NOT NULL DEFAULT 'order',
    "amount"        INTEGER NOT NULL,
    "amountPaid"    INTEGER NOT NULL DEFAULT 0,
    "amountDue"     INTEGER NOT NULL DEFAULT 0,
    "currency"      TEXT NOT NULL DEFAULT 'INR',
    "receipt"       TEXT,
    "status"        TEXT NOT NULL,
    "attempts"      INTEGER NOT NULL DEFAULT 0,
    "customerEmail" TEXT,
    "customerName"  TEXT,
    "customerPhone" TEXT,
    "createdAt"     TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX "RazorpayOrder_orderId_key" ON "RazorpayOrder"("orderId");

CREATE TABLE "RazorpayPayment" (
    "id"               TEXT NOT NULL PRIMARY KEY,
    "razorpayPaymentId" TEXT NOT NULL,
    "entity"           TEXT NOT NULL DEFAULT 'payment',
    "amount"           INTEGER NOT NULL,
    "currency"         TEXT NOT NULL DEFAULT 'INR',
    "status"           TEXT NOT NULL,
    "orderId"          TEXT NOT NULL,
    "invoiceId"        TEXT,
    "international"    BOOLEAN NOT NULL DEFAULT false,
    "method"           TEXT NOT NULL,
    "amountRefunded"   INTEGER NOT NULL DEFAULT 0,
    "refundStatus"     TEXT,
    "captured"         BOOLEAN NOT NULL DEFAULT false,
    "description"      TEXT,
    "cardId"           TEXT,
    "email"            TEXT,
    "contact"          TEXT,
    "notes"            TEXT,
    "fee"              INTEGER,
    "tax"              INTEGER,
    "errorCode"        TEXT,
    "errorDescription" TEXT,
    "errorSource"      TEXT,
    "errorStep"        TEXT,
    "errorReason"      TEXT,
    "reward"           INTEGER,
    "baseAmount"       INTEGER NOT NULL DEFAULT 0,
    "bank"             TEXT,
    "wallet"           TEXT,
    "vpa"              TEXT,
    "createdAt"        TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX "RazorpayPayment_razorpayPaymentId_key" ON "RazorpayPayment"("razorpayPaymentId");

CREATE TABLE "RazorpayRefund" (
    "id"        TEXT NOT NULL PRIMARY KEY,
    "refundId"  TEXT NOT NULL,
    "entity"    TEXT NOT NULL DEFAULT 'refund',
    "amount"    INTEGER NOT NULL,
    "currency"  TEXT NOT NULL DEFAULT 'INR',
    "status"    TEXT NOT NULL,
    "paymentId" TEXT NOT NULL,
    "notes"     TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX "RazorpayRefund_refundId_key" ON "RazorpayRefund"("refundId");

CREATE TABLE "RazorpayWebhook" (
    "id"        TEXT NOT NULL PRIMARY KEY,
    "entity"    TEXT NOT NULL,
    "accountId" TEXT,
    "event"     TEXT NOT NULL,
    "payload"   TEXT,
    "contains"  TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Add subscription ID to Subscription table for yearly auto-pay tracking
ALTER TABLE "Subscription" ADD COLUMN "razorpaySubscriptionId" TEXT;
