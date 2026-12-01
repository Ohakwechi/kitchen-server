import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { Food, FoodDocument } from './schemas/food.schema';
import { CreateFoodDto } from './dto/create-food.dto';
import { UpdateFoodDto } from './dto/update-food.dto';

export interface FoodQueryFilters {
  vendor?: string;
  category?: string;
  includeOutOfStock?: boolean;
}

@Injectable()
export class FoodService {
  constructor(
    @InjectModel(Food.name) private readonly foodModel: Model<FoodDocument>,
  ) {}

  async create(createFoodDto: CreateFoodDto): Promise<Food> {
    const created = new this.foodModel({
      ...createFoodDto,
      vendorSlug: createFoodDto.vendorSlug || 'global-taste',
      packagingFee: createFoodDto.packagingFee ?? 0,
      isCombo: createFoodDto.isCombo ?? false,
    });
    return created.save();
  }

  async insertMany(createFoodDtos: CreateFoodDto[]): Promise<Food[]> {
    const list = Array.isArray(createFoodDtos) ? createFoodDtos : [createFoodDtos];
    const normalized = list.map((dto) => ({
      ...dto,
      vendorSlug: dto.vendorSlug || 'global-taste',
      packagingFee: dto.packagingFee ?? 0,
      isCombo: dto.isCombo ?? false,
    }));
    const inserted = await this.foodModel.insertMany(normalized);
    return inserted as unknown as Food[];
  }

  async findAll(filters?: FoodQueryFilters): Promise<Food[]> {
    const conditions: Record<string, unknown>[] = [];

    if (filters?.vendor) {
      if (filters.vendor === 'global-taste') {
        conditions.push({
          $or: [
            { vendorSlug: 'global-taste' },
            { vendorSlug: { $exists: false } },
          ],
        });
      } else {
        conditions.push({ vendorSlug: filters.vendor });
      }
    }

    if (filters?.category && filters.category.toLowerCase() !== 'all') {
      conditions.push({
        category: new RegExp(`^${this.escapeRegex(filters.category)}$`, 'i'),
      });
    }

    if (!filters?.includeOutOfStock) {
      conditions.push({ isOutOfStock: { $ne: true } });
    }

    const query = conditions.length > 0 ? { $and: conditions } : {};

    return this.foodModel
      .find(query)
      .sort({ isCombo: -1, createdAt: -1 })
      .exec();
  }

  async findOne(id: string): Promise<Food | null> {
    return this.foodModel.findById(id).exec();
  }

  async update(id: string, updateFoodDto: UpdateFoodDto): Promise<Food | null> {
    return this.foodModel
      .findByIdAndUpdate(id, updateFoodDto, { new: true, runValidators: true })
      .exec();
  }

  async remove(id: string): Promise<Food | null> {
    return this.foodModel.findByIdAndDelete(id).exec();
  }

  private escapeRegex(value: string): string {
    return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }
}