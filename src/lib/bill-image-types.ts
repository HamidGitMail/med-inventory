export type BillImageInput = {
  mimeType: string;
  /** Raw bytes, NOT base64. */
  bytes: Uint8Array;
};

export type ExtractedBillLine = {
  itemName: string;
  barcode: string;
  pack: string;
  qty: string;
  batch: string;
  mrp: string;
  expDate: string;
  rate: string;
  discount: string;
  vat: string;
  free: string;
  hsnCode: string;
};

export type ExtractedBill = {
  billNumber: string;
  billDate: string;
  distributor: string;
  client: string;
  lines: ExtractedBillLine[];
};

export type BillImageResult = ExtractedBill & {
  /** Matched distributor account id, when one was found in the shop. */
  accountId: string;
  warnings: string[];
  provider: string;
};
