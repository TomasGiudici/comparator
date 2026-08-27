import { HttpService } from '@nestjs/axios';
import { Injectable } from '@nestjs/common';
import { isAxiosError } from 'axios';
import {
  CatalogApiUnexpectedResponseError,
  CatalogApiUnavailableError,
  CatalogProductNotFoundError,
} from '../error/catalog-api.errors';
import { CatalogProductModel } from '../model/catalog-product.model';
import { CatalogProductSearchResultModel } from '../model/catalog-product-search.model';
import { ICatalogApiClient } from './catalog-api.client.interface';

@Injectable()
export class HttpCatalogApiClient implements ICatalogApiClient {
  constructor(private readonly httpService: HttpService) {}

  async findProductByEan(ean: string): Promise<CatalogProductModel> {
    try {
      const response = await this.httpService.axiosRef.get<CatalogProductModel>(
        `items/ean/${encodeURIComponent(ean)}`,
      );

      return response.data;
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

    throw new CatalogApiUnexpectedResponseError(error.response.status);
  }
}
