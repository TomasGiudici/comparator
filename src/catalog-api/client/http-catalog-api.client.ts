import { HttpService } from '@nestjs/axios';
import { Injectable } from '@nestjs/common';
import { isAxiosError } from 'axios';
import {
  CatalogProductAlreadyExistsError,
  CatalogApiUnexpectedResponseError,
  CatalogApiUnavailableError,
  CatalogProductNotFoundError,
} from '../error/catalog-api.errors';
import {
  CatalogRegistrationOptionsModel,
  CatalogRegistrationReferenceModel,
  CreateCatalogProductData,
} from '../model/catalog-registration.model';
import { CatalogProductModel } from '../model/catalog-product.model';
import { CatalogProductSearchResultModel } from '../model/catalog-product-search.model';
import { ICatalogApiClient } from './catalog-api.client.interface';
import { CatalogApiValidationError } from '../error/catalog-api-validation.error';

interface CatalogItemApiResponse {
  id: string;
  ean: string;
  name: string;
  description: string | null;
  brand: string | { id: number; name: string } | null;
  category: string | { id: number; name: string } | null;
  quantity: number | null;
  unitAbbreviation: string | null;
  imageUrl: string | null;
}

@Injectable()
export class HttpCatalogApiClient implements ICatalogApiClient {
  constructor(private readonly httpService: HttpService) {}

  async findProductByEan(ean: string): Promise<CatalogProductModel> {
    try {
      const response =
        await this.httpService.axiosRef.get<CatalogItemApiResponse>(
          `items/ean/${encodeURIComponent(ean)}`,
        );

      return this.toCatalogProduct(response.data);
    } catch (error: unknown) {
      if (!isAxiosError(error)) {
        throw error;
      }

      if (error.response?.status === 404) {
        throw new CatalogProductNotFoundError(ean);
      }

      this.translateError(error);
    }
  }

  async findProductsByEans(eans: string[]): Promise<CatalogProductModel[]> {
    if (eans.length === 0) {
      return [];
    }

    const uniqueEans = [...new Set(eans)];

    const results = await Promise.all(
      uniqueEans.map(async (ean) => {
        try {
          return await this.findProductByEan(ean);
        } catch (error: unknown) {
          if (error instanceof CatalogProductNotFoundError) {
            return null;
          }

          throw error;
        }
      }),
    );

    return results.filter(
      (product): product is CatalogProductModel => product !== null,
    );
  }

  async searchProductsByCandidateEans(
    query: string,
    eans: string[],
    page: number,
    limit: number,
  ): Promise<CatalogProductSearchResultModel> {
    try {
      const response =
        await this.httpService.axiosRef.post<CatalogProductSearchResultModel>(
          'items/search/candidates',
          {
            query,
            eans,
            page,
            limit,
          },
        );

      if (!this.isProductSearchResult(response.data)) {
        throw new CatalogApiUnexpectedResponseError(null);
      }

      return response.data;
    } catch (error: unknown) {
      if (error instanceof CatalogApiUnexpectedResponseError) {
        throw error;
      }

      this.translateError(error);
    }
  }

  async searchBrands(
    query: string,
  ): Promise<CatalogRegistrationReferenceModel[]> {
    try {
      const response = await this.httpService.axiosRef.get<
        CatalogRegistrationReferenceModel[]
      >('brand/search', { params: { query } });
      return response.data;
    } catch (error: unknown) {
      this.translateError(error);
    }
  }

  async createOrResolveBrand(
    name: string,
  ): Promise<CatalogRegistrationReferenceModel> {
    try {
      const response =
        await this.httpService.axiosRef.post<CatalogRegistrationReferenceModel>(
          'brand/resolve',
          { name },
        );
      return response.data;
    } catch (error: unknown) {
      this.translateError(error);
    }
  }

  async getRegistrationOptions(): Promise<CatalogRegistrationOptionsModel> {
    try {
      const [categories, units] = await Promise.all([
        this.httpService.axiosRef.get<CatalogRegistrationReferenceModel[]>(
          'category',
        ),
        this.httpService.axiosRef.get<CatalogRegistrationOptionsModel['units']>(
          'unit-of-measure',
        ),
      ]);
      return { categories: categories.data, units: units.data };
    } catch (error: unknown) {
      this.translateError(error);
    }
  }

  async createProduct(
    data: CreateCatalogProductData,
  ): Promise<CatalogProductModel> {
    const form = new FormData();
    form.append('ean', data.ean);
    form.append('name', data.name);
    if (data.description) form.append('description', data.description);
    if (data.brandId !== undefined)
      form.append('brandId', data.brandId.toString());
    if (data.brandName) form.append('brandName', data.brandName);
    if (data.categoryName) form.append('categoryName', data.categoryName);
    if (data.quantity) form.append('quantity', data.quantity);
    if (data.unitAbbreviation)
      form.append('unitAbbreviation', data.unitAbbreviation);
    if (data.image) {
      form.append(
        'image',
        new Blob([new Uint8Array(data.image.buffer)], {
          type: data.image.mimetype,
        }),
        data.image.originalname,
      );
    }

    try {
      const response =
        await this.httpService.axiosRef.post<CatalogItemApiResponse>(
          'items',
          form,
          {
            headers: { 'X-Registration-Id': data.registrationId },
          },
        );
      const product = this.toCatalogProduct(response.data);
      return {
        ...product,
        brand:
          product.brand && data.brandId
            ? { ...product.brand, id: data.brandId }
            : product.brand,
        category:
          product.category && data.categoryId
            ? { ...product.category, id: data.categoryId }
            : product.category,
      };
    } catch (error: unknown) {
      if (isAxiosError(error) && error.response?.status === 409) {
        throw new CatalogProductAlreadyExistsError(data.ean);
      }
      this.translateError(error);
    }
  }

  private isProductSearchResult(
    value: unknown,
  ): value is CatalogProductSearchResultModel {
    if (typeof value !== 'object' || value === null) {
      return false;
    }

    const result = value as Record<string, unknown>;

    if (
      !Array.isArray(result.data) ||
      typeof result.meta !== 'object' ||
      result.meta === null
    ) {
      return false;
    }

    const meta = result.meta as Record<string, unknown>;

    const validData = result.data.every(
      (item) =>
        typeof item === 'object' &&
        item !== null &&
        typeof (item as Record<string, unknown>).ean === 'string',
    );

    const validMeta =
      typeof meta.page === 'number' &&
      typeof meta.limit === 'number' &&
      typeof meta.total === 'number' &&
      typeof meta.totalPages === 'number' &&
      typeof meta.hasNextPage === 'boolean' &&
      typeof meta.hasPreviousPage === 'boolean';

    return validData && validMeta;
  }

  private toCatalogProduct(item: CatalogItemApiResponse): CatalogProductModel {
    return {
      ...item,
      brand:
        typeof item.brand === 'string'
          ? { id: 0, name: item.brand }
          : item.brand,
      category:
        typeof item.category === 'string'
          ? { id: 0, name: item.category }
          : item.category,
    };
  }

  private translateError(error: unknown): never {
    if (!isAxiosError(error)) {
      throw error;
    }

    if (
      !error.response ||
      error.code === 'ECONNREFUSED' ||
      error.code === 'ECONNABORTED' ||
      error.code === 'ETIMEDOUT'
    ) {
      throw new CatalogApiUnavailableError();
    }

    if (error.response.status === 400) {
      const responseData: unknown = error.response.data;
      const message =
        typeof responseData === 'object' && responseData !== null
          ? (responseData as Record<string, unknown>).message
          : null;
      throw new CatalogApiValidationError(
        Array.isArray(message)
          ? message
              .filter((value): value is string => typeof value === 'string')
              .join(' ')
          : typeof message === 'string'
            ? message
            : 'Los datos del producto no son válidos.',
      );
    }

    throw new CatalogApiUnexpectedResponseError(error.response.status);
  }
}
