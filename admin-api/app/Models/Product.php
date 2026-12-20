<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Facades\Storage;
use OwenIt\Auditing\Contracts\Auditable as AuditableContract;
use OwenIt\Auditing\Auditable;
use Illuminate\Support\Facades\DB;

class Product extends Model implements AuditableContract
{
    use HasFactory;
    use Auditable;

    protected $fillable = [
        'name',
        'description',
        'short_description',
        'sku',
        'price',
        'sale_price',
        'cost_price',
        'stock_quantity',
        'low_stock_threshold',
        'category_id',
        'brand',
        'color',
        'size',
        'material',
        'is_active',
        'is_featured',
        'tags',
        'images',
        'custom_attributes',
    ];

    protected $casts = [
        'price' => 'decimal:2',
        'sale_price' => 'decimal:2',
        'cost_price' => 'decimal:2',
        'stock_quantity' => 'integer',
        'low_stock_threshold' => 'integer',
        'is_active' => 'boolean',
        'is_featured' => 'boolean',
        'images' => 'json',
        'custom_attributes' => 'json',
        'tags' => 'json',
    ];

    public function category()
    {
        return $this->belongsTo(Category::class);
    }

    public function orderItems()
    {
        return $this->hasMany(OrderItem::class);
    }

    public function cartItems()
    {
        return $this->hasMany(CartItem::class);
    }

    public function inventoryLogs()
    {
        return $this->hasMany(InventoryLog::class);
    }

    public function getStockStatusAttribute(): string
    {
        if ($this->stock_quantity <= 0) {
            return 'out_of_stock';
        } elseif ($this->stock_quantity <= ($this->low_stock_threshold ?? 5)) {
            return 'low_stock';
        }
        return 'in_stock';
    }

    public function getIsOnSaleAttribute(): bool
    {
        return $this->sale_price && $this->sale_price < $this->price;
    }

    public function getEffectivePriceAttribute(): float
    {
        return $this->is_on_sale ? $this->sale_price : $this->price;
    }

    // 在庫が少ないかどうか
    public function getIsLowStockAttribute(): bool
    {
        return $this->stock_quantity <= ($this->low_stock_threshold ?? 5);
    }

    public function getImagesAttribute($value): array
    {
        $images = json_decode($value, true) ?? [];
        return array_map(function ($path, $index) {
            // すでにオブジェクト形式の場合はそのまま
            if (is_array($path)) return $path;
            $url = str_starts_with($path, 'http') 
                ? $path 
                : Storage::disk(config('filesystems.default'))->url($path);
            return [
                'id' => $index,
                'url' => $url,
                'is_primary' => $index === 0,
            ];
        }, array_values($images), array_keys($images));
    }

    public function scopeActive(Builder $query): Builder
    {
        return $query->where('is_active', true);
    }

    public function scopeInStock(Builder $query): Builder
    {
        return $query->where('stock_quantity', '>', 0);
    }

    public function scopeByCategory(Builder $query, int $categoryId): Builder
    {
        return $query->where('category_id', $categoryId);
    }

    public function scopeSearch(Builder $query, string $search): Builder
    {
        return $query->where(function ($q) use ($search) {
            $q->where('name', 'like', "%{$search}%")
              ->orWhere('description', 'like', "%{$search}%")
              ->orWhere('sku', 'like', "%{$search}%");
        });
    }

    // 在庫が少ない商品
    public function scopeLowStock(Builder $query): Builder
    {
        return $query->whereColumn('stock_quantity', '<=', 'low_stock_threshold')
                     ->where('stock_quantity', '>', 0);
    }

    public function scopeFeatured(Builder $query): Builder
    {
        return $query->where('is_featured', true);
    }

    // 価格範囲でフィルター
    public function scopePriceRange(Builder $query, $min, $max): Builder
    {
        return $query->whereBetween('price', [$min, $max]);
    }

    public function getTotalSales(): int
    {
        return $this->orderItems()->sum('quantity');
    }

    // 総売上を取得
    public function getTotalRevenue(): float
    {
        return (float) $this->orderItems()->sum('total');
    }

    public function getProfitMargin(): float
    {
        $price = $this->effective_price;
        if (!$this->cost_price || $price <= 0) {
            return 0;
        }
        return round((($price - $this->cost_price) / $price) * 100, 2);
    }

    public function releaseStock(int $quantity): bool
    {
        return $this->updateStock($quantity, 'add', '注文キャンセルによる在庫復元');
    }

    // 在庫を更新（同時アクセス対策あり）
    public function updateStock(int $quantity, string $operation = 'subtract', string $reason = ''): bool
    {
        return DB::transaction(function () use ($quantity, $operation, $reason) {
            // 行ロックして最新在庫を取り直す（悲観的ロック）
            $product = self::query()->lockForUpdate()->find($this->id);

            if ($operation === 'subtract' && $product->stock_quantity < $quantity) {
                return false;
            }

            $newQuantity = $operation === 'add'
                ? $product->stock_quantity + $quantity
                : $product->stock_quantity - $quantity;

            $product->stock_quantity = $newQuantity;
            $product->save(); 

            $product->inventoryLogs()->create([
                'quantity_change' => $operation === 'add' ? $quantity : -$quantity,
                'quantity_after'  => $newQuantity,
                'reason'          => $reason,
                'admin_id'        => auth('admin')->id(),
            ]);

            $this->refresh();  
            return true;
        });
    }
}
