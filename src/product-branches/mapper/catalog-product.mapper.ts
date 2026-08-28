import { CatalogProductModel } from '../../catalog-api/model/catalog-product.model';
import { CatalogProductResponseDto } from '../dto/catalog-product-response.dto';

export class CatalogProductMapper {
  static toResponse(product: CatalogProductModel): CatalogProductResponseDto {
    return {
      id: product.id,
      name: product.name,
      description: product.description,
      brand: product.brand
        ? { id: product.brand.id, name: product.brand.name }
        : null,
      category: product.category
        ? { id: product.category.id, name: product.category.name }
        : null,
      quantity: product.quantity,
      unitAbbreviation: product.unitAbbreviation,
      imageUrl: product.imageUrl,
    };
  }
}
