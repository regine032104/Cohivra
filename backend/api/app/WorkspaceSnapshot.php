<?php

namespace App;

use Illuminate\Http\Client\Pool;
use Illuminate\Http\Client\Response as Upstream;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Http;
use Symfony\Component\Process\Process;

final class WorkspaceSnapshot
{
    private const SIZE = 1000;

    public function __invoke(Request $request, string $workspace, Supabase $db): Response
    {
        $client = $db->client($request, Http::acceptJson());
        $scope = ['workspace_id' => 'eq.'.$workspace];
        $tables = array_merge(Supabase::TABLES, ['members']);
        $queries = [];
        foreach ($tables as $table) {
            $queries[$table] = $scope + [
                'select' => $table === 'members' ? '*,profile:profiles(full_name,email)' : '*',
                'order' => $table === 'members' ? 'id' : 'created_at,id',
                'limit' => self::SIZE,
            ];
        }

        $responses = Http::pool(function (Pool $pool) use ($db, $request, $workspace, $queries) {
            $db->client($request, $pool->as('account'))->get('/auth/v1/user');
            $db->client($request, $pool->as('workspace'))->get('/rest/v1/workspaces', [
                'select' => '*', 'id' => 'eq.'.$workspace,
            ]);
            foreach ($queries as $table => $query) {
                $db->client($request, $pool->as($table))->get($this->path($table), $query);
            }
        });

        $account = $this->read($responses['account']);
        $record = $this->read($responses['workspace'])[0] ?? null;
        abort_unless(isset($account->id), 401);
        abort_unless($record && $record->id === $workspace, 403, 'Workspace unavailable.');
        $snapshot = ['userId' => $account->id, 'workspace' => $record];
        foreach ($queries as $table => $query) {
            $rows = [];
            $result = $responses[$table];
            while (true) {
                if (in_array($table, ['document_folders', 'announcements', 'announcement_events'], true) && $result instanceof Upstream
                    && in_array($result->json('code'), ['PGRST205', '42P01'], true)) {
                    if ($table === 'announcements') {
                        $snapshot['announcementsUnavailable'] = true;
                    }
                    if ($table === 'announcement_events') {
                        $snapshot['feedUnavailable'] = true;
                    }
                    break;
                }
                $page = $this->read($result);
                abort_unless(is_array($page), 502);
                array_push($rows, ...$page);
                if (count($page) < self::SIZE) {
                    break;
                }
                $result = $client->get($this->path($table), $query + ['offset' => count($rows)]);
            }
            $snapshot[$table] = $rows;
        }
        abort_unless(collect($snapshot['members'])->contains('user_id', $account->id), 403);

        $engine = new Process([config('cohivra.engine')]);
        $engine->setInput(json_encode($snapshot, JSON_THROW_ON_ERROR))->setTimeout(15)->run();
        abort_unless($engine->isSuccessful(), 502, 'Could not assemble workspace data.');
        return response($engine->getOutput(), 200, [
            'Content-Type' => 'application/json', 'Cache-Control' => 'private, no-store',
        ]);
    }

    private function path(string $table): string
    {
        return '/rest/v1/'.($table === 'members' ? 'workspace_members' : $table);
    }

    private function read(mixed $result): mixed
    {
        abort_unless($result instanceof Upstream, 502, 'Cannot reach Supabase.');
        abort_unless($result->successful(), in_array($result->status(), [401, 403, 429], true)
            ? $result->status() : 502, 'Could not read workspace data.');
        return json_decode($result->body(), false, 512, JSON_THROW_ON_ERROR);
    }
}
