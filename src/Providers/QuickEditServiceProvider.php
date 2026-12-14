<?php

namespace PlentyQuickEdit\Providers;

use Plenty\Modules\Cron\Services\CronContainer;
use Plenty\Plugin\ServiceProvider;
use PlentyQuickEdit\Crons\LagerMonatsendeCron;

/**
 * Keycoon QuickEdit – Serverteil:
 * - REST-Routen für die Lagerbestands-Ablage (Plugin-Speicher, privat)
 * - stündlicher Cron: legt am letzten Tag des Monats ab 23 Uhr (Berlin) den Monatsend-Stand ab
 */
class QuickEditServiceProvider extends ServiceProvider
{
    public function register()
    {
        $this->getApplication()->register(QuickEditRouteServiceProvider::class);
    }

    public function boot(CronContainer $container)
    {
        $container->add(CronContainer::HOURLY, LagerMonatsendeCron::class);
    }
}
