import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import * as crypto from 'crypto';
import { Order, OrderDocument } from './schemas/order.schema';
import {
  CreateDirectOrderDto,
  CreateSharedOrderDto,
  PaySharedOrderDto,
  UpdateOrderStatusDto,
} from './dto/order.dto';
import { UsersService } from '../users/users.service';

@Injectable()
export class OrdersService {
  constructor(
    @InjectModel(Order.name) private readonly orderModel: Model<OrderDocument>,
    private readonly usersService: UsersService,
  ) {}

  // 1. PRIMARY FLOW: Direct Order Creation (Guest or Logged-In Resident)
  async createDirectOrder(
    dto: CreateDirectOrderDto,
    authenticatedUserId?: string,
  ) {
    const computedFoodSubtotal = dto.items.reduce(
      (sum, item) => sum + item.unitPrice * item.quantity,
      0,
    );
    const computedPackagingTotal = dto.items.reduce(
      (sum, item) => sum + (item.packagingFee || 0) * item.quantity,
      0,
    );
    const deliveryFee =
      dto.orderType === 'pickup' ? 0 : (dto.deliveryFee ?? 0);

    const serverTotal =
      computedFoodSubtotal + computedPackagingTotal + deliveryFee;

    const finalTotal = serverTotal > 0 ? serverTotal : dto.totalAmount;

    if (dto.paymentMethod === 'PAATEE_WALLET') {
      if (!authenticatedUserId) {
        throw new BadRequestException(
          'Please sign in to pay with your Paatee Wallet.',
        );
      }
      await this.usersService.debitPaateeBalance(
        authenticatedUserId,
        finalTotal,
      );
    }

    const isPaidImmediately =
      dto.paymentMethod === 'PAATEE_WALLET' || Boolean(dto.receiptUrl);

    const paymentRef =
      dto.transferReference?.trim() ||
      `ORD-${Date.now()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;

    const expiresAt = new Date(Date.now() + 6 * 60 * 60 * 1000);

    const created = await this.orderModel.create({
      requesterId:
        authenticatedUserId && Types.ObjectId.isValid(authenticatedUserId)
          ? new Types.ObjectId(authenticatedUserId)
          : undefined,
      requesterName: dto.requesterName.trim(),
      requesterPhone: dto.requesterPhone.replace(/\s+/g, ''),
      vendorId: dto.vendorId,
      vendorName: dto.vendorName,
      category: dto.category || 'food',
      orderSource: 'DIRECT',
      orderType: dto.orderType || 'delivery',
      items: dto.items,
      foodSubtotal: computedFoodSubtotal,
      packagingTotal: computedPackagingTotal,
      deliveryFee,
      totalAmount: finalTotal,
      deliveryLocation: dto.deliveryLocation.trim(),
      notes: dto.notes?.trim(),
      receiptUrl: dto.receiptUrl,
      status: isPaidImmediately ? 'PAID' : 'PENDING_PAYMENT',
      paymentMethod: dto.paymentMethod || 'BANK_TRANSFER',
      paymentReference: paymentRef,
      payerName: dto.requesterName.trim(),
      payerPhone: dto.requesterPhone.replace(/\s+/g, ''),
      paidAt: isPaidImmediately ? new Date() : undefined,
      expiresAt,
    });

    return {
      id: created._id.toString(),
      _id: created._id.toString(),
      reference: paymentRef,
      vendorId: created.vendorId,
      vendorName: created.vendorName,
      status: created.status,
      foodSubtotal: created.foodSubtotal,
      packagingTotal: created.packagingTotal,
      deliveryFee: created.deliveryFee,
      totalAmount: created.totalAmount,
      createdAt: (created as unknown as { createdAt?: Date }).createdAt,
    };
  }

  // 2. Vendor Queue: Fetch incoming orders for a specific vendor
  async getVendorOrders(vendorId: string) {
    return this.orderModel
      .find({ vendorId })
      .sort({ createdAt: -1 })
      .limit(50)
      .exec();
  }

  // 3. Status Progression: Vendor or Admin updates order status
  async updateOrderStatus(orderId: string, dto: UpdateOrderStatusDto) {
    if (!Types.ObjectId.isValid(orderId)) {
      throw new NotFoundException('Order not found.');
    }

    const updatePayload: Record<string, unknown> = { status: dto.status };
    if (dto.status === 'PAID') {
      updatePayload.paidAt = new Date();
    }

    const updated = await this.orderModel.findByIdAndUpdate(
      orderId,
      { $set: updatePayload },
      { new: true },
    );

    if (!updated) {
      throw new NotFoundException('Order not found.');
    }

    return {
      id: updated._id.toString(),
      status: updated.status,
      vendorName: updated.vendorName,
      totalAmount: updated.totalAmount,
    };
  }

  // 4. Customer Order Tracking & Past Orders
  async getOrderById(orderId: string) {
    if (!Types.ObjectId.isValid(orderId)) {
      throw new NotFoundException('Order not found.');
    }
    const order = await this.orderModel.findById(orderId).exec();
    if (!order) {
      throw new NotFoundException('Order not found.');
    }
    return order;
  }

  async getMyOrders(userId: string) {
    return this.orderModel
      .find({ requesterId: new Types.ObjectId(userId) })
      .sort({ createdAt: -1 })
      .limit(30)
      .exec();
  }

  // 5. SECONDARY OPTION: Share Bill ("Ask Someone to Pay")
  async createSharedOrder(requesterId: string, dto: CreateSharedOrderDto) {
    const requester = await this.usersService.getProfileById(requesterId);
    const expiresAt = new Date(Date.now() + 4 * 60 * 60 * 1000);

    const created = await this.orderModel.create({
      requesterId: new Types.ObjectId(requesterId),
      requesterName: requester.name,
      requesterPhone: requester.phone,
      vendorId: dto.vendorId,
      vendorName: dto.vendorName,
      category: dto.category,
      orderSource: 'SHARED_BILL',
      items: dto.items,
      foodSubtotal: dto.totalAmount,
      totalAmount: dto.totalAmount,
      deliveryLocation: dto.deliveryLocation,
      status: 'PENDING_PAYMENT',
      expiresAt,
    });

    return {
      id: created._id.toString(),
      _id: created._id.toString(),
      status: created.status,
      expiresAt: created.expiresAt,
    };
  }

  async getPublicOrder(orderId: string) {
    if (!Types.ObjectId.isValid(orderId)) {
      throw new NotFoundException('Invalid bill link.');
    }

    const order = await this.orderModel.findById(orderId);
    if (!order) {
      throw new NotFoundException('This bill request was not found.');
    }

    if (order.status === 'PENDING_PAYMENT' && new Date() > order.expiresAt) {
      order.status = 'EXPIRED';
      await order.save();
    }

    const maskedPhone =
      order.requesterPhone.length >= 7
        ? `${order.requesterPhone.slice(0, 4)}***${order.requesterPhone.slice(-4)}`
        : order.requesterPhone;

    return {
      id: order._id.toString(),
      requesterName: order.requesterName,
      requesterPhoneMasked: maskedPhone,
      vendorName: order.vendorName,
      category: order.category,
      items: order.items,
      totalAmount: order.totalAmount,
      deliveryLocation: order.deliveryLocation,
      status: order.status,
      paymentMethod: order.paymentMethod,
      payerName: order.payerName,
      paidAt: order.paidAt,
      expiresAt: order.expiresAt,
    };
  }

  async settleSharedOrder(
    orderId: string,
    dto: PaySharedOrderDto,
    authenticatedPayerId?: string,
  ) {
    if (!Types.ObjectId.isValid(orderId)) {
      throw new NotFoundException('Invalid bill link.');
    }

    const order = await this.orderModel.findById(orderId);
    if (!order) throw new NotFoundException('Bill request not found.');

    if (order.status !== 'PENDING_PAYMENT') {
      throw new ConflictException(
        order.status === 'EXPIRED'
          ? 'This bill link has expired. Ask the sender to generate a fresh link.'
          : 'This bill has already been paid!',
      );
    }

    if (new Date() > order.expiresAt) {
      order.status = 'EXPIRED';
      await order.save();
      throw new BadRequestException('This bill link has expired.');
    }

    const paymentRef =
      dto.transferReference?.trim() ||
      `BTN-${Date.now()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

    if (dto.paymentMethod === 'PAATEE_WALLET') {
      if (!authenticatedPayerId) {
        throw new BadRequestException(
          'Please sign in to your Buttns account to pay with your Paatee Wallet.',
        );
      }
      await this.usersService.debitPaateeBalance(
        authenticatedPayerId,
        order.totalAmount,
      );
    }

    const paidOrder = await this.orderModel.findOneAndUpdate(
      { _id: orderId, status: 'PENDING_PAYMENT' },
      {
        $set: {
          status: 'PAID',
          paymentMethod: dto.paymentMethod,
          paymentReference: paymentRef,
          payerName: dto.payerName.trim(),
          payerPhone: dto.payerPhone.replace(/\s+/g, ''),
          payerEmail: dto.payerEmail?.trim().toLowerCase(),
          paidAt: new Date(),
        },
      },
      { new: true },
    );

    if (!paidOrder) {
      throw new ConflictException('This bill was just settled by someone else.');
    }

    const payerAuth = await this.usersService.findOrCreateFromSharedBill({
      name: dto.payerName,
      phone: dto.payerPhone,
      email: dto.payerEmail,
      location: order.deliveryLocation,
    });

    return {
      message: 'Payment confirmed! Vendor has been notified.',
      receipt: {
        orderId: paidOrder._id.toString(),
        reference: paymentRef,
        amountPaid: paidOrder.totalAmount,
        vendorName: paidOrder.vendorName,
        requesterName: paidOrder.requesterName,
        paidAt: paidOrder.paidAt,
      },
      payerSession: payerAuth,
    };
  }
}