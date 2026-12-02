<?php

namespace App\Models;

use App\Models\Concerns\BelongsToUser;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Card extends Model
{
    use BelongsToUser;

    /**
     * What happens when the card's day falls on a weekend or a banking holiday.
     *
     * @var array<string, string>
     */
    public const DAY_RULES = [
        'fixed' => 'Dia fixo',
        'next_business_day' => 'Próximo dia útil',
        'previous_business_day' => 'Dia útil anterior',
    ];

    protected $fillable = [
        'bank_id',
        'name',
        'closing_day',
        'closing_rule',
        'due_day',
        'due_rule',
        'color',
    ];

    protected function casts(): array
    {
        return [
            'closing_day' => 'integer',
            'due_day' => 'integer',
            'archived_at' => 'datetime',
        ];
    }

    public function bank(): BelongsTo
    {
        return $this->belongsTo(Bank::class);
    }
}
