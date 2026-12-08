import { SetMetadata } from "@nestjs/common";
export const BILLING_ACCESS = "subscription:billing-access";
export const BillingAccess = () => SetMetadata(BILLING_ACCESS, true);
