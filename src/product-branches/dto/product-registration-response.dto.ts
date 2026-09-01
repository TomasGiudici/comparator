import { ProductWithPriceResponseDto } from './product-with-price-response.dto';

export type ProductRegistrationStatus =
  'CREATED' | 'RESUMED' | 'ALREADY_COMPLETED';

export class ProductRegistrationResponseDto {
  registrationId!: string;
  status!: ProductRegistrationStatus;
  product!: ProductWithPriceResponseDto;
}
