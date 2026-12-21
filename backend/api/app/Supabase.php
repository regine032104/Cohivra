<?php

namespace App;

use Illuminate\Http\Client\PendingRequest;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Http;

/** Keep the user's bearer token on every database operation so PostgreSQL enforces RLS. */
final class Supabase
{
    public const TABLES = [
        'projects', 'sprints', 'tasks', 'comments', 'meetings', 'recordings',
        'documents', 'library_references', 'pages', 'document_folders', 'announcements', 'announcement_events',
    ];
    private const OPERATIONS = [
        'workspaces' => ['GET', 'PATCH'],
        'workspace_invites' => ['GET'],
        'notifications' => ['GET'],
        'workspace_messages' => ['GET', 'POST'],
        'notification_prefs' => ['GET', 'POST'],
        'page_bodies' => ['GET', 'POST', 'DELETE'],
    ];
    private const RPC = [
        'create_workspace', 'invite_preview', 'accept_invite', 'my_invites',
        'sync_google_identity', 'save_web_profile', 'create_invite', 'create_invite_with_details',
        'revoke_invite', 'mark_notifications_read', 'mark_all_notifications_read',
    ];

    public function client(Request $request, PendingRequest $client, bool $anonymous = false): PendingRequest
    {
        $key = config('cohivra.key');
        $url = config('cohivra.url');
        // The isolated Docker stack is reachable only on this workstation.
        $loopback = app()->environment('local-staging') && $url === 'http://127.0.0.1:55321';
        abort_unless($key && ($loopback || str_starts_with($url, 'https://')), 503, 'Supabase is not configured.');
        $token = $request->bearerToken();
        $guest = !$token || $token === $key;
        abort_if($guest && !$anonymous, 401, 'Sign in to continue.');

        $client->baseUrl($url)->replaceHeaders(['apikey' => $key, 'Accept' => 'application/json'])
            ->withoutRedirecting()->connectTimeout(8)->timeout(45);
        return $guest ? $client : $client->withToken($token);
    }

    public function rpc(Request $request, string $name): Response
    {
        abort_unless(in_array($name, self::RPC, true), 404);
        return $this->send($request, 'rpc/'.$name, $name === 'invite_preview');
    }

    public function table(Request $request, string $name): Response
    {
        $allowed = in_array($name, self::TABLES, true)
            ? ['GET', 'POST', 'PATCH', 'DELETE']
            : (self::OPERATIONS[$name] ?? []);
        abort_unless(in_array($request->method(), $allowed, true), 404);
        if (in_array($request->method(), ['PATCH', 'DELETE'], true)) {
            abort_unless(preg_match('/^eq\.[a-f0-9-]{36}$/iD', (string) $request->query('id')), 422, 'One record ID is required.');
        }
        return $this->send($request, $name);
    }

    private function send(Request $request, string $path, bool $guest = false): Response
    {
        $client = $this->client($request, Http::acceptJson(), $guest);
        // Only the PostgREST response shape and upsert preferences cross this boundary.
        $accept = $request->header('Accept');
        if ($accept === 'application/vnd.pgrst.object+json') {
            $client->replaceHeaders(['Accept' => $accept]);
        }
        if ($prefer = $request->header('Prefer')) {
            $client->withHeaders(['Prefer' => $prefer]);
        }
        if ($request->isMethod('POST') || $request->isMethod('PATCH')) {
            $client->withBody($request->getContent() ?: '{}', 'application/json');
        }
        $result = $client->send($request->method(), '/rest/v1/'.$path, ['query' => $request->query()]);
        abort_if($result->redirect(), 502, 'Unexpected database redirect.');
        return response($result->body(), $result->status(), [
            'Content-Type' => 'application/json',
            'Cache-Control' => 'private, no-store',
        ]);
    }
}
