import {
  BadGatewayException,
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { CatalogApiService } from '../catalog-api/catalog-api.service';
import { BranchesService } from '../branches/branches.service';
import {
  CatalogApiUnexpectedResponseError,
  CatalogApiUnavailableError,
  CatalogProductAlreadyExistsError,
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
import {
  CatalogRegistrationOptionsModel,
  CatalogRegistrationReferenceModel,
  CatalogUploadedImageModel,
} from '../catalog-api/model/catalog-registration.model';
import { RegisterProductDto } from './dto/register-product.dto';
import { CatalogApiValidationError } from '../catalog-api/error/catalog-api-validation.error';
import { ProductRegistrationResponseDto } from './dto/product-registration-response.dto';

@Injectable()
export class ProductBranchesService {
  private readonly logger = new Logger(ProductBranchesService.name);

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
      if (error instanceof CatalogProductNotFoundError) {
        return { status: 'NOT_REGISTERED_IN_CATALOG' };
      }
      this.translateCatalogProductError(error);
    }
  }

  async searchRegistrationBrands(
    query: string,
  ): Promise<CatalogRegistrationReferenceModel[]> {
    try {
      return await this.catalogApiService.searchBrands(query);
    } catch (error: unknown) {
      this.translateCatalogError(error);
    }
  }

  async createRegistrationBrand(
    name: string,
  ): Promise<CatalogRegistrationReferenceModel> {
    try {
      return await this.catalogApiService.createOrResolveBrand(name.trim());
    } catch (error: unknown) {
      this.translateCatalogError(error);
    }
  }

  async getRegistrationOptions(): Promise<CatalogRegistrationOptionsModel> {
    try {
      return await this.catalogApiService.getRegistrationOptions();
    } catch (error: unknown) {
      this.translateCatalogError(error);
    }
  }

  async registerProduct(
    branchId: number,
    dto: RegisterProductDto,
    image?: CatalogUploadedImageModel,
  ): Promise<ProductRegistrationResponseDto> {
    const logContext = {
      registrationId: dto.registrationId,
      ean: dto.ean,
      branchId,
    };
    this.logger.log({ event: 'product-registration-started', ...logContext });
    const branch = await this.branchesService.findOne(branchId);
    if (!branch.active) {
      throw new NotFoundException('La sucursal indicada no está disponible.');
    }
    if ((dto.quantity === undefined) !== (dto.unitAbbreviation === undefined)) {
      throw new BadRequestException(
        'Cantidad y unidad deben indicarse juntas.',
      );
    }

    try {
      let product;
      let catalogProductCreated = false;
      try {
        product = await this.catalogApiService.findProductByEan(dto.ean);
        this.logger.log({
          event: 'product-registration-catalog-found',
          ...logContext,
        });
      } catch (error: unknown) {
        if (!(error instanceof CatalogProductNotFoundError)) throw error;
        try {
          product = await this.catalogApiService.createProduct({
            registrationId: dto.registrationId,
            ean: dto.ean,
            name: dto.name.trim(),
            description: dto.description?.trim(),
            brandId: dto.brandId,
            brandName: dto.brandName?.trim(),
            categoryId: dto.categoryId,
            categoryName: dto.categoryName?.trim(),
            quantity: dto.quantity?.toString(),
            unitAbbreviation: dto.unitAbbreviation,
            image,
          });
          catalogProductCreated = true;
          this.logger.log({
            event: 'product-registration-catalog-created',
            ...logContext,
          });
        } catch (createError: unknown) {
          if (!(createError instanceof CatalogProductAlreadyExistsError)) {
            throw createError;
          }
          product = await this.catalogApiService.findProductByEan(dto.ean);
          this.logger.log({
            event: 'product-registration-catalog-race-recovered',
            ...logContext,
          });
        }
      }

      const existing =
        await this.productBranchRepository.findRegisteredByEanAndBranch(
          dto.ean,
          branchId,
        );
      if (existing) {
        this.logger.log({
          event: 'product-registration-already-completed',
          ...logContext,
        });
        return {
          registrationId: dto.registrationId,
          status: 'ALREADY_COMPLETED',
          product: ProductWithPriceMapper.toResponse(product, existing),
        };
      }

      try {
        const created =
          await this.productBranchRepository.createWithInitialPrice({
            ean: dto.ean,
            branchId,
            price: dto.price,
          });
        const status = catalogProductCreated ? 'CREATED' : 'RESUMED';
        this.logger.log({
          event: 'product-registration-completed',
          status,
          ...logContext,
        });
        return {
          registrationId: dto.registrationId,
          status,
          product: ProductWithPriceMapper.toResponse(product, created),
        };
      } catch (error: unknown) {
        if (!(error instanceof RepositoryUniqueConstraintError)) throw error;
        const racedProductBranch =
          await this.productBranchRepository.findRegisteredByEanAndBranch(
            dto.ean,
            branchId,
          );
        if (!racedProductBranch) throw error;
        this.logger.log({
          event: 'product-registration-local-race-recovered',
          ...logContext,
        });
        return {
          registrationId: dto.registrationId,
          status: 'ALREADY_COMPLETED',
          product: ProductWithPriceMapper.toResponse(
            product,
            racedProductBranch,
          ),
        };
      }
    } catch (error: unknown) {
      this.logger.error({
        event: 'product-registration-failed',
        error: error instanceof Error ? error.message : 'unknown',
        ...logContext,
      });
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

      const created = await this.productBranchRepository.createWithInitialPrice(
        {
          ean,
          branchId,
          price: dto.price,
        },
      );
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
    if (error instanceof CatalogApiValidationError) {
      throw new BadRequestException(error.publicMessage);
    }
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
