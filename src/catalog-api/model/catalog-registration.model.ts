import { CatalogProductModel } from './catalog-product.model';

export interface CatalogRegistrationReferenceModel {
  id: number;
  name: string;
}

export interface CatalogUnitModel extends CatalogRegistrationReferenceModel {
  abbreviation: string;
}

export interface CatalogRegistrationOptionsModel {
  categories: CatalogRegistrationReferenceModel[];
  units: CatalogUnitModel[];
}

export interface CreateCatalogProductData {
  registrationId: string;
  ean: string;
  name: string;
  description?: string;
  brandId?: number;
  brandName?: string;
  categoryId?: number;
  categoryName?: string;
  quantity?: string;
  unitAbbreviation?: string;
  image?: CatalogUploadedImageModel;
}

export interface CatalogUploadedImageModel {
  originalname: string;
  mimetype: string;
  buffer: Buffer;
  size: number;
}

export type CreatedCatalogProductModel = CatalogProductModel;
