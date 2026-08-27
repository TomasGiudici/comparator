import { CatalogProductSummaryModel } from '../../catalog-api/model/catalog-product-search.model';
import { BranchProductSearchItemResponseDto } from '../dto/branch-product-search-response.dto';
import { ProductBranchPriceEntity } from '../entity/product-branch-price.entity';

export class BranchProductSearchMapper {
  static toResponse(
    product: CatalogProductSummaryModel,
    productBranch: ProductBranchPriceEntity,
  ): BranchProductSearchItemResponseDto {
    return {
      productBranchId: productBranch.productBranchId.toString(),
      ean: product.ean,
      name: product.name,
      brand: product.brand,
      imageUrl: product.imageUrl,
      price: productBranch.price,
    };
  }
}
