<?php

namespace App\Events;

use Illuminate\Broadcasting\Channel;
use Illuminate\Broadcasting\InteractsWithSockets;
use Illuminate\Contracts\Broadcasting\ShouldBroadcastNow;
use Illuminate\Foundation\Events\Dispatchable;
use Illuminate\Queue\SerializesModels;

class PlayerChallenged implements ShouldBroadcastNow
{
    use Dispatchable, InteractsWithSockets, SerializesModels;

    public $roomId;
    public $challenger; // Nama orang yang klik tombol challenge

    public function __construct($roomId, $challenger)
    {
        $this->roomId = $roomId;
        $this->challenger = $challenger;
    }

    public function broadcastOn(): array
    {
        return [new Channel('game.' . $this->roomId)];
    }

    public function broadcastAs()
    {
        return 'player.challenged';
    }
}