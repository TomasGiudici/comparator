import { Transform, Type } from 'class-transformer';
import {
  IsInt,
  IsEAN,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  Min,
} from 'class-validator';

const emptyToUndefined = ({ value }: { value: unknown }): unknown =>
  value === '' ? undefined : value;

export class RegisterProductDto {
  @IsUUID('4')
  registrationId!: string;

  @IsString()
  @Matches(/^\d{13}$/)
  @IsEAN({ message: 'ean no posee un dígito verificador válido.' })
  ean!: string;

  @IsString()
  @IsNotEmpty()
  @Matches(/\S/)
  @MaxLength(255)
  name!: string;

  @IsOptional()
  @Transform(emptyToUndefined)
  @Type(() => Number)
  @IsInt()
  @Min(1)
  brandId?: number;

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsString()
  @MaxLength(100)
  brandName?: string;

  @IsOptional()
  @Transform(emptyToUndefined)
  @Type(() => Number)
  @IsInt()
  @Min(1)
  categoryId?: number;

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsString()
  @MaxLength(100)
  categoryName?: string;

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  @Type(() => Number)
  quantity?: number;

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsString()
  @MaxLength(10)
  unitAbbreviation?: string;

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsString()
  @MaxLength(1000)
  description?: string;

  @IsString()
  @Matches(/^(?:[1-9]\d{0,9})(?:\.\d{1,2})?$|^0\.(?:0[1-9]|[1-9]\d?)$/)
  price!: string;
}
