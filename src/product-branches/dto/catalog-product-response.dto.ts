export class CatalogProductReferenceResponseDto {
  id!: number;
  name!: string;
}

export class CatalogProductResponseDto {
  id!: number;
  name!: string;
  description!: string | null;
  brand!: CatalogProductReferenceResponseDto | null;
  category!: CatalogProductReferenceResponseDto | null;
  quantity!: number | null;
  unitAbbreviation!: string | null;
  imageUrl!: string | null;
}
