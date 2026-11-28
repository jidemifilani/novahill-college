-- CreateEnum
CREATE TYPE "PaymentProvider" AS ENUM ('PAYSTACK', 'FLUTTERWAVE', 'SIMULATOR');

-- AlterTable
ALTER TABLE "payments" ADD COLUMN     "provider" "PaymentProvider";
