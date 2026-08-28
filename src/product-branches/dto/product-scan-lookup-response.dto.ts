import { CatalogProductResponseDto } from './catalog-product-response.dto';
import { ProductWithPriceResponseDto } from './product-with-price-response.dto';

export class AvailableProductScanResponseDto {
  status!: 'AVAILABLE';
  product!: ProductWithPriceResponseDto;
}

export class NotRegisteredProductScanResponseDto {
  status!: 'NOT_REGISTERED_IN_BRANCH';
  product!: CatalogProductResponseDto;
}

export type ProductScanLookupResponseDto =
  | AvailableProductScanResponseDto
  | NotRegisteredProductScanResponseDto;
