<?php

namespace App\Events;

use Illuminate\Broadcasting\Channel;
use Illuminate\Broadcasting\InteractsWithSockets;
use Illuminate\Broadcasting\PresenceChannel;
use Illuminate\Broadcasting\PrivateChannel;
use Illuminate\Contracts\Broadcasting\ShouldBroadcastNow; // Pakai Now biar instan
use Illuminate\Foundation\Events\Dispatchable;
use Illuminate\Queue\SerializesModels;

// "ShouldBroadcastNow" artinya kirim detik ini juga, jangan antri (Queue)
class PlayerJoined implements ShouldBroadcastNow
{
    use Dispatchable, InteractsWithSockets, SerializesModels;

    public $roomId;
    public $nickname;

    /**
     * Create a new event instance.
     */
    public function __construct($roomId, $nickname)
    {
        $this->roomId = $roomId;
        $this->nickname = $nickname;
    }

    /**
     * Get the channels the event should broadcast on.
     */
    public function broadcastOn(): array
    {
        // Channel ini harus sama dengan yang ada di GameRoom.tsx
        // window.Echo.channel(`game.${roomId}`)
        return [
            new Channel('game.' . $this->roomId),
        ];
    }

    /**
     * Nama event yang akan didengar Frontend.
     * Defaultnya: "App\Events\PlayerJoined"
     * Kita ubah jadi alias biar gampang: ".player.joined"
     * (Titik di depan artinya namespace root)
     */
    public function broadcastAs()
    {
        return 'player.joined';
    }
}