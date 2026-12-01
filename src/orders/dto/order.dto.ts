import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsEmail,
  IsIn,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Min,
  ValidateNested,
} from 'class-validator';

export class OrderItemDto {
  @IsNotEmpty()
  @IsString()
  name!: string;

  @IsNumber()
  @Min(1)
  quantity!: number;

  @IsNumber()
  @Min(0)
  unitPrice!: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  packagingFee?: number;
}

export class CreateDirectOrderDto {
  @IsNotEmpty()
  @IsString()
  vendorId!: string;

  @IsNotEmpty()
  @IsString()
  vendorName!: string;

  @IsOptional()
  @IsString()
  category?: string;

  @IsOptional()
  @IsIn(['delivery', 'pickup'])
  orderType?: 'delivery' | 'pickup';

  @IsNotEmpty()
  @IsString()
  requesterName!: string;

  @IsNotEmpty()
  @IsString()
  requesterPhone!: string;

  @IsNotEmpty()
  @IsString()
  deliveryLocation!: string;

  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => OrderItemDto)
  items!: OrderItemDto[];

  @IsOptional()
  @IsNumber()
  @Min(0)
  foodSubtotal?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  packagingTotal?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  deliveryFee?: number;

  @IsNumber()
  @Min(1)
  totalAmount!: number;

  @IsOptional()
  @IsString()
  notes?: string;

  @IsOptional()
  @IsString()
  receiptUrl?: string;

  @IsOptional()
  @IsIn(['PAATEE_WALLET', 'OPAY_TRANSFER', 'BANK_TRANSFER'])
  paymentMethod?: 'PAATEE_WALLET' | 'OPAY_TRANSFER' | 'BANK_TRANSFER';

  @IsOptional()
  @IsString()
  transferReference?: string;
}

export class UpdateOrderStatusDto {
  @IsNotEmpty()
  @IsIn([
    'PAID',
    'ACCEPTED_BY_VENDOR',
    'OUT_FOR_DELIVERY',
    'DELIVERED',
    'CANCELLED',
  ])
  status!: string;
}

export class CreateSharedOrderDto {
  @IsNotEmpty()
  @IsString()
  vendorId!: string;

  @IsNotEmpty()
  @IsString()
  vendorName!: string;

  @IsNotEmpty()
  @IsString()
  category!: string;

  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => OrderItemDto)
  items!: OrderItemDto[];

  @IsNumber()
  @Min(1)
  totalAmount!: number;

  @IsNotEmpty()
  @IsString()
  deliveryLocation!: string;
}

export class PaySharedOrderDto {
  @IsNotEmpty()
  @IsIn(['PAATEE_WALLET', 'OPAY_TRANSFER'])
  paymentMethod!: 'PAATEE_WALLET' | 'OPAY_TRANSFER';

  @IsNotEmpty()
  @IsString()
  payerName!: string;

  @IsNotEmpty()
  @IsString()
  payerPhone!: string;

  @IsOptional()
  @IsEmail()
  payerEmail?: string;

  @IsOptional()
  @IsString()
  transferReference?: string;
}