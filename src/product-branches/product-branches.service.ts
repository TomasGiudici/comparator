import {
  BadGatewayException,
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { CatalogApiService } from '../catalog-api/catalog-api.service';
import { BranchesService } from '../branches/branches.service';
import {
  CatalogApiUnexpectedResponseError,
  CatalogApiUnavailableError,
  CatalogProductNotFoundError,
} from '../catalog-api/error/catalog-api.errors';
import {
  RepositoryForeignKeyConstraintError,
  RepositoryUniqueConstraintError,
} from '../common/errors/repository.errors';
import { PriceHistoryResponseDto } from '../price-history/dto/price-history-response.dto';
import { PriceHistoryService } from '../price-history/price-history.service';
import { CreateProductBranchDto } from './dto/create-product-branch.dto';
import { ProductBranchResponseDto } from './dto/product-branch-response.dto';
import { ProductWithPriceResponseDto } from './dto/product-with-price-response.dto';
import { UpdateProductBranchDto } from './dto/update-product-branch.dto';
import { UpdateProductPriceDto } from './dto/update-product-price.dto';
import { ProductBranchMapper } from './mapper/product-branch.mapper';
import { ProductWithPriceMapper } from './mapper/product-with-price.mapper';
import { PRODUCT_BRANCH_REPOSITORY } from './repository/product-branch.repository.interface';
import type { IProductBranchRepository } from './repository/product-branch.repository.interface';
import { FindPriceHistoryQueryDto } from '../price-history/dto/find-price-history-query.dto';
import { PaginatedPriceHistoryResponseDto } from '../price-history/dto/paginated-price-history-response.dto';
import { SearchProductsByBranchQueryDto } from './dto/search-products-by-branch-query.dto';
import { BranchProductSearchResponseDto } from './dto/branch-product-search-response.dto';
import { BranchProductSearchMapper } from './mapper/branch-product-search.mapper';
import { ProductScanLookupResponseDto } from './dto/product-scan-lookup-response.dto';
import { CatalogProductMapper } from './mapper/catalog-product.mapper';
import { CreateInitialProductPriceDto } from './dto/create-initial-product-price.dto';

@Injectable()
export class ProductBranchesService {
  constructor(
    @Inject(PRODUCT_BRANCH_REPOSITORY)
    private readonly productBranchRepository: IProductBranchRepository,

    private readonly catalogApiService: CatalogApiService,

    private readonly priceHistoryService: PriceHistoryService,

    private readonly branchesService: BranchesService,
  ) {}

  async create(dto: CreateProductBranchDto): Promise<ProductBranchResponseDto> {
    try {
      return ProductBranchMapper.toResponse(
        await this.productBranchRepository.create(dto),
      );
    } catch (error: unknown) {
      this.translateWriteError(error);
    }
  }

  async findAll(): Promise<ProductBranchResponseDto[]> {
    return (await this.productBranchRepository.findAll()).map((entity) =>
      ProductBranchMapper.toResponse(entity),
    );
  }

  async findOne(id: bigint): Promise<ProductBranchResponseDto> {
    const entity = await this.productBranchRepository.findById(id);

    if (!entity) {
      throw new NotFoundException('Producto por sucursal no encontrado.');
    }

    return ProductBranchMapper.toResponse(entity);
  }

  async update(
    id: bigint,
    dto: UpdateProductBranchDto,
  ): Promise<ProductBranchResponseDto> {
    try {
      const entity = await this.productBranchRepository.update(id, dto);

      if (!entity) {
        throw new NotFoundException('Producto por sucursal no encontrado.');
      }

      return ProductBranchMapper.toResponse(entity);
    } catch (error: unknown) {
      this.translateWriteError(error);
    }
  }

  async remove(id: bigint): Promise<void> {
    try {
      if (!(await this.productBranchRepository.delete(id))) {
        throw new NotFoundException('Producto por sucursal no encontrado.');
      }
    } catch (error: unknown) {
      if (error instanceof RepositoryForeignKeyConstraintError) {
        throw new ConflictException(
          'No se puede eliminar el producto por sucursal porque tiene precios relacionados.',
        );
      }

      throw error;
    }
  }

  async findProductByBranchAndEan(
    branchId: number,
    ean: string,
  ): Promise<ProductWithPriceResponseDto> {
    try {
      const product = await this.catalogApiService.findProductByEan(ean);

      const productBranch =
        await this.productBranchRepository.findByEanAndBranch(ean, branchId);

      if (!productBranch) {
        throw new NotFoundException(
          'El producto no está disponible en la sucursal indicada.',
        );
      }

      return ProductWithPriceMapper.toResponse(product, productBranch);
    } catch (error: unknown) {
      if (error instanceof CatalogProductNotFoundError) {
        throw new NotFoundException('Producto no encontrado.');
      }

      if (error instanceof CatalogApiUnavailableError) {
        throw new ServiceUnavailableException(
          'La API de catálogo no está disponible.',
        );
      }

      if (error instanceof CatalogApiUnexpectedResponseError) {
        throw new BadGatewayException(
          'La API de catálogo devolvió una respuesta inesperada.',
        );
      }

      throw error;
    }
  }

  async scanLookup(
    branchId: number,
    ean: string,
  ): Promise<ProductScanLookupResponseDto> {
    try {
      const product = await this.catalogApiService.findProductByEan(ean);
      const branch = await this.branchesService.findOne(branchId);
      if (!branch.active) {
        throw new NotFoundException('La sucursal indicada no está disponible.');
      }
      const productBranch =
        await this.productBranchRepository.findRegisteredByEanAndBranch(
          ean,
          branchId,
        );

      if (!productBranch) {
        return {
          status: 'NOT_REGISTERED_IN_BRANCH',
          product: CatalogProductMapper.toResponse(product),
        };
      }

      return {
        status: 'AVAILABLE',
        product: ProductWithPriceMapper.toResponse(product, productBranch),
      };
    } catch (error: unknown) {
      this.translateCatalogProductError(error);
    }
  }

  async createWithInitialPrice(
    branchId: number,
    ean: string,
    dto: CreateInitialProductPriceDto,
  ): Promise<ProductWithPriceResponseDto> {
    try {
      const product = await this.catalogApiService.findProductByEan(ean);
      const branch = await this.branchesService.findOne(branchId);
      if (!branch.active) {
        throw new NotFoundException('La sucursal indicada no está disponible.');
      }
      const existing =
        await this.productBranchRepository.findRegisteredByEanAndBranch(
          ean,
          branchId,
        );
      if (existing) {
        throw new ConflictException(
          'Este producto ya fue registrado en la sucursal.',
        );
      }

      const created =
        await this.productBranchRepository.createWithInitialPrice({
          ean,
          branchId,
          price: dto.price,
        });
      return ProductWithPriceMapper.toResponse(product, created);
    } catch (error: unknown) {
      if (error instanceof RepositoryUniqueConstraintError) {
        throw new ConflictException(
          'Este producto ya fue registrado en la sucursal.',
        );
      }
      if (error instanceof RepositoryForeignKeyConstraintError) {
        throw new BadRequestException('La sucursal indicada no existe.');
      }
      this.translateCatalogProductError(error);
    }
  }

  async searchProductsByBranch(
    branchId: number,
    query: SearchProductsByBranchQueryDto,
  ): Promise<BranchProductSearchResponseDto> {
    const branch = await this.branchesService.findOne(branchId);

    if (!branch.active) {
      throw new NotFoundException('La sucursal indicada no estÃ¡ disponible.');
    }

    const activeEans =
      await this.productBranchRepository.findActiveEansByBranch(branchId);

    if (activeEans.length === 0) {
      return {
        data: [],
        meta: {
          page: query.page,
          limit: query.limit,
          total: 0,
          totalPages: 0,
          hasNextPage: false,
          hasPreviousPage: query.page > 1,
        },
      };
    }

    try {
      const catalogResult =
        await this.catalogApiService.searchProductsByCandidateEans(
          query.query,
          activeEans,
          query.page,
          query.limit,
        );
      const pageEans = catalogResult.data.map((product) => product.ean);
      const productBranches =
        await this.productBranchRepository.findManyByEansAndBranch(
          pageEans,
          branchId,
        );
      const branchProductByEan = new Map(
        productBranches.map((productBranch) => [
          productBranch.ean,
          productBranch,
        ]),
      );

      return {
        data: catalogResult.data.flatMap((product) => {
          const productBranch = branchProductByEan.get(product.ean);
          return productBranch
            ? [BranchProductSearchMapper.toResponse(product, productBranch)]
            : [];
        }),
        meta: catalogResult.meta,
      };
    } catch (error: unknown) {
      this.translateCatalogError(error);
    }
  }

  async updateProductPrice(
    branchId: number,
    ean: string,
    dto: UpdateProductPriceDto,
  ): Promise<PriceHistoryResponseDto> {
    const productBranch = await this.productBranchRepository.findByEanAndBranch(
      ean,
      branchId,
    );

    if (!productBranch) {
      throw new NotFoundException(
        'El producto no está disponible en la sucursal indicada.',
      );
    }

    return this.priceHistoryService.createForProductBranch(
      productBranch.productBranchId,
      dto.price,
    );
  }

  private translateWriteError(error: unknown): never {
    if (error instanceof RepositoryUniqueConstraintError) {
      throw new ConflictException(
        'El producto ya está registrado en esa sucursal.',
      );
    }

    if (error instanceof RepositoryForeignKeyConstraintError) {
      throw new BadRequestException('La sucursal indicada no existe.');
    }

    throw error;
  }

  private translateCatalogError(error: unknown): never {
    if (error instanceof CatalogApiUnavailableError) {
      throw new ServiceUnavailableException(
        'La API de catÃ¡logo no estÃ¡ disponible.',
      );
    }

    if (error instanceof CatalogApiUnexpectedResponseError) {
      throw new BadGatewayException(
        'La API de catÃ¡logo devolviÃ³ una respuesta inesperada.',
      );
    }

    throw error;
  }

  private translateCatalogProductError(error: unknown): never {
    if (error instanceof CatalogProductNotFoundError) {
      throw new NotFoundException('Producto no encontrado.');
    }
    this.translateCatalogError(error);
  }

  async findPriceHistoryByBranchAndEan(
    branchId: number,
    ean: string,
    query: FindPriceHistoryQueryDto,
  ): Promise<PaginatedPriceHistoryResponseDto> {
    const productBranch = await this.productBranchRepository.findByEanAndBranch(
      ean,
      branchId,
    );

    if (!productBranch) {
      throw new NotFoundException(
        'El producto no está disponible en la sucursal indicada.',
      );
    }

    return this.priceHistoryService.findByProductBranchId(
      productBranch.productBranchId,
      query,
    );
  }
}
