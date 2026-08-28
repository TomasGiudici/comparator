import { ConflictException, NotFoundException } from '@nestjs/common';
import { validate } from 'class-validator';
import { CatalogProductNotFoundError } from '../catalog-api/error/catalog-api.errors';
import { RepositoryUniqueConstraintError } from '../common/errors/repository.errors';
import { CreateInitialProductPriceDto } from './dto/create-initial-product-price.dto';
import { ProductBranchesService } from './product-branches.service';
import type { IProductBranchRepository } from './repository/product-branch.repository.interface';

describe('ProductBranchesService scanner flow', () => {
  const repository = {
    findRegisteredByEanAndBranch: jest.fn(),
    createWithInitialPrice: jest.fn(),
  } as unknown as IProductBranchRepository;
  const catalogProduct = {
    id: 1,
    ean: '7791234567890',
    name: 'Producto',
    description: null,
    brand: { id: 2, name: 'Marca' },
    category: null,
    quantity: 500,
    unitAbbreviation: 'g',
    imageUrl: null,
  };
  const catalogApiService = { findProductByEan: jest.fn() };
  const branchesService = { findOne: jest.fn() };
  const service = new ProductBranchesService(
    repository,
    catalogApiService as never,
    {} as never,
    branchesService as never,
  );

  beforeEach(() => {
    jest.clearAllMocks();
    catalogApiService.findProductByEan.mockResolvedValue(catalogProduct);
    branchesService.findOne.mockResolvedValue({ active: true });
  });

  it('returns AVAILABLE when the product is registered, including a null price', async () => {
    repository.findRegisteredByEanAndBranch = jest.fn().mockResolvedValue({
      productBranchId: 10n,
      ean: catalogProduct.ean,
      branchId: 3,
      price: null,
      priceUpdatedAt: null,
    });
    const result = await service.scanLookup(3, catalogProduct.ean);
    expect(result.status).toBe('AVAILABLE');
    if (result.status === 'AVAILABLE') expect(result.product.price).toBeNull();
  });

  it('returns NOT_REGISTERED_IN_BRANCH without exposing the EAN', async () => {
    repository.findRegisteredByEanAndBranch = jest.fn().mockResolvedValue(null);
    const result = await service.scanLookup(3, catalogProduct.ean);
    expect(result).toEqual({
      status: 'NOT_REGISTERED_IN_BRANCH',
      product: expect.objectContaining({ id: 1, name: 'Producto' }),
    });
    expect(result.product).not.toHaveProperty('ean');
  });

  it('returns 404 semantics when Catalog does not contain the product', async () => {
    catalogApiService.findProductByEan.mockRejectedValue(
      new CatalogProductNotFoundError(),
    );
    await expect(service.scanLookup(3, catalogProduct.ean)).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('creates the branch product and initial price and returns the combined product', async () => {
    repository.findRegisteredByEanAndBranch = jest.fn().mockResolvedValue(null);
    repository.createWithInitialPrice = jest.fn().mockResolvedValue({
      productBranchId: 12n,
      ean: catalogProduct.ean,
      branchId: 3,
      price: '2499.99',
      priceUpdatedAt: new Date('2026-08-28T12:00:00.000Z'),
    });
    const result = await service.createWithInitialPrice(3, catalogProduct.ean, {
      price: '2499.99',
    });
    expect(repository.createWithInitialPrice).toHaveBeenCalledWith({
      ean: catalogProduct.ean,
      branchId: 3,
      price: '2499.99',
    });
    expect(result).toEqual(expect.objectContaining({ productBranchId: '12', price: '2499.99' }));
  });

  it('rejects an already registered branch product', async () => {
    repository.findRegisteredByEanAndBranch = jest.fn().mockResolvedValue({});
    await expect(
      service.createWithInitialPrice(3, catalogProduct.ean, { price: '10' }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('translates a concurrent unique constraint failure to conflict', async () => {
    repository.findRegisteredByEanAndBranch = jest.fn().mockResolvedValue(null);
    repository.createWithInitialPrice = jest
      .fn()
      .mockRejectedValue(new RepositoryUniqueConstraintError());
    await expect(
      service.createWithInitialPrice(3, catalogProduct.ean, { price: '10' }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('validates invalid initial prices', async () => {
    const dto = new CreateInitialProductPriceDto();
    dto.price = '10.999';
    expect(await validate(dto)).not.toHaveLength(0);
    dto.price = '0';
    expect(await validate(dto)).not.toHaveLength(0);
  });
});
