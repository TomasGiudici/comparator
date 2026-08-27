import { Module } from '@nestjs/common';
import { BranchesModule } from '../branches/branches.module';
import { CatalogApiModule } from '../catalog-api/catalog-api.module';
import { ProductBranchesModule } from '../product-branches/product-branches.module';
import { CartsController } from './carts.controller';
import { CartsService } from './carts.service';
import { PrismaCartRepository } from './repository/prisma-cart.repository';
import { CART_REPOSITORY } from './repository/cart.repository.interface';

@Module({
  imports: [BranchesModule, ProductBranchesModule, CatalogApiModule],
  controllers: [CartsController],
  providers: [
    CartsService,
    {
      provide: CART_REPOSITORY,
      useClass: PrismaCartRepository,
    },
  ],
  exports: [CartsService],
})
export class CartsModule {}
