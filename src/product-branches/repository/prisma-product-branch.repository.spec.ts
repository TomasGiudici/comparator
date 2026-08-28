jest.mock('../../../generated/prisma/client', () => ({
  PrismaClient: class PrismaClient {},
  Prisma: {
    Decimal: class Decimal {
      constructor(public readonly value: string) {}
    },
    PrismaClientKnownRequestError: class PrismaClientKnownRequestError extends Error {},
  },
}));

import type { PrismaService } from '../../prisma/prisma.service';
import { PrismaProductBranchRepository } from './prisma-product-branch.repository';

describe('PrismaProductBranchRepository createWithInitialPrice', () => {
  it('creates product_branches and price_history in the same transaction', async () => {
    const transaction = {
      product_branches: {
        create: jest.fn().mockResolvedValue({
          id: 20n,
          ean: '7791234567890',
          branch_id: 4,
        }),
      },
      price_history: {
        create: jest.fn().mockResolvedValue({
          price: { toFixed: () => '25.50' },
          created_at: new Date('2026-08-28T12:00:00.000Z'),
        }),
      },
    };
    const prisma = {
      $transaction: jest.fn((operation: (client: typeof transaction) => unknown) =>
        operation(transaction),
      ),
    } as unknown as PrismaService;
    const repository = new PrismaProductBranchRepository(prisma);

    const result = await repository.createWithInitialPrice({
      ean: '7791234567890',
      branchId: 4,
      price: '25.50',
    });

    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(transaction.product_branches.create).toHaveBeenCalledTimes(1);
    expect(transaction.price_history.create).toHaveBeenCalledWith({
      data: { product_branch_id: 20n, price: expect.anything() },
    });
    expect(result.price).toBe('25.50');
  });

  it('propagates a price creation failure from the transaction', async () => {
    const failure = new Error('price insert failed');
    const transaction = {
      product_branches: {
        create: jest.fn().mockResolvedValue({
          id: 20n,
          ean: '7791234567890',
          branch_id: 4,
        }),
      },
      price_history: { create: jest.fn().mockRejectedValue(failure) },
    };
    const prisma = {
      $transaction: jest.fn((operation: (client: typeof transaction) => unknown) =>
        operation(transaction),
      ),
    } as unknown as PrismaService;
    const repository = new PrismaProductBranchRepository(prisma);

    await expect(
      repository.createWithInitialPrice({
        ean: '7791234567890',
        branchId: 4,
        price: '25.50',
      }),
    ).rejects.toBe(failure);
    expect(transaction.product_branches.create).toHaveBeenCalledTimes(1);
    expect(transaction.price_history.create).toHaveBeenCalledTimes(1);
  });
});
