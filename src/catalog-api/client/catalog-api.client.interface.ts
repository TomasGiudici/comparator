import { CatalogProductModel } from '../model/catalog-product.model';
import { CatalogProductSearchResultModel } from '../model/catalog-product-search.model';

export const CATALOG_API_CLIENT = 'catalogApiClient';

export interface ICatalogApiClient {
  findProductByEan(ean: string): Promise<CatalogProductModel>;

  findProductsByEans(eans: string[]): Promise<CatalogProductModel[]>;

  searchProductsByCandidateEans(
    query: string,
    eans: string[],
    page: number,
    limit: number,
  ): Promise<CatalogProductSearchResultModel>;
}
