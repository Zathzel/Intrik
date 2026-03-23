<?php

use App\Http\Controllers\GameController;
use Illuminate\Support\Facades\Route;

// 1. Halaman Depan (Lobby)
Route::get('/', [GameController::class, 'index'])->name('home');

// 2. Proses Form (Simpan Nickname ke Session Cookie & Redirect)
Route::post('/join', [GameController::class, 'join'])->name('game.join');

// 3. Halaman Game Room (Tempat main)
Route::get('/play/{roomId}', [GameController::class, 'show'])->name('game.show');

// --- API ROUTES UNTUK GAMEPLAY ---
Route::post('/game-joined/{roomId}', [GameController::class, 'joined'])->name('game.joined'); 

Route::post('/start-game/{roomId}', [GameController::class, 'start']);
Route::post('/game-action/{roomId}', [GameController::class, 'action']);
Route::post('/game-challenge/{roomId}', [GameController::class, 'challenge']);
Route::post('/game-reveal/{roomId}', [GameController::class, 'reveal']);
Route::post('/game-over/{roomId}', [GameController::class, 'gameOver']);

// --- TAMBAHKAN BARIS INI (PENTING UNTUK FITUR MEMBUANG KARTU) ---
Route::post('/game-lose-card/{roomId}', [GameController::class, 'loseCard']);

// Route untuk sinkronisasi list player
Route::post('/sync-players/{roomId}', [GameController::class, 'sync']);