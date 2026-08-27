import { CartWithItemsEntity } from '../entity/cart-with-items.entity';

export const CART_REPOSITORY = 'cartRepository';

export interface CreateCartData {
  userId: string;
  branchId: number;
  expiresAt: Date;
}

export type ReplaceCartData = CreateCartData;

export interface ICartRepository {
  findByUserId(userId: string): Promise<CartWithItemsEntity | null>;

  create(data: CreateCartData): Promise<CartWithItemsEntity>;

  replaceForUser(data: ReplaceCartData): Promise<CartWithItemsEntity>;

  deleteById(id: string): Promise<boolean>;

  addItem(
    cartId: string,
    productBranchId: bigint,
    quantity: number,
  ): Promise<CartWithItemsEntity>;

  updateItemQuantity(
    cartId: string,
    itemId: bigint,
    quantity: number,
  ): Promise<CartWithItemsEntity | null>;

  removeItem(
    cartId: string,
    itemId: bigint,
  ): Promise<CartWithItemsEntity | null>;

  clearItems(cartId: string): Promise<CartWithItemsEntity | null>;
}
