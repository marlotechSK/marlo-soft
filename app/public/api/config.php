<?php
// Nastavenie servera Marlo-Soft. Na ostrom serveri zmeňte cestu k databáze mimo verejného priečinka.
return [
    // 'sqlite' (predvolené, nič netreba inštalovať) alebo 'mysql'
    'driver' => 'sqlite',
    // SQLite: súbor mimo priečinka public (o úroveň vyššie, v priečinku marlo-data)
    'sqlite_path' => dirname(__DIR__, 2) . DIRECTORY_SEPARATOR . 'marlo-data' . DIRECTORY_SEPARATOR . 'marlo.sqlite',
    // MySQL (napr. na hostingu)
    'mysql_dsn' => 'mysql:host=localhost;port=3306;dbname=marlo;charset=utf8mb4',
    'mysql_user' => 'root',
    'mysql_pass' => 'root',
    // Ako dlho platí prihlásenie zariadenia (dni)
    'token_days' => 365,
];
