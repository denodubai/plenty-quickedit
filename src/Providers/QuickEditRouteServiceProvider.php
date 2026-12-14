<?php

namespace PlentyQuickEdit\Providers;

use Plenty\Plugin\RouteServiceProvider;
use Plenty\Plugin\Routing\ApiRouter;

class QuickEditRouteServiceProvider extends RouteServiceProvider
{
    public function map(ApiRouter $api)
    {
        $api->version(['v1'], ['namespace' => 'PlentyQuickEdit\Controllers', 'middleware' => 'oauth'], function ($api) {
            $api->get('keycoon/lager/snapshots', 'LagerController@listSnapshots');
            $api->get('keycoon/lager/snapshot', 'LagerController@getSnapshot');
            $api->post('keycoon/lager/snapshots', 'LagerController@saveSnapshot');
            $api->post('keycoon/lager/snapshots/server', 'LagerController@createServerSnapshot');
        });
    }
}
