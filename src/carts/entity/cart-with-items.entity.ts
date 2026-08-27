import { CartEntity } from './cart.entity';
import { CartItemEntity } from './cart-item.entity';

export interface CartWithItemsEntity extends CartEntity {
  items: CartItemEntity[];
}
