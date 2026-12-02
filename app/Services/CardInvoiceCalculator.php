<?php

namespace App\Services;

use App\Models\Card;
use App\Support\BusinessCalendar;
use DateTimeImmutable;

/**
 * Credit-card cycle, with no database access.
 *
 * Each invoice is named by a month (YYYY-MM key). Its rule date is the card's
 * day in that month (29, 30 or 31 become the last day of a shorter month).
 * The real date applies the card's rule: "fixed" keeps the rule date,
 * "next_business_day" and "previous_business_day" move it off weekends and
 * banking holidays. The real closing can fall in the month before or after
 * the key; the invoice keeps the key's name.
 *
 * A closing or due date typed by hand for one invoice (card_invoice_dates)
 * replaces the rule date of that invoice only.
 *
 * A purchase on date D belongs to the invoice whose real closing date is the
 * first closing strictly after D. A purchase on the closing day itself
 * belongs to the next invoice.
 */
class CardInvoiceCalculator
{
    /**
     * @param  array<string, array{closing: ?string, due: ?string}>  $adjusted  dates typed by hand, by YYYY-MM
     */
    public function __construct(
        private int $closingDay,
        private ?int $dueDay = null,
        private ?string $asOf = null,
        private string $closingRule = 'fixed',
        private string $dueRule = 'fixed',
        private array $adjusted = [],
    ) {}

    /**
     * The only way the app builds a calculator for a card.
     *
     * @param  array<string, array{closing: ?string, due: ?string}>  $adjusted  dates typed by hand, by YYYY-MM
     */
    public static function forCard(Card $card, ?string $asOf = null, array $adjusted = []): self
    {
        return new self(
            (int) $card->closing_day,
            $card->due_day === null ? null : (int) $card->due_day,
            $asOf,
            (string) ($card->closing_rule ?? 'fixed'),
            (string) ($card->due_rule ?? 'fixed'),
            $adjusted,
        );
    }

    public function today(): string
    {
        return $this->asOf ?? now('America/Sao_Paulo')->toDateString();
    }

    /**
     * Real closing date of the invoice named $year-$month: the date typed by
     * hand for that invoice, or the rule date.
     */
    public function closingDateFor(int $year, int $month): string
    {
        $key = sprintf('%04d-%02d', $year, $month);

        return $this->adjusted[$key]['closing'] ?? $this->ruleClosingDateFor($year, $month);
    }

    /**
     * Closing date the card's rule gives, ignoring any date typed by hand.
     */
    public function ruleClosingDateFor(int $year, int $month): string
    {
        return $this->applyRule($this->clamped($year, $month, $this->closingDay), $this->closingRule);
    }

    /**
     * @return array{closing: bool, due: bool}
     */
    public function adjustedFor(string $key): array
    {
        return [
            'closing' => isset($this->adjusted[$key]['closing']),
            'due' => isset($this->adjusted[$key]['due']),
        ];
    }

    /**
     * YYYY-MM of the invoice that contains this purchase date.
     *
     * Real closings are strictly increasing, but the rule and the dates typed
     * by hand can put a closing in a neighbouring month, so the search walks
     * back while the previous invoice still closes after the date, then
     * forward while this one closes on or before it.
     */
    public function invoiceKeyFor(string $date): string
    {
        $key = substr($date, 0, 7);
        $guard = 0;

        while ($guard++ < 24 && $date < $this->closingForKey($this->shiftKey($key, -1))) {
            $key = $this->shiftKey($key, -1);
        }

        while ($guard++ < 48 && $date >= $this->closingForKey($key)) {
            $key = $this->shiftKey($key, 1);
        }

        return $key;
    }

    /**
     * Cycle of the invoice named $key (YYYY-MM).
     * The previous closing day is included. The closing day of $key is not.
     *
     * @return array{start: string, end: string, closing: string}
     */
    public function periodFor(string $key): array
    {
        $year = (int) substr($key, 0, 4);
        $month = (int) substr($key, 5, 2);
        $closing = $this->closingDateFor($year, $month);
        $previous = $this->shift($year, $month, -1);
        $start = $this->closingDateFor((int) substr($previous, 0, 4), (int) substr($previous, 5, 2));
        $end = (new DateTimeImmutable($closing))->modify('-1 day')->format('Y-m-d');

        return [
            'start' => $start,
            'end' => $end,
            'closing' => $closing,
        ];
    }

    /**
     * Due date of the invoice, or null when the card has no due day.
     * A due date typed by hand for the invoice wins over everything below.
     *
     * The due month comes from the rule dates: the due day in the key's month
     * when it is after the closing day there, otherwise in the next month.
     * The due rule is applied after that. If the real due date would not be
     * strictly after the real closing date, it becomes the day after the
     * closing (the next business day when the due rule is not "fixed").
     */
    public function dueDateFor(string $key): ?string
    {
        if (isset($this->adjusted[$key]['due'])) {
            return $this->adjusted[$key]['due'];
        }

        return $this->dueAfter($key, $this->closingForKey($key));
    }

    /**
     * Due date the card's rule gives, ignoring any date typed by hand.
     */
    public function ruleDueDateFor(string $key): ?string
    {
        return $this->dueAfter($key, $this->ruleClosingDateFor((int) substr($key, 0, 4), (int) substr($key, 5, 2)));
    }

    private function dueAfter(string $key, string $closing): ?string
    {
        if ($this->dueDay === null) {
            return null;
        }

        $year = (int) substr($key, 0, 4);
        $month = (int) substr($key, 5, 2);
        $ruleClosing = $this->clamped($year, $month, $this->closingDay);
        $ruleDue = $this->clamped($year, $month, $this->dueDay);

        if ($ruleDue <= $ruleClosing) {
            $next = $this->shift($year, $month, 1);
            $ruleDue = $this->clamped((int) substr($next, 0, 4), (int) substr($next, 5, 2), $this->dueDay);
        }

        $due = $this->applyRule($ruleDue, $this->dueRule);

        if ($due > $closing) {
            return $due;
        }

        $after = (new DateTimeImmutable($closing))->modify('+1 day')->format('Y-m-d');

        return $this->dueRule === 'fixed' ? $after : BusinessCalendar::nextBusinessDay($after);
    }

    /**
     * paid, closed (today is on or after the closing date) or open.
     */
    public function situation(string $key, bool $paid): string
    {
        if ($paid) {
            return 'paid';
        }

        $closing = $this->periodFor($key)['closing'];

        return $this->today() >= $closing ? 'closed' : 'open';
    }

    public function openKey(): string
    {
        return $this->invoiceKeyFor($this->today());
    }

    private function closingForKey(string $key): string
    {
        return $this->closingDateFor((int) substr($key, 0, 4), (int) substr($key, 5, 2));
    }

    private function shiftKey(string $key, int $delta): string
    {
        return $this->shift((int) substr($key, 0, 4), (int) substr($key, 5, 2), $delta);
    }

    private function applyRule(string $date, string $rule): string
    {
        return match ($rule) {
            'next_business_day' => BusinessCalendar::nextBusinessDay($date),
            'previous_business_day' => BusinessCalendar::previousBusinessDay($date),
            default => $date,
        };
    }

    private function clamped(int $year, int $month, int $day): string
    {
        $last = (int) (new DateTimeImmutable(sprintf('%04d-%02d-01', $year, $month)))
            ->modify('last day of this month')
            ->format('d');

        return sprintf('%04d-%02d-%02d', $year, $month, min(max($day, 1), $last));
    }

    private function shift(int $year, int $month, int $delta): string
    {
        $index = ($year * 12) + ($month - 1) + $delta;
        $nextYear = intdiv($index, 12);
        $nextMonth = ($index % 12) + 1;

        return sprintf('%04d-%02d', $nextYear, $nextMonth);
    }
}
