<?php

namespace App\Http\Requests;

use App\Services\CardInvoiceService;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Validator;

class AdjustInvoiceDatesRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user() !== null;
    }

    protected function prepareForValidation(): void
    {
        $merge = [];

        foreach (['closing_month', 'closing_date', 'due_date'] as $key) {
            if (is_string($this->input($key))) {
                $value = trim($this->input($key));
                $merge[$key] = $value === '' && $key === 'due_date' ? null : $value;
            }
        }

        $this->merge($merge);
    }

    /**
     * @return array<string, array<int, mixed>>
     */
    public function rules(): array
    {
        return [
            'card_id' => ['bail', 'required', 'integer'],
            'closing_month' => ['bail', 'required', 'date_format:Y-m-d', function (string $attribute, mixed $value, \Closure $fail) {
                if (is_string($value) && ! str_ends_with($value, '-01')) {
                    $fail('O mês da fatura deve ser o dia 1.');
                }
            }],
            'closing_date' => ['bail', 'required', 'date_format:Y-m-d'],
            'due_date' => ['bail', 'nullable', 'date_format:Y-m-d'],
            'user_id' => ['missing'],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'card_id.required' => 'Escolha um cartão.',
            'card_id.integer' => 'Escolha um cartão.',
            'closing_month.required' => 'Informe o mês da fatura.',
            'closing_month.date_format' => 'Informe o mês da fatura.',
            'closing_date.required' => 'Informe a data do fechamento.',
            'closing_date.date_format' => 'Informe uma data válida.',
            'due_date.date_format' => 'Informe uma data válida.',
            'user_id.missing' => 'O usuário não pode ser informado.',
        ];
    }

    public function withValidator(Validator $validator): void
    {
        $validator->after(function (Validator $validator) {
            if ($validator->errors()->isNotEmpty()) {
                return;
            }

            $invoices = app(CardInvoiceService::class);
            $card = $invoices->ownedActiveCard((int) $this->input('card_id'));
            $errors = $invoices->dateErrors(
                $card,
                (string) $this->input('closing_month'),
                (string) $this->input('closing_date'),
                $this->input('due_date') === null ? null : (string) $this->input('due_date'),
            );

            foreach ($errors as $field => $message) {
                $validator->errors()->add($field, $message);
            }
        });
    }
}
