<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class CardResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'name' => $this->name,
            'bank_id' => $this->bank_id,
            'bank_name' => $this->bank?->name,
            'closing_day' => $this->closing_day,
            'closing_rule' => $this->closing_rule ?? 'fixed',
            'due_day' => $this->due_day,
            'due_rule' => $this->due_rule ?? 'fixed',
            'closing_label' => 'Fecha '.$this->dayPhrase((int) $this->closing_day, $this->closing_rule),
            'cycle_label' => $this->cycleLabel(),
            'color' => $this->color,
            'archived' => $this->archived_at !== null,
            'can_delete' => (bool) ($this->can_delete ?? false),
            'usage_summary' => $this->usage_summary,
            'usage' => null,
        ];
    }

    /**
     * "fecha dia 31 (próximo dia útil) · vence dia 10", for the card list.
     */
    private function cycleLabel(): string
    {
        $label = 'fecha '.$this->dayPhrase((int) $this->closing_day, $this->closing_rule);

        if ($this->due_day !== null) {
            $label .= ' · vence '.$this->dayPhrase((int) $this->due_day, $this->due_rule);
        }

        return $label;
    }

    private function dayPhrase(int $day, ?string $rule): string
    {
        return match ($rule) {
            'next_business_day' => 'dia '.$day.' (próximo dia útil)',
            'previous_business_day' => 'dia '.$day.' (dia útil anterior)',
            default => 'dia '.$day,
        };
    }
}
