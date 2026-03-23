<?php

namespace App\Events;

use Illuminate\Broadcasting\Channel;
use Illuminate\Broadcasting\InteractsWithSockets;
use Illuminate\Contracts\Broadcasting\ShouldBroadcastNow; // PENTING: Pakai Now biar instan
use Illuminate\Foundation\Events\Dispatchable;
use Illuminate\Queue\SerializesModels;

class SyncPlayers implements ShouldBroadcastNow
{
    use Dispatchable, InteractsWithSockets, SerializesModels;

    public $roomId;
    public $allPlayers; // Data yang akan dikirim (Array nama player)

    public function __construct($roomId, $allPlayers)
    {
        $this->roomId = $roomId;
        $this->allPlayers = $allPlayers;
    }

    public function broadcastOn(): array
    {
        // Pastikan channelnya sama dengan GameRoom ('game.ROOMID')
        return [
            new Channel('game.' . $this->roomId),
        ];
    }

    public function broadcastAs()
    {
        // Nama event yang didengar oleh React
        return 'players.sync';
    }
}