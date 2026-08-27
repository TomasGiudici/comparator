export interface CatalogProductSummaryModel {
  ean: string;
  name: string | null;
  brand: string | null;
  imageUrl: string | null;
}

export interface CatalogProductSearchMetaModel {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
}

export interface CatalogProductSearchResultModel {
  data: CatalogProductSummaryModel[];
  meta: CatalogProductSearchMetaModel;
}
