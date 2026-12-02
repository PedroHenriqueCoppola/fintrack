<?php

namespace App\Support;

use DateTimeImmutable;

/**
 * National banking calendar of Brazil, computed in code.
 *
 * A business day is Monday to Friday, minus the national banking holidays:
 * the fixed national holidays, 20 November from 2024 on, and the movable
 * ones derived from Easter (Carnival Monday and Tuesday, Good Friday and
 * Corpus Christi). State and municipal holidays and other optional days
 * (Ash Wednesday, 24 and 31 December) are business days here; a single
 * invoice can be corrected by hand when a bank differs.
 */
class BusinessCalendar
{
    /**
     * @var array<int, array<string, string>>
     */
    private static array $years = [];

    /**
     * Easter Sunday (Gregorian calendar), by the Meeus/Jones/Butcher algorithm.
     */
    public static function easter(int $year): string
    {
        $a = $year % 19;
        $b = intdiv($year, 100);
        $c = $year % 100;
        $d = intdiv($b, 4);
        $e = $b % 4;
        $f = intdiv($b + 8, 25);
        $g = intdiv($b - $f + 1, 3);
        $h = ((19 * $a) + $b - $d - $g + 15) % 30;
        $i = intdiv($c, 4);
        $k = $c % 4;
        $l = (32 + (2 * $e) + (2 * $i) - $h - $k) % 7;
        $m = intdiv($a + (11 * $h) + (22 * $l), 451);
        $month = intdiv($h + $l - (7 * $m) + 114, 31);
        $day = (($h + $l - (7 * $m) + 114) % 31) + 1;

        return sprintf('%04d-%02d-%02d', $year, $month, $day);
    }

    /**
     * Banking holidays of the year, keyed by YYYY-MM-DD, in date order.
     *
     * @return array<string, string>
     */
    public static function holidays(int $year): array
    {
        if (isset(self::$years[$year])) {
            return self::$years[$year];
        }

        $easter = new DateTimeImmutable(self::easter($year));
        $holidays = [
            sprintf('%04d-01-01', $year) => 'Confraternização Universal',
            $easter->modify('-48 days')->format('Y-m-d') => 'Carnaval',
            $easter->modify('-47 days')->format('Y-m-d') => 'Carnaval',
            $easter->modify('-2 days')->format('Y-m-d') => 'Sexta-feira Santa',
            sprintf('%04d-04-21', $year) => 'Tiradentes',
            sprintf('%04d-05-01', $year) => 'Dia do Trabalho',
            $easter->modify('+60 days')->format('Y-m-d') => 'Corpus Christi',
            sprintf('%04d-09-07', $year) => 'Independência',
            sprintf('%04d-10-12', $year) => 'Nossa Senhora Aparecida',
            sprintf('%04d-11-02', $year) => 'Finados',
            sprintf('%04d-11-15', $year) => 'Proclamação da República',
            sprintf('%04d-12-25', $year) => 'Natal',
        ];

        if ($year >= 2024) {
            $holidays[sprintf('%04d-11-20', $year)] = 'Consciência Negra';
        }

        ksort($holidays);

        return self::$years[$year] = $holidays;
    }

    public static function isBusinessDay(string $date): bool
    {
        $day = new DateTimeImmutable($date);

        if ((int) $day->format('N') >= 6) {
            return false;
        }

        return ! isset(self::holidays((int) $day->format('Y'))[$day->format('Y-m-d')]);
    }

    /**
     * The date itself when it is a business day, otherwise the next one.
     */
    public static function nextBusinessDay(string $date): string
    {
        return self::walk($date, '+1 day');
    }

    /**
     * The date itself when it is a business day, otherwise the previous one.
     */
    public static function previousBusinessDay(string $date): string
    {
        return self::walk($date, '-1 day');
    }

    private static function walk(string $date, string $step): string
    {
        $day = new DateTimeImmutable($date);

        while (! self::isBusinessDay($day->format('Y-m-d'))) {
            $day = $day->modify($step);
        }

        return $day->format('Y-m-d');
    }
}
