<?php

namespace App\Models;

use App\Models\Concerns\BelongsToUser;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * Closing and/or due date typed by hand for one invoice. A null column
 * follows the card's rule.
 */
class CardInvoiceDate extends Model
{
    use BelongsToUser;

    protected $fillable = [
        'card_id',
        'invoice_month',
        'closing_date',
        'due_date',
    ];

    protected function casts(): array
    {
        return [
            'invoice_month' => 'date',
            'closing_date' => 'date',
            'due_date' => 'date',
        ];
    }

    public function card(): BelongsTo
    {
        return $this->belongsTo(Card::class);
    }
}
