import {
  BadGatewayException,
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { CatalogApiService } from '../catalog-api/catalog-api.service';
import {
  CatalogApiUnexpectedResponseError,
  CatalogApiUnavailableError,
} from '../catalog-api/error/catalog-api.errors';
import { BranchesService } from '../branches/branches.service';
import { PRODUCT_BRANCH_REPOSITORY } from '../product-branches/repository/product-branch.repository.interface';
import type { IProductBranchRepository } from '../product-branches/repository/product-branch.repository.interface';
import { AddCartItemDto } from './dto/add-cart-item.dto';
import { CartResponseDto } from './dto/cart-response.dto';
import { CreateCartDto } from './dto/create-cart.dto';
import { UpdateCartItemDto } from './dto/update-cart-item.dto';
import { CartWithItemsEntity } from './entity/cart-with-items.entity';
import { CartMapper } from './mapper/cart.mapper';
import {
  CART_REPOSITORY,
  type ICartRepository,
} from './repository/cart.repository.interface';

const CART_TTL_MS = 24 * 60 * 60 * 1000;

@Injectable()
export class CartsService {
  constructor(
    @Inject(CART_REPOSITORY)
    private readonly cartRepository: ICartRepository,

    @Inject(PRODUCT_BRANCH_REPOSITORY)
    private readonly productBranchRepository: IProductBranchRepository,

    private readonly branchesService: BranchesService,

    private readonly catalogApiService: CatalogApiService,
  ) {}

  async create(userId: string, dto: CreateCartDto): Promise<CartResponseDto> {
    const branch = await this.branchesService.findOne(dto.branchId);

    if (!branch.active) {
      throw new BadRequestException('La sucursal seleccionada no está activa.');
    }

    let existing = await this.cartRepository.findByUserId(userId);

    if (existing && this.isExpired(existing)) {
      await this.cartRepository.deleteById(existing.id);

      existing = null;
    }

    if (existing && existing.branchId === dto.branchId) {
      return this.buildResponse(existing);
    }

    const expiresAt = new Date(Date.now() + CART_TTL_MS);

    const cart = existing
      ? await this.cartRepository.replaceForUser({
          userId,
          branchId: dto.branchId,
          expiresAt,
        })
      : await this.cartRepository.create({
          userId,
          branchId: dto.branchId,
          expiresAt,
        });

    return this.buildResponse(cart);
  }

  async findActive(userId: string): Promise<CartResponseDto> {
    const cart = await this.requireActiveCart(userId);

    return this.buildResponse(cart);
  }

  async addItem(userId: string, dto: AddCartItemDto): Promise<CartResponseDto> {
    const cart = await this.requireActiveCart(userId);

    const productBranchId = BigInt(dto.productBranchId);

    const productBranch =
      await this.productBranchRepository.findByIdWithPrice(productBranchId);

    if (!productBranch) {
      throw new NotFoundException('Producto de sucursal no encontrado.');
    }

    if (productBranch.branchId !== cart.branchId) {
      throw new BadRequestException(
        'El producto no pertenece a la sucursal del carrito.',
      );
    }

    const updatedCart = await this.cartRepository.addItem(
      cart.id,
      productBranchId,
      dto.quantity,
    );

    return this.buildResponse(updatedCart);
  }

  async updateItem(
    userId: string,
    itemId: bigint,
    dto: UpdateCartItemDto,
  ): Promise<CartResponseDto> {
    const cart = await this.requireActiveCart(userId);

    const updatedCart = await this.cartRepository.updateItemQuantity(
      cart.id,
      itemId,
      dto.quantity,
    );

    if (!updatedCart) {
      throw new NotFoundException('Producto del carrito no encontrado.');
    }

    return this.buildResponse(updatedCart);
  }

  async removeItem(userId: string, itemId: bigint): Promise<CartResponseDto> {
    const cart = await this.requireActiveCart(userId);

    const updatedCart = await this.cartRepository.removeItem(cart.id, itemId);

    if (!updatedCart) {
      throw new NotFoundException('Producto del carrito no encontrado.');
    }

    return this.buildResponse(updatedCart);
  }

  async clear(userId: string): Promise<CartResponseDto> {
    const cart = await this.requireActiveCart(userId);

    const updatedCart = await this.cartRepository.clearItems(cart.id);

    if (!updatedCart) {
      throw new NotFoundException('Carrito no encontrado.');
    }

    return this.buildResponse(updatedCart);
  }

  private async requireActiveCart(
    userId: string,
  ): Promise<CartWithItemsEntity> {
    const cart = await this.cartRepository.findByUserId(userId);

    if (!cart) {
      throw new NotFoundException('No hay un carrito activo.');
    }

    if (this.isExpired(cart)) {
      await this.cartRepository.deleteById(cart.id);

      throw new NotFoundException('No hay un carrito activo.');
    }

    return cart;
  }

  private isExpired(cart: CartWithItemsEntity): boolean {
    return cart.expiresAt.getTime() <= Date.now();
  }

  private async buildResponse(
    cart: CartWithItemsEntity,
  ): Promise<CartResponseDto> {
    const productBranchIds = cart.items.map((item) => item.productBranchId);

    const productBranches =
      await this.productBranchRepository.findManyByIdsWithPrice(
        productBranchIds,
      );

    const eans = productBranches.map((productBranch) => productBranch.ean);

    try {
      const catalogProducts =
        await this.catalogApiService.findProductsByEans(eans);

      return CartMapper.toResponse(cart, productBranches, catalogProducts);
    } catch (error: unknown) {
      if (error instanceof CatalogApiUnavailableError) {
        throw new ServiceUnavailableException(
          'La API de catálogo no está disponible.',
        );
      }

      if (error instanceof CatalogApiUnexpectedResponseError) {
        throw new BadGatewayException(
          'La API de catálogo devolvió una respuesta inesperada.',
        );
      }

      throw error;
    }
  }
}
