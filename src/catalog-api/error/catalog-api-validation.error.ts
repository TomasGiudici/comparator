export class CatalogApiValidationError extends Error {
  constructor(public readonly publicMessage: string) {
    super('Catalog API rejected the request.');
    this.name = CatalogApiValidationError.name;
  }
}
