import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { CurrentUserId } from '../auth/decorator/current-user-id.decorator';
import { SupabaseAuthGuard } from '../auth/guard/supabase-auth.guard';
import { ParseBigIntPipe } from '../common/pipes/parse-bigint.pipe';
import { AddCartItemDto } from './dto/add-cart-item.dto';
import { CartResponseDto } from './dto/cart-response.dto';
import { CreateCartDto } from './dto/create-cart.dto';
import { UpdateCartItemDto } from './dto/update-cart-item.dto';
import { CartsService } from './carts.service';

@Controller('carts')
@UseGuards(SupabaseAuthGuard)
export class CartsController {
  constructor(private readonly cartsService: CartsService) {}

  @Post()
  create(
    @CurrentUserId()
    userId: string,
    @Body()
    dto: CreateCartDto,
  ): Promise<CartResponseDto> {
    return this.cartsService.create(userId, dto);
  }

  @Get('active')
  findActive(
    @CurrentUserId()
    userId: string,
  ): Promise<CartResponseDto> {
    return this.cartsService.findActive(userId);
  }

  @Post('active/items')
  addItem(
    @CurrentUserId()
    userId: string,
    @Body()
    dto: AddCartItemDto,
  ): Promise<CartResponseDto> {
    return this.cartsService.addItem(userId, dto);
  }

  @Patch('active/items/:itemId')
  updateItem(
    @CurrentUserId()
    userId: string,
    @Param('itemId', ParseBigIntPipe)
    itemId: bigint,
    @Body()
    dto: UpdateCartItemDto,
  ): Promise<CartResponseDto> {
    return this.cartsService.updateItem(userId, itemId, dto);
  }

  @Delete('active/items/:itemId')
  removeItem(
    @CurrentUserId()
    userId: string,
    @Param('itemId', ParseBigIntPipe)
    itemId: bigint,
  ): Promise<CartResponseDto> {
    return this.cartsService.removeItem(userId, itemId);
  }

  @Delete('active/items')
  clear(
    @CurrentUserId()
    userId: string,
  ): Promise<CartResponseDto> {
    return this.cartsService.clear(userId);
  }
}
