export class CartItemResponseDto {
  id!: string;

  productBranchId!: string;

  ean!: string;

  name!: string;

  brand!: string | null;

  imageUrl!: string | null;

  quantity!: number;

  unitPrice!: string | null;

  subtotal!: string | null;
}
