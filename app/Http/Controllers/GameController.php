<?php

namespace App\Http\Controllers;

use Illuminate\Http\Request;
use Inertia\Inertia;
use Illuminate\Support\Str;
use App\Events\GameStarted;
use App\Events\GameAction;
use App\Events\PlayerChallenged;
use App\Events\CardRevealed;
use App\Events\GameOver;
use App\Events\PlayerJoined;
use App\Events\SyncPlayers; 
use App\Events\CardLost; 

class GameController extends Controller
{
    // Tampilkan Halaman Lobby
    public function index()
    {
        return Inertia::render('Welcome', [
            'newRoomId' => strtoupper(Str::random(4)) 
        ]);
    }

    // Proses data dari form Lobby
    public function join(Request $request)
    {
        $validated = $request->validate([
            'nickname' => 'required|string|max:12',
            'room_id'  => 'required|string|alpha_num',
        ]);

        session(['nickname' => $validated['nickname']]);

        return to_route('game.show', ['roomId' => strtoupper($validated['room_id'])]);
    }

    // Tampilkan Halaman Game Room
    public function show($roomId)
    {
        $nickname = session('nickname');

        if (!$nickname) {
            return to_route('home');
        }

        return Inertia::render('GameRoom', [
            'roomId'   => $roomId,
            'nickname' => $nickname,
            'pusherKey' => config('broadcasting.connections.pusher.key'),
            'pusherCluster' => config('broadcasting.connections.pusher.options.cluster'),
        ]);
    }

    // --- FUNGSI JOIN ---
    public function joined(Request $request, $roomId)
    {
        // HAPUS toOthers() agar sinkronisasi player 100% masuk ke semua client
        broadcast(new PlayerJoined($roomId, $request->nickname));
        
        return response()->json(['status' => 'joined_broadcasted']);
    }

    // --- FUNGSI SYNC ---
    public function sync(Request $request, $roomId)
    {
        broadcast(new SyncPlayers($roomId, $request->allPlayers));
        return response()->json(['status' => 'synced']);
    }

    // --- LOGIC GAME LAINNYA ---

    public function start(Request $request, $roomId)
    {
        broadcast(new GameStarted($roomId, $request->payload));
        return response()->json(['status' => 'success']);
    }

    public function action(Request $request, $roomId)
    {
        broadcast(new GameAction($roomId, $request->payload));
        return response()->json(['status' => 'success']);
    }

    public function challenge(Request $request, $roomId)
    {
        broadcast(new PlayerChallenged($roomId, $request->nickname));
        return response()->json(['status' => 'success']);
    }

    public function reveal(Request $request, $roomId) 
    {
        broadcast(new CardRevealed($roomId, $request->payload));
        return response()->json(['status' => 'success']);
    }

    public function gameOver(Request $request, $roomId) 
    {
        broadcast(new GameOver($roomId, $request->winnerName));
        return response()->json(['status' => 'success']);
    }

    public function loseCard(Request $request, $roomId)
    {
        broadcast(new \App\Events\CardLost(
            $roomId, 
            $request->nickname, 
            $request->card, 
            $request->reason
        ));
        return response()->json(['status' => 'success']);
    }
}