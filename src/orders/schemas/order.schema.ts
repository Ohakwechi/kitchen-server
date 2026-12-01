import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';

export type OrderDocument = Order & Document;

@Schema({ timestamps: true })
export class Order {
  @Prop({ type: Types.ObjectId, ref: 'User', required: false, index: true })
  requesterId?: Types.ObjectId;

  @Prop({ required: true, trim: true })
  requesterName!: string;

  @Prop({ required: true, trim: true })
  requesterPhone!: string;

  @Prop({ required: true, trim: true, index: true })
  vendorId!: string;

  @Prop({ required: true, trim: true })
  vendorName!: string;

  @Prop({ required: true, trim: true, default: 'food' })
  category!: string;

  @Prop({
    enum: ['DIRECT', 'SHARED_BILL'],
    default: 'DIRECT',
  })
  orderSource!: string;

  @Prop({
    enum: ['delivery', 'pickup'],
    default: 'delivery',
  })
  orderType!: string;

  @Prop({
    type: [
      {
        name: { type: String, required: true },
        quantity: { type: Number, required: true },
        unitPrice: { type: Number, required: true },
        packagingFee: { type: Number, default: 0 },
      },
    ],
    required: true,
  })
  items!: {
    name: string;
    quantity: number;
    unitPrice: number;
    packagingFee?: number;
  }[];

  @Prop({ default: 0, min: 0 })
  foodSubtotal!: number;

  @Prop({ default: 0, min: 0 })
  packagingTotal!: number;

  @Prop({ default: 0, min: 0 })
  deliveryFee!: number;

  @Prop({ required: true, min: 1 })
  totalAmount!: number;

  @Prop({ required: true, trim: true })
  deliveryLocation!: string;

  @Prop({ trim: true })
  notes?: string;

  @Prop({ trim: true })
  receiptUrl?: string;

  @Prop({
    default: 'PENDING_PAYMENT',
    enum: [
      'PENDING_PAYMENT',
      'PAID',
      'ACCEPTED_BY_VENDOR',
      'OUT_FOR_DELIVERY',
      'DELIVERED',
      'EXPIRED',
      'CANCELLED',
    ],
    index: true,
  })
  status!: string;

  @Prop({ enum: ['PAATEE_WALLET', 'OPAY_TRANSFER', 'BANK_TRANSFER'] })
  paymentMethod?: string;

  @Prop({ unique: true, sparse: true })
  paymentReference?: string;

  @Prop({ trim: true })
  payerName?: string;

  @Prop({ trim: true })
  payerPhone?: string;

  @Prop({ lowercase: true, trim: true })
  payerEmail?: string;

  @Prop()
  paidAt?: Date;

  @Prop({ required: true })
  expiresAt!: Date;
}

export const OrderSchema = SchemaFactory.createForClass(Order);