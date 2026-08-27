export class BranchProductSearchItemResponseDto {
  productBranchId!: string;
  ean!: string;
  name!: string | null;
  brand!: string | null;
  imageUrl!: string | null;
  price!: string | null;
}

export class BranchProductSearchMetaResponseDto {
  page!: number;
  limit!: number;
  total!: number;
  totalPages!: number;
  hasNextPage!: boolean;
  hasPreviousPage!: boolean;
}

export class BranchProductSearchResponseDto {
  data!: BranchProductSearchItemResponseDto[];
  meta!: BranchProductSearchMetaResponseDto;
}
