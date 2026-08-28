import { IsString, Matches } from 'class-validator';

export class CreateInitialProductPriceDto {
  @IsString()
  @Matches(/^(?:[1-9]\d{0,9})(?:\.\d{1,2})?$|^0\.(?:0[1-9]|[1-9]\d?)$/, {
    message: 'El precio debe ser un número positivo con hasta dos decimales.',
  })
  price!: string;
}
