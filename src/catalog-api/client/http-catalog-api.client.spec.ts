import type { HttpService } from '@nestjs/axios';
import { HttpCatalogApiClient } from './http-catalog-api.client';

describe('HttpCatalogApiClient product registration', () => {
  it('forwards a pending brand and the registration identifier', async () => {
    const post = jest.fn().mockResolvedValue({
      data: {
        id: 'product-id',
        ean: '7791234567898',
        name: 'Producto',
        description: null,
        brand: 'Marca nueva',
        category: null,
        quantity: null,
        unitAbbreviation: null,
        imageUrl: null,
      },
    });
    const httpService = { axiosRef: { post } } as unknown as HttpService;
    const client = new HttpCatalogApiClient(httpService);
    const registrationId = '6cda4fe8-cf32-4b86-99e7-34903ad116ac';

    const result = await client.createProduct({
      registrationId,
      ean: '7791234567898',
      name: 'Producto',
      brandName: 'Marca nueva',
    });

    const call = post.mock.calls[0] as [
      string,
      FormData,
      { headers: Record<string, string> },
    ];
    expect(call[0]).toBe('items');
    expect(call[1].get('brandName')).toBe('Marca nueva');
    expect(call[2].headers['X-Registration-Id']).toBe(registrationId);
    expect(result.brand).toEqual({ id: 0, name: 'Marca nueva' });
  });
});
