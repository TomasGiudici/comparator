export interface CartItemEntity {
  id: bigint;
  cartId: string;
  productBranchId: bigint;
  quantity: number;
  createdAt: Date;
  updatedAt: Date;
}
