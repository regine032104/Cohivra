<?php

use Illuminate\Contracts\Http\Kernel;
use Illuminate\Http\Client\Request as Outgoing;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Http;

require __DIR__.'/../vendor/autoload.php';
putenv('APP_ENV=testing');
putenv('CACHE_STORE=array');
putenv('APP_KEY=base64:'.base64_encode(random_bytes(32)));
$app = require __DIR__.'/../bootstrap/app.php';
$kernel = $app->make(Kernel::class);
$kernel->bootstrap();
config(['cohivra.url' => 'https://fixture.test', 'cohivra.key' => 'sb_publishable_test']);
const W = '00000000-0000-4000-8000-000000000001';
const SNAP = 'workspaces/'.W.'/snapshot';
const OBJECT_JSON = 'application/vnd.pgrst.object+json';

function check(bool $ok, string $label): void
{
    if (!$ok) {
        throw new RuntimeException($label);
    }
}

function callApi(string $method, string $route, int $expected, ?string $json = null, bool $signed = true, array $extra = []): mixed
{
    global $kernel;
    $server = $extra + ['HTTP_ACCEPT' => 'application/json', 'CONTENT_TYPE' => 'application/json'];
    if ($signed) {
        $server['HTTP_AUTHORIZATION'] = 'Bearer fixture';
    }
    $response = $kernel->handle(Request::create('/api/v1/'.$route, $method, [], [], [], $server, $json));
    check($response->getStatusCode() === $expected, "$method $route expected $expected, got ".$response->getStatusCode().' '.substr($response->getContent(), 0, 220));
    echo "ok $method $route ($expected)\n";
    return json_decode($response->getContent(), true);
}

$case = 'member';
$last = null;
Http::preventStrayRequests();
Http::fake(function (Outgoing $req) use (&$case, &$last) {
    $last = $req;
    $path = parse_url($req->url(), PHP_URL_PATH);
    parse_str(parse_url($req->url(), PHP_URL_QUERY) ?? '', $query);
    check(str_starts_with($req->url(), 'https://fixture.test/'), 'fixed upstream');
    check($req->header('apikey') === ['sb_publishable_test'], 'project key');
    if ($path === '/rest/v1/rpc/invite_preview') {
        check(!$req->hasHeader('Authorization'), 'guest token');
        return Http::response(['status' => 'invalid']);
    }
    check($req->header('Authorization') === ['Bearer fixture'], 'user token');
    if ($path === '/rest/v1/rpc/save_web_profile') {
        return Http::response('', 204);
    }
    if ($req->method() !== 'GET') {
        return Http::response(['id' => W], $req->method() === 'POST' ? 201 : 200);
    }
    if ($path === '/auth/v1/user') {
        return Http::response(['id' => 'user']);
    }
    if ($path === '/rest/v1/workspaces') {
        return Http::response([['id' => W, 'name' => 'Workspace', 'web_avatar' => 'team-photo']]);
    }
    check($query['workspace_id'] === 'eq.'.W, 'workspace filter');
    $row = ['workspace_id' => W];
    return match ($path) {
        '/rest/v1/projects' => Http::response([$row + ['id' => 'p']]),
        '/rest/v1/workspace_members' => Http::response([$row + ['user_id' => $case === 'outsider' ? 'other' : 'user', 'profile' => ['full_name' => 'Samuel'], 'display_name' => 'Sam', 'position' => 'QA', 'web_avatar' => 'member-photo']]),
        '/rest/v1/document_folders' => Http::response(['code' => 'PGRST205'], 404),
        '/rest/v1/announcements' => $case === 'legacy' ? Http::response(['code' => 'PGRST205'], 404)
            : Http::response([$row + ['title' => 'Workspace news', 'body' => 'Launch tomorrow']]),
        '/rest/v1/tasks' => Http::response([['workspace_id' => $case === 'mixed' ? 'other' : W, 'project_id' => 'p', 'status' => 'done', 'type' => 'bug']]),
        '/rest/v1/comments' => Http::response(array_fill(0, ($query['offset'] ?? '0') === '0' ? 1000 : 1, $row)),
        default => Http::response([]),
    };
});

callApi('GET', SNAP, 401, null, false);
callApi('GET', 'data/workspaces', 401, null, false);
callApi('POST', 'data/rpc/unknown', 404);
callApi('GET', 'data/profiles', 404);
callApi('POST', 'data/rpc/save_web_profile', 401, '{}', false);
callApi('DELETE', 'data/tasks', 422);
callApi('PATCH', 'data/tasks?id=neq.'.W, 422);
callApi('GET', 'data/workspace_messages', 401, null, false);
callApi('POST', 'data/workspace_messages', 401, '{}', false);
callApi('PATCH', 'data/workspace_messages?id=eq.'.W, 404, '{}');
callApi('DELETE', 'data/workspace_messages?id=eq.'.W, 404);
check(!$last, 'blocked before upstream');
callApi('GET', 'data/workspace_messages?workspace_id=eq.'.W.'&order=created_at.desc,id.desc&limit=100', 200);
check(str_contains($last->url(), 'workspace_id=eq.'.W), 'chat filter');
$message = json_encode(['workspace_id' => W, 'body' => 'Hello']);
callApi('POST', 'data/workspace_messages', 201, $message);
check($last->body() === $message, 'chat insert');
callApi('POST', 'data/announcements', 201, '{"title":"News","body":"Ready"}');
callApi('PATCH', 'data/announcements?id=eq.'.W, 200, '{"body":"Revised"}');
callApi('DELETE', 'data/announcements?id=eq.'.W, 200);
$profile = json_encode(['target_workspace' => W, 'target_user' => 'user', 'new_name' => 'Sam', 'new_position' => 'QA', 'change_photo' => false, 'new_photo' => null]);
callApi('POST', 'data/rpc/save_web_profile', 204, $profile);
check($last->body() === $profile, 'profile fields preserved');
callApi('POST', 'data/rpc/invite_preview', 200, '{}', false);
callApi('POST', 'data/tasks?select=*', 201, '{"title":"Check"}', true, [
    'HTTP_ACCEPT' => OBJECT_JSON, 'HTTP_PREFER' => 'return=representation', 'HTTP_APIKEY' => 'wrong',
]);
check($last->header('Accept') === [OBJECT_JSON] && $last->header('Prefer') === ['return=representation'], 'insert shape');
check($last->body() === '{"title":"Check"}' && str_contains($last->url(), 'select='), 'insert content');
callApi('PATCH', 'data/tasks?id=eq.'.W, 200, '{"status":"done"}');
check($last->method() === 'PATCH' && $last->body() === '{"status":"done"}', 'update');
callApi('DELETE', 'data/tasks?id=eq.'.W, 200);
check($last->method() === 'DELETE' && str_contains($last->url(), 'id=eq.'.W), 'delete');
$doc = json_encode(['id' => W, 'body' => '  '.str_repeat('x', 9700000).'  ']);
callApi('POST', 'data/page_bodies', 201, $doc, true, ['HTTP_PREFER' => 'resolution=merge-duplicates']);
check($last->body() === $doc, 'preserve document bytes');
$data = callApi('GET', SNAP, 200);
check(count($data['comments']) === 1001 && $data['document_folders'] === [], 'pagination and older schemas');
check($data['reports']['p']['resolved'] === 1 && $data['members'][0]['full_name'] === 'Sam', 'engine');
check($data['workspace']['web_avatar'] === 'team-photo' && $data['members'][0]['web_avatar'] === 'member-photo' && $data['members'][0]['position'] === 'QA', 'web profile snapshot');
check($data['announcements'][0]['title'] === 'Workspace news', 'announcement snapshot');
$case = 'legacy';
$data = callApi('GET', SNAP, 200);
check($data['announcements'] === [] && $data['announcementsUnavailable'], 'pre-announcements database');
$case = 'outsider';
callApi('GET', SNAP, 403);
$case = 'mixed';
callApi('GET', SNAP, 502);
config(['cohivra.url' => 'http://127.0.0.1:55321']);
callApi('GET', SNAP, 503);
$app['env'] = 'local-staging';
callApi('GET', 'data/tasks', 401, null, false);
config(['cohivra.url' => 'http://127.0.0.1:55321.example.org']);
callApi('GET', SNAP, 503);
echo "Laravel API checks passed\n";
