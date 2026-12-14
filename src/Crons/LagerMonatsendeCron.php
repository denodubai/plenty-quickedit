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
        $now = $service->now();
        $ym = $now->format('Y-m');
        $lastDay = (int)$now->format('t');
        if ((int)$now->format('j') === $lastDay && (int)$now->format('G') >= 23) {
            if (!$service->hasMonthEnd($ym)) {
                $service->createServerSnapshot('monatsende', $ym);
            }
            return;
        }
        // nachholen: Vormonat ohne Monatsend-Stand (nur in den ersten 3 Tagen)
        if ((int)$now->format('j') <= 3) {
            $prev = (clone $now)->modify('first day of last month')->format('Y-m');
            if (!$service->hasMonthEnd($prev)) {
                $service->createServerSnapshot('monatsende-nachgeholt', $prev);
            }
        }
    }
}
