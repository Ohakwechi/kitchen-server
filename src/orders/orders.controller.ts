import {
  Body,
  Controller,
  Get,
  Injectable,
  Param,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { OrdersService } from './orders.service';
import {
  CreateDirectOrderDto,
  CreateSharedOrderDto,
  PaySharedOrderDto,
  UpdateOrderStatusDto,
} from './dto/order.dto';
import { JwtAuthGuard } from '../users/jwt-auth.guard';

@Injectable()
class OptionalJwtAuthGuard extends AuthGuard('jwt') {
  handleRequest(_err: any, user: any) {
    return user || null;
  }
}

@Controller('orders')
export class OrdersController {
  constructor(private readonly ordersService: OrdersService) {}

  // PRIMARY: Direct food/service order (guest or authenticated user)
  @UseGuards(OptionalJwtAuthGuard)
  @Post()
  async createDirect(@Body() dto: CreateDirectOrderDto, @Req() req: any) {
    return this.ordersService.createDirectOrder(dto, req.user?.userId);
  }

  // Logged-in user's order history (powers 1-Tap Reorder)
  @UseGuards(JwtAuthGuard)
  @Get('my-orders')
  async getMyOrders(@Req() req: any) {
    return this.ordersService.getMyOrders(req.user.userId);
  }

  // Vendor queue: list orders for a specific vendor
  @Get('vendor/:vendorId')
  async getVendorOrders(@Param('vendorId') vendorId: string) {
    return this.ordersService.getVendorOrders(vendorId);
  }

  // Update order status (PAID -> ACCEPTED_BY_VENDOR -> OUT_FOR_DELIVERY -> DELIVERED)
  @Patch(':id/status')
  async updateStatus(
    @Param('id') id: string,
    @Body() dto: UpdateOrderStatusDto,
  ) {
    return this.ordersService.updateOrderStatus(id, dto);
  }

  // Track single order by ID
  @Get(':id')
  async getOrder(@Param('id') id: string) {
    return this.ordersService.getOrderById(id);
  }

  // SECONDARY OPTION: Generate shareable bill link ("Ask Someone to Pay")
  @UseGuards(JwtAuthGuard)
  @Post('share')
  async createShared(@Req() req: any, @Body() dto: CreateSharedOrderDto) {
    return this.ordersService.createSharedOrder(req.user.userId, dto);
  }

  // Public shared bill inspection
  @Get('public/:id')
  async getPublicBill(@Param('id') id: string) {
    return this.ordersService.getPublicOrder(id);
  }

  // Public / Optional Auth shared bill settlement
  @UseGuards(OptionalJwtAuthGuard)
  @Post('public/:id/pay')
  async payBill(
    @Param('id') id: string,
    @Body() dto: PaySharedOrderDto,
    @Req() req: any,
  ) {
    return this.ordersService.settleSharedOrder(id, dto, req.user?.userId);
  }
}