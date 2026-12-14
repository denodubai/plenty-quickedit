<?php

namespace PlentyQuickEdit\Controllers;

use Plenty\Plugin\Controller;
use Plenty\Plugin\Http\Request;
use Plenty\Plugin\Http\Response;
use PlentyQuickEdit\Services\LagerSnapshotService;

class LagerController extends Controller
{
    public function listSnapshots(LagerSnapshotService $service, Response $response)
    {
        try {
            return $response->json(['snapshots' => $service->listSnapshots()]);
        } catch (\Throwable $e) {
            return $response->json(['error' => $e->getMessage()], 500);
        }
    }

    public function getSnapshot(Request $request, LagerSnapshotService $service, Response $response)
    {
        try {
            $body = $service->get((string)$request->get('key', ''));
            if ($body === '') {
                return $response->json(['error' => 'nicht gefunden'], 404);
            }
            return $response->make($body, 200, ['Content-Type' => 'application/json']);
        } catch (\Throwable $e) {
            return $response->json(['error' => $e->getMessage()], 404);
        }
    }

    /** Stand aus dem Browser speichern (Reiter Lagerbestand, Knopf „Stand speichern“) */
    public function saveSnapshot(Request $request, LagerSnapshotService $service, Response $response)
    {
        try {
            $rows = $request->get('rows', []);
            if (!is_array($rows) || !count($rows)) {
                return $response->json(['error' => 'keine Zeilen'], 422);
            }
            $key = $service->save((string)$request->get('art', 'manuell'), ['quelle' => 'browser', 'rows' => $rows]);
            return $response->json(['key' => $key]);
        } catch (\Throwable $e) {
            return $response->json(['error' => $e->getMessage()], 500);
        }
    }

    /** Stand serverseitig erzeugen (zum Testen des Monatsend-Laufs) */
    public function createServerSnapshot(Request $request, LagerSnapshotService $service, Response $response)
    {
        try {
            $key = $service->createServerSnapshot((string)$request->get('art', 'server-test'));
            return $response->json(['key' => $key]);
        } catch (\Throwable $e) {
            return $response->json(['error' => $e->getMessage()], 500);
        }
    }
}
