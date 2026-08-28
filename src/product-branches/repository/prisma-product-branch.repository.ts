import { Injectable } from '@nestjs/common';
import { Prisma, product_branches } from '../../../generated/prisma/client';
import {
  RepositoryForeignKeyConstraintError,
  RepositoryUniqueConstraintError,
} from '../../common/errors/repository.errors';
import { PrismaService } from '../../prisma/prisma.service';
import { ProductBranchEntity } from '../entity/product-branch.entity';
import { ProductBranchPriceEntity } from '../entity/product-branch-price.entity';
import {
  CreateProductBranchData,
  CreateProductBranchWithInitialPriceData,
  IProductBranchRepository,
  UpdateProductBranchData,
} from './product-branch.repository.interface';

@Injectable()
export class PrismaProductBranchRepository implements IProductBranchRepository {
  constructor(private readonly prisma: PrismaService) {}

  async create(data: CreateProductBranchData): Promise<ProductBranchEntity> {
    try {
      return this.toEntity(
        await this.prisma.product_branches.create({
          data: {
            ean: data.ean,
            branch_id: data.branchId,
            active: data.active,
          },
        }),
      );
    } catch (error: unknown) {
      throw this.translateError(error);
    }
  }

  async createWithInitialPrice(
    data: CreateProductBranchWithInitialPriceData,
  ): Promise<ProductBranchPriceEntity> {
    try {
      return await this.prisma.$transaction(async (transaction) => {
        const productBranch = await transaction.product_branches.create({
          data: {
            ean: data.ean,
            branch_id: data.branchId,
          },
        });
        const price = await transaction.price_history.create({
          data: {
            product_branch_id: productBranch.id,
            price: new Prisma.Decimal(data.price),
          },
        });

        return {
          productBranchId: productBranch.id,
          ean: productBranch.ean,
          branchId: productBranch.branch_id,
          price: price.price.toFixed(2),
          priceUpdatedAt: price.created_at,
        };
      });
    } catch (error: unknown) {
      throw this.translateError(error);
    }
  }

  async findAll(): Promise<ProductBranchEntity[]> {
    return (
      await this.prisma.product_branches.findMany({ orderBy: { id: 'asc' } })
    ).map((record) => this.toEntity(record));
  }

  async findById(id: bigint): Promise<ProductBranchEntity | null> {
    const record = await this.prisma.product_branches.findUnique({
      where: { id },
    });
    return record ? this.toEntity(record) : null;
  }

  async update(
    id: bigint,
    data: UpdateProductBranchData,
  ): Promise<ProductBranchEntity | null> {
    try {
      return this.toEntity(
        await this.prisma.product_branches.update({
          where: { id },
          data: { ...this.toPersistence(data), updated_at: new Date() },
        }),
      );
    } catch (error: unknown) {
      if (this.hasCode(error, 'P2025')) return null;
      throw this.translateError(error);
    }
  }

  async delete(id: bigint): Promise<boolean> {
    try {
      await this.prisma.product_branches.delete({ where: { id } });
      return true;
    } catch (error: unknown) {
      if (this.hasCode(error, 'P2025')) return false;
      throw this.translateError(error);
    }
  }

  private toPersistence(
    data: CreateProductBranchData | UpdateProductBranchData,
  ): { ean?: string; branch_id?: number; active?: boolean } {
    return { ean: data.ean, branch_id: data.branchId, active: data.active };
  }

  private toEntity(record: product_branches): ProductBranchEntity {
    return {
      id: record.id,
      ean: record.ean,
      branchId: record.branch_id,
      active: record.active,
      createdAt: record.created_at,
      updatedAt: record.updated_at,
    };
  }

  private translateError(error: unknown): unknown {
    if (this.hasCode(error, 'P2002'))
      return new RepositoryUniqueConstraintError();
    if (this.hasCode(error, 'P2003'))
      return new RepositoryForeignKeyConstraintError();
    return error;
  }

  private hasCode(error: unknown, code: string): boolean {
    return (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === code
    );
  }

  async findByEanAndBranch(
    ean: string,
    branchId: number,
  ): Promise<ProductBranchPriceEntity | null> {
    const model = await this.prisma.product_branches.findFirst({
      where: {
        ean,
        branch_id: branchId,
        active: true,
        branches: {
          is: {
            active: true,
          },
        },
      },
      include: {
        price_history: {
          orderBy: {
            created_at: 'desc',
          },
          take: 1,
        },
      },
    });

    if (!model) {
      return null;
    }

    const latestPrice = model.price_history[0] ?? null;

    return {
      productBranchId: model.id,
      ean: model.ean,
      branchId: model.branch_id,
      price: latestPrice?.price.toString() ?? null,
      priceUpdatedAt: latestPrice?.created_at ?? null,
    };
  }

  async findRegisteredByEanAndBranch(
    ean: string,
    branchId: number,
  ): Promise<ProductBranchPriceEntity | null> {
    const model = await this.prisma.product_branches.findUnique({
      where: { ean_branch_id: { ean, branch_id: branchId } },
      include: {
        price_history: { orderBy: { created_at: 'desc' }, take: 1 },
      },
    });
    if (!model) return null;
    const latestPrice = model.price_history[0] ?? null;
    return {
      productBranchId: model.id,
      ean: model.ean,
      branchId: model.branch_id,
      price: latestPrice?.price.toString() ?? null,
      priceUpdatedAt: latestPrice?.created_at ?? null,
    };
  }

  async findActiveEansByBranch(branchId: number): Promise<string[]> {
    const records = await this.prisma.product_branches.findMany({
      where: {
        branch_id: branchId,
        active: true,
        branches: { is: { active: true } },
      },
      select: { ean: true },
    });

    return records.map((record) => record.ean);
  }

  async findManyByEansAndBranch(
    eans: string[],
    branchId: number,
  ): Promise<ProductBranchPriceEntity[]> {
    if (eans.length === 0) return [];

    const records = await this.prisma.product_branches.findMany({
      where: {
        ean: { in: eans },
        branch_id: branchId,
        active: true,
        branches: { is: { active: true } },
      },
      include: {
        price_history: {
          orderBy: { created_at: 'desc' },
          take: 1,
        },
      },
    });

    return records.map((record) => {
      const latestPrice = record.price_history[0] ?? null;
      return {
        productBranchId: record.id,
        ean: record.ean,
        branchId: record.branch_id,
        price: latestPrice?.price.toString() ?? null,
        priceUpdatedAt: latestPrice?.created_at ?? null,
      };
    });
  }

  async findByIdWithPrice(
    id: bigint,
  ): Promise<ProductBranchPriceEntity | null> {
    const model = await this.prisma.product_branches.findFirst({
      where: {
        id,
        active: true,
        branches: {
          is: {
            active: true,
          },
        },
      },
      include: {
        price_history: {
          orderBy: {
            created_at: 'desc',
          },
          take: 1,
        },
      },
    });

    if (!model) {
      return null;
    }

    const latestPrice = model.price_history[0] ?? null;

    return {
      productBranchId: model.id,
      ean: model.ean,
      branchId: model.branch_id,
      price: latestPrice?.price.toString() ?? null,
      priceUpdatedAt: latestPrice?.created_at ?? null,
    };
  }

  async findManyByIdsWithPrice(
    ids: bigint[],
  ): Promise<ProductBranchPriceEntity[]> {
    if (ids.length === 0) {
      return [];
    }

    const models = await this.prisma.product_branches.findMany({
      where: {
        id: {
          in: ids,
        },
        active: true,
        branches: {
          is: {
            active: true,
          },
        },
      },
      include: {
        price_history: {
          orderBy: {
            created_at: 'desc',
          },
          take: 1,
        },
      },
    });

    return models.map((model) => {
      const latestPrice = model.price_history[0] ?? null;

      return {
        productBranchId: model.id,
        ean: model.ean,
        branchId: model.branch_id,
        price: latestPrice?.price.toString() ?? null,
        priceUpdatedAt: latestPrice?.created_at ?? null,
      };
    });
  }
}
