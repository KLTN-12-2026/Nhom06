-- AlterTable
ALTER TABLE "inbound_receipts" ADD COLUMN     "deliverer_name" VARCHAR(120),
ADD COLUMN     "supplier_invoice_no" VARCHAR(50);
