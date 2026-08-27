export interface ProductBranchPriceEntity {
  productBranchId: bigint;
  ean: string;
  branchId: number;
  price: string | null;
  priceUpdatedAt: Date | null;
}
