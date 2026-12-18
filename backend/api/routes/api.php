<?php

use App\Supabase;
use App\WorkspaceSnapshot;
use Illuminate\Support\Facades\Route;

Route::prefix('v1')->group(function () {
    Route::get('health', fn () => response()->json([
        'api' => 'cohivra',
        'engine' => is_file(config('cohivra.engine')),
        'configured' => (bool) (config('cohivra.url') && config('cohivra.key')),
    ]));
    Route::get('workspaces/{workspace}/snapshot', WorkspaceSnapshot::class)->whereUuid('workspace');
    Route::post('data/rpc/{name}', [Supabase::class, 'rpc']);
    Route::match(['get', 'post', 'patch', 'delete'], 'data/{name}', [Supabase::class, 'table']);
});
