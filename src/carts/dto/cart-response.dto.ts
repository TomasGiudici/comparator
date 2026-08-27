import { CartItemResponseDto } from './cart-item-response.dto';

export class CartResponseDto {
  id!: string;

  branchId!: number;

  expiresAt!: string;

  createdAt!: string;

  updatedAt!: string;

  items!: CartItemResponseDto[];

  total!: string | null;
}
