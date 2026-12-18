<?php

return [
    'url' => rtrim(env('SUPABASE_URL', ''), '/'),
    'key' => env('SUPABASE_PUBLISHABLE_KEY', ''),
    'engine' => env('COHIVRA_ENGINE', base_path('../engine/target/release/cohivra-engine').(PHP_OS_FAMILY === 'Windows' ? '.exe' : '')),
];
