<?php

namespace PlentyQuickEdit\Crons;

use Plenty\Modules\Cron\Contracts\CronHandler;
use PlentyQuickEdit\Services\LagerSnapshotService;

/**
 * Läuft stündlich. Am letzten Tag des Monats ab 23 Uhr (Berlin) wird einmal der Monatsend-Stand abgelegt.
 * Wurde das verpasst (z. B. Ausfall), holt der erste Lauf im neuen Monat ihn nach („monatsende-nachgeholt“).
 */
class LagerMonatsendeCron extends CronHandler
{
    public function handle(LagerSnapshotService $service)
    {
        $ts = $service->berlinTs();
        $ym = gmdate('Y-m', $ts);
        $lastDay = (int)gmdate('t', $ts);
        $day = (int)gmdate('j', $ts);
        if ($day === $lastDay && (int)gmdate('G', $ts) >= 23) {
            if (!$service->hasMonthEnd($ym)) {
                $service->createServerSnapshot('monatsende', $ym);
            }
            return;
        }
        // nachholen: Vormonat ohne Monatsend-Stand (nur in den ersten 3 Tagen)
        if ($day <= 3) {
            $m = (int)gmdate('n', $ts);
            $y = (int)gmdate('Y', $ts);
            $prev = $m === 1 ? ($y - 1) . '-12' : $y . '-' . ($m - 1 < 10 ? '0' : '') . ($m - 1);
            if (!$service->hasMonthEnd($prev)) {
                $service->createServerSnapshot('monatsende-nachgeholt', $prev);
            }
        }
    }
}
