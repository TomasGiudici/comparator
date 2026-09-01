import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
  ParseIntPipe,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { SupabaseAuthGuard } from '../auth/guard/supabase-auth.guard';
import { ParseBigIntPipe } from '../common/pipes/parse-bigint.pipe';
import { PriceHistoryResponseDto } from '../price-history/dto/price-history-response.dto';
import { CreateProductBranchDto } from './dto/create-product-branch.dto';
import { FindProductByBranchAndEanParamsDto } from './dto/find-product-by-branch-and-ean-params.dto';
import { ProductBranchResponseDto } from './dto/product-branch-response.dto';
import { ProductWithPriceResponseDto } from './dto/product-with-price-response.dto';
import { UpdateProductBranchDto } from './dto/update-product-branch.dto';
import { UpdateProductPriceDto } from './dto/update-product-price.dto';
import { ProductBranchesService } from './product-branches.service';
import { FindPriceHistoryQueryDto } from '../price-history/dto/find-price-history-query.dto';
import { PaginatedPriceHistoryResponseDto } from '../price-history/dto/paginated-price-history-response.dto';
import { SearchProductsByBranchQueryDto } from './dto/search-products-by-branch-query.dto';
import { BranchProductSearchResponseDto } from './dto/branch-product-search-response.dto';
import { ProductScanLookupResponseDto } from './dto/product-scan-lookup-response.dto';
import { CreateInitialProductPriceDto } from './dto/create-initial-product-price.dto';
import { SearchRegistrationBrandsQueryDto } from './dto/search-registration-brands-query.dto';
import { CreateRegistrationBrandDto } from './dto/create-registration-brand.dto';
import { RegisterProductDto } from './dto/register-product.dto';
import {
  CatalogRegistrationOptionsModel,
  CatalogRegistrationReferenceModel,
} from '../catalog-api/model/catalog-registration.model';
import type { CatalogUploadedImageModel } from '../catalog-api/model/catalog-registration.model';
import { ProductRegistrationResponseDto } from './dto/product-registration-response.dto';

@Controller('products')
export class ProductBranchesController {
  constructor(private readonly service: ProductBranchesService) {}

  @Post()
  create(
    @Body() dto: CreateProductBranchDto,
  ): Promise<ProductBranchResponseDto> {
    return this.service.create(dto);
  }

  @Get()
  findAll(): Promise<ProductBranchResponseDto[]> {
    return this.service.findAll();
  }

  @Get('branch/:branchId/search')
  searchProductsByBranch(
    @Param('branchId', ParseIntPipe) branchId: number,
    @Query() query: SearchProductsByBranchQueryDto,
  ): Promise<BranchProductSearchResponseDto> {
    return this.service.searchProductsByBranch(branchId, query);
  }

  @Get('branch/:branchId/ean/:ean')
  findByBranchAndEan(
    @Param() params: FindProductByBranchAndEanParamsDto,
  ): Promise<ProductWithPriceResponseDto> {
    return this.service.findProductByBranchAndEan(params.branchId, params.ean);
  }

  @Get('branch/:branchId/ean/:ean/scan')
  scanLookup(
    @Param() params: FindProductByBranchAndEanParamsDto,
  ): Promise<ProductScanLookupResponseDto> {
    return this.service.scanLookup(params.branchId, params.ean);
  }

  @Get('registration/brands/search')
  @UseGuards(SupabaseAuthGuard)
  searchRegistrationBrands(
    @Query() query: SearchRegistrationBrandsQueryDto,
  ): Promise<CatalogRegistrationReferenceModel[]> {
    return this.service.searchRegistrationBrands(query.query);
  }

  @Post('registration/brands')
  @UseGuards(SupabaseAuthGuard)
  createRegistrationBrand(
    @Body() dto: CreateRegistrationBrandDto,
  ): Promise<CatalogRegistrationReferenceModel> {
    return this.service.createRegistrationBrand(dto.name);
  }

  @Get('registration/options')
  @UseGuards(SupabaseAuthGuard)
  getRegistrationOptions(): Promise<CatalogRegistrationOptionsModel> {
    return this.service.getRegistrationOptions();
  }

  @Post('branch/:branchId/register')
  @UseGuards(SupabaseAuthGuard)
  @UseInterceptors(
    FileInterceptor('image', {
      limits: { fileSize: 2 * 1024 * 1024 },
    }),
  )
  registerProduct(
    @Param('branchId', ParseIntPipe) branchId: number,
    @Body() dto: RegisterProductDto,
    @UploadedFile() image?: CatalogUploadedImageModel,
  ): Promise<ProductRegistrationResponseDto> {
    return this.service.registerProduct(branchId, dto, image);
  }

  @Post('branch/:branchId/ean/:ean/initial-price')
  createWithInitialPrice(
    @Param() params: FindProductByBranchAndEanParamsDto,
    @Body() dto: CreateInitialProductPriceDto,
  ): Promise<ProductWithPriceResponseDto> {
    return this.service.createWithInitialPrice(
      params.branchId,
      params.ean,
      dto,
    );
  }

  @Get('branch/:branchId/ean/:ean/price-history')
  findPriceHistory(
    @Param() params: FindProductByBranchAndEanParamsDto,
    @Query() query: FindPriceHistoryQueryDto,
  ): Promise<PaginatedPriceHistoryResponseDto> {
    return this.service.findPriceHistoryByBranchAndEan(
      params.branchId,
      params.ean,
      query,
    );
  }

  @Patch('branch/:branchId/ean/:ean/price')
  updatePrice(
    @Param() params: FindProductByBranchAndEanParamsDto,
    @Body() dto: UpdateProductPriceDto,
  ): Promise<PriceHistoryResponseDto> {
    return this.service.updateProductPrice(params.branchId, params.ean, dto);
  }

  @Get(':id')
  findOne(
    @Param('id', ParseBigIntPipe) id: bigint,
  ): Promise<ProductBranchResponseDto> {
    return this.service.findOne(id);
  }

  @Patch(':id')
  update(
    @Param('id', ParseBigIntPipe) id: bigint,
    @Body() dto: UpdateProductBranchDto,
  ): Promise<ProductBranchResponseDto> {
    return this.service.update(id, dto);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@Param('id', ParseBigIntPipe) id: bigint): Promise<void> {
    return this.service.remove(id);
  }
}
