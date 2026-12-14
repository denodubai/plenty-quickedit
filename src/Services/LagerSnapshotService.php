<?php

namespace PlentyQuickEdit\Services;

use Plenty\Modules\Item\Variation\Contracts\VariationRepositoryContract;
use Plenty\Modules\Plugin\Storage\Contracts\StorageRepositoryContract;
use Plenty\Modules\StockManagement\Stock\Contracts\StockRepositoryContract;

/**
 * Lagerbestands-Stände als JSON im privaten Plugin-Speicher.
 * Schlüssel: lagerbestand/JJJJ-MM-TT_HHMM_<art>.json  (art = manuell | monatsende | monatsende-nachgeholt)
 */
class LagerSnapshotService
{
    const PLUGIN = 'PlentyQuickEdit';
    const PREFIX = 'lagerbestand/';
    const WAREHOUSE = 102;

    private $storage;

    public function __construct(StorageRepositoryContract $storage)
    {
        $this->storage = $storage;
    }

    public function now()
    {
        return new \DateTime('now', new \DateTimeZone('Europe/Berlin'));
    }

    public function listSnapshots()
    {
        $out = [];
        $token = '';
        do {
            $list = $this->storage->listObjects(self::PLUGIN, self::PREFIX, 1000, '', $token, false, true);
            $arr = $list->toArray();
            foreach ((array)($arr['objects'] ?? []) as $o) {
                $o = (array)$o;
                $key = (string)($o['key'] ?? '');
                if ($key === '' || substr($key, -5) !== '.json') {
                    continue;
                }
                $out[] = ['key' => $key, 'lastModified' => $o['lastModified'] ?? '', 'size' => $o['size'] ?? 0];
            }
            $token = (string)($arr['nextContinuationToken'] ?? '');
            $more = !empty($arr['isTruncated']) && $token !== '';
        } while ($more);
        usort($out, function ($a, $b) { return strcmp($b['key'], $a['key']); });
        return $out;
    }

    public function exists($key)
    {
        return $this->storage->doesObjectExist(self::PLUGIN, self::PREFIX . $key, false);
    }

    public function get($key)
    {
        $key = $this->cleanKey($key);
        $obj = $this->storage->getObject(self::PLUGIN, self::PREFIX . $key, false);
        return (string)$obj->body;
    }

    public function save($art, array $data, $forMonth = '')
    {
        $now = $this->now();
        $art = preg_replace('/[^a-z\-]/', '', strtolower((string)$art));
        if ($art === '') {
            $art = 'manuell';
        }
        $key = $now->format('Y-m-d_Hi') . '_' . $art . ($forMonth !== '' ? '_for-' . $forMonth : '') . '.json';
        $data['art'] = $art;
        $data['erstellt'] = $now->format('Y-m-d H:i');
        $data['lager'] = self::WAREHOUSE;
        $data['monat'] = $forMonth;
        $this->storage->uploadObject(self::PLUGIN, self::PREFIX . $key, json_encode($data), false);
        return $key;
    }

    /** Stand serverseitig erzeugen (für den Cron): Bestand + EK/Nummer aus dem Artikel. */
    public function buildServerRows()
    {
        /** @var StockRepositoryContract $stockRepo */
        $stockRepo = pluginApp(StockRepositoryContract::class);
        /** @var VariationRepositoryContract $varRepo */
        $varRepo = pluginApp(VariationRepositoryContract::class);
        $rows = [];
        $page = 1;
        do {
            $res = $stockRepo->listStockByWarehouseId(self::WAREHOUSE, ['*'], $page, 250);
            $arr = $res->toArray();
            foreach ((array)($arr['entries'] ?? []) as $s) {
                $s = (array)$s;
                $phys = (float)($s['stockPhysical'] ?? 0);
                $res2 = (float)($s['reservedStock'] ?? 0);
                $net = (float)($s['stockNet'] ?? 0);
                if ($phys == 0 && $res2 == 0 && $net == 0) {
                    continue;
                }
                $vid = (int)($s['variationId'] ?? 0);
                $row = ['vid' => $vid, 'itemId' => (int)($s['itemId'] ?? 0), 'phys' => $phys, 'res' => $res2, 'net' => $net,
                        'nr' => '', 'name' => '', 'ek' => 0, 'aktiv' => true, 'pk' => false];
                try {
                    $v = $varRepo->findById($vid);
                    if ($v) {
                        $row['nr'] = (string)$v->number;
                        $row['name'] = (string)$v->name;
                        $row['ek'] = (float)$v->purchasePrice;
                        $row['aktiv'] = (bool)$v->isActive;
                        $row['pk'] = ((string)$v->bundleType) === 'bundle';
                    }
                } catch (\Throwable $e) {
                    $row['fehler'] = 'Variante nicht gefunden';
                }
                $rows[] = $row;
            }
            $last = !empty($arr['isLastPage']) || empty($arr['entries']);
            $page++;
        } while (!$last && $page < 100);
        return $rows;
    }

    public function createServerSnapshot($art, $forMonth = '')
    {
        return $this->save($art, ['quelle' => 'server', 'rows' => $this->buildServerRows()], $forMonth);
    }

    /** gibt es für Monat JJJJ-MM schon einen Monatsend-Stand? */
    public function hasMonthEnd($ym)
    {
        foreach ($this->listSnapshots() as $s) {
            if (strpos($s['key'], 'monatsende') !== false && strpos($s['key'], 'for-' . $ym) !== false) {
                return true;
            }
        }
        return false;
    }

    private function cleanKey($key)
    {
        $parts = explode('/', str_replace('\\', '/', (string)$key));
        $key = (string)end($parts);
        if (!preg_match('/^[0-9A-Za-z_\-]+\.json$/', $key)) {
            throw new \Exception('ungültiger Schlüssel');
        }
        return $key;
    }
}
