import { Injectable } from '@nestjs/common';
import { cart_items, carts } from '../../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { CartWithItemsEntity } from '../entity/cart-with-items.entity';
import {
  CreateCartData,
  ICartRepository,
  ReplaceCartData,
} from './cart.repository.interface';

type CartRecordWithItems = carts & {
  cart_items: cart_items[];
};

@Injectable()
export class PrismaCartRepository implements ICartRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findByUserId(userId: string): Promise<CartWithItemsEntity | null> {
    const record = await this.prisma.carts.findUnique({
      where: {
        user_id: userId,
      },
      include: {
        cart_items: {
          orderBy: {
            id: 'asc',
          },
        },
      },
    });

    return record ? this.toEntity(record) : null;
  }

  async create(data: CreateCartData): Promise<CartWithItemsEntity> {
    const record = await this.prisma.carts.create({
      data: {
        user_id: data.userId,
        branch_id: data.branchId,
        expires_at: data.expiresAt,
      },
      include: {
        cart_items: {
          orderBy: {
            id: 'asc',
          },
        },
      },
    });

    return this.toEntity(record);
  }

  async replaceForUser(data: ReplaceCartData): Promise<CartWithItemsEntity> {
    return this.prisma.$transaction(async (transaction) => {
      await transaction.carts.deleteMany({
        where: {
          user_id: data.userId,
        },
      });

      const record = await transaction.carts.create({
        data: {
          user_id: data.userId,
          branch_id: data.branchId,
          expires_at: data.expiresAt,
        },
        include: {
          cart_items: {
            orderBy: {
              id: 'asc',
            },
          },
        },
      });

      return this.toEntity(record);
    });
  }

  async deleteById(id: string): Promise<boolean> {
    const result = await this.prisma.carts.deleteMany({
      where: {
        id,
      },
    });

    return result.count > 0;
  }

  async addItem(
    cartId: string,
    productBranchId: bigint,
    quantity: number,
  ): Promise<CartWithItemsEntity> {
    return this.prisma.$transaction(async (transaction) => {
      await transaction.cart_items.upsert({
        where: {
          cart_id_product_branch_id: {
            cart_id: cartId,
            product_branch_id: productBranchId,
          },
        },
        create: {
          cart_id: cartId,
          product_branch_id: productBranchId,
          quantity,
        },
        update: {
          quantity: {
            increment: quantity,
          },
          updated_at: new Date(),
        },
      });

      const cart = await transaction.carts.findUniqueOrThrow({
        where: {
          id: cartId,
        },
        include: {
          cart_items: {
            orderBy: {
              id: 'asc',
            },
          },
        },
      });

      return this.toEntity(cart);
    });
  }

  async updateItemQuantity(
    cartId: string,
    itemId: bigint,
    quantity: number,
  ): Promise<CartWithItemsEntity | null> {
    return this.prisma.$transaction(async (transaction) => {
      const updateResult = await transaction.cart_items.updateMany({
        where: {
          id: itemId,
          cart_id: cartId,
        },
        data: {
          quantity,
          updated_at: new Date(),
        },
      });

      if (updateResult.count === 0) {
        return null;
      }

      const cart = await transaction.carts.findUnique({
        where: {
          id: cartId,
        },
        include: {
          cart_items: {
            orderBy: {
              id: 'asc',
            },
          },
        },
      });

      return cart ? this.toEntity(cart) : null;
    });
  }

  async removeItem(
    cartId: string,
    itemId: bigint,
  ): Promise<CartWithItemsEntity | null> {
    return this.prisma.$transaction(async (transaction) => {
      const deleteResult = await transaction.cart_items.deleteMany({
        where: {
          id: itemId,
          cart_id: cartId,
        },
      });

      if (deleteResult.count === 0) {
        return null;
      }

      const cart = await transaction.carts.findUnique({
        where: {
          id: cartId,
        },
        include: {
          cart_items: {
            orderBy: {
              id: 'asc',
            },
          },
        },
      });

      return cart ? this.toEntity(cart) : null;
    });
  }

  async clearItems(cartId: string): Promise<CartWithItemsEntity | null> {
    return this.prisma.$transaction(async (transaction) => {
      const cartExists = await transaction.carts.findUnique({
        where: {
          id: cartId,
        },
        select: {
          id: true,
        },
      });

      if (!cartExists) {
        return null;
      }

      await transaction.cart_items.deleteMany({
        where: {
          cart_id: cartId,
        },
      });

      const cart = await transaction.carts.findUnique({
        where: {
          id: cartId,
        },
        include: {
          cart_items: {
            orderBy: {
              id: 'asc',
            },
          },
        },
      });

      return cart ? this.toEntity(cart) : null;
    });
  }

  private toEntity(record: CartRecordWithItems): CartWithItemsEntity {
    return {
      id: record.id,
      userId: record.user_id,
      branchId: record.branch_id,
      expiresAt: record.expires_at,
      createdAt: record.created_at,
      updatedAt: record.updated_at,
      items: record.cart_items.map((item) => ({
        id: item.id,
        cartId: item.cart_id,
        productBranchId: item.product_branch_id,
        quantity: item.quantity,
        createdAt: item.created_at,
        updatedAt: item.updated_at,
      })),
    };
  }
}
