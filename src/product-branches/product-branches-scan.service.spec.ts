import { ConflictException } from '@nestjs/common';
import { validate } from 'class-validator';
import {
  CatalogProductAlreadyExistsError,
  CatalogProductNotFoundError,
} from '../catalog-api/error/catalog-api.errors';
import { RepositoryUniqueConstraintError } from '../common/errors/repository.errors';
import { CreateInitialProductPriceDto } from './dto/create-initial-product-price.dto';
import { RegisterProductDto } from './dto/register-product.dto';
import { ProductBranchesService } from './product-branches.service';
import type { IProductBranchRepository } from './repository/product-branch.repository.interface';

describe('ProductBranchesService scanner flow', () => {
  const registrationId = '6cda4fe8-cf32-4b86-99e7-34903ad116ac';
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
  const catalogApiService = {
    findProductByEan: jest.fn(),
    createProduct: jest.fn(),
    searchBrands: jest.fn(),
    createOrResolveBrand: jest.fn(),
    getRegistrationOptions: jest.fn(),
  };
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
    expect(result.status).toBe('NOT_REGISTERED_IN_BRANCH');
    if (result.status !== 'NOT_REGISTERED_IN_BRANCH') return;
    expect(result.product.id).toBe(1);
    expect(result.product.name).toBe('Producto');
    expect(result.product).not.toHaveProperty('ean');
  });

  it('returns NOT_REGISTERED_IN_CATALOG when Catalog does not contain the product', async () => {
    catalogApiService.findProductByEan.mockRejectedValue(
      new CatalogProductNotFoundError(),
    );
    await expect(service.scanLookup(3, catalogProduct.ean)).resolves.toEqual({
      status: 'NOT_REGISTERED_IN_CATALOG',
    });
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
    expect(result).toEqual(
      expect.objectContaining({ productBranchId: '12', price: '2499.99' }),
    );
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

  it('validates the EAN-13 check digit and registration identifier', async () => {
    const dto = new RegisterProductDto();
    dto.registrationId = registrationId;
    dto.ean = '7791234567890';
    dto.name = 'Producto';
    dto.price = '10.00';
    expect(await validate(dto)).not.toHaveLength(0);

    dto.ean = '7791234567898';
    expect(await validate(dto)).toHaveLength(0);
  });

  it('creates a missing global product and its local branch price', async () => {
    catalogApiService.findProductByEan.mockRejectedValueOnce(
      new CatalogProductNotFoundError(catalogProduct.ean),
    );
    catalogApiService.createProduct.mockResolvedValue({
      ...catalogProduct,
      id: 'product-id',
    });
    repository.findRegisteredByEanAndBranch = jest.fn().mockResolvedValue(null);
    repository.createWithInitialPrice = jest.fn().mockResolvedValue({
      productBranchId: 30n,
      ean: catalogProduct.ean,
      branchId: 3,
      price: '120.00',
      priceUpdatedAt: new Date('2026-08-28T12:00:00.000Z'),
    });
    const result = await service.registerProduct(3, {
      registrationId,
      ean: catalogProduct.ean,
      name: 'Producto',
      price: '120.00',
    });
    expect(catalogApiService.createProduct).toHaveBeenCalled();
    expect(repository.createWithInitialPrice).toHaveBeenCalled();
    expect(result.status).toBe('CREATED');
    expect(result.product.price).toBe('120.00');
  });

  it('resumes after the catalog product was created in an earlier attempt', async () => {
    repository.findRegisteredByEanAndBranch = jest.fn().mockResolvedValue(null);
    repository.createWithInitialPrice = jest.fn().mockResolvedValue({
      productBranchId: 32n,
      ean: catalogProduct.ean,
      branchId: 3,
      price: '120.00',
      priceUpdatedAt: new Date('2026-08-28T12:00:00.000Z'),
    });

    await expect(
      service.registerProduct(3, {
        registrationId,
        ean: catalogProduct.ean,
        name: 'Producto',
        price: '120.00',
      }),
    ).resolves.toEqual(expect.objectContaining({ status: 'RESUMED' }));
    expect(catalogApiService.createProduct).not.toHaveBeenCalled();
  });

  it('recovers when the global product wins a concurrent create race', async () => {
    catalogApiService.findProductByEan
      .mockRejectedValueOnce(
        new CatalogProductNotFoundError(catalogProduct.ean),
      )
      .mockResolvedValueOnce({ ...catalogProduct, id: 'winner-id' });
    catalogApiService.createProduct.mockRejectedValue(
      new CatalogProductAlreadyExistsError(catalogProduct.ean),
    );
    repository.findRegisteredByEanAndBranch = jest.fn().mockResolvedValue({
      productBranchId: 31n,
      ean: catalogProduct.ean,
      branchId: 3,
      price: '130.00',
      priceUpdatedAt: null,
    });
    const result = await service.registerProduct(3, {
      registrationId,
      ean: catalogProduct.ean,
      name: 'Producto',
      price: '125.00',
    });
    expect(result.status).toBe('ALREADY_COMPLETED');
    expect(result.product.price).toBe('130.00');
    expect(repository.createWithInitialPrice).not.toHaveBeenCalled();
  });

  it('does not hide a local failure after creating the global product', async () => {
    const localFailure = new Error('local failure');
    catalogApiService.findProductByEan.mockRejectedValueOnce(
      new CatalogProductNotFoundError(catalogProduct.ean),
    );
    catalogApiService.createProduct.mockResolvedValue({
      ...catalogProduct,
      id: 'created-id',
    });
    repository.findRegisteredByEanAndBranch = jest.fn().mockResolvedValue(null);
    repository.createWithInitialPrice = jest
      .fn()
      .mockRejectedValue(localFailure);
    await expect(
      service.registerProduct(3, {
        registrationId,
        ean: catalogProduct.ean,
        name: 'Producto',
        price: '120.00',
      }),
    ).rejects.toBe(localFailure);
  });
});
