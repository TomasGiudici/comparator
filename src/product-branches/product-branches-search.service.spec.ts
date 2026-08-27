import { ProductBranchesService } from './product-branches.service';
import type { IProductBranchRepository } from './repository/product-branch.repository.interface';

describe('ProductBranchesService search', () => {
  const findManyByEansAndBranch = jest.fn();
  const repository = {
    findActiveEansByBranch: jest.fn(),
    findManyByEansAndBranch,
  } as unknown as IProductBranchRepository;
  const catalogApiService = {
    searchProductsByCandidateEans: jest.fn(),
  };
  const branchesService = {
    findOne: jest.fn().mockResolvedValue({ active: true }),
  };
  const service = new ProductBranchesService(
    repository,
    catalogApiService as never,
    {} as never,
    branchesService as never,
  );

  beforeEach(() => jest.clearAllMocks());

  it('does not call Catalog when the branch has no active products', async () => {
    repository.findActiveEansByBranch = jest.fn().mockResolvedValue([]);

    const result = await service.searchProductsByBranch(3, {
      query: 'alfajor',
      page: 1,
      limit: 20,
    });

    expect(
      catalogApiService.searchProductsByCandidateEans,
    ).not.toHaveBeenCalled();
    expect(result.data).toEqual([]);
    expect(result.meta.total).toBe(0);
  });

  it('uses one Catalog request and one price batch while preserving order', async () => {
    repository.findActiveEansByBranch = jest
      .fn()
      .mockResolvedValue(['7791234567890', '7791234567891']);
    catalogApiService.searchProductsByCandidateEans.mockResolvedValue({
      data: [
        { ean: '7791234567891', name: 'B', brand: null, imageUrl: null },
        { ean: '7791234567890', name: 'A', brand: 'Marca', imageUrl: null },
      ],
      meta: {
        page: 1,
        limit: 20,
        total: 2,
        totalPages: 1,
        hasNextPage: false,
        hasPreviousPage: false,
      },
    });
    findManyByEansAndBranch.mockResolvedValue([
      {
        productBranchId: 10n,
        ean: '7791234567890',
        branchId: 3,
        price: '12.50',
        priceUpdatedAt: null,
      },
      {
        productBranchId: 11n,
        ean: '7791234567891',
        branchId: 3,
        price: null,
        priceUpdatedAt: null,
      },
    ]);

    const result = await service.searchProductsByBranch(3, {
      query: 'alfajor',
      page: 1,
      limit: 20,
    });

    expect(
      catalogApiService.searchProductsByCandidateEans,
    ).toHaveBeenCalledTimes(1);
    expect(findManyByEansAndBranch).toHaveBeenCalledTimes(1);
    expect(result.data.map((item) => item.productBranchId)).toEqual([
      '11',
      '10',
    ]);
    expect(result.data.map((item) => item.price)).toEqual([null, '12.50']);
  });
});
