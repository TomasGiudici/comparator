import { CatalogProductModel } from '../../catalog-api/model/catalog-product.model';
import { multiplyMoney, sumMoney } from '../../common/utils/money.util';
import { ProductBranchPriceEntity } from '../../product-branches/entity/product-branch-price.entity';
import { CartItemResponseDto } from '../dto/cart-item-response.dto';
import { CartResponseDto } from '../dto/cart-response.dto';
import { CartWithItemsEntity } from '../entity/cart-with-items.entity';

export class CartMapper {
  static toResponse(
    cart: CartWithItemsEntity,
    productBranches: ProductBranchPriceEntity[],
    catalogProducts: CatalogProductModel[],
  ): CartResponseDto {
    const productBranchMap = new Map(
      productBranches.map((productBranch) => [
        productBranch.productBranchId.toString(),
        productBranch,
      ]),
    );

    const catalogProductMap = new Map(
      catalogProducts.map((product) => [product.ean, product]),
    );

    const items = cart.items
      .map((item) => {
        const productBranch = productBranchMap.get(
          item.productBranchId.toString(),
        );

        if (!productBranch) {
          return null;
        }

        const catalogProduct = catalogProductMap.get(productBranch.ean);

        const unitPrice = productBranch.price;

        const subtotal =
          unitPrice === null ? null : multiplyMoney(unitPrice, item.quantity);

        const response = new CartItemResponseDto();

        response.id = item.id.toString();

        response.productBranchId = item.productBranchId.toString();

        response.ean = productBranch.ean;

        response.name = catalogProduct?.name ?? productBranch.ean;

        response.brand = catalogProduct?.brand?.name ?? null;

        response.imageUrl = catalogProduct?.imageUrl ?? null;

        response.quantity = item.quantity;

        response.unitPrice = unitPrice;

        response.subtotal = subtotal;

        return response;
      })
      .filter((item): item is CartItemResponseDto => item !== null);

    const subtotals = items.map((item) => item.subtotal);

    const total = subtotals.some((subtotal) => subtotal === null)
      ? null
      : sumMoney(
          subtotals.filter((subtotal): subtotal is string => subtotal !== null),
        );

    const response = new CartResponseDto();

    response.id = cart.id;

    response.branchId = cart.branchId;

    response.expiresAt = cart.expiresAt.toISOString();

    response.createdAt = cart.createdAt.toISOString();

    response.updatedAt = cart.updatedAt.toISOString();

    response.items = items;

    response.total = total;

    return response;
  }
}
